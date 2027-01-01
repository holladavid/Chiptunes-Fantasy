// YM-Dateien werden zu Schreibzugriffen auf den Chip: Registersätze im Takt des Bildes und Effekte im Takt des MFP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { YM_EFFECT_KIND } from '../js/audio/chip-details.js';
import { parseYM } from '../js/parsers/ym-parser.js';
import { ST_YM_CLOCK } from '../js/worklets/lib/atari-timing.js';
import { MFP_CLOCK } from '../js/worklets/lib/mfp68901.js';
import { YM_LEVELS, stepOfVolume } from '../js/worklets/lib/ym-levels.js';
import { YmFilePlayer, readEffect } from '../js/worklets/lib/ym-file-player.js';

const { SID_VOICE, DIGIDRUM, SINUS_SID, SYNC_BUZZER } = YM_EFFECT_KIND;
const YM6_CODES = { [SID_VOICE]: 0, [DIGIDRUM]: 1, [SINUS_SID]: 2, [SYNC_BUZZER]: 3 };
const PICTURE = 40064; // Takte des YM2149 je Bild
const mfpToYm = clocks => clocks * ST_YM_CLOCK / MFP_CLOCK;
const readTrack = path => parseYM(readFileSync(new URL(`../tracks/atari/${path}`, import.meta.url)));

function makeFrame(registers = {}) {
    const frame = new Uint8Array(16);
    frame[7] = 0x38;
    frame[13] = 0xFF;
    for (const [register, value] of Object.entries(registers)) frame[register] = value;
    return frame;
}

// Effekt auf Platz 0 oder 1; voice ab 0, value steht im Lautstärkeregister der Stimme
function withEffect(frame, kind, voice, value, { place = 0, predivisor = 1, count = 50 } = {}) {
    frame[place === 0 ? 1 : 3] |= YM6_CODES[kind] << 6 | (voice + 1) << 4;
    frame[place === 0 ? 6 : 8] |= predivisor << 5;
    frame[14 + place] = count;
    frame[8 + voice] = frame[8 + voice] & 0xE0 | value;
    return frame;
}

function play(frames, seconds, { format = 'YM6!', digidrums = [], loopFrame = 0, seek } = {}) {
    const writes = [];
    const queue = { add: (clock, register, value, sample = NaN) => writes.push({ clock, register, value, sample }) };
    const player = new YmFilePlayer({ track: frames, format, digidrums, loopFrame, masterClock: 2_000_000, playerRate: 50 }, queue);
    const silent = seek === undefined ? 0 : player.seekTo(seek);
    player.runTo(silent + seconds * ST_YM_CLOCK);
    return { player, writes, silent, to: register => writes.filter(write => write.register === register) };
}

test('registers arrive once per picture, the envelope only when the file restarts it', () => {
    const frames = [makeFrame({ 0: 10, 8: 5, 13: 8 }), makeFrame({ 0: 11, 8: 6 }), makeFrame({ 0: 12, 8: 7, 13: 10 })];
    const { to } = play(frames, 2.5 * PICTURE / ST_YM_CLOCK);
    assert.deepEqual(to(0).map(({ clock, value }) => [clock, value]), [[0, 10], [PICTURE, 11], [2 * PICTURE, 12]]);
    assert.deepEqual(to(8).map(({ value }) => value), [5, 6, 7]);
    assert.deepEqual(to(13).map(({ clock, value }) => [clock, value]), [[0, 8], [2 * PICTURE, 10]]);
});

test('the song returns to its loop frame', () => {
    const frames = [1, 2, 3].map(value => makeFrame({ 0: value }));
    const { to } = play(frames, 6.5 * PICTURE / ST_YM_CLOCK, { loopFrame: 1 });
    assert.deepEqual(to(0).map(({ value }) => value), [1, 2, 3, 2, 3, 2, 3]);
});

test('YM5 and YM6 name their effects differently', () => {
    const frame = withEffect(withEffect(makeFrame(), SYNC_BUZZER, 2, 10, { place: 1, predivisor: 5, count: 28 }), SID_VOICE, 1, 12, { predivisor: 3, count: 102 });
    assert.deepEqual(readEffect('YM6!', frame, 0), { kind: SID_VOICE, voice: 1, value: 12, mfpClocks: 16 * 102 });
    assert.deepEqual(readEffect('YM6!', frame, 1), { kind: SYNC_BUZZER, voice: 2, value: 10, mfpClocks: 64 * 28 });
    // In YM5 steht auf dem ersten Platz immer eine SID-Stimme und auf dem zweiten ein Digidrum.
    assert.equal(readEffect('YM5!', frame, 1).kind, DIGIDRUM);
    frame[1] |= 0xC0;
    assert.equal(readEffect('YM5!', frame, 0).kind, SID_VOICE);
    assert.equal(readEffect('YM6!', makeFrame({ 14: 5, 15: 9 }), 0), null, 'a timer count alone is no effect');

    const real = readTrack('demoscene/punish-your-machine/best-part-of-creation.ym').frames[2307];
    assert.deepEqual(readEffect('YM5!', real, 1), { kind: DIGIDRUM, voice: 2, value: 0, mfpClocks: 4 * 40 });
});

