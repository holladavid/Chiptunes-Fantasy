// Der YM2149 selbst und der Ausgang des ST, gegen Datenblatt und Schaltplan gerechnet.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ST_CPU_CLOCK, ST_YM_CLOCK, actualYmClock, ymClocksPerCall } from '../js/worklets/lib/atari-timing.js';
import { StOutput } from '../js/worklets/lib/st-output.js';
import { LOUDEST_NODE, YM_CONDUCTANCES, YM_LEVELS, nearestVolume, nodeVoltage, stepOfVolume } from '../js/worklets/lib/ym-levels.js';
import { YmWriteQueue } from '../js/worklets/lib/ym-write-queue.js';
import { CLOCKS_PER_TICK, Ym2149 } from '../js/worklets/lib/ym2149.js';

const TONE_A_ONLY = 0x3E, NOISE_A_ONLY = 0x37, ALL_OFF = 0x3F;

function makeChip(registers) {
    const chip = new Ym2149();
    for (const [register, value] of registers) chip.write(register, value);
    return chip;
}

const play = (chip, ticks) => Array.from({ length: ticks }, () => {
    const level = chip.levels[0];
    chip.tick();
    return level;
});

const edges = levels => levels.flatMap((level, i) => i > 0 && level !== levels[i - 1] ? [i] : []);

test('a tone of period TP has the frequency clock / (16 · TP)', () => {
    for (const period of [1, 2, 7, 100, 0xFFF]) {
        const chip = makeChip([[0, period & 255], [1, period >> 8], [7, TONE_A_ONLY], [8, 15]]);
        const at = edges(play(chip, period * 8 + 2));
        for (let i = 1; i < at.length; i++) assert.equal((at[i] - at[i - 1]) * CLOCKS_PER_TICK, 8 * period);
        assert.ok(at.length >= 7);
    }
});

test('period zero counts like one, and a new period takes effect within the running half wave', () => {
    const zero = play(makeChip([[7, TONE_A_ONLY], [8, 15]]), 40);
    const one = play(makeChip([[0, 1], [7, TONE_A_ONLY], [8, 15]]), 40);
    assert.deepEqual(zero, one);

    const chip = makeChip([[0, 100], [7, TONE_A_ONLY], [8, 15]]);
    play(chip, 60);
    const level = chip.levels[0];
    chip.write(0, 50);
    chip.tick();
    assert.notEqual(chip.levels[0], level, 'the counter has already passed the shorter period');
});

test('the noise is a 17-bit shift register with taps 14 and 17, clocked at clock / (16 · NP)', () => {
    const period = 3;
    const levels = play(makeChip([[6, period], [7, NOISE_A_ONLY], [8, 15]]), 2 * period * 4000);
    // Der erste Wert steht schon vor dem ersten Schritt am Ausgang und kommt danach noch einmal.
    const bits = levels.filter((_, i) => i % (2 * period) === period).map(level => level > 0 ? 1 : 0).slice(1);
    for (let n = 0; n + 17 < bits.length; n++) assert.equal(bits[n + 17], bits[n] ^ bits[n + 3]);
    const share = bits.reduce((sum, bit) => sum + bit, 0) / bits.length;
    assert.ok(share > 0.45 && share < 0.55);
});

test('all sixteen envelope shapes follow the data sheet', () => {
    const up = Array.from({ length: 32 }, (_, i) => i), down = [...up].reverse();
    const hold = value => new Array(32).fill(value);
    const shapes = { 8: [down, down, down], 9: [down, hold(0), hold(0)], 10: [down, up, down], 11: [down, hold(31), hold(31)],
        12: [up, up, up], 13: [up, hold(31), hold(31)], 14: [up, down, up], 15: [up, hold(0), hold(0)] };
    for (let shape = 0; shape < 4; shape++) shapes[shape] = shapes[9];
    for (let shape = 4; shape < 8; shape++) shapes[shape] = shapes[15];
    for (const [shape, runs] of Object.entries(shapes)) {
        const chip = makeChip([[7, ALL_OFF], [8, 16], [11, 2], [13, Number(shape)]]);
        const levels = play(chip, 2 * 96).filter((_, i) => i % 2 === 0);
        assert.deepEqual(levels, runs.flat(), `shape ${shape}`);
    }
});

test('a voice sounds only where tone and noise let it through; with both off it holds its volume', () => {
    const chip = makeChip([[7, ALL_OFF], [8, 9]]);
    assert.deepEqual(new Set(play(chip, 100)), new Set([stepOfVolume(9)]));
    const both = makeChip([[0, 5], [6, 1], [7, 0x36], [8, 15]]), tone = makeChip([[0, 5], [6, 1], [7, TONE_A_ONLY], [8, 15]]), noise = makeChip([[0, 5], [6, 1], [7, NOISE_A_ONLY], [8, 15]]);
    const [b, t, n] = [both, tone, noise].map(each => play(each, 2000));
    assert.deepEqual(b, t.map((level, i) => Math.min(level, n[i])));
});

