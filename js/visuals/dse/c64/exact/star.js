// === js/visuals/dse/c64/exact/star.js ===
// Gefüllter Vektorstern in Multicolor. Ein neues Bild braucht vier Bildzeiten: drehen, sortieren, zwölf
// Flächen füllen. Gezeichnet wird in einen zweiten Bildspeicher, gezeigt wird immer der fertige.
//
// Der Stern benutzt nur drei Farben. Die vierte, $D021, gehört den Rasterbalken dahinter, und die
// laufen mit 50 Bildern weiter.

import { BAYER, LADDER, approach, clamp01, lerp } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { addBar, createLines } from './raster-kit.js';
import { COLUMNS, HEIGHT, LINES, MULTIBITMAP, TOP } from './vic-screen.js';

const WORLDS = [[11, 12, 15], [6, 14, 3], [9, 8, 7], [2, 10, 1], [5, 13, 1]];
const BAR_LADDERS = [LADDER.BLUE, LADDER.PURPLE, LADDER.BLUE, LADDER.PURPLE];
const WIDE = COLUMNS * 4;            // Multicolor-Pixel je Zeile
const LIGHT = [-0.48, -0.62, -0.62];
const CUBE = 0.3;
const CORNERS = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const SPIKES = [[0, 1, [1, 2, 6, 5]], [0, -1, [0, 4, 7, 3]], [1, 1, [3, 7, 6, 2]], [1, -1, [0, 1, 5, 4]], [2, 1, [4, 5, 6, 7]], [2, -1, [0, 3, 2, 1]]];
const FACES = SPIKES.flatMap(([, , base], spike) => base.map((corner, i) => [8 + spike, corner, base[(i + 1) % 4]]));
const POINTS = CORNERS.length + SPIKES.length;

export class ExactStar extends ExactPart {
    static frames = 4;

    constructor() {
        super();
        this.vic.modes.fill(MULTIBITMAP);
        this.hidden = new Uint8Array(8000);         // der Bildspeicher, in dem gezeichnet wird
        this.space = Array.from({ length: POINTS }, () => [0, 0, 0]);
        this.flat = Array.from({ length: POINTS }, () => [0, 0]);
        this.angles = [0.4, 0.2, 0];
        this.speed = 1;
        this.direction = 1;
        this.flash = 0;
        this.world = 0;
        this.shownWorld = -1;
        this.lines = createLines();
    }

    compute(dt) {
        const { vic, pace, angles } = this;
        if (this.isEvery(4)) this.world = (this.world + 1) % WORLDS.length;
        if (this.hit > 0) {
            this.flash = this.hit * 0.1;
            this.direction = pace.count & 1 ? 1 : -1;
        }
        // Fertig ist das Bild aus der letzten Runde; erst dann wird umgeschaltet.
        [vic.bitmap, this.hidden] = [this.hidden, vic.bitmap];
        const target = pace.state === 'afterglow' ? 0.35 : lerp(0.8, 1.9, pace.tension);
        this.speed += (target - this.speed) * approach(0.4, dt);
        const turn = dt * this.speed * (1 + pace.impulse);
        angles[0] += turn * 0.9;
        angles[1] += turn * 1.25;
        angles[2] += turn * 0.45 * this.direction;
        this.project();
        this.paint();
        this.flash *= Math.exp(-dt / 0.15);

        const world = pace.state === 'afterglow' ? 0 : this.world;
        if (world === this.shownWorld) return;
        this.shownWorld = world;
        const [dark, middle, bright] = WORLDS[world];
        vic.screen.fill((dark << 4) | middle);
        vic.color.fill(bright);
    }

    project() {
        const { space, flat, angles, voices } = this;
        const [sinX, sinY, sinZ] = angles.map(Math.sin);
        const [cosX, cosY, cosZ] = angles.map(Math.cos);
        for (let point = 0; point < POINTS; point++) {
            const place = [0, 0, 0];
            if (point < 8) CORNERS[point].forEach((sign, axis) => { place[axis] = sign * CUBE; });
            else {
                const [axis, sign] = SPIKES[point - 8];
                place[axis] = sign * (0.7 + 0.35 * voices[axis]);
            }
            const [x, y, z] = place;
            const y1 = y * cosX - z * sinX;
            const z1 = y * sinX + z * cosX;
            const x2 = x * cosY + z1 * sinY;
            const z2 = z1 * cosY - x * sinY;
            space[point] = [x2 * cosZ - y1 * sinZ, x2 * sinZ + y1 * cosZ, z2];
            const scale = 84 * 2.8 / (2.8 + z2);
            flat[point][0] = WIDE / 2 + space[point][0] * scale / 2;
            flat[point][1] = HEIGHT / 2 + space[point][1] * scale;
        }
    }

    paint() {
        const { space, flat, hidden } = this;
        hidden.fill(0);
        const depthOf = ([a, b, c]) => space[a][2] + space[b][2] + space[c][2];
        const visible = FACES.filter(([a, b, c]) => {
            const [p, q, s] = [flat[a], flat[b], flat[c]];
            return (q[0] - p[0]) * (s[1] - p[1]) - (s[0] - p[0]) * (q[1] - p[1]) < 0;
        }).sort((one, other) => depthOf(other) - depthOf(one));
        for (const face of visible) this.fill(face.map((point) => flat[point]), this.lightOf(face));
    }

    // Stufe 0 bis 2 zwischen den drei Farben, aus dem Winkel zum Licht
    lightOf(face) {
        const [a, b, c] = face.map((point) => this.space[point]);
        const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const facing = (normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]) / (Math.hypot(...normal) || 1);
        return 2 * clamp01(0.02 + 0.9 * Math.max(0, facing) ** 1.5 + this.flash);
    }

    fill(points, light) {
        const { hidden } = this;
        const first = Math.max(0, Math.ceil(Math.min(...points.map(([, y]) => y)) - 0.5));
        const last = Math.min(HEIGHT, Math.ceil(Math.max(...points.map(([, y]) => y)) - 0.5));
        const step = Math.min(1, Math.floor(light));
        for (let y = first; y < last; y++) {
            let [left, right] = [WIDE, 0];
            points.forEach((from, i) => {
                const to = points[(i + 1) % 3];
                if ((from[1] <= y + 0.5) === (to[1] <= y + 0.5)) return;
                const x = from[0] + (to[0] - from[0]) * (y + 0.5 - from[1]) / (to[1] - from[1]);
                left = Math.min(left, x);
                right = Math.max(right, x);
            });
            const row = (y >> 3) * COLUMNS * 8 + (y & 7);
            for (let x = Math.max(0, Math.round(left)); x < Math.min(WIDE, Math.round(right)); x++) {
                const source = 1 + (light - step > BAYER[(y & 3) * 4 + (x & 3)] ? step + 1 : step);
                const at = row + (x >> 2) * 8;
                const move = 6 - (x & 3) * 2;
                hidden[at] = (hidden[at] & ~(3 << move)) | (source << move);
            }
        }
    }

    raster() {
        const { vic, lines, voices, pace } = this;
        lines.fill(0);
        for (let bar = 0; bar < 3; bar++) {
            const center = HEIGHT / 2 + 78 * Math.sin(this.time * 1.1 + bar * 2.1);
            addBar(lines, center, 5 + 9 * voices[bar] + 3 * pace.impulse, BAR_LADDERS[(bar + this.world) % 4], 0.55);
        }
        for (let line = 0; line < LINES; line++) vic.setLine(line - TOP, lines[line]);
    }
}
