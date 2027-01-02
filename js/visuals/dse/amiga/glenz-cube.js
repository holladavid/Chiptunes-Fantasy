// === js/visuals/dse/amiga/glenz-cube.js ===
// Glenz-Vektor: ein Körper aus 24 Dreiecken, durch den man hindurchsieht. Es wird nichts sortiert und
// nichts verdeckt. Jede Flächensorte liegt auf einer eigenen Bitplane, die Vorderseiten auf zwei, die
// Rückseiten auf zwei weiteren, der Kern im Inneren auf den letzten beiden. Wo sie sich überlagern,
// ergibt die Kombination der Bits die Mischfarbe: sechs Planes, 64 Kombinationen. Ein echter Amiga hätte
// mit EHB für die sechste Plane nur halbhelle Farben frei.
//
// Der Körper ist ein Würfel mit sechs Zacken. Paulas Stimmen strecken sie, jeder Takt formt ihn um.

import { ColorFade, LINE_ORDER, OcsField, Pace, Voices, approach, castShadow, lerp, rgb } from './amiga-kit.js';

export const FRONT = [1, 2];          // Bitplanes der beiden Flächensorten
export const BACK = [4, 8];
export const CORE = [16, 32];

const CORNERS = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
];
// Zacke: Achse, Richtung und die vier Würfelecken ihrer Grundfläche der Reihe nach
const SPIKES = [
    [0, 1, [1, 2, 6, 5]], [0, -1, [0, 4, 7, 3]],
    [1, 1, [3, 7, 6, 2]], [1, -1, [0, 1, 5, 4]],
    [2, 1, [4, 5, 6, 7]], [2, -1, [0, 3, 2, 1]]
];
const FACES = SPIKES.flatMap(([, , base], spike) => base.map((corner, i) => [8 + spike, corner, base[(i + 1) % 4], (spike + i) & 1]));
const POINTS = CORNERS.length + SPIKES.length;
// Kantenlänge des Würfels und Länge der Zacken: Kristall, Stern, Oktaeder, Würfel mit Mulden
const SHAPES = [[0.6, 0.95], [0.5, 1.12], [0.42, 1.0], [0.68, 0.42]];

// Licht je Farbwelt: beide Flächensorten und der Kern
const WORLDS = [
    [[15, 3, 2], [13, 13, 15], [15, 11, 2]],
    [[1, 8, 15], [12, 14, 15], [15, 5, 9]],
    [[1, 13, 8], [13, 15, 11], [4, 9, 15]],
    [[11, 3, 14], [15, 11, 13], [3, 14, 15]],
    [[2, 5, 11], [7, 9, 13], [6, 5, 11]]
].map(mixPlanes);
const NIGHT = 4;
const ZONES = 9; // so oft setzt der Copper die Palette von oben nach unten neu

export class AmigaCube {
    constructor() {
        this.name = 'Amiga Glenz Cube';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();
        this.planes = new Uint8Array(0);

        this.angles = [0.5, 0.3, 0];
        this.speed = 1;
        this.direction = 1;
        this.path = 0;
        this.shape = 0;
        this.edge = SHAPES[0][0];
        this.reach = SHAPES[0][1];
        this.core = 0;               // 0 bis 1: Größe des Körpers im Inneren
        this.punch = 0;
        this.space = Array.from({ length: POINTS }, () => [0, 0]);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (field.fit(w, h)) this.planes = new Uint8Array(w * h);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);

