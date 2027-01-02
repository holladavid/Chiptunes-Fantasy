// === js/visuals/dse/amiga/boing-ball.js ===
// Der karierte Ball, mit dem 1984 alles anfing. Wie damals wird die Kugel nicht neu gerechnet: Eine
// Tabelle kennt für jeden Punkt der Scheibe Längen- und Breitengrad, gedreht wird nur der Längengrad.
//
// Der Ball hört auf das Tempo. Aus den letzten Beats schätzt er, wann der nächste kommt, und wählt
// jeden Sprung so hoch, dass er genau dann aufschlägt.

import { BAYER, ColorFade, FREE, OcsField, Pace, Voices, castShadow, dim, hash, lerp, once, ramp, smoothstep } from './amiga-kit.js';

export const TABLE = 192;             // Kantenlänge der Kugeltabelle
export const SEGMENTS = 16;           // Karos rund um den Äquator
const BANDS = 8;               // Karos von Pol zu Pol
export const STEPS = 14;
const TILT = -0.3;             // Neigung der Drehachse
const FLOOR = 0.89;
const CALM_JUMP = 0.95;        // Sekunden je Sprung, solange kein Beat zu hören ist
const TRAILS = 3;
const TRAIL_SECONDS = 0.06;
const SPARKS = 16;

