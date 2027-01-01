import test from 'node:test';
import assert from 'node:assert/strict';

import { FftAnalyzer } from '../js/visuals/components/fft-analyzer.js';
import { Oscilloscope } from '../js/visuals/components/oscilloscope.js';

class FakeContext {
    constructor(canvas) {
        this.canvas = canvas;
        this.fillRectCalls = 0;
        this.drawImageCalls = 0;
        this.selfDrawImageCalls = 0;
        this.strokeCalls = 0;
        this.imageSmoothingEnabled = true;
        this.globalAlpha = 1;
        this.globalCompositeOperation = 'source-over';
        this.stateStack = [];
    }

    fillRect(...args) {
        assertNumeric(args);
        assert.ok(args[2] >= 0 && args[3] >= 0, 'negative fillRect size');
        this.fillRectCalls++;
    }

    drawImage(source, ...args) {
        assert.ok(source.width > 0 && source.height > 0, 'zero-sized drawImage source');
        assertNumeric(args);
        this.drawImageCalls++;
        if (source === this.canvas) this.selfDrawImageCalls++;
    }

    beginPath() {}
    moveTo(...args) { assertNumeric(args); }
    lineTo(...args) { assertNumeric(args); }
    stroke() { this.strokeCalls++; }
    arc(...args) { assertNumeric(args); }
    fill() {}
    fillText() {}
    clearRect(...args) {
        assertNumeric(args);
        assert.ok(args[2] >= 0 && args[3] >= 0, 'negative clearRect size');
    }
    scale(...args) { assertNumeric(args); }
    save() {
        this.stateStack.push({
            globalAlpha: this.globalAlpha,
            globalCompositeOperation: this.globalCompositeOperation,
            shadowBlur: this.shadowBlur
        });
    }
    restore() {
        const state = this.stateStack.pop();
        if (!state) return;
        Object.assign(this, state);
    }
}

class FakeCanvas {
    constructor() {
        this.width = 300;
        this.height = 150;
        this.context = new FakeContext(this);
    }

    getContext() {
        return this.context;
    }
}

function assertNumeric(values) {
    for (const value of values) {
        assert.ok(Number.isFinite(value), `non-finite canvas argument: ${value}`);
    }
}

globalThis.document = {
    createElement(name) {
        assert.equal(name, 'canvas');
        return new FakeCanvas();
    }
};

function createFixture() {
    let spectrum = (bin) => -30 - (bin % 97) * 0.4;
    const buffers = [];
    const timeBuffers = [];
    let readCount = 0;
    let timeReadCount = 0;
    let waveformPhase = 0;
    let waveform = (sample, phase) => Math.sin((sample + phase) * Math.PI * 2 / 48) + 0.2;
    const analyser = {
        frequencyBinCount: 2048,
        fftSize: 4096,
        getFloatFrequencyData(array) {
            readCount++;
            buffers.push(array);
            for (let i = 0; i < array.length; i++) array[i] = spectrum(i);
        },
        getFloatTimeDomainData(array) {
            timeReadCount++;
            timeBuffers.push(array);
            for (let i = 0; i < array.length; i++) array[i] = waveform(i, waveformPhase);
            waveformPhase += 19;
        }
    };
    let oscValue = 0;
    let playing = true;
    const getters = {
        getAnalyserNode: () => analyser,
        getAudioContext: () => ({ sampleRate: 48000 }),
        getIsPlaying: () => playing,
        getTrackData: () => ({ length: 180 }),
        getCurrentOscValue: () => oscValue
    };
    return {
        getters,
        buffers,
        timeBuffers,
        setSpectrum(value) { spectrum = value; },
        setOscValue(value) { oscValue = value; },
        setWaveform(value) { waveform = value; },
        setPlaying(value) { playing = value; },
        get readCount() { return readCount; },
        get timeReadCount() { return timeReadCount; }
    };
}

function renderFftAtRate(fft, fixture, width, height, frames, dt) {
    const ctx = new FakeCanvas().getContext('2d');
    for (let i = 0; i < frames; i++) {
        fft.render(ctx, width, height, fixture.getters, 'c64', dt);
    }
}

test('FFT reuses its analyser buffer and samples once per frame, at most 75 times a second', () => {
    const fixture = createFixture();
    const fft = new FftAnalyzer();
    renderFftAtRate(fft, fixture, 1280, 480, 120, 1 / 60);

    assert.equal(fixture.readCount, 120);
    const fast = createFixture();
    renderFftAtRate(new FftAnalyzer(), fast, 1280, 480, 120, 1 / 120);
    assert.equal(fast.readCount, 60);
    assert.equal(new Set(fixture.buffers).size, 1);
    assert.equal(fft.dataArray.length, 2048);
    assert.equal(fixture.getters.getAnalyserNode().smoothingTimeConstant, 0);
});

