// === js/visuals/museum/xray.js ===
// Der Röntgenblick zeigt nicht das Bild, sondern was der Rechner dafür im Speicher hat. Die
// Exact-Effekte schreiben in Modelle der Grafikchips, deshalb steht alles bereit:
//
//   blau      Bildspeicher, unverschoben und ohne Farben. Heller heißt: höhere Farbnummer.
//   violett   das hintere Playfield des Amiga
//   orange    Sprites, denn sie stehen nicht im Bildspeicher, und der Ausschnitt, den der Amiga zeigt
//   bunt      am Rand die Farbregister, Zeile für Zeile, so wie Interrupt oder Copper sie umschreiben
//
// Gemalt wird in ein { width, height, pixels }. Wie es auf die Leinwand kommt, ist Sache der Bühne.

import { OCS } from '../dse/amiga/amiga-kit.js';
import * as ocs from '../dse/amiga/exact/ocs-screen.js';
import { SHIFTER } from '../dse/atari/atari-kit.js';
import * as shifter from '../dse/atari/exact/shifter-screen.js';
import * as vic from '../dse/c64/exact/vic-screen.js';
import { fillRect, write } from '../dse/pixel-kit.js';
import { C64_PALETTE, rgbToHex } from '../utils/hardware-constraints.js';
import { wordOf, wordsOf } from '../utils/pixel-surface.js';

const STEPS = 32;
const ramp = (from, to) => Uint32Array.from({ length: STEPS + 1 }, (_, step) =>
    wordOf(rgbToHex(...from.map((channel, i) => channel + (to[i] - channel) * step / STEPS))));

const BLUE = ramp([13, 34, 62], [196, 244, 255]);
const VIOLET = ramp([24, 22, 56], [176, 140, 255]);
const ORANGE = ramp([58, 30, 8], [255, 190, 110]);
const GLASS = wordOf('#050b16');
const EDGE = wordOf('#2c5d8c');
const LABEL = wordOf('#7fb4dc');
const WINDOW = wordOf('#ff9a3c');
const SHELF = wordOf('#101826');

const VIC_WORDS = wordsOf(C64_PALETTE.map(([r, g, b]) => rgbToHex(r, g, b)));
const STRIP = 72;                      // höchstens so breit stehen die Farbregister am Rand
const LINE_HEIGHT = 9;                 // eine einzelne Speicherzeile wird so hoch gezeigt, sonst sähe man sie kaum

// Ein gesetztes Pixel ist nie ganz dunkel, damit man es vom leeren Speicher unterscheidet.
const light = (share) => (share > 0 ? Math.round((0.25 + 0.75 * Math.min(1, share)) * STEPS) : 0);

// --- Blöcke: ein Stück Speicher, verkleinert, wenn es breiter ist als das Bild ---

// source: { width, height, numbers, top }, top ist die höchste Farbnummer. shares mittelt beim Verkleinern.
function paintBlock(picture, { numbers, width, height, top, bit = null }, left, upper, shrink, colors) {
    const { pixels, width: stride, height: rows } = picture;
    const [columns, lines] = [Math.floor(width / shrink), Math.max(1, Math.floor(height / shrink))];
    const grow = height === 1 ? LINE_HEIGHT : 1;
    for (let y = 0; y < lines * grow; y++) {
        const out = upper + y;
        if (out < 0 || out >= rows) continue;
        const row = Math.floor(y / grow) * shrink;
        for (let x = 0; x < columns; x++) {
            const pixel = left + x;
            if (pixel < 0 || pixel >= stride) continue;
            let sum = 0;
            for (let dy = 0; dy < shrink && row + dy < height; dy++) {
                for (let dx = 0; dx < shrink; dx++) {
                    const number = numbers[(row + dy) * width + x * shrink + dx];
                    sum += bit === null ? number / top : (number >> bit) & 1;
                }
            }
            pixels[out * stride + pixel] = colors[light(sum / (shrink * shrink))];
        }
    }
    return { left, top: upper, width: columns, height: lines * grow };
}

function outline(picture, { left, top, width, height }, color) {
    fillRect(picture, left - 1, top - 1, width + 2, 1, color);
    fillRect(picture, left - 1, top + height, width + 2, 1, color);
    fillRect(picture, left - 1, top, 1, height, color);
    fillRect(picture, left + width, top, 1, height, color);
}

