// === js/visuals/dse/amiga/exact/bars.js ===
// Copperbars: kein Bildspeicher, nur das Farbregister 0. Der Copper setzt es in jeder Zeile neu, aus
// 4096 Farben, deshalb sind die Balken rund und nicht gestreift. Acht kreisen auf einer Walze, je zwei
// gehören einer von Paulas Stimmen.
//
// Die beiden Lichtbänder oben und unten wechseln die Farbe mitten in der Zeile, alle acht Pixel.

import { LadderWipe, ORDER, approach, dim, lerp, mix, ramp, rgb } from '../amiga-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, LINES, TOP } from './ocs-screen.js';

const BARS = 8;
const STEPS = 24;                  // Farben vom Rand zur Mitte eines Balkens
const STRIPE_CELLS = 48;
const STRIPES = [18, HEIGHT - 22]; // erste Zeile der Lichtbänder
const WORLDS = [
    [[0x013, 0x07c, 0x9ef, 0xfff], [0x300, 0xd22, 0xfa8, 0xfff], [0x210, 0xe90, 0xfe8, 0xfff], [0x021, 0x1b5, 0xafc, 0xfff]],
    [[0x103, 0x73e, 0xcbf, 0xfff], [0x302, 0xe29, 0xfac, 0xfff], [0x014, 0x29e, 0xaef, 0xfff], [0x310, 0xf73, 0xfda, 0xfff]],
    [[0x200, 0xc42, 0xfb7, 0xfff], [0x310, 0xfa1, 0xfe9, 0xfff], [0x201, 0xb38, 0xfad, 0xfff], [0x112, 0x77b, 0xdde, 0xfff]],
    [[0x001, 0x136, 0x48b, 0x8bd], [0x001, 0x225, 0x66a, 0xaac], [0x001, 0x136, 0x48b, 0x8bd], [0x001, 0x225, 0x66a, 0xaac]]
].map((bars) => bars.map((stops) => ramp(stops, STEPS)));
const NIGHT = 3;

export class ExactBars extends ExactPart {
    constructor() {
        super();
        this.lines = new Uint16Array(LINES);
        this.order = Array.from({ length: BARS }, (_, bar) => bar);
        this.ladders = new LadderWipe(WORLDS);
        this.phase = 0;
        this.speed = 1;
        this.spread = 0.6;
        this.pattern = 0;
        this.flash = 0;
        this.run = 0;
    }

    compute(dt) {
        const { pace, order, lines, ladders } = this;
        if (this.isEvery(8)) ladders.go((ladders.next + 1) % NIGHT);
        if (this.isEvery(16)) this.pattern = (this.pattern + 1) % 3;
        if (this.hit > 0 && this.flash < 0.15) this.flash = this.hit / 3; // schnelle Schläge flackern sonst
        ladders.follow(pace, NIGHT);
        this.flash *= Math.exp(-dt / 0.18);
        const calm = pace.state === 'afterglow' ? 0.35 : 1;
        this.speed += (lerp(0.8, 1.2, pace.tension) * calm - this.speed) * approach(0.3, dt);
        this.spread += ([0.6, 0.36, Math.PI / 4][this.pattern] - this.spread) * approach(0.5, dt);
        this.phase += dt * this.speed;
        this.run += dt * lerp(8, 22, pace.tension) * calm;

        lines.fill(0);
        const angleOf = (bar) => this.phase + bar * this.spread;
        order.sort((a, b) => Math.cos(angleOf(a)) - Math.cos(angleOf(b)));
        for (const bar of order) this.addBar(bar, angleOf(bar));
    }

    addBar(bar, angle) {
        const { lines, flash, ladders, voices } = this;
        const voice = ORDER[bar & 3];
        const near = 0.5 + 0.5 * Math.cos(angle);                   // 1 = vorn
        const half = 7 + 6 * near + 10 * voices[voice] + 3 * flash;
        const center = HEIGHT / 2 + (82 + 6 * flash) * Math.sin(angle);
        const colors = ladders.at((center + TOP) / LINES)[bar & 3];
        for (let line = Math.ceil(center - half); line < center + half; line++) {
            const at = line + TOP;
            if (at < 0 || at >= LINES) continue;
            const inside = 1 - Math.min(1, Math.abs(line + 0.5 - center) / half);
            lines[at] = dim(colors[Math.min(STEPS - 1, Math.floor(inside * STEPS))], 0.5 + 0.5 * near);
        }
    }

    raster() {
        const { ocs, lines, pace, ladders } = this;
        for (let at = 0; at < LINES; at++) ocs.setColor(at - TOP, 0, lines[at]);
        for (const [band, first] of STRIPES.entries()) {
            const sign = band === 0 ? 1 : -1;
            const colors = Uint16Array.from({ length: STRIPE_CELLS }, (_, cell) => {
                const place = (((cell * sign - this.run) / 12) % 4 + 4) % 4;
                const bar = Math.floor(place);
                const light = Math.sin((place - bar) * Math.PI);
                return mix(0x000, ladders.at(0)[bar][Math.floor(light * (STEPS - 5))], light);
            });
            for (let line = 0; line < 4; line++) ocs.stripes.set(first + line, line === 0 || line === 3 ? colors.map((color) => dim(color, 0.45)) : colors);
        }
        if (pace.impulse > 0.02) for (const first of STRIPES) for (const line of [first - 1, first + 4]) ocs.setColor(line, 0, rgb(...Array(3).fill(9 * pace.impulse)));
    }
}
