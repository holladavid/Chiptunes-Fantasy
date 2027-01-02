// === js/visuals/dse/amiga/parallax-ground.js ===
// Parallax-Boden, wie ihn die großen Amiga-Spiele gezeigt haben: neun Streifen, die sich überlappen,
// jeder mit eigenem Tempo. Hinten Dunst, dann Wiese, ein Bach, ein Steinweg und vorn hohes Gras, das
// sich im Wind legt. Dazwischen stehen Büsche, Steine, Pilze und ein Zaun.
//
// Der Wind kommt aus der Musik: Jeder Streifen hört auf eine von Paulas Stimmen, ein Beat schickt eine
// Böe durchs Bild und lässt Glühwürmchen aufsteigen.

import { BAYER, Bob, ColorFade, FREE, OcsField, Pace, Voices, approach, clamp01, hash, isLaid, lerp, mix, ramp, smoothstep } from './amiga-kit.js';

const HORIZON = 0.55;
export const WIDTH = 512;                       // Breite eines Streifens, Zweierpotenz
const MASK = WIDTH - 1;
export const GRASS = 0;
export const BROOK = 1;
const PATH = 2;
// Lage der Streifen: Unterkante des Horizonts = 0, vorn = 1
const STRIPS = [
    [0.02, GRASS], [0.09, GRASS], [0.18, GRASS], [0.27, BROOK], [0.36, GRASS], [0.47, GRASS], [0.59, PATH], [0.76, GRASS], [0.93, GRASS]
];
const FIREFLIES = 14;
export const SOIL_ROWS = 32;
const GUST_STEP = 4;                     // so viele Bildpunkte legt sich das Gras gemeinsam
const SWELL = Float32Array.from({ length: WIDTH }, (_, x) => Math.sin(x / WIDTH * 2 * Math.PI)); // eine Welle

// Aufbau einer Farbwelt
export const BLADES = 0;                        // Gras: Schatten bis Spitze
export const BLADE_STEPS = 10;
export const STONES = BLADES + BLADE_STEPS;
export const STONE_STEPS = 8;
export const WATERS = STONES + STONE_STEPS;
export const WATER_STEPS = 6;
export const HAZE = WATERS + WATER_STEPS;
export const BLOOM = HAZE + 1;                  // Blüten und Pilzhüte: dunkel, hell
export const SPARK = BLOOM + 2;

const world = (grass, stone, water, haze, bloom, spark) => Uint16Array.from([
    ...ramp(grass, BLADE_STEPS), ...ramp(stone, STONE_STEPS), ...ramp(water, WATER_STEPS), haze, ...bloom, spark
]);
const WORLDS = [
    world([0x020, 0x151, 0x382, 0x8c3, 0xdf8], [0x222, 0x554, 0x987, 0xddb], [0x024, 0x15a, 0x4ad, 0xdff], 0x487, [0xa23, 0xf76], 0xffa),
    world([0x210, 0x620, 0xb52, 0xe94, 0xfe9], [0x212, 0x534, 0x968, 0xdbb], [0x113, 0x347, 0x88b, 0xfdc], 0x856, [0x913, 0xe48], 0xfd6),
    world([0x011, 0x034, 0x167, 0x3b9, 0xafd], [0x112, 0x336, 0x66a, 0xbbe], [0x103, 0x318, 0x74c, 0xecf], 0x237, [0x718, 0xd5c], 0x7fd),
    world([0x112, 0x235, 0x68a, 0xacd, 0xeff], [0x112, 0x446, 0x88a, 0xcde], [0x013, 0x147, 0x48b, 0xcef], 0x68a, [0x625, 0xc7a], 0xeff),
    world([0x001, 0x012, 0x124, 0x246, 0x57a], [0x001, 0x123, 0x346, 0x68a], [0x001, 0x013, 0x136, 0x48b], 0x013, [0x214, 0x537], 0x8ac)
];
const NIGHT = 4;