// Kacheln nebeneinander, für Bitplanes und für mehrere Bilder im Speicher. So viele Spalten, dass die
// Kacheln möglichst groß werden; edge: Hier beginnen die Farbregister.
function paintTiles(picture, sources, edge, marked = -1) {
    const gap = 12;
    const room = Math.min(edge - 8, picture.area.width);
    const fits = sources.map((_, index) => {
        const columns = index + 1;
        const rows = Math.ceil(sources.length / columns);
        const shrink = Math.ceil(Math.max(sources[0].width * columns / (room - 2 * columns), sources[0].height * rows / (picture.area.height - gap * rows)));
        return { columns, rows, shrink };
    });
    const { columns, rows, shrink } = fits.reduce((best, fit) => (fit.shrink <= best.shrink ? fit : best));
    const [wide, tall] = [Math.floor(sources[0].width / shrink), Math.floor(sources[0].height / shrink)];
    const left = Math.max(2, Math.min(picture.area.left + picture.area.width, edge - 4) - room + Math.floor((room - columns * (wide + 2)) / 2));
    const top = picture.area.top + gap + Math.max(0, Math.floor((picture.area.height - rows * (tall + gap)) / 2));
    sources.forEach((source, index) => {
        const [x, y] = [left + (index % columns) * (wide + 2), top + Math.floor(index / columns) * (tall + gap)];
        const block = paintBlock(picture, source, x, y, shrink, BLUE);
        outline(picture, { ...block, width: block.width - 1 }, index === marked ? WINDOW : EDGE);
        write(picture, source.name, x + 1, y - 9, index === marked ? WINDOW : LABEL);
    });
}

const planesOf = ({ pixels, numbers = pixels, width, height }, count, first = 1) => Array.from({ length: count }, (_, bit) => (
    { numbers, width, height, bit, name: `PLANE ${first + bit}` }));

// --- Farbregister am Rand ---

const stripWidth = (count) => Math.max(2, Math.min(14, Math.floor(STRIP / count)));
const stripStart = (picture, count) => picture.width - count * stripWidth(count) - 3;

// columns: je Register eine Farbe je Rasterzeile, als fertige Worte. first: Rasterzeile am oberen Rand.
function paintRegisters(picture, columns, lines, first) {
    const wide = stripWidth(columns.length);
    const start = stripStart(picture, columns.length);
    fillRect(picture, start - 3, 0, columns.length * wide + 6, picture.height, SHELF);
    for (let y = 0; y < picture.height; y++) {
        const line = Math.max(0, Math.min(lines - 1, y + first));
        columns.forEach((column, index) => fillRect(picture, start + index * wide, y, wide - (wide > 3 ? 1 : 0), 1, column[line]));
    }
}

// Verfolgt, was Copper oder Interrupt in die Register schreiben. Gezeigt werden nur die, an denen schon
// einmal etwas geschah; sonst stünden dort lauter stehende Farben.
const touched = new WeakMap();

function followRegisters(screen, { lines, perLine, count, to, color }, palette) {
    if (!touched.has(screen)) touched.set(screen, new Set([0]));
    const seen = touched.get(screen);
    for (let line = 0; line < lines; line++) {
        for (let i = 0; i < count[line]; i++) seen.add(to[line * perLine + i]);
    }
    const registers = [...seen].sort((a, b) => a - b);
    const now = Uint32Array.from(screen.colors, (value) => palette[value]);
    const columns = registers.map(() => new Uint32Array(lines));
    for (let line = 0; line < lines; line++) {
        for (let i = 0; i < count[line]; i++) now[to[line * perLine + i]] = palette[color[line * perLine + i]];
        registers.forEach((register, index) => { columns[index][line] = now[register]; });
    }
    return columns;
}

// --- C64 ---

const decoded = { numbers: new Uint8Array(vic.WIDTH * vic.HEIGHT), width: vic.WIDTH, height: vic.HEIGHT, top: 3 };

function decodeVic(screen) {
    const { numbers } = decoded;
    for (let y = 0; y < vic.HEIGHT; y++) {
        const mode = screen.modes[y >> 3];
        const isMulti = mode === vic.MULTITEXT || mode === vic.MULTIBITMAP;
        for (let column = 0; column < vic.COLUMNS; column++) {
            const cell = (y >> 3) * vic.COLUMNS + column;
            const byte = mode >= vic.BITMAP ? screen.bitmap[cell * 8 + (y & 7)] : screen.charset[screen.screen[cell] * 8 + (y & 7)];
            for (let x = 0; x < 8; x++) {
                numbers[y * vic.WIDTH + column * 8 + x] = isMulti ? (byte >> (6 - (x & 6))) & 3 : ((byte >> (7 - x)) & 1) * 2;
            }
        }
    }
    return decoded;
}

// Jedes Feld so hell wie die Zahl, die dort im Bildspeicher steht
function paintCodes(picture, { screen }) {
    for (let row = 0; row < vic.ROWS; row++) {
        for (let column = 0; column < vic.COLUMNS; column++) {
            const share = screen[row * vic.COLUMNS + column] / 255;
            fillRect(picture, picture.area.left + column * 8, picture.area.top + row * 8, 7, 7, BLUE[Math.round(share * STEPS)]);
        }
    }
}

