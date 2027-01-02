// === js/visuals/dse/atari/exact/pond.js ===
// Teich mit 17 Bildern je Sekunde. Das Wasser besteht aus 64 × 28 Feldern, jedes richtet sich nach seinen
// vier Nachbarn, das sind nur Additionen und ein Schiebebefehl. Gezeigt wird es in Zellen von 4 × 2
// Pixeln mit fertigen Rastermustern.
//
// Ufer, Schilf und Mond stehen still, den Abendhimmel färbt der Timer B.

import { AtariPondRipples } from '../pond-ripples.js';
import { dim, hash, lineColor, mix, noiseField } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, TOP, WIDTH } from './shifter-screen.js';

const HORIZON = 110;
const MOON_Y = 48;
const RADIUS = 17;
const [MOON, CRATER, WOOD, REED, STAR] = [1, 2, 3, 4, 5];

export class ExactPond extends ExactPart {
    static frames = 3;

    createMotion() {
        return new AtariPondRipples({ columns: 64, rows: 28, stepSeconds: 0.04, cell: [4, 2] });
    }

    build() {
        const { picture } = this.st;
        const plot = (x, y, number) => {
            if (x >= 0 && x < WIDTH && y >= 0 && y < HORIZON) picture[y * WIDTH + x] = number;
        };
        for (let star = 0; star < 46; star++) plot(Math.floor(hash(star * 3) * WIDTH), Math.floor(hash(star * 3 + 1) ** 1.3 * 78), STAR);
        for (let y = -RADIUS; y <= RADIUS; y++) {
            for (let x = -RADIUS; x <= RADIUS; x++) {
                if (x * x + y * y > RADIUS * RADIUS) continue;
                const isCrater = [[-6, -5, 5], [5, 2, 6], [-3, 8, 4], [7, -9, 3]].some(([cx, cy, size]) => (x - cx) ** 2 + (y - cy) ** 2 < size * size);
                plot(WIDTH / 2 + x, MOON_Y + y, isCrater ? CRATER : MOON);
            }
        }
        // Waldrand gegenüber, davor an beiden Seiten Schilf
        const rough = noiseField(60, 1, 21);
        for (let x = 0; x < WIDTH; x++) {
            const tall = 7 + Math.round(9 * rough(x / 15, 0) + 5 * hash(x >> 1) * rough(x / 5 + 11, 0));
            for (let y = HORIZON - tall; y < HORIZON; y++) plot(x, y, WOOD);
        }
        for (let reed = 0; reed < 64; reed++) {
            const side = reed & 1;
            const foot = Math.round(hash(reed * 5) ** 1.5 * 62);
            const lean = (hash(reed * 5 + 1) - 0.3) * 12;
            const tall = 26 + Math.round(40 * hash(reed * 5 + 2) * (1 - foot / 80));
            for (let i = 0; i < tall; i++) {
                const x = Math.round(foot + lean * (i / tall) ** 2);
                const isHead = reed % 4 < 2 && i > tall - 11 && i < tall - 2;
                for (let wide = 0; wide < (isHead ? 3 : 1); wide++) plot(side ? WIDTH - 1 - x - wide : x + wide, HORIZON - 1 - i, REED);
            }
        }
        this.motion.field.fit(WIDTH, HEIGHT, HORIZON);
    }

    compute() {
        const { motion, motion: { field }, st } = this;
        for (let row = 0; row < field.rows; row++) motion.paintLine(row, WIDTH, HEIGHT);
        motion.paintLilies(WIDTH, HEIGHT);
        st.picture.set(field.cells, HORIZON * WIDTH);
    }

    raster() {
        const { st, motion: { field, colors: { colors } }, pace, time } = this;
        const [far, light] = colors;
        const sky = [0x000, dim(far, 0.7), mix(far, light, 0.25), mix(far, light, 0.7)];
        st.colors[MOON] = mix(0x777, light, 0.15);
        st.colors[CRATER] = mix(0x777, light, 0.55);
        st.colors[WOOD] = dim(colors[5], 0.5);
        st.colors[REED] = 0x000;
        st.colors[STAR] = mix(light, 0x777, 0.3 + 0.3 * Math.sin(time * 2));
        for (let line = -TOP; line < HORIZON; line++) {
            const glow = Math.max(0, 1 - Math.abs(line - MOON_Y) / 46) ** 2;
            st.setColor(line, 0, mix(lineColor(sky, (line + TOP) / (HORIZON + TOP), line), light, (0.14 + 0.1 * pace.impulse) * glow));
        }
        st.loadLines(field.registers, { top: HORIZON, every: 2 });
    }
}