export const BUSH = new Bob([
    '......44........', '....443344......', '...43332334.44..', '..4333222333434.', '.433322322333334',
    '.332223222232233', '33222122221222323', '.222112211222122.', '..1111111111111..'
]);
export const ROCK = new Bob(['....4444....', '..44433333..', '.4433333222.', '.4333332222.', '433333222211', '333322222111', '.1111111111.']);
export const MUSHROOM = new Bob([
    '...6666....', '..666556...', '.665666655.', '66665566655', '65566655655', '.555555555.', '....443....', '....432....', '....432....', '...44322...'
]);
export const FLOWER = new Bob(['.66.', '6656', '.65.', '..3.', '3.3.', '.33.', '..2.', '..2.']);
export const POST = new Bob(['.443.', '44332', '44332', '43322', '43322', '43322', '43322', '43322', '43322', '33221', '33221']);
// Streifen, Abstand der Wiederholung, Versatz, Größe
const THINGS = [
    [BUSH, 1, 128, 30, 0.8], [BUSH, 2, 256, 90, 1.1], [ROCK, 2, 256, 210, 0.8], [FLOWER, 4, 64, 10, 1.2], [BUSH, 4, 256, 180, 1.6],
    [MUSHROOM, 5, 256, 60, 1.35], [ROCK, 5, 512, 420, 1.5], [POST, 7, 64, 20, 1.5], [MUSHROOM, 7, 256, 170, 1.7], [FLOWER, 7, 128, 100, 1.7], [ROCK, 8, 512, 330, 1.9]
];

