// === js/visuals/dse/c64/exact/silicon.js ===
// Der SID als Messplatz auf einem Textbildschirm, 25 Bilder. Ein Zeichensatz enthält alles: Schrift,
// Pegelbalken in acht Stufen und 156 Zeichen, in die die drei Oszilloskope ihre Punkte setzen. Mehr als
// 256 verschiedene Zeichen kennt der VIC-II nicht, das bestimmt die Größe der Oszilloskope.

import { LADDER, clamp01, rasterColor } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { addBar, createLines, writeFont } from './raster-kit.js';
import { COLUMNS, HEIGHT, LINES, TEXT, TOP } from './vic-screen.js';

const SCOPE_COLUMNS = 13;
const SCOPE_ROWS = 4;
const SCOPE_WIDTH = SCOPE_COLUMNS * 8;
const SCOPE_HEIGHT = SCOPE_ROWS * 8;
const FIRST_SCOPE_CHAR = 100;
const BAR_CHARS = [32, 1, 2, 3, 4, 5, 6, 7, 8];       // leer bis voll, von unten gefüllt
const FIRST_ROW = 3;
const VOICE_ROWS = 6;
const SCOPE_LEFT = 11;
const COLORS = [3, 13, 10];
const WAVES = [['TRI', 16], ['SAW', 32], ['PUL', 64], ['NOI', 128]];
const NOTES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
const PAL_CLOCK = 985248;
const FALLBACK = [[0x1cd6, 0x41], [0x0e6b, 0x21], [0x2b34, 0x11]];

const hex = (value, digits = 2) => value.toString(16).toUpperCase().padStart(digits, '0');

export class ExactSilicon extends ExactPart {
    static frames = 2;

    constructor() {
        super();
        const { vic } = this;
        vic.modes.fill(TEXT);
        vic.screen.fill(32);
        writeFont(vic.charset);
        vic.charset.set([0x10, 0x3c, 0x50, 0x38, 0x14, 0x78, 0x10, 0], 36 * 8); // das Dollarzeichen fehlt der Schrift
        for (let level = 1; level <= 8; level++) for (let y = 8 - level; y < 8; y++) vic.charset[level * 8 + y] = 0b01111110;
        this.regs = new Uint8Array(25);
        this.phases = new Float32Array(3);
        this.levels = new Float32Array(3);
        this.lines = createLines();
        this.hasDrawn = false;
    }

    write(row, column, text, color) {
        const { screen, color: inks } = this.vic;
        for (let i = 0; i < text.length && column + i < COLUMNS; i++) {
            screen[row * COLUMNS + column + i] = text.charCodeAt(i);
            inks[row * COLUMNS + column + i] = color;
        }
    }

    drawFrame() {
        this.hasDrawn = true;
        this.write(0, 1, 'MOS 6581 SOUND INTERFACE DEVICE', 1);
        this.write(0, 34, '$D400', 15);
        for (let voice = 0; voice < 3; voice++) {
            const top = FIRST_ROW + voice * VOICE_ROWS;
            this.write(top, 1, `VOICE ${voice + 1}`, COLORS[voice]);
            for (let row = 0; row < SCOPE_ROWS; row++) {
                for (let column = 0; column < SCOPE_COLUMNS; column++) {
                    const cell = (top + row) * COLUMNS + SCOPE_LEFT + column;
                    this.vic.screen[cell] = FIRST_SCOPE_CHAR + (voice * SCOPE_ROWS + row) * SCOPE_COLUMNS + column;
                    this.vic.color[cell] = COLORS[voice];
                }
            }
            this.write(top, 30, 'PW', 11);
            this.write(top + 1, 30, 'AD', 11);
            this.write(top + 2, 30, 'SR', 11);
        }
        this.write(22, 1, 'FILTER', 7);
    }

    readRegisters() {
        const { regs, metrics } = this;
        if (metrics?.regs?.length >= 25) {
            for (let register = 0; register < 25; register++) regs[register] = metrics.regs[register];
            return;
        }
        regs.fill(0);
        FALLBACK.forEach(([frequency, control], voice) => regs.set([frequency & 255, frequency >> 8, 0, 8, control, 9, 0xa9], voice * 7));
        regs.set([0, 90, 0xf1, 0x1f], 21);
    }

    compute(dt) {
        if (!this.hasDrawn) this.drawFrame();
        this.readRegisters();
        for (let voice = 0; voice < 3; voice++) this.drawVoice(voice, dt);
        const { regs } = this;
        const cutoff = (regs[21] & 7) | (regs[22] << 3);
        this.write(22, 8, `$${hex(cutoff, 3)}`, 15);
        for (const [i, [name, bit]] of [['LP', 16], ['BP', 32], ['HP', 64]].entries()) this.write(22, 13 + i * 3, name, regs[24] & bit ? 1 : 11);
        this.write(22, 23, `RES ${hex(regs[23] >> 4, 1)}`, 15);
        this.write(22, 30, `VOL ${hex(regs[24] & 15, 1)}`, 15);
        for (let column = 0; column < 38; column++) {
            const isPassing = column / 38 * 2048 < cutoff;
            this.vic.screen[23 * COLUMNS + 1 + column] = BAR_CHARS[isPassing ? 7 : 1];
            this.vic.color[23 * COLUMNS + 1 + column] = isPassing ? 7 : 9;
        }
    }

