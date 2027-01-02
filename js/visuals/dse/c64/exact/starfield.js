// === js/visuals/dse/c64/exact/starfield.js ===
// 72 Sterne in Hires, ein Pixel groß, ganz nah zwei mal zwei. Jeder wird gelöscht, gerechnet und neu
// gesetzt, das passt in ein Bild. Die Farbe gehört dem Feld von 8 × 8 Pixeln, in dem der Stern steht.

import { createXorshift32 } from '../../../utils/hardware-constraints.js';
import { approach, lerp } from '../../demo-kit.js';
import { ExactPart } from './exact-part.js';
import { BITMAP, COLUMNS, HEIGHT, WIDTH } from './vic-screen.js';

const STARS = 72;
const FAR = 8;
const COLORS = [1, 1, 1, 15, 15, 12, 12, 11];   // von nah nach fern

export class ExactStarfield extends ExactPart {
    static frames = 1;

    constructor() {
        super();
        this.vic.modes.fill(BITMAP);
        this.random = createXorshift32(0x53544152).float; // 'STAR'
        this.stars = Array.from({ length: STARS }, () => ({ angle: 0, radius: 0, z: 0, at: -1, below: -1, voice: 0 }));
        this.stars.forEach((star, i) => {
            this.launch(star, i);
            star.z = 0.6 + this.random() * (FAR - 0.6);
        });
        this.speed = 1.5;
        this.turn = 0;
        this.spin = 0;
        this.isSpinning = false;
    }

    launch(star, number) {
        star.angle = this.random() * 2 * Math.PI;
        star.radius = 50 + 290 * this.random() ** 1.3;
        star.z = FAR;
        star.voice = number % 3;
    }

    compute(dt) {
        const { vic, pace } = this;
        if (this.isEvery(8)) this.isSpinning = !this.isSpinning;
        const calm = pace.state === 'afterglow' ? 0.3 : 1;
        this.speed += (lerp(1.6, 5, pace.tension) * calm * (1 + 1.4 * pace.impulse) - this.speed) * approach(0.12, dt);
        this.spin += ((this.isSpinning ? 0.9 : 0.05) * calm - this.spin) * approach(0.8, dt);
        this.turn += this.spin * dt;
        for (const star of this.stars) {
            if (star.at >= 0) vic.bitmap[star.at] = 0;
            if (star.below >= 0) vic.bitmap[star.below] = 0;
        }
        this.stars.forEach((star, number) => {
            star.z -= this.speed * dt * (0.8 + 0.5 * this.voices[star.voice]);
            if (star.z < 0.5) this.launch(star, number);
            const angle = star.angle + this.turn;
            const x = Math.floor(WIDTH / 2 + Math.cos(angle) * star.radius * 1.3 / star.z);
            const y = Math.floor(HEIGHT / 2 + Math.sin(angle) * star.radius / star.z);
            star.at = -1;
            star.below = -1;
            if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) {
                this.launch(star, number);
                return;
            }
            const cell = (y >> 3) * COLUMNS + (x >> 3);
            star.at = cell * 8 + (y & 7);
            const isNear = star.z < 2.6;
            const bits = (isNear ? 192 : 128) >> (x & 7);
            vic.bitmap[star.at] |= bits;
            if (isNear && (y & 7) < 7) {
                star.below = star.at + 1;
                vic.bitmap[star.below] |= bits;
            }
            vic.screen[cell] = COLORS[Math.floor(star.z)] << 4;
        });
    }
}
