// Living Silicon: 30 Neuzeichnungen je Sekunde auf jedem Bildschirm, ohne kurze Noten zu verlieren.
import test from 'node:test';
import assert from 'node:assert/strict';

import { LivingSilicon } from '../js/ui/living-silicon.js';
import { BaseChip } from '../js/ui/silicon/base-chip.js';

function createSilicon() {
    globalThis.document = { getElementById: () => null };
    const silicon = new LivingSilicon('missing');
    const calls = [];
    silicon.playbackState = 'playing';
    silicon.activeChip = {
        update: (volumes, regs, t) => calls.push({ t, volumes: Array.from(volumes) }),
        moveBusPackets() {},
        syncReadout() {}
    };
    return { silicon, calls };
}

test('the die is redrawn 30 times per second at 60, 120 and 144 Hz', () => {
    for (const rate of [60, 120, 144]) {
        const { silicon, calls } = createSilicon();
        for (let frame = 0; frame < rate * 2; frame++) silicon.update([0, 0, 0, 0], [], 5 + frame / rate);
        assert.ok(calls.length >= 56 && calls.length <= 72, `${rate} Hz: ${calls.length} Neuzeichnungen in 2 s`);
    }
});

test('a slow browser still gets every one of its frames', () => {
    const { silicon, calls } = createSilicon();
    for (let frame = 0; frame < 20; frame++) silicon.update([0, 0, 0, 0], [], 5 + frame / 20);
    assert.equal(calls.length, 20);
});

test('a note between two redraws lights up with the next one, and only once', () => {
    const { silicon, calls } = createSilicon();
    silicon.update([0, 0, 0, 0], [], 1);
    silicon.update([0.75, 0, 0, 0], [], 1 + 1 / 60);
    silicon.update([0, 0, 0, 0], [], 1 + 2 / 60);
    silicon.update([0, 0, 0, 0], [], 1 + 3 / 60);
    silicon.update([0, 0, 0, 0], [], 1 + 4 / 60);
    assert.deepEqual(calls.map(({ volumes }) => volumes[0]), [0, 0.75, 0]);
});

test('only visible bus packets move', () => {
    const chip = new BaseChip(null);
    chip.getBusGlowFilterUrls = () => '';
    const packet = () => ({ _wire: null, style: {}, setAttribute() {}, removeAttribute() {} });
    const [lit, dark] = [packet(), packet()];
    chip.updateBusFlow(lit, 0.8);
    chip.updateBusFlow(dark, 0.8);
    chip.updateBusFlow(dark, 0);
    chip.moveBusPackets(0.6);
    assert.equal(lit.style.strokeDashoffset, '-29.5');
    assert.equal(dark.style.strokeDashoffset, undefined);
});
