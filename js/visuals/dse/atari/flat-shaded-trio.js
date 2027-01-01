// === js/visuals/dse/atari/flat-shaded-trio.js ===
// Drei geschliffene Körper aus gefüllten Flächen, je einer pro Stimme des YM2149. Jede Fläche hat einen
// Ton nach ihrer Neigung zum Licht; der Dither schiebt Zwischentöne ein, sodass fünf Register je Körper
// für einen weichen Verlauf reichen. Verdeckte Flächen fallen weg, weil jeder Körper konvex ist.
//
// Die drei jagen einander auf einer liegenden Acht, im Abstand von je einem Drittel. Auf so einer Bahn
// können drei gleich schwere Sterne tatsächlich umeinander kreisen, ohne je zusammenzustoßen.

import { ColorFade, Pace, ShifterField, Voices, approach, clamp01, fillFace, lerp, once, plotLine, turner } from './atari-kit.js';

const BODIES = 3;
const TONES = 5;
const FLOOR = 0.9;
const LIGHT = [-0.48, -0.56, -0.68];

// Farbwelt: fünf Töne je Körper, erst oben im Bild, dann unten
const WORLDS = [
    [0x200, 0x400, 0x720, 0x753, 0x777, 0x001, 0x014, 0x147, 0x467, 0x777, 0x110, 0x340, 0x670, 0x773, 0x777,
        0x101, 0x302, 0x604, 0x736, 0x777, 0x001, 0x013, 0x136, 0x357, 0x777, 0x010, 0x130, 0x351, 0x663, 0x777],
    [0x101, 0x303, 0x616, 0x747, 0x777, 0x010, 0x031, 0x163, 0x475, 0x777, 0x210, 0x420, 0x740, 0x764, 0x777,
        0x001, 0x103, 0x316, 0x547, 0x777, 0x011, 0x022, 0x044, 0x366, 0x777, 0x200, 0x401, 0x712, 0x744, 0x777],
    [0x011, 0x033, 0x155, 0x377, 0x777, 0x200, 0x510, 0x730, 0x753, 0x777, 0x112, 0x223, 0x445, 0x667, 0x777,
        0x001, 0x023, 0x146, 0x367, 0x777, 0x200, 0x401, 0x713, 0x745, 0x777, 0x101, 0x212, 0x434, 0x656, 0x777],
    [0x001, 0x012, 0x124, 0x346, 0x567, 0x001, 0x102, 0x213, 0x435, 0x657, 0x001, 0x012, 0x133, 0x355, 0x577,
        0x001, 0x001, 0x113, 0x235, 0x457, 0x001, 0x101, 0x112, 0x324, 0x546, 0x001, 0x011, 0x022, 0x244, 0x466]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

export class AtariFlatShadedTrio {
    constructor() {
        this.name = 'Atari ST Flat Shaded Trio';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField(true);

        this.orbit = 0;
        this.speed = 1;
        this.path = 0;
        this.punch = 0;
        this.bodies = Array.from({ length: BODIES }, (_, voice) => ({
            voice, solid: voice, swap: 1, kick: 0, angles: [0.4 + voice, voice * 2.1, voice], x: 0, y: 0, z: 0
        }));
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field, colors } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        field.fit(w, h);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        field.blend(colors.colors);
        field.wipe();
        this.paint(w, h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace, bodies } = this;
        this.punch = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        // Alle vier Schläge bekommt reihum ein Körper einen neuen Schliff.
        if (pace.count % 4 === 0) bodies[(pace.count >> 2) % BODIES].swap = -1;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace, bodies } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.6, 1.4, tension) * calm - this.speed) * approach(0.4, dt);
        this.orbit += dt * this.speed * 0.85;
        this.path += dt * this.speed;
        this.punch *= Math.exp(-dt / 0.15);
        for (const body of bodies) {
            if (metrics?.channelBeatStarted?.[body.voice] === 1) body.kick = 1;
            body.kick *= Math.exp(-dt / 0.16);
            // Der Körper zieht sich auf einen Punkt zusammen und kommt mit neuem Schliff zurück.
            const before = body.swap;
            body.swap = Math.min(1, body.swap + dt / 0.18);
            if (before < 0 && body.swap >= 0) body.solid = (body.solid + BODIES) % solids().length;
            const turn = dt * this.speed * (1 + 1.4 * body.kick + 0.8 * pace.impulse);
            body.angles[0] += turn * (0.7 + 0.13 * body.voice);
            body.angles[1] += turn * (1.05 - 0.17 * body.voice);
            body.angles[2] += turn * 0.3;
        }
    }

    paint(w, h) {
        const { bodies, voices, pace, orbit, punch } = this;
        const minimum = Math.min(w, h);
        const reach = Math.min(w * 0.31, minimum * 0.66);
        const drift = Math.sin(this.path * 0.21) * Math.max(0, w / 2 - reach - minimum * 0.25) * 0.7;
        for (const body of bodies) {
            const at = orbit + body.voice * 2 * Math.PI / BODIES;
            body.z = -0.42 * Math.cos(at);
            const near = 2.6 / (2.6 + body.z);
            body.x = w / 2 + drift + Math.sin(at) * reach * near;
            body.y = h * 0.45 + Math.sin(2 * at) * h * 0.17 * near;
            body.size = minimum * 0.172 * near * (0.82 + 0.32 * voices.levels[body.voice] + 0.16 * body.kick + 0.1 * punch)
                * Math.abs(body.swap) * pace.visibility ** 0.6;
        }
        for (const { voice, x, y, size } of bodies) this.paintShadow(voice, x, h * FLOOR, size * (1.15 - 0.4 * (h * FLOOR - y) / h));
        for (const body of [...bodies].sort((a, b) => b.z - a.z)) this.paintBody(body);
    }

    // Farbiger Schein auf dem Boden, jedes zweite Pixel in den beiden dunkelsten Tönen
    paintShadow(voice, x, y, wide) {
        const { field } = this;
        const flat = wide * 0.22;
        const { left, right, first, last } = field.use(x - wide, y - flat, x + wide, y + flat);
        for (let row = first; row < last; row++) {
            for (let column = left + ((left + row) & 1); column < right; column += 2) {
                const far = ((column + 0.5 - x) / wide) ** 2 + ((row + 0.5 - y) / flat) ** 2;
                if (far < 1) field.cells[row * field.columns + column] = 1 + voice * TONES + (far < 0.3 ? 1 : 0);
            }
        }
    }

    paintBody({ voice, solid, angles, x, y, size, kick }) {
        if (size < 1.5) return;
        const { field } = this;
        const { corners, faces } = solids()[solid];
        const rotate = turner(angles);
        const points = corners.map((corner) => {
            const point = rotate(...corner, [0, 0, 0]);
            const scale = size * 4 / (4 + point[2]);
            return [x + point[0] * scale, y + point[1] * scale];
        });
        const first = 1 + voice * TONES;
        const facing = [0, 0, 0];
        field.use(x - size * 1.4, y - size * 1.4, x + size * 1.4, y + size * 1.4);
        for (const { around, normal } of faces) {
            const shown = around.map((corner) => points[corner]);
            if (turnOf(shown) >= 0) continue;
            rotate(...normal, facing);
            const lit = clamp01(facing[0] * LIGHT[0] + facing[1] * LIGHT[1] + facing[2] * LIGHT[2]);
            const glance = lit > 0.95 ? 0.8 : 0;
            const tone = Math.min(TONES - 1.01, 0.25 + lit * 3 + glance + 0.7 * kick);
            fillFace(field, shown, first, tone);
            // Die Kanten fangen etwas mehr Licht als die Fläche.
            const edge = first + Math.min(TONES - 1, Math.round(tone + 0.8));
            shown.forEach((point, i) => {
                const next = shown[(i + 1) % shown.length];
                plotLine(field, point[0] - 0.5, point[1] - 0.5, next[0] - 0.5, next[1] - 0.5, edge);
            });
        }
    }
}

