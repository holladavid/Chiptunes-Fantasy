// === js/visuals/dse/c64/exact/raster-kit.js ===
// Was mehrere Exact-Parts brauchen: Rasterbalken über die ganze Breite und ein 8 × 8-Zeichensatz.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH } from '../../../utils/bitmap-font.js';
import { rasterColor } from '../vic-kit.js';
import { HEIGHT, LINES, TOP } from './vic-screen.js';

// Ein Balken in die Farbliste der Rasterzeilen. half: halbe Höhe, light: 0 bis 1
export function addBar(lines, center, half, ladder, light = 1, from = -TOP, to = HEIGHT + TOP) {
    const top = ladder.length - 1;
    for (let line = Math.max(from, Math.ceil(center - half)); line < Math.min(to, center + half); line++) {
        const near = 1 - Math.abs(line + 0.5 - center) / half;
        lines[line + TOP] = rasterColor(ladder, Math.max(1, 0.8 + near * light * (top - 0.5)), line);
    }
}

export const createLines = () => new Uint8Array(LINES);

// Zeichen im Zeichensatz, Nummer = ASCII. isInverse: Die Schrift zeigt $D021, das Umfeld das Farb-RAM.
export function writeFont(charset, { isInverse = false } = {}) {
    for (const [name, rows] of Object.entries(GLYPHS)) {
        const code = name.charCodeAt(0);
        for (let y = 0; y < 8; y++) {
            const bits = y < GLYPH_HEIGHT ? rows[y] << (7 - GLYPH_WIDTH) : 0;
            charset[code * 8 + y] = isInverse ? ~bits : bits;
        }
    }
}

export const isPixelOf = (glyph, x, y) => x >= 0 && y >= 0 && x < GLYPH_WIDTH && y < GLYPH_HEIGHT
    && ((glyph[y] >> (GLYPH_WIDTH - 1 - x)) & 1) === 1;
