import test from 'node:test';
import assert from 'node:assert/strict';

import { PolyphaseResampler, TwoStagePolyphaseResampler } from '../js/worklets/lib/polyphase-resampler.js';
import { ST_YM_CLOCK } from '../js/worklets/lib/atari-timing.js';
import { CLOCKS_PER_TICK } from '../js/worklets/lib/ym2149.js';

const INPUT_RATE = 2000000;
const RATES = [44100, 48000, 96000];

function createResampler(outputRate) {
    return new TwoStagePolyphaseResampler(INPUT_RATE, outputRate, {
        attenuation: 96,
        passbandHz: 20000,
        maximumStopbandHz: outputRate * 0.5
    });
}

function stageResponseDb(stage, phase, frequency) {
    let real = 0.0;
    let imaginary = 0.0;
    const base = phase * stage.taps;
    for (let k = 0; k < stage.taps; k++) {
        const angle = -2.0 * Math.PI * frequency / stage.inputRate * k;
        const coefficient = stage.polyphaseTable[base + k];
        real += coefficient * Math.cos(angle);
        imaginary += coefficient * Math.sin(angle);
    }
    return 20.0 * Math.log10(Math.hypot(real, imaginary) + 1e-300);
}

function responseDb(resampler, phase, frequency) {
    return resampler.stages.reduce(
        (total, stage) => total + stageResponseDb(stage, phase, frequency), 0
    );
}

function render(input, outputRate) {
    const resampler = createResampler(outputRate);
    const frames = Math.ceil((input.length + 2 * resampler.groupDelaySeconds * INPUT_RATE) / resampler.step) + 8;
    const output = new Float32Array(frames);
    let inputIndex = 0;
    for (let frame = 0; frame < frames; frame++) {
        const cycles = resampler.beginSample();
        for (let cycle = 0; cycle < cycles; cycle++) {
            resampler.write(inputIndex < input.length ? input[inputIndex] : 0.0);
            inputIndex++;
        }
        output[frame] = resampler.process();
    }
    return { output, resampler };
}

function toneAmplitude(samples, frequency, sampleRate, start, count) {
    let cosCos = 0.0, sinSin = 0.0, cosSin = 0.0;
    let sampleCos = 0.0, sampleSin = 0.0;
    const end = Math.min(samples.length, start + count);
    for (let n = start; n < end; n++) {
        const angle = 2.0 * Math.PI * frequency / sampleRate * n;
        const cosine = Math.cos(angle);
        const sine = Math.sin(angle);
        cosCos += cosine * cosine;
        sinSin += sine * sine;
        cosSin += cosine * sine;
        sampleCos += samples[n] * cosine;
        sampleSin += samples[n] * sine;
    }
    const determinant = cosCos * sinSin - cosSin * cosSin;
    const cosineAmplitude = (sampleCos * sinSin - sampleSin * cosSin) / determinant;
    const sineAmplitude = (sampleSin * cosCos - sampleCos * cosSin) / determinant;
    return Math.hypot(cosineAmplitude, sineAmplitude);
}

test('every polyphase has unity DC gain and a flat measured passband', () => {
    const expectedTaps = new Map([[44100, [181, 493]], [48000, [163, 297]], [96000, [73, 87]]]);
    for (const outputRate of RATES) {
        const resampler = createResampler(outputRate);
        assert.equal(resampler.phases, 256);
        assert.deepEqual(resampler.stages.map(stage => stage.taps), expectedTaps.get(outputRate));
        assert.equal(resampler.stopbandHz, outputRate * 0.5);
        for (const stage of resampler.stages) {
            for (let phase = 0; phase < resampler.phases; phase++) {
                let sum = 0.0;
                let peak = 0.0;
                let peakIndex = 0;
                const base = phase * stage.taps;
                for (let k = 0; k < stage.taps; k++) {
                    const coefficient = stage.polyphaseTable[base + k];
                    assert.ok(Number.isFinite(coefficient));
                    sum += coefficient;
                    if (Math.abs(coefficient) > peak) {
                        peak = Math.abs(coefficient);
                        peakIndex = k;
                    }
                }
                assert.ok(Math.abs(sum - 1.0) < 0.00001, `DC ${outputRate}Hz phase ${phase}: ${sum}`);
                const expectedPeak = stage.groupDelayInput - (1 + phase / stage.phases);
                assert.ok(Math.abs(peakIndex - expectedPeak) <= 1.0, `impulse ${outputRate}Hz phase ${phase}: ${peakIndex}`);
            }
        }
        for (let phase = 0; phase < resampler.phases; phase++) {
            for (const frequency of [1000, 10000, 16000, 20000]) {
                const db = responseDb(resampler, phase, frequency);
                assert.ok(Math.abs(db) < 0.1, `${outputRate}Hz phase ${phase} at ${frequency}Hz: ${db}dB`);
            }
        }
    }
});

