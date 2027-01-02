// === js/visuals/dse/c64/exact/vic-screen.js ===
// Ein kleiner VIC-II für die Exact-Effekte. Sie malen keine Pixel, sondern schreiben wie ein
// C64-Programm in Bildspeicher, Farb-RAM, Zeichensatz und Register. Was der Chip nicht kann, kann
// deshalb auch kein Effekt: 320 × 200 Pixel, je Feld zwei bis vier Farben, acht Sprites je Zeile.
//
// Register lassen sich je Rasterzeile setzen, so wie es ein Rasterinterrupt tut. Nicht nachgebaut
// sind Taktzyklen und Bad Lines; was in ein Bild passt, steht in doc/concepts/dse_hardware_feasibility.md.

import { C64_PALETTE, rgbToHex } from '../../../utils/hardware-constraints.js';
import { BAYER, CellField } from '../../demo-kit.js';

export const COLUMNS = 40;
export const ROWS = 25;
export const WIDTH = 320;
export const HEIGHT = 200;
export const TOP = 36;                 // sichtbare Rahmenzeilen über und unter dem Bild
export const LINES = HEIGHT + 2 * TOP; // Rasterzeilen, für die es Register gibt
export const SPRITES_PER_LINE = 8;
export const SPRITE_WIDTH = 24;
export const SPRITE_HEIGHT = 21;

// Grafikmodus einer Textzeile
export const TEXT = 0;          // 1 Bit: $D021 oder Farb-RAM
export const MULTITEXT = 1;     // 2 Bit: $D021, $D022, $D023 oder Farb-RAM (nur Farben 0 bis 7)
export const BITMAP = 2;        // 1 Bit: unteres oder oberes Halbbyte des Bildspeichers
export const MULTIBITMAP = 3;   // 2 Bit: $D021, oberes, unteres Halbbyte oder Farb-RAM

const HEX = C64_PALETTE.map(([r, g, b]) => rgbToHex(r, g, b));

// Jede Farbe eine Stufe dunkler, bis Schwarz. Damit blenden Demos aus.
const DARKER = [0, 15, 9, 14, 6, 11, 0, 8, 9, 0, 2, 0, 11, 5, 6, 12];
const FADE_STEPS = 4;
const FADES = [Uint8Array.from({ length: 16 }, (_, color) => color)];
for (let step = 1; step <= FADE_STEPS; step++) FADES.push(FADES[step - 1].map((color) => DARKER[color]));

export class VicScreen {
    constructor() {
        this.screen = new Uint8Array(COLUMNS * ROWS);
        this.color = new Uint8Array(COLUMNS * ROWS);
        this.charset = new Uint8Array(2048);
        this.bitmap = new Uint8Array(8000);
        this.modes = new Uint8Array(ROWS);

        // Register je Rasterzeile; Bildzeile 0 steht an der Stelle TOP.
        this.border = new Uint8Array(LINES);      // $D020
        this.background = new Uint8Array(LINES);  // $D021
        this.multi1 = new Uint8Array(LINES);      // $D022
        this.multi2 = new Uint8Array(LINES);      // $D023
        this.shift = new Uint8Array(LINES);       // $D016, 0 bis 7 Pixel nach rechts
        this.isNarrow = false;                    // 38 Spalten: Der Rahmen verdeckt den Rand beim Scrollen.
        this.isOpen = false;                      // Rahmen geöffnet: Sprites sind auch dort zu sehen.

        this.spriteMulti1 = 0;                    // $D025
        this.spriteMulti2 = 0;                    // $D026
        this.sprites = [];

        this.field = new CellField(HEX, Uint8Array, 1);
        this.row = new Uint8Array(WIDTH);         // eine Bildzeile als Farbnummern
        this.front = new Uint8Array(WIDTH);       // 1: Vordergrund, der Sprites verdecken kann
        this.onLine = new Array(SPRITES_PER_LINE);
    }

    startFrame() {
        this.sprites.length = 0;
    }

    fillRegister(register, value, from = -TOP, to = HEIGHT + TOP) {
        register.fill(value, from + TOP, to + TOP);
    }

    // Ein Register je Zeile: $D020 und $D021 zugleich, die Farbe reicht dann über die ganze Breite.
    setLine(line, color) {
        this.border[line + TOP] = color;
        this.background[line + TOP] = color;
    }

    // x, y: linke obere Ecke im Bild. data: 63 Bytes. Weiteres siehe drawSprite(). Wer zuerst kommt, liegt vorn.
    addSprite(sprite) {
        this.sprites.push(sprite);
    }

    // Setzt das Bild in die Mitte einer beliebig großen Bühne; außen herum läuft der Rahmen weiter.
    draw(ctx, width, height, visibility = 1) {
        const { field, row } = this;
        field.fit(width, height);
        const { cells } = field;
        const fade = FADES[Math.round((1 - visibility) * FADE_STEPS)];
        const left = Math.floor((width - WIDTH) / 2);
        const top = Math.floor((height - HEIGHT) / 2);
        const from = Math.max(0, left);
        const to = Math.min(width, left + WIDTH);
        for (let y = 0; y < height; y++) {
            const line = Math.max(-TOP, Math.min(HEIGHT + TOP - 1, y - top));
            const out = y * width;
            cells.fill(fade[this.border[line + TOP]], out, out + width);
            const isPicture = line >= 0 && line < HEIGHT;
            if (isPicture) this.drawPicture(line);
            else {
                if (!this.isOpen) continue;
                row.fill(this.background[line + TOP]);
                this.front.fill(0);
            }
            const edge = isPicture && this.isNarrow ? [7, 9] : [0, 0];
            for (let x = from + edge[0]; x < to - edge[1]; x++) cells[out + x] = fade[row[x - left]];
            if (this.sprites.length > 0) this.drawSprites(line, out, left, width, fade);
        }
        field.draw(ctx, width);
    }

