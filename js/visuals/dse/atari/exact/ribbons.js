// === js/visuals/dse/atari/exact/ribbons.js ===
// Linienbänder mit 50 Bildern je Sekunde. In jedem Bild zieht der Prozessor je Band nur die neuste Linie
// und löscht die älteste, alle anderen bleiben, wie sie sind. Dass die Spur verblasst, macht die
// Palette: Fünf Register je Band rücken reihum weiter.
//
// Gelöscht wird mit Farbe 0. Wo sich Bänder kreuzen, reißt das kleine Lücken, so war das auch damals.

import { AtariLineRibbons, RIBBONS, TONES, placer } from '../line-ribbons.js';
import { dim, lineColor, mix, plotLine } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

const AGE = 6;                         // so viele Linien teilen sich ein Register
const LIFE = AGE * (TONES - 1);        // danach wird gelöscht, bevor das Register wieder an der Reihe ist
const REACH = { middleX: WIDTH / 2, middleY: HEIGHT / 2, reachX: 146, reachY: 88 };

export class ExactRibbons extends ExactPart {
    static Motion = AtariLineRibbons;

    constructor() {
        super();
        this.canvas = { cells: this.st.picture, columns: WIDTH, rows: HEIGHT };
        this.drawn = [];               // Enden aller Linien im Bild, die älteste zuerst
        this.count = 0;
    }

    compute() {
        const { motion: { trail }, drawn, canvas } = this;
        if (trail.length === 0) return;
        const slot = Math.floor(this.count++ / AGE) % TONES;
        const ends = [];
        for (let copy = 0; copy <= trail[0].mode; copy++) {
            const place = placer(trail[0], copy, REACH);
            for (let ribbon = 0; ribbon < RIBBONS; ribbon++) ends.push([ribbon, ...place(trail[0].points, ribbon * 4), ...place(trail[0].points, ribbon * 4 + 2)]);
        }
        if (drawn.length >= LIFE) for (const [, ...line] of drawn.shift()) plotLine(canvas, ...line, 0);
        for (const [ribbon, ...line] of ends) plotLine(canvas, ...line, 1 + ribbon * TONES + slot);
        drawn.push(ends);
    }

    raster() {
        const { st, motion, pace, count } = this;
        const { colors: { colors }, pulseAge, pulseStrength } = motion;
        const flash = pulseStrength * Math.max(0, 1 - pulseAge / 0.35);
        const half = RIBBONS * TONES;
        for (let line = 0; line < HEIGHT; line += 8) {
            for (let ribbon = 0; ribbon < RIBBONS; ribbon++) {
                for (let slot = 0; slot < TONES; slot++) {
                    // Alter dieses Registers in Linien, 0 = gerade in Gebrauch
                    const age = ((count - 1) / AGE - slot + TONES) % TONES;
                    const tone = Math.max(0, TONES - 1 - age * 1.05);
                    const at = ribbon * TONES + Math.floor(tone);
                    const next = Math.min(ribbon * TONES + TONES - 1, at + 1);
                    const pick = (offset) => mix(colors[offset + at], colors[offset + next], tone % 1);
                    st.setColor(line, 1 + ribbon * TONES + slot, mix(lineColor([pick(0), pick(half)], line / HEIGHT, line >> 3), 0x777, 0.35 * flash));
                }
            }
        }
        const glow = [0x000, dim(colors[1], 0.3), 0x001, dim(colors[half + TONES + 1], 0.3), 0x000];
        this.paintBackdrop(glow, undefined, undefined, 0.7 + 0.5 * pace.impulse);
    }
}
