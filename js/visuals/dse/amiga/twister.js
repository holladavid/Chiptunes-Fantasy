// === js/visuals/dse/amiga/twister.js ===
// Zwei verdrehte Balken. Für jede Rasterzeile steht der Querschnitt in einem anderen Winkel; daraus
// folgt, welche Seiten zu sehen sind und wie breit. Jede Seite trägt ein Relief und bekommt Licht,
// je nachdem, wohin sie schaut.
//
// Die Seiten gehören Paulas vier Stimmen. Verdreht wird nur so weit, dass eine Seite über mindestens
// zwei Dutzend Zeilen läuft: So bleibt der Balken auch im Climax ein Körper.

import { BAYER, ColorFade, OcsField, Pace, Voices, approach, clamp01, lerp, ramp, smoothstep } from './amiga-kit.js';

const STEPS = 14;
const TILE = 32;                    // Kantenlänge eines Reliefs
const SIDES = [4, 3, 5];            // Querschnitte, die sich ablösen
const TIGHTEST = 0.062;             // größte Verdrehung in Bogenmaß je Zeile
const LIGHT = -0.55;                // Licht kommt von links vorn

const WORLDS = [
    [[0x012, 0x058, 0x2af, 0xbef], [0x200, 0x902, 0xf53, 0xfcb], [0x210, 0x960, 0xfb2, 0xffb], [0x011, 0x064, 0x1c9, 0xbfe]],
    [[0x103, 0x539, 0xa6e, 0xecf], [0x013, 0x15a, 0x4bf, 0xcff], [0x202, 0x926, 0xf6b, 0xfcd], [0x111, 0x455, 0x9ab, 0xeff]],
    [[0x200, 0x810, 0xf51, 0xfca], [0x210, 0x850, 0xea2, 0xfeb], [0x101, 0x614, 0xc38, 0xfad], [0x112, 0x446, 0x99b, 0xeef]],
    [[0x001, 0x014, 0x148, 0x48c], [0x001, 0x113, 0x337, 0x77b], [0x001, 0x014, 0x148, 0x48c], [0x001, 0x113, 0x337, 0x77b]]
].map((faces) => Uint16Array.from(faces.flatMap((stops) => [...ramp(stops, STEPS)])));
const NIGHT = 3;

export class AmigaTwister {
    constructor() {
        this.name = 'Amiga Twister';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.turn = 0;
        this.speed = 1;
        this.direction = 1;
        this.phase = 0;
        this.climb = 0;               // das Relief wandert an den Seiten hoch
        this.tight = 0.01;
        this.shape = 0;
        this.lastShape = 0;
        this.shapeShare = 1;          // der neue Querschnitt läuft von oben nach unten durch
        this.relief = 0;
        this.kick = 0;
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
        const minimum = Math.min(w, h);
        const isWide = w > h * 1.05;
        const thick = minimum * (isWide ? 0.115 : 0.15);
        const places = isWide ? [0.17, 0.83] : [0.5];
        places.forEach((place, bar) => {
            field.use(w * place - thick * 2.4, 0, w * place + thick * 2.4, h);
            this.paintBar(w, h, w * place, thick, bar);
        });
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.kick = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.direction = -this.direction;
        if (pace.count % 8 !== 0) return;
        this.colors.go((this.colors.next + 1) % NIGHT);
        this.relief = (this.relief + 1) % RELIEFS.length;
        this.lastShape = this.shape;
        this.shape = (this.shape + 1) % SIDES.length;
        this.shapeShare = 0;
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        const speed = this.direction * lerp(0.7, 1.7, tension) * calm;
        this.speed += (speed - this.speed) * approach(0.35, dt);
        this.turn += this.speed * (1 + 1.2 * pace.impulse) * dt;
        this.phase += dt * calm * lerp(0.7, 1.5, tension);
        this.climb += dt * calm * lerp(9, 26, tension);
        this.kick *= Math.exp(-dt / 0.2);
        this.tight += (lerp(0.012, TIGHTEST * 0.55, tension) * calm - this.tight) * approach(0.8, dt);
        this.shapeShare = Math.min(1, this.shapeShare + dt / 0.8);
    }

