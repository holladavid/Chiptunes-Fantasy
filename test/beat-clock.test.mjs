import test from 'node:test';
import assert from 'node:assert/strict';

import { BeatClock } from '../js/visuals/dj/beat-clock.js';
import { VIEW_SECONDS } from './helpers/chip-snapshots.mjs';

// Vier Viertel: Bassdrum auf 1 und 3, Snare auf 2 und 4, Becken auf allen Achteln.
function runDrums(beatSeconds, seconds) {
    const clock = new BeatClock();
    const beats = [];
    const bars = [];
    let lastEighth = -1;
    for (let time = 0; time < seconds; time += VIEW_SECONDS) {
        const eighth = Math.floor(time / (beatSeconds / 2));
        let rise = 0;
        let low = 0;
        if (eighth !== lastEighth) {
            lastEighth = eighth;
            const place = eighth % 8;
            low = place === 0 ? 2.5 : (place === 4 ? 0.8 : 0);
            rise = place % 4 === 0 ? 1.5 + low : (place % 4 === 2 ? 1.5 : 0.4);
        }
        clock.update(rise, low, VIEW_SECONDS);
        if (clock.isBeat) beats.push(time);
        if (clock.isBar) bars.push(time);
    }
    return { clock, beats, bars };
}

for (const bpm of [90, 100, 125, 140, 150]) {
    test(`the clock finds ${bpm} BPM and the first beat of the bar`, () => {
        const beatSeconds = 60 / bpm;
        const { clock, beats, bars } = runDrums(beatSeconds, 24);
        assert.ok(Math.abs(clock.beatSeconds / beatSeconds - 1) < 0.01, `${60 / clock.beatSeconds} BPM`);

        // Die Uhr meldet eine Zeile erst, wenn ihr Anschlag sicher angekommen ist, also rund 30 ms später.
        const offset = (time, grid) => Math.abs(time - Math.round(time / grid) * grid);
        for (const time of beats.filter((beat) => beat > 8)) assert.ok(offset(time, beatSeconds) < 0.07, `Schlag ${time}`);
        for (const time of bars.filter((bar) => bar > 12)) assert.ok(offset(time, beatSeconds * 4) < 0.07, `Takt ${time}`);
    });
}

test('silence has no tempo', () => {
    const clock = new BeatClock();
    for (let i = 0; i < 1000; i++) clock.update(0, 0, VIEW_SECONDS);
    assert.equal(clock.isRunning, false);
});

test('modules tell their row, so beat and bar are exact from the first row on', () => {
    for (const [rowSeconds, rowsPerBeat] of [[0.12, 4], [0.08, 8], [0.24, 2]]) {
        const clock = new BeatClock();
        const bars = [];
        let row = -1;
        for (let time = 0; time < 20; time += VIEW_SECONDS) {
            row = Math.floor(time / rowSeconds) % 64;
            clock.update(0, 0, VIEW_SECONDS, row);
            if (clock.isBar && time > 2) bars.push(row);
        }
        assert.ok(bars.length > 5);
        for (const bar of bars) assert.equal(bar % (rowsPerBeat * 4), 0, `Zeile ${bar}`);
        assert.ok(Math.abs(clock.beatSeconds - rowSeconds * rowsPerBeat) < 0.02);
    }
});
