// Der ProTracker-Abspieler: Effekte, Zeit und Eigenheiten. Die Erwartungen folgen dem Abspieler von
// ProTracker 2.3; Vergleiche mit anderen Programmen stehen in module-reference.test.mjs und amiga-registers.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ProTrackerPlayer } from '../js/worklets/lib/protracker-player.js';
import { periodOf } from '../js/worklets/lib/protracker-periods.js';
import { RecordingChannel, buildMod } from './helpers/module-builder.mjs';

const C2 = 428, A2 = 254, C3 = 214;
const SPEED_6_TICK = 14188 * 5;

function play(options, startOrder) {
    const module = buildMod(options);
    const channels = [0, 1, 2, 3].map(() => new RecordingChannel());
    const player = new ProTrackerPlayer(module, channels, startOrder);
    const tick = (count = 1) => {
        for (let i = 0; i < count; i++) do player.run(); while (player.stage !== 0);
    };
    // Periode und Lautstärke nach jedem der nächsten Ticks
    const watch = (count, key) => Array.from({ length: count }, () => { tick(); return channels[0][key]; });
    return { module, channels, player, tick, watch };
}

test('the period table is the one of ProTracker: every finetune step is an eighth of a semitone', () => {
    for (let finetune = 0; finetune < 16; finetune++) {
        const eighths = finetune < 8 ? finetune : finetune - 16;
        for (let note = 0; note < 36; note++) {
            const exact = 856 * 2 ** (-(note + eighths / 8) / 12);
            assert.ok(Math.abs(periodOf(finetune, note) - exact) < 2.5, `${finetune} ${note}`);
        }
    }
    assert.equal(periodOf(1, 12), 425);
});

test('a note plays the sample from its start with the pitch of its finetune', () => {
    const { channels, tick, module } = play({ patterns: [{ '0:0': [C2, 1] }], samples: { 1: { finetune: 1, volume: 40 } } });
    tick();
    assert.deepEqual(channels[0].starts, [{ location: module.sampleTable[1].start, length: 64, period: 425 }]);
    assert.equal(channels[0].volume, 40);
});

test('without a loop the channel ends on a silent word, with a loop on the loop', () => {
    const { channels, tick, module } = play({ patterns: [{ '0:0': [C2, 1], '0:1': [C2, 2] }], samples: { 1: {}, 2: { loop: [16, 32] } } });
    tick();
    const [, plain, looped] = module.sampleTable;
    assert.deepEqual([channels[0].location, channels[0].length], [plain.start, 1]);
    assert.deepEqual([...module.chipRam.subarray(plain.start, plain.start + 2)], [0, 0]);
    assert.deepEqual([channels[1].location, channels[1].length], [looped.start + 32, 32]);
    assert.equal(channels[1].starts[0].length, 48, 'the first pass ends where the loop ends');
});

test('a sample number without a note changes volume and loop, but does not strike', () => {
    const { channels, tick, module } = play({ patterns: [{ '0:0': [C2, 1], '1:0': [0, 2] }], samples: { 1: { loop: [0, 64] }, 2: { loop: [8, 16], volume: 20 } } });
    tick(7);
    assert.equal(channels[0].starts.length, 1);
    assert.equal(channels[0].volume, 20);
    assert.deepEqual([channels[0].location, channels[0].length], [module.sampleTable[2].start + 16, 16]);
});

test('0xy arpeggio cycles through three notes of the same finetune', () => {
    const { watch } = play({ patterns: [{ '0:0': [C2, 1, 0, 0x47] }], samples: { 1: { finetune: 2 } } });
    assert.deepEqual(watch(6, 'period'), [periodOf(2, 12), periodOf(2, 16), periodOf(2, 19), periodOf(2, 12), periodOf(2, 16), periodOf(2, 19)]);
});

test('0xy beyond the highest note: first silence, then the lowest notes of the next finetune', () => {
    const { watch } = play({ patterns: [{ '0:0': [127, 1, 0, 0x34], '1:0': [0, 0, 0, 0x50] }] });
    assert.deepEqual(watch(9, 'period'), [127, 0, 850, 127, 0, 850, 127, periodOf(1, 1), 127]);
});

test('0xy moves a period between two notes to the higher one, even with zero halftones', () => {
    const { watch } = play({ patterns: [{ '0:0': [C3, 1, 1, 1], '1:0': [0, 0, 0, 0x30] }] });
    watch(6, 'period');
    assert.deepEqual(watch(6, 'period'), [209, 170, 202, 209, 170, 202]);
});

