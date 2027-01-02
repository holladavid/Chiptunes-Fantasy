// === js/visuals/dse/atari/exact/julia.js ===
// Julia-Mengen als Film. Ein Bild zu rechnen dauert auf dem ST drei Sekunden, deshalb liegen 200 Stück
// fertig im Speicher, 160 × 100 Zellen in 16 Farben. Jede Menge ist punktsymmetrisch, es reicht also die
// obere Hälfte: 4 000 Bytes je Bild, zusammen knapp 800 KB. Am Ende läuft der Film rückwärts.
//
// Der Film hat 25 Bilder je Sekunde, der Farbkreis dreht sich mit 50. Hier entsteht jedes Bild, wenn es
// zum ersten Mal gebraucht wird.

import { AtariJuliaCycler } from '../julia-cycler.js';
import { BAYER } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

const FILM = 200;
const COLUMNS = WIDTH / 2;
const ROWS = HEIGHT / 2;
const START = 0.62;                    // Abschnitt der Rundreise, den der Film zeigt
const SPAN = 0.17;
const film = new Array(FILM);

// Obere Hälfte eines Bildes, ein Register je Zelle
function shoot(number, motion) {
    motion.journey = START + number / FILM * SPAN;
    motion.calculate(WIDTH, HEIGHT);
    const { lower, upper, shares } = motion;
    return Uint8Array.from({ length: COLUMNS * ROWS / 2 }, (_, cell) => (
        shares[cell] + BAYER[(Math.floor(cell / COLUMNS) & 3) * 4 + (cell % COLUMNS & 3)] >= 1 ? upper[cell] : lower[cell]
    ));
}

export class ExactJulia extends ExactPart {
    static frames = 2;
    static Motion = AtariJuliaCycler;

    constructor() {
        super();
        this.reel = 0;                 // Stelle im Film, hin und zurück
        this.camera = new AtariJuliaCycler();
    }

    build() {
        const cells = COLUMNS * ROWS;
        this.motion.field.fit(WIDTH, HEIGHT);
        Object.assign(this.camera, { lower: new Uint8Array(cells), upper: new Uint8Array(cells), shares: new Float32Array(cells) });
    }

    compute(dt) {
        const { pace, motion, st: { picture } } = this;
        this.reel = (this.reel + dt * 25 * Math.min(1.6, motion.speed * (1 + 1.6 * pace.impulse))) % (2 * FILM - 2);
        const number = this.reel < FILM ? Math.floor(this.reel) : 2 * FILM - 2 - Math.floor(this.reel);
        const cells = film[number] ??= shoot(number, this.camera);
        for (let row = 0; row < ROWS / 2; row++) {
            for (let column = 0; column < COLUMNS; column++) {
                const register = cells[row * COLUMNS + column];
                // Jede Zelle steht vierfach, und das Ganze noch einmal auf dem Kopf.
                const at = row * 2 * WIDTH + column * 2;
                const end = WIDTH * HEIGHT - 1 - at;
                picture[at] = picture[at + 1] = picture[at + WIDTH] = picture[at + WIDTH + 1] = register;
                picture[end] = picture[end - 1] = picture[end - WIDTH] = picture[end - WIDTH - 1] = register;
            }
        }
    }

    raster() {
        const { motion, st } = this;
        motion.loadColors(HEIGHT);
        st.loadLines(motion.field.registers);
        st.setColor(HEIGHT, 0, 0x000);
    }
}