export class AmigaParallaxGround {
    constructor() {
        this.name = 'Amiga Parallax Ground';
        this.pace = new Pace();
        this.voices = new Voices(0.1);
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.scroll = 0;
        this.speed = 1;
        this.direction = 1;
        this.time = 0;
        this.gustAge = Infinity;
        this.gustStrength = 0;
        this.strips = null;
        this.sparkCount = 0;
        this.sparks = Array.from({ length: FIREFLIES }, () => ({ age: Infinity, x: 0, near: 0, seed: 0 }));
        this.tones = new Uint16Array(BLADE_STEPS);
        this.things = new Uint16Array(7);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.floor(h * HORIZON));
        const depth = h - horizon;
        field.fit(w, h, horizon);
        if (this.strips?.depth !== depth) this.strips = growStrips(depth);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);

        field.cells.fill(this.colors.colors[HAZE]);
        this.strips.list.forEach((strip, i) => {
            if (strip.kind === GRASS) this.paintGrass(strip, i, w);
            else if (strip.kind === BROOK) this.paintBrook(strip, i, w);
            else this.paintPath(strip, i, w);
            for (const thing of THINGS) if (thing[1] === i) this.placeThing(thing, strip, w, depth);
        });
        this.paintSparks(w, depth);
        this.reveal(w, depth);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace, sparks } = this;
        this.gustAge = 0;
        this.gustStrength = pace.level / 3;
        for (let i = 0; i < pace.level; i++) {
            const spark = sparks[this.sparkCount++ % FIREFLIES];
            const seed = this.sparkCount * 17;
            Object.assign(spark, { age: 0, seed, x: hash(seed), near: 0.3 + 0.65 * hash(seed + 1) });
        }
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 8 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
        if (pace.count % 16 === 0) this.direction = -this.direction;
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.35 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        const speed = this.direction * calm * lerp(38, 125, tension) * (1 + 0.5 * pace.impulse);
        this.speed += (speed - this.speed) * approach(0.6, dt);
        this.scroll += this.speed * dt;
        this.time += dt * calm;
        this.gustAge += dt;
        for (const spark of this.sparks) spark.age += dt;
    }

    // Farben eines Streifens: hinten mischt sich Dunst hinein.
    toneAt(first, count, near, into) {
        const { colors } = this.colors;
        const haze = 0.8 * (1 - near) ** 2.2;
        for (let i = 0; i < count; i++) into[i] = mix(colors[first + i], colors[HAZE], haze);
        return into;
    }

    // Verschiebung im Wind an einer Stelle des Bildes
    wind(x, w, near, index) {
        const gust = this.gustAge < 1.2 ? this.gustStrength * Math.max(0, 1 - Math.abs(x / w - this.gustAge * 1.3 + 0.1) * 5) : 0;
        const breeze = Math.sin(x * 0.035 + this.time * 2.1 + index) + 0.5 * Math.sin(x * 0.09 - this.time * 3.3);
        return (breeze * (0.35 + 1.1 * this.voices.levels[index & 3]) + 4 * gust) * near * 2.2;
    }

    paintGrass(strip, index, w) {
        const { field: { cells } } = this;
        const { base, end, near, blades, tones, soil, length } = strip;
        const colors = this.toneAt(BLADES, BLADE_STEPS, near, this.tones);
        const shift = Math.round(this.scroll * near) + index * 97;
        const slope = 6 / length;
        for (let x = 0, bend = 0; x < w; x++) {
            if (x % GUST_STEP === 0) bend = Math.round(this.wind(x, w, near, index));
            const at = (x + shift) & MASK;
            const bent = (at + bend) & MASK;
            const top = base - blades[bent];
            const tone = tones[bent];
            for (let y = Math.max(0, top); y < end; y++) {
                const down = y - top;
                // Spitzen im Licht, nach unten dunkel; darunter fleckiger Boden
                const level = down < length ? 8.6 - down * slope + tone : soil[(y % SOIL_ROWS) * WIDTH + at] + tone * 0.6;
                const step = (level + BAYER[(y & 3) * 4 + (at & 3)]) | 0;
                cells[y * w + x] = colors[step < 0 ? 0 : (step >= BLADE_STEPS ? BLADE_STEPS - 1 : step)];
            }
        }
    }

    paintBrook(strip, index, w) {
        const { field: { cells }, time } = this;
        const { base, end, near } = strip;
        const colors = this.toneAt(WATERS, WATER_STEPS, near, this.tones);
        const shift = Math.round(this.scroll * near) + index * 97;
        const turn = WIDTH / (2 * Math.PI);
        for (let y = base; y < end; y++) {
            const row = y - base;
            const level = 0.8 + this.voices.levels[index & 3] * 1.4 + row / (end - base) * 1.2;
            const long = Math.round((row * 1.9 + time * 2.4) * turn);
            const short = Math.round((-row * 0.8 - time * 3.1) * turn);
            for (let x = 0; x < w; x++) {
                const at = x + shift;
                const ripple = SWELL[(at * 4 + long) & MASK] + SWELL[(at * 11 + short) & MASK];
                const glint = ripple > 1.45 ? 3 : 0;
                const step = (level + ripple * 0.7 + glint + BAYER[(y & 3) * 4 + (at & 3)]) | 0;
                cells[y * w + x] = row === 0 ? colors[0] : colors[step < 0 ? 0 : (step >= WATER_STEPS ? WATER_STEPS - 1 : step)];
            }
        }
    }

    paintPath(strip, index, w) {
        const { field: { cells } } = this;
        const { base, end, near, slabs, rows } = strip;
        const colors = this.toneAt(STONES, STONE_STEPS, near, this.tones);
        const flash = 1.6 * this.pace.impulse;
        for (let y = base; y < end; y++) {
            const row = y - base;
            // Die Fugen laufen auf den Fluchtpunkt zu: vorn ist der Weg breiter als an der fernen Kante.
            const scale = near / (near + row / rows * 0.17);
            const start = this.scroll * near + index * 97 - w / 2 * scale + WIDTH * 4096;
            for (let x = 0; x < w; x++) {
                const at = (start + x * scale) & MASK;
                const step = (slabs[row * WIDTH + at] + flash + BAYER[(y & 3) * 4 + (at & 3)]) | 0;
                cells[y * w + x] = colors[step >= STONE_STEPS ? STONE_STEPS - 1 : step];
            }
        }
    }

    placeThing([bob, index, spacing, offset, size], strip, w, depth) {
        const { colors: { colors }, things } = this;
        const { base, near, length } = strip;
        const isStone = bob === ROCK || bob === POST;
        const first = isStone ? STONES : BLADES;
        const steps = isStone ? [0, 1, 2, 4, 6] : [0, 1, 3, 5, 8];
        const haze = 0.8 * (1 - near) ** 2.2;
        steps.forEach((step, i) => { things[i] = mix(colors[first + step], colors[HAZE], haze); });
        things[5] = mix(colors[BLOOM], colors[HAZE], haze);
        things[6] = mix(colors[BLOOM + 1], colors[HAZE], haze);
        const scale = size * depth / 115 * (0.55 + 0.9 * near);
        const shift = Math.round(this.scroll * near) + index * 97;
        const sway = isStone ? 0 : this.wind(w / 2, w, near, index) * 0.4;
        const foot = base + Math.round(length * 0.35);
        for (let x = ((offset - shift) % spacing + spacing) % spacing - spacing; x < w + spacing; x += spacing) {
            const which = Math.round((x + shift - offset) / spacing);
            if (hash(which * 7 + index * 131) < 0.25 && bob !== POST) continue;
            bob.paint(this.field, x + sway, foot + Math.round(hash(which + index) * 3 * near), things, scale, hash(which * 3 + index) > 0.5);
        }
        if (bob === POST) this.paintRails(base, w, near, scale, shift);
    }

    // Zwei Latten zwischen den Pfosten
    paintRails(base, w, near, scale, shift) {
        const { field: { cells }, things } = this;
        for (const [height, tall] of [[8.5, 1.6], [4.5, 1.6]]) {
            const rows = Math.max(1, Math.round(tall * scale));
            const top = Math.round(base - height * scale * 0.8);
            for (let row = 0; row < rows; row++) {
                const y = top + row;
                if (y < 0) continue;
                for (let x = 0; x < w; x++) {
                    if (((x + shift) & 63) === 52) continue; // Stoß zweier Latten
                    cells[y * w + x] = row === 0 ? things[4] : things[2];
                }
            }
        }
    }

    paintSparks(w, depth) {
        const { field: { cells }, colors: { colors }, sparks, time } = this;
        for (const { age, x, near, seed } of sparks) {
            if (age > 1.8) continue;
            const column = Math.round(x * w + 7 * Math.sin(time * 2.6 + seed));
            const row = Math.round(near * depth - age * 24 * near - 3 * Math.sin(time * 4 + seed));
            const light = smoothstep(1.8, 0.4, age) * (0.7 + 0.3 * Math.sin(age * 18 + seed));
            for (const [dx, dy, share] of [[0, 0, 1], [1, 0, 0.55], [-1, 0, 0.55], [0, 1, 0.55], [0, -1, 0.55]]) {
                const at = (row + dy) * w + column + dx;
                if (row + dy < 0 || row + dy >= depth || column + dx < 0 || column + dx >= w) continue;
                cells[at] = mix(cells[at], colors[SPARK], clamp01(light * share));
            }
        }
    }

    reveal(w, depth) {
        const { visibility } = this.pace;
        if (visibility >= 1) return;
        for (let y = 0; y < depth; y++) {
            if (!isLaid(visibility, (y + 0.5) / depth, y)) this.field.cells.fill(FREE, y * w, y * w + w);
        }
    }
}

