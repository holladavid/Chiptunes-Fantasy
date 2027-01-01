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

test('cells land as wide pixels, free cells keep the picture and the right edge is cut', () => {
    const context = new FakeContext(5, 2);
    const surface = createPixelSurface(context);
    surface.begin();
    surface.fillStyle = PALETTE[2];
    surface.fillRect(0, 0, 5, 2);
    assert.equal(surface.paintCells(Uint8Array.of(1, 255, 0, 255, 1, 1), 3, 2, 2, PALETTE), true);
    surface.end();
    const [black, white, red] = PALETTE.map(word);
    assert.deepEqual([...context.shown], [white, white, red, red, black, red, red, white, white, white]);
});

test('cells are refused once the effect draws on the real canvas', () => {
    const surface = createPixelSurface(new FakeContext(4, 1));
    surface.begin();
    surface.drawImage();
    assert.equal(surface.paintCells(Uint8Array.of(1, 1), 2, 1, 2, PALETTE), false);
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
