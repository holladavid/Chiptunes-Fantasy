// === js/visuals/dse/amiga/exact/glenz.js ===
// Glenz-Vektor mit 25 Bildern je Sekunde. Der Blitter zieht die Kanten und füllt jede Flächensorte in
// ihre eigene Bitplane. Gemischt wird nichts: Wo sich Flächen überlagern, entsteht eine andere Nummer,
// und zu der gehört ein anderes Farbregister.
//
// Die sechste Plane hat keine eigenen Farben. Sie halbiert nur die Helligkeit dessen, was unter ihr
// liegt, und zeichnet so die zweite Flächensorte des Kerns.

import { AmigaCube, BACK, CORE, FRONT } from '../glenz-cube.js';
import { copperColor, dim, mix, rgb } from '../amiga-kit.js';
import { fillRect } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, REGISTERS, TOP, WIDTH } from './ocs-screen.js';

const SIZE = 76;

export class ExactGlenz extends ExactPart {
    static frames = 2;
    static Motion = AmigaCube;

    constructor() {
        super();
        const { ocs, motion } = this;
        ocs.front = new Playfield(WIDTH, HEIGHT, 6);
        ocs.isHalfBright = true;
        motion.field = { columns: WIDTH, rows: HEIGHT };
        motion.planes = ocs.front.pixels;
        this.used = null;
    }

    compute() {
        const { ocs: { front }, motion, pace, used } = this;
        if (used) fillRect(front, ...used, 0);
        const size = SIZE * (1 + 0.1 * pace.tension + 0.1 * motion.punch) * (0.3 + 0.7 * pace.visibility);
        const x = WIDTH / 2 + 44 * Math.sin(motion.path * 0.7);
        const y = 122 + 18 * Math.sin(motion.path * 1.1 + 1);
        motion.body(x, y, size, 1, [...FRONT, ...BACK]);
        const across = motion.space.map((point) => point[0]);
        const down = motion.space.map((point) => point[1]);
        const [left, top] = [Math.floor(Math.min(...across)), Math.floor(Math.min(...down))];
        this.used = [left, top, Math.ceil(Math.max(...across)) - left, Math.ceil(Math.max(...down)) - top];
        if (motion.core > 0.05) motion.body(x, y, size * 0.45 * motion.core, -1.6, [...CORE, 0, 0]);
    }

    raster() {
        const { ocs, motion: { colors: { colors }, punch }, pace, voices } = this;
        for (let register = 1; register < REGISTERS; register++) {
            const color = colors[register];
            const light = 1.2 + 2.6 * punch;
            ocs.colors[register] = rgb((color >> 8) + light, ((color >> 4) & 15) + light, (color & 15) + light);
        }
        // Hinter dem Körper glimmt ein Band in seiner eigenen Farbe.
        const glow = [0x000, 0x001, dim(colors[1], 0.22 + 0.16 * voices[0]), dim(colors[2], 0.12 + 0.12 * pace.impulse), 0x001, 0x000];
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            ocs.setColor(line, 0, mix(copperColor(glow, (line + TOP) / (HEIGHT + 2 * TOP), line), 0x000, 0.15));
        }
    }
}
