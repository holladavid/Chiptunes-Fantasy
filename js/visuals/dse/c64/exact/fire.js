// === js/visuals/dse/c64/exact/fire.js ===
// Feuer aus Zeichen: 40 × 21 Felder. Jedes nimmt den Mittelwert von vier Nachbarn unter ihm und
// verliert etwas Hitze. Ein Schritt samt Umsetzung in Zeichen braucht zwei Bildzeiten.

import { createXorshift32 } from '../../../utils/hardware-constraints.js';
import { approach, clamp01, lerp } from '../../demo-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, MULTITEXT, ROWS, gradientCharset } from './vic-screen.js';

const WORLDS = [[0, 2, 8, 7], [0, 6, 14, 3], [0, 4, 10, 7], [0, 5, 13, 7]];
const FIRST_ROW = ROWS - 21;
const FUEL_ROWS = 2;              // liegen unter dem Bildrand

// Hitze zu Zeichen. Die Kurve schneidet den Rauch weg, damit klare Zungen stehen bleiben.
const FLAME = Uint8Array.from({ length: 256 }, (_, heat) => 255 * clamp01((heat - 34) / 168) ** 0.9);

export class ExactFire extends ExactPart {
    static frames = 2;

    constructor() {
        super();
        this.vic.modes.fill(MULTITEXT);
        this.vic.charset = gradientCharset(false);
        this.random = createXorshift32(0x46495245).float; // 'FIRE'
        this.heat = new Uint8Array(COLUMNS * (ROWS + FUEL_ROWS));
        this.embers = new Float32Array(COLUMNS).fill(0.5); // Glut je Spalte, glimmt auf und ab
        this.world = 0;
        this.power = 0.3;
        this.burst = 0;
        this.burstPlace = 20;
    }

    compute(dt) {
        const { heat, random, voices, pace, vic } = this;
        if (this.isEvery(8)) this.world = (this.world + 1) % WORLDS.length;
        if (this.hit > 0) {
            this.burst = this.hit / 3;
            this.burstPlace = 4 + random() * 32;
        }
        this.burst *= Math.exp(-dt / 0.16);
        const calm = pace.state === 'afterglow' ? 0.5 : 1;
        this.power += (lerp(0.66, 1, pace.tension) * calm * pace.visibility - this.power) * approach(0.25, dt);

        for (let x = 0; x < COLUMNS; x++) {
            const place = x / (COLUMNS - 1) * 2;
            const voice = Math.min(1, Math.floor(place));
            const level = lerp(voices[voice], voices[voice + 1], place - voice);
            const near = Math.max(0, 1 - Math.abs(x - this.burstPlace) / 5) * this.burst;
            this.embers[x] = clamp01(this.embers[x] + (random() - 0.5) * 0.7);
            const glow = (this.embers[x] + this.embers[Math.max(0, x - 1)] + this.embers[Math.min(COLUMNS - 1, x + 1)]) / 3;
            const fuel = clamp01((0.6 + 0.7 * level) * (glow > 0.42 ? 1 : 0.25) + near) * this.power;
            for (let row = ROWS; row < ROWS + FUEL_ROWS; row++) heat[row * COLUMNS + x] = 255 * fuel;
        }
        const cooling = 5 + 14 * (1 - this.power);
        for (let row = FIRST_ROW; row < ROWS; row++) {
            for (let x = 0; x < COLUMNS; x++) {
                const below = (row + 1) * COLUMNS + x;
                const sum = heat[below - (x > 0 ? 1 : 0)] + heat[below] + heat[below + (x < COLUMNS - 1 ? 1 : 0)] + heat[Math.min(below + COLUMNS, heat.length - 1)];
                heat[row * COLUMNS + x] = Math.max(0, sum / 4 - cooling * (random() < 0.5 ? 0.4 : 1.6));
            }
        }
        for (let cell = FIRST_ROW * COLUMNS; cell < ROWS * COLUMNS; cell++) vic.screen[cell] = FLAME[heat[cell]];
    }

    raster() {
        const { vic, pace } = this;
        const [background, first, second, third] = WORLDS[pace.state === 'afterglow' ? 1 : this.world];
        vic.fillRegister(vic.background, background);
        vic.fillRegister(vic.multi1, first);
        vic.fillRegister(vic.multi2, second);
        if (vic.color[0] !== third) vic.color.fill(third);
    }
}