    drawVoice(voice, dt) {
        const { regs, vic } = this;
        const at = voice * 7;
        const top = FIRST_ROW + voice * VOICE_ROWS;
        const frequency = regs[at] | (regs[at + 1] << 8);
        const control = regs[at + 4];
        const hertz = frequency * PAL_CLOCK / 16777216;
        const note = hertz > 15 ? Math.round(12 * Math.log2(hertz / 440)) + 57 : -1;
        this.write(top + 1, 1, note < 0 ? '---' : NOTES[note % 12] + Math.floor(note / 12), control & 1 ? 1 : 12);
        this.write(top + 1, 5, `${Math.round(hertz)}HZ  `.slice(0, 6), 12);
        WAVES.forEach(([name, bit], i) => this.write(top + 2 + (i >> 1), 1 + (i & 1) * 4, name, control & bit ? COLORS[voice] : 11));
        this.write(top, 33, `$${hex(regs[at + 2] | ((regs[at + 3] & 15) << 8), 3)}`, 15);
        this.write(top + 1, 33, `$${hex(regs[at + 5])}`, 15);
        this.write(top + 2, 33, `$${hex(regs[at + 6])}`, 15);
        this.write(top + 3, 30, 'GATE', control & 1 ? 1 : 11);

        const level = clamp01(this.voices[voice]);
        for (let row = 0; row < SCOPE_ROWS; row++) {
            const filled = Math.max(0, Math.min(8, Math.round(level * 32) - (SCOPE_ROWS - 1 - row) * 8));
            for (let column = 0; column < 2; column++) {
                vic.screen[(top + row) * COLUMNS + 26 + column] = BAR_CHARS[filled];
                vic.color[(top + row) * COLUMNS + 26 + column] = row === 0 ? 1 : COLORS[voice];
            }
        }
        this.drawScope(voice, hertz, control, level, dt);
    }

    // Zwei bis fünf Wellenzüge, aus Frequenz, Pulsbreite und Wellenform gerechnet
    drawScope(voice, hertz, control, level, dt) {
        const { charset } = this.vic;
        const first = (FIRST_SCOPE_CHAR + voice * SCOPE_ROWS * SCOPE_COLUMNS) * 8;
        charset.fill(0, first, first + SCOPE_ROWS * SCOPE_COLUMNS * 8);
        const width = ((this.regs[voice * 7 + 2] | ((this.regs[voice * 7 + 3] & 15) << 8)) || 2048) / 4096;
        const turns = clamp01(Math.log2(Math.max(20, hertz) / 40) / 6) * 4 + 1;
        this.phases[voice] = (this.phases[voice] + dt * (0.4 + turns * 0.35)) % 1;
        const amplitude = (SCOPE_HEIGHT / 2 - 2) * (0.12 + 0.88 * level);
        for (let x = 0; x < SCOPE_WIDTH; x++) {
            const turn = (x / SCOPE_WIDTH * turns + this.phases[voice]) % 1;
            let value = 0;
            if (control & 128) value = ((Math.imul(x + Math.floor(this.time * 50) * 131, 0x9E3779B1) >>> 24) / 127.5) - 1;
            else if (control & 64) value = turn < width ? 1 : -1;
            else if (control & 32) value = turn * 2 - 1;
            else if (control & 16) value = 1 - 4 * Math.abs(turn - 0.5);
            const y = Math.max(0, Math.min(SCOPE_HEIGHT - 1, Math.round(SCOPE_HEIGHT / 2 - value * amplitude)));
            charset[first + ((y >> 3) * SCOPE_COLUMNS + (x >> 3)) * 8 + (y & 7)] |= 128 >> (x & 7);
        }
    }

    raster() {
        const { vic, lines, pace, voices } = this;
        lines.fill(0);
        for (let line = -TOP; line < 10; line++) lines[line + TOP] = 6;
        for (let voice = 0; voice < 3; voice++) {
            const line = (FIRST_ROW + voice * VOICE_ROWS + SCOPE_ROWS) * 8 + 8;
            addBar(lines, line, 1.5 + 2.5 * voices[voice], [LADDER.BLUE, LADDER.GREEN, LADDER.PURPLE][voice], 0.8);
        }
        for (let line = HEIGHT - 4; line < HEIGHT + TOP; line++) lines[line + TOP] = rasterColor(LADDER.BLUE, 1 + 3 * pace.impulse, line);
        for (let at = 0; at < LINES; at++) vic.setLine(at - TOP, lines[at]);
    }
}
