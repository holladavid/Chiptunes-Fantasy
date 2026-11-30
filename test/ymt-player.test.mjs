import test from 'node:test';
import assert from 'node:assert/strict';

import { parseYM } from '../js/parsers/ym-parser.js';
import { readFileSync } from 'node:fs';
import { YMTPlayer } from '../js/worklets/lib/ymt-player.js';

function row(sample = 0xFF, volume = 63, frequency = 1000) {
    return [sample, volume, frequency >> 8, frequency & 255];
}

test('YMT sample playback uses unsigned normalization, interpolation and end-relative loops', () => {
    const player = new YMTPlayer({
        voices: 1,
        frequencyShift: 0,
        samples: [{ data: new Float32Array([0, 1, 0, -1]), repeatLength: 2 }]
    }, 1000);
    player.applyFrame(new Uint8Array(row(0, 63 | 0x40, 1000)));
    assert.deepEqual(Array.from({ length: 6 }, () => player.mixSample()), [
        0, 63 / 64, 0, -63 / 64, 0, -63 / 64
    ]);
    assert.equal(player.voices[0].running, true);
});

test('0xFF updates pitch without retriggering and zero frequency stops the voice', () => {
    const player = new YMTPlayer({
        voices: 1,
        frequencyShift: 0,
        samples: [{ data: new Float32Array([1, 0, -1, 0]), repeatLength: 4 }]
    }, 1000);
    player.applyFrame(new Uint8Array(row(0, 63, 1000)));
    assert.equal(player.mixSample(), 63 / 64);
    assert.equal(player.voices[0].position, 1);
    player.applyFrame(new Uint8Array(row(0xFF, 63, 500)));
    assert.equal(player.voices[0].position, 1, 'no sample restart');
    assert.equal(player.mixSample(), 0);
    assert.equal(player.voices[0].position, 1.5);
    player.applyFrame(new Uint8Array(row(0xFF, 63, 0)));
    assert.equal(player.voices[0].running, false);
    assert.equal(player.mixSample(), 0);
});

test('YMT frequency shift and voice-count normalization follow the tracker format', () => {
    const sample = { data: new Float32Array([1, 1]), repeatLength: 2 };
    const player = new YMTPlayer({ voices: 2, frequencyShift: 1, samples: [sample] }, 1000);
    player.applyFrame(new Uint8Array([...row(0, 63 | 0x40, 250), ...row(0, 63 | 0x40, 250)]));
    assert.equal(player.voices[0].increment, 0.5);
    assert.equal(player.mixSample(), 2 * (63 / 64) / 2);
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
