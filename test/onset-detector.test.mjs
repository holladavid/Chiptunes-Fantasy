import test from 'node:test';
import assert from 'node:assert/strict';

import { OnsetDetector } from '../js/visuals/dj/onset-detector.js';
import { VIEW_SECONDS, drumLevel } from './helpers/chip-snapshots.mjs';

// Spielt Trommelschläge [Zeit, Höhe] auf einem Eingang ab und sammelt die erkannten Anschläge.
function hear(hits, { seconds = 4, floor = 0, scale = 1 } = {}) {
    const detector = new OnsetDetector([1]);
    const onsets = [];
    for (let time = 0; time < seconds; time += VIEW_SECONDS) {
        let level = floor;
        for (const [at, height] of hits) level = Math.max(level, drumLevel(time - at, height));
        detector.update([level * scale], VIEW_SECONDS);
        if (detector.started) onsets.push({ time, strength: detector.strength });
        else if (detector.grew) onsets.at(-1).strength = detector.strength;
    }
    return onsets;
}

const quarters = (count, height) => Array.from({ length: count }, (_, beat) => [0.2 + beat * 0.48, height]);

test('every drum is one onset, also when all of them are equally loud', () => {
    const onsets = hear(quarters(8, 0.5));
    assert.equal(onsets.length, 8);
    onsets.forEach(({ time }, beat) => assert.ok(Math.abs(time - 0.2 - beat * 0.48) < 0.025, `Schlag ${beat}: ${time}`));
});

test('a steady tone is no onset after its start', () => {
    assert.equal(hear([], { floor: 0.4 }).length, 1);
});

test('strength is relative to the tune: a quiet mix hits as hard as a loud one', () => {
    const loud = hear(quarters(8, 0.6));
    const quiet = hear(quarters(8, 0.6), { scale: 0.1 });
    assert.equal(quiet.length, loud.length);
    assert.ok(quiet.at(-1).strength > 0.9);
});

test('weak hits are weaker, and never hide the strong hit that follows', () => {
    const hits = quarters(8, 0.6).flatMap(([time, height]) => [[time - 0.09, height * 0.2], [time, height]]);
    const onsets = hear(hits);
    for (const [time] of quarters(8, 0.6).slice(1)) { // Der allererste Ton ist immer der stärkste bisher.
        assert.ok(onsets.some((onset) => Math.abs(onset.time - time) < 0.025 && onset.strength > 0.8), `Schlag bei ${time}`);
    }
});

test('hits closer than a sixteenth at 125 BPM are not separate beats', () => {
    const roll = Array.from({ length: 40 }, (_, index) => [0.2 + index * 0.04, 0.5]);
    const onsets = hear(roll, { seconds: 1.8 });
    for (let i = 1; i < onsets.length; i++) assert.ok(onsets[i].time - onsets[i - 1].time > 0.1);
});

test('strobe guard: never more than seven beats within one second', () => {
    const hits = Array.from({ length: 60 }, (_, index) => [0.2 + index * 0.115, index % 2 ? 0.7 : 0.35]);
    const times = hear(hits, { seconds: 7 }).map((onset) => onset.time);
    assert.ok(times.length > 30);
    for (let i = 7; i < times.length; i++) assert.ok(times[i] - times[i - 7] >= 0.999, `${times[i - 7]} bis ${times[i]}`);
});

test('reset forgets the previous tune', () => {
    const detector = new OnsetDetector([1]);
    detector.update([0.9], VIEW_SECONDS);
    detector.reset();
    detector.update([0], VIEW_SECONDS);
    assert.equal(detector.started, false);
    detector.update([0.02], VIEW_SECONDS);
    assert.equal(detector.started, true);
});
