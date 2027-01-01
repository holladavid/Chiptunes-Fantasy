import test from 'node:test';
import assert from 'node:assert/strict';

import { BEAT_LEVEL, TrackMonitor } from '../js/visuals/dj/track-monitor.js';
import { VIEW_SECONDS, drumLevel, mixDetails } from './helpers/chip-snapshots.mjs';

function createMonitor(system) {
    const monitor = new TrackMonitor();
    monitor.info.system = system;
    monitor.info.isPlaying = true;
    return monitor;
}

const silentVolumes = new Float32Array(4);

// Lässt den DJ eine Folge von Schlägen { at, height } hören und sammelt, was er meldet.
function hearDrums(monitor, hits, seconds) {
    const beats = [];
    for (let time = 0; time < seconds; time += VIEW_SECONDS) {
        const low = Math.max(0, ...hits.map(({ at, height }) => drumLevel(time - at, height)));
        monitor.update(silentVolumes, VIEW_SECONDS, null, mixDetails({ low, system: monitor.info.system }));
        const { beatStarted, beatCount, beatLevel, beatStrength, beatImpulse } = monitor.dynamics;
        if (beatStarted) beats.push({ time, count: beatCount });
        if (beats.length > 0 && time - beats.at(-1).time < 0.03) Object.assign(beats.at(-1), { level: beatLevel, strength: beatStrength, impulse: beatImpulse[0] });
    }
    return beats;
}

test('beats come from the sound, on every machine alike', () => {
    const hits = Array.from({ length: 6 }, (_, beat) => ({ at: 0.3 + beat * 0.5, height: 0.5 }));
    for (const system of ['c64', 'amiga', 'atari']) {
        const beats = hearDrums(createMonitor(system), hits, 3.2);
        assert.equal(beats.length, 6, system);
        assert.equal(beats.at(-1).level, BEAT_LEVEL.HARD);
    }
});

test('soft, medium and hard follow the strongest beat of the tune', () => {
    const hits = [0.3, 0.8, 1.3].map((at) => ({ at, height: 0.8 }));
    hits.push({ at: 1.8, height: 0.45 }, { at: 2.3, height: 0.8 }, { at: 2.8, height: 0.35 });
    const levels = hearDrums(createMonitor('amiga'), hits, 3.2).map((beat) => beat.strength);
    assert.equal(levels.length, 6);
    assert.ok(levels[3] < levels[2] && levels[5] < levels[3], levels.join(' '));
});

test('levels are measured: without a waveform or with volume 0 a SID voice is silent', () => {
    const envelopes = Float32Array.from([1, 1, 1, 0]);
    const settle = (regs, options) => {
        const monitor = createMonitor('c64');
        for (let i = 0; i < 100; i++) monitor.update(envelopes, VIEW_SECONDS, regs, mixDetails(options));
        return Array.from(monitor.dynamics.channelSmooth, (level) => Math.round(level * 100) / 100);
    };
    const regs = new Uint8Array(32);
    regs[4] = 0x41;
    regs[11] = 0x01; // Gate an, aber keine Wellenform
    regs[18] = 0x21;
    regs[24] = 0x0F;
    assert.deepEqual(settle(regs), [1, 0, 1, 0]);
    regs[24] = 0x00;
    assert.deepEqual(settle(regs), [0, 0, 0, 0]);
    assert.deepEqual(settle(regs, { digiHz: 4000 }), [1, 0, 1, 0], 'ein $D418-Digi ist kein Ausblenden');
});

test('quiet mixes move the stage like loud ones', () => {
    const energy = (scale) => {
        const monitor = createMonitor('atari');
        for (let i = 0; i < 200; i++) {
            monitor.update(silentVolumes, VIEW_SECONDS, null, mixDetails({ system: 'atari', levels: [scale, scale * 0.5, scale * 0.25] }));
        }
        return monitor.dynamics.masterEnergy[0];
    };
    assert.ok(energy(1) > 0.6);
    assert.ok(Math.abs(energy(1) - energy(0.2)) < 0.01);
    assert.ok(energy(0.001) < 0.1, 'Stille bleibt Stille');
});

