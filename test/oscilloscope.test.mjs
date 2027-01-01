import test from 'node:test';
import assert from 'node:assert/strict';
import { Oscilloscope } from '../js/visuals/components/oscilloscope.js';

function createMockCanvas() {
    const calls = [];
    const ctx = {
        imageSmoothingEnabled: true,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        shadowBlur: 0,
        fillStyle: '#000000',
        strokeStyle: '#000000',
        lineWidth: 1,
        lineCap: 'butt',
        save() { calls.push(['save']); },
        restore() { calls.push(['restore']); },
        clearRect(x, y, w, h) { calls.push(['clearRect', x, y, w, h]); },
        fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
        fillText(text) { calls.push(['fillText', text]); },
        drawImage(img, ...args) { calls.push(['drawImage', img, ...args]); },
        beginPath() { calls.push(['beginPath']); },
        moveTo(x, y) { calls.push(['moveTo', x, y]); },
        lineTo(x, y) { calls.push(['lineTo', x, y]); },
        arc(x, y, r, s, e) { calls.push(['arc', x, y, r, s, e]); },
        fill() { calls.push(['fill']); },
        stroke() { calls.push(['stroke']); }
    };

    return {
        width: 0,
        height: 0,
        calls,
        getContext() {
            return ctx;
        }
    };
}

function createSineGetters(frequency = 220, amplitude = 0.5, sampleRate = 48000, fftSize = 2048, phaseOffset = 0.37) {
    const analyser = {
        fftSize,
        getFloatTimeDomainData(target) {
            for (let i = 0; i < target.length; i++) {
                target[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate + phaseOffset);
            }
        }
    };
    const audioCtx = { sampleRate };
    return {
        getTrackData: () => ({ length: 100 }),
        getIsPlaying: () => true,
        getAnalyserNode: () => analyser,
        getAudioContext: () => audioCtx
    };
}

function createSquareStepGetters(sampleRate = 48000, fftSize = 2048) {
    const analyser = {
        fftSize,
        getFloatTimeDomainData(target) {
            for (let i = 0; i < target.length; i++) {
                target[i] = (i % 64) < 32 ? -0.9 : 0.9;
            }
        }
    };
    const audioCtx = { sampleRate };
    return {
        getTrackData: () => ({ length: 100 }),
        getIsPlaying: () => true,
        getAnalyserNode: () => analyser,
        getAudioContext: () => audioCtx
    };
}

test('Oscilloscope initializes with exact backward-compatible defaults', () => {
    const osc = new Oscilloscope(320, 120, { createCanvas: createMockCanvas });
    assert.deepEqual(osc.getOptions(), {
        gain: 1.24,
        gainMode: 'auto',
        timeWindowMs: 32,
        persistence: 0.5,
        bloom: 0.52,
        graticule: 0.55,
        beamMode: 'sparks',
        sparkCount: 128,
        triggerMode: 'auto',
        phosphorTint: 'system'
    });
});

test('Oscilloscope captures playable SNDH with unknown duration but not an empty track', () => {
    const outCtx = createMockCanvas().getContext();
    const sndhGetters = createSineGetters();
    sndhGetters.getTrackData = () => ({
        length: 0,
        isSndhFile: true,
        sndh: { format: 'SNDH' },
        metadata: { unknownDuration: true }
    });
    const sndhOsc = new Oscilloscope(320, 120, { createCanvas: createMockCanvas });

    sndhOsc.render(outCtx, 320, 120, sndhGetters, '#55ff55', 0.016);
    assert.equal(sndhOsc.captureCount, 1);
    assert.ok(sndhOsc.signalRms > 0.1);
    assert.equal(sndhOsc.hasCurrentTrace, true);

    const emptyGetters = createSineGetters();
    emptyGetters.getTrackData = () => ({ length: 0 });
    const emptyOsc = new Oscilloscope(320, 120, { createCanvas: createMockCanvas });
    emptyOsc.render(outCtx, 320, 120, emptyGetters, '#55ff55', 0.016);
    assert.equal(emptyOsc.captureCount, 0);
    assert.equal(emptyOsc.hasCurrentTrace, false);
});