// Doppelte Fläche mit Vorzeichen: negativ, wenn die Ecken gegen den Uhrzeigersinn laufen, also vorn
function turnOf(points) {
    return points.reduce((sum, [x, y], i) => {
        const [nextX, nextY] = points[(i + 1) % points.length];
        return sum + x * nextY - nextX * y;
    }, 0);
}

// Alle Vertauschungen und Vorzeichen eines Punktes
function spread(point) {
    const orders = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]];
    const list = orders.flatMap((order) => Array.from({ length: 8 }, (_, signs) => (
        order.map((from, axis) => point[from] * (signs & (1 << axis) ? -1 : 1))
    )));
    return dropTwins(list);
}

const dropTwins = (list) => [...new Map(list.map((point) => [point.map((value) => Math.round(value * 1000)).join(), point])).values()];

// Kreis aus count Ecken in der Höhe y
const circle = (count, radius, y, start = 0) => Array.from({ length: count }, (_, i) => {
    const angle = (i + start) / count * 2 * Math.PI;
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
});

const golden = (1 + Math.sqrt(5)) / 2;
const cyclic = (point) => dropTwins([[0, 1, 2], [1, 2, 0], [2, 0, 1]].flatMap((order) => Array.from({ length: 8 }, (_, signs) => (
    order.map((from, axis) => point[from] * (signs & (1 << axis) ? -1 : 1))
))));

