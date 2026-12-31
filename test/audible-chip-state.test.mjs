// Anzeige und Ton: Der Chip zeigt nur Registerbilder, deren Ton schon zu hören ist.
import test from 'node:test';
import assert from 'node:assert/strict';

import { CHIP_DETAIL_COUNT } from '../js/audio/chip-details.js';
import { AudibleChipState } from '../js/visuals/audible-chip-state.js';
import { VisualSnapshotQueue } from '../js/visuals/scene-dj.js';

const SESSION = 7;

function createPlayer() {
    const queue = new VisualSnapshotQueue();
    const chip = new AudibleChipState();
    return {
        chip,
        push: (value, audioFrame) => queue.push(
            new Uint8Array(33).fill(value), [value / 10, 0, 0, 0], SESSION, audioFrame, value * 100,
            new Float32Array(CHIP_DETAIL_COUNT).fill(value)
        ),
        showFrame: (heardFrame, { isPlaying = true, session = SESSION } = {}) =>
            chip.advance(isPlaying, session, target => queue.drain(target, heardFrame, session))
    };
}

test('a register image appears when its sound leaves the speaker, not before', () => {
    const { chip, push, showFrame } = createPlayer();
    push(1, 1000);
    push(2, 3000);
    showFrame(500);
    assert.equal(chip.isHeard, false);
    showFrame(1000);
    assert.equal(chip.isHeard, true);
    assert.deepEqual([chip.regs[0], chip.busRate, chip.details[5]], [1, 100, 1]);
    showFrame(2999);
    assert.equal(chip.regs[0], 1, 'stays until the next one is audible');
    assert.equal(chip.snapshots.length, 0);
    showFrame(3000);
    assert.equal(chip.regs[0], 2);
});

test('all images of one browser frame are handed over in order', () => {
    const { chip, push, showFrame } = createPlayer();
    push(3, 100);
    push(9, 200);
    push(4, 300);
    showFrame(300);
    assert.deepEqual(chip.snapshots.map(({ chipRegs }) => chipRegs[0]), [3, 9, 4]);
    assert.equal(chip.regs[0], 4);
});

test('pause and a new tune return to the idle chip', () => {
    const { chip, push, showFrame } = createPlayer();
    push(5, 100);
    showFrame(100);
    showFrame(200, { isPlaying: false });
    assert.deepEqual([chip.volumes[0], chip.regs[0], chip.regs[7], chip.snapshots], [0, 0, 0xFF, null]);

    push(6, 300);
    showFrame(300);
    assert.equal(chip.regs[0], 6);
    showFrame(400, { session: SESSION + 1 });
    assert.equal(chip.regs[0], 0);
});

test('even the longest supported output delay loses no image', () => {
    const { chip, push, showFrame } = createPlayer();
    const imagesInHalfASecond = Math.ceil(0.5 * 48000 / 512);
    for (let i = 0; i < imagesInHalfASecond; i++) push(i, i * 512);
    showFrame(Infinity);
    assert.equal(chip.snapshots.length, imagesInHalfASecond);
});