        field.wipe();
        const minimum = Math.min(w, h);
        const size = minimum * (0.29 + 0.03 * pace.tension + 0.035 * this.punch) * pace.visibility ** 0.6;
        const x = w / 2 + Math.sin(this.path * 0.7) * Math.max(0, w / 2 - minimum * 0.4) * 0.75;
        const y = h * 0.43 + Math.sin(this.path * 1.1 + 1) * h * 0.08;
        this.body(x, y, size, 1, [...FRONT, ...BACK]);
        const box = this.claim();
        if (this.core > 0.05) this.body(x, y, size * 0.45 * this.core, -1.6, [...CORE, 0, 0]);
        this.combine(box);
        const ground = h * 0.9;
        const spread = size * (0.95 - 0.25 * (ground - y) / h);
        field.use(x + size * 0.12 - spread, ground - spread * 0.17, x + size * 0.12 + spread, ground + spread * 0.17);
        castShadow(field, x + size * 0.12, ground, spread, spread * 0.17);
        field.draw(ctx, w);
    }

    // Ausschnitt um alle Ecken des äußeren Körpers; der Kern liegt immer darin.
    claim() {
        const across = this.space.map((point) => point[0]);
        const down = this.space.map((point) => point[1]);
        return this.field.use(Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down));
    }

    hit(state) {
        const { pace } = this;
        this.punch = pace.level / 3;
        this.direction = pace.count & 1 ? 1 : -1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.shape = (this.shape + 1) % SHAPES.length;
        if (pace.count % 8 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace, angles } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        const speed = lerp(0.7, 1.7, tension) * calm;
        this.speed += (speed - this.speed) * approach(0.4, dt);
        const turn = this.speed * (1 + 1.1 * pace.impulse) * dt;
        angles[0] += turn * 0.83;
        angles[1] += turn * 1.17;
        angles[2] += turn * 0.4 * this.direction;
        this.path += dt * this.speed;
        this.punch *= Math.exp(-dt / 0.14);
        this.edge += (SHAPES[this.shape][0] - this.edge) * approach(0.22, dt);
        this.reach += (SHAPES[this.shape][1] - this.reach) * approach(0.22, dt);
        const core = { buildup: 0.75, climax: 1.05 }[state] ?? 0;
        this.core += (core - this.core) * approach(0.4, dt);
    }

    // Projiziert den Körper und füllt seine Dreiecke in die Bitplanes. turn: Drehsinn und Tempo
    body(middleX, middleY, size, turn, bits) {
        const { space, voices, angles, edge, reach, punch } = this;
        const [sinX, sinY, sinZ] = angles.map((angle) => Math.sin(angle * turn));
        const [cosX, cosY, cosZ] = angles.map((angle) => Math.cos(angle * turn));
        for (let point = 0; point < POINTS; point++) {
            let [x, y, z] = [0, 0, 0];
            if (point < 8) [x, y, z] = CORNERS[point].map((value) => value * edge);
            else {
                const [axis, sign] = SPIKES[point - 8];
                const long = sign * reach * (0.82 + 0.38 * voices.levels[(point - 8) & 3] + 0.12 * punch);
                if (axis === 0) x = long;
                else if (axis === 1) y = long;
                else z = long;
            }
            const y1 = y * cosX - z * sinX;
            const z1 = y * sinX + z * cosX;
            const x2 = x * cosY + z1 * sinY;
            const z2 = z1 * cosY - x * sinY;
            const scale = size * 3.2 / (3.2 + z2);
            space[point][0] = middleX + (x2 * cosZ - y1 * sinZ) * scale;
            space[point][1] = middleY + (x2 * sinZ + y1 * cosZ) * scale;
        }
        for (const [a, b, c, kind] of FACES) {
            const [p, q, r] = [space[a], space[b], space[c]];
            const isFront = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
            const bit = bits[kind + (isFront ? 0 : 2)];
            if (bit) this.fill(p, q, r, bit);
        }
    }

    // Der Blitter füllt ein Dreieck: Pixelmitten zwischen den Kanten, gemeinsame Kanten ohne Lücke.
    fill(p, q, r, bit) {
        const { planes, field: { columns, rows } } = this;
        const [top, middle, bottom] = [p, q, r].sort((a, b) => a[1] - b[1]);
        const first = Math.max(0, Math.ceil(top[1] - 0.5));
        const last = Math.min(rows, Math.ceil(bottom[1] - 0.5));
        const at = (from, to, y) => from[0] + (to[0] - from[0]) * (y - from[1]) / (to[1] - from[1]);
        for (let line = first; line < last; line++) {
            const y = line + 0.5;
            const long = at(top, bottom, y);
            const short = y < middle[1] ? at(top, middle, y) : at(middle, bottom, y);
            const left = Math.max(0, Math.ceil(Math.min(long, short) - 0.5));
            const right = Math.min(columns, Math.ceil(Math.max(long, short) - 0.5));
            for (let cell = line * columns + left; cell < line * columns + right; cell++) planes[cell] |= bit;
        }
    }

    // Aus den Bits werden Farben. Der Copper hellt oben auf und dunkelt unten ab, der Beat gibt Licht dazu.
    combine({ left, right, first, last }) {
        const { planes, field: { cells, columns }, punch, colors: { colors } } = this;
        const tall = Math.max(1, last - first);
        for (let line = first, zone = -1, glow = colors; line < last; line++) {
            const next = Math.floor((line - first) / tall * ZONES + LINE_ORDER[line & 3] - 0.5);
            if (next !== zone) {
                zone = next;
                const light = 1.7 - 3.6 * zone / ZONES + punch * 2.6;
                glow = Uint16Array.from({ length: 64 }, (_, bits) => brighten(colors[bits], light));
            }
            for (let cell = line * columns + left; cell < line * columns + right; cell++) {
                if (planes[cell] === 0) continue;
                cells[cell] = glow[planes[cell]];
                planes[cell] = 0;
            }
        }
    }
}

const brighten = (color, light) => rgb((color >> 8) + light, ((color >> 4) & 15) + light, (color & 15) + light);

// Alle 64 Kombinationen der Bitplanes: Glas schluckt Licht, jede weitere Schicht gibt Farbe dazu.
function mixPlanes([first, second, core]) {
    return Uint16Array.from({ length: 64 }, (_, bits) => rgb(...[0, 1, 2].map((channel) => {
        let light = 0.4;
        if (bits & FRONT[0]) light += first[channel] * 0.62;
        if (bits & FRONT[1]) light += second[channel] * 0.62;
        if (bits & BACK[0]) light += first[channel] * 0.31;
        if (bits & BACK[1]) light += second[channel] * 0.31;
        if (bits & CORE[0]) light += core[channel] * 0.42;
        if (bits & CORE[1]) light += core[channel] * 0.26;
        return light;
    })));
}
