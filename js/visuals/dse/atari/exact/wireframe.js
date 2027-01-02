// === js/visuals/dse/atari/exact/wireframe.js ===
// Drahtgitter mit 25 Bildern je Sekunde: 120 Kanten, im Climax dazu die 24 des inneren Körpers. Der Draht
// ist überall einen Pixel dick, für mehr reicht die Zeit nicht. Gezogen wird in ein zweites Bild,
// angezeigt wird immer das fertige. Zwei Rasterbalken im Rahmen hören auf die Stimmen.

import { WireframeMorph } from '../wireframe-morph.js';
import { dim, lineColor } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT } from './shifter-screen.js';

export class ExactWireframe extends ExactPart {
    static frames = 2;

    createMotion() {
        return new WireframeMorph({ doubledFrom: Infinity });
    }

    compute() {
        this.paintFigure();
    }

    raster() {
        const { motion: { colors: { colors } }, pace, voices } = this;
        const half = colors.length / 2;
        this.loadFigure(colors);
        const glow = [0x000, 0x001, dim(colors[2], 0.6 + 0.3 * pace.impulse), 0x001, 0x000];
        this.paintBackdrop(glow);
        this.paintBar(-9, voices[0], colors[2], colors[4]);
        this.paintBar(HEIGHT + 8, voices[2], colors[half + 2], colors[half + 4]);
    }

    paintBar(center, level, dark, bright) {
        const size = 3 + 7 * level;
        for (let line = Math.ceil(center - size); line < center + size; line++) {
            this.st.setColor(line, 0, lineColor([0x001, dark, bright, 0x777], 1 - Math.abs(line - center) / size, line));
        }
        this.st.setColor(Math.ceil(center + size), 0, 0x001);
    }
}
