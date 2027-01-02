// === js/visuals/dse/atari/exact/presenter.js ===
// Die Ansage. Der Titel steht still im Bildspeicher, Leben bekommt er vom Timer B: Ein Register für die
// Schrift wechselt in jeder Zeile die Farbe, ein zweites malt die Balken dahinter, sogar im Rahmen.
// Hinein kommt der Titel zeilenweise von der Mitte aus, als Farbe, nicht als Pixel.

import { lerp, lineColor, mix, smoothstep } from '../atari-kit.js';
import { blit, fillRect, textWidth, write } from '../../pixel-kit.js';
import { EDGE, FACE, SHADE, layTitle, linesOf } from '../../title-figure.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, TOP, WIDTH } from './shifter-screen.js';

const AUTHOR = 3;
const DETAIL = 4;
const METER = 6;                       // drei Register, je Stimme ein Pegelstreifen
const TITLE_TOP = 58;
const TITLE_ROWS = 44;
const WORLDS = [
    { title: [0x720, 0x764, 0x777, 0x740, 0x410], bar: [0x012, 0x036, 0x267, 0x777], sky: [0x001, 0x102, 0x001] },
    { title: [0x257, 0x577, 0x777, 0x146, 0x024], bar: [0x200, 0x611, 0x754, 0x777], sky: [0x100, 0x201, 0x100] },
    { title: [0x172, 0x675, 0x777, 0x150, 0x030], bar: [0x102, 0x416, 0x657, 0x777], sky: [0x001, 0x011, 0x001] }
];
const VOICES = [0x267, 0x763, 0x737];

export class ExactPresenter extends ExactPart {
    constructor() {
        super();
        this.world = 0;
        this.page = { width: WIDTH, height: HEIGHT, pixels: this.st.picture };
        this.setTrackInfo(null);
    }

    setTrackInfo(track) {
        const { page } = this;
        const { title, author, detail } = linesOf(track, 'YM2149 TUNE');
        page.pixels.fill(0);
        const figures = layTitle(title);
        figures.forEach((figure, i) => {
            blit(page, figure, Math.floor((WIDTH - figure.width) / 2), TITLE_TOP + Math.round((i + 0.5) / figures.length * TITLE_ROWS - figure.height / 2));
        });
        if (author) this.center(`BY ${author}`, TITLE_TOP + TITLE_ROWS + 12, AUTHOR, textWidth(author) < 120 ? 2 : 1);
        this.center(detail, TITLE_TOP + TITLE_ROWS + 32, DETAIL, 1);
        this.world = (this.world + 1) % WORLDS.length;
    }

    center(text, y, number, scale) {
        const shown = text.slice(0, Math.floor((WIDTH - 8) / (6 * scale)));
        write(this.page, shown, Math.floor((WIDTH - textWidth(shown, scale)) / 2), y, number, scale);
    }

    // Drei Pegel unter dem Text, von der Mitte aus
    compute() {
        for (let voice = 0; voice < 3; voice++) {
            const half = Math.round(8 + 72 * this.voices[voice]) & ~3;
            fillRect(this.page, WIDTH / 2 - 84, 146 + voice * 5, 168, 3, 0);
            fillRect(this.page, WIDTH / 2 - half, 146 + voice * 5, 2 * half, 3, METER + voice);
        }
    }

    raster() {
        const { st, pace, voices } = this;
        const { title, sky } = WORLDS[this.world];
        VOICES.forEach((color, voice) => { st.colors[METER + voice] = color; });
        const open = smoothstep(0, 1, pace.visibility) * (HEIGHT / 2 + TOP);
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const back = this.barAt(line) ?? lineColor(sky, (line + TOP) / (HEIGHT + 2 * TOP), line);
            st.setColor(line, 0, back);
            if (line < TITLE_TOP || line >= TITLE_TOP + TITLE_ROWS + 42) continue;
            const isOpen = Math.abs(line - TITLE_TOP - TITLE_ROWS / 2) < open;
            const turn = (line - TITLE_TOP) / 26 - this.time * 0.7;
            const shine = Math.abs((turn - Math.floor(turn)) * 2 - 1);
            st.setColor(line, FACE, isOpen ? lineColor(title, 0.1 + 0.75 * shine + 0.15 * voices[0], line) : back);
            st.setColor(line, SHADE, isOpen ? mix(title[4], 0x000, 0.3) : back);
            st.setColor(line, EDGE, isOpen ? 0x777 : back);
            st.setColor(line, AUTHOR, isOpen ? 0x777 : back);
            st.setColor(line, DETAIL, isOpen ? title[1] : back);
        }
    }

    // Farbe eines der Balken über und unter dem Text, oder null
    barAt(line) {
        const { pace, voices } = this;
        const open = lerp(30, 76, smoothstep(0, 1, pace.visibility)) + 2 * pace.impulse;
        for (let bar = 0; bar < 3; bar++) {
            const center = open + bar * (12 + 2 * Math.sin(this.time * 2 + bar));
            const half = 3.5 + 4 * voices[bar];
            const away = Math.abs(Math.abs(line - HEIGHT / 2 - 2) - center) / half;
            if (away < 1) return lineColor(WORLDS[(this.world + bar) % WORLDS.length].bar, 1 - away, line);
        }
        return null;
    }
}
