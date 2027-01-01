import test from 'node:test';
import assert from 'node:assert/strict';

class FakeContext {
    constructor(width, height) {
        this.canvas = { width, height };
        this.shown = null;
        this.globalAlpha = 1;
    }
    createImageData(width, height) { return { data: new Uint8ClampedArray(width * height * 4) }; }
    putImageData(image) { this.shown = new Uint32Array(image.data.slice().buffer); }
    drawImage() {}
    fillRect() {}
}
globalThis.CanvasRenderingContext2D = FakeContext;
const { createPixelSurface } = await import('../js/visuals/utils/pixel-surface.js');

const PALETTE = ['#000000', '#ffffff', '#8b4943'];
const word = (hex) => {
    const rgb = parseInt(hex.slice(1), 16);
    return new Uint32Array(Uint8Array.of(rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255).buffer)[0];
};

const field = (cells, columns, rows, cellWidth, top = 0, box = { left: 0, right: columns, first: 0, last: rows }) => [
    { cells, columns, rows, cellWidth, palette: PALETTE, free: 256 ** cells.BYTES_PER_ELEMENT - 1, top }, box
];

test('cells land as wide pixels, free cells keep the picture and the right edge is cut', () => {
    const context = new FakeContext(5, 2);
    const surface = createPixelSurface(context);
    surface.begin();
    surface.fillStyle = PALETTE[2];
    surface.fillRect(0, 0, 5, 2);
    assert.equal(surface.paintCells(...field(Uint8Array.of(1, 255, 0, 255, 1, 1), 3, 2, 2)), true);
    surface.end();
    const [black, white, red] = PALETTE.map(word);
    assert.deepEqual([...context.shown], [white, white, red, red, black, red, red, white, white, white]);
});

test('cells are refused once the effect draws on the real canvas', () => {
    const surface = createPixelSurface(new FakeContext(4, 1));
    surface.begin();
    surface.drawImage();
    assert.equal(surface.paintCells(...field(Uint8Array.of(1, 1), 2, 1, 2)), false);
});

test('black as the first colour is black, not a hole', () => {
    const context = new FakeContext(2, 1);
    const surface = createPixelSurface(context);
    surface.begin();
    surface.fillStyle = PALETTE[0];
    surface.fillRect(0, 0, 1, 1);
    surface.end();
    assert.deepEqual([...context.shown], [word(PALETTE[0]), 0]);
});

test('sixteen-bit cells start at a given line and use 65535 as the free number', () => {
    const context = new FakeContext(2, 3);
    const surface = createPixelSurface(context);
    surface.begin();
    assert.equal(surface.paintCells(...field(Uint16Array.of(1, 65535, 2, 0), 2, 2, 1, 1)), true);
    surface.end();
    const [black, white, red] = PALETTE.map(word);
    assert.deepEqual([...context.shown], [0, 0, white, 0, red, black]);
});

test('only the given box of a field is copied', () => {
    const context = new FakeContext(4, 2);
    const surface = createPixelSurface(context);
    surface.begin();
    surface.paintCells(...field(new Uint8Array(8).fill(1), 4, 2, 1, 0, { left: 1, right: 3, first: 1, last: 2 }));
    surface.end();
    const white = word(PALETTE[1]);
    assert.deepEqual([...context.shown], [0, 0, 0, 0, 0, white, white, 0]);
});

test('cells can hold register numbers, and every line loads its own colours', () => {
    const context = new FakeContext(2, 2);
    const surface = createPixelSurface(context);
    surface.begin();
    const [cells, box] = field(Uint8Array.of(0, 1, 1, 255), 2, 2, 1);
    const registers = new Uint16Array(32);
    registers.set([2, 1], 0);
    registers.set([0, 2], 16);
    surface.paintCells({ ...cells, registers }, box);
    surface.end();
    const [, white, red] = PALETTE.map(word);
    assert.deepEqual([...context.shown], [red, white, red, 0]);
});
