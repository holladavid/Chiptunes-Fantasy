// === js/visuals/dse/atari/exact/bars.js ===
// Rasterbalken: Der Timer B lädt nach jeder Zeile ein einziges Farbregister. 512 Farben ergeben nur acht
// Stufen je Kanal, deshalb wechseln sich Zwischentöne zeilenweise ab. Neun Balken kreisen auf einer
// Walze, je drei gehören einer Stimme des YM2149.

import { LadderWipe, approach, lerp, lineColor } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, LINES, TOP } from './shifter-screen.js';

const BARS = 9;
const WORLDS = [
    [[0x012, 0x036, 0x267, 0x777], [0x200, 0x610, 0x753, 0x777], [0x020, 0x150, 0x473, 0x777]],
    [[0x102, 0x425, 0x657, 0x777], [0x201, 0x613, 0x746, 0x777], [0x210, 0x630, 0x763, 0x777]],
    [[0x011, 0x044, 0x276, 0x777], [0x210, 0x540, 0x774, 0x777], [0x103, 0x317, 0x567, 0x777]],
    [[0x001, 0x013, 0x135, 0x457], [0x001, 0x112, 0x324, 0x546], [0x001, 0x012, 0x134, 0x456]]
];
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
    }

    compute(dt) {
        const { pace, order, lines, ladders, flash } = this;
        if (this.isEvery(8)) ladders.go((ladders.next + 1) % NIGHT);
        if (this.isEvery(16)) this.pattern = (this.pattern + 1) % 3;
        if (this.hit > 0 && flash < 0.15) this.flash = this.hit / 3; // schnelle Schläge flackern sonst
        ladders.follow(pace, NIGHT);
        this.flash *= Math.exp(-dt / 0.18);
        const calm = pace.state === 'afterglow' ? 0.35 : 1;
        this.speed += (lerp(0.8, 1.15, pace.tension) * calm - this.speed) * approach(0.3, dt);
        this.spread += ([0.55, 0.3, 2 * Math.PI / BARS][this.pattern] - this.spread) * approach(0.5, dt);
        this.phase += dt * this.speed;
        lines.fill(0);
        const angleOf = (bar) => this.phase + bar * this.spread;
        order.sort((a, b) => Math.cos(angleOf(a)) - Math.cos(angleOf(b)));
        for (const bar of order) this.addBar(bar, angleOf(bar));
    }

    addBar(bar, angle) {
        const { lines, flash, ladders, voices } = this;
        const near = 0.5 + 0.5 * Math.cos(angle);                   // 1 = vorn
        const half = 6 + 4 * near + 8 * voices[bar % 3] + 2 * flash;
        const center = HEIGHT / 2 + (70 + 5 * flash) * Math.sin(angle);
        const colors = ladders.at((center + TOP) / LINES)[bar % 3];
        for (let line = Math.ceil(center - half); line < center + half; line++) {
            const at = line + TOP;
            if (at < 0 || at >= LINES) continue;
            lines[at] = lineColor(colors, 1 - Math.abs(line + 0.5 - center) / half, line, 0.5 + 0.5 * near);
        }
    }

    raster() {
        for (let at = 0; at < LINES; at++) this.st.setColor(at - TOP, 0, this.lines[at]);
    }
}