test('Oscilloscope clamps numeric bounds and rejects invalid enums in setOptions', () => {
    const osc = new Oscilloscope(320, 120, { createCanvas: createMockCanvas });

    osc.setOptions({
        gain: 99,
        timeWindowMs: 2,
        persistence: -4,
        bloom: 3.5,
        graticule: NaN,
        beamMode: 'plasma-cannon',
        gainMode: 'turbo',
        sparkCount: 100000,
        triggerMode: 'unknown',
        phosphorTint: 'ultraviolet'
    });

    assert.deepEqual(osc.getOptions(), {
        gain: 2.5,
        gainMode: 'auto',
        timeWindowMs: 8,
        persistence: 0,
        bloom: 1,
        graticule: 0.55,
        beamMode: 'sparks',
        sparkCount: 512,
        triggerMode: 'auto',
        phosphorTint: 'system'
    });

    osc.setOptions({ gain: 1.8 });
    assert.equal(osc.getOptions().timeWindowMs, 8);
    assert.equal(osc.getOptions().gain, 1.8);
});

test('Oscilloscope updates timeWindowMs immediately and protects trigger headroom at high sample rates', () => {
    const outCanvas = createMockCanvas();
    const outCtx = outCanvas.getContext();
    const osc = new Oscilloscope(1440, 120, { createCanvas: createMockCanvas });
    const getters = createSineGetters(220, 0.5, 48000, 2048);

    osc.render(outCtx, 1440, 120, getters, '#55ff55', 0.016);
    assert.equal(osc.windowSampleCount, Math.round(48000 * 0.032));

    osc.setOptions({ timeWindowMs: 10 });
    assert.equal(osc.windowSampleCount, Math.round(48000 * 0.01));

    const highRateGetters = createSineGetters(220, 0.5, 192000, 2048);
    osc.setOptions({ timeWindowMs: 36 });
    osc.render(outCtx, 1440, 120, highRateGetters, '#55ff55', 0.016);
    assert.ok(osc.windowSampleCount <= 2048 - 64);
});

test('Oscilloscope shows fewer divisions on narrow screens and keeps the time per division', () => {
    for (const [width, pixelRatio, divisions] of [[1440, 1, 10], [780, 2, 6], [640, 2, 4], [844, 1, 10]]) {
        const osc = new Oscilloscope(width, 120, { createCanvas: createMockCanvas });
        osc.render(createMockCanvas().getContext(), width, 120, createSineGetters(220, 0.5, 48000, 2048), '#55ff55', 0.016, pixelRatio);
        assert.equal(osc.divisions, divisions, `${width}px`);
        assert.equal(osc.windowSampleCount, Math.round(48000 * 0.0032 * divisions), `${width}px: 3,2 ms je Feld`);
    }
});

test('Oscilloscope triggerMode toggles between auto correlation lock and free run', () => {
    const outCanvas = createMockCanvas();
    const outCtx = outCanvas.getContext();
    const osc = new Oscilloscope(320, 120, { createCanvas: createMockCanvas });
    const getters = createSineGetters(220, 0.6, 48000, 2048, 0.41);

    osc.render(outCtx, 320, 120, getters, '#55ff55', 0.016);
    assert.equal(osc.triggered, true);
    assert.ok(osc.triggerPosition > 0);

    osc.setOptions({ triggerMode: 'free' });
    osc.render(outCtx, 320, 120, getters, '#55ff55', 0.016);
    assert.equal(osc.triggered, false);
    assert.equal(osc.triggerPosition, 0);

    osc.setOptions({ triggerMode: 'auto' });
    assert.equal(osc.captureCount, 0);
    osc.render(outCtx, 320, 120, getters, '#55ff55', 0.016);
    assert.equal(osc.triggered, true);
});

