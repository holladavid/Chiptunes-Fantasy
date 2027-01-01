import test from 'node:test';
import assert from 'node:assert/strict';

import { MIX_DETAIL, PAULA_DETAIL } from '../js/audio/chip-details.js';
import { PaulaView } from '../js/worklets/lib/chip-view.js';

globalThis.sampleRate = 48000;
globalThis.currentFrame = 0;

const DETAILS = 41;

// Spielt einen Sinuston durch die Anzeige und liefert die Messwerte des letzten Bildes.
function measure(hz, { row = -1, height = 0.5 } = {}) {
    let last = null;
    const view = new PaulaView({ postMessage: (packet) => { last = packet.slice(DETAILS); } });
    const block = new Float32Array(128);
    for (let n = 0; n < 40; n++) {
        for (let i = 0; i < 128; i++) block[i] = height * Math.sin(2 * Math.PI * hz * (n * 128 + i) / sampleRate);
        if (view.isDue(block, block, true, 0)) view.send(12, 4, 1, 0, row);
    }
    return { low: last[MIX_DETAIL.LOW], mid: last[MIX_DETAIL.MID], high: last[MIX_DETAIL.HIGH], row: last[PAULA_DETAIL.ROW] };
}

test('the cores measure bass, mids and highs of the finished sound', () => {
    const bass = measure(50);
    const mids = measure(900);
    const highs = measure(12000);
    assert.ok(bass.low > 0.35 && bass.low > bass.high * 10, JSON.stringify(bass));
    assert.ok(mids.mid > 0.35 && mids.mid > mids.low * 5 && mids.mid > mids.high * 5, JSON.stringify(mids));
    assert.ok(highs.high > highs.low * 100 && highs.high > highs.mid && highs.high > mids.high * 5, JSON.stringify(highs));
});

test('the band levels follow the loudness and fall back to zero in silence', () => {
    assert.ok(Math.abs(measure(50, { height: 0.5 }).low / measure(50, { height: 0.25 }).low - 2) < 0.01);
    const silent = measure(50, { height: 0 });
    assert.deepEqual([silent.low, silent.mid, silent.high], [0, 0, 0]);
});

test('Paula packets carry the pattern row, or -1 when the player has none', () => {
    assert.equal(measure(900, { row: 48 }).row, 48);
    assert.equal(measure(900).row, -1);
});