test('FFT logarithmic bin ranges stay ordered and inside the analyser buffer', () => {
    const fixture = createFixture();
    const fft = new FftAnalyzer();
    renderFftAtRate(fft, fixture, 1280, 480, 2, 1 / 60);

    for (let i = 0; i < fft.barCount; i++) {
        assert.ok(fft.exactBinRanges[i] >= 1);
        assert.ok(fft.exactBinRanges[i] < fft.exactBinRanges[i + 1]);
        assert.ok(fft.exactBinRanges[i + 1] <= fixture.getters.getAnalyserNode().frequencyBinCount);
    }
});

test('FFT peak hold and gravity are independent of display refresh rate', () => {
    const fastFixture = createFixture();
    const slowFixture = createFixture();
    const fast = new FftAnalyzer();
    const slow = new FftAnalyzer();

    renderFftAtRate(fast, fastFixture, 1280, 480, 60, 1 / 120);
    renderFftAtRate(slow, slowFixture, 1280, 480, 15, 1 / 30);
    fastFixture.setSpectrum(() => -Infinity);
    slowFixture.setSpectrum(() => -Infinity);
    renderFftAtRate(fast, fastFixture, 1280, 480, 60, 1 / 120);
    renderFftAtRate(slow, slowFixture, 1280, 480, 15, 1 / 30);

    for (let i = 0; i < fast.barCount; i++) {
        assert.ok(Math.abs(fast.peaks[i] - slow.peaks[i]) <= 0.07);
        assert.ok(Math.abs(fast.levels[i] - slow.levels[i]) < 0.08);
    }
});

// Ein einzelner Ton im Band von 1 kHz, alles andere weit darunter
const toneAt = (db) => (bin) => (bin === Math.round(1000 / (48000 / 4096)) ? db : -160);

test('FFT shows decibels: a voice 12 dB quieter stands one division lower', () => {
    const settle = (spectrum) => {
        const fixture = createFixture();
        fixture.setSpectrum(spectrum);
        const fft = new FftAnalyzer();
        renderFftAtRate(fft, fixture, 1280, 480, 120, 1 / 60);
        return fft;
    };
    const loudBin = Math.round(1000 / (48000 / 4096));
    const quietBin = Math.round(4000 / (48000 / 4096));
    const bandOf = (fft, bin) => fft.exactBinRanges.findIndex((from, i) => bin >= from && bin <= fft.exactBinRanges[i + 1]);
    const heights = [-32, -44].map((db) => {
        const fft = settle((bin) => (bin === loudBin ? -20 : (bin === quietBin ? db : -160)));
        return fft.levels[bandOf(fft, quietBin)];
    });
    assert.ok(Math.abs(heights[0] - heights[1] - 12 / 48) < 0.01, `Abstand ${heights[0] - heights[1]}`);
    const loud = settle(toneAt(-12));
    const quiet = settle(toneAt(-32));
    assert.ok(Math.abs(Math.max(...loud.levels) - Math.max(...quiet.levels)) < 0.02, 'leise Stücke nutzen die ganze Höhe');
    assert.ok(Math.max(...loud.levels) < 1, 'und laute stoßen nicht oben an');
});

test('FFT survives digital silence and rises again afterwards', () => {
    const fixture = createFixture();
    fixture.setSpectrum(() => -Infinity);
    const fft = new FftAnalyzer();
    renderFftAtRate(fft, fixture, 1280, 480, 30, 1 / 60);
    assert.ok(fft.levels.every((level) => level === 0));
    fixture.setSpectrum(toneAt(-20));
    renderFftAtRate(fft, fixture, 1280, 480, 30, 1 / 60);
    assert.ok(Math.max(...fft.levels) > 0.8);
    assert.ok([...fft.levels, ...fft.peaks, fft.ceilingDb].every(Number.isFinite));
});

test('FFT keeps its cached grid instance and handles zero-sized frames', () => {
    const fixture = createFixture();
    const fft = new FftAnalyzer();
    const ctx = new FakeCanvas().getContext('2d');
    fft.render(ctx, 800, 400, fixture.getters, 'c64', 1 / 60);
    const grid = fft.staticGrid;
    const key = fft.layoutKey;

    fft.render(ctx, 800, 400, fixture.getters, 'c64', 1 / 60);
    assert.equal(fft.staticGrid, grid);
    assert.equal(fft.layoutKey, key);
    fft.render(ctx, 0, 0, fixture.getters, 'c64', 1 / 60);
    fft.render(ctx, 390, 296, fixture.getters, 'c64', 1 / 60);
    assert.equal(fft.staticGrid, grid);
    assert.equal(fft.width, 390);
    assert.equal(fft.height, 296);
});

test('Oscilloscope leaves a phosphor trace and never self-copies a surface', () => {
    const fixture = createFixture();
    const osc = new Oscilloscope(1280, 480);
    const ctx = new FakeCanvas().getContext('2d');
    for (let i = 0; i < 120; i++) {
        osc.render(ctx, 1280, 480, fixture.getters, '#6c5eb5', 1 / 60);
    }

    assert.equal(osc.offscreenCtx.selfDrawImageCalls, 0);
    assert.equal(osc.memoryCtx.selfDrawImageCalls, 0);
    assert.ok(osc.captureCount > 0);
    assert.equal(osc.hasMemory, true);
});

