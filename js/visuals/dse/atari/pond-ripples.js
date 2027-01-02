// === js/visuals/dse/atari/pond-ripples.js ===
// Ein Seerosenteich, dessen Wasser wirklich schwappt. Unter dem Bild liegt ein Raster aus Höhen, und
// jedes Feld richtet sich nach seinen vier Nachbarn: neue Höhe = halbe Summe der Nachbarn minus alte
// Höhe, dazu ein wenig Reibung. Das sind nur Additionen und Schiebebefehle, das kann ein 68000. Ringe,
// Überlagerung und Echo vom Ufer entstehen daraus von selbst.
//
// Die drei Stimmen des YM2149 tupfen an drei Stellen ins Wasser, je tiefer der Ton, desto länger die
// Wellen. Beats lassen Tropfen fallen. Die Neigung der Wellen wählt den Ton aus einer Rampe, die der
// Timer B vom hellen Horizont zum dunklen Vordergrund hin umfärbt.

import { BAYER, ColorFade, Pace, ShifterField, Voices, clamp01, hash, isLaid, lerp, lineColor, mix } from './atari-kit.js';

const HORIZON = 0.55;
const DEPTH = 1.3;                 // Krümmung der Perspektive
const TONES = 10;                  // Register 1 bis 10: Wasser von dunkel nach hell
const GLINT = 11;                  // Register 11: Glanzpunkt
const LEAF = 12;                   // Register 12 bis 13: Seerosenblatt
const BLOSSOM = 14;                // Register 14 bis 15: Blüte

