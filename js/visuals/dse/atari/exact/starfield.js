// === js/visuals/dse/atari/exact/starfield.js ===
// 120 Sterne mit 50 Bildern je Sekunde. Der Prozessor löscht jeden, rechnet ihn aus und setzt ihn neu,
// das füllt eine Bildzeit zur Hälfte. Je Stimme gibt es einen Farbton in vier Helligkeiten. Dahinter
// liegt ein Nebel aus Rasterfarben.

import { LadderWipe, approach, hash, lerp, lineColor, mix } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, LINES, TOP, WIDTH } from './shifter-screen.js';

const STARS = 120;
const FAR = 8;
const TONES = 4;
const TINTS = [0x467, 0x775, 0x757];
const NEBULAS = [[0x000, 0x001, 0x102, 0x203, 0x101, 0x000], [0x000, 0x001, 0x012, 0x023, 0x011, 0x000], [0x000, 0x100, 0x201, 0x301, 0x101, 0x000]];

export class ExactStarfield extends ExactPart {
    constructor() {
        super();
        this.born = 0;
        this.stars = Array.from({ length: STARS }, (_, number) => {
            const star = { angle: 0, radius: 0, z: 0, voice: number % 3, at: -1, isWide: false };
            this.launch(star);
            star.z = 0.6 + hash(number + 900) * (FAR - 0.6);
            return star;
        });
        this.nebulas = new LadderWipe(NEBULAS);
        this.speed = 1.5;
        this.turn = 0;
        this.spin = 0;
        this.isSpinning = false;
    }

    launch(star) {
        const seed = this.born++ * 3;
        star.angle = hash(seed) * 2 * Math.PI;
        star.radius = 40 + 330 * hash(seed + 1) ** 1.3;
        star.z = FAR;
    }

    compute(dt) {
        const { pace, st: { picture }, nebulas } = this;
        if (this.isEvery(8)) this.isSpinning = !this.isSpinning;
        if (this.isEvery(16)) nebulas.go(nebulas.next + 1);
        nebulas.follow(pace, nebulas.next);
        const calm = pace.state === 'afterglow' ? 0.3 : 1;
        this.speed += (lerp(1.5, 5, pace.tension) * calm * (1 + 1.5 * pace.impulse) - this.speed) * approach(0.12, dt);
        this.spin += ((this.isSpinning ? 0.9 : 0.04) * calm - this.spin) * approach(0.8, dt);
        this.turn += this.spin * dt;
        for (const { at } of this.stars) if (at >= 0) picture[at] = picture[at + 1] = 0;
        for (const star of this.stars) {
            this.fly(star, dt);
            if (star.at < 0) continue;
            const number = 1 + star.voice * TONES + Math.max(0, TONES - 1 - Math.floor(star.z / 2));
            picture[star.at] = number;
            if (star.z < 2) picture[star.at + 1] = number; // nahe Sterne sind zwei Pixel breit
        }
    }

    fly(star, dt) {
        star.z -= this.speed * dt * (0.75 + 0.6 * this.voices[star.voice]);
        const angle = star.angle + this.turn;
        const x = Math.floor(WIDTH / 2 + Math.cos(angle) * star.radius * 1.3 / star.z);
        const y = Math.floor(HEIGHT / 2 + Math.sin(angle) * star.radius / star.z);
        const isGone = star.z < 0.5 || x < 0 || y < 0 || x >= WIDTH - 1 || y >= HEIGHT;
        star.at = isGone ? -1 : y * WIDTH + x;
        if (isGone) this.launch(star);
    }

    raster() {
        const { st, pace, voices, nebulas } = this;
        for (let voice = 0; voice < 3; voice++) {
            for (let tone = 0; tone < TONES; tone++) st.colors[1 + voice * TONES + tone] = mix(0x112, TINTS[voice], [0.3, 0.5, 0.8, 1][tone] * (0.75 + 0.25 * voices[voice]));
        }
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const place = (line + TOP) / LINES;
            st.setColor(line, 0, lineColor(nebulas.at(place), place + 0.05 * Math.sin(this.time * 0.4), line, Math.min(1.4, 0.8 + 0.6 * pace.impulse)));
        }
    }
}