test('Oscilloscope captures PCM once per step and caps fast displays at about 60 Hz', () => {
    function countCaptures(frames, dt) {
        const fixture = createFixture();
        const osc = new Oscilloscope(640, 320);
        const ctx = new FakeCanvas().getContext('2d');
        for (let i = 0; i < frames; i++) {
            osc.render(ctx, 640, 320, fixture.getters, '#6c5eb5', dt);
        }
        assert.equal(osc.windowSampleCount, 1536);
        assert.equal(new Set(fixture.timeBuffers).size, 1, 'analyser buffer was reallocated');
        assert.equal(osc.timeDomainData.length, 4096);
        return fixture.timeReadCount;
    }

    assert.equal(countCaptures(120, 1 / 120), 60);
    assert.equal(countCaptures(60, 1 / 60), 60);
    assert.equal(countCaptures(30, 1 / 30), 30);
});

test('Oscilloscope removes DC and locks to an interpolated rising zero crossing', () => {
    const fixture = createFixture();
    fixture.setWaveform(sample => Math.sin(sample * Math.PI * 2 / 96) + 0.35);
    const osc = new Oscilloscope(640, 320);
    const analyser = fixture.getters.getAnalyserNode();
    osc.configureAnalyser(analyser, fixture.getters.getAudioContext());
    osc.captureWaveform(analyser);

    assert.equal(osc.triggered, true);
    assert.ok(osc.triggerPosition > 0 && !Number.isInteger(osc.triggerPosition));
    const mean = osc.timeDomainData.reduce((sum, value) => sum + value, 0) / osc.timeDomainData.length;
    assert.ok(Math.abs(mean) < 1e-7);
    // Getriggert wird auf dem tiefpassgefilterten Signal (HF-Reject), nicht auf den Rohdaten.
    assert.ok(Math.abs(osc.triggerFilterBuf[Math.floor(osc.triggerPosition)]) < 0.1);
});

test('Oscilloscope min/max raster preserves single-sample impulses', () => {
    const fixture = createFixture();
    fixture.setWaveform(sample => sample === 500 ? 1 : sample === 501 ? -1 : 0);
    const osc = new Oscilloscope(1280, 480);
    const analyser = fixture.getters.getAnalyserNode();
    osc.configureAnalyser(analyser, fixture.getters.getAudioContext());
    osc.setOptions({ triggerMode: 'free', gainMode: 'fixed' }); // Fenster beginnt bei Sample 0
    osc.captureWaveform(analyser);

    // Volle Auflösung: die beiden Impuls-Samples dürfen in benachbarten Spalten liegen.
    const up = Math.floor(500 / osc.windowSampleCount * osc.offscreen.width);
    const down = Math.floor(501 / osc.windowSampleCount * osc.offscreen.width);
    assert.ok(osc.columnMax[up] > 0.9);
    assert.ok(osc.columnMin[down] < -0.9);
    assert.ok(Math.max(osc.columnBottom[up], osc.columnBottom[down])
        - Math.min(osc.columnTop[up], osc.columnTop[down]) > osc.offscreen.height * 0.7);
    assert.ok(new Set(osc.columnMid).size <= 160);
});

test('Oscilloscope uses a bounded spark pool and survives clear and resize', () => {
    const fixture = createFixture();
    const osc = new Oscilloscope(640, 320);
    const ctx = new FakeCanvas().getContext('2d');
    for (let i = 0; i < 300; i++) {
        osc.render(ctx, 640, 320, fixture.getters, '#6c5eb5', 1 / 60);
    }
    assert.equal(osc.sparks.length, 128);
    assert.ok(osc.sparks.every(spark => Number.isFinite(spark.x) && Number.isFinite(spark.y)));
    assert.ok(osc.hasMemory);

    osc.resize(390, 296);
    assert.ok(osc.hasMemory, 'resize discarded the persistent reference trace');
    osc.render(ctx, 390, 296, fixture.getters, '#6c5eb5', 1 / 60);
    assert.equal(osc.width, 390);
    assert.equal(osc.height, 296);
    assert.equal(osc.offscreen.width, 390); // volle Auflösung
    assert.equal(osc.offscreen.height, 296);
    assert.equal(osc.memory.width, 390);
    assert.equal(osc.memory.height, 296);

    osc.clear();
    assert.equal(osc.sweepActive, false);
    assert.equal(osc.hasMemory, false);
    assert.equal(osc.captureCount, 0);
    assert.equal(osc.triggered, false);
    assert.ok(osc.sparks.every(spark => spark.life === 0));
    osc.render(ctx, 0, 0, fixture.getters, '#6c5eb5', 1 / 60);
    osc.resize(0, 0);
});
