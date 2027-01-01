// === js/visuals/dse/atari/lissajous-bobs.js ===
// Drei Ketten aus Bobs jagen sich auf einer verknoteten Bahn im Raum, je eine pro Stimme des YM2149.
// Der ST hat weder Blitter noch Sprites: Jeder Bob liegt in jeder Größe fertig gerastert bereit und
// wird nur noch kopiert, die hinteren zuerst. Fünf Töne je Kette ergeben mit dem durchsichtigen
// Register genau die 16 Farben des Shifters, der Timer B färbt sie von oben nach unten um.
//
// Im Climax rücken die Bobs dicht zusammen wie beim alten Trick der „unbegrenzten Bobs“, der dieselben
// Bilder reihum stehen lässt.

import { BAYER, ColorFade, Pace, ShifterField, Voices, approach, clamp01, lerp, smoothstep, turner } from './atari-kit.js';

const CHAINS = 3;
const LINKS = 32;                  // Bobs je Kette im Climax, sonst die Hälfte
const LENGTH = 0.285;              // so viel der Bahn belegt eine Kette
const TONES = 5;
const MORPH_SECONDS = 1.2;

// Farbwelt: die Töne der drei Ketten oben im Bild, dann unten
const WORLDS = [
    [0x210, 0x530, 0x750, 0x773, 0x777, 0x012, 0x024, 0x047, 0x367, 0x777, 0x202, 0x404, 0x716, 0x756, 0x777,
        0x200, 0x400, 0x720, 0x755, 0x777, 0x021, 0x042, 0x164, 0x575, 0x777, 0x102, 0x304, 0x527, 0x747, 0x777],
    [0x020, 0x140, 0x370, 0x673, 0x777, 0x003, 0x115, 0x337, 0x667, 0x777, 0x310, 0x620, 0x751, 0x774, 0x777,
        0x011, 0x033, 0x065, 0x476, 0x777, 0x102, 0x304, 0x617, 0x757, 0x777, 0x200, 0x501, 0x713, 0x755, 0x777],
    [0x111, 0x333, 0x555, 0x666, 0x777, 0x200, 0x500, 0x721, 0x754, 0x777, 0x012, 0x025, 0x147, 0x467, 0x777,
        0x111, 0x223, 0x445, 0x667, 0x777, 0x201, 0x403, 0x715, 0x757, 0x777, 0x010, 0x032, 0x163, 0x575, 0x777],
    [0x001, 0x012, 0x124, 0x346, 0x567, 0x001, 0x112, 0x224, 0x446, 0x667, 0x001, 0x102, 0x214, 0x436, 0x657,
        0x001, 0x012, 0x023, 0x245, 0x467, 0x001, 0x012, 0x124, 0x346, 0x567, 0x001, 0x102, 0x203, 0x425, 0x647]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

// Geschlossene Bahnen für a von 0 bis 2π, etwa so groß wie die Einheitskugel
const KNOTS = [
    (a) => [1.15 * Math.sin(3 * a + 0.6), 0.85 * Math.sin(2 * a), 0.7 * Math.sin(5 * a + 0.9)],
    (a) => [(2 + Math.cos(3 * a)) * Math.cos(2 * a) / 2.6, (2 + Math.cos(3 * a)) * Math.sin(2 * a) / 2.6, 0.6 * Math.sin(3 * a)],
    (a) => [0.85 * Math.cos(a) + 0.3 * Math.cos(3 * a), 0.85 * Math.sin(a) - 0.3 * Math.sin(3 * a), 0.95 * Math.sin(2 * a)],
    (a) => [1.2 * Math.sin(2 * a), 0.9 * Math.sin(3 * a + 0.4), 0.75 * Math.cos(4 * a)],
    (a) => [(2 + Math.cos(2 * a)) * Math.cos(3 * a) / 2.7, (2 + Math.cos(2 * a)) * Math.sin(3 * a) / 2.7, 0.65 * Math.sin(4 * a)]
];

export class AtariBobs {
    constructor() {
        this.name = 'Atari ST Bobs';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField(true);

        this.angles = [0.3, 0, 0];
        this.turn = 0;
        this.head = 0;
        this.speed = 1;
        this.path = 0;
        this.knot = 0;
        this.from = 0;
        this.morphAge = Infinity;
        this.links = LINKS / 2;            // Bobs je Kette, im Climax mehr
        this.waveAge = Infinity;           // ein Beat läuft als Verdickung durch die Ketten
        this.waveStrength = 0;
        this.bobs = Array.from({ length: CHAINS * LINKS }, (_, bob) => ({ bob, chain: Math.floor(bob / LINKS), link: bob % LINKS, x: 0, y: 0, z: 0, radius: 0, glow: 0 }));
        this.space = [0, 0, 0];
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
        this.project(w, h);
        this.bobs.sort((a, b) => b.z - a.z || a.bob - b.bob);
        for (const bob of this.bobs) this.paintBob(bob);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.waveAge = 0;
        this.waveStrength = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 8 === 0) {
            this.from = this.knot;
            this.knot = (this.knot + 1) % KNOTS.length;
            this.morphAge = 0;
        }
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace, angles } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.45 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.7, 1.5, tension) * calm - this.speed) * approach(0.4, dt);
        const step = dt * this.speed;
        this.head += step * 0.1 * (1 + 0.8 * pace.impulse);
        this.turn += step;
        this.path += step;
        angles[0] = 0.35 + 0.4 * Math.sin(this.turn * 0.37);
        angles[1] = this.turn * 0.55;
        angles[2] = 0.3 * Math.sin(this.turn * 0.29 + 1);
        this.waveAge += dt;
        this.morphAge += dt;
        const links = { buildup: LINKS * 0.7, climax: LINKS }[state] ?? LINKS / 2;
        this.links += (links - this.links) * approach(0.5, dt);
    }

    project(w, h) {
        const { pace, voices, space } = this;
        const minimum = Math.min(w, h);
        const size = minimum * (0.32 + 0.02 * pace.tension) * (0.4 + 0.6 * pace.visibility);
        const middleX = w / 2 + Math.sin(this.path * 0.31) * Math.max(0, w / 2 - minimum * 0.42) * 0.55;
        const middleY = h * 0.47 + Math.sin(this.path * 0.43 + 1) * h * 0.035;
        const rotate = turner(this.angles);
        const share = smoothstep(0, MORPH_SECONDS, this.morphAge);
        const spacing = LENGTH / this.links;
        const wave = this.waveAge * 2.6;
        for (const item of this.bobs) {
            const { chain, link } = item;
            const a = (this.head + chain / CHAINS - link * spacing) * 2 * Math.PI;
            let [x, y, z] = KNOTS[this.knot](a);
            if (share < 1) {
                const old = KNOTS[this.from](a);
                [x, y, z] = [lerp(old[0], x, share), lerp(old[1], y, share), lerp(old[2], z, share)];
            }
            rotate(x, y, z, space);
            const scale = 3.2 / (3.2 + space[2]);
            const near = Math.max(0, 1 - Math.abs(link / this.links - wave) * 6) * this.waveStrength;
            const tail = 1 - 0.45 * link / this.links;
            item.x = middleX + space[0] * size * scale;
            item.y = middleY + space[1] * size * scale;
            item.z = space[2];
            item.glow = near;
            item.radius = minimum * 0.038 * scale * tail * (0.72 + 0.5 * voices.levels[chain] + 0.3 * near) * clamp01(this.links - link) * pace.visibility ** 0.5;
        }
    }

    paintBob({ chain, x, y, z, radius, glow }) {
        const { field } = this;
        const size = Math.min(SIZES - 1, Math.round(radius * 2));
        if (size < 2) return;
        const { cells, columns, rows } = field;
        const { wide, tones } = bobPicture(size);
        const left = Math.round(x - wide / 2);
        const upper = Math.round(y - wide / 2);
        field.use(left, upper, left + wide, upper + wide);
        // Ferne Bobs sind einen Ton dunkler, die Welle macht sie einen heller.
        const lift = glow > 0.35 ? 1 : (z > 0.45 ? -1 : 0);
        for (let row = Math.max(0, -upper); row < wide && upper + row < rows; row++) {
            const out = (upper + row) * columns + left;
            for (let i = Math.max(0, -left); i < wide && left + i < columns; i++) {
                const tone = tones[row * wide + i];
                if (tone >= 0) cells[out + i] = 1 + chain * TONES + Math.min(TONES - 1, Math.max(0, tone === 0 ? 0 : tone + lift));
            }
        }
    }
}

// Fertig gerasterte Kugel, deren Durchmesser size Pixel misst: Ton je Pixel, -1 außerhalb. Der
// Dither gehört zum Bob und wandert mit ihm.
const SIZES = 40;
const pictures = [];

function bobPicture(size) {
    if (pictures[size]) return pictures[size];
    const tones = new Int8Array(size * size).fill(-1);
    for (let row = 0; row < size; row++) {
        for (let i = 0; i < size; i++) {
            const x = (i + 0.5) / size * 2 - 1;
            const y = (row + 0.5) / size * 2 - 1;
            const inside = 1 - x * x - y * y;
            if (inside <= 0) continue;
            const facing = Math.max(0, -0.5 * x - 0.58 * y + 0.64 * Math.sqrt(inside));
            const tone = facing > 0.94 ? TONES - 1 : Math.min(TONES - 2, 0.35 + facing ** 1.1 * 3.4 + BAYER[(row & 3) * 4 + (i & 3)] * 0.9);
            tones[row * size + i] = inside < 0.12 ? 0 : tone;
        }
    }
    return (pictures[size] = { wide: size, tones });
}
