// Der Digitalteil des SID. Takt für Takt geprüft wird er in sid-reference.test.mjs; hier steht, was ein
// Player-Programmierer vom Chip erwartet.
import test from 'node:test';
import assert from 'node:assert/strict';

import { SidDigital, SID_6581, SID_8580, noiseOutput } from '../js/worklets/lib/sid-digital.js';
import { SID_ENV_ATTACK, SID_ENV_DECAY, SID_ENV_RELEASE } from '../js/worklets/lib/sid-envelope.js';

const clockEnvelope = (sid, cycles) => { for (let i = 0; i < cycles; i++) sid.clockEnvelopes(); };

// Ausgang einer Wellenform bei stehendem Zähler
function wave(ctrl, step, { model = SID_6581, width = 0x800, neighbour = 0x800000 } = {}) {
    const sid = new SidDigital(model);
    sid.writeVoice(0, 2, width & 255);
    sid.writeVoice(0, 3, width >> 8);
    sid.writeVoice(0, 4, ctrl);
    sid.voices[2].phase = neighbour;
    sid.voices[0].phase = step << 12;
    for (let i = 0; i < 3; i++) sid.clockDigital();
    return sid.voices[0].waveOut12Bit;
}

test('triangle, sawtooth and pulse feed the DAC with twelve bits', () => {
    assert.deepEqual([0x000, 0x001, 0xABC, 0xFFF].map(step => wave(0x20, step)), [0x000, 0x001, 0xABC, 0xFFF]);
    assert.deepEqual([0x000, 0x400, 0x7FF, 0x800, 0xFFF].map(step => wave(0x10, step)), [0x000, 0x800, 0xFFE, 0xFFE, 0x000]);
});

test('pulse is low below the pulse width and high from there on', () => {
    for (const width of [0x000, 0x001, 0x400, 0x800, 0xFFF]) {
        for (const step of [0x000, 0x001, 0x3FF, 0x400, 0x7FF, 0x800, 0xFFE, 0xFFF]) {
            assert.equal(wave(0x40, step, { width }), step >= width ? 0xFFF : 0, `PW ${width} phase ${step}`);
        }
    }
});

test('ring modulation turns the triangle over while the neighbour is in its first half', () => {
    assert.equal(wave(0x14, 0x100, { neighbour: 0x800000 }), 0x200);
    assert.equal(wave(0x14, 0x100, { neighbour: 0x000000 }), 0xDFE);
});

test('combined waveforms pull each other down, more on the 6581 than on the 8580', () => {
    const mean = (ctrl, model) => {
        let sum = 0;
        for (let step = 0; step < 4096; step += 16) sum += wave(ctrl, step, { model, width: 0 });
        return sum / 256;
    };
    for (const ctrl of [0x30, 0x50, 0x60, 0x70]) {
        assert.ok(mean(ctrl, SID_6581) < mean(ctrl, SID_8580), `$${ctrl.toString(16)}`);
    }
    assert.ok(mean(0x30, SID_6581) < 200, 'far below the plain AND of both waves');
});

test('a combination with sawtooth keeps the 6581 counter in its lower half', () => {
    for (const [model, isPulled] of [[SID_6581, true], [SID_8580, false]]) {
        const sid = new SidDigital(model);
        sid.writeVoice(0, 1, 0x80);
        sid.writeVoice(0, 4, 0x60);
        let highest = 0;
        for (let i = 0; i < 4000; i++) {
            sid.clockDigital();
            highest = Math.max(highest, sid.voices[0].phase);
        }
        assert.equal(highest < 0x800000, isPulled, model);
    }
});

test('noise taps feed the eight upper DAC bits', () => {
    const taps = [[0x100000, 0x800], [0x040000, 0x400], [0x004000, 0x200], [0x000800, 0x100], [0x000200, 0x080], [0x000020, 0x040], [0x000004, 0x020], [0x000001, 0x010]];
    for (const [register, output] of taps) assert.equal(noiseOutput(register), output);
    assert.equal(noiseOutput(0x7FFFFF), 0xFF0);
    assert.equal(noiseOutput(0), 0);
});

test('a short test bit stops the counter but not the noise sequence', () => {
    const sid = new SidDigital();
    sid.writeVoice(0, 1, 0xFF);
    sid.writeVoice(0, 4, 0x80);
    for (let i = 0; i < 5000; i++) sid.clockDigital();
    const before = sid.voices[0].lfsr;
    sid.writeVoice(0, 4, 0x88);
    for (let i = 0; i < 19656; i++) sid.clockDigital();
    assert.equal(sid.voices[0].phase, 0);
    assert.equal(sid.voices[0].lfsr, before, 'frozen, not reset');
    sid.writeVoice(0, 4, 0x80);
    for (let i = 0; i < 1000; i++) sid.clockDigital();
    assert.notEqual(sid.voices[0].lfsr, before);
});

test('without a waveform the last value stays for a while and then fades', () => {
    const sid = new SidDigital();
    sid.writeVoice(0, 4, 0x20);
    sid.voices[0].phase = 0xABC000;
    sid.clockDigital();
    sid.writeVoice(0, 4, 0x00);
    for (let i = 0; i < 20000; i++) sid.clockDigital();
    assert.equal(sid.voices[0].waveOut12Bit, 0xABC);
    for (let i = 0; i < 60000; i++) sid.clockDigital();
    assert.equal(sid.voices[0].waveOut12Bit, 0);
});

test('attack climbs in even steps, decay falls to the sustain level and release to zero', () => {
    const sid = new SidDigital();
    const voice = sid.voices[0];
    sid.writeVoice(0, 5, 0x00);
    sid.writeVoice(0, 6, 0xA0);
    sid.writeVoice(0, 4, 0x21);
    clockEnvelope(sid, 20);
    assert.equal(voice.state, SID_ENV_ATTACK);
    const level = voice.envelope_counter;
    clockEnvelope(sid, 9 * 100);
    assert.equal(voice.envelope_counter, level + 100);
    clockEnvelope(sid, 9 * 400);
    assert.equal(voice.state, SID_ENV_DECAY);
    assert.equal(voice.envelope_counter, 0xAA);
    sid.writeVoice(0, 4, 0x20);
    clockEnvelope(sid, 20000);
    assert.equal(voice.state, SID_ENV_RELEASE);
    assert.equal(voice.envelope_counter, 0);
});

test('a raised sustain level does not lift the envelope', () => {
    const sid = new SidDigital();
    sid.writeVoice(0, 6, 0x40);
    sid.writeVoice(0, 4, 0x21);
    clockEnvelope(sid, 20000);
    assert.equal(sid.voices[0].envelope_counter, 0x44);
    sid.writeVoice(0, 6, 0xF0);
    clockEnvelope(sid, 2000);
    assert.ok(sid.voices[0].envelope_counter < 0x44, 'it keeps falling instead');
});

test('a gate pulse too short for the first step flips the envelope from 0 to 255', () => {
    const sid = new SidDigital();
    sid.writeVoice(0, 5, 0xF0); // langsamster Attack
    sid.writeVoice(0, 6, 0x00);
    clockEnvelope(sid, 100);
    sid.writeVoice(0, 4, 0x21);
    clockEnvelope(sid, 50);
    sid.writeVoice(0, 4, 0x20);
    let peak = 0;
    for (let i = 0; i < 40000; i++) {
        sid.clockEnvelopes();
        peak = Math.max(peak, sid.voices[0].envelope_counter);
    }
    assert.equal(peak, 255);
    assert.equal(sid.voices[0].envelope_counter, 0);
});