test('1xx and 2xx slide on the ticks between rows, have no memory and stop at the edges', () => {
    const { watch } = play({ patterns: [{ '0:0': [C2, 1, 1, 10], '1:0': [0, 0, 1, 0], '2:0': [0, 0, 2, 200] }] });
    assert.deepEqual(watch(6, 'period'), [428, 418, 408, 398, 388, 378]);
    assert.deepEqual(watch(6, 'period'), [378, 378, 378, 378, 378, 378]);
    assert.deepEqual(watch(6, 'period'), [378, 578, 778, 856, 856, 856]);
});

test('3xx glides to the note without striking it, 300 goes on, and it stops on the target', () => {
    const { watch, channels } = play({ patterns: [{ '0:0': [C2, 1], '1:0': [C3, 0, 3, 20], '2:0': [0, 0, 3, 0], '3:0': [0, 0, 3, 0] }] });
    watch(6, 'period');
    assert.deepEqual(watch(6, 'period'), [428, 408, 388, 368, 348, 328]);
    assert.deepEqual(watch(6, 'period'), [328, 308, 288, 268, 248, 228]);
    assert.deepEqual(watch(3, 'period'), [228, 214, 214]);
    assert.equal(channels[0].starts.length, 1);
});

test('4xy vibrato begins on the note, swings both ways and leaves the note alone', () => {
    const { watch } = play({ patterns: [{ '0:0': [C2, 1, 4, 0xF8], '1:0': [0, 0, 4, 0], '2:0': [0] }] });
    const periods = watch(13, 'period');
    assert.equal(periods[1], 428, 'the first step of the wave is zero');
    assert.ok(Math.max(...periods) > 440 && Math.min(...periods) < 416, `${periods}`);
    assert.equal(periods[12], 428);
});

test('7xy tremolo swings the volume, and the last value stays until something sets it', () => {
    const { watch } = play({ patterns: [{ '0:0': [C2, 1, 7, 0x88] }], samples: { 1: { volume: 32 } } });
    const volumes = watch(7, 'volume');
    assert.ok(Math.max(...volumes) > 40);
    assert.equal(volumes[6], volumes[5]);
});

test('Axy slides the volume, up wins over down, and A00 does nothing', () => {
    const { watch } = play({ patterns: [{ '0:0': [C2, 1, 0xA, 0x04], '1:0': [0, 0, 0xA, 0], '2:0': [0, 0, 0xA, 0x2F] }] });
    assert.deepEqual(watch(6, 'volume'), [64, 60, 56, 52, 48, 44]);
    assert.deepEqual(watch(6, 'volume'), [44, 44, 44, 44, 44, 44]);
    assert.deepEqual(watch(6, 'volume'), [44, 46, 48, 50, 52, 54]);
});

test('9xx starts inside the sample; a later note without sample number starts twice as far in', () => {
    const { channels, tick, module } = play({ patterns: [{ '0:0': [C2, 1, 9, 2], '1:0': [C2], '2:0': [C2, 1, 9, 0] }], samples: { 1: { words: 2048 } } });
    tick(13);
    const { start } = module.sampleTable[1];
    assert.deepEqual(channels[0].starts.map(({ location }) => location - start), [512, 1024, 512]);
    assert.deepEqual(channels[0].starts.map(({ length }) => length), [1792, 1536, 1792]);
});

test('E9x strikes again, ECx cuts, EDx waits', () => {
    const { channels, watch, tick } = play({
        patterns: [{ '0:0': [C2, 1, 0xE, 0x92], '0:1': [C2, 1, 0xE, 0xC3], '0:2': [C2, 1, 0xE, 0xD4] }]
    });
    tick(3);
    assert.equal(channels[1].volume, 64);
    assert.equal(channels[2].starts.length, 0);
    tick(3);
    assert.equal(channels[0].starts.length, 3, 'on ticks 0, 2 and 4');
    assert.equal(channels[1].volume, 0);
    assert.deepEqual(channels[2].starts.map(({ period }) => period), [C2]);
    assert.ok(watch);
});

