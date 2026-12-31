// Living Silicon des SID: Die Werte kommen aus dem Klangkern, nicht aus eigenen Formeln.
import test from 'node:test';
import assert from 'node:assert/strict';

import { SID_DETAIL } from '../js/audio/chip-details.js';
import { Sid6581 } from '../js/ui/silicon/sid-6581.js';
import { chipDetails, mountChip } from './helpers/fake-chip-dom.mjs';

const PAL = 985248;
const NTSC = 1022727;

function details({ cutoff = 240, clock = PAL, digi = 0 } = {}) {
    return chipDetails([[SID_DETAIL.CUTOFF_HZ, cutoff], [SID_DETAIL.CLOCK_HZ, clock], [SID_DETAIL.DIGI_HZ, digi]]);
}

function registers(entries = {}) {
    const regs = new Uint8Array(33);
    regs[24] = 0x0F;
    for (const [index, value] of Object.entries(entries)) regs[index] = value;
    return regs;
}

test('the filter shows the cutoff the running core uses', () => {
    const { chip, text } = mountChip(Sid6581);
    chip.update([0, 0, 0], registers({ 22: 0x80 }), 1, 0, details({ cutoff: 7859.6 }));
    assert.equal(text('.sid-filt-cut'), 'FC:7.86kHz');
    chip.update([0, 0, 0], registers({ 22: 0x80 }), 2, 0, details({ cutoff: 14123.6 }));
    assert.equal(text('.sid-filt-cut'), 'FC:14.1kHz');
    chip.update([0, 0, 0], registers(), 3, 0, details({ cutoff: 240 }));
    assert.equal(text('.sid-filt-cut'), 'FC:240Hz');
});

test('pitch follows the PAL or NTSC clock of the tune', () => {
    const regs = registers({ 0: 0xD6, 1: 0x1C });
    const { chip, text, diagnostics } = mountChip(Sid6581);
    chip.update([1, 0, 0], regs, 1, 0, details());
    assert.equal(text('.sid-osc1-hz'), '434Hz');
    assert.equal(diagnostics()[0], '0.985 MHz');
    chip.update([1, 0, 0], regs, 2, 0, details({ clock: NTSC }));
    assert.equal(text('.sid-osc1-hz'), '450Hz');
    assert.equal(diagnostics()[0], '1.023 MHz');
});

test('a voice with a stopped oscillator is not idle', () => {
    const { chip, text } = mountChip(Sid6581);
    chip.update([1, 0, 0], registers({ 4: 0x41 }), 1, 0, details());
    assert.equal(text('.sid-osc1-hz'), '0Hz');
    chip.update([1, 0, 0], registers(), 2, 0, details());
    assert.equal(text('.sid-osc1-hz'), 'IDLE');
});

test('a fade is no digi; samples are named with their rate', () => {
    const { chip, text } = mountChip(Sid6581);
    chip.update([1, 0, 0], registers({ 24: 0x0F }), 1, 0, details());
    chip.update([1, 0, 0], registers({ 24: 0x0A }), 1.05, 0, details());
    assert.equal(text('.sid-digi-status'), '4-BIT DAC');

    chip.update([1, 0, 0], registers({ 25: 64 }), 1.1, 0, details({ digi: 6000 }));
    assert.equal(text('.sid-digi-status'), '$D418 DIGI');
    assert.equal(text('.sid-digi-sub'), '4-BIT 6.0kHz');
    chip.update([1, 0, 0], registers({ 26: 1 }), 1.15, 0, details({ digi: 6000 }));
    assert.equal(text('.sid-digi-status'), 'PLAYSID DMA');

    for (let t = 1.2; t < 1.7; t += 0.05) chip.update([1, 0, 0], registers(), t, 0, details());
    assert.equal(text('.sid-digi-status'), '4-BIT DAC');
});

test('an open envelope without a waveform sends no signal', () => {
    const { chip, node } = mountChip(Sid6581);
    chip.getBusGlowFilterUrls = () => '';
    chip.update([1, 0, 0], registers({ 4: 0x01 }), 1, 0, details());
    assert.equal(node('.sig-osc1-byp').style.opacity, '0');
    chip.update([1, 0, 0], registers({ 4: 0x21 }), 2, 0, details());
    assert.equal(node('.sig-osc1-byp').style.opacity > 0, true);
});
