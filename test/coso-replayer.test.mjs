// Der COSO-Player an kleinen selbst gebauten Stücken: eine Regel je Test. Dass die Regeln stimmen, zeigt
// amiga-hippel-registers.test.mjs am Original-Code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createAmigaFixtureResolver } from './helpers/amiga-fixtures.mjs';
import { buildCoso, IDLE_PATTERN, SMP0, WAVE32 } from './helpers/coso-builder.mjs';
import { parseCoso } from '../js/parsers/hipc-parser.js';
import { COSO_PERIODS, CosoReplayer, cosoSongTicks, REG } from '../js/worklets/lib/coso-replayer.js';

const NOTE = 24;                                        // Periode 428
const END = 0xFF, LASTS = 0xFE;
const WAVE_0 = [0xE2, 0, 0, 0xE1], WAVE_1 = [0xE2, 1, 0, 0xE1];
const LOUD = [63, 0xE1];
const timbre = (instrument, envelope = LOUD, { speed = 1, vibrato = [0, 0, 0] } = {}) => [speed, instrument, ...vibrato, ...envelope];
const idle = [1, 0, 0];

// Ein Stück für Stimme 0. first: ihr Pattern; effects: je Division ein Effekt
function build({ instruments = [WAVE_0, WAVE_1], timbres = [timbre(0), timbre(1)], first = [LASTS, 7, NOTE, 0, END], transpose = 0, effects = [0], speed = 1,
    samples = [SMP0, { ...SMP0, pos: 32 }, { pos: 0, len: 64, loop: 0, rep: 2 }] } = {}) {
    return parseCoso(buildCoso({
        instruments, timbres, monos: [first, IDLE_PATTERN], divisions: effects.map(effect => [[0, transpose, effect], idle, idle, idle]),
        songs: [{ start: 0, end: effects.length - 1, speed }], samples, pcm: [...WAVE32, ...WAVE32]
    }), { name: 'test' });
}

const register = (replayer, name, voice = 0) => replayer.regs[voice * REG.STRIDE + REG[name]];
function play(options, ticks, ...names) {
    const replayer = new CosoReplayer(build(options));
    return Array.from({ length: ticks }, () => {
        replayer.tick();
        const values = names.map(name => register(replayer, name));
        return values.length === 1 ? values[0] : values;
    });
}

test('the period table has 72 notes, one octave of them at the limit', () => {
    assert.equal(COSO_PERIODS.length, 72);
    assert.deepEqual([COSO_PERIODS[0], COSO_PERIODS[24], COSO_PERIODS[47], COSO_PERIODS[59], COSO_PERIODS[60]], [1712, 428, 113, 113, 3424]);
});

test('a note restarts its wave, other voices stay silent', () => {
    const replayer = new CosoReplayer(build());
    replayer.tick();
    assert.deepEqual(['PERIOD', 'VOLUME', 'SAMPLE', 'RESTART', 'START', 'START_LEN', 'LOOP', 'LOOP_LEN'].map(name => register(replayer, name)), [428, 63, 0, 1, 0, 16, 0, 16]);
    assert.deepEqual(['VOLUME', 'SAMPLE', 'RESTART'].map(name => register(replayer, name, 1)), [0, -1, 0]);
});

test('a wave without a loop ends on its first word', () => {
    const wave = [0xE2, 2, 0, 0xE1];
    assert.deepEqual(play({ instruments: [wave, WAVE_1] }, 1, 'START', 'START_LEN', 'LOOP', 'LOOP_LEN'), [[0, 32, 0, 1]]);
});

test('the pitch is the sum of note, transpose and instrument, or absolute', () => {
    assert.deepEqual(play({ transpose: 12 }, 1, 'PERIOD'), [COSO_PERIODS[NOTE + 12]]);
    assert.deepEqual(play({ transpose: 5, instruments: [[0xE2, 0, 0x80 + NOTE, 0xE1], WAVE_1] }, 1, 'PERIOD'), [428]);
    assert.deepEqual(play({ instruments: [[0xE2, 0, 0, 4, 7, 0xE0, 2], WAVE_1] }, 6, 'PERIOD'), [428, 339, 285, 428, 339, 285]);
});

test('notes beyond the table give period 0', () => {
    assert.deepEqual(play({ transpose: 48 }, 1, 'PERIOD'), [0]);
});