test('a SID voice switches between its volume and silence at the rate of the timer', () => {
    const { to } = play([withEffect(makeFrame({ 0: 100 }), SID_VOICE, 0, 12)], 0.01);
    const writes = to(8);
    assert.deepEqual(writes.slice(0, 5).map(({ value }) => value), [12, 0, 12, 0, 12]);
    for (let i = 1; i < writes.length; i++) assert.ok(Math.abs(writes[i].clock - writes[i - 1].clock - mfpToYm(200)) < 1e-6);
});

// Bis v1.8.10 begann die Welle bei jeder Änderung von vorn; „Synergy Credits“ bekam davon ein Brummen.
test('the timer of a SID voice runs on when volume or pitch change', () => {
    const volumes = [15, 14, 13, 12, 11, 10, 9, 8];
    const { to } = play(volumes.map(volume => withEffect(makeFrame(), SID_VOICE, 0, volume)), 7.9 * PICTURE / ST_YM_CLOCK);
    const writes = to(8);
    for (let i = 1; i < writes.length; i++) assert.ok(Math.abs(writes[i].clock - writes[i - 1].clock - mfpToYm(200)) < 1e-6, `write ${i}`);
    assert.ok(writes.every(({ value }, i) => (value === 0) === (i % 2 === 1)), 'high and low stay in turn');
    assert.deepEqual([...new Set(writes.map(({ value }) => value))].filter(Boolean), volumes);

    const gliding = play([50, 60].map(count => withEffect(makeFrame(), SID_VOICE, 0, 15, { count })), 1.9 * PICTURE / ST_YM_CLOCK).to(8);
    const gaps = gliding.slice(1).map(({ clock }, i) => Math.round((clock - gliding[i].clock) / mfpToYm(4)));
    assert.deepEqual([...new Set(gaps)], [50, 60], 'the old period ends before the new one begins');
});

test('when a SID voice ends, the volume of the register set returns', () => {
    const { to } = play([withEffect(makeFrame(), SID_VOICE, 0, 12), makeFrame({ 8: 7 })], 1.9 * PICTURE / ST_YM_CLOCK);
    const last = to(8).at(-1);
    assert.deepEqual([last.clock, last.value], [PICTURE, 7]);
});

test('a digidrum becomes volumes: the nearest voltage, tone and noise off while it plays', () => {
    const drum = Float32Array.from([128, 255, 128, 0, 128], byte => byte / 255);
    const frames = [withEffect(makeFrame({ 7: 0x30 }), DIGIDRUM, 2, 0), makeFrame({ 7: 0x30, 10: 9 })];
    const { to } = play(frames, 1.5 * PICTURE / ST_YM_CLOCK, { digidrums: [drum] });
    const writes = to(10);
    assert.deepEqual(writes.map(({ value }) => value), [13, 15, 13, 0, 13, 0, 9], 'five samples, silence until the next picture, then its volume');
    for (let i = 1; i < 6; i++) assert.ok(Math.abs(writes[i].clock - i * mfpToYm(200)) < 1e-6);
    assert.deepEqual(to(7).map(({ value }) => value), [0x30 | 0x24, 0x30, 0x30]);
    // Der Studio-Kern bekommt dieselben Zeiten mit den genauen Werten, um null herum.
    const samples = writes.slice(0, 5).map(({ sample }) => sample);
    assert.ok(Math.abs(samples.reduce((sum, value) => sum + value, 0)) < 1e-6);
    assert.ok(Math.abs(samples[1] - samples[3] - 1) < 1e-6);
    assert.ok(Number.isNaN(writes[5].sample) && Number.isNaN(writes[6].sample));
});

test('a digidrum plays on across pictures and starts anew when the file says so', () => {
    const drum = new Float32Array(400).fill(0.5);
    const start = () => withEffect(makeFrame(), DIGIDRUM, 0, 0);
    const once = play([start(), makeFrame({ 8: 3 }), makeFrame({ 8: 4 }), makeFrame({ 8: 5 }), makeFrame({ 8: 6 })], 4.5 * PICTURE / ST_YM_CLOCK, { digidrums: [drum] }).to(8);
    assert.equal(once.filter(({ value }) => value === 13).length, 400);
    assert.ok(once.every(({ value, clock }) => value === 13 || clock >= 400 * mfpToYm(200) - 1e-6), 'no volume of the song in between');
    const twice = play([start(), start(), makeFrame()], 1.5 * PICTURE / ST_YM_CLOCK, { digidrums: [drum] }).to(8);
    assert.ok(twice.some(({ clock }) => clock === PICTURE));
});

