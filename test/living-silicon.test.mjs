// Living Silicon: 30 Neuzeichnungen je Sekunde auf jedem Bildschirm, ohne kurze Noten zu verlieren.
import test from 'node:test';
import assert from 'node:assert/strict';

import { CHIP_DETAIL_COUNT } from '../js/audio/chip-details.js';
import { LivingSilicon } from '../js/ui/living-silicon.js';
import { BaseChip } from '../js/ui/silicon/base-chip.js';

function chipState(level = 0, snapshots = []) {
    const details = new Float32Array(CHIP_DETAIL_COUNT);
    details[0] = level;
    return { isHeard: true, volumes: [level, 0, 0, 0], regs: [], busRate: 0, details, snapshots };
}

function snapshot(level) {
    const { volumes, details } = chipState(level);
    return { channelVolumes: volumes, details };
}

function createSilicon() {
    globalThis.document = { getElementById: () => null };
    const silicon = new LivingSilicon('missing');
    const calls = [];
    silicon.playbackState = 'playing';
    silicon.activeChip = {
        measuredLevels: 3,
        update: (volumes, regs, t, busRate, details) => calls.push({ t, volume: volumes[0], level: details[0] }),
        moveBusPackets() {},
        syncReadout() {}
    };
    return { silicon, calls };
}

test('the die is redrawn 30 times per second at 60, 120 and 144 Hz', () => {
    for (const rate of [60, 120, 144]) {
        const { silicon, calls } = createSilicon();
        for (let frame = 0; frame < rate * 2; frame++) silicon.update(chipState(), 5 + frame / rate);
        assert.ok(calls.length >= 56 && calls.length <= 72, `${rate} Hz: ${calls.length} Neuzeichnungen in 2 s`);
    }
});

test('a slow browser still gets every one of its frames', () => {
    const { silicon, calls } = createSilicon();
    for (let frame = 0; frame < 20; frame++) silicon.update(chipState(), 5 + frame / 20);
    assert.equal(calls.length, 20);
});

test('a note between two redraws lights up with the next one, and only once', () => {
    const { silicon, calls } = createSilicon();
    silicon.update(chipState(), 1);
    silicon.update(chipState(0.75), 1 + 1 / 60);
    silicon.update(chipState(), 1 + 2 / 60);
    silicon.update(chipState(), 1 + 3 / 60);
    silicon.update(chipState(), 1 + 4 / 60);
    assert.deepEqual(calls.map(({ volume }) => volume), [0, 0.75, 0]);
    assert.deepEqual(calls.map(({ level }) => level), [0, 0.75, 0]);
});

test('several register images in one browser frame: the loudest of them counts', () => {
    const { silicon, calls } = createSilicon();
    silicon.update(chipState(0, [snapshot(0), snapshot(0.5), snapshot(0)]), 1);
    assert.equal(calls[0].volume, 0.5);
    assert.equal(calls[0].level, 0.5);
});

test('the die waits for the first audible register image', () => {
    const { silicon, calls } = createSilicon();
    silicon.update({ ...chipState(), isHeard: false }, 1);
    assert.equal(calls.length, 0);
    silicon.update(chipState(), 2);
    assert.equal(calls.length, 1);
});

test('core labels replace the chip text and return with the exact core', () => {
    const label = { dataset: { coreLabel: 'output' }, textContent: '6581 R3 OUT' };
    const other = { dataset: { coreLabel: 'unknown' }, textContent: 'AC COUPLED' };
    const chip = new BaseChip({ querySelectorAll: () => [label, other] });
    chip.setCoreLabels({ output: '8580 LINEAR DAC' });
    assert.deepEqual([label.textContent, other.textContent], ['8580 LINEAR DAC', 'AC COUPLED']);
    chip.setCoreLabels(undefined);
    assert.deepEqual([label.textContent, other.textContent], ['6581 R3 OUT', 'AC COUPLED']);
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
