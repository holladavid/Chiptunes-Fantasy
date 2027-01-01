// Der SID gegen die Referenz (libresidfp, als fertiges Programm vermessen; siehe tools/reference).
// Der Digitalteil muss Takt für Takt stimmen, der Analogteil so gut, wie das Modell eingemessen ist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { SIDChip } from '../js/worklets/lib/sid-chip.js';
import { SidLight } from '../js/worklets/lib/sid-light.js';
import { bandLevels } from './helpers/spectrum.mjs';
import { AUDIO_CASES, DIGITAL_CASES, QUIET_CYCLES } from '../tools/reference/sid-cases.mjs';

const reference = JSON.parse(readFileSync(new URL('./fixtures/sid-chip-reference.json', import.meta.url), 'utf8'));
const CLOCK = 985248;

const findCase = (cases, { name, model }) => cases.find(entry => entry.name === name && entry.model === model);

function decodeRuns(text) {
    return Uint8Array.from(text.split(' ').flatMap(run => {
        const [value, count] = run.split('*').map(Number);
        return Array(count).fill(value);
    }));
}

function play(chip, { cycles, events }, onCycle) {
    let next = 0;
    for (let cycle = 0; cycle < cycles; cycle++) {
        for (; next < events.length && events[next][0] <= cycle; next++) chip.writeReg(events[next][1], events[next][2]);
        chip.clock();
        onCycle(cycle);
    }
}

for (const expected of reference.digital) {
    const field = expected.env3 ? 'env3' : 'osc3';
    test(`SID ${expected.model} ${expected.name}: ${field.toUpperCase()} matches the reference in every cycle`, () => {
        const entry = findCase(DIGITAL_CASES, expected);
        const chip = new SIDChip(`MOS${expected.model}`, CLOCK);
        // Die Referenz beginnt mit einem um sieben Takte weiter gelaufenen Ratenzähler.
        for (const voice of chip.voices) voice.rate_counter = 7;
        const wanted = decodeRuns(expected[field]);
        let wrong = 0, first = null;
        play(chip, entry, cycle => {
            if (cycle <= QUIET_CYCLES) return; // davor räumen beide Seiten nur auf
            const value = field === 'env3' ? chip.voices[2].env8Bit : chip.voices[2].waveOut8Bit;
            if (value !== wanted[cycle]) {
                wrong++;
                first ??= `Takt ${cycle}: ${value} statt ${wanted[cycle]}`;
            }
        });
        assert.equal(wrong, 0, first);
    });
}

// Signal zu Abweichung in dB, ohne Pegelangleich
function accuracy(actual, wanted, from) {
    let signal = 0, error = 0;
    for (let i = from; i < wanted.length; i++) {
        signal += wanted[i] ** 2;
        error += (actual[i] - wanted[i]) ** 2;
    }
    return 10 * Math.log10(signal / error);
}

function referenceSamples(expected) {
    const bytes = Buffer.from(expected.samples, 'base64');
    return Float64Array.from({ length: bytes.length / 2 }, (_, i) => bytes.readInt16LE(i * 2) / 32768);
}

for (const expected of reference.audio) {
    const entry = findCase(AUDIO_CASES, expected);
    const from = QUIET_CYCLES / reference.stride;

    test(`SID ${expected.model} ${expected.name}: the analogue output follows the reference`, t => {
        const chip = new SIDChip(`MOS${expected.model}`, CLOCK);
        const out = new Float64Array(Math.floor(entry.cycles / reference.stride));
        play(chip, entry, cycle => { out[Math.floor(cycle / reference.stride)] += chip.outputSample / reference.stride; });
        const db = accuracy(out, referenceSamples(expected), from);
        t.diagnostic(`${db.toFixed(1)} dB`);
        assert.ok(db >= 26, `${db.toFixed(1)} dB`);
    });

    // Die sparsame Rechnung mittelt über zehn Takte, einzelne Flanken liegen daher anders. Der Klang muss stimmen.
    test(`SID ${expected.model} ${expected.name}: the light engine has the spectrum of the exact chip`, t => {
        const exact = new SIDChip(`MOS${expected.model}`, CLOCK), light = new SidLight(`MOS${expected.model}`, CLOCK);
        const step = 10; // rund 98,5 kHz wie im Simple-Kern
        light.setRate(CLOCK / step);
        const wanted = new Float64Array(entry.cycles / step), out = new Float64Array(entry.cycles / step);
        play(exact, entry, cycle => { wanted[Math.floor(cycle / step)] += exact.outputSample / step; });
        play(light, entry, cycle => { if (cycle % step === step - 1) out[(cycle - step + 1) / step] = light.render(); });
        const from = QUIET_CYCLES / step, bands = [60, 250, 500, 1000, 2000, 4000, 8000, 16000];
        const exactLevels = bandLevels(wanted.subarray(from), CLOCK / step, bands);
        const differences = bandLevels(out.subarray(from), CLOCK / step, bands).map((level, i) => level - exactLevels[i]);
        t.diagnostic(differences.map(value => value.toFixed(2)).join(' '));
        for (const [i, difference] of differences.entries()) {
            assert.ok(Math.abs(difference) < 1, `${bands[i]} Hz: ${difference.toFixed(2)} dB`);
        }
    });
}
