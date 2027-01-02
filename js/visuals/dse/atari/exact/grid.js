// === js/visuals/dse/atari/exact/grid.js ===
// Gitterflug mit 50 Bildern je Sekunde. Im Bildspeicher stehen nur die Spalten, und die liegen in 16
// Lagen bereit. Kacheln, Querlinien und die ganze Fahrt macht der Timer B: Er lädt in jeder Zeile alle
// 16 Farben neu. In Kurven kopiert der Prozessor Zeilen aus einer anderen Lage.
//
// Darüber steht ein Bild, das sich nie ändert. Die Streifen der Sonne wandern als Farbe.

import { AtariLaserGrid, FLOOR_FAR, HAZE, VOICE } from '../laser-grid.js';
import { dim, hash, lineColor, mix, noiseField } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, TOP, WIDTH } from './shifter-screen.js';

const HORIZON = 110;
const SUN_X = WIDTH / 2;
const SUN_Y = 74;
const RADIUS = 46;
const [SUN, HILL, RIDGE, STAR, GLIMMER] = [1, 2, 3, 4, 5];

export class ExactGrid extends ExactPart {
    static Motion = AtariLaserGrid;

    build() {
        const { picture } = this.st;
        for (let star = 0; star < 70; star++) picture[Math.floor(hash(star * 3) ** 1.3 * 92) * WIDTH + Math.floor(hash(star * 3 + 1) * WIDTH)] = star % 3 === 0 ? STAR : GLIMMER;
        for (let y = SUN_Y - RADIUS; y < HORIZON; y++) {
            const half = Math.round(Math.sqrt(Math.max(0, RADIUS * RADIUS - (y + 0.5 - SUN_Y) ** 2)));
            picture.fill(SUN, y * WIDTH + SUN_X - half, y * WIDTH + SUN_X + half);
        }
        const rough = noiseField(40, 1, 9);
        for (let x = 0; x < WIDTH; x++) {
            const out = Math.max(0, Math.abs(x - SUN_X) / WIDTH - 0.07);
            const tall = Math.round(Math.min(1, out * 4.5) * (10 + 26 * rough(x / 22, 0) + 8 * rough(x / 7 + 20, 0)));
            for (let y = HORIZON - tall; y < HORIZON; y++) picture[y * WIDTH + x] = y - HORIZON + tall < 1 ? RIDGE : HILL;
        }
        this.motion.field.fit(WIDTH, HEIGHT, HORIZON);
    }

    compute() {
        const { motion, motion: { field }, st } = this;
        for (let row = 0; row < field.rows; row++) motion.paintColumns(row, (row + 0.5) / field.rows, WIDTH, HEIGHT);
        motion.paintBeams(WIDTH, HEIGHT);
        st.picture.set(field.cells, HORIZON * WIDTH);
    }

    raster() {
        const { motion, motion: { field, colors: { colors } }, st, pace, voices } = this;
        const haze = colors[HAZE];
        const sky = [0x000, 0x001, dim(colors[FLOOR_FAR], 0.9), mix(colors[FLOOR_FAR], haze, 0.55)];
        const disc = [mix(0x775, haze, 0.15), 0x762, mix(0x741, haze, 0.3), mix(haze, colors[VOICE], 0.5)];
        st.colors[HILL] = dim(colors[FLOOR_FAR], 0.45);
        st.colors[RIDGE] = mix(colors[FLOOR_FAR], haze, 0.6 + 0.3 * pace.impulse);
        st.colors[STAR] = mix(0x777, sky[2], 0.3 * voices[2]);
        st.colors[GLIMMER] = mix(0x445, 0x112, 0.5 + 0.4 * Math.sin(this.time * 2));
        for (let line = -TOP; line < HORIZON; line++) {
            const back = lineColor(sky, (line + TOP) / (HORIZON + TOP), line);
            st.setColor(line, 0, back);
            if (line < SUN_Y - RADIUS) continue;
            const below = (line - SUN_Y) / RADIUS;
            const slit = (line - this.time * 2.5) / 8;
            const isSlit = below > -0.1 && slit - Math.floor(slit) < 0.18 + 0.32 * (below + 0.1);
            st.setColor(line, SUN, isSlit ? back : lineColor(disc, (line - SUN_Y + RADIUS) / (2 * RADIUS), line));
        }
        for (let row = 0; row < field.rows; row++) motion.loadLine(row, (row + 0.5) / field.rows);
        st.loadLines(field.registers, { top: HORIZON });
    }
}
