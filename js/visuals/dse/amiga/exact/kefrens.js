// === js/visuals/dse/amiga/exact/kefrens.js ===
// Kefrens-Balken im Wettlauf mit dem Strahl. Das vordere Playfield ist nur eine einzige Zeile hoch, der
// Copper zeigt sie 256-mal. Kurz bevor der Strahl zurückkommt, setzt der Blitter vier Balkenstücke neu
// hinein und löscht nichts, so wächst aus vier Klecksen ein Vorhang. Für alle vier braucht er die Zeit
// von zwei Bildzeilen.
//
// Dahinter liegt das Schachbrett: ein fertiges Streifenbild, das der Copper je Zeile verschiebt. Ob eine
// Platte hell oder dunkel ist, entscheidet er mit zwei vertauschten Farben.

import { BARS, BAR_STEPS, DARK, EDGE, HAZE, KefrensCheckerboard, LIGHT } from '../kefrens-checkerboard.js';
import { ORDER, copperColor, dim, mix, once, smoothstep } from '../amiga-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const HORIZON = 140;
const DEPTH = HEIGHT - HORIZON;
const BOARD_WIDTH = 2 * WIDTH;
const TILE = 76;                     // Breite einer Platte ganz vorn
const WHITE = 7;
const LINES_PER_TURN = 2;            // so lange braucht der Blitter für alle vier

const tileAt = (row) => Math.max(1.5, TILE * (row + 0.5) / DEPTH);

const board = once(() => {
    const field = new Playfield(BOARD_WIDTH, DEPTH, 2);
    for (let row = 0; row < DEPTH; row++) {
        for (let x = 0; x < BOARD_WIDTH; x++) field.pixels[row * BOARD_WIDTH + x] = 1 + (Math.floor((x - WIDTH) / tileAt(row)) & 1);
    }
    return field;
});

export class ExactKefrens extends ExactPart {
    static Motion = KefrensCheckerboard;

    constructor() {
        super();
        const { ocs } = this;
        ocs.front = new Playfield(WIDTH, 1, 3);
        ocs.back = board();
        ocs.race = (line) => this.layBars(line);
    }

    raster() {
        const { ocs, motion, pace } = this;
        const { colors: { colors }, travel, phase, curve } = motion;
        ocs.front.pixels.fill(0);
        // Zwei Farbfamilien für vier Balken, Weiß gehört allen
        const pick = (bar, step) => colors[BARS + bar * BAR_STEPS + step];
        ocs.colors.set([0, pick(0, 1), pick(0, 3), pick(0, 5), pick(1, 1), pick(1, 3), pick(1, 5), 0xfff]);

        const sky = [0x000, dim(colors[DARK], 0.8), colors[DARK + 1], mix(colors[HAZE], colors[LIGHT], 0.6)];
        const lights = [colors[HAZE], colors[LIGHT], colors[LIGHT + 1]];
        const darks = [colors[HAZE], colors[DARK], colors[DARK + 1]];
        const wave = motion.waveAge < 0.9 ? motion.waveAge / 0.9 * 1.15 : 5;
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            ocs.showFront(line, 0);
            const row = line - HORIZON;
            if (row < 0 || row >= DEPTH) {
                ocs.showBack(line, -1);
                ocs.setColor(line, 0, row < 0 ? copperColor(sky, (line + TOP) / (HORIZON + TOP), line) : colors[DARK + 1]);
                continue;
            }
            const near = (row + 0.5) / DEPTH;
            const far = 1 / near;
            const bend = curve * 130 * Math.sin(far * 0.55 + phase) * (1 - near) * near * 2.4;
            const period = 2 * tileAt(row);
            ocs.showBack(line, row, WIDTH / 2 - Math.round(((bend % period) + period) % period));
            const boost = 0.5 * motion.waveStrength * Math.max(0, 1 - Math.abs(near - wave) * 9);
            const place = 0.05 + 0.95 * smoothstep(0.05, 0.62, near);
            const light = mix(copperColor(lights, place, line), colors[EDGE], boost);
            const dark = mix(copperColor(darks, place, line), colors[LIGHT + 1], boost * 0.35);
            const isOdd = Math.floor(far * 1.7 + travel) & 1;
            ocs.setColor(line, 0, mix(dark, 0x000, 0.4));
            ocs.setColor(line, 9, isOdd ? dark : light);
            ocs.setColor(line, 10, isOdd ? light : dark);
        }
        if (pace.visibility >= 1) ocs.setColor(HORIZON - 1, 0, mix(colors[HAZE], colors[EDGE], 0.6 + 0.4 * pace.impulse));
    }

    // Vier Balkenstücke in die eine Zeile; was sie nicht überdecken, bleibt stehen.
    layBars(line) {
        if (line % LINES_PER_TURN !== 0) return;
        const { ocs: { front: { pixels } }, motion: { phase }, voices, pace } = this;
        if (line > (pace.visibility * 1.3) * HEIGHT) return;
        const place = line / HEIGHT;
        for (let bar = 0; bar < 4; bar++) {
            const half = Math.round(4 + 8 * voices[ORDER[bar]]);
            const middle = Math.round(WIDTH / 2 + (bar - 1.5) * 52 * (0.5 + 0.6 * place)
                + 44 * Math.sin(phase * 1.3 + bar * 1.7 + place * 5.5) + 26 * Math.sin(phase * 0.8 - bar + place * 11));
            for (let x = -half; x <= half; x++) {
                const near = 1 - Math.abs(x) / (half + 1);
                const tone = Math.min(3, Math.floor(near * 4.2));
                const at = middle + x;
                if (at >= 0 && at < WIDTH) pixels[at] = tone === 3 ? WHITE : 1 + (bar & 1) * 3 + tone;
            }
        }
    }
}
