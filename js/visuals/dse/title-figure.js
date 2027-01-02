// === js/visuals/dse/title-figure.js ===
// Titel eines Stücks als Figur für die Ansage auf Amiga und Atari: 5 × 7-Schrift, verdoppelt und geglättet,
// mit Lichtkante oben links und Schatten unten rechts.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH, normalizeText } from '../utils/bitmap-font.js';
import { smoothDouble } from './amiga/tech-tech.js';
import { shapeFrom } from './pixel-kit.js';

// Farbnummern in der Figur
export const FACE = 1;
export const SHADE = 2;
export const EDGE = 5;
const ONE_LINE = 13;               // längere Titel stehen in zwei Zeilen

// Was die Ansage nennt: Titel, Komponist und eine Zeile zum Format oder Subsong
export function linesOf(track, format) {
    const clean = (value) => normalizeText(String(value ?? ''), ' ').trim();
    const song = track?.currentSubsong || track?.startSong || 1;
    return {
        title: clean(track?.name || track?.title) || 'UNKNOWN TUNE',
        author: clean(track?.author),
        detail: track?.songs > 1 ? `SUB ${song}/${track.songs}` : clean(track?.type) || format
    };
}

// Eine oder zwei Figuren, so groß, wie sie in 320 Pixel passen
export function layTitle(title) {
    const lines = breakTitle(title);
    const widest = Math.max(...lines.map((line) => line.length));
    const doublings = lines.length === 1 && widest <= ONE_LINE ? 2 : (widest <= 26 ? 1 : 0);
    return lines.map((line) => castTitle(line, doublings));
}

// Lange Titel werden am Leerzeichen geteilt, das der Mitte am nächsten liegt.
function breakTitle(title) {
    if (title.length <= ONE_LINE) return [title];
    const spaces = [...title].flatMap((letter, at) => (letter === ' ' ? [at] : []));
    if (spaces.length === 0) return [title.slice(0, 50)];
    const middle = spaces.reduce((best, at) => (Math.abs(at - title.length / 2) < Math.abs(best - title.length / 2) ? at : best));
    return [title.slice(0, middle), title.slice(middle + 1)].map((line) => line.slice(0, 50));
}

// Schrift, je Verdopplung geglättet, mit Lichtkante oben links und Schatten unten rechts
function castTitle(text, doublings) {
    let width = text.length * (GLYPH_WIDTH + 1) + 1;
    let height = GLYPH_HEIGHT + 2;
    let mask = new Uint8Array(width * height);
    [...text].forEach((letter, i) => GLYPHS[letter]?.forEach((bits, y) => {
        for (let x = 0; x < GLYPH_WIDTH; x++) if (bits & (16 >> x)) mask[(y + 1) * width + i * (GLYPH_WIDTH + 1) + x + 1] = 1;
    }));
    for (let i = 0; i < doublings; i++) {
        mask = smoothDouble(mask, width, height);
        width *= 2;
        height *= 2;
    }
    const isSet = (x, y) => x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;
    const drop = 1 << Math.max(0, doublings - 1);
    return shapeFrom(width + drop, height + drop, (x, y) => {
        if (isSet(x, y)) return doublings > 0 && (!isSet(x - 1, y) || !isSet(x, y - 1)) ? EDGE : FACE;
        return isSet(x - drop, y - drop) ? SHADE : 0;
    });
}
