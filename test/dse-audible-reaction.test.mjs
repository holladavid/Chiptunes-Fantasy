import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';

import { StageManager } from '../js/visuals/dj/stage-manager.js';
import { dseRegistry } from '../js/visuals/dse/registry.js';

const SYSTEMS = ['c64', 'amiga', 'atari'];
const WIDTH = 320;
const HEIGHT = 200;

function withSeededRandom(seed, fn) {
    const original = Math.random;
    let state = seed >>> 0;
    Math.random = () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return (state >>> 0) / 0x100000000;
    };
    try {
        return fn();
    } finally {
        Math.random = original;
    }
}

function normalizeOperation(value, seen = new WeakSet()) {
    if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 1e6) / 1e6 : String(value);
    if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'undefined') return value;
    if (ArrayBuffer.isView(value)) return Array.from(value, item => normalizeOperation(item, seen));
    if (Array.isArray(value)) return value.map(item => normalizeOperation(item, seen));
    if (typeof value === 'object') {
        if (seen.has(value)) return '[Circular]';
        seen.add(value);
        if (typeof value.width === 'number' && typeof value.height === 'number') {
            return { width: value.width, height: value.height };
        }
        return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalizeOperation(value[key], seen)]));
    }
    return String(value);
}

function createRecordingContext() {
    const ops = [];
    const target = {
        canvas: { width: WIDTH, height: HEIGHT },
        globalAlpha: 1,
        imageSmoothingEnabled: false,
        fillStyle: '#000000',
        strokeStyle: '#000000',
        lineWidth: 1,
        font: '10px monospace',
        textAlign: 'left',
        textBaseline: 'top',
        shadowBlur: 0,
        shadowColor: 'transparent',
        globalCompositeOperation: 'source-over',
        ops
    };
    const gradients = new Set(['createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern']);
    return new Proxy(target, {
        get(object, property) {
            if (property in object) return object[property];
            if (property === 'measureText') return text => ({ width: String(text || '').length * 8 });
            if (property === 'getImageData') return (x, y, width, height) => ({
                width: Math.max(1, Math.floor(width)),
                height: Math.max(1, Math.floor(height)),
                data: new Uint8ClampedArray(Math.max(1, Math.floor(width)) * Math.max(1, Math.floor(height)) * 4)
            });
            if (gradients.has(property)) return () => ({ addColorStop() {} });
            if (property === 'isPointInPath' || property === 'isPointInStroke') return () => false;
            const method = (...args) => {
                ops.push({
                    method: String(property),
                    args: normalizeOperation(args),
                    fillStyle: normalizeOperation(object.fillStyle),
                    strokeStyle: normalizeOperation(object.strokeStyle),
                    globalAlpha: object.globalAlpha,
                    globalCompositeOperation: object.globalCompositeOperation
                });
            };
            object[property] = method;
            return method;
        },
        set(object, property, value) {
            object[property] = value;
            return true;
        }
    });
}

function supportsSystem(entry, system) {
    return entry.metadata.systems.includes('all') || entry.metadata.systems.includes(system);
}

function createDse(entry) {
    const dse = new entry.Class();
    dse.state = 'playing';
    dse.stateTime = 1;
    if (typeof dse.setTrackInfo === 'function') {
        dse.setTrackInfo({
            name: 'Reaction Test', author: 'SceneDJ', type: 'TEST',
            currentSubsong: 1, startSong: 1, songs: 1
        });
    }
    if (typeof dse.resize === 'function') dse.resize(1280, 720);
    return dse;
}

function createMetrics(system, beatStarted, beatCount = 0) {
    const regs = new Uint8Array(33);
    for (let i = 0; i < regs.length; i++) regs[i] = (i * 37 + 19) & 255;
    if (system === 'atari') {
        regs[7] = 0x3f;
        regs[8] = 12;
        regs[9] = 10;
        regs[10] = 8;
        regs[13] = 10;
    }
    return {
        energy: 0.8,
        pulse: Float32Array.from([1]),
        beat: Float32Array.from([1, 0.8, 0.7, 0]),
        beatImpulse: Float32Array.from([0.9]),
        beatStarted,
        beatCount,
        beatStrength: 0.9,
        beatLevel: 3,
        smooth: Float32Array.from([0.8, 0.7, 0.6, 0]),
        channelBeat: Float32Array.from([0.8, 0.7, 0.6, 0]),
        channelBeatEnvelope: Float32Array.from([0.8, 0.7, 0.6, 0]),
        channelBeatImpulse: Float32Array.from([0.7, 0.6, 0.5, 0]),
        channelBeatStrength: Float32Array.from([0.8, 0.7, 0.6, 0]),
        channelBeatLevel: new Uint8Array([3, 2, 2, 0]),
        channelBeatStarted: new Uint8Array(4),
        tensionPct: 0.45,
        rawEnergyState: 'playing',
        system,
        regs,
        isClimaxLocked: false,
        climaxTimer: 0,
        climaxHoldTime: 12
    };
}

