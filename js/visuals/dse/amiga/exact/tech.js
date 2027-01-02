// === js/visuals/dse/amiga/exact/tech.js ===
// Tech-Tech mit 50 Bildern je Sekunde. Das Logo liegt fertig im Speicher, der Copper stellt jede seiner
// Zeilen an eine andere Stelle. Das wandernde Chrom ist eine gedrehte Palette: Kein Pixel ändert sich.
//
// Der Schatten ist die sechste Bitplane. Sie halbiert die Helligkeit dessen, was unter ihr liegt, und
// damit liegt er auf den Copperbalken, ohne dass jemand sie anfasst.

import { AmigaTechTech, BARS, BAR_STEPS, MIRROR, SKY, SWITCH_SECONDS, WORDS, castLogo } from '../tech-tech.js';
import { copperColor, mix, once, smoothstep } from '../amiga-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, LINES, Playfield, REGISTERS, TOP, WIDTH } from './ocs-screen.js';

const LOGO_WIDTH = 232;
const LOGO_HEIGHT = 112;
const MARGIN = 160;                    // Platz zum Ausschwingen
const SHADOW = 32;
const DROP = 8;                        // so weit fällt der Schatten
const MIDDLE = HEIGHT / 2;

// Je Wort ein Bild: 31 Chromstufen, daneben der Schatten
const logos = WORDS.map((word) => once(() => {
    const logo = castLogo(word);
    const field = new Playfield(LOGO_WIDTH + 2 * MARGIN, LOGO_HEIGHT + DROP, 6);
    const chromeAt = (x, y) => {
        if (x < 0 || y < 0 || x >= LOGO_WIDTH || y >= LOGO_HEIGHT) return 0;
        const mirror = logo.cells[Math.floor((y + 0.5) / LOGO_HEIGHT * logo.height) * logo.width + Math.floor((x + 0.5) / LOGO_WIDTH * logo.width)];
        return mirror === 0 ? 0 : Math.max(1, mirror >> 1);
    };
    for (let y = 0; y < field.height; y++) {
        for (let x = 0; x < LOGO_WIDTH + DROP; x++) field.pixels[y * field.width + MARGIN + x] = chromeAt(x, y) || (chromeAt(x - DROP, y - DROP) ? SHADOW : 0);
    }
    return field;
}));

export class ExactTech extends ExactPart {
    static Motion = AmigaTechTech;

    constructor() {
        super();
        this.ocs.isHalfBright = true;
        this.bars = new Int16Array(LINES);
    }

    compute() {
        this.ocs.front = logos[this.motion.word]();
        const { motion, bars } = this;
        bars.fill(-1);
        const turns = [0, 1, 2, 3].map((voice) => ({ voice, angle: motion.barPhase + voice * Math.PI / 2 }));
        turns.sort((a, b) => Math.cos(a.angle) - Math.cos(b.angle));
        for (const { voice, angle } of turns) {
            const near = 0.75 + 0.25 * Math.cos(angle);
            const half = (9 + 12 * this.voices[voice]) * near;
            const middle = MIDDLE + 84 * Math.sin(angle);
            for (let line = Math.ceil(middle - half); line < middle + half; line++) {
                const round = Math.sqrt(1 - ((line - middle) / half) ** 2 * 0.98);
                bars[line + TOP] = voice * BAR_STEPS + Math.min(BAR_STEPS - 1, Math.floor(round * near * (BAR_STEPS - 0.5)));
            }
        }
    }

    raster() {
        const { ocs, motion, bars, pace } = this;
        const { colors: { colors }, phase, shine } = motion;
        const glide = Math.round(7 * Math.sin(phase * 1.3) + 16 * shine);
        for (let register = 1; register < REGISTERS; register++) {
            ocs.colors[register] = colors[Math.max(0, Math.min(MIRROR - 1, register * 2 + glide))];
        }
        const sky = colors.subarray(SKY, SKY + 4);
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const bar = bars[line + TOP];
            ocs.setColor(line, 0, bar >= 0 ? colors[BARS + bar] : mix(copperColor(sky, (line + TOP) / LINES, line), 0xfff, 0.05 * pace.impulse));
            ocs.showFront(line, this.rowAt(line), MARGIN + LOGO_WIDTH / 2 - WIDTH / 2 - Math.round(this.swingAt(line)));
        }
    }

    // Welche Zeile des Logos steht hier? Beim Wechsel klappt es zu, auf der Walze läuft es herum.
    rowAt(line) {
        const { motion } = this;
        const closing = motion.switchAge < SWITCH_SECONDS ? Math.abs(motion.switchAge / SWITCH_SECONDS * 2 - 1) : 1;
        const tall = Math.max(2, LOGO_HEIGHT * 1.15 * smoothstep(0, 1, closing));
        const place = (line + 0.5 - MIDDLE) / tall;
        if (place < -0.5 || place > 0.5 + DROP / LOGO_HEIGHT) return -1;
        const row = place > 0.5 ? LOGO_HEIGHT + (place - 0.5) * tall : motion.sourceRow(place) * LOGO_HEIGHT;
        return row >= 0 && row < LOGO_HEIGHT + DROP ? Math.floor(row) : -1;
    }

    swingAt(line) {
        const { motion: { phase, double, kick }, pace, voices } = this;
        const place = line / HEIGHT;
        return 40 * (0.5 + 0.5 * pace.tension) * (Math.sin(place * 5.2 + phase) * (1 - 0.4 * double)
            + double * 0.55 * Math.sin(place * 13 - phase * 1.4)
            + 0.5 * (voices[Math.min(3, Math.max(0, Math.floor(place * 4)))] - 0.4) + 0.8 * kick * Math.sin(place * 9));
    }
}