test('every polyphase reaches the 96dB stopband design target', () => {
    for (const outputRate of RATES) {
        const resampler = createResampler(outputRate);
        for (let phase = 0; phase < resampler.phases; phase++) {
            const db = responseDb(resampler, phase, resampler.stopbandHz);
            assert.ok(db < -95.9, `${outputRate}Hz phase ${phase}: ${db}dB`);
        }
    }
});

test('streamed passband tones remain unity and above-Nyquist tones are rejected', () => {
    const input = new Float32Array(400000);
    for (const outputRate of RATES) {
        for (let n = 0; n < input.length; n++) input[n] = Math.sin(2.0 * Math.PI * 20000 / INPUT_RATE * n);
        const passed = render(input, outputRate);
        const passAmplitude = toneAmplitude(passed.output, 20000, outputRate, 2048, 4096);
        assert.ok(Math.abs(passAmplitude - 1.0) < 0.01, `${outputRate}Hz passband amplitude ${passAmplitude}`);

        const stopbandFrequency = outputRate + 4000;
        for (let n = 0; n < input.length; n++) input[n] = Math.sin(2.0 * Math.PI * stopbandFrequency / INPUT_RATE * n);
        const rejected = render(input, outputRate);
        const aliasAmplitude = toneAmplitude(rejected.output, 4000, outputRate, 2048, 4096);
        const aliasDb = 20.0 * Math.log10(aliasAmplitude + 1e-300);
        assert.ok(aliasDb < -85, `${outputRate}Hz alias: ${aliasDb}dB`);
    }
});

test('impulse responses match their declared constant group delays', () => {
    const expectedDelayMs = new Map([
        [44100, 1.4395578231292516],
        [48000, 0.8113333333333332],
        [96000, 0.12997916666666667]
    ]);
    for (const outputRate of RATES) {
        const impulseIndex = 5000;
        const input = new Float32Array(16000);
        input[impulseIndex] = 1.0;
        const { output, resampler } = render(input, outputRate);
        let peakIndex = 0;
        let peak = -Infinity;
        for (let i = 0; i < output.length; i++) {
            if (Math.abs(output[i]) > peak) {
                peak = Math.abs(output[i]);
                peakIndex = i;
            }
        }
        const expected = (impulseIndex + resampler.groupDelaySeconds * INPUT_RATE) / resampler.step - 1.0;
        assert.ok(Math.abs(peakIndex - expected) <= 1.0, `${outputRate}Hz peak ${peakIndex}, expected ${expected}`);
        assert.ok(Math.abs(resampler.groupDelaySeconds * 1000 - expectedDelayMs.get(outputRate)) < 1e-12);
    }
});

test('the short filter before the half-band stage keeps the audible band and stops what would fold into it', () => {
    const stepRate = ST_YM_CLOCK / CLOCKS_PER_TICK;
    for (const outputRate of [88200, 96000, 192000]) {
        const resampler = new PolyphaseResampler(stepRate, outputRate, { isPrefilter: true });
        assert.ok(resampler.taps < 40, `${resampler.taps} taps`);
        for (let phase = 0; phase < resampler.phases; phase += 16) {
            for (const frequency of [1000, 10000, 20000]) assert.ok(Math.abs(stageResponseDb(resampler, phase, frequency)) < 0.1, `${outputRate} Hz at ${frequency} Hz`);
        }
        // Dieser Ton läge nach dem Umrechnen bei 2 kHz.
        const frequency = outputRate < stepRate / 2 ? outputRate - 2000 : stepRate - outputRate - 2000;
        const output = new Float32Array(8192);
        for (let i = 0, n = 0; i < output.length; i++) {
            for (let left = resampler.beginSample(); left > 0; left--) resampler.write(Math.sin(2 * Math.PI * frequency / stepRate * n++));
            output[i] = resampler.process();
        }
        const folded = 20 * Math.log10(toneAmplitude(output, 2000, outputRate, 2048, 4096));
        // Über 125 kHz misst der kurze Filter ungenauer; was dort liegt, ist selbst schon 35 dB leiser als der Ton.
        assert.ok(folded < (outputRate < stepRate / 2 ? -85 : -70), `${outputRate} Hz: ${folded.toFixed(1)} dB`);
    }
});
