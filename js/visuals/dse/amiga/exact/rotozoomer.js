// === js/visuals/dse/amiga/exact/rotozoomer.js ===
// Drehzoomer mit 25 Bildern je Sekunde und Zellen von 4 × 4 Pixeln. Gerechnet werden 80 × 64 Zellen in
// 16 Farben, jede Zeile steht einmal im Speicher, der Copper zeigt sie viermal.
//
// In jeder vierten Zeile bleibt ihm Zeit, alle 15 Farben neu zu laden. So wandert ein Lichtband über das
// Bild, ohne dass sich ein Pixel ändert.

import { AmigaRotoZoomer, FINE_BITS, MARGIN, MASK, RAMP, SIZE, STEPS, TEXTURES, WINDOW } from '../rotozoomer.js';
import { lerp, once } from '../amiga-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const CELL = 4;
const COLUMNS = WIDTH / CELL;
const ROWS = HEIGHT / CELL;
const SHADES = 8;                      // je Werkstoff; Nummer 0 gibt es nicht, der dunkelste Ton fehlt dem ersten

// Dieselben Texturen, auf 16 Farben gebracht
const textures = TEXTURES.map((texture) => once(() => Uint8Array.from(texture(), (value) => {
    const shade = Math.min(SHADES - 1, ((value & (WINDOW - 1)) >> FINE_BITS) * SHADES / STEPS | 0);
    return value >= WINDOW ? SHADES + shade : Math.max(1, shade);
})));

export class ExactRotoZoomer extends ExactPart {
    static frames = 2;
    static Motion = AmigaRotoZoomer;

    constructor() {
        super();
        this.ocs.front = new Playfield(WIDTH, ROWS, 4);
    }

    compute() {
        const { ocs: { front: { pixels } }, motion, pace } = this;
        const { phase, travel, bend, lens } = motion;
        const zoom = lerp(0.62, 0.4 + 0.24 * Math.sin(phase * 1.1), 0.7) * (1 - 0.13 * pace.impulse) * 1.7;
        const driftX = travel + 26 * Math.sin(phase * 0.7);
        const driftY = travel * 0.6 + 26 * Math.cos(phase * 0.9);
        for (let row = 0; row < ROWS; row++) {
            const dy = row - ROWS / 2;
            const place = dy / ROWS;
            const angle = motion.angle + bend * 0.45 * Math.sin(place * 4.2 + phase * 2.3);
            const scale = zoom * (1 - lens * 0.42 * Math.cos(place * Math.PI));
            const texture = textures[(row * 7 % 16) / 16 < motion.textureShare ? motion.texture : motion.lastTexture]();
            const [stepU, stepV] = [Math.round(Math.cos(angle) * scale * 65536), Math.round(Math.sin(angle) * scale * 65536)];
            let u = Math.round((driftX - Math.sin(angle) * scale * dy) * 65536) - stepU * COLUMNS / 2;
            let v = Math.round((driftY + Math.cos(angle) * scale * dy) * 65536) - stepV * COLUMNS / 2;
            for (let column = 0, out = row * WIDTH; column < COLUMNS; column++, u += stepU, v += stepV, out += CELL) {
                pixels.fill(texture[((v >> 16) & MASK) * SIZE + ((u >> 16) & MASK)], out, out + CELL);
            }
        }
    }

    raster() {
        const { ocs, motion: { colors: { colors }, phase }, pace, voices } = this;
        const beam = 0.5 + 0.42 * Math.sin(phase * 1.7);
        for (let line = 0; line < HEIGHT; line++) {
            ocs.showFront(line, line >> 2);
            if (line % CELL !== 0) continue;
            const place = line / HEIGHT;
            const voice = voices[Math.min(3, Math.floor(place * 4))];
            const near = Math.max(0, 1 - Math.abs(place - beam) * 3.2);
            const lift = Math.round(5 * near * near + 4 * voice + 3 * pace.impulse - 22 * (place - 0.5) ** 2 - 1);
            for (let number = 1; number < 2 * SHADES; number++) {
                const step = MARGIN + Math.round((number & (SHADES - 1)) / (SHADES - 1) * (STEPS - 1)) + lift;
                ocs.setColor(line, number, colors[(number >= SHADES ? RAMP : 0) + Math.max(0, Math.min(RAMP - 1, step))]);
            }
        }
        for (const line of [-TOP, HEIGHT]) ocs.setColor(line, 0, colors[2]);
    }
}