test('the volumes rise evenly to the ear and the envelope doubles their number', () => {
    assert.equal(YM_LEVELS[31], 1);
    assert.equal(YM_LEVELS[stepOfVolume(0)], 0);
    for (let step = 2; step < 32; step++) assert.ok(YM_LEVELS[step] > YM_LEVELS[step - 1]);
    // Yamaha nennt 3 dB je Lautstärke; gemessen sind es im Mittel der oberen zehn 3,2 dB.
    const fall = 20 * Math.log10(YM_LEVELS[31] / YM_LEVELS[11]) / 10;
    assert.ok(fall > 2.5 && fall < 3.3, `${fall}`);
    for (let volume = 0; volume < 16; volume++) assert.equal(nearestVolume(YM_LEVELS[stepOfVolume(volume)]), volume);
    assert.equal(nearestVolume(0.5), 13, 'silence of an 8-bit sample: volume 13, as in the replay code of Jochen Hippel');
    assert.equal(nearestVolume(0), 0);
    assert.equal(nearestVolume(1), 15);
});

test('loud voices squeeze each other at the common resistor', () => {
    const loud = YM_CONDUCTANCES[31];
    const one = nodeVoltage(loud), two = nodeVoltage(2 * loud), three = nodeVoltage(3 * loud);
    assert.ok(Math.abs(one - 1) < 1e-9);
    assert.ok(two - one < 0.65 && three - two < two - one);
    assert.equal(three, LOUDEST_NODE);
});

test('the capacitor lets the voltage rise faster than it falls', () => {
    const settle = (output, levels, steps) => Array.from({ length: steps }, () => {
        output.hold(levels, CLOCKS_PER_TICK);
        return output.take();
    });
    const output = new StOutput(ST_YM_CLOCK);
    const top = settle(output, [31, 31, 31], 400);
    assert.ok(Math.abs(top.at(-1) - 1) < 1e-3, 'three loud voices are full scale');
    const bottom = settle(output, [0, 0, 0], 400);
    assert.ok(Math.abs(bottom.at(-1)) < 1e-3);

    // Zeitkonstante aus dem Schritt, in dem 1 - 1/e erreicht ist
    const seconds = curve => curve.findIndex(value => value >= 1 - 1 / Math.E) * CLOCKS_PER_TICK / ST_YM_CLOCK;
    const cornerUp = 1 / (2 * Math.PI * seconds(top)), cornerDown = 1 / (2 * Math.PI * seconds(bottom.map(value => 1 - value)));
    assert.ok(cornerUp > 4000 && cornerUp < 5000, `${cornerUp}`);
    assert.ok(cornerDown > 1900 && cornerDown < 2250, `${cornerDown}`);
});

test('splitting a step changes nothing', () => {
    const whole = new StOutput(ST_YM_CLOCK), split = new StOutput(ST_YM_CLOCK);
    for (let i = 0; i < 100; i++) {
        const levels = [i * 7 % 32, i * 3 % 32, i * 5 % 32];
        whole.hold(levels, 8);
        split.hold(levels, 2.5);
        split.hold(levels, 5.5);
        assert.ok(Math.abs(whole.take() - split.take()) < 1e-6);
    }
});

test('the clocks are those of a PAL machine; other computers keep their own', () => {
    assert.equal(ST_YM_CLOCK, ST_CPU_CLOCK / 4);
    assert.equal(actualYmClock(2_000_000), ST_YM_CLOCK);
    assert.equal(actualYmClock(2_002_653), ST_YM_CLOCK);
    assert.equal(actualYmClock(1_773_400), 1_773_400, 'ZX Spectrum');
    assert.equal(actualYmClock(1_000_000), 1_000_000, 'Amstrad CPC');
    assert.equal(actualYmClock(undefined), ST_YM_CLOCK);
    assert.equal(ymClocksPerCall(50, ST_YM_CLOCK), 40064, 'one picture of 313 lines');
    assert.equal(ymClocksPerCall(50, 1_000_000), 20_000);
    assert.equal(ymClocksPerCall(200, ST_YM_CLOCK), ST_YM_CLOCK / 200);
});

test('the write queue keeps its order while it grows', () => {
    const queue = new YmWriteQueue();
    let added = 0, taken = 0;
    assert.equal(queue.nextClock, Infinity);
    for (let round = 0; round < 40; round++) {
        for (let i = 0; i < 100; i++) queue.add(added, added % 14, added++ & 255, added % 3 ? NaN : 0.25);
        for (let i = 0; i < 60; i++) {
            assert.equal(queue.nextClock, taken);
            queue.take();
            assert.deepEqual([queue.register, queue.value], [taken % 14, taken & 255]);
            taken++;
        }
    }
    while (queue.nextClock < Infinity) {
        queue.take();
        taken++;
    }
    assert.equal(taken, added);
});