test('Oscilloscope respects bloom, persistence, graticule, beamMode, and phosphorTint toggles', () => {
    const outCanvas = createMockCanvas();
    const outCtx = outCanvas.getContext();
    const osc = new Oscilloscope(320, 120, { createCanvas: createMockCanvas });
    const getters = createSquareStepGetters();

    // Mit Sparks-Modus mehrere Sweeps fahren, damit sicher Funken erzeugt werden
    for (let i = 0; i < 40; i++) {
        osc.render(outCtx, 320, 120, getters, '#ff8800', 0.016);
    }

    osc.setOptions({
        bloom: 0,
        persistence: 0,
        graticule: 0,
        beamMode: 'off',
        phosphorTint: 'p11'
    });
    assert.equal(osc.hasActiveSparks, false);
    assert.equal(osc.hasMemory, false);

    outCanvas.calls.length = 0;
    osc.render(outCtx, 320, 120, getters, '#ff8800', 0.016);

    assert.equal(osc.colorKey, '#4ce6ff');
    const drawImageTargets = outCanvas.calls
        .filter(([fn]) => fn === 'drawImage')
        .map(([, img]) => img);

    assert.equal(drawImageTargets.includes(osc.graticule), false);
    assert.equal(drawImageTargets.includes(osc.bloom), false);
    assert.equal(drawImageTargets.includes(osc.memory), false);
    assert.equal(drawImageTargets.includes(osc.offscreen), true);

    const arcCalls = outCanvas.calls.filter(([fn]) => fn === 'arc');
    assert.equal(arcCalls.length, 0);

    osc.setOptions({ phosphorTint: 'system' });
    osc.render(outCtx, 320, 120, getters, '#ff8800', 0.016);
    assert.equal(osc.colorKey, '#ff8800');
});

test('Oscilloscope handles zero dimensions, resizing, and gain scaling without errors', () => {
    const outCanvas = createMockCanvas();
    const outCtx = outCanvas.getContext();
    const osc = new Oscilloscope(0, 0, { createCanvas: createMockCanvas });
    const getters = createSineGetters(220, 0.25);

    osc.render(outCtx, 0, 0, getters, '#55ff55', 0.016);
    osc.resize(320, 120);
    osc.setOptions({ gain: 0.5 });
    osc.render(outCtx, 320, 120, getters, '#55ff55', 0.016);
    const lowSpan = Math.max(...osc.columnBottom.map((b, i) => b - osc.columnTop[i]));

    osc.setOptions({ gain: 2.5 });
    osc.render(outCtx, 320, 120, getters, '#55ff55', 0.016);
    const highSpan = Math.max(...osc.columnBottom.map((b, i) => b - osc.columnTop[i]));

    assert.ok(highSpan > lowSpan);
    assert.ok(Number.isFinite(osc.beamX) && Number.isFinite(osc.beamY));
    osc.clear();
});

const TWO_PULSES = (at) => (at % 436 < 218 ? 0.6 : -0.6) + (at % 173 < 60 ? 0.4 : -0.4);

// Eine Welle, die weiterläuft: position rückt je Bild um ein Sechzigstel vor.
function createVoicesGetters(level, frameSamples = 800, wave = TWO_PULSES) {
    const getters = createSineGetters(220, 0.5, 48000, 4096);
    let position = 0;
    getters.getAnalyserNode().getFloatTimeDomainData = (target) => {
        for (let i = 0; i < target.length; i++) target[i] = level * wave(position + i);
        position += frameSamples;
    };
    return getters;
}

const traceHeight = (osc) => Math.max(...osc.columnBottom) - Math.min(...osc.columnTop);

function run(osc, getters, frames, dt = 1 / 60) {
    const ctx = createMockCanvas().getContext();
    for (let i = 0; i < frames; i++) osc.render(ctx, 640, 300, getters, '#55ff55', dt);
}

test('Oscilloscope shows quiet and loud tunes at about the same height', () => {
    const height = (level, options = {}) => {
        const osc = new Oscilloscope(640, 300, { createCanvas: createMockCanvas, ...options });
        run(osc, createVoicesGetters(level), 30);
        return traceHeight(osc) / 300;
    };
    const [quiet, loud] = [height(0.09), height(0.8)];
    assert.ok(quiet > 0.35 && loud < 0.8, `leise ${quiet}, laut ${loud}`);
    assert.ok(Math.abs(quiet - loud) < 0.12, `leise ${quiet}, laut ${loud}`);
    assert.ok(height(0.09, { gainMode: 'fixed' }) < 0.12, 'ohne Automatik zählt der rohe Pegel');
});

