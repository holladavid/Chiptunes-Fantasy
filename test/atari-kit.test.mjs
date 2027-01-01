// Der Baukasten der Atari-Effekte. Was er mit dem Amiga teilt, prüft amiga-kit.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

import { Brush, SHIFTER, ShifterField, Voices, fillFace, mix, plotLine, turner } from '../js/visuals/dse/atari/atari-kit.js';

const fieldOf = (width, height, isLayer = true) => {
    const field = new ShifterField(isLayer);
    field.fit(width, height);
    return field;
};
const rowsOf = ({ cells, columns, rows }) => Array.from({ length: rows }, (_, row) => [...cells.subarray(row * columns, (row + 1) * columns)].join(''));

test('the palette holds all 512 colours of the ST under their register values', () => {
    const valid = Array.from({ length: 512 }, (_, i) => ((i >> 6) << 8) | (((i >> 3) & 7) << 4) | (i & 7));
    assert.equal(new Set(valid.map((color) => SHIFTER[color])).size, 512);
    assert.deepEqual([SHIFTER[0x000], SHIFTER[0x740], SHIFTER[0x123], SHIFTER[0x777]], ['#000000', '#fc9000', '#24486c', '#fcfcfc']);
    for (const from of [0x000, 0x707, 0x350]) for (const to of [0x777, 0x070]) assert.ok(SHIFTER[mix(from, to, 0.37)], 'Mischungen bleiben gültig');
});

test('a layer lets the background through register 0, a full picture does not', () => {
    const drawn = [];
    const ctx = { set fillStyle(style) { this.style = style; }, fillRect(x, y, w, h) { drawn.push([this.style, x, y, w, h]); } };
    for (const isLayer of [true, false]) {
        const field = fieldOf(3, 1, isLayer);
        field.cells.set([0, 1, 1]);
        field.load([0x100, 0x070]);
        field.draw(ctx, 3);
    }
    assert.deepEqual(drawn, [['#00fc00', 1, 0, 2, 1], ['#240000', 0, 0, 1, 1], ['#00fc00', 1, 0, 2, 1]]);
});

test('every line has its own sixteen registers', () => {
    const field = fieldOf(2, 5);
    field.load([0x111, 0x222], 3, 1, 3);
    assert.deepEqual([0, 1, 2, 3].map((row) => field.registers[row * 16 + 4]), [0, 0x222, 0x222, 0]);
    field.blend(Uint16Array.of(0x000, 0x700, 0x700, 0x700), 1);
    assert.equal(field.registers[1], 0x000);
    assert.ok(field.registers[4 * 16 + 1] >= 0x500, 'unten gilt die zweite Hälfte');
    assert.equal(field.registers[2 * 16 + 2], 0x700);
});

test('blocks, discs and the brush are cut at the edge of the field', () => {
    const field = fieldOf(6, 4);
    field.block(-3, 2, 2, 9, 1);
    const brush = new Brush(field);
    brush.fillStyle = 2;
    brush.fillRect(4, -1, 5, 2);
    assert.deepEqual(rowsOf(field), ['000022', '000000', '110000', '110000']);
    field.disc(3, 2, 40, 40, 3);
    assert.ok(field.cells.every((register) => register === 3));
});

test('lines reach both ends and never leave the field', () => {
    const field = fieldOf(8, 5);
    plotLine(field, 1, 1, 6, 3, 1);
    assert.equal(field.cells[1 * 8 + 1], 1);
    assert.equal(field.cells[3 * 8 + 6], 1);
    assert.equal(field.cells.filter((register) => register === 1).length, 6, 'ein Pixel je Spalte');
    const wild = fieldOf(8, 5);
    plotLine(wild, -900, -400, 700, 500, 1);
    plotLine(wild, 3, -50, 3, 60, 2);
    plotLine(wild, 20, 2, 90, 2, 3);
    assert.equal(wild.cells.length, 40);
    assert.equal(wild.cells.filter((register) => register === 2).length, 5);
    assert.ok(!wild.cells.includes(3));
});

test('faces share their edges without gap or overlap and dither between two registers', () => {
    const field = fieldOf(40, 40);
    const [a, b, c, d] = [[3.2, 4.7], [36.6, 8.1], [33.3, 35.9], [5.9, 31.4]];
    fillFace(field, [a, b, c], 1, 0);
    const first = field.cells.slice();
    fillFace(field, [a, c, d], 2, 0);
    for (let i = 0; i < first.length; i++) assert.ok(!(first[i] === 1 && field.cells[i] === 2), 'keine Fläche übermalt die andere');
    for (let row = 6; row < 31; row++) {
        const line = field.cells.subarray(row * 40, (row + 1) * 40);
        assert.ok(line.subarray(line.findIndex(Boolean), line.findLastIndex(Boolean) + 1).every(Boolean), `Lücke in Zeile ${row}`);
    }
    field.cells.fill(0);
    fillFace(field, [[0, 0], [40, 0], [40, 40], [0, 40]], 5, 1.5);
    assert.equal(field.cells.filter((register) => register === 6).length, 800);
    assert.equal(field.cells.filter((register) => register === 7).length, 800);
});

test('turning keeps lengths, and the three voices stand in a row', () => {
    const point = turner([0.7, -1.9, 2.4])(1, 2, 2, [0, 0, 0]);
    assert.ok(Math.abs(Math.hypot(...point) - 3) < 1e-9);
    const voices = new Voices();
    voices.levels.set([0.2, 0.4, 0.8]);
    assert.deepEqual([0, 0.25, 0.5, 1].map((place) => Math.round(voices.at(place) * 10)), [2, 3, 4, 8]);
});