function renderReaction(entry, system, beatStarted, beatCount) {
    return withSeededRandom(0x51a7e000 ^ entry.Class.name.length ^ system.length, () => {
        const dse = createDse(entry);
        const ctx = createRecordingContext();
        dse.render(ctx, WIDTH, HEIGHT, 1, 'playing', 1, createMetrics(system, false, beatCount - 1));
        ctx.ops.length = 0;
        dse.render(ctx, WIDTH, HEIGHT, 1.04, 'playing', 1.04, createMetrics(system, beatStarted, beatCount));
        return ctx.ops;
    });
}

for (const entry of dseRegistry) {
    if (entry.metadata.isDisabled || entry.metadata.isVoid) continue;
    for (const system of SYSTEMS) {
        if (!supportsSystem(entry, system)) continue;
        test(`${entry.Class.name} (${system}) visibly reacts to an audible beat sequence`, () => {
            const changedBeats = [1, 2, 3, 4].filter(beatCount => {
                const quiet = renderReaction(entry, system, false, beatCount);
                const event = renderReaction(entry, system, true, beatCount);
                return !isDeepStrictEqual(event, quiet);
            });
            assert.ok(
                changedBeats.length > 0,
                `${entry.Class.name} must change its drawing operations on at least one of beats 1-4`
            );
        });
    }
}

test('StageManager immediately delivers an audible beat to every registered DSE at 12.5 Hz', () => {
    for (const entry of dseRegistry) {
        if (entry.metadata.isDisabled || entry.metadata.isVoid) continue;
        const system = entry.metadata.systems.includes('all') ? 'c64' : entry.metadata.systems[0];
        withSeededRandom(0x5eed1234, () => {
            const stage = new StageManager({
                createCanvas() {
                    const ctx = createRecordingContext();
                    return { width: WIDTH, height: HEIGHT, getContext: () => ctx };
                }
            });
            stage.setRefreshDivisor(4);
            const dse = createDse(entry);
            stage.activeDSEs.push(dse);
            let renders = 0;
            let delivered = null;
            const render = dse.render;
            dse.render = function (...args) {
                renders++;
                delivered = args[6].beatStarted;
                return render.apply(this, args);
            };
            const output = { imageSmoothingEnabled: false, drawImage() {} };
            const dynamics = {
                masterEnergy: Float32Array.from([0.8]),
                transientPulse: Float32Array.from([1]),
                beatEnvelope: Float32Array.from([1]),
                beatImpulse: Float32Array.from([0.9]),
                channelSmooth: Float32Array.from([0.8, 0.7, 0.6, 0]),
                channelBeatEnvelope: Float32Array.from([0.8, 0.7, 0.6, 0]),
                channelBeatImpulse: Float32Array.from([0.7, 0.6, 0.5, 0]),
                channelBeatStrength: Float32Array.from([0.8, 0.7, 0.6, 0]),
                channelBeatLevel: new Uint8Array([3, 2, 2, 0]),
                channelBeatStarted: new Uint8Array(4),
                rawEnergyState: 'playing',
                beatStarted: false,
                beatCount: 3,
                beatStrength: 0.9,
                beatLevel: 3
            };

            stage.renderAll(output, WIDTH, HEIGHT, 0, dynamics, { system }, {});
            assert.equal(renders, 1, `${entry.Class.name}: initial render`);
            stage.renderAll(output, WIDTH, HEIGHT, 0.04, dynamics, { system }, {});
            assert.equal(renders, 1, `${entry.Class.name}: quiet frame must remain cached`);

            dynamics.beatStarted = true;
            dynamics.beatCount = 4;
            stage.renderAll(output, WIDTH, HEIGHT, 0.04, dynamics, { system }, {});
            assert.equal(renders, 2, `${entry.Class.name}: audible beat must render between cache ticks`);
            assert.equal(delivered, true, `${entry.Class.name}: beatStarted must reach the DSE`);
        });
    }
});