test('Oscilloscope does not pull silence up to noise', () => {
    const osc = new Oscilloscope(640, 300, { createCanvas: createMockCanvas });
    run(osc, createVoicesGetters(0.0005), 60);
    assert.ok(traceHeight(osc) <= 3);
    assert.equal(osc.triggered, false);
    assert.ok(osc.sparks.every((spark) => spark.life === 0));
});

test('Oscilloscope holds chords still although their zero crossings wander', () => {
    const chords = {
        'drei Pulswellen': (at) => (at % 436 < 90 ? 0.5 : -0.5) + (at % 346 < 173 ? 0.5 : -0.5) + (at % 145 < 50 ? 0.4 : -0.4),
        'drei Sinustöne': (at) => [131, 196, 330].reduce((sum, hz) => sum + 0.5 * Math.sin(at / 48000 * 2 * Math.PI * hz), 0)
    };
    const normalized = (wave) => {
        const mean = wave.reduce((sum, value) => sum + value, 0) / wave.length;
        const length = Math.hypot(...wave.map((value) => value - mean));
        return wave.map((value) => (value - mean) / length);
    };
    for (const [name, wave] of Object.entries(chords)) {
        const osc = new Oscilloscope(640, 300, { createCanvas: createMockCanvas });
        const getters = createVoicesGetters(0.4, 800, wave);
        run(osc, getters, 10);
        let worst = 1;
        for (let i = 0; i < 150; i++) {
            const before = normalized(Float64Array.from(osc.columnMid));
            run(osc, getters, 1);
            const now = normalized(Float64Array.from(osc.columnMid));
            worst = Math.min(worst, now.reduce((sum, value, k) => sum + value * before[k], 0));
        }
        assert.ok(worst > 0.75, `${name}: Übereinstimmung mit dem Bild davor nur ${worst.toFixed(2)}`);
    }
});

test('Oscilloscope keeps about as many sparks alive as the setting asks for', () => {
    const alive = (sparkCount, dt = 1 / 60) => {
        const osc = new Oscilloscope(640, 300, { createCanvas: createMockCanvas, sparkCount });
        const getters = createVoicesGetters(0.5, 48000 * dt);
        run(osc, getters, Math.round(1.5 / dt), dt);
        let sum = 0;
        for (let i = 0; i < 30; i++) {
            run(osc, getters, 1, dt);
            sum += osc.sparks.filter((spark) => spark.life > 0).length / 30;
        }
        assert.equal(osc.sparks.length, sparkCount);
        return sum / sparkCount;
    };
    for (const count of [16, 128, 512]) {
        const share = alive(count);
        assert.ok(share > 0.5 && share <= 1, `${count} eingestellt, ${Math.round(share * 100)} % davon leben`);
    }
    assert.ok(Math.abs(alive(128, 1 / 60) - alive(128, 1 / 120)) < 0.12, 'unabhängig von der Bildrate');

    const osc = new Oscilloscope(640, 300, { createCanvas: createMockCanvas, sparkCount: 256 });
    const getters = createVoicesGetters(0.5);
    run(osc, getters, 60);
    osc.setOptions({ sparkCount: 32 });
    assert.ok(osc.sparks.length === 32 && osc.sparks.every((spark) => spark.life > 0), 'die jüngsten Funken bleiben');
    osc.setOptions({ beamMode: 'spot' });
    run(osc, getters, 5);
    assert.ok(osc.sparks.every((spark) => spark.life === 0));
});

test('Oscilloscope labels its grid with the time per division', () => {
    const canvases = [];
    const osc = new Oscilloscope(640, 300, { createCanvas: () => canvases[canvases.push(createMockCanvas()) - 1] });
    run(osc, createVoicesGetters(0.5), 1);
    const texts = () => canvases.flatMap((canvas) => canvas.calls).filter(([name]) => name === 'fillText').map(([, text]) => text);
    assert.equal(texts().at(-1), '3.2 ms/DIV');
    osc.setOptions({ timeWindowMs: 20 });
    assert.equal(texts().at(-1), '2.0 ms/DIV');
});
