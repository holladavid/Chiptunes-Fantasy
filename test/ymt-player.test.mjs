import test from 'node:test';
import assert from 'node:assert/strict';

import { parseYM } from '../js/parsers/ym-parser.js';
import { readFileSync } from 'node:fs';
import { YmtPlayer } from '../js/worklets/lib/ymt-player.js';

function row(sample = 0xFF, volume = 63, frequency = 1000) {
    return [sample, volume, frequency >> 8, frequency & 255];
}

// rows: je Bild die Bytes aller Stimmen. Bei 1000 Hz Ausgabe und 100 Bildern je Sekunde dauert ein Bild 10 Samples.
const makePlayer = (tracker, rows, loopFrame = 0) => new YmtPlayer({ tracker, track: rows.map(bytes => Uint8Array.from(bytes)), playerRate: 100, loopFrame }, 1000);
const next = (player, count) => Array.from({ length: count }, () => player.next());

test('samples are interpolated and loop from their end', () => {
    const sample = { data: new Float32Array([0, 1, 0, -1]), repeatLength: 2 };
    const player = makePlayer({ voices: 1, frequencyShift: 0, samples: [sample] }, [row(0, 63 | 0x40, 1000)]);
    assert.deepEqual(next(player, 6), [0, 63 / 64, 0, -63 / 64, 0, -63 / 64]);
    const half = makePlayer({ voices: 1, frequencyShift: 0, samples: [sample] }, [row(0, 63 | 0x40, 500)]);
    assert.deepEqual(next(half, 4), [0, 63 / 128, 63 / 64, 63 / 128]);
});

test('0xFF changes the pitch without starting again and frequency zero stops the voice', () => {
    const sample = { data: new Float32Array(64).map((_, i) => i / 64), repeatLength: 64 };
    const player = makePlayer({ voices: 1, frequencyShift: 0, samples: [sample] }, [row(0, 63, 1000), row(0xFF, 63, 2000), row(0xFF, 63, 0)]);
    const played = next(player, 30).map(value => Math.round(value * 64 * 64 / 63));
    assert.deepEqual(played, [...Array.from({ length: 10 }, (_, i) => i), ...Array.from({ length: 10 }, (_, i) => 10 + 2 * i), ...new Array(10).fill(0)]);
});

test('frequency shift and number of voices follow the file', () => {
    const sample = { data: new Float32Array([1, 1]), repeatLength: 2 };
    const player = makePlayer({ voices: 2, frequencyShift: 1, samples: [sample] }, [[...row(0, 63 | 0x40, 250), ...row(0, 63 | 0x40, 250)]]);
    assert.equal(player.next(), 2 * (63 / 64) / 2);
    assert.equal(player.voices[0].increment, 0.5);
    assert.deepEqual([...player.levels], [63 / 128, 63 / 128]);
});

test('the song loops and can be entered anywhere', () => {
    const constant = value => ({ data: new Float32Array(200).fill(value), repeatLength: 200 });
    const player = makePlayer({ voices: 1, frequencyShift: 0, samples: [constant(0.25), constant(0.5), constant(0.75)] }, [row(0), row(1), row(2)], 1);
    const order = count => next(player, count * 10).filter((_, i) => i % 10 === 5).map(value => Math.round(value * 64 / 63 * 4));
    assert.deepEqual(order(6), [1, 2, 3, 2, 3, 2]);
    assert.equal(player.seekTo(2), 0);
    assert.deepEqual(order(2), [3, 2]);
});

test('broken trackers are refused', () => {
    assert.throws(() => makePlayer({ voices: 5, samples: [] }, [row()]), RangeError);
    assert.throws(() => makePlayer(null, [row()]), RangeError);
});

test('Ace II Digital exposes its actual three-voice, seven-sample YMT2 bank', () => {
    const path = new URL('../tracks/atari/demoscene/big-demo/ace-2-digital.ym', import.meta.url);
    const track = parseYM(readFileSync(path));
    assert.equal(track.frames.length, 24000);
    assert.equal(track.tracker.voices, 3);
    assert.equal(track.tracker.samples.length, 7);
    assert.equal(track.tracker.frequencyShift, 3);
    assert.deepEqual(track.tracker.samples.map(sample => sample.data.length), [11776, 512, 5120, 5760, 11776, 11776, 304]);
    assert.equal(track.tracker.samples[6].repeatLength, 304, 'oversized archived repeat is clamped to sample size');
});