test('beatCount is a multiple of four exactly once per bar', () => {
    const monitor = createMonitor('amiga');
    const rowSeconds = 0.12;
    const counts = [];
    let lastCount = 0;
    for (let time = 0; time < 24; time += VIEW_SECONDS) {
        const row = Math.floor(time / rowSeconds);
        // Schlag auf jeder zweiten Zeile, zusätzlich eine synkopierte Zeile je Takt
        const start = [row, row - 1, row - 2].find((candidate) => candidate % 2 === 0 || candidate % 16 === 7);
        const low = drumLevel(time - start * rowSeconds, 0.5);
        monitor.update(silentVolumes, VIEW_SECONDS, null, mixDetails({ system: 'amiga', low, row: row % 64 }));
        if (!monitor.dynamics.beatStarted) continue;
        assert.notEqual(monitor.dynamics.beatCount, lastCount, 'zwei Anschläge nacheinander haben nie dieselbe Nummer');
        lastCount = monitor.dynamics.beatCount;
        if (time > 2) counts.push({ row: Math.round(time / rowSeconds) % 16, count: lastCount });
    }
    assert.ok(counts.length > 80);
    for (const { row, count } of counts) assert.equal(count % 4 === 0, row === 0, `Zeile ${row}, Beat ${count}`);
    const bars = counts.filter(({ count }) => count % 4 === 0).map(({ count }) => count);
    bars.forEach((count, index) => assert.equal(count, bars[0] + index * 4));
});

test('without a tempo every beat counts', () => {
    const beats = hearDrums(createMonitor('c64'), [0.2, 0.7, 1.2, 1.7].map((at) => ({ at, height: 0.5 })), 2.2);
    assert.deepEqual(beats.map((beat) => beat.count), [1, 2, 3, 4]);
});

test('every voice has beats of its own', () => {
    const monitor = createMonitor('atari');
    const started = [0, 0, 0, 0];
    for (let time = 0; time < 2; time += VIEW_SECONDS) {
        const levels = [drumLevel((time % 0.5) - 0.1), 0.3, drumLevel(time - 1.35)];
        monitor.update(silentVolumes, VIEW_SECONDS, null, mixDetails({ system: 'atari', levels }));
        monitor.dynamics.channelBeatStarted.forEach((value, voice) => { started[voice] += value; });
    }
    assert.deepEqual(started, [4, 1, 1, 0]);
});

test('reset and pause clear graded beat state', () => {
    const monitor = createMonitor('atari');
    hearDrums(monitor, [{ at: 0.1, height: 0.6 }], 0.12);
    assert.equal(monitor.dynamics.beatLevel, BEAT_LEVEL.HARD);

    monitor.reset();
    assert.equal(monitor.dynamics.beatStrength, 0);
    assert.equal(monitor.dynamics.beatLevel, BEAT_LEVEL.NONE);
    assert.equal(monitor.dynamics.beatImpulse[0], 0);
    assert.equal(monitor.dynamics.beatCount, 0);

    hearDrums(monitor, [{ at: 0.1, height: 0.6 }], 0.12);
    monitor.info.isPlaying = false;
    monitor.update(silentVolumes, VIEW_SECONDS, null, mixDetails());
    assert.equal(monitor.dynamics.beatStrength, 0);
    assert.equal(monitor.dynamics.beatImpulse[0], 0);
});

test('levels stay bounded in [0, 1] across large or invalid time steps', () => {
    const monitor = createMonitor('c64');
    for (const [volumes, dt] of [[[1, 0.5, 0, 0], 0.5], [[0, 0, 0, 0], 0.5], [[1, 0, 0, 0], 1 / 60], [[0, 0, 0, 0], -0.5], [[NaN, 2, -1, 0], Number.NaN]]) {
        monitor.update(Float32Array.from(volumes), dt, null);
        for (const level of monitor.dynamics.channelSmooth) assert.ok(level >= 0 && level <= 1);
        const envelope = monitor.dynamics.beatEnvelope[0];
        assert.ok(envelope >= 0 && envelope <= 1);
    }
});
