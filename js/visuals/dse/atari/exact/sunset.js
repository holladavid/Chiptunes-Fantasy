// === js/visuals/dse/atari/exact/sunset.js ===
// Abend im Tempelhof mit 50 Bildern je Sekunde. Vier Farbzonen teilen das Bild, in jeder bedeuten die
// Register 12 bis 15 etwas anderes. Je Bild ändert sich nur rund ein Hundertstel der Pixel: der
// Kämpfer, das Glitzern, ein paar Blätter. Das schafft der Prozessor nebenbei.

import { AtariRetroSunset } from '../retro-sunset.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

export class ExactSunset extends ExactPart {
    static Motion = AtariRetroSunset;

    build() {
        this.motion.prepare(WIDTH, HEIGHT, this.pace.state);
    }

    follow(state, metrics) {
        this.motion.move(state, metrics, this.motion.scenery);
    }

    compute() {
        const { motion, st, metrics } = this;
        motion.paintScene(metrics);
        st.picture.set(motion.field.cells);
    }

    raster() {
        this.st.loadLines(this.motion.field.registers);
    }
}
