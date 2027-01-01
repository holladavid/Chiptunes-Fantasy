import test from 'node:test';
import assert from 'node:assert/strict';

import {
    Bob, CLOUD_STEPS, CLOUD_WIDTH, ColorFade, FREE, Mirror, OCS, OcsField, Voices,
    castShadow, cloudBank, copperColor, dim, dither, isLaid, mix, noiseField, once, paintClouds, ramp, rgb
} from '../js/visuals/dse/amiga/amiga-kit.js';

const channels = (color) => [color >> 8, (color >> 4) & 15, color & 15];

test('the palette holds all 4096 register values, digit for digit', () => {
    assert.equal(new Set(OCS).size, 4096);
    assert.deepEqual([OCS[0x000], OCS[0xf80], OCS[0x39c], OCS[0xfff]], ['#000000', '#ff8800', '#3399cc', '#ffffff']);
});

test('colours mix channel by channel and never leave the register', () => {
    assert.equal(rgb(20, -3, 7.6), 0xf08);
    assert.equal(mix(0x0f4, 0xf08, 0), 0x0f4);
    assert.equal(mix(0x0f4, 0xf08, 1), 0xf08);
    assert.equal(mix(0x000, 0xfa4, 0.5), 0x852);
    assert.equal(dim(0xfff, 0), 0);
    const steps = ramp([0x000, 0x48c, 0xfff], 9);
    assert.deepEqual([steps[0], steps[4], steps[8]], [0x000, 0x48c, 0xfff]);
});

test('a copper gradient hits the stops and shows in-between steps on alternate lines', () => {
    const stops = [0x000, 0x840];
    assert.equal(copperColor(stops, 0, 3), 0x000);
    assert.equal(copperColor(stops, 1, 2), 0x840);
    const red = [0, 1, 2, 3].map((line) => channels(copperColor(stops, 0.3125, line))[0]); // Rot 2,5
    assert.deepEqual([...red].sort(), [2, 2, 3, 3]);
    assert.equal(copperColor(stops, 1, 0, 0), 0x000);
});

test('ordered dither keeps whole steps and mixes halves evenly', () => {
    const cells = (level) => Array.from({ length: 16 }, (_, i) => dither(level, i & 3, i >> 2));
    assert.deepEqual(new Set(cells(5)), new Set([5]));
    assert.equal(cells(5.5).filter((step) => step === 6).length, 8);
});

test('a colour fade moves all registers together, dims them and comes back after the afterglow', () => {
    const fade = new ColorFade([[0x000, 0x800], [0xf00, 0x0f0], [0x00f, 0x00f]]);
    const pace = (state, previousState = state) => ({ dt: 0.1, state, previousState, hasChanged: state !== previousState });
    fade.go(1);
    fade.follow(pace('playing'), 2);
    assert.ok(fade.colors[0] > 0x000 && fade.colors[0] < 0xf00);
    for (let i = 0; i < 12; i++) fade.follow(pace('playing'), 2);
    assert.deepEqual([...fade.colors], [0xf00, 0x0f0]);
    fade.follow(pace('playing'), 2, 0);
    assert.deepEqual([...fade.colors], [0, 0]);
    fade.follow(pace('afterglow', 'playing'), 2);
    assert.equal(fade.next, 2);
    fade.follow(pace('playing', 'afterglow'), 2);
    assert.equal(fade.next, 1);
});

test('a change in the middle of a fade starts from the colour that is on screen', () => {
    const fade = new ColorFade([[0x000], [0xf00], [0x00f]]);
    fade.go(1);
    for (let i = 0; i < 4; i++) fade.follow({ dt: 0.1 }, 0);
    const [red] = channels(fade.colors[0]);
    fade.go(2);
    fade.follow({ dt: 0.001 }, 0);
    assert.ok(Math.abs(channels(fade.colors[0])[0] - red) <= 1);
});

