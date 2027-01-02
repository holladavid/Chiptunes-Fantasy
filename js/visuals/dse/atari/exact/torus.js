// === js/visuals/dse/atari/exact/torus.js ===
// 1 440 Punkte mit 17 Bildern je Sekunde. Gedreht wird mit Tabellen, und weil immer die hellere Nummer
// gewinnt, braucht niemand die Punkte zu sortieren. Der Timer B lässt dahinter ein Band glimmen.

import { AtariDotTorus } from '../dot-torus.js';
import { dim, mix } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';

export class ExactTorus extends ExactPart {
    static frames = 3;
    static Motion = AtariDotTorus;

    compute() {
        this.paintFigure();
    }

    raster() {
        const { motion: { colors: { colors } }, pace, voices } = this;
        this.loadFigure(colors);
        const band = mix(0x001, dim(colors[17], 0.8), 0.35 + 0.3 * voices[1] + 0.3 * pace.impulse);
        this.paintBackdrop([0x000, 0x000, 0x001, band, 0x001, 0x000, 0x000]);
    }
}
