// === js/visuals/dse/amiga/exact/balls.js ===
// 56 Bälle mit 25 Bildern je Sekunde. Der Blitter stanzt jeden einzeln aus und setzt ihn ein, von hinten
// nach vorn. Gerechnet wird keiner: Jede Farbe liegt in sechs Größen fertig im Speicher.
//
// Unten spiegelt sich die Formation im Boden. Das ist geschenkt, denn der Copper zeigt dort einfach
// dieselben Zeilen noch einmal, rückwärts und jede zweite.

import { AmigaVectorBalls, STEPS } from '../vector-balls.js';
import { BAYER, copperColor, dim, mix, once } from '../amiga-kit.js';
import { blit, fillRect, shapeFrom } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const SMALLEST = 5;
const SIZES = 6;                     // Halbmesser 5 bis 10
const TONES = 3;                     // Farben je Stimme
const OUTLINE = 13;
const SHINE = 14;
const FLOOR = 212;
const MIRROR_LINES = (HEIGHT - FLOOR);

const figures = once(() => Array.from({ length: 4 }, (_, voice) => Array.from({ length: SIZES }, (empty, size) => {
    const radius = SMALLEST + size;
    return shapeFrom(2 * radius, 2 * radius, (column, row) => {
        const [x, y] = [(column + 0.5 - radius) / radius, (row + 0.5 - radius) / radius];
        const inside = 1 - x * x - y * y;
        if (inside <= 0) return 0;
        if (inside < 1.6 / radius && x + y > -0.6) return OUTLINE;
        const facing = -0.5 * x - 0.56 * y + 0.66 * Math.sqrt(inside);
        if (facing > 0.95) return SHINE;
        const tone = Math.floor(Math.max(0, facing) * 2.7 + BAYER[(row & 3) * 4 + (column & 3)] * 0.8);
        return 1 + voice * TONES + Math.min(TONES - 1, tone);
    });
})));

export class ExactBalls extends ExactPart {
    static frames = 2;
    static Motion = AmigaVectorBalls;

    constructor() {
        super();
        this.ocs.front = new Playfield(WIDTH, FLOOR, 4);
        this.used = null;
    }

    compute() {
        const { ocs: { front }, motion, used, pace } = this;
        if (used) fillRect(front, ...used, 0);
        motion.project(WIDTH, 236);
        motion.balls.sort((a, b) => b.z - a.z || a.ball - b.ball);
        let [left, top, right, bottom] = [WIDTH, FLOOR, 0, 0];
        for (const { ball, x, y, scale } of motion.balls) {
            const size = Math.round((8.2 * scale + 1.2 * motion.burst) * pace.visibility ** 0.6) - SMALLEST;
            const figure = figures()[ball & 3][Math.max(0, Math.min(SIZES - 1, size))];
            const [column, row] = [Math.round(x - figure.width / 2), Math.round(y - figure.height / 2)];
            blit(front, figure, column, row);
            [left, top] = [Math.min(left, column), Math.min(top, row)];
            [right, bottom] = [Math.max(right, column + figure.width), Math.max(bottom, row + figure.height)];
        }
        this.used = [left, top, right - left, bottom - top];
    }

    raster() {
        const { ocs, motion: { colors: { colors }, burst }, pace } = this;
        const numbers = new Uint16Array(SHINE + 1);
        for (let voice = 0; voice < 4; voice++) {
            const light = Math.round(this.voices[voice] * 2 + burst);
            [2, 6, 9].forEach((step, tone) => { numbers[1 + voice * TONES + tone] = colors[voice * STEPS + Math.min(STEPS - 1, step + light)]; });
        }
        numbers[OUTLINE] = 0x001;
        numbers[SHINE] = 0xfff;
        ocs.colors.set(numbers);

        const sky = [0x000, 0x001, dim(colors[4], 0.4), dim(colors[STEPS + 5], 0.5 + 0.2 * pace.impulse)];
        const ground = [dim(colors[STEPS + 4], 0.55), dim(colors[3], 0.35), 0x000];
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            if (line < FLOOR) ocs.setColor(line, 0, copperColor(sky, (line + TOP) / (FLOOR + TOP), line));
            else {
                ocs.setColor(line, 0, copperColor(ground, (line - FLOOR) / (MIRROR_LINES + TOP), line));
                ocs.showFront(line, line - FLOOR < MIRROR_LINES ? FLOOR - 1 - (line - FLOOR) * 2 : -1, Math.round(2 * Math.sin(line * 0.8 + this.time * 5) * (line - FLOOR) / MIRROR_LINES));
            }
        }
        // 14 dunklere Farben für das Spiegelbild: eine Zeile reicht dafür gerade.
        for (let register = 1; register <= SHINE; register++) ocs.setColor(FLOOR - 1, register, mix(numbers[register], 0x013, 0.55));
    }
}
