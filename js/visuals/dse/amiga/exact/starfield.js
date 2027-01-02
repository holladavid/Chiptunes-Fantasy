// === js/visuals/dse/amiga/exact/starfield.js ===
// 180 Sterne in 50 Bildern je Sekunde. Die Schweife kosten nichts: Jedes Bild zeichnet nur in eine von
// drei Bitplanes, die anderen beiden zeigen noch die Sterne von eben, und ihre Farben sind dunkler. Der
// Copper tauscht dafür drei Zeiger.

import { approach, copperColor, hash, lerp, mix } from '../amiga-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const STARS = 180;
const TRAIL = 3;
const FAR = 9;
const NEBULAS = [[0x000, 0x002, 0x104, 0x215, 0x102, 0x000], [0x000, 0x012, 0x024, 0x126, 0x012, 0x000], [0x000, 0x200, 0x302, 0x314, 0x101, 0x000]];
const TINTS = [0xcef, 0xffc, 0xfcd, 0xcfe];      // ein Farbton je Stimme

export class ExactStarfield extends ExactPart {
    constructor() {
        super();
        const { ocs } = this;
        ocs.front = new Playfield(WIDTH, HEIGHT, 5);
        this.born = 0;
        this.stars = Array.from({ length: STARS }, (_, number) => {
            const star = { angle: 0, radius: 0, z: 0, voice: number & 3, places: new Int32Array(TRAIL).fill(-1) };
            this.launch(star);
            star.z = 0.6 + hash(number + 900) * (FAR - 0.6);
            return star;
        });
        this.speed = 1.5;
        this.turn = 0;
        this.spin = 0;
        this.isSpinning = false;
        this.nebula = 0;
        this.nebulaShare = 1;
    }

    launch(star) {
        const seed = this.born++ * 3;
        star.angle = hash(seed) * 2 * Math.PI;
        star.radius = 40 + 420 * hash(seed + 1) ** 1.3;
        star.z = FAR;
    }

    compute(dt) {
        const { pace, ocs: { front: { pixels } } } = this;
        if (this.isEvery(8)) this.isSpinning = !this.isSpinning;
        if (this.isEvery(16)) {
            this.nebula = (this.nebula + 1) % NEBULAS.length;
            this.nebulaShare = 0;
        }
        this.nebulaShare = Math.min(1, this.nebulaShare + dt / 1.5);
        const calm = pace.state === 'afterglow' ? 0.3 : 1;
        this.speed += (lerp(1.5, 6, pace.tension) * calm * (1 + 1.6 * pace.impulse) - this.speed) * approach(0.12, dt);
        this.spin += ((this.isSpinning ? 0.8 : 0.04) * calm - this.spin) * approach(0.8, dt);
        this.turn += this.spin * dt;

        for (const { places } of this.stars) for (const at of places) if (at >= 0) pixels[at] = pixels[at + 1] = 0;
        for (const star of this.stars) this.fly(star, dt);
        // Von der ältesten Plane zur neuesten, damit der frische Punkt oben liegt
        for (let age = TRAIL - 1; age >= 0; age--) {
            for (const { places, z, voice } of this.stars) {
                if (places[age] < 0 || (age > 0 && z >= 4.5)) continue;
                const number = this.numberOf(z, voice, age);
                pixels[places[age]] = number;
                if (z < 3) pixels[places[age] + 1] = number; // nahe Sterne sind zwei Pixel breit
            }
        }
    }

    fly(star, dt) {
        const { places } = star;
        places.copyWithin(1, 0);
        star.z -= this.speed * dt * (0.75 + 0.6 * this.voices[star.voice]);
        const angle = star.angle + this.turn;
        const x = Math.floor(WIDTH / 2 + Math.cos(angle) * star.radius * 1.2 / star.z);
        const y = Math.floor(HEIGHT / 2 + Math.sin(angle) * star.radius / star.z);
        const isGone = star.z < 0.5 || x < 0 || y < 0 || x >= WIDTH - 1 || y >= HEIGHT;
        places[0] = isGone ? -1 : y * WIDTH + x;
        if (isGone) this.launch(star);
    }

    // Nah: je Stimme ein Ton in drei Altersstufen. Fern: drei Graustufen.
    numberOf(z, voice, age) {
        if (z < 4.5) return 1 + voice * TRAIL + age;
        return 13 + Math.min(2, Math.floor((z - 4.5) / 1.5));
    }

    raster() {
        const { ocs, pace, voices, nebula, nebulaShare } = this;
        for (let voice = 0; voice < 4; voice++) {
            for (let age = 0; age < TRAIL; age++) ocs.colors[1 + voice * TRAIL + age] = mix(0x114, TINTS[voice], [1, 0.55, 0.28][age] * (0.75 + 0.25 * voices[voice]));
        }
        ocs.colors.set([0xaab, 0x778, 0x445], 13);
        const before = NEBULAS[(nebula + NEBULAS.length - 1) % NEBULAS.length];
        const light = 0.7 + 0.5 * pace.impulse;
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const place = line / HEIGHT + 0.05 * Math.sin(this.time * 0.4);
            ocs.setColor(line, 0, copperColor(line / HEIGHT < nebulaShare ? NEBULAS[nebula] : before, place, line, Math.min(1.2, light)));
        }
    }
}
