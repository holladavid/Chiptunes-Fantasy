import test from 'node:test';
import assert from 'node:assert/strict';

import { PAULA_DETAIL, PAULA_SCOPE_POINTS } from '../js/audio/chip-details.js';
import { Paula8364 } from '../js/ui/silicon/paula-8364.js';
import { PaulaView } from '../js/worklets/lib/chip-view.js';
import { chipDetails, mountChip } from './helpers/fake-chip-dom.mjs';

globalThis.sampleRate = 48000;
globalThis.currentFrame = 0;

const NOT_MODELED = 2;

function registers({ dma, filter }) {
    const regs = new Uint8Array(33);
    regs.set([0x12, 0x34, 0, 16, 1, 0xAC, 64], 0);
    regs.set([0, 0x80, 0, 8, 1, 0xAC, 32], 21);
    regs[29] = filter;
    regs[31] = dma;
    return regs;
}

test('Paula visualization reports per-channel DMA, frequency and register state', () => {
    const { chip, text, node, diagnostics } = mountChip(Paula8364);
    const details = chipDetails([
        [PAULA_DETAIL.LEVEL, 0.8], [PAULA_DETAIL.LEVEL + 3, 0.5], [PAULA_DETAIL.ADDRESS, 0x021234], [PAULA_DETAIL.CHANNEL_COUNT, 4]
    ]);
    chip.update([0.8, 0, 0, 0.5], registers({ dma: 0b1001, filter: 0 }), 1, 0, details);

    assert.equal(text('.paula-channel-state-0'), 'DMA · 8287Hz');
    assert.equal(text('.paula-channel-registers-0'), 'LC:$021234 LEN:16 PER:428');
    assert.equal(text('.paula-vol-txt-0'), 'V:64');
    assert.equal(text('.paula-channel-state-3'), 'DMA · 8287Hz');
    assert.equal(text('.paula-channel-registers-3'), 'LC:n/a LEN:8 PER:428');
    assert.equal(text('.paula-channel-state-1'), 'DMA OFF');
    assert.equal(text('.paula-filter-status'), 'LED FILTER: BYPASS');
    assert.deepEqual(diagnostics().slice(1), ['2/4 CH', 'LIVE', 'BYPASS']);
    assert.equal(node('.sig-path-0').style.opacity > 0, true);
});

test('Paula shows a loaded but stopped channel as off and the studio core without LED filter', () => {
    const { chip, text, diagnostics } = mountChip(Paula8364);
    chip.update([0, 0, 0, 0], registers({ dma: 0, filter: NOT_MODELED }), 1, 0, chipDetails([[PAULA_DETAIL.CHANNEL_COUNT, 6]]));
    assert.equal(text('.paula-channel-state-0'), 'DMA OFF');
    assert.equal(text('.paula-filter-status'), 'NO A500 FILTER IN THE SIGNAL PATH');
    assert.deepEqual(diagnostics().slice(1), ['0/4 CH +2', 'STANDBY', 'NONE']);
});

test('Paula scopes draw the measured DAC output, one step per held sample', () => {
    const { chip, node } = mountChip(Paula8364);
    const details = chipDetails();
    for (let i = 0; i < PAULA_SCOPE_POINTS; i++) details[PAULA_DETAIL.SCOPE_LEFT + i] = i < 40 ? 0.5 : -0.5;
    chip.update([0, 0, 0, 0], registers({ dma: 1, filter: 0 }), 1, 0, details);
    assert.equal(node('.paula-zoh-wave-l').attributes.d, 'M 260 97 H 300 V 113 H 352');
    assert.equal(node('.paula-zoh-wave-r').attributes.d, 'M 260 182 H 352');
});

test('Paula packets carry the loudest value per channel and the newest scope points', () => {
    const sent = [];
    const view = new PaulaView({ postMessage: packet => sent.push(packet.slice()) });
    for (let i = 0; i < 300; i++) view.traceOutputs(i, -i);
    view.traceChannel(2, 0.25);
    view.traceChannel(2, -0.75);
    view.traceChannel(5, 1);
    view.setChannel(1, 0x021234, false, 16, 428, 64, false, 0);
    view.setChannel(2, 0x0A1B2C, true, 0x1234, 428, 64, true, 1);
    for (let block = 0; block < 4; block++) if (view.isDue(new Float32Array(128), null, true, 0)) view.send(12, 6, 1, 0);

    assert.equal(sent.length, 1);
    const details = sent[0].subarray(41);
    assert.equal(details[PAULA_DETAIL.LEVEL + 2], 0.75);
    assert.equal(details[PAULA_DETAIL.ADDRESS + 1], 0x021234);
    assert.equal(details[PAULA_DETAIL.ADDRESS + 2], 0x0A1B2C);
    assert.deepEqual(Array.from(sent[0].slice(4 + 7, 4 + 9)), [0, 0], 'a tracker sample is no DMA pointer for the demo');
    assert.deepEqual(Array.from(sent[0].slice(4 + 14, 4 + 16)), [0x1B, 0x2C]);
    assert.equal(details[PAULA_DETAIL.SCOPE_LEFT + PAULA_SCOPE_POINTS - 1], 299);
    assert.equal(details[PAULA_DETAIL.SCOPE_RIGHT], -(300 - PAULA_SCOPE_POINTS));
    assert.equal(sent[0][39], 0b0100);
});

test('Paula pin numbers and output traces use the package pin geometry', () => {
    const svg = new Paula8364({}).getSvg();

    // DIP-48: Audio liegt an Pin 31 (AUDA, links) und Pin 30 (AUDB, rechts).
    assert.match(svg, /class="silicon-pin pin-paula-31" x="359\.125" y="8"/);
    assert.match(svg, /class="silicon-pin pin-paula-30" x="377\.875" y="8"/);
    assert.match(svg, /d="M 360 77 L 363\.125 77 L 363\.125 8 L 363\.125 -14 L 528 -14 L 528 74 L 558 74/);
    assert.match(svg, /d="M 360 171 L 369 171 L 369 54 L 381\.875 54 L 381\.875 8 L 381\.875 -28/);
    assert.match(svg, /PIN 31 · AUDA \(L\)/);
    assert.match(svg, /PIN 30 · AUDB \(R\)/);
});
