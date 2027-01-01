// Der FastTracker-II-Abspieler und seine Stimmen an selbst gebauten Stücken.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FastTrackerPlayer } from '../js/worklets/lib/fasttracker-player.js';
import { SampleVoice, padSample } from '../js/worklets/lib/sample-voice.js';

const C4 = 49, OFF = 97;
const SAMPLE = { data: new Float32Array(1004), end: 1000, loopStart: 0, loopLength: 1000, volume: 64, pan: 128, finetune: 0, relativeNote: 0 };

const instrument = (changes = {}, sample = {}) => ({
    samples: [{ ...SAMPLE, ...sample }], keymap: new Uint8Array(96), volumeEnvelope: null, panEnvelope: null,
    vibratoType: 0, vibratoSweep: 0, vibratoDepth: 0, vibratoRate: 0, fadeout: 0, ...changes
});

// rows: { zeile: [note, instrument, lautstärkespalte, effekt, parameter] } auf einem Kanal
function play(rows, { instruments = [instrument()], linearFreq = true, speed = 6 } = {}) {
    const data = new Uint8Array(64 * 6);
    for (const [row, [note, ins = 0, volume = 0, effect = 0, param = 0]] of Object.entries(rows)) data.set([note, 0, ins, volume, effect, param], row * 6);
    const voice = {
        starts: [], stops: 0,
        start(sample, offset) { this.starts.push(offset); },
        stop() { this.stops++; },
        set(hz, volume, pan, seconds) { Object.assign(this, { hz, volume, pan, seconds }); }
    };
    const module = { songLength: 1, restart: 0, orderTable: [0], patterns: [{ numRows: 64, data }], instruments: [null, ...instruments], numChannels: 1, linearFreq, speed, bpm: 125 };
    const player = new FastTrackerPlayer(module, [voice]);
    const watch = (ticks, key) => Array.from({ length: ticks }, () => { player.run(); return Math.round(voice[key] * 1000) / 1000; });
    return { player, voice, watch };
}
const halftones = (hz, count) => hz * 2 ** (count / 12);

test('C-4 is 8363 Hz in both frequency tables, relative note and finetune move it', () => {
    for (const linearFreq of [true, false]) {
        const { player, voice } = play({ 0: [C4, 1] }, { linearFreq });
        player.run();
        assert.ok(Math.abs(voice.hz - 8363) < 5, `${voice.hz}`);
    }
    const { player, voice } = play({ 0: [C4, 1] }, { instruments: [instrument({}, { relativeNote: 12, finetune: 64 })] });
    player.run();
    assert.ok(Math.abs(voice.hz - halftones(8363, 12.5)) < 1);
});

test('Amiga periods come from the rounded table, halved per octave', () => {
    for (const [note, period] of [[C4, 1712], [C4 + 9, 1016], [C4 + 21, 508]]) {
        const { player, voice } = play({ 0: [note, 1] }, { linearFreq: false });
        player.run();
        assert.equal(voice.hz, 8363 * 1712 / period);
    }
});

test('a vibrato over several rows holds its pitch when a row begins, afterwards the note returns', () => {
    const { watch } = play({ 0: [C4, 1, 0, 4, 0x48], 1: [0, 0, 0, 4, 0], 2: [0, 0, 0, 0, 0] });
    const pitches = watch(13, 'hz');
    assert.notEqual(pitches[5], 8363);
    assert.equal(pitches[6], pitches[5]);
    assert.notEqual(pitches[7], pitches[6]);
    assert.equal(pitches[12], 8363);
});

test('notes and set volumes jump, slides and envelopes glide over the whole tick', () => {
    const { watch } = play({ 0: [C4, 1], 1: [0, 0, 0x30], 2: [0, 0, 0, 0xA, 4] });
    assert.deepEqual(watch(18, 'seconds').map(Number.isNaN), Array.from({ length: 18 }, (_, tick) => tick === 0 || tick === 6));
});

test('the volume column sets and slides the volume', () => {
    const { watch } = play({ 0: [C4, 1, 0x30], 1: [0, 0, 0x64], 2: [0, 0, 0x94] });
    assert.deepEqual(watch(6, 'volume'), Array(6).fill(0.5));
    assert.deepEqual(watch(6, 'volume').map(volume => volume * 64), [32, 28, 24, 20, 16, 12].map(volume => Math.round(volume / 64 * 1000) / 1000 * 64));
    assert.deepEqual(watch(2, 'volume'), [0.25, 0.25]);
});

test('without an envelope a released note is silent at once', () => {
    const { watch } = play({ 0: [C4, 1], 1: [OFF] });
    assert.equal(watch(6, 'volume').at(-1), 1);
    assert.equal(watch(1, 'volume')[0], 0);
});

