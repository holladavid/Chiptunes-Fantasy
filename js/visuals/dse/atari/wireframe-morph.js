// === js/visuals/dse/atari/wireframe-morph.js ===
// Drahtgitter, das Paradestück der frühen ST-Demos. Eine geodätische Kugel aus 42 Ecken und 120 Kanten
// wird zu Stern, Würfel, Oktaeder und verdrehter Spindel: Jede Form ist nur ein anderer Abstand der
// Ecken von der Mitte. Die Farbe einer Kante sagt, wie weit hinten sie liegt.
//
// Zwölf Ecken stehen vor, je vier hören auf eine Stimme des YM2149 und strecken sich mit ihr. Ab dem
// Buildup dreht sich im Inneren ein zweiter Körper gegen den ersten.

import { ColorFade, Pace, ShifterField, Voices, approach, clamp01, lerp, once, plotLine, turner } from './atari-kit.js';

const DEPTHS = 7;                  // Töne der Kanten von hinten nach vorn
const CORE = 1 + DEPTHS;           // vier Töne für den inneren Körper
const CORE_DEPTHS = 4;
const SPARK = CORE + CORE_DEPTHS;  // Funken an den Spitzen, je Stimme einer
const SECONDS_PER_FORM = 0.28;

// Farbwelt: Kanten, innerer Körper, Funken der drei Stimmen; erst oben im Bild, dann unten
const WORLDS = [
    [0x001, 0x012, 0x023, 0x035, 0x047, 0x267, 0x677, 0x200, 0x410, 0x620, 0x753, 0x775, 0x577, 0x757,
        0x101, 0x102, 0x203, 0x305, 0x407, 0x637, 0x767, 0x210, 0x420, 0x640, 0x763, 0x775, 0x577, 0x757],
    [0x010, 0x010, 0x120, 0x240, 0x460, 0x671, 0x775, 0x012, 0x024, 0x046, 0x267, 0x776, 0x477, 0x747,
        0x001, 0x011, 0x022, 0x043, 0x065, 0x275, 0x677, 0x102, 0x204, 0x416, 0x637, 0x776, 0x477, 0x747],
    [0x100, 0x200, 0x310, 0x520, 0x730, 0x762, 0x776, 0x011, 0x033, 0x055, 0x266, 0x775, 0x577, 0x757,
        0x100, 0x101, 0x201, 0x402, 0x604, 0x736, 0x767, 0x012, 0x023, 0x045, 0x267, 0x775, 0x577, 0x757],
    [0x001, 0x001, 0x012, 0x123, 0x234, 0x346, 0x567, 0x001, 0x101, 0x112, 0x223, 0x556, 0x457, 0x546,
        0x001, 0x001, 0x101, 0x112, 0x213, 0x435, 0x657, 0x001, 0x011, 0x012, 0x134, 0x556, 0x457, 0x546]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

// Abstand einer Ecke von der Mitte in Richtung [x, y, z]; isTip: eine der zwölf vorstehenden Ecken
const FORMS = [
    { radius: () => 1, twist: 0 },
    { radius: (x, y, z, isTip) => (isTip ? 1.3 : 0.6), twist: 0 },
    { radius: (x, y, z) => 0.82 / Math.max(Math.abs(x), Math.abs(y), Math.abs(z)), twist: 0 },
    { radius: (x, y, z) => 1.28 / (Math.abs(x) + Math.abs(y) + Math.abs(z)), twist: 0 },
    { radius: (x, y) => 0.62 + 0.8 * Math.abs(y) ** 1.6, twist: 1.5 },
    { radius: (x, y, z, isTip) => (isTip ? 0.7 : 1.12), twist: 0.5 }
];

export class WireframeMorph {
    // doubledFrom: ab diesem Ton ist der Draht zwei Pixel dick
    constructor({ doubledFrom = DEPTHS - 2 } = {}) {
        this.name = 'Wireframe Morph';
        this.doubledFrom = doubledFrom;
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField(true);

        this.angles = [0.4, 0, 0];
        this.speed = 1;
        this.direction = 1;
        this.path = 0;
        this.form = 0;
        this.twist = 0;
        this.radii = new Float32Array(sphereMesh().corners.length).fill(1);
        this.punch = 0;
        this.core = 0;
        this.points = sphereMesh().corners.map(() => [0, 0, 0]);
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
        const { pace } = this;
        this.punch = pace.level / 3;
        this.direction = pace.count & 1 ? 1 : -1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.form = (this.form + 1) % FORMS.length;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { corners } = sphereMesh();
        const { pace, angles, radii } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.6, 1.5, tension) * calm - this.speed) * approach(0.4, dt);
        const turn = dt * this.speed * (1 + 1.1 * pace.impulse);
        angles[0] += turn * 0.47;
        angles[1] += turn * 0.8;
        angles[2] += turn * 0.33 * this.direction;
        this.path += dt * this.speed;
        this.punch *= Math.exp(-dt / 0.13);
        const { radius, twist } = FORMS[this.form];
        const share = approach(SECONDS_PER_FORM, dt);
        this.twist += (twist - this.twist) * share;
        corners.forEach(([x, y, z], i) => {
            radii[i] += (radius(x, y, z, i < 12) - radii[i]) * share;
        });
        const core = { buildup: 0.8, climax: 1 }[state] ?? 0;
        this.core += (core - this.core) * approach(0.4, dt);
    }

    paint(w, h) {
        const { corners, edges } = sphereMesh();
        const { field, pace, voices, radii, points, punch, twist } = this;
        const minimum = Math.min(w, h);
        const size = minimum * (0.31 + 0.02 * pace.tension) * (0.35 + 0.65 * pace.visibility);
        const middleX = w / 2 + Math.sin(this.path * 0.46) * Math.max(0, w / 2 - minimum * 0.5) * 0.7;
        const middleY = h * 0.47 + Math.sin(this.path * 0.7 + 1) * h * 0.04;
        const rotate = turner(this.angles);
        corners.forEach(([x, y, z], i) => {
            const isTip = i < 12;
            const far = radii[i] * (isTip ? 0.86 + 0.34 * voices.levels[i % 3] + 0.12 * punch : 1 + 0.07 * punch);
            const angle = y * twist;
            const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
            place(rotate((x * cos - z * sin) * far, y * far, (x * sin + z * cos) * far, points[i]), size, middleX, middleY);
        });
        const across = points.map((point) => point[0]);
        const down = points.map((point) => point[1]);
        field.use(Math.min(...across) - 3, Math.min(...down) - 3, Math.max(...across) + 4, Math.max(...down) + 4);

        if (this.core > 0.05) this.paintCore(size * 0.5 * this.core, middleX, middleY);
        // Von hinten nach vorn: Die nahen Kanten bleiben ganz.
        const order = edges.map(([a, b]) => ({ a, b, z: (points[a][2] + points[b][2]) / 2 })).sort((p, q) => q.z - p.z);
        for (const { a, b, z } of order) {
            const near = clamp01(0.5 - z * 0.5 + 0.12 * punch);
            const tone = Math.min(DEPTHS - 1, Math.floor(near * DEPTHS));
            const [p, q] = [points[a], points[b]];
            plotLine(field, p[0], p[1], q[0], q[1], 1 + tone);
            // Vorn ist der Draht zwei Pixel dick, quer zu seiner Richtung.
            if (tone < this.doubledFrom) continue;
            const isFlat = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]);
            plotLine(field, p[0] + (isFlat ? 0 : 1), p[1] + (isFlat ? 1 : 0), q[0] + (isFlat ? 0 : 1), q[1] + (isFlat ? 1 : 0), tone);
        }
        for (let tip = 0; tip < 12; tip++) {
            const [x, y, z] = points[tip];
            const long = Math.round((z < 0.2 ? 1 : 0) + 2.4 * voices.levels[tip % 3] * (z < 0.2 ? 1 : 0.4));
            if (long === 0) continue;
            plotLine(field, x - long, y, x + long, y, SPARK + tip % 3);
            plotLine(field, x, y - long, x, y + long, SPARK + tip % 3);
        }
    }

    // Kuboktaeder im Inneren, gegenläufig gedreht
    paintCore(size, middleX, middleY) {
        const rotate = turner(this.angles.map((angle) => -1.4 * angle));
        const { corners, edges } = CORE_MESH;
        const points = corners.map(([x, y, z]) => place(rotate(x, y, z, [0, 0, 0]), size, middleX, middleY));
        for (const [a, b] of edges) {
            const z = (points[a][2] + points[b][2]) / 2;
            const tone = Math.min(CORE_DEPTHS - 1, Math.floor(clamp01(0.55 - z * 0.55) * CORE_DEPTHS));
            plotLine(this.field, points[a][0], points[a][1], points[b][0], points[b][1], CORE + tone);
        }
    }
}

