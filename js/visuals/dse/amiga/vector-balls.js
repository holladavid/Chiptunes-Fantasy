// === js/visuals/dse/amiga/vector-balls.js ===
// Vektorbälle: 56 Bobs, nach Tiefe sortiert und von hinten nach vorn gemalt. Fünf Formationen gehen
// ineinander über: Würfel, Kugel, Ring, Doppelhelix und ein Tuch, das im Takt der Stimmen wogt.
//
// Jeder vierte Ball gehört einer von Paulas Stimmen und wächst mit ihr. Unter der Formation liegt ihr
// Schatten, Ball für Ball.

import { BAYER, ColorFade, OcsField, Pace, Voices, approach, castShadow, lerp, ramp, smoothstep } from './amiga-kit.js';

const BALLS = 56;
export const STEPS = 12;
const DEPTHS = 4;                  // Tiefenstufen: ferne Bälle sind dunkler
const DISC = 48;                   // Kantenlänge der vorgerechneten Kugel
const FLOOR = 0.89;
const MORPH_SECONDS = 1.1;

const WORLDS = [
    [[0x012, 0x04a, 0x19f, 0x7df, 0xfff], [0x200, 0x801, 0xe33, 0xf98, 0xfff], [0x210, 0x840, 0xea1, 0xfe7, 0xfff], [0x011, 0x054, 0x0b7, 0x7fc, 0xfff]],
    [[0x103, 0x428, 0x95e, 0xdaf, 0xfff], [0x201, 0x815, 0xe4a, 0xfad, 0xfff], [0x013, 0x147, 0x38d, 0x9df, 0xfff], [0x211, 0x743, 0xd96, 0xfdc, 0xfff]],
    [[0x111, 0x445, 0x99a, 0xdde, 0xfff], [0x200, 0x810, 0xe51, 0xfb8, 0xfff], [0x111, 0x445, 0x99a, 0xdde, 0xfff], [0x210, 0x850, 0xeb2, 0xfe9, 0xfff]],
    [[0x001, 0x013, 0x147, 0x48c, 0xadf], [0x001, 0x113, 0x336, 0x77a, 0xbbe], [0x001, 0x013, 0x147, 0x48c, 0xadf], [0x001, 0x113, 0x336, 0x77a, 0xbbe]]
].map((balls) => Uint16Array.from(balls.flatMap((stops) => [...ramp(stops, STEPS)])));
const NIGHT = 3;

export class AmigaVectorBalls {
    constructor() {
        this.name = 'Amiga Vector Balls';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.angles = [0.45, 0.2, 0];
        this.speed = 1;
        this.direction = 1;
        this.roll = 0;
        this.time = 0;
        this.path = 0;
        this.burst = 0;                    // ein Beat treibt die Bälle auseinander
        this.formation = 0;
        this.morphAge = Infinity;
        this.from = Float32Array.from(FORMATIONS[0]);
        this.place = Float32Array.from(FORMATIONS[0]);
        this.balls = Array.from({ length: BALLS }, (_, ball) => ({ ball, x: 0, y: 0, z: 0, scale: 1 }));
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        field.fit(w, h);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        field.wipe();
        this.project(w, h);
        this.balls.sort((a, b) => b.z - a.z || a.ball - b.ball);
        const size = Math.min(w, h) * 0.043 * pace.visibility ** 0.6;
        this.claim(size, h);
        for (const ball of this.balls) this.paintBall(ball, size);
        for (const { x, z, scale } of this.balls) {
            const radius = size * scale * 0.85;
            if (radius >= 1) castShadow(field, x, h * FLOOR - z * h * 0.055, radius, Math.max(1, radius * 0.3));
        }
        field.draw(ctx, w);
    }

    // Meldet zwei Ausschnitte an: einen für die Bälle, einen für ihre Schatten.
    claim(size, h) {
        let [left, right, first, last, widest] = [Infinity, -Infinity, Infinity, -Infinity, 0];
        for (const { x, y, scale } of this.balls) {
            const radius = size * scale;
            left = Math.min(left, x - radius);
            right = Math.max(right, x + radius);
            first = Math.min(first, y - radius);
            last = Math.max(last, y + radius);
            widest = Math.max(widest, radius);
        }
        const edge = widest * 0.3 + h * 0.055 * 1.6 + 1;
        this.field.use(left, first, right, last);
        this.field.use(left, h * FLOOR - edge, right, h * FLOOR + edge);
    }

    hit(state) {
        const { pace } = this;
        this.burst = pace.level / 3;
        this.direction = pace.count & 1 ? 1 : -1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) {
            this.from.set(this.place);
            this.formation = (this.formation + 1) % FORMATIONS.length;
            this.morphAge = 0;
        }
        if (pace.count % 8 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace, angles, voices, place, from } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        this.time += dt * calm;
        const speed = lerp(0.6, 1.5, tension) * calm;
        this.speed += (speed - this.speed) * approach(0.4, dt);
        const turn = this.speed * (1 + 1.1 * pace.impulse) * dt;
        angles[0] = 0.45 + 0.32 * Math.sin(this.time * 0.6);
        angles[1] += turn;
        this.roll += turn * 0.5 * this.direction;
        angles[2] = 0.38 * Math.sin(this.roll + this.time * 0.35);
        this.path += dt * this.speed;
        this.burst *= Math.exp(-dt / 0.17);
        this.morphAge += dt;

