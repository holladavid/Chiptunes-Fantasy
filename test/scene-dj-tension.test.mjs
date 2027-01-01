import test from 'node:test';
import assert from 'node:assert/strict';

import { TrackMonitor } from '../js/visuals/dj/track-monitor.js';
import { TensionManager } from '../js/visuals/dj/tension-manager.js';
import { StageManager } from '../js/visuals/dj/stage-manager.js';

const DT = 1 / 60;

function runTensionScenario({ energy, channels, beat, freshness, maxSeconds = 120 }) {
    const manager = new TensionManager();
    const info = { system: 'c64', isPlaying: true };
    const dynamics = {
        masterEnergy: new Float32Array([energy]),
        channelSmooth: Float32Array.from(channels),
        beatEnvelope: new Float32Array([beat])
    };
    const stageManager = {
        clearNonPermanentDSEs() {},
        getMaxClimaxHoldTime() { return 10; }
    };
    const transitions = [];
    let previousState = manager.macroState;
    let elapsed = 0;

    for (let frame = 0; frame < maxSeconds / DT; frame++) {
        manager.freshness = freshness;
        manager.update(dynamics, info, stageManager, DT, null);
        elapsed += DT;
        if (manager.macroState !== previousState) {
            transitions.push({ state: manager.macroState, time: elapsed });
            previousState = manager.macroState;
        }
        if (manager.macroState === 'climax') break;
    }

    return {
        transitions,
        buildupAt: transitions.find(entry => entry.state === 'buildup')?.time ?? null,
        climaxAt: transitions.find(entry => entry.state === 'climax')?.time ?? null
    };
}

// Glättung (Attack 20/s) und Lautheitsmaß des TrackMonitors für einen Schritt von 50 ms.
const smoothed = (levels, loudest) =>
    levels.reduce((sum, level) => sum + (level / loudest) ** 0.6, 0) / levels.length * (1 - Math.exp(-20 * 0.05));

test('C64 tension ignores the SID write rate in the unused fourth channel slot', () => {
    const monitor = new TrackMonitor();
    monitor.info.system = 'c64';
    monitor.info.isPlaying = true;

    monitor.update(Float32Array.from([0.6, 0.8, 1.0, 1500]), 0.05, null);

    assert.ok(Math.abs(monitor.dynamics.masterEnergy[0] - smoothed([0.6, 0.8, 1.0], 1.0)) < 1e-6);
    assert.equal(monitor.dynamics.channelSmooth[3], 0);
});

test('Amiga tension continues to include all four physical channels', () => {
    const monitor = new TrackMonitor();
    monitor.info.system = 'amiga';
    monitor.info.isPlaying = true;

    monitor.update(Float32Array.from([0.25, 0.5, 0.75, 1.0]), 0.05, null);

    assert.ok(Math.abs(monitor.dynamics.masterEnergy[0] - smoothed([0.25, 0.5, 0.75, 1.0], 1.0)) < 1e-6);
    assert.ok(Math.abs(monitor.dynamics.channelSmooth[3] - smoothed([1.0], 1.0)) < 1e-6);
});

test('Moderate songs expose playing and buildup before reaching overdrive', () => {
    const result = runTensionScenario({
        energy: 0.52,
        channels: [0.52, 0.58, 0.46, 0],
        beat: 0.25,
        freshness: 0.45
    });

    assert.ok(result.buildupAt !== null, 'Buildup must be reached');
    assert.ok(result.climaxAt !== null, 'Overdrive must be reached');
    assert.ok(result.buildupAt > 5, 'The playing stage must remain recognizable');
    assert.ok(result.climaxAt > 20, 'Moderate songs must not snap directly to overdrive');
    assert.ok(result.climaxAt - result.buildupAt >= 3.4,
        'The normal buildup stage must remain visible for at least 3.4 seconds');
});

