// === js/visuals/dse/c64/exact/presenter.js ===
// Die Ansage auf einem Textbildschirm. Der Titel ist groß in eigene Zeichen gemalt und ausgestanzt,
// durch die Schrift laufen Rasterfarben. Der Rest sind normale Zeichen.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_STEP, normalizeText } from '../../../utils/bitmap-font.js';
import { LADDER, lerp, rasterColor } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { addBar, createLines, isPixelOf, writeFont } from './raster-kit.js';
import { COLUMNS, HEIGHT, LINES, TEXT, TOP } from './vic-screen.js';

const LADDERS = [LADDER.BLUE, LADDER.FIRE, LADDER.GREEN, LADDER.PURPLE];
const TITLE_ROW = 8;
const TITLE_ROWS = 4;
const LINE_ROW = 14;
const FIRST_TITLE_CHAR = 100; // dahinter ist Platz für vier Zeilen zu 38 Zeichen
const TITLE_COLUMNS = 38;

export class ExactPresenter extends ExactPart {
    static frames = 1;

    constructor() {
        super();
        this.vic.modes.fill(TEXT);
        writeFont(this.vic.charset);
        this.world = 0;
        this.lines = createLines();
        this.setTrackInfo(null);
    }

    setTrackInfo(track) {
        const { vic } = this;
        const clean = (value) => normalizeText(String(value ?? ''), ' ').trim();
        vic.screen.fill(32);
        vic.color.fill(0);
        this.writeTitle(clean(track?.name || track?.title) || 'UNKNOWN TUNE');
        const author = clean(track?.author);
        this.write(LINE_ROW, author ? `BY ${author}` : '', 1);
        const song = track?.currentSubsong || track?.startSong || 1;
        this.write(LINE_ROW + 2, track?.songs > 1 ? `SUB ${song}/${track.songs}` : clean(track?.type) || 'SID TUNE', 15);
        this.world = (this.world + 1) % LADDERS.length;
    }

    write(row, text, color) {
        const shown = text.slice(0, COLUMNS);
        const left = Math.floor((COLUMNS - shown.length) / 2);
        for (let i = 0; i < shown.length; i++) {
            this.vic.screen[row * COLUMNS + left + i] = shown.charCodeAt(i);
            this.vic.color[row * COLUMNS + left + i] = color;
        }
    }

    // So groß, wie der Titel in die Breite passt, höchstens vierfach
    writeTitle(title) {
        const { vic } = this;
        const scale = Math.max(1, Math.min(TITLE_ROWS, Math.floor(TITLE_COLUMNS * 8 / (title.length * GLYPH_STEP))));
        const top = Math.floor((TITLE_ROWS * 8 - GLYPH_HEIGHT * scale) / 2);
        const text = title.slice(0, Math.floor(TITLE_COLUMNS * 8 / (GLYPH_STEP * scale)));
        const width = text.length * GLYPH_STEP * scale;
        const columns = Math.ceil(width / 8);
        const left = Math.floor((COLUMNS - columns) / 2);
        const margin = Math.floor((columns * 8 - width + scale) / 2);
        vic.charset.fill(255, FIRST_TITLE_CHAR * 8);
        for (let y = 0; y < TITLE_ROWS * 8; y++) {
            for (let x = 0; x < columns * 8; x++) {
                const place = Math.floor((x - margin) / scale);
                const glyph = GLYPHS[text[Math.floor(place / GLYPH_STEP)]] ?? GLYPHS[' '];
                if (place < 0 || !isPixelOf(glyph, place % GLYPH_STEP, Math.floor((y - top) / scale))) continue;
                vic.charset[(FIRST_TITLE_CHAR + (y >> 3) * TITLE_COLUMNS + (x >> 3)) * 8 + (y & 7)] &= ~(128 >> (x & 7));
            }
        }
        for (let row = 0; row < TITLE_ROWS; row++) {
            for (let column = 0; column < columns; column++) {
                vic.screen[(TITLE_ROW + row) * COLUMNS + left + column] = FIRST_TITLE_CHAR + row * TITLE_COLUMNS + column;
            }
            // Neben der Schrift muss das Farb-RAM decken, sonst liefen die Rasterfarben dort weiter.
            for (let column = 0; column < COLUMNS; column++) {
                if (column < left || column >= left + columns) vic.screen[(TITLE_ROW + row) * COLUMNS + column] = 255;
            }
        }
    }

    raster() {
        const { vic, lines, pace, voices } = this;
        lines.fill(0);
        const gap = lerp(24, 54, pace.visibility) + 2 * pace.impulse;
        for (const sign of [-1, 1]) {
            for (let bar = 0; bar < 3; bar++) {
                const center = 100 + sign * (gap + bar * 11 + 3 * Math.sin(this.time * 2.4 + bar));
                addBar(lines, center, 2.5 + 4 * voices[bar], LADDERS[(this.world + bar) % LADDERS.length], 1);
            }
        }
        for (let at = 0; at < LINES; at++) vic.setLine(at - TOP, lines[at]);
        const ladder = LADDERS[this.world];
        for (let line = TITLE_ROW * 8; line < (TITLE_ROW + TITLE_ROWS) * 8; line++) {
            const turn = line / 28 - this.time * 0.8;
            vic.background[line + TOP] = rasterColor(ladder, 1.6 + Math.abs((turn - Math.floor(turn)) * 2 - 1) * (ladder.length - 1.6), line);
        }
        for (let line = LINE_ROW * 8; line < Math.min(HEIGHT, LINE_ROW * 8 + 24); line++) vic.setLine(line, 0);
    }
}