test('the effect of a division shifts the timbres', () => {
    assert.deepEqual(play({ effects: [1] }, 1, 'SAMPLE'), [1]);
});

test('a note can name another instrument', () => {
    assert.deepEqual(play({ first: [LASTS, 7, NOTE, 0x40, 1, END] }, 1, 'SAMPLE'), [1]);
});

test('a timbre with instrument $80 leaves the instrument alone and starts a new envelope', () => {
    const options = { instruments: [[0xE2, 0, 0, 1, 2, 3, 4, 0xE1], WAVE_1], timbres: [timbre(0), timbre(0x80, [20, 0xE1])], first: [LASTS, 1, NOTE, 0, NOTE, 0x41, 1, END] };
    assert.deepEqual(play(options, 4, 'SAMPLE', 'RESTART', 'PERIOD', 'VOLUME'),
        [[0, 1, 428, 63], [0, 0, 404, 63], [0, 0, 381, 20], [0, 0, 360, 20]]);
});

test('a note with bit 7 only changes the pitch', () => {
    const envelope = [60, 50, 40, 0xE1];
    assert.deepEqual(play({ timbres: [timbre(0, envelope), timbre(1)], first: [LASTS, 0, NOTE, 0, 0x80 + 31, 0, END] }, 2, 'PERIOD', 'RESTART', 'VOLUME'),
        [[428, 1, 60], [COSO_PERIODS[31], 0, 50]]);
});

test('each value of the envelope lasts as long as the timbre says', () => {
    assert.deepEqual(play({ timbres: [timbre(0, [48, 16, 0xE1], { speed: 3 }), timbre(1)] }, 7, 'VOLUME'), [48, 48, 48, 16, 16, 16, 16]);
});

test('the envelope can repeat', () => {
    assert.deepEqual(play({ timbres: [timbre(0, [32, 16, 0xE0, 5]), timbre(1)] }, 5, 'VOLUME'), [32, 16, 32, 16, 32]);
});

test('the envelope can wait; then the last value still lasts its time', () => {
    assert.deepEqual(play({ timbres: [timbre(0, [32, 0xE8, 3, 16, 0xE1]), timbre(1)] }, 6, 'VOLUME'), [32, 32, 32, 32, 16, 16]);
    assert.deepEqual(play({ timbres: [timbre(0, [32, 0xE8, 3, 16, 0xE1], { speed: 2 }), timbre(1)] }, 8, 'VOLUME'), [32, 32, 32, 32, 32, 32, 16, 16]);
});

test('without a new wave the first value of the envelope comes one duration late', () => {
    const options = { instruments: [[0, 0xE1], WAVE_1], timbres: [timbre(0, [40, 0xE1], { speed: 3 }), timbre(1)] };
    assert.deepEqual(play(options, 4, 'VOLUME'), [0, 0, 40, 40]);
});

test('$E2 restarts the wave and the envelope in the middle of a note', () => {
    const options = { instruments: [[0xE2, 0, 0, 0, 0xE2, 1, 0, 0xE1], WAVE_1], timbres: [timbre(0, [60, 50, 40, 0xE1]), timbre(1)] };
    assert.deepEqual(play(options, 4, 'SAMPLE', 'RESTART', 'VOLUME'), [[0, 1, 60], [0, 0, 50], [1, 1, 60], [1, 0, 50]]);
});

test('$E4 changes the wave without a restart', () => {
    const options = { instruments: [[0xE2, 0, 0, 0xE4, 1, 0, 0xE1], WAVE_1], timbres: [timbre(0, [60, 50, 40, 0xE1]), timbre(1)] };
    assert.deepEqual(play(options, 2, 'SAMPLE', 'RESTART', 'LOOP', 'VOLUME'), [[0, 1, 0, 60], [1, 0, 32, 50]]);
});

test('$E7 restarts the envelope always, the wave only if it was not the last one of $E7', () => {
    const keep = [0xE7, 0, 0, 0xE1], again = { timbres: [timbre(0, [60, 50, 0xE1]), timbre(1)], first: [LASTS, 1, NOTE, 0, END] };
    assert.deepEqual(play({ ...again, instruments: [keep, WAVE_1] }, 4, 'RESTART', 'VOLUME'), [[1, 60], [0, 50], [0, 60], [0, 50]]);
    assert.deepEqual(play({ ...again, first: [LASTS, 0, NOTE, 0, NOTE, 1, NOTE, 0, END], instruments: [keep, WAVE_0] }, 3, 'RESTART'), [1, 1, 1], '$E2 in between clears the memory');
});

