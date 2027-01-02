// === js/visuals/dse/amiga/exact/twister.js ===
// Zwei verdrehte Balken fast ohne Rechenzeit. Im Speicher steht jeder Querschnitt in 128 Winkeln als
// eine fertige Bildzeile. Der Copper sucht für jede Zeile des Bildes eine davon aus und schiebt sie ein
// Stück zur Seite, der Prozessor schreibt nur diese Liste.

import { AmigaTwister } from '../twister.js';
import { clamp01, copperColor, dim, mix, once } from '../amiga-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const ANGLES = 128;
const SIDES = [4, 3, 5];
const REACH = 42;                      // halbe Breite eines Balkens
const PLACES = [80, 240];
const TONES = 7;                       // Farben je Seite
const EDGE = 29;                       // schwarzer Rand
const PLAIN = 0;
const KINDS = 4;                       // glatt, Lichtkante, Fuge, Niete
const TILE = 32;
const LIGHT = -0.55;

// Eine Zeile je Querschnitt, Art und Winkel
const rows = once(() => {
    const field = new Playfield(WIDTH, SIDES.length * KINDS * ANGLES, 5);
    SIDES.forEach((sides, shape) => {
        for (let kind = 0; kind < KINDS; kind++) {
            for (let angle = 0; angle < ANGLES; angle++) drawRow(field, rowOf(shape, kind, angle), sides, kind, angle / ANGLES * 2 * Math.PI);
        }
    });
    return field;
});

const rowOf = (shape, kind, angle) => ((shape * KINDS) + kind) * ANGLES + (angle & (ANGLES - 1));

function drawRow({ pixels }, row, sides, kind, angle) {
    PLACES.forEach((middle, bar) => {
        const turn = bar === 0 ? angle : -angle + 0.6;
        const out = row * WIDTH;
        let [left, right] = [Infinity, -Infinity];
        for (let side = 0; side < sides; side++) {
            const from = turn + side / sides * 2 * Math.PI;
            const to = from + 2 * Math.PI / sides;
            const [start, stop] = [middle + Math.sin(from) * REACH, middle + Math.sin(to) * REACH];
            if (stop - start < 0.5) continue;                  // abgewandt
            const light = 0.12 + 0.72 * Math.max(0, Math.cos((from + to) / 2 - LIGHT)) ** 1.3;
            for (let x = Math.ceil(start - 0.5); x < stop - 0.5; x++) {
                const across = (x + 0.5 - start) / (stop - start);
                const tone = Math.round(clamp01(light + relief(kind, across, stop - start)) * (TONES - 1));
                pixels[out + x] = 1 + (side & 3) * TONES + tone;
            }
            [left, right] = [Math.min(left, start), Math.max(right, stop)];
        }
        pixels[out + Math.ceil(left - 0.5) - 1] = EDGE;
        pixels[out + Math.ceil(right - 0.5)] = EDGE;
    });
}

// Abweichung von der Grundhelligkeit quer über eine Seite
function relief(kind, across, wide) {
    const edge = Math.min(across, 1 - across) * wide;
    if (edge < 1.5) return 0.28;
    if (edge < 3.5) return -0.2;
    if (kind === 1) return 0.22;
    if (kind === 2) return -0.24;
    if (kind === 3 && Math.abs(across - 0.5) < 0.16) return across < 0.5 ? 0.3 : -0.16;
    return 0;
}

const kindOf = (line) => {
    const row = line & (TILE - 1);
    if (row === 0) return 1;
    if (row === TILE - 1) return 2;
    return row > 11 && row < 21 ? 3 : PLAIN;
};

export class ExactTwister extends ExactPart {
    static Motion = AmigaTwister;

    build() {
        this.ocs.front = rows();
    }

    raster() {
        const { ocs, motion, pace } = this;
        const { colors: { colors }, phase, kick } = motion;
        const steps = colors.length / 4;
        for (let side = 0; side < 4; side++) {
            const lift = 2.5 * this.voices[side] + 1.5 * kick;
            for (let tone = 0; tone < TONES; tone++) {
                ocs.colors[1 + side * TONES + tone] = colors[side * steps + Math.min(steps - 1, Math.round(tone / (TONES - 1) * (steps - 3) + lift * tone / TONES))];
            }
        }
        ocs.colors[EDGE] = 0x000;

        const glow = [0x000, dim(colors[6], 0.5), dim(colors[steps + 5], 0.45), 0x000];
        const lead = pace.visibility * (HEIGHT + 2 * TOP);     // Beim Ein- und Ausblenden wächst der Balken.
        let angle = motion.turn / (2 * Math.PI) * ANGLES;
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const place = line / HEIGHT;
            ocs.setColor(line, 0, mix(copperColor(glow, place, line), 0xfff, 0.12 * pace.impulse * (1 - Math.abs(place * 2 - 1))));
            const twist = motion.tight * (1.1 * Math.sin(place * 4 + phase) + 0.7 * Math.sin(place * 7.3 - phase * 1.4))
                + 0.022 * kick * Math.sin(place * 11 + phase * 4);
            angle += twist / (2 * Math.PI) * ANGLES;
            const shape = place < motion.shapeShare ? motion.shape : motion.lastShape;
            const sway = Math.round(20 * Math.sin(place * 3.4 + phase * 1.1) * (0.4 + pace.tension));
            ocs.showFront(line, line + TOP < lead ? rowOf(shape, kindOf(Math.floor(line + motion.climb)), Math.floor(angle)) : -1, sway);
        }
    }
}