test('files with ready-made volumes reach the chip unchanged', () => {
    const track = readTrack('demoscene/punish-your-machine/best-part-of-creation.ym');
    assert.equal(track.metadata.sampleAttributes.already4Bit, true);
    const { to } = play(track.frames.slice(2307, 2310), 0.03, { format: 'YM5!', digidrums: track.digidrums });
    const written = to(10).filter(({ sample }) => !Number.isNaN(sample)).map(({ value }) => value);
    const expected = Array.from(track.digidrums[0].subarray(0, written.length), voltage => YM_LEVELS.findIndex((level, step) => step % 2 === 1 && Math.fround(level) === voltage) >> 1);
    assert.ok(written.length > 100);
    assert.deepEqual(written, expected);
    assert.equal(Math.fround(YM_LEVELS[stepOfVolume(written[0])]), track.digidrums[0][0]);
});

test('the sync buzzer restarts the envelope at the rate of the timer and plays its voice through it', () => {
    const { to } = play([withEffect(makeFrame(), SYNC_BUZZER, 1, 10)], 0.01);
    const restarts = to(13);
    assert.ok(restarts.length > 100 && restarts.every(({ value }) => value === 10));
    assert.ok(Math.abs(restarts[1].clock - restarts[0].clock - mfpToYm(200)) < 1e-6);
    assert.equal(to(9)[0].value, 16 | 10);
});

test('the sinus voice walks through eight volumes', () => {
    const values = play([withEffect(makeFrame(), SINUS_SID, 0, 15)], 0.01).to(8).map(({ value }) => value);
    assert.deepEqual(values.slice(0, 9), [8, 13, 15, 13, 8, 2, 0, 2, 8]);
});

test('both effect places run side by side; a digidrum covers a SID voice on the same voice', () => {
    const drum = new Float32Array(50).fill(0.5);
    const both = withEffect(withEffect(makeFrame(), SID_VOICE, 0, 12), DIGIDRUM, 1, 0, { place: 1, count: 70 });
    const apart = play([both], 0.005, { digidrums: [drum] });
    assert.ok(apart.to(8).some(({ value }) => value === 12) && apart.to(9).some(({ value }) => value === 13));

    const covered = makeFrame();
    withEffect(covered, SID_VOICE, 0, 0);
    withEffect(covered, DIGIDRUM, 0, 0, { place: 1, count: 70 });
    const values = play([covered], 49.5 * mfpToYm(280) / ST_YM_CLOCK, { digidrums: [drum] }).to(8).map(({ value }) => value);
    assert.ok(values.every(value => value === 13));
});

test('seeking restores the envelope that began long before', () => {
    const frames = Array.from({ length: 400 }, (_, i) => makeFrame({ 0: i & 255, 11: 200, 12: 1, ...(i === 20 && { 13: 14 }) }));
    const { writes, silent, player } = play(frames, 0.01, { seek: 300 });
    assert.equal(silent, 75 * PICTURE, '1.5 seconds are played silently');
    const shape = writes.find(({ register }) => register === 13);
    assert.deepEqual([shape.clock, shape.value], [0, 14]);
    assert.ok(writes.some(({ clock, register, value }) => clock === silent && register === 0 && value === (300 & 255)));
    assert.equal(player.position, 301);
    assert.equal(play(frames, 0.01, { seek: 9999 }).player.position, 0, 'behind the end: the last frame, then the loop');
});

test('the display learns voice, kind, rate and value of every effect', () => {
    const { player } = play([withEffect(makeFrame(), SID_VOICE, 2, 11)], 0.001);
    const seen = [];
    player.describeEffects({ setEffect: (...effect) => seen.push(effect) });
    assert.deepEqual(seen, [[2, SID_VOICE, MFP_CLOCK / 200, 11]]);
    assert.deepEqual(player.report(), { isSndh: false, timerSource: 'YM', timerHz: 50, masterClock: ST_YM_CLOCK });
});

test('„A Sixties Slow“ is a real stress case: a SID voice in nearly every picture', () => {
    const { frames, metadata } = readTrack('demoscene/overlanders/a-sixties-slow.ym');
    const effects = frames.map(frame => readEffect(metadata.type, frame, 0)).filter(Boolean);
    assert.equal(effects.length, 11648);
    assert.ok(effects.every(({ kind, voice }) => kind === SID_VOICE && voice === 2));
    assert.equal(new Set(effects.map(({ mfpClocks }) => mfpClocks)).size, 13);
});
