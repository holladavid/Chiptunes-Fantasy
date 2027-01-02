// === js/visuals/dse/c64/exact/border.js ===
// Geöffneter Rahmen: Rasterbalken rollen über die ganze Breite, acht Sprite-Kugeln ziehen dort, wo
// sonst nichts stehen kann. Die Mitte deckt ein schwarzes Hires-Bild, auf dem die Balken gegenläufig
// und dunkel weiterlaufen: $D020 und $D021 bekommen in jeder Zeile verschiedene Werte.

import { LADDER, approach, lerp } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { addBar, createLines } from './raster-kit.js';
import { HEIGHT, LINES, SPRITES_PER_LINE, TEXT, TOP, WIDTH, spriteFrom } from './vic-screen.js';

const LADDERS = [LADDER.FIRE, LADDER.BLUE, LADDER.GREEN, LADDER.PURPLE];
const BALL_COLORS = [8, 14, 5, 4];
const BARS = 9;

// Kugel in Multicolor: dunkler Rand ($D025), Körper in eigener Farbe, Glanz ($D026)
const BALL = spriteFrom((x, y) => {
    const dx = (x * 2 + 1 - 12) / 10;
    const dy = (y + 0.5 - 10.5) / 10;
    const distance = dx * dx + dy * dy;
    if (distance > 1) return 0;
    const light = -0.5 * dx - 0.6 * dy + 0.6 * Math.sqrt(1 - distance);
    return light > 0.78 ? 3 : (light > 0.12 ? 2 : 1);
}, true);

export class ExactBorder extends ExactPart {
    static frames = 1;
    static frame = [384, 272]; // mit dem sichtbaren Rahmen

    constructor() {
        super();
        const { vic } = this;
        vic.modes.fill(TEXT);
        vic.isOpen = true;
        vic.spriteMulti1 = 11;
        vic.spriteMulti2 = 1;
        this.outer = createLines();
        this.inner = createLines();
        this.order = Array.from({ length: BARS }, (_, bar) => bar);
        this.roll = 0;
        this.travel = 0;
        this.direction = 1;
        this.turnSpeed = 1;
        this.rotation = 0;
        this.flash = 0;
    }

    compute(dt) {
        const { pace, order, outer, inner, voices } = this;
        if (this.isEvery(4)) this.rotation++;
        if (this.isEvery(8)) this.direction = -this.direction;
        if (this.hit > 0) this.flash = this.hit / 3;
        this.flash *= Math.exp(-dt / 0.15);
        const calm = pace.state === 'afterglow' ? 0.4 : 1;
        this.turnSpeed += (this.direction - this.turnSpeed) * approach(0.25, dt);
        this.roll += dt * calm * lerp(0.7, 1.2, pace.tension) * (1 + 0.5 * pace.impulse);
        this.travel += dt * calm * lerp(0.06, 0.16, pace.tension) * this.turnSpeed;

        outer.fill(0);
        inner.fill(0);
        const depthOf = (bar) => Math.cos(this.roll + bar * 0.72);
        order.sort((a, b) => depthOf(a) - depthOf(b));
        for (const bar of order) {
            const depth = depthOf(bar);
            const voice = bar % 3;
            const ladder = pace.state === 'afterglow' ? LADDER.BLUE : LADDERS[(voice + this.rotation) % LADDERS.length];
            const place = (HEIGHT / 2 + TOP) * Math.sin(this.roll + bar * 0.72);
            const half = 9 + 4 * depth + 7 * voices[voice] + 2 * this.flash;
            addBar(outer, HEIGHT / 2 + place, half, ladder, 0.75 + 0.25 * depth);
            if (bar < 4) addBar(inner, HEIGHT / 2 - place * 0.8, half * 0.6, LADDER.BLUE, 0.34 + 0.2 * this.flash);
        }
    }

    raster() {
        const { vic, outer, inner, voices } = this;
        for (let at = 0; at < LINES; at++) {
            const line = at - TOP;
            const isInside = line >= 6 && line < HEIGHT - 6;
            vic.border[at] = outer[at];
            vic.background[at] = isInside ? (line === 6 || line === HEIGHT - 7 ? 0 : inner[at]) : outer[at];
        }
        for (let ball = 0; ball < SPRITES_PER_LINE; ball++) {
            const voice = ball % 3;
            const [x, y] = onFrame(this.travel - ball * 0.045 * Math.sign(this.turnSpeed || 1), 10 * voices[voice] + 8 * this.flash);
            vic.addSprite({ x: Math.round(x) - 12, y: Math.round(y) - 10, data: BALL, isMulti: true, color: BALL_COLORS[(voice + this.rotation) % 4] });
        }
    }
}

// Bahn in der Mitte des Rahmens; inward rückt sie ins Bild hinein.
function onFrame(place, inward) {
    const inset = 16 - inward;
    const wide = WIDTH + 2 * inset;
    const tall = HEIGHT + 2 * inset;
    let way = (place - Math.floor(place)) * 2 * (wide + tall);
    if (way < wide) return [way - inset, -inset];
    way -= wide;
    if (way < tall) return [WIDTH + inset, way - inset];
    way -= tall;
    if (way < wide) return [WIDTH + inset - way, HEIGHT + inset];
    return [-inset, HEIGHT + inset - (way - wide)];
}