        const target = FORMATIONS[this.formation];
        for (let ball = 0; ball < BALLS; ball++) {
            // Die Bälle brechen nacheinander auf.
            const share = smoothstep(0, 1, this.morphAge / MORPH_SECONDS * 1.6 - ball / BALLS * 0.6);
            for (let axis = 0; axis < 3; axis++) place[ball * 3 + axis] = lerp(from[ball * 3 + axis], target[ball * 3 + axis], share);
        }
    }

    project(w, h) {
        const { balls, place, angles, voices, time, burst, pace } = this;
        const [sinX, sinY, sinZ] = angles.map(Math.sin);
        const [cosX, cosY, cosZ] = angles.map(Math.cos);
        const minimum = Math.min(w, h);
        const size = minimum * (0.255 + 0.03 * pace.tension) * (1 + 0.16 * burst) * (0.35 + 0.65 * pace.visibility);
        const middleX = w / 2 + Math.sin(this.path * 0.55) * Math.max(0, w / 2 - minimum * 0.38) * 0.7;
        const middleY = h * 0.43 + Math.sin(this.path * 0.8 + 1) * h * 0.06;
        const isCloth = FORMATIONS[this.formation] === CLOTH;
        const waves = isCloth ? smoothstep(0, MORPH_SECONDS, this.morphAge) : 0;
        for (const item of balls) {
            const at = item.ball * 3;
            const x = place[at];
            const z = place[at + 2];
            const wave = waves * (0.1 + 0.3 * voices.at((x + 1) / 2)) * Math.sin(x * 3.2 + z * 2.4 - time * 5);
            const y = place[at + 1] + wave;
            // erst um die Hochachse, dann neigen und rollen
            const x1 = x * cosY + z * sinY;
            const z1 = z * cosY - x * sinY;
            const y2 = y * cosX - z1 * sinX;
            const z2 = y * sinX + z1 * cosX;
            const scale = 3 / (3 + z2);
            item.scale = scale * (0.72 + 0.55 * voices.levels[item.ball & 3]);
            item.x = middleX + (x1 * cosZ - y2 * sinZ) * size * scale;
            item.y = middleY + (x1 * sinZ + y2 * cosZ) * size * scale;
            item.z = z2;
        }
    }

    paintBall({ ball, x, y, z, scale }, size) {
        const { field: { cells, columns, rows }, colors: { colors }, burst } = this;
        const radius = size * scale;
        if (radius < 1) return;
        const first = (ball & 3) * STEPS;
        const light = burst * 1.6 - Math.max(0, z + 0.25) * DEPTHS;
        const step = DISC / (2 * radius);
        for (let line = Math.max(0, Math.ceil(y - radius - 0.5)); line < Math.min(rows, y + radius); line++) {
            const row = Math.min(DISC - 1, Math.max(0, (line + 0.5 - y + radius) * step | 0)) * DISC;
            for (let column = Math.max(0, Math.ceil(x - radius - 0.5)); column < Math.min(columns, x + radius); column++) {
                const shade = BALL[row + Math.min(DISC - 1, Math.max(0, (column + 0.5 - x + radius) * step | 0))];
                if (shade < 0) continue;
                const tone = shade === 0 ? 0 : (shade + light + BAYER[(line & 3) * 4 + (column & 3)]) | 0;
                cells[line * columns + column] = colors[first + (tone < 0 ? 0 : (tone >= STEPS ? STEPS - 1 : tone))];
            }
        }
    }
}

// Vorgerechnete Kugel: Helligkeitsstufe, 0 am dunklen Rand, -1 außerhalb
const BALL = Float32Array.from({ length: DISC * DISC }, (_, cell) => {
    const x = ((cell % DISC) + 0.5) / DISC * 2 - 1;
    const y = (Math.floor(cell / DISC) + 0.5) / DISC * 2 - 1;
    const inside = 1 - x * x - y * y;
    if (inside <= 0) return -1;
    if (inside < 0.13) return 0;
    const facing = Math.max(0, -0.5 * x - 0.56 * y + 0.66 * Math.sqrt(inside));
    return 1 + facing ** 1.2 * (STEPS - 3.5) + (facing > 0.95 ? 3 : 0);
});

const shape = (place) => Float32Array.from(Array.from({ length: BALLS }, (_, ball) => place(ball)).flat());

const CUBE = (() => {
    const list = [];
    for (let i = 0; i < 64; i++) {
        const at = [i & 3, (i >> 2) & 3, i >> 4];
        if (at.some((value) => value === 0 || value === 3)) list.push(at.map((value) => (value - 1.5) * 0.52)); // nur die Schale
    }
    return Float32Array.from(list.flat());
})();
const SPHERE = shape((ball) => {
    const y = 1 - (ball + 0.5) / BALLS * 2;
    const ring = Math.sqrt(1 - y * y);
    const angle = ball * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
});
const RING = shape((ball) => {
    const around = Math.floor(ball / 4) / 14 * 2 * Math.PI;
    const tube = (ball & 3) / 4 * 2 * Math.PI + around * 2;
    const far = 0.86 + 0.3 * Math.cos(tube);
    return [Math.cos(around) * far, 0.3 * Math.sin(tube), Math.sin(around) * far];
});
const HELIX = shape((ball) => {
    const step = ball >> 1;
    const angle = step / 28 * 3.4 * Math.PI + (ball & 1) * Math.PI;
    return [Math.cos(angle) * 0.62, (step - 13.5) / 13.5 * 1.15, Math.sin(angle) * 0.62];
});
const CLOTH = shape((ball) => [((ball % 8) - 3.5) * 0.31, 0, (Math.floor(ball / 8) - 3) * 0.34]);
const FORMATIONS = [CUBE, SPHERE, RING, HELIX, CLOTH];
