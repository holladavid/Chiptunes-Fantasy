// === js/visuals/dse/c64/exact/bars.js ===
// Rasterbalken: kein Bildspeicher, nur $D020 und $D021 in jeder Zeile neu. Sieben Balken kreisen auf
// einer Walze, reihum für die drei SID-Stimmen.

import { LADDER, approach, lerp } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { addBar, createLines } from './raster-kit.js';
import { HEIGHT, LINES, TOP } from './vic-screen.js';

const LADDERS = [LADDER.FIRE, LADDER.BLUE, LADDER.GREEN, LADDER.PURPLE];
const BARS = 7;

export class ExactBars extends ExactPart {
    static frames = 1;

    constructor() {
        super();
        this.lines = createLines();
        this.order = Array.from({ length: BARS }, (_, bar) => bar);
        this.phase = 0;
        this.speed = 1;
        this.spread = 0.9;
        this.pattern = 0;
        this.rotation = 0;
        this.flash = 0;
    }

    compute(dt) {
        const { pace, order, lines } = this;
        if (this.isEvery(8)) this.rotation++;
        if (this.isEvery(16)) this.pattern = (this.pattern + 1) % 3;
        if (this.hit > 0 && this.flash < 0.15) this.flash = this.hit / 3; // schnelle Schläge flackern sonst
        this.flash *= Math.exp(-dt / 0.15);
        const calm = pace.state === 'afterglow' ? 0.35 : 1;
        this.speed += (lerp(0.9, 1.3, pace.tension) * calm - this.speed) * approach(0.3, dt);
        this.spread += ([0.9, 0.45, Math.PI * 2 / BARS][this.pattern] - this.spread) * approach(0.5, dt);
        this.phase += dt * this.speed;

        lines.fill(0);
        const depthOf = (bar) => Math.cos(this.phase + bar * this.spread);
        order.sort((a, b) => depthOf(a) - depthOf(b));
        for (const bar of order) {
            const voice = bar % 3;
            const depth = depthOf(bar);
            const center = HEIGHT / 2 + (76 + 5 * this.flash) * Math.sin(this.phase + bar * this.spread);
            const ladder = pace.state === 'afterglow' ? LADDER.BLUE : LADDERS[(voice + this.rotation) % LADDERS.length];
            addBar(lines, center, 8 + 3 * depth + 7 * this.voices[voice] + 2 * this.flash, ladder, 0.72 + 0.28 * depth);
        }
    }

    raster() {
        for (let line = 0; line < LINES; line++) this.vic.setLine(line - TOP, this.lines[line]);
    }
}
