// === js/visuals/dse/amiga/exact/exact-part.js ===
// Gerüst der Exact-Effekte für den Amiga: schreibt in ein Modell von Denise und Copper.
//
// Bewegung, Farbwelten und die Antwort auf die Musik kommen aus der großen Fassung, damit beide im
// selben Takt tanzen. Anders ist nur, wie das Bild entsteht.

import { TimedPart } from '../../timed-part.js';
import { HEIGHT, OcsScreen, WIDTH } from './ocs-screen.js';

export class ExactPart extends TimedPart {
    static frame = [WIDTH, HEIGHT];
    static Motion = null;           // Klasse der großen Fassung

    constructor() {
        super(new OcsScreen(), 4);
        this.ocs = this.screen;
        const { Motion } = this.constructor;
        if (!Motion) return;
        this.motion = new Motion();
        this.motion.pace = this.pace;
    }

    follow(state, metrics) {
        const { motion, pace } = this;
        if (!motion) return;
        if (pace.level > 0) motion.hit?.(state);
        motion.move(state, metrics);
    }
}
