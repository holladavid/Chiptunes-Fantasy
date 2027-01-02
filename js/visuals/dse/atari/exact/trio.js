// === js/visuals/dse/atari/exact/trio.js ===
// Drei gefüllte Körper mit 17 Bildern je Sekunde. Ohne Blitter füllt der Prozessor jede Zeile jeder
// Fläche selbst. Himmel und Boden sind ein einziges Register, das der Timer B umfärbt.

import { AtariFlatShadedTrio } from '../flat-shaded-trio.js';
import { dim, mix } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, TOP } from './shifter-screen.js';

const EDGE = 152;                      // hier beginnt der Boden

export class ExactTrio extends ExactPart {
    static frames = 3;
    static Motion = AtariFlatShadedTrio;

    compute() {
        this.paintFigure();
    }

    raster() {
        const { motion: { colors: { colors } }, pace, voices } = this;
        this.loadFigure(colors);
        const far = mix(dim(colors[21], 0.7), dim(colors[6], 0.9), voices[1]);
        this.paintBackdrop([0x000, 0x000, 0x001, mix(far, 0x777, 0.12 * pace.impulse)], -TOP, EDGE);
        this.paintBackdrop([mix(far, 0x000, 0.3), dim(colors[15], 0.7), 0x000], EDGE, HEIGHT + TOP);
    }
}
