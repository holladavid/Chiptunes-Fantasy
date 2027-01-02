// === js/visuals/dse/atari/exact/silicon.js ===
// Der YM2149 aus seinen eigenen Registern, die man auf dem ST zurücklesen kann. Die Kurven der drei
// Oszilloskope entstehen mit 25 Bildern je Sekunde neu. Die Impulse auf den Leiterbahnen laufen mit 50,
// denn dafür lädt der Timer B nur andere Farben.

import { YmSiliconBg } from '../ym-silicon-bg.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

const HORIZON = 110;

export class ExactSilicon extends ExactPart {
    static frames = 2;
    static Motion = YmSiliconBg;

    build() {
        this.motion.prepare(WIDTH, HEIGHT);
    }

    follow(state, metrics) {
        this.motion.listen(metrics);
        this.motion.move(state, metrics);
    }

    compute() {
        const { motion, st } = this;
        motion.paintScene(WIDTH, HEIGHT, HORIZON);
        st.picture.set(motion.field.cells);
    }

    raster() {
        const { motion, st } = this;
        motion.loadColors(HEIGHT, HORIZON);
        st.loadLines(motion.field.registers);
        st.setColor(HEIGHT, 0, 0x000);
    }
}
