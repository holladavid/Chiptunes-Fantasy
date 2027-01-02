// === js/visuals/dse/c64/exact/scroller.js ===
// Laufschrift aus Blöcken von 8 × 8 Pixeln. Jede Zeichenspalte steht auf der Welle an ihrem eigenen Ort,
// und zwar pixelgenau: 32 Zeichen genügen für alle Übergänge zwischen zwei Blöcken in acht Lagen.
//
// Die Schrift ist ausgestanzt. Ringsum deckt schwarzes Farb-RAM, durch die Löcher scheint $D021, und
// das wechselt in jeder Zeile die Farbe. Seitwärts schiebt $D016.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH } from '../../../utils/bitmap-font.js';
import { LADDER, lerp, rasterColor, smoothstep } from '../vic-kit.js';
import { scrollText } from '../sine-scroller.js';
import { ExactPart } from './exact-part.js';
import { addBar, createLines } from './raster-kit.js';
import { COLUMNS, HEIGHT, ROWS, TEXT, TOP, WIDTH } from './vic-screen.js';

const LADDERS = [LADDER.BLUE, LADDER.FIRE, LADDER.GREEN, LADDER.PURPLE];
const LETTER = GLYPH_WIDTH + 1;     // Spalten je Buchstabe
const FIRST_ROW = 3;                // darüber und darunter stehen die Balken
const LAST_ROW = ROWS - 3;
const OPEN = 32;                    // Zeichen ohne gesetzten Punkt: zeigt nur $D021

// Zeichen: Lage * 4 + 2, wenn der obere Block gesetzt ist, + 1 für den unteren
function blockCharset() {
    const charset = new Uint8Array(2048);
    for (let shift = 0; shift < 8; shift++) {
        for (let blocks = 0; blocks < 4; blocks++) {
            for (let y = 0; y < 8; y++) {
                const isSolid = y < shift ? blocks & 2 : blocks & 1;
                charset[(shift * 4 + blocks) * 8 + y] = isSolid ? 0 : 255;
            }
        }
    }
    return charset;
}

export class ExactScroller extends ExactPart {
    static frames = 1;

    constructor() {
        super();
        const { vic } = this;
        vic.modes.fill(TEXT);
        vic.charset = blockCharset();
        vic.screen.fill(OPEN);
        vic.isNarrow = true;
        this.text = scrollText(null);
        this.position = -WIDTH;     // in Pixeln
        this.phase = 0;
        this.raster0 = 0;
        this.mode = 0;
        this.world = 0;
        this.lines = createLines();
    }

    announceTrack(track) {
        const text = scrollText(track);
        if (text === this.text) return;
        this.text = text;
        this.position = -WIDTH / 2;
    }

    compute(dt) {
        const { vic, pace, voices } = this;
        if (this.isEvery(4)) this.world = (this.world + 1) % LADDERS.length;
        if (this.isEvery(8)) this.mode = (this.mode + 1) % 3;
        const calm = pace.state === 'afterglow' ? 0.5 : 1;
        this.position += Math.round(lerp(2, 4, pace.tension) * calm) * Math.round(dt * 50); // ganze Pixel je Bild, sonst ruckelt es
        this.phase += dt * lerp(1.6, 3.4, pace.tension) * calm;
        this.raster0 += dt * lerp(16, 46, pace.tension) + this.hit * 4;

        const first = Math.floor(this.position / 8);
        vic.fillRegister(vic.shift, (8 - (this.position & 7)) & 7, FIRST_ROW * 8, LAST_ROW * 8);
        const start = this.position & 7 ? first + 1 : first;
        const strength = 34 * lerp(0.5, 1, pace.tension) * (1 + 0.3 * pace.impulse);
        for (let column = 0; column < COLUMNS; column++) {
            const place = column / (COLUMNS - 1) * 2;
            const voice = Math.min(1, Math.floor(place));
            const level = lerp(voices[voice], voices[voice + 1], smoothstep(0, 1, place - voice));
            const angle = (start + column) * 0.17 + this.phase;
            const swing = this.mode === 1 ? 0.8 - 1.6 * Math.abs(Math.sin(angle * 0.7))
                : this.mode === 2 ? 0.7 * Math.sin(angle) + 0.35 * Math.sin(angle * 2.3 - this.phase) : Math.sin(angle);
            this.writeColumn(column, this.glyphColumn(start + column), Math.round(72 + strength * (0.4 + 0.8 * level) * swing));
        }
    }

    // Sieben Blöcke als Bits, der oberste zuerst
    glyphColumn(place) {
        const letter = Math.floor(place / LETTER);
        const column = place - letter * LETTER;
        if (letter < 0 || column >= GLYPH_WIDTH) return 0;
        const glyph = GLYPHS[this.text[letter % this.text.length]] ?? GLYPHS['?'];
        let blocks = 0;
        for (let row = 0; row < GLYPH_HEIGHT; row++) blocks |= ((glyph[row] >> (GLYPH_WIDTH - 1 - column)) & 1) << row;
        return blocks;
    }

    writeColumn(column, blocks, top) {
        const { screen } = this.vic;
        const shift = top & 7;
        const topRow = top >> 3;
        for (let row = FIRST_ROW; row < LAST_ROW; row++) {
            const block = row - topRow;
            const isUpper = block >= 1 && block <= GLYPH_HEIGHT && (blocks >> (block - 1)) & 1;
            const isLower = block >= 0 && block < GLYPH_HEIGHT && (blocks >> block) & 1;
            screen[row * COLUMNS + column] = shift * 4 + (isUpper ? 2 : 0) + (isLower ? 1 : 0);
        }
    }

    raster() {
        const { vic, lines, pace, voices } = this;
        const ladder = pace.state === 'afterglow' ? LADDER.GREY : LADDERS[this.world];
        for (let line = FIRST_ROW * 8; line < LAST_ROW * 8; line++) {
            const turn = (line + this.raster0) / 36;
            const slope = Math.abs((turn - Math.floor(turn)) * 2 - 1);
            vic.border[line + TOP] = 0;
            vic.background[line + TOP] = rasterColor(ladder, 1.3 + slope * (ladder.length - 2) + 0.8 * pace.impulse, line);
        }
        // Oben und unten je ein Balkenpaar über die ganze Breite
        lines.fill(0);
        for (const [edge, sign] of [[8, 1], [HEIGHT - 8, -1]]) {
            for (let bar = 0; bar < 2; bar++) {
                const swing = Math.sin(this.time * 1.7 + bar * 2.2);
                addBar(lines, edge - sign * 4 + sign * 7 * swing, 4 + 6 * voices[bar * 2], LADDERS[(this.world + 1 + bar) % LADDERS.length], 0.9);
            }
        }
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            if (line < FIRST_ROW * 8 || line >= LAST_ROW * 8) vic.setLine(line, lines[line + TOP]);
        }
    }
}
