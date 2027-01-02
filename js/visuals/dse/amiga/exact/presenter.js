// === js/visuals/dse/amiga/exact/presenter.js ===
// Die Ansage: Der Titel schiebt sich Zeile für Zeile herein, gerade Zeilen von links, ungerade von
// rechts. Dafür ändert der Copper nur die Verschiebung des Playfields. Der Farbverlauf in der Schrift
// ist ein einziges Farbregister, das in jeder Zeile neu gesetzt wird.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH, normalizeText } from '../../../utils/bitmap-font.js';
import { copperColor, dim, lerp, ramp, smoothstep } from '../amiga-kit.js';
import { smoothDouble } from '../tech-tech.js';
import { blit, fillRect, shapeFrom, textWidth, write } from './blitter.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const MARGIN = WIDTH;                 // leerer Rand, aus dem die Zeilen hereinfahren
const FACE = 1;
const SHADE = 2;
const AUTHOR = 3;
const DETAIL = 4;
const EDGE = 5;
const TITLE_TOP = 86;
const TITLE_ROWS = 44;
const WORLDS = [
    { title: [0x26b, 0x8cf, 0xfff, 0x59d, 0x13a], bars: [[0x013, 0x07c, 0xaef], [0x201, 0xc26, 0xfbc]], sky: [0x001, 0x014, 0x001] },
    { title: [0xa31, 0xfa4, 0xffd, 0xd62, 0x711], bars: [[0x210, 0xd80, 0xfe8], [0x200, 0xb22, 0xf98]], sky: [0x100, 0x301, 0x100] },
    { title: [0x527, 0xb7e, 0xfef, 0x84c, 0x316], bars: [[0x102, 0x73d, 0xdcf], [0x013, 0x29c, 0xaef]], sky: [0x001, 0x204, 0x001] }
];
const BAR_STEPS = 16;
const ONE_LINE = 13;                  // längere Titel stehen in zwei Zeilen
const BARS = WORLDS.map(({ bars }) => bars.map((stops) => ramp(stops, BAR_STEPS)));

export class ExactPresenter extends ExactPart {
    constructor() {
        super();
        this.ocs.front = new Playfield(WIDTH + 2 * MARGIN, HEIGHT, 3);
        this.world = 0;
        this.setTrackInfo(null);
    }

    setTrackInfo(track) {
        const { front } = this.ocs;
        const clean = (value) => normalizeText(String(value ?? ''), ' ').trim();
        front.pixels.fill(0);
        const title = clean(track?.name || track?.title) || 'UNKNOWN TUNE';
        const lines = breakTitle(title);
        const widest = Math.max(...lines.map((line) => line.length));
        const doublings = lines.length === 1 && widest <= ONE_LINE ? 2 : (widest <= 26 ? 1 : 0);
        lines.forEach((line, i) => {
            const figure = castTitle(line, doublings);
            const upper = TITLE_TOP + Math.round((i + 0.5) / lines.length * TITLE_ROWS - figure.height / 2);
            blit(front, figure, MARGIN + Math.floor((WIDTH - figure.width) / 2), upper);
        });
        fillRect(front, MARGIN + 60, TITLE_TOP + TITLE_ROWS + 8, WIDTH - 120, 1, SHADE);
        const author = clean(track?.author);
        if (author) this.center(`BY ${author}`, TITLE_TOP + TITLE_ROWS + 16, AUTHOR, textWidth(author) < 120 ? 2 : 1);
        const song = track?.currentSubsong || track?.startSong || 1;
        this.center(track?.songs > 1 ? `SUB ${song}/${track.songs}` : clean(track?.type) || 'AMIGA MODULE', TITLE_TOP + TITLE_ROWS + 38, DETAIL, 1);
        this.world = (this.world + 1) % WORLDS.length;
    }

    center(text, y, number, scale) {
        const shown = text.slice(0, Math.floor((WIDTH - 8) / (6 * scale)));
        write(this.ocs.front, shown, MARGIN + Math.floor((WIDTH - textWidth(shown, scale)) / 2), y, number, scale);
    }

    raster() {
        const { ocs, pace, voices } = this;
        const { title, sky } = WORLDS[this.world];
        ocs.colors[SHADE] = title[4];
        ocs.colors[AUTHOR] = 0xfff;
        ocs.colors[DETAIL] = title[1];
        ocs.colors[EDGE] = 0xfff;
        const away = (1 - smoothstep(0, 1, pace.visibility)) * WIDTH * (pace.state === 'stopping' ? -1 : 1);
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const isText = line >= TITLE_TOP && line < TITLE_TOP + TITLE_ROWS + 50;
            ocs.setColor(line, 0, this.barAt(line) ?? copperColor(sky, line / HEIGHT, line));
            if (!isText) continue;
            ocs.showFront(line, line, MARGIN + Math.round(away * (line & 1 ? 1 : -1)));
            const turn = (line - TITLE_TOP) / 30 - this.time * 0.7;
            const shine = Math.abs((turn - Math.floor(turn)) * 2 - 1);
            ocs.setColor(line, FACE, copperColor(title, 0.15 + 0.7 * shine + 0.15 * voices[0], line));
        }
    }

    // Farbe eines der beiden Balkenpaare, die den Titel einrahmen, oder null
    barAt(line) {
        const { pace, voices } = this;
        const open = lerp(20, 78, smoothstep(0, 1, pace.visibility)) + 3 * pace.impulse;
        for (let bar = 0; bar < 2; bar++) {
            const center = open + bar * (14 + 3 * Math.sin(this.time * 2 + bar));
            const half = 5 + 5 * voices[bar * 2];
            const away = Math.abs(Math.abs(line - (TITLE_TOP + TITLE_ROWS / 2 + 14)) - center) / half;
            if (away < 1) return dim(BARS[this.world][bar][Math.floor(Math.sqrt(1 - away * away) * (BAR_STEPS - 0.01))], 0.95);
        }
        return null;
    }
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