function paintGrid(picture) {
    const { left, top, width, height } = picture.area;
    for (let y = 0; y <= height; y += 8) for (let x = 0; x <= width; x += 8) fillRect(picture, left + x, top + y, 1, 1, EDGE);
}

function paintVic(picture, { screen }, view) {
    if (view === 'codes') paintCodes(picture, screen);
    else {
        paintBlock(picture, decodeVic(screen), picture.area.left, picture.area.top, 1, BLUE);
        paintGrid(picture);
    }
    for (const sprite of screen.sprites) {
        const grow = [sprite.isWide ? 2 : 1, sprite.isTall ? 2 : 1];
        paintSprite(picture, sprite, vic.SPRITE_WIDTH, vic.SPRITE_HEIGHT, grow, (x, y) => {
            const byte = sprite.data[y * 3 + (x >> 3)];
            return sprite.isMulti ? ((byte >> (6 - (x & 6))) & 3) / 3 : (byte >> (7 - (x & 7))) & 1;
        });
    }
    const registers = [screen.border, screen.background, screen.multi1, screen.multi2];
    const isMulti = screen.modes.includes(vic.MULTITEXT) || screen.modes.includes(vic.MULTIBITMAP);
    const columns = registers.slice(0, isMulti ? 4 : 2).map((register) => Uint32Array.from(register, (color) => VIC_WORDS[color]));
    paintRegisters(picture, columns, vic.LINES, vic.TOP - picture.area.top);
}

// --- Amiga ---

// Ein Playfield, das breiter ist als der Bildschirm, steht still, und der Amiga wählt je Zeile einen Ausschnitt.
function paintWindow(picture, block, shrink, field, rows, lefts) {
    const shown = [];
    for (let line = 0; line < ocs.HEIGHT; line++) {
        const row = rows[line + ocs.TOP];
        if (row >= 0 && row < field.height) shown.push({ line, row, left: lefts[line + ocs.TOP] });
    }
    if (shown.length === 0) return;
    const [first, last] = [shown[0], shown.at(-1)];
    const mark = (row, left) => {
        const y = block.top + Math.round(row / shrink);
        const x = block.left + Math.round(left / shrink);
        fillRect(picture, x, y, 1, 1, WINDOW);
        fillRect(picture, x + Math.round(ocs.WIDTH / shrink), y, 1, 1, WINDOW);
    };
    for (let line = 0; line < first.line; line++) mark(first.row - first.line + line, first.left);
    for (const { row, left } of shown) mark(row, left);
    for (let line = last.line + 1; line < ocs.HEIGHT; line++) mark(last.row + line - last.line, last.left);
    for (const [row, left] of [[first.row - first.line, first.left], [last.row + ocs.HEIGHT - 1 - last.line, last.left]]) {
        fillRect(picture, block.left + Math.round(left / shrink), block.top + Math.round(row / shrink), Math.round(ocs.WIDTH / shrink), 1, WINDOW);
    }
}

function paintFields(picture, screen) {
    const layers = [
        { field: screen.back, colors: VIOLET, rows: screen.backRow, lefts: screen.backLeft },
        { field: screen.front, colors: BLUE, rows: screen.frontRow, lefts: screen.frontLeft }
    ].filter(({ field }) => field);
    const isWhole = ({ field }) => field.width === ocs.WIDTH && field.height > ocs.HEIGHT * 0.75;
    const size = ({ field }) => Math.ceil(field.width / ocs.WIDTH);
    const tall = (layer) => (layer.field.height === 1 ? LINE_HEIGHT : Math.floor(layer.field.height / size(layer)));
    const parts = layers.filter((layer) => !isWhole(layer));
    const gap = 30;
    let y = picture.area.top + Math.floor((ocs.HEIGHT - parts.reduce((sum, layer) => sum + tall(layer) + gap, -gap)) / 2);
    for (const layer of layers) {
        const { field, colors, rows, lefts } = layer;
        const source = { numbers: field.pixels, width: field.width, height: field.height, top: 2 ** field.planes - 1 };
        if (isWhole(layer)) {
            outline(picture, paintBlock(picture, source, picture.area.left, picture.area.top, 1, colors), EDGE);
            continue;
        }
        const shrink = size(layer);
        const left = picture.area.left + Math.floor((ocs.WIDTH - field.width / shrink) / 2);
        const block = paintBlock(picture, source, left, y, shrink, colors);
        outline(picture, block, EDGE);
        if (shrink > 1) paintWindow(picture, block, shrink, field, rows, lefts);
        y += block.height + gap;
    }
}

