// === js/visuals/dse/atari/exact/blobs.js ===
// Metabälle mit 17 Bildern je Sekunde in Zellen von 4 × 4 Pixeln: 80 × 50 Felder, jedes eine Summe aus
// Tabellen. Zu jedem Ton liegen 16 gerasterte Muster bereit, deshalb wirken die Zellen feiner, als sie
// sind. Der Timer B lädt alle 16 Farben im Abstand von zwei Zeilen neu.

import { AtariMetaBlobs } from '../meta-blobs.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

export class ExactBlobs extends ExactPart {
    static frames = 3;

    createMotion() {
        return new AtariMetaBlobs({ cell: 4 });
    }

    build() {
        this.motion.field.fit(WIDTH, HEIGHT);
    }

    follow(state, metrics) {
        const { motion, pace } = this;
        if (pace.level > 0) motion.hit(state);
        motion.move(state, metrics, WIDTH, HEIGHT);
    }

    compute() {
        const { motion, st } = this;
        motion.addUp(WIDTH, HEIGHT);
        motion.paint(WIDTH, HEIGHT);
        st.picture.set(motion.field.cells);
    }

    raster() {
        const { motion, st } = this;
        motion.loadColors(HEIGHT);
        st.loadLines(motion.field.registers, { every: 2 });
        st.setColor(HEIGHT, 0, 0x000);
    }
}