export const solids = once(() => [
    spread([1, 1, 1 + Math.SQRT2]),                                        // Rhombenkuboktaeder
    [...circle(8, 0.58, -0.55), ...circle(8, 1, -0.12, 0.5), [0, 1, 0]],   // Brillant
    [...cyclic([0, 1 / golden, golden]), ...spread([1, 1, 1])],            // Dodekaeder
    spread([0, 1, 2]),                                                     // Oktaederstumpf
    cyclic([0, 1, golden]),                                                // Ikosaeder
    spread([Math.SQRT2 - 1, 1, 1]),                                        // Hexaederstumpf
    [...circle(6, 0.62, -0.5), ...circle(6, 0.62, 0.5), [0, -1.1, 0], [0, 1.1, 0]], // Kristall
    spread([1, 1, 0]),                                                     // Kuboktaeder
    [...circle(5, 0.75, -0.6), ...circle(5, 1, 0), ...circle(5, 0.75, 0.6)] // Fass
].map(buildSolid));

// Sucht alle Ebenen, vor denen keine Ecke liegt, und ordnet deren Ecken im Kreis.
function buildSolid(points) {
    const longest = Math.max(...points.map((point) => Math.hypot(...point)));
    const corners = points.map((point) => point.map((value) => value / longest));
    const minus = (a, b) => a.map((value, axis) => value - b[axis]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const faces = new Map();
    for (let a = 0; a < corners.length; a++) {
        for (let b = a + 1; b < corners.length; b++) {
            for (let c = b + 1; c < corners.length; c++) {
                let normal = cross(minus(corners[b], corners[a]), minus(corners[c], corners[a]));
                const long = Math.hypot(...normal);
                if (long < 1e-6) continue;
                normal = normal.map((value) => value / long);
                let far = dot(normal, corners[a]);
                if (far < 0) [normal, far] = [normal.map((value) => -value), -far];
                if (corners.some((corner) => dot(normal, corner) > far + 1e-6)) continue;
                const key = normal.map((value) => Math.round(value * 500)).join();
                if (faces.has(key)) continue;
                const around = corners.map((_, i) => i).filter((i) => dot(normal, corners[i]) > far - 1e-6);
                const middle = [0, 1, 2].map((axis) => around.reduce((sum, i) => sum + corners[i][axis], 0) / around.length);
                const right = minus(corners[around[0]], middle);
                const up = cross(normal, right);
                const angle = (i) => Math.atan2(dot(minus(corners[i], middle), up), dot(minus(corners[i], middle), right));
                faces.set(key, { normal, around: around.sort((i, j) => angle(i) - angle(j)) });
            }
        }
    }
    return { corners, faces: [...faces.values()] };
}