test('E1x, E2x, EAx and EBx act once per row', () => {
    const { watch, channels, tick } = play({ patterns: [{ '0:0': [C2, 1, 0xE, 0x13], '1:0': [0, 0, 0xE, 0x25], '2:0': [0, 0, 0xE, 0xB9], '3:0': [0, 0, 0xE, 0xA2] }] });
    assert.deepEqual(watch(6, 'period'), [425, 425, 425, 425, 425, 425]);
    assert.deepEqual(watch(6, 'period'), [430, 430, 430, 430, 430, 430]);
    tick(6);
    assert.equal(channels[0].volume, 55);
    tick(1);
    assert.equal(channels[0].volume, 57);
});

test('E6x repeats a part of the pattern, EEx holds a row', () => {
    const { player, tick } = play({ patterns: [{ '0:0': [0, 0, 0xF, 1], '2:0': [0, 0, 0xE, 0x60], '4:0': [0, 0, 0xE, 0x62], '6:0': [0, 0, 0xE, 0xE2] }] });
    const rows = Array.from({ length: 16 }, () => { tick(); return player.playedRow; });
    assert.deepEqual(rows, [0, 1, 2, 3, 4, 2, 3, 4, 2, 3, 4, 5, 6, 6, 6, 7]);
});

test('Bxx jumps, Dxx goes on with the next pattern at a decimal row', () => {
    const { player, tick } = play({ patterns: [{ '0:0': [0, 0, 0xF, 1], '1:0': [0, 0, 0xD, 0x12] }, { '12:0': [0, 0, 0xB, 3] }, {}, {}] });
    const places = Array.from({ length: 4 }, () => { tick(); return [player.playedOrder, player.playedRow]; });
    assert.deepEqual(places, [[0, 0], [0, 1], [1, 12], [3, 0]]);
});

test('a tick lasts as long as the timer of the CIA, and a new tempo comes one tick later', () => {
    const { player } = play({ patterns: [{ '0:0': [0, 0, 0xF, 150] }] });
    const length = () => {
        let clocks = 0;
        do clocks += player.run(); while (player.stage !== 0);
        return clocks;
    };
    assert.equal(length(), SPEED_6_TICK);
    assert.equal(length(), (Math.floor(1773447 / 150) + 1) * 5);
});

test('E00 switches the LED filter on, E01 off', () => {
    const { player, tick } = play({ patterns: [{ '0:0': [0, 0, 0xE, 0x00], '1:0': [0, 0, 0xE, 0x01] }] });
    const states = [];
    player.onLedChange = isOn => states.push(isOn);
    tick(1);
    assert.deepEqual(states, [true]);
    tick(6);
    assert.equal(states.at(-1), false);
});

test('notes above B-3 keep their pitch', () => {
    const { channels, tick } = play({ patterns: [{ '0:0': [95, 1], '1:0': [0, 0, 1, 50] }] });
    tick(12);
    assert.equal(channels[0].starts[0].period, 95);
    assert.equal(channels[0].period, 95, 'and slides do not pull them down to 113');
});

test('the song ends where it repeats, and a module can hold several songs', () => {
    const stop = order => ({ '63:0': [0, 0, 0xB, order] });
    const single = play({ patterns: [{}, {}] });
    assert.equal(single.module.length, 768);
    assert.equal(single.module.metadata.songs, 1);

    const jingle = { '3:0': [0, 0, 0xB, 4] };
    const { module } = play({ patterns: [{}, stop(0), {}, stop(2), jingle], orders: [0, 1, 2, 3, 4] });
    assert.deepEqual(module.lengths.map(Math.round), [15, 15], 'the short jingle does not count');
});

test('seeking leaves every register as if the song had played until then', () => {
    const patterns = [{ '0:0': [C2, 1, 0xF, 5], '8:0': [A2, 2, 0xC, 30], '20:0': [0, 0, 1, 3], '40:1': [C3, 1] }, { '0:0': [0, 0, 0xF, 140] }];
    const samples = { 1: {}, 2: { loop: [0, 64] } };
    const through = play({ patterns, samples }), jumped = play({ patterns, samples });
    jumped.player.seekTo(330);
    while (through.player.position < 330) through.tick();
    for (let c = 0; c < 4; c++) {
        const { period, volume, location, length } = through.channels[c];
        assert.deepEqual([jumped.channels[c].period, jumped.channels[c].volume, jumped.channels[c].location, jumped.channels[c].length], [period, volume, location, length]);
    }
    assert.equal(jumped.player.playedRow, through.player.playedRow);
    assert.equal(jumped.player.bpm, 140);
});