export function growStrips(depth) {
    const size = depth / 115;
    const list = STRIPS.map(([near, kind], index) => {
        const base = Math.round(near * depth);
        const end = index + 1 < STRIPS.length ? Math.min(depth, Math.round(STRIPS[index + 1][0] * depth) + 2) : depth;
        const strip = { near, kind, base, end: Math.max(base + 1, end), length: Math.max(1.5, (2 + 14 * near) * size) };
        if (kind === GRASS) Object.assign(strip, growGrass(index, strip.length, near));
        if (kind === PATH) Object.assign(strip, layPath(strip.end - base));
        return strip;
    });
    return { depth, list };
}

// Halme als schmale Spitzen verschiedener Höhe, in Büscheln
function growGrass(index, length, near) {
    const blades = new Uint8Array(WIDTH);
    const tones = new Float32Array(WIDTH);
    const count = Math.round(WIDTH / (1.6 + 1.5 * near));
    for (let i = 0; i < count; i++) {
        const seed = index * 4001 + i * 7;
        const place = Math.floor(hash(seed) * WIDTH);
        const tuft = 0.45 + 0.55 * Math.sin(place / WIDTH * Math.PI * 14 + index) ** 2;
        const tall = length * (0.25 + 0.9 * hash(seed + 1) ** 1.6) * tuft;
        const half = 0.6 + near * 2.1;
        for (let dx = -Math.ceil(half); dx <= half; dx++) {
            const at = (place + dx) & MASK;
            const height = Math.round(tall * (1 - Math.abs(dx) / (half + 0.8)));
            if (height <= blades[at]) continue;
            blades[at] = height;
            tones[at] = (hash(seed + 2) - 0.5) * 2.4 - dx * 0.5;
        }
    }
    const soil = Float32Array.from({ length: WIDTH * SOIL_ROWS }, (_, cell) => (
        2.6 + 1.1 * hash(((cell % WIDTH) >> 1) * 31 + (Math.floor(cell / WIDTH) >> 1) * 1009 + index)
    ));
    return { blades, tones, soil };
}

// Weg aus drei Reihen Steinplatten mit Fase, nach vorn größer
function layPath(rows) {
    const slabs = new Float32Array(WIDTH * rows);
    const edges = [0, 0.24, 0.55, 1].map((share) => Math.round(share * rows));
    for (let course = 0; course < 3; course++) {
        const count = [32, 24, 16][course];
        const wide = WIDTH / count;
        const tall = edges[course + 1] - edges[course];
        for (let row = 0; row < tall; row++) {
            for (let x = 0; x < WIDTH; x++) {
                const slab = Math.floor(x / wide);
                const inside = x - slab * wide;
                const isJoint = inside < 1 || row === tall - 1;
                const isLit = row === 0 || inside < 2;
                const wear = 1.1 * hash(slab * 13 + course * 401) + 0.7 * hash(x * 3 + row * 911 + course);
                slabs[(edges[course] + row) * WIDTH + x] = isJoint ? 0.2 : (isLit ? 5.2 : 2.4 + wear + course * 0.25);
            }
        }
    }
    return { slabs, rows };
}