test('$E8 waits', () => {
    assert.deepEqual(play({ instruments: [[0xE2, 0, 0, 0xE8, 2, 12, 0xE1], WAVE_1] }, 4, 'PERIOD'), [428, 428, 428, 214]);
});

test('$E5 plays a window that moves through the wave and stops at its end', () => {
    const slide = (speed) => [0xE5, 2, 0, 4, 0, 4, 0, 8, speed, 0, 0xE1]; // ab Byte 8, 8 Byte lang, 16 weiter
    assert.deepEqual(play({ instruments: [slide(0), WAVE_1] }, 6, 'START', 'START_LEN', 'LOOP', 'LOOP_LEN').map(row => row.join()),
        ['8,4,8,4', '8,4,24,4', '8,4,40,4', '8,4,56,4', '8,4,56,4', '8,4,56,4']);
    assert.deepEqual(play({ instruments: [slide(1), WAVE_1] }, 5, 'LOOP'), [8, 8, 24, 24, 40]);
});

test('a program without an end runs on into the next one', () => {
    assert.deepEqual(play({ instruments: [[0xE2, 0, 0], WAVE_1] }, 3, 'SAMPLE'), [0, 1, 1]);
});

test('the vibrato is a triangle around the note that waits one tick at each end', () => {
    const offsets = [6, 2, -2, -6, -10, -10, -6, -2, 2, 6, 10, 10, 6];
    assert.deepEqual(play({ timbres: [timbre(0, LOUD, { vibrato: [4, 20, 0] }), timbre(1)], first: [LASTS, 31, NOTE, 0, END] }, 13, 'PERIOD'),
        offsets.map(offset => 428 + ((428 * offset) >> 10)));
});

test('the vibrato begins after its delay', () => {
    assert.deepEqual(play({ timbres: [timbre(0, LOUD, { vibrato: [0, 48, 3] }), timbre(1)] }, 5, 'PERIOD'), [428, 428, 428, 438, 438]);
});

test('$E3 changes the vibrato where it stands', () => {
    const options = { instruments: [[0xE2, 0, 0, 0xE3, 0, 0, 0, 0xE1], WAVE_1], timbres: [timbre(0, LOUD, { vibrato: [4, 20, 0] }), timbre(1)] };
    assert.deepEqual(play(options, 3, 'PERIOD'), [428 + ((428 * 6) >> 10), 428 + ((428 * 16) >> 10), 428 + ((428 * 16) >> 10)]);
});

test('gliding moves in proportion to the period, rounded towards the note, past 0 as in the register', () => {
    const glide = (slope, ticks) => play({ first: [LASTS, 31, NOTE, 0x20, slope & 255, END] }, ticks, 'PERIOD');
    assert.deepEqual(glide(16, 4), [1, 2, 3, 4].map(tick => 428 - ((428 * tick * 16) >> 10)));
    assert.deepEqual(glide(-16, 4), [1, 2, 3, 4].map(tick => 428 + ((428 * tick * 16) >> 10)));
    assert.equal(glide(127, 10)[9], (428 - ((428 * 1270) >> 10)) & 0xFFFF);
});

test('a note that only changes the pitch can glide too', () => {
    assert.deepEqual(play({ first: [LASTS, 1, NOTE, 0, 0x80 + NOTE, 0x20, 32, END] }, 4, 'PERIOD'), [428, 428, 428 - ((428 * 32) >> 10), 428 - ((428 * 64) >> 10)]);
});

test('a row lasts pattern speed times song speed; effect $E changes nothing', () => {
    const first = [LASTS, 1, NOTE, 0, NOTE, 0, END];
    assert.deepEqual(play({ speed: 3, first }, 13, 'RESTART'), [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]);
    assert.deepEqual(play({ speed: 3, first, effects: [0xE6] }, 13, 'RESTART'), [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]);
});

test('effect $F sets the volume of the voice', () => {
    assert.deepEqual([0xF1, 0xF8, 0xFF, 0xF0].map(effect => play({ effects: [effect] }, 1, 'VOLUME')[0]), [0.9, 0.48, 0.06, 1].map(part => Math.floor(63 * part)));
});