    paintBar(w, h, home, thick, bar) {
        const { field: { cells }, colors: { colors }, voices, pace, phase, kick } = this;
        const mirror = bar === 0 ? 1 : -1;
        const relief = RELIEFS[this.relief];
        const lead = pace.visibility * (h + 24) - 12;      // Beim Ein- und Ausblenden wächst der Balken.
        let angle = this.turn * mirror + bar * 0.6;
        for (let y = 0; y < h; y++) {
            const place = y / h;
            // Zwei langsame Wellen verdrehen den Balken, ein Beat gibt einen Ruck dazu.
            const twist = this.tight * (1.1 * Math.sin(place * 4 + phase) + 0.7 * Math.sin(place * 7.5 - phase * 1.4))
                + 0.022 * kick * Math.sin(place * 11 + phase * 4);
            angle += Math.max(-TIGHTEST, Math.min(TIGHTEST, twist)) * mirror;
            const end = Math.min(1, ((bar === 0 ? lead - y : lead - (h - y)) + 12) / 12);
            if (end <= 0) continue;

            const sides = SIDES[place < this.shapeShare ? this.shape : this.lastShape];
            const level = voices.at(place);
            const reach = thick * (0.86 + 0.34 * level + 0.1 * Math.sin(place * 9 - phase * 2) * pace.tension + 0.1 * kick) * end;
            const middle = home + mirror * thick * 0.4 * Math.sin(place * 3.4 + phase * 1.1) * (0.4 + pace.tension);
            const out = y * w;
            const row = (Math.floor(y + this.climb) & (TILE - 1)) * TILE;
            const pattern = (y & 3) * 4;
            let left = Infinity;
            let right = -Infinity;
            for (let side = 0; side < sides; side++) {
                const from = angle + side / sides * 2 * Math.PI;
                const to = from + 2 * Math.PI / sides;
                const start = middle + Math.sin(from) * reach;
                const stop = middle + Math.sin(to) * reach;
                if (stop - start < 0.5) continue;              // abgewandt
                const facing = (from + to) / 2;                // 0 = schaut nach vorn
                const shade = STEPS * (0.1 + 0.62 * Math.max(0, Math.cos(facing - LIGHT)) ** 1.3) + 3.2 * level - 2 + 1.5 * kick;
                const first = (side & 3) * STEPS;
                const step = TILE / (stop - start);
                const last = Math.min(w, Math.ceil(stop - 0.5));
                for (let x = Math.max(0, Math.ceil(start - 0.5)); x < last; x++) {
                    const across = Math.min(TILE - 1, (x + 0.5 - start) * step | 0);
                    const tone = (shade + relief[row + across] + BAYER[pattern + (x & 3)]) | 0;
                    cells[out + x] = colors[first + (tone < 0 ? 0 : (tone >= STEPS ? STEPS - 1 : tone))];
                }
                left = Math.min(left, start);
                right = Math.max(right, stop);
            }
            // Schwarzer Rand, damit der Balken vor jedem Hintergrund steht
            for (const x of [Math.ceil(left - 0.5) - 1, Math.ceil(right - 0.5)]) if (x >= 0 && x < w) cells[out + x] = 0x000;
        }
    }
}

// Relief einer Seite als Abweichung von ihrer Grundhelligkeit, in Stufen
function carve(shape) {
    const cells = new Float32Array(TILE * TILE);
    for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
            const edge = Math.min(x, TILE - 1 - x);
            const rail = edge < 1 ? 3.4 : (edge < 3 ? 1.2 : (edge < 4 ? -2.2 : 0)); // Kante mit Glanz und Fuge
            cells[y * TILE + x] = edge < 4 ? rail : shape(x - 15.5, y - 15.5, x, y);
        }
    }
    return cells;
}

const RELIEFS = [
    // Platten mit Niete
    carve((dx, dy, x, y) => {
        if (y === 0) return 2.4;
        if (y === TILE - 1) return -3;
        const distance = Math.hypot(dx, dy);
        return distance < 5.5 ? clamp01(0.55 - (dx + dy) / 11) * 6 - 2 : (distance < 6.8 ? -2.4 : 0);
    }),
    // Pfeile, die am Balken hochlaufen
    carve((dx, dy, x, y) => {
        const place = (y + Math.abs(dx)) % 16;
        return place < 1 ? 2.6 : (place < 7 ? 1.2 : (place < 8 ? -2.8 : -0.9));
    }),
    // Rauten
    carve((dx, dy) => {
        const distance = Math.abs(dx) + Math.abs(dy);
        return distance < 11 ? 2.4 - dy * 0.22 - dx * 0.12 : (distance < 12.5 ? -2.6 : -0.4 + smoothstep(12, 26, distance));
    })
];