// Farbwelt: Wasser fern (dunkel, hell), Wasser nah (dunkel, hell), Glanz, Blatt dunkel und hell, Blüte
const WORLDS = [
    [0x014, 0x367, 0x001, 0x146, 0x777, 0x021, 0x152, 0x605, 0x757],
    [0x022, 0x466, 0x001, 0x154, 0x777, 0x020, 0x241, 0x740, 0x775],
    [0x203, 0x756, 0x101, 0x416, 0x777, 0x012, 0x133, 0x725, 0x767],
    [0x001, 0x135, 0x000, 0x013, 0x467, 0x001, 0x012, 0x213, 0x435]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

const SPOTS = [[0.27, 0.42], [0.72, 0.5], [0.5, 0.26]]; // Stelle jeder Stimme: quer, in die Tiefe
// Seerosen: quer, in die Tiefe, Größe, Blüte
const LILIES = [[0.09, 0.62, 1, 1], [0.17, 0.78, 0.8, 0], [0.9, 0.7, 1.1, 1], [0.8, 0.86, 0.7, 0], [0.04, 0.3, 0.8, 0], [0.96, 0.36, 0.9, 1], [0.62, 0.9, 0.75, 0]];

const RADIAN = 1024 / (2 * Math.PI);
const SINE = Float32Array.from({ length: 1024 }, (_, i) => Math.sin(i / RADIAN));

export class AtariPondRipples {
    // columns, rows: Raster des Wassers; stepSeconds: Zeit je Schritt der Wellen; cell: Bildzelle in Pixeln
    constructor({ columns = 128, rows = 56, stepSeconds = 0.02, cell = [2, 1] } = {}) {
        this.name = 'Atari ST Pond Ripples';
        Object.assign(this, { columns, rows, stepSeconds, cell });
        this.pace = new Pace();
        this.voices = new Voices(0.05);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();

        this.water = new Float32Array(columns * rows); // Höhen jetzt
        this.before = new Float32Array(columns * rows); // Höhen einen Schritt zuvor
        this.clock = 0;
        this.time = 0;
        this.phases = new Float32Array(3);
        this.drops = 0;
        this.nextDrop = 0.5;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.floor(h * HORIZON));
        field.fit(w, h, horizon);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        for (let row = 0; row < field.rows; row++) this.paintLine(row, w, h);
        this.paintLilies(w, h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        const strength = pace.level / 3;
        // Schwere Schläge fallen dorthin, wo die Stimmen sitzen, der Reihe nach.
        const [x, z] = SPOTS[pace.count % 3];
        this.drop(x, z, 1 + pace.level, 1.3 * strength + 0.3);
        if (pace.level > 2) this.drop(1 - x, 0.65 - z * 0.5, 3, 0.7);
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    // Drückt eine runde Delle ins Wasser
    drop(x, z, radius, strength) {
        const { water, columns, rows } = this;
        const [column, row] = [Math.round(x * (columns - 1)), Math.round(z * (rows - 1))];
        for (let dz = -radius; dz <= radius; dz++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const share = 1 - (dx * dx + dz * dz) / (radius * radius + 1);
                const [atX, atZ] = [column + dx, row + dz];
                if (share > 0 && atX > 0 && atX < columns - 1 && atZ > 0 && atZ < rows - 1) water[atZ * columns + atX] -= share * strength;
            }
        }
    }

    move(state, metrics) {
        const { pace, voices, phases, stepSeconds } = this;
        const { dt, tension } = pace;
        const isCalm = state === 'afterglow' || state === 'stopping';
        voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.time += dt * (isCalm ? 0.5 : 1);
        for (this.clock += dt; this.clock >= stepSeconds - 1e-6; this.clock -= stepSeconds) {
            for (let voice = 0; voice < 3; voice++) {
                phases[voice] += stepSeconds * lerp(14, 30, pitchOf(metrics?.regs, voice));
                const level = voices.levels[voice] * (isCalm ? 0.35 : lerp(0.6, 1, tension));
                const [x, z] = SPOTS[voice];
                if (level > 0.03) this.drop(x, z, 1, 0.5 * level * Math.sin(phases[voice]));
            }
            // Nieselregen, dichter mit der Spannung
            this.nextDrop -= stepSeconds;
            if (this.nextDrop <= 0) {
                this.drops++;
                this.nextDrop = isCalm ? 1.6 : lerp(0.9, 0.12, tension);
                this.drop(0.04 + 0.92 * hash(this.drops * 2), 0.05 + 0.9 * hash(this.drops * 2 + 1), 1, isCalm ? 0.3 : 0.5);
            }
            this.flow();
        }
    }

    // Ein Schritt der Wellen; der Rand bleibt still und wirft sie zurück.
    flow() {
        const { water, before, columns, rows } = this;
        for (let row = 1; row < rows - 1; row++) {
            for (let cell = row * columns + 1; cell < row * columns + columns - 1; cell++) {
                const next = (water[cell - 1] + water[cell + 1] + water[cell - columns] + water[cell + columns]) * 0.5 - before[cell];
                before[cell] = next * 0.976;
            }
        }
        this.water = before;
        this.before = water;
    }

    paintLine(row, w, h) {
        const { field: { cells, registers, rows }, colors: { colors }, water, columns, time, pace, cell: [wide, tall] } = this;
        const near = (row + 0.5) / rows;
        const line = row * 16;
        const out = row * w;
        if (!isLaid(pace.visibility, near, row)) {
            registers.fill(0, line, line + 16);
            cells.fill(0, out, out + w);
            return;
        }
        const depth = near ** 0.62;
        const dark = lineColor([colors[0], colors[2]], depth, row);
        const light = lineColor([colors[1], colors[3]], depth, row);
        registers[line] = 0x000;
        for (let tone = 0; tone < TONES; tone++) registers[line + 1 + tone] = mix(dark, light, tone / (TONES - 1));
        registers.set(colors.subarray(4, 9), line + GLINT);

        // Vorn liegen die Wellen weit auseinander, am Horizont dicht beisammen.
        const z = this.rowAt((row - row % tall + 0.5) / rows);
        const rowAt = Math.floor(z);
        const shareZ = z - rowAt;
        const base = rowAt * columns;
        const step = viewOf(near) / spanOf(w, h);
        const start = 0.5 - step * w / 2;
        const swell = 0.5 * Math.sin(z * 1.9 + time * 2.2) + 0.35 * Math.sin(z * 3.3 - time * 1.4);
        const steep = 14 + 16 * near;
        const pattern = (row & 3) * 4;
        const glade = Math.min(w * 0.2, h * 0.3) * (0.35 + 0.65 * near); // halbe Breite der Lichtbahn
        const haze = clamp01(1 - near * 5) * 2.2;
        const tilt = 0.05 / (0.3 + near) * RADIAN;
        const sway = (z * 2 + time) * RADIAN;
        for (let x = 0; x < w; x += wide) {
            const at = columnOf(start + x * step, columns);
            const cell = base + (at | 0);
            const share = at - (at | 0);
            // Gefälle zum Betrachter hin, zwischen den Rasterpunkten gemittelt
            const left = water[cell + columns] - water[cell];
            const right = water[cell + columns + 1] - water[cell + 1];
            const across = water[cell + 1] - water[cell];
            const slope = left + (right - left) * share + across * 0.5 + (water[cell] - water[cell + columns + columns]) * shareZ * 0.3;
            const ripple = swell * SINE[(sway + x * tilt) & 1023] + slope * steep;
            const off = (x - w / 2) / glade;
            const shine = off * off < 1 ? (1 - off * off) * (0.22 + 0.5 * near) : 0;
            const level = 2.8 + haze + ripple + shine * 3.4;
            const gleam = level + shine * 1.6 * Math.max(0, ripple) - TONES - 0.8;
            // Ein Wert für die ganze Zelle, der Dither unterscheidet ihre Pixel wieder.
            for (let pixel = x; pixel < Math.min(w, x + wide); pixel++) {
                const threshold = BAYER[pattern + (pixel & 3)];
                const tone = (level + threshold) | 0;
                cells[out + pixel] = gleam > 3 * threshold ? GLINT : 1 + (tone < 0 ? 0 : (tone >= TONES ? TONES - 1 : tone));
            }
        }
    }

    // Zeile im Raster des Wassers, die in dieser Tiefe zu sehen ist
    rowAt(near) {
        return Math.min(this.rows - 2.01, 1 + (1 - near) ** DEPTH * (this.rows - 3));
    }

    // Seerosen treiben auf den Wellen: Blatt mit Kerbe und hellem Rand, manche mit Blüte.
    paintLilies(w, h) {
        const { field, water, pace } = this;
        const { cells, columns, rows } = field;
        const minimum = Math.min(w, h);
        const plot = (x, y, register) => {
            if (x >= 0 && x < columns && y >= 0 && y < rows) cells[y * columns + x] = register;
        };
        for (const [place, depth, size, hasBlossom] of LILIES) {
            if (!isLaid(pace.visibility, depth, 0)) continue;
            const cell = Math.round(this.rowAt(depth)) * this.columns + Math.round(columnOf(0.5 + (place - 0.5) * w / spanOf(w, h) * viewOf(depth), this.columns));
            const lift = Math.max(-2, Math.min(2, water[cell] * 5));
            const tilt = Math.max(-0.35, Math.min(0.35, (water[cell + 1] - water[cell - 1]) * 1.4));
            const wide = minimum * 0.1 * size * (0.35 + 0.65 * depth);
            const flat = wide * 0.34;
            const middleX = Math.round(place * w);
            const middleY = Math.round(depth * rows - lift);
            for (let dy = -Math.ceil(flat); dy <= flat; dy++) {
                for (let dx = -Math.ceil(wide); dx <= wide; dx++) {
                    const far = (dx / wide) ** 2 + (dy / flat) ** 2;
                    if (far > 1 || (dy < 0 && Math.abs(dx - wide * 0.15) < -dy * 0.7)) continue;
                    // Adern laufen vom Stiel nach außen, der vordere Rand liegt im Schatten.
                    const vein = Math.abs(Math.sin(Math.atan2(dy / flat, dx / wide) * 4.5)) < 0.22 && far > 0.06;
                    const isLight = far > 0.78 ? dy < 0 : !vein;
                    plot(middleX + dx, middleY + dy + Math.round(dx * tilt), LEAF + (isLight ? 1 : 0));
                }
            }
            if (!hasBlossom || wide < 5) continue;
            const petal = Math.max(2, Math.round(wide * 0.34));
            const top = middleY - Math.round(flat * 0.2);
            for (let dy = -petal; dy <= petal * 0.4; dy++) {
                for (let dx = -petal; dx <= petal; dx++) {
                    const angle = Math.atan2(dy * 1.4, dx);
                    const reach = petal * (0.72 + 0.28 * Math.abs(Math.cos(angle * 2.5 + 0.8)));
                    const far = Math.hypot(dx, dy * 1.25);
                    if (far <= reach) plot(middleX + dx, top + dy, BLOSSOM + (far < reach * 0.5 || dy < -petal * 0.45 ? 1 : 0));
                }
            }
        }
    }
}

// Anteil des Teichs, der in dieser Tiefe auf spanOf() Pixel passt. Breitere Bühnen zeigen links und
// rechts sein Spiegelbild, damit die Ringe rund bleiben.
const viewOf = (near) => 1 - 0.42 * near;
const spanOf = (w, h) => Math.min(w, h * 2);
const columnOf = (place, columns) => {
    const turn = place - 2 * Math.floor(place / 2);
    return 1 + (turn > 1 ? 2 - turn : turn) * (columns - 3);
};

// Tonhöhe einer Stimme von 0 (tief) bis 1 (hoch) aus ihrem Teiler im YM2149
function pitchOf(regs, voice) {
    if (!regs) return 0.4;
    const period = ((regs[voice * 2 + 1] & 15) << 8) | regs[voice * 2];
    return period > 0 ? clamp01(1 - Math.log2(period / 60) / 5) : 0.4;
}
