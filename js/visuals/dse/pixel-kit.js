// === js/visuals/dse/pixel-kit.js ===
// Malen mit Farbnummern, für die Exact-Fassungen von Amiga und Atari: Flächen füllen, Figuren einsetzen,
// Schrift. Auf dem Amiga erledigt das der Blitter, auf dem ST der Prozessor. Ein Bild ist hier immer
// { width, height, pixels } mit einem Byte je Pixel.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH } from '../utils/bitmap-font.js';

export function fillRect({ pixels, width, height }, x, y, wide, tall, number) {
    const left = Math.max(0, x);
    const right = Math.min(width, x + wide);
    if (right <= left) return;
    for (let row = Math.max(0, y); row < Math.min(height, y + tall); row++) pixels.fill(number, row * width + left, row * width + right);
}

// Figur aus einer Funktion, die zu jedem Pixel die Farbnummer nennt; 0 ist durchsichtig.
export function shapeFrom(width, height, numberAt) {
    const pixels = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels[y * width + x] = numberAt(x, y) || 0;
    return { width, height, pixels };
}

// Setzt eine Figur ein, x und y: linke obere Ecke
export function blit({ pixels, width, height }, figure, x, y) {
    const first = Math.max(0, -x);
    const last = Math.min(figure.width, width - x);
    for (let row = Math.max(0, -y); row < Math.min(figure.height, height - y); row++) {
        const source = row * figure.width;
        const out = (y + row) * width + x;
        for (let column = first; column < last; column++) {
            const number = figure.pixels[source + column];
            if (number > 0) pixels[out + column] = number;
        }
    }
}

// Schrift aus dem 5 × 7-Zeichensatz, scale: Pixel je Punkt
export function write(field, text, x, y, number, scale = 1) {
    for (let i = 0; i < text.length; i++) {
        const glyph = GLYPHS[text[i]];
        if (!glyph) continue;
        for (let row = 0; row < GLYPH_HEIGHT; row++) {
            for (let column = 0; column < GLYPH_WIDTH; column++) {
                if (!((glyph[row] >> (GLYPH_WIDTH - 1 - column)) & 1)) continue;
                fillRect(field, x + (i * (GLYPH_WIDTH + 1) + column) * scale, y + row * scale, scale, scale, number);
            }
        }
    }
}

export const textWidth = (text, scale = 1) => (text.length * (GLYPH_WIDTH + 1) - 1) * scale;

// Runde Scheibe aus nebeneinanderliegenden Sprites, jedes 16 Pixel breit
export function discSprites(radius, count) {
    return Array.from({ length: count }, (_, sprite) => shapeFrom(16, 2 * radius, (x, y) => {
        const dx = sprite * 16 + x + 0.5 - count * 8;
        return dx * dx + (y + 0.5 - radius) ** 2 <= radius * radius ? 1 : 0;
    }).pixels);
}