// Projiziert einen gedrehten Punkt an Ort und Stelle; die Tiefe bleibt stehen.
function place(point, size, middleX, middleY) {
    const scale = size * 3.1 / (3.1 + point[2]);
    point[0] = middleX + point[0] * scale;
    point[1] = middleY + point[1] * scale;
    return point;
}

const unit = (point) => point.map((value) => value / Math.hypot(...point));

// Alle Eckenpaare mit dem kleinsten Abstand
function nearestPairs(corners, slack) {
    const pairs = [];
    let shortest = Infinity;
    corners.forEach((p, a) => corners.slice(a + 1).forEach((q, i) => {
        const distance = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        shortest = Math.min(shortest, distance);
        pairs.push([a, a + 1 + i, distance]);
    }));
    return pairs.filter(([, , distance]) => distance < shortest * slack).map(([a, b]) => [a, b]);
}

const CORE_MESH = (() => {
    const corners = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) corners.push(unit([a, b, 0]), unit([a, 0, b]), unit([0, a, b]));
    return { corners, edges: nearestPairs(corners, 1.01) };
})();

// Ikosaeder, dessen Kanten halbiert und auf die Kugel gehoben sind: erst die 12 Ecken, dann 30 Mitten
const sphereMesh = once(() => {
    const golden = (1 + Math.sqrt(5)) / 2;
    const tips = [];
    for (const a of [-1, 1]) for (const b of [-golden, golden]) tips.push(unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a]));
    const corners = [...tips];
    for (const [a, b] of nearestPairs(tips, 1.01)) corners.push(unit(tips[a].map((value, axis) => value + tips[b][axis])));
    return { corners, edges: nearestPairs(corners, 1.2) };
});