test('two entries of an index table can share one element', () => {
    const mod = build({ timbres: [timbre(0), null, timbre(1)], first: [LASTS, 7, NOTE, 1, END] });
    assert.deepEqual(mod.stats.aliasedTimbres, [1]);
    const replayer = new CosoReplayer(mod);
    replayer.tick();
    assert.deepEqual([register(replayer, 'SAMPLE'), register(replayer, 'VOLUME')], [1, 63]);
});

test('references to missing things are counted and do no harm', () => {
    const replayer = new CosoReplayer(build({ instruments: [[0xE2, 9, 0, 0xE1], WAVE_1], first: [LASTS, 0, NOTE, 0, NOTE, 31, NOTE, 0x40, 99, END] }));
    for (let i = 0; i < 3; i++) replayer.tick();
    assert.deepEqual(replayer.stats, { invalid: 4, runaway: 0 }); // Welle 9 (zweimal), Timbre 31, Instrument 99
    assert.equal(register(replayer, 'SAMPLE'), -1);
});

test('a program that turns in circles does not hang', () => {
    const replayer = new CosoReplayer(build({ instruments: [[0xE0, 0], WAVE_1] }));
    replayer.tick();
    assert.equal(replayer.stats.runaway, 1);
});

// --- Ablauf ---

const twoDivisions = (last = 0) => ({ first: [LASTS, 3, NOTE, 0, END], effects: [0, last] });

test('the song repeats after the last division', () => {
    const replayer = new CosoReplayer(build(twoDivisions()));
    const passes = Array.from({ length: 10 }, () => {
        replayer.tick();
        return [replayer.passTick, replayer.loopCount];
    });
    assert.deepEqual(passes, [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [1, 1], [2, 1]]);
    assert.equal(replayer.tickCount, 10);
});

test('effect $8 ends the song', () => {
    const replayer = new CosoReplayer(build(twoDivisions(0x80)));
    for (let i = 0; i < 5; i++) replayer.tick();
    assert.equal(replayer.finished, true);
    assert.deepEqual([register(replayer, 'VOLUME'), register(replayer, 'RESTART')], [0, 0]);
});

test('cosoSongTicks measures a song without playing it', () => {
    assert.deepEqual(cosoSongTicks(build(twoDivisions()), 0), { ticks: 8, complete: true });
    assert.deepEqual(cosoSongTicks(build(twoDivisions(0x80)), 0), { ticks: 4, complete: true });
    assert.deepEqual(cosoSongTicks(build(twoDivisions()), 0, 5), { ticks: 5, complete: false });
});

// --- Echte Stücke ---

const FILES = { 'level-1.hipc': [10752, 384], 'level-2.hipc': [8000], 'titletune.hipc': [22880] };
const { fx, has } = createAmigaFixtureResolver(Object.keys(FILES));
const load = (file, song = 0) => parseCoso(new Uint8Array(readFileSync(fx(file))), { name: file, song });

for (const [file, lengths] of Object.entries(FILES)) {
    test(`${file}: length, voices in step, no broken references`, { skip: !has(file) }, () => {
        lengths.forEach((length, song) => {
            const replayer = new CosoReplayer(load(file, song));
            for (let i = 0; i < length; i++) replayer.tick();
            assert.equal(replayer.loopCount, 0);
            replayer.tick();
            assert.deepEqual(replayer.voices.map(({ laps }) => laps), [1, 1, 1, 1]);
            assert.deepEqual(replayer.stats, { invalid: 0, runaway: 0 });
        });
    });
}

test('seeking gives the same state as playing', { skip: !has('titletune.hipc') }, () => {
    const mod = load('titletune.hipc'), sought = new CosoReplayer(mod), played = new CosoReplayer(mod);
    for (const target of [0, 1, 777, 5000, 12345, 22879]) {
        sought.seek(target);
        while (played.tickCount < target) played.tick();
        assert.deepEqual(sought.regs, played.regs);
        assert.deepEqual(sought.voices, played.voices);
        assert.equal(sought.passTick, played.passTick);
    }
});

test('playing allocates nothing (needs --expose-gc)', { skip: !has('level-1.hipc') || typeof globalThis.gc !== 'function' }, () => {
    const replayer = new CosoReplayer(load('level-1.hipc'));
    for (let i = 0; i < 3000; i++) replayer.tick();
    globalThis.gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 300000; i++) replayer.tick();
    globalThis.gc();
    assert.ok(process.memoryUsage().heapUsed - before < 256 * 1024);
});
