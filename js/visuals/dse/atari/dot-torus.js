// === js/visuals/dse/atari/dot-torus.js ===
// Ein Körper aus 1440 einzelnen Punkten. Punkte sind die Königsdisziplin des ST: Der Prozessor setzt
// jeden selbst, und wer die meisten schafft, gewinnt. Hier ist jeder Punkt auch noch beleuchtet, nach
// der Neigung der Fläche, auf der er liegt. Der Timer B lässt die Farbtöne von oben nach unten wandern.
//
// Der Ring gehört den drei Stimmen des YM2149, je ein Drittel. Ihr Pegel bläht den Schlauch auf, ein
// Beat läuft als Wulst um den Ring. Alle vier Schläge formt sich ein neuer Körper.

import { ColorFade, Pace, ShifterField, Voices, approach, clamp01, lerp, smoothstep, turner } from './atari-kit.js';

const RINGS = 90;
const DOTS = 16;                   // Punkte je Ring
const TONES = 7;                   // Helligkeiten der zugewandten Seite, die abgewandte hat vier
const FAR_TONES = 4;
const MORPH_SECONDS = 1.3;
const WAVE_SECONDS = 1.1;

// Farbwelt: abgewandte Seite, zugewandte Seite, Glanz; erst oben im Bild, dann unten
const WORLDS = [
    [0x001, 0x001, 0x012, 0x012, 0x013, 0x025, 0x036, 0x047, 0x157, 0x267, 0x577, 0x777,
        0x001, 0x101, 0x101, 0x202, 0x202, 0x403, 0x504, 0x605, 0x715, 0x726, 0x757, 0x777],
    [0x010, 0x010, 0x010, 0x020, 0x020, 0x130, 0x250, 0x360, 0x571, 0x672, 0x775, 0x777,
        0x001, 0x011, 0x011, 0x012, 0x012, 0x024, 0x035, 0x046, 0x057, 0x167, 0x477, 0x777],
    [0x100, 0x110, 0x110, 0x210, 0x310, 0x420, 0x530, 0x640, 0x751, 0x762, 0x774, 0x777,
        0x100, 0x100, 0x100, 0x200, 0x300, 0x401, 0x501, 0x611, 0x721, 0x732, 0x755, 0x777],
    [0x001, 0x001, 0x001, 0x001, 0x001, 0x012, 0x112, 0x123, 0x234, 0x345, 0x456, 0x567,
        0x001, 0x001, 0x001, 0x001, 0x001, 0x101, 0x112, 0x213, 0x324, 0x435, 0x546, 0x667]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

// Jede Form liefert zu einer Stelle u auf dem Ring die Mitte des Schlauchs und zwei Richtungen quer
// dazu. thick: Halbmesser des Schlauchs.
const FORMS = [
    { thick: 0.36, curve: (a) => [Math.cos(a), 0, Math.sin(a)] },
    { thick: 0.24, curve: (a) => [(2 + Math.cos(3 * a)) * Math.cos(2 * a) / 2.5, 0.55 * Math.sin(3 * a), (2 + Math.cos(3 * a)) * Math.sin(2 * a) / 2.5] },
    { thick: 0.3, curve: (a) => [1.05 * Math.cos(a), 0.42 * Math.sin(2 * a), 0.85 * Math.sin(a)] },
    { thick: 0.22, curve: (a) => [Math.cos(a) * (0.95 + 0.25 * Math.cos(4 * a)), 0.34 * Math.sin(4 * a), Math.sin(a) * (0.95 + 0.25 * Math.cos(4 * a))] }
].map(buildForm);

export class AtariDotTorus {
    constructor() {
        this.name = 'Atari ST Dot Torus';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField(true);

        this.angles = [1.1, 0, 0];
        this.speed = 1;
        this.direction = 1;
        this.path = 0;
        this.stream = 0;                  // die Punkte wandern um den Schlauch
        this.form = 0;
        this.from = 0;
        this.morphAge = Infinity;
        this.waves = Array.from({ length: 3 }, () => ({ age: Infinity, strength: 0 })); // Beats auf dem Ring
        this.nextWave = 0;
        this.space = [0, 0, 0];
        this.facing = [0, 0, 0];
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
        const wave = this.waves[this.nextWave];
        this.nextWave = (this.nextWave + 1) % this.waves.length;
        wave.age = 0;
        wave.strength = pace.level / 3;
        this.direction = pace.count & 2 ? 1 : -1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) {
            this.from = this.form;
            this.form = (this.form + 1) % FORMS.length;
            this.morphAge = 0;
        }
        if (pace.count % 8 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace, angles } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.45 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.6, 1.4, tension) * calm - this.speed) * approach(0.4, dt);
        const turn = dt * this.speed * (1 + 0.9 * pace.impulse);
        angles[0] += turn * 0.42;
        angles[1] += turn * 0.8;
        angles[2] += turn * 0.27 * this.direction;
        this.path += dt * this.speed;
        this.stream += dt * this.speed * 0.8;
        for (const wave of this.waves) wave.age += dt;
        this.morphAge += dt;
    }

    paint(w, h) {
        const { field: { cells, columns, rows }, pace, voices, space, facing } = this;
        const minimum = Math.min(w, h);
        const size = minimum * (0.315 + 0.02 * pace.tension) * (0.35 + 0.65 * pace.visibility);
        const middleX = w / 2 + Math.sin(this.path * 0.5) * Math.max(0, w / 2 - minimum * 0.5) * 0.7;
        const middleY = h * 0.48 + Math.sin(this.path * 0.7 + 1) * h * 0.04;
        const rotate = turner(this.angles);
        const share = smoothstep(0, MORPH_SECONDS, this.morphAge);
        const [old, form] = [FORMS[this.from], FORMS[this.form]];
        const thick = lerp(old.thick, form.thick, share);
        let [left, right, first, last] = [Infinity, -Infinity, Infinity, -Infinity];
        const seen = [];
        for (let ring = 0; ring < RINGS; ring++) {
            const u = ring / RINGS;
            const at = ring * 9;
            const frame = [];
            for (let i = 0; i < 9; i++) frame.push(lerp(old.frames[at + i], form.frames[at + i], share));
            const third = (u * 3) % 3;
            const near = 1 - Math.abs(third - Math.floor(third) - 0.5) * 2;
            let bulge = 0.84 + 0.32 * voices.levels[Math.floor(third)] * smoothstep(0, 0.8, near);
            for (const { age, strength } of this.waves) {
                if (age > WAVE_SECONDS) continue;
                const place = age * 0.85;
                const off = Math.min(Math.abs(u - place), 1 - Math.abs(u - (place % 1)));
                bulge += 0.5 * strength * Math.max(0, 1 - off * 11) * (1 - age / WAVE_SECONDS);
            }
            for (let dot = 0; dot < DOTS; dot++) {
                const around = (dot + (ring & 1) * 0.5) / DOTS * 2 * Math.PI + this.stream;
                const [sin, cos] = [Math.sin(around), Math.cos(around)];
                const outX = frame[3] * cos + frame[6] * sin;
                const outY = frame[4] * cos + frame[7] * sin;
                const outZ = frame[5] * cos + frame[8] * sin;
                rotate(frame[0] + outX * thick * bulge, frame[1] + outY * thick * bulge, frame[2] + outZ * thick * bulge, space);
                rotate(outX, outY, outZ, facing);
                const scale = size * 3 / (3 + space[2]);
                const x = Math.round(middleX + space[0] * scale);
                const y = Math.round(middleY + space[1] * scale);
                if (x < 0 || x >= columns || y < 0 || y >= rows) continue;
                const light = -0.45 * facing[0] - 0.5 * facing[1] - 0.74 * facing[2];
                const isFront = facing[2] < 0.12;
                const tone = isFront
                    ? 1 + FAR_TONES + Math.min(TONES, clamp01(light * 0.8 + 0.24) ** 1.15 * TONES + 0.2 | 0)
                    : 1 + Math.min(FAR_TONES - 1, clamp01(0.95 - space[2] * 0.55) * FAR_TONES * 0.8 | 0);
                seen.push(y * columns + x, tone);
                left = Math.min(left, x);
                right = Math.max(right, x + 2);
                first = Math.min(first, y);
                last = Math.max(last, y + 2);
            }
        }
        if (seen.length === 0) return;
        this.field.use(left, first, right, last);
        // Heller gewinnt: So liegt die Vorderseite vorn, ohne dass jemand sortiert. Die hellsten
        // Punkte sind zwei Pixel groß.
        const plot = (cell, tone) => {
            if (cells[cell] < tone) cells[cell] = tone;
        };
        for (let i = 0; i < seen.length; i += 2) {
            const [cell, tone] = [seen[i], seen[i + 1]];
            plot(cell, tone);
            if (tone <= FAR_TONES + 3 || (cell + 1) % columns === 0) continue;
            plot(cell + 1, tone - 1);
            if (tone <= FAR_TONES + 5 || cell + columns + 1 >= cells.length) continue;
            plot(cell + columns, tone - 1);
            plot(cell + columns + 1, tone - 2);
        }
    }
}

// Rechnet die Bahn einmal vor: je Ring Mitte und zwei Querrichtungen, die sich nicht verdrehen
function buildForm({ thick, curve }) {
    const frames = new Float32Array(RINGS * 9);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => a.map((value) => value / Math.hypot(...a));
    for (let ring = 0; ring < RINGS; ring++) {
        const a = ring / RINGS * 2 * Math.PI;
        const middle = curve(a);
        const ahead = curve(a + 0.01);
        const along = unit(ahead.map((value, axis) => value - middle[axis]));
        const side = unit(cross(along, [0, 1, 0]));
        frames.set([...middle, ...side, ...cross(side, along)], ring * 9);
    }
    return { thick, frames };
}