test('an envelope is interpolated, waits at its sustain point and goes on after the release, with fadeout', () => {
    const volumeEnvelope = { points: [[0, 64], [4, 32], [8, 0]], sustain: 1, loopStart: -1, loopEnd: -1 };
    const { watch } = play({ 0: [C4, 1], 1: [OFF] }, { instruments: [instrument({ volumeEnvelope, fadeout: 4096 })] });
    assert.deepEqual(watch(6, 'volume'), [1, 0.875, 0.75, 0.625, 0.5, 0.5]);
    const released = watch(6, 'volume');
    assert.ok(released[1] < released[0] && released.at(-1) === 0, `${released}`);
});

test('an envelope loop runs until the note is released', () => {
    const volumeEnvelope = { points: [[0, 0], [2, 64], [4, 0]], sustain: -1, loopStart: 0, loopEnd: 2 };
    const { watch } = play({ 0: [C4, 1] }, { instruments: [instrument({ volumeEnvelope })] });
    assert.deepEqual(watch(9, 'volume'), [0, 0.5, 1, 0.5, 0, 0.5, 1, 0.5, 0]);
});

test('Rxy strikes again and changes the volume each time', () => {
    const { player, voice, watch } = play({ 0: [C4, 1, 0, 27, 0x23] });
    const volumes = watch(6, 'volume');
    assert.ok(voice.starts.length >= 2);
    assert.ok(volumes.at(-1) < volumes[0]);
    assert.equal(player.playedRow, 0);
});

test('3xx slides to the note and keeps the sample running', () => {
    const { voice, watch } = play({ 0: [C4, 1], 1: [C4 + 12, 0, 0, 3, 0x40] });
    watch(6, 'hz');
    const pitches = watch(6, 'hz');
    assert.deepEqual(pitches.map(hz => Math.round(12 * Math.log2(hz / 8363))), [0, 4, 8, 12, 12, 12]);
    assert.equal(voice.starts.length, 1);
});

test('9xx starts inside the sample', () => {
    const { voice, player } = play({ 0: [C4, 1, 0, 9, 2] });
    player.run();
    assert.deepEqual(voice.starts, [512]);
});

test('auto vibrato fades in with its sweep', () => {
    const { watch } = play({ 0: [C4, 1] }, { instruments: [instrument({ vibratoDepth: 15, vibratoRate: 32, vibratoSweep: 12 })] });
    const swing = watch(24, 'hz').map(hz => Math.abs(hz - 8363));
    assert.ok(Math.max(...swing.slice(0, 4)) < Math.max(...swing.slice(16)) / 2);
});

test('a voice plays a loop without a gap and pans with constant power', () => {
    const values = Float32Array.from({ length: 64 }, (_, i) => Math.sin(2 * Math.PI * i / 64));
    const sample = { data: padSample(values, 0, 64), end: 64, loopStart: 0, loopLength: 64 };
    for (const isCubic of [false, true]) {
        const voice = new SampleVoice(48000, isCubic);
        voice.start(sample, 0);
        voice.set(48000 * 0.77, 1, 0.5);
        const left = new Float64Array(4000), right = new Float64Array(4000);
        voice.mixInto(left, right, 0, 4000);
        for (let i = 1000; i < 4000; i++) {
            assert.ok(Math.abs(left[i] - Math.SQRT1_2 * Math.sin(2 * Math.PI * i * 0.77 / 64)) < 0.002, `${i}`);
            assert.equal(left[i], right[i]);
        }
    }
});

test('a new note fades the old one out instead of cutting it', () => {
    const sample = { data: padSample(new Float32Array(5000).fill(1), 0, 0), end: 5000, loopStart: 0, loopLength: 0 };
    const voice = new SampleVoice(48000, false);
    const left = new Float64Array(2000), right = new Float64Array(2000);
    voice.start(sample, 0);
    voice.set(48000, 1, 0);
    voice.mixInto(left, right, 0, 1000);
    voice.start(sample, 0);
    voice.set(48000, 1, 0);
    voice.mixInto(left, right, 1000, 1000);
    for (let i = 300; i < 2000; i++) assert.ok(Math.abs(left[i] - left[i - 1]) < 0.01, `${i}: ${left[i - 1]} -> ${left[i]}`);
});

test('every note fades in, also after a sample that has ended', () => {
    const sample = { data: padSample(new Float32Array(500).fill(1), 0, 0), end: 500, loopStart: 0, loopLength: 0 };
    for (const [attack, steps] of [[undefined, 240], [0.001, 48]]) {
        const voice = new SampleVoice(48000, false, attack);
        for (let round = 0; round < 2; round++) {
            const left = new Float64Array(1000), right = new Float64Array(1000);
            voice.start(sample, 0);
            voice.set(48000, 1, 0, 0.02);
            voice.mixInto(left, right, 0, 1000);
            assert.ok(Math.abs(left[0] - 1 / steps) < 1e-9 && Math.abs(left[steps - 1] - 1) < 1e-9, `${left[0]} ${left[steps - 1]}`);
            assert.equal(voice.isActive, false);
        }
    }
});