const WORLDS = [
    [...ramp([0x300, 0x800, 0xe00, 0xf21, 0xfa8], STEPS), ...ramp([0x446, 0x88a, 0xccd, 0xfff, 0xfff], STEPS)],
    [...ramp([0x103, 0x317, 0x63b, 0x86e, 0xcaf], STEPS), ...ramp([0x135, 0x369, 0x8ac, 0xadf, 0xeff], STEPS)]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 1;

export class AmigaBoingBall {
    constructor() {
        this.name = 'Amiga Boing Ball';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.time = 0;
        this.spin = 0;                 // in Umdrehungen
        this.direction = 1;
        this.across = 0.3;             // 0 bis 1 zwischen den Wänden
        this.jumpStart = 0;
        this.jumpLength = CALM_JUMP;
        this.landing = -1;             // Zeit des letzten Aufschlags
        this.landingForce = 0;
        this.lastBeat = -10;
        this.beatGap = 0;              // geschätzter Abstand der Beats, 0 = unbekannt
        this.flash = 0;
        this.trails = [];
        this.trailTime = 0;
        this.sparkX = 0;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (field.fit(w, h)) this.trails.length = 0;
        if (pace.level > 0) this.hit();
        this.move(state, metrics);
        field.wipe();

        const minimum = Math.min(w, h);
        const radius = Math.max(3, minimum * (0.2 + 0.018 * pace.tension + 0.012 * this.flash));
        const ground = h * FLOOR;
        const { x, y, soft, squash, away } = this.locate(w, h, radius, ground, state);

        this.ball(x, y, radius * (1 + 0.1 * soft), radius * squash, this.spin);
        this.leaveTrails(x, y, radius, state);
        this.splash(ground, minimum, w);
        if (away < radius) this.shade(x, ground, radius, Math.max(0, ground - y - radius) / h);
        field.draw(ctx, w);
    }

    // Mitte des Balls und wie stark ihn der Aufschlag gerade staucht
    locate(w, h, radius, ground, state) {
        const { visibility } = this.pace;
        const share = (this.time - this.jumpStart) / this.jumpLength;
        const lift = Math.min(ground - radius * 2 - h * 0.03, h * 0.5 * this.jumpLength ** 2) * 4 * share * (1 - share);
        const soft = Math.exp(-(this.time - this.landing) / 0.07) * this.landingForce;
        const squash = 1 - 0.2 * soft;
        // Beim Ein- und Ausblenden fällt der Ball von oben ins Bild und unten wieder hinaus.
        const away = (1 - visibility) ** 1.6 * (h + radius) * (state === 'stopping' ? 1.3 : -1.3);
        return { x: lerp(radius, w - radius, this.across), y: ground - Math.max(0, lift) - radius * squash + away, soft, squash, away };
    }

    // Merkt sich das Tempo der Beats
    hit() {
        const gap = this.time - this.lastBeat;
        this.lastBeat = this.time;
        this.flash = this.pace.level / 3;
        if (gap < 0.2 || gap > 1.4) return;
        this.beatGap += (gap - this.beatGap) * (this.beatGap === 0 ? 1 : 0.35);
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.55 : 1;
        this.time += dt;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        this.flash *= Math.exp(-dt / 0.18);
        this.spin += this.direction * dt * calm * lerp(0.42, 1.05, tension) * (1 + 0.5 * pace.impulse);
        this.across += this.direction * dt * calm * lerp(0.13, 0.26, tension);
        if (this.across > 1 || this.across < 0) {      // Wand: Richtung und Drehsinn kehren sich um
            this.across = Math.min(1, Math.max(0, this.across));
            this.direction = -this.direction;
        }
        if (this.time - this.jumpStart >= this.jumpLength) this.land();
    }

    land() {
        this.landing = this.time;
        this.landingForce = Math.min(1, this.jumpLength ** 1.5);
        this.sparkX = this.across;
        this.jumpStart = this.time;
        this.jumpLength = this.nextJump();
    }

    // Bis zum nächsten passenden Beat, zwischen 0,55 und 1,15 Sekunden
    nextJump() {
        const { time, lastBeat, beatGap } = this;
        if (beatGap === 0 || time - lastBeat > 2.5) return CALM_JUMP;
        const next = lastBeat + Math.ceil((time + 0.55 - lastBeat) / beatGap) * beatGap - time;
        return Math.min(1.15, next);
    }

    ball(x, y, radiusX, radiusY, spin) {
        const { field, colors: { colors }, voices } = this;
        const { cells, columns } = field;
        const { turns, bands, shades } = sphere();
        const { left, right, first, last } = field.use(x - radiusX, y - radiusY, x + radiusX, y + radiusY);
        const turn = Math.round(spin * 1024) + 1024 * 4096;
        const light = 0.8 * this.flash + 0.9 * (voices.levels[0] + voices.levels[1]) - 0.6;
        for (let line = first; line < last; line++) {
            const row = Math.floor((line + 0.5 - y) / radiusY * (TABLE / 2) + TABLE / 2);
            if (row < 0 || row >= TABLE) continue;
            for (let column = left; column < right; column++) {
                const place = Math.floor((column + 0.5 - x) / radiusX * (TABLE / 2) + TABLE / 2);
                if (place < 0 || place >= TABLE) continue;
                const at = row * TABLE + place;
                const shade = shades[at];
                if (shade < 0) continue;
                const segment = ((turns[at] + turn) & 1023) * SEGMENTS >> 10;
                const isWhite = (segment + bands[at]) & 1;
                const level = (shade + light + BAYER[(line & 3) * 4 + (column & 3)]) | 0;
                cells[line * columns + column] = colors[(isWhite ? STEPS : 0) + (level < 0 ? 0 : (level >= STEPS ? STEPS - 1 : level))];
            }
        }
    }

    // Nachbilder: jede zweite Zeile, halb so hell, nur wo noch nichts steht
    leaveTrails(x, y, radius, state) {
        const { trails, field, colors: { colors }, pace } = this;
        const { cells, columns } = field;
        this.trailTime += pace.dt;
        if (this.trailTime >= TRAIL_SECONDS) {
            this.trailTime %= TRAIL_SECONDS;
            trails.unshift([x, y]);
            trails.length = Math.min(trails.length, TRAILS);
        }
        const strength = state === 'climax' ? 1 : (state === 'buildup' ? 0.6 : 0);
        if (strength === 0) return;
        trails.forEach(([oldX, oldY], age) => {
            const color = dim(colors[4], (0.95 - age * 0.25) * strength);
            const small = radius * (0.97 - age * 0.05);
            const { first, last } = field.use(oldX - small, oldY - small, oldX + small, oldY + small);
            for (let line = first + (first & 1); line < last; line += 2) {
                const half = Math.sqrt(Math.max(0, small * small - (line - oldY) ** 2));
                for (let column = Math.max(0, Math.ceil(oldX - half)); column < Math.min(columns, oldX + half); column++) {
                    if (cells[line * columns + column] === FREE) cells[line * columns + column] = color;
                }
            }
        });
    }

    // Funken beim Aufschlag, je härter, desto weiter
    splash(ground, minimum, w) {
        const { field, colors: { colors } } = this;
        const age = this.time - this.landing;
        if (age > 0.45 || this.landing < 0) return;
        const size = Math.max(1, Math.round(minimum / 110));
        for (let i = 0; i < SPARKS; i++) {
            const side = i & 1 ? 1 : -1;
            const force = (0.3 + 0.7 * hash(i * 5 + Math.floor(this.landing * 50))) * this.landingForce;
            const x = Math.round(lerp(minimum * 0.2, w - minimum * 0.2, this.sparkX) + side * (minimum * 0.12 + age * minimum * 0.9 * force));
            const y = Math.round(ground - (age * 1.5 - age * age * 4.4) * minimum * 0.75 * force);
            const color = colors[(i % 3 === 0 ? 0 : STEPS) + Math.round(smoothstep(0.5, 0, age) * (STEPS - 1))];
            const { left, right, first, last } = field.use(x, y, x + size, y + size);
            for (let row = first; row < last; row++) {
                for (let column = left; column < right; column++) field.cells[row * w + column] = color;
            }
        }
    }

    // Je höher der Ball, desto weiter rückt sein Schatten ab und desto kleiner wird er.
    shade(x, ground, radius, height) {
        const spread = radius * (1.02 - 0.5 * height);
        const middle = x + height * radius * 1.4;
        this.field.use(middle - spread, ground - spread * 0.2, middle + spread, ground + spread * 0.2);
        castShadow(this.field, middle, ground, spread, spread * 0.2);
    }
}

// Kugeltabelle: Längengrad in 1024stel, Breitenband, Helligkeit. shades < 0: außerhalb der Scheibe
export const sphere = once(() => {
    const turns = new Uint16Array(TABLE * TABLE);
    const bands = new Uint8Array(TABLE * TABLE);
    const shades = new Float32Array(TABLE * TABLE).fill(-1);
    for (let row = 0; row < TABLE; row++) {
        for (let column = 0; column < TABLE; column++) {
            const x = (column + 0.5) / TABLE * 2 - 1;
            const y = (row + 0.5) / TABLE * 2 - 1;
            const inside = 1 - x * x - y * y;
            if (inside < 0) continue;
            const z = Math.sqrt(inside);
            const tiltedX = x * Math.cos(TILT) - y * Math.sin(TILT);
            const tiltedY = x * Math.sin(TILT) + y * Math.cos(TILT);
            const at = row * TABLE + column;
            turns[at] = Math.floor((Math.atan2(tiltedX, z) / (2 * Math.PI) + 1) * 1024) & 1023;
            bands[at] = Math.min(BANDS - 1, Math.floor((Math.asin(tiltedY) / Math.PI + 0.5) * BANDS));
            const facing = -0.45 * x - 0.55 * y + 0.7 * z;
            const rim = 0.12 * (1 - z) ** 3;               // etwas Licht von hinten
            shades[at] = (0.06 + 0.72 * Math.max(0, facing) + rim + (facing > 0.955 ? 0.35 : 0)) * (STEPS - 1);
        }
    }
    return { turns, bands, shades };
});
