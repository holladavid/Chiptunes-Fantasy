// === js/visuals/dse/atari/exact/exact-part.js ===
// Gerüst der Exact-Effekte für den Atari ST: schreibt in ein Modell von Shifter und Timer B.
//
// Die Show malt auf dem ST schon mit 16 Registern je Zeile. Die meisten Exact-Parts übernehmen deshalb
// Bewegung und Malerei von dort. Dazu kommt, was die Show nicht kennt: 320 Pixel Breite, die echte
// Bildrate, gröbere Zellen und ein eigener Hintergrund.

import { TimedPart } from '../../timed-part.js';
import { lineColor } from '../atari-kit.js';
import { HEIGHT, ShifterScreen, TOP, WIDTH } from './shifter-screen.js';

export class ExactPart extends TimedPart {
    static frame = [WIDTH, HEIGHT];
    static Motion = null;           // Klasse der großen Fassung

    constructor() {
        super(new ShifterScreen(), 3);
        this.st = this.screen;
        this.motion = this.createMotion();
        if (this.motion) this.motion.pace = this.pace;
    }

    createMotion() {
        const { Motion } = this.constructor;
        return Motion && new Motion();
    }

    follow(state, metrics) {
        const { motion, pace } = this;
        if (!motion) return;
        if (pace.level > 0) motion.hit?.(state);
        motion.move(state, metrics);
    }

    // Malt eine Figur der großen Fassung auf leeren Grund.
    paintFigure() {
        const { motion: { field }, motion, st } = this;
        field.fit(WIDTH, HEIGHT);
        field.wipe();
        motion.paint(WIDTH, HEIGHT);
        st.picture.set(field.cells);
    }

    // Verlauf in Register 0, auch im Rahmen. Umgefärbt wird jede zweite Zeile, das spart Zeit zum Rechnen.
    paintBackdrop(stops, from = -TOP, to = HEIGHT + TOP, light = 1) {
        for (let line = from; line < to; line += 2) this.st.setColor(line, 0, lineColor(stops, (line - from) / (to - from), line >> 1, light));
    }

    // Farben einer Figur, oben eine Hälfte der Liste, unten die andere; umgefärbt wird alle acht Zeilen.
    loadFigure(colors) {
        const count = colors.length / 2;
        for (let line = 0; line < HEIGHT; line += 8) {
            for (let i = 0; i < count; i++) this.st.setColor(line, 1 + i, lineColor([colors[i], colors[count + i]], line / HEIGHT, line >> 3));
        }
    }
}