function paintOcs(picture, { screen }, view) {
    const { front, back } = screen;
    const moves = { lines: ocs.LINES, perLine: ocs.MOVES_PER_LINE, count: screen.moveCount, to: screen.moveTo, color: screen.moveColor };
    const registers = followRegisters(screen, moves, wordsOf(OCS));
    if (view === 'planes') {
        const planes = [...planesOf(front, front.planes), ...(back ? planesOf(back, back.planes, front.planes + 1) : [])];
        paintTiles(picture, planes, stripStart(picture, registers.length));
    } else paintFields(picture, screen);
    for (const sprite of screen.sprites) {
        paintSprite(picture, sprite, ocs.SPRITE_WIDTH, sprite.data.length / ocs.SPRITE_WIDTH, [1, 1],
            (x, y) => sprite.data[y * ocs.SPRITE_WIDTH + x] / (sprite.isAttached ? 15 : 3));
    }
    paintRegisters(picture, registers, ocs.LINES, ocs.TOP - picture.area.top);
}

// --- Atari ST ---

function paintShifter(picture, part, view) {
    const { screen } = part;
    const loads = { lines: shifter.LINES, perLine: shifter.REGISTERS, count: screen.loadCount, to: screen.loadTo, color: screen.loadColor };
    const registers = followRegisters(screen, loads, wordsOf(SHIFTER));
    const edge = stripStart(picture, registers.length);
    const whole = { numbers: screen.picture, width: shifter.WIDTH, height: shifter.HEIGHT, top: shifter.REGISTERS - 1 };
    if (view === 'pages' && part.pages) {
        const pages = part.pages.map(({ cells }, index) => ({ ...whole, numbers: cells, name: String(index + 1) }));
        paintTiles(picture, pages.filter(({ numbers }) => numbers.length > 0), edge, part.pages.findIndex(({ cells }) => cells === screen.picture));
    } else if (view === 'planes') paintTiles(picture, planesOf(whole, 4), edge);
    else outline(picture, paintBlock(picture, whole, picture.area.left, picture.area.top, 1, BLUE), EDGE);
    paintRegisters(picture, registers, shifter.LINES, shifter.TOP - picture.area.top);
}

function paintSprite(picture, sprite, width, height, [wide, tall], shareAt) {
    const left = picture.area.left + sprite.x;
    const top = picture.area.top + sprite.y;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) fillRect(picture, left + x * wide, top + y * tall, wide, tall, ORANGE[light(shareAt(x, y))]);
    }
    outline(picture, { left, top, width: width * wide, height: height * tall }, WINDOW);
}

const PAINTERS = [
    [vic.VicScreen, paintVic, vic],
    [ocs.OcsScreen, paintOcs, ocs],
    [shifter.ShifterScreen, paintShifter, shifter]
];

// part: ein Exact-Effekt, der gerade gezeichnet hat. view: 'memory', dazu 'codes' (C64), 'planes' (Amiga
// und ST) und 'pages' (Effekte mit mehreren Bildern im Speicher)
export function paintXray(picture, part, view = 'memory') {
    const [, paint, { WIDTH, HEIGHT }] = PAINTERS.find(([Model]) => part.screen instanceof Model);
    picture.pixels.fill(GLASS);
    picture.area = {
        left: Math.floor((picture.width - WIDTH) / 2),
        top: Math.floor((picture.height - HEIGHT) / 2),
        width: WIDTH,
        height: HEIGHT
    };
    paint(picture, part, view);
}

// --- Zahlen für die Tafel: was dieses Bild den Rechner gekostet hat ---

const changesAlong = (...registers) => {
    let changes = 0;
    for (const register of registers) for (let line = 1; line < register.length; line++) if (register[line] !== register[line - 1]) changes++;
    return changes;
};

// memory: Bildspeicher in Bytes. writes: Registerzugriffe während des Bildaufbaus. sprites: ihre Zahl
export function inspect(part) {
    const { screen } = part;
    if (screen instanceof vic.VicScreen) {
        const isBitmap = screen.modes.some((mode) => mode >= vic.BITMAP);
        const isEmpty = !isBitmap && screen.screen.every((code) => code === screen.screen[0]);
        const memory = isEmpty ? 0 : (isBitmap ? 8000 + 2 * 1000 : 2 * 1000 + 2048);
        return { memory, writes: changesAlong(screen.border, screen.background, screen.multi1, screen.multi2, screen.shift), sprites: screen.sprites.length };
    }
    if (screen instanceof ocs.OcsScreen) {
        const fields = [screen.front, screen.back].filter(Boolean);
        let writes = 0;
        for (let line = 1 - ocs.TOP; line < ocs.HEIGHT + ocs.TOP; line++) writes += screen.movesAt(line);
        return { memory: fields.reduce((sum, { width, height, planes }) => sum + width * height * planes / 8, 0), writes, sprites: screen.sprites.length };
    }
    return { memory: 32000 * (part.pages?.filter(({ cells }) => cells.length > 0).length ?? 1), writes: screen.loadCount.reduce((sum, count) => sum + count, 0), sprites: 0 };
}