    drawPicture(line) {
        const { row, front, screen, color, bitmap, charset } = this;
        const textRow = line >> 3;
        const mode = this.modes[textRow];
        const at = line + TOP;
        const background = this.background[at];
        const shift = this.shift[at];
        const isMulti = mode === MULTITEXT || mode === MULTIBITMAP;
        const memory = mode >= BITMAP ? bitmap : charset;
        for (let x = 0; x < shift; x++) {
            row[x] = background;
            front[x] = 0;
        }
        for (let column = 0; column < COLUMNS; column++) {
            const cell = textRow * COLUMNS + column;
            const code = screen[cell];
            const byte = memory[(mode >= BITMAP ? cell : code) * 8 + (line & 7)];
            const ink = color[cell] & 15;
            const [off, first, second, third] = mode === TEXT ? [background, ink]
                : mode === BITMAP ? [code & 15, code >> 4]
                    : mode === MULTITEXT ? [background, this.multi1[at], this.multi2[at], ink & 7]
                        : [background, code >> 4, code & 15, ink];
            const start = column * 8 + shift;
            for (let x = 0; x < 8 && start + x < WIDTH; x++) {
                const bits = isMulti ? (byte >> (6 - (x & 6))) & 3 : (byte >> (7 - x)) & 1;
                row[start + x] = bits === 0 ? off : (bits === 1 ? first : (bits === 2 ? second : third));
                front[start + x] = isMulti ? bits >> 1 : bits;
            }
        }
    }

    // Mehr als acht Sprites in einer Zeile zeigt der Chip nicht, die übrigen fehlen dort einfach.
    drawSprites(line, out, left, width, fade) {
        const { onLine } = this;
        let count = 0;
        for (const sprite of this.sprites) {
            const tall = SPRITE_HEIGHT * (sprite.isTall ? 2 : 1);
            if (line < sprite.y || line >= sprite.y + tall || line >= (sprite.until ?? Infinity)) continue;
            if (count === SPRITES_PER_LINE) break;
            onLine[count++] = sprite;
        }
        for (let i = count - 1; i >= 0; i--) this.drawSprite(onLine[i], line, out, left, width, fade);
    }

    // isMulti: zwölf doppelt breite Pixel in drei Farben. isWide, isTall: doppelt so groß.
    // isBehind: Der Vordergrund des Bildes verdeckt das Sprite. until: Ab dieser Zeile schaltet ein
    // Interrupt es ab. colors: eigene Farbe je Spritezeile statt color.
    drawSprite(sprite, line, out, left, width, fade) {
        const { cells } = this.field;
        const row = (line - sprite.y) >> (sprite.isTall ? 1 : 0);
        const bits = (sprite.data[row * 3] << 16) | (sprite.data[row * 3 + 1] << 8) | sprite.data[row * 3 + 2];
        if (bits === 0) return;
        const own = sprite.colors ? sprite.colors[row] : sprite.color;
        const wide = sprite.isWide ? 1 : 0;
        const [first, last] = this.isOpen ? [0, width] : [Math.max(0, left), Math.min(width, left + WIDTH)];
        for (let x = 0; x < SPRITE_WIDTH << wide; x++) {
            const pixel = left + sprite.x + x;
            if (pixel < first || pixel >= last) continue;
            const at = x >> wide;
            const value = sprite.isMulti ? (bits >> (22 - (at & 30))) & 3 : ((bits >> (23 - at)) & 1) * 2;
            if (value === 0) continue;
            const inPicture = sprite.x + x;
            if (sprite.isBehind && inPicture >= 0 && inPicture < WIDTH && this.front[inPicture]) continue;
            cells[out + pixel] = fade[value === 2 ? own : (value === 1 ? this.spriteMulti1 : this.spriteMulti2)];
        }
    }
}

// Sprite aus 21 Textzeilen: Ziffern 0 bis 3 in Multicolor (zwölf je Zeile), sonst 24 Zeichen, '.' ist leer.
export function spriteData(rows, isMulti = false) {
    const data = new Uint8Array(63);
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            const value = row[x] === '.' || row[x] === ' ' ? 0 : (isMulti ? Number(row[x]) : 1);
            if (isMulti) data[y * 3 + (x >> 2)] |= value << (6 - (x & 3) * 2);
            else data[y * 3 + (x >> 3)] |= value << (7 - (x & 7));
        }
    });
    return data;
}

// Sprite aus einer Funktion, die zu jedem Pixel den Wert nennt: 0 oder 1, in Multicolor 0 bis 3.
export function spriteFrom(valueAt, isMulti = false) {
    const width = isMulti ? 12 : 24;
    return spriteData(Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
        Array.from({ length: width }, (empty, x) => valueAt(x, y) || '.').join('')), isMulti);
}

// Multicolor-Zeichen mit gerastertem Verlauf über die vier Farbquellen. isCyclic: Nach der letzten kommt
// wieder die erste. So wird aus 256 Zeichen ein stufenloser Regler.
export function gradientCharset(isCyclic) {
    const charset = new Uint8Array(2048);
    for (let code = 0; code < 256; code++) {
        const level = isCyclic ? code / 64 : code / 255 * 3;
        const step = Math.floor(level);
        for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 4; x++) {
                const threshold = (BAYER[(y & 3) * 4 + x] + (y >> 2) / 32);
                const source = (level - step > threshold ? step + 1 : step) % 4;
                charset[code * 8 + y] |= source << (6 - 2 * x);
            }
        }
    }
    return charset;
}