test('Full-board energy and drums reach overdrive faster without skipping buildup', () => {
    const moderate = runTensionScenario({
        energy: 0.52,
        channels: [0.52, 0.58, 0.46, 0],
        beat: 0.25,
        freshness: 0.45
    });
    const fullBoard = runTensionScenario({
        energy: 0.95,
        channels: [0.9, 0.95, 1.0, 0],
        beat: 1.0,
        freshness: 1.0
    });

    assert.ok(fullBoard.buildupAt !== null, 'Full board must still pass through buildup');
    assert.ok(fullBoard.climaxAt !== null, 'Full board must reach overdrive');
    assert.ok(fullBoard.climaxAt < moderate.climaxAt);
    assert.ok(fullBoard.climaxAt < 10, 'Full board should reach overdrive quickly');
    assert.ok(fullBoard.climaxAt - fullBoard.buildupAt >= 1.4,
        'Even the fastest buildup must remain visible for at least 1.4 seconds');
});

test('the climax starts on a bar line, or after a while without one', () => {
    const run = (barAt) => {
        const manager = new TensionManager();
        const stage = { clearNonPermanentDSEs() {}, getMaxClimaxHoldTime: () => 10 };
        const dynamics = { masterEnergy: [0.95], channelSmooth: [1, 1, 1, 0], beatEnvelope: [1], barStarted: false };
        let fullAt = null;
        for (let time = 0; time < 60; time += DT) {
            if (fullAt === null && manager.tension >= 20 && manager.energyStateTimer > 2) fullAt = time;
            dynamics.barStarted = fullAt !== null && barAt !== null && Math.abs(time - fullAt - barAt) < DT / 2;
            manager.freshness = 1;
            manager.update(dynamics, { system: 'c64', isPlaying: true }, stage, DT, null);
            if (manager.macroState === 'climax') return { wait: time - fullAt, wasBar: dynamics.barStarted };
        }
        return null;
    };
    const onBar = run(1);
    assert.ok(onBar.wasBar && Math.abs(onBar.wait - 1) < 0.05, JSON.stringify(onBar));
    const withoutBar = run(null);
    assert.ok(!withoutBar.wasBar && withoutBar.wait < 3.6, JSON.stringify(withoutBar));
});

test('energy and pulse reach the effects as numbers', () => {
    const stage = new StageManager({ createCanvas: () => ({ getContext: () => ({ clearRect() {} }) }) });
    let received = null;
    stage.activeDSEs.push({ state: 'playing', stateTime: 0, metadata: {}, render: (...args) => { received = { ...args[6] }; } });
    const monitor = new TrackMonitor();
    monitor.dynamics.masterEnergy[0] = 0.5;
    monitor.dynamics.transientPulse[0] = 0.25;
    stage.renderAll({ drawImage() {} }, 8, 8, 0, monitor.dynamics, { system: 'c64' }, {});
    assert.equal(received.energy, 0.5);
    assert.equal(received.pulse, 0.25);
});

test('Stage manager routes exact beat events alongside the decaying envelope', () => {
    const stage = new StageManager();
    const renders = [];
    const dse = {
        state: 'playing',
        render(ctx, width, height, t, state, stateTime, metrics) {
            renders.push({ beatStarted: metrics.beatStarted, beatCount: metrics.beatCount });
        }
    };
    stage.activeDSEs.push(dse);
    stage.frameCaches.set(dse, {
        canvas: { width: 8, height: 8 },
        ctx: { globalAlpha: 1, imageSmoothingEnabled: false, clearRect() {} },
        tick: null,
        state: null,
        system: null
    });

    const dynamics = {
        masterEnergy: new Float32Array(1),
        transientPulse: new Float32Array(1),
        beatEnvelope: new Float32Array(1),
        channelSmooth: new Float32Array(4),
        rawEnergyState: 'playing',
        beatStarted: true,
        beatCount: 7
    };
    const targetCtx = { imageSmoothingEnabled: false, drawImage() {} };
    const metrics = {};

    stage.renderAll(targetCtx, 8, 8, 0, dynamics, { system: 'c64' }, metrics);
    assert.equal(metrics.beatStarted, true);
    assert.equal(metrics.beatCount, 7);

    dynamics.beatStarted = false;
    dynamics.beatCount = 8;
    stage.renderAll(targetCtx, 8, 8, 1 / 50, dynamics, { system: 'c64' }, metrics);

    assert.deepEqual(renders, [
        { beatStarted: true, beatCount: 7 },
        { beatStarted: false, beatCount: 8 }
    ]);
});