test('a mirror darkens every colour towards its material', () => {
    const mirror = new Mirror(0.8, 0.25);
    const table = mirror.tint(0x02a);
    assert.equal(table.length, 4096);
    assert.deepEqual(channels(table[0xf00]), [9, 1, 3]);
    assert.equal(mirror.tint(0x02a), table);
    assert.notEqual(mirror.tint(0xfff)[0x000], 0x013);
});

test('four voices rise fast, fall slowly and stand left, right, right, left', () => {
    const voices = new Voices(0.05);
    voices.follow({ smooth: [1, 0, 0, 0] }, 0.05);
    const risen = voices.levels[0];
    voices.follow({ smooth: [0, 0, 0, 0] }, 0.05);
    assert.ok(risen > 0.6 && voices.levels[0] > risen * 0.6);
    voices.levels.set([0.1, 0.2, 0.3, 0.4]);
    assert.deepEqual([0, 1 / 3, 2 / 3, 1].map((place) => Math.round(voices.at(place) * 10)), [1, 4, 2, 3]);
    voices.follow(undefined, 0.02);
});

test('a bob is cut at the field, can be turned around and leaves gaps free', () => {
    const field = new OcsField();
    field.fit(4, 3);
    const bob = new Bob(['12', '.1']);
    bob.paint(field, 1, 2, [0, 0xf00, 0x0f0]);
    assert.deepEqual([...field.cells.subarray(0, 8)], [0xf00, 0x0f0, FREE, FREE, FREE, 0xf00, FREE, FREE]);
    bob.paint(field, 4, 1, [0, 0x111, 0x222], 1, true);
    assert.equal(field.cells[3], 0x111, 'die obere Zeile liegt über dem Feld, die rechte Spalte daneben');
});

test('a shadow only falls on free cells', () => {
    const field = new OcsField();
    field.fit(16, 8);
    field.cells[4 * 16 + 7] = 0xabc;
    castShadow(field, 8, 4, 6, 3);
    assert.equal(field.cells[4 * 16 + 7], 0xabc);
    assert.ok(field.cells.includes(0x000) && field.cells[0] === FREE);
});

test('noise and cloud banks repeat without a seam', () => {
    const noise = noiseField(8, 4, 5);
    for (const y of [0.3, 2.7]) assert.ok(Math.abs(noise(7.999, y) - noise(0, y)) < 0.01);
    assert.equal(noise(3.4, 1.2), noise(11.4, 5.2));
    const bank = cloudBank(40, { cells: 8, flat: 0.3, light: 1 });
    assert.equal(bank.levels.length, CLOUD_WIDTH * bank.rows);
    assert.ok(bank.levels.every((level) => level <= CLOUD_STEPS));
    const share = bank.levels.filter((level) => level > 0).length / bank.levels.length;
    assert.ok(share > 0.08 && share < 0.7, `bedeckt ${share}`);

    // Gemalt wird Punkt für Punkt, was in der Bank steht, auch über die Naht hinweg.
    const field = new OcsField();
    field.fit(700, 50);
    paintClouds(field, bank, 5, 40, 300, Uint16Array.from({ length: CLOUD_STEPS + 1 }, (_, i) => i), 1);
    for (let row = 0; row < 50; row++) {
        for (let x = 0; x < 700; x += 7) {
            const level = row >= 5 && row < 40 ? bank.levels[(row - 5) * CLOUD_WIDTH + ((x + 300) % CLOUD_WIDTH)] : 0;
            assert.equal(field.cells[row * 700 + x], level > 0 ? level : FREE);
        }
    }
});

test('a table is only built when somebody needs it, and only once', () => {
    let built = 0;
    const table = once(() => ({ number: ++built }));
    assert.equal(built, 0);
    assert.equal(table(), table());
    assert.equal(built, 1);
});

test('floors build up from the front', () => {
    const laid = (visibility) => Array.from({ length: 100 }, (_, line) => isLaid(visibility, (line + 0.5) / 100, line));
    assert.ok(laid(0.04).filter(Boolean).length < 4);
    assert.ok(laid(0.5)[99] && !laid(0.5)[0]);
    assert.ok(laid(1).every(Boolean));
});
