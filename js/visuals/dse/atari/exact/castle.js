// === js/visuals/dse/atari/exact/castle.js ===
// Winternacht mit 25 Bildern je Sekunde. Burg, Berge und Fichten stehen fertig im Speicher. Gezeichnet
// werden Wolken, Polarlicht, Funken und Schnee, in ein zweites Bild, während das erste zu sehen ist.
// Das Licht auf dem Hang kommt mit 50 Bildern aus der Palette.

import { AtariEnchantedCastle } from '../enchanted-castle.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

export class ExactCastle extends ExactPart {
    static frames = 2;
    static Motion = AtariEnchantedCastle;

    build() {
        this.motion.prepare(WIDTH, HEIGHT);
    }

    compute() {
        const { motion, st, pace } = this;
        motion.paintScene(pace.state);
        st.picture.set(motion.field.cells);
    }

    raster() {
        const { motion, st } = this;
        motion.loadColors(motion.scenery);
        st.loadLines(motion.field.registers);
    }
}
