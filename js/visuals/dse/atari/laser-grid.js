// === js/visuals/dse/atari/laser-grid.js ===
// Leuchtendes Gitter bis zum Horizont, gebaut aus dem ältesten Trick des ST: Im Bildspeicher stehen
// nur die Spalten, jede Kachelspalte mit einem eigenen Register. Die waagerechten Linien, die Kacheln
// und alle Bewegung nach vorn entstehen allein dadurch, dass der Timer B die Palette in jeder Zeile neu
// lädt. Der Prozessor bewegt für die Fahrt kein einziges Pixel, nur in Kurven rückt er Zeilen zur Seite.
//
// Die Kacheln sind ein Pegelteppich: Reihe um Reihe gehört einer Stimme des YM2149, der Pegel läuft
// von vorn in die Tiefe. Beats schicken eine Lichtfront hinterher, im Climax wischen Laser darüber.

import { ColorFade, Pace, ShifterField, Voices, approach, clamp01, isLaid, lerp, lineColor, mix, plotLine } from './atari-kit.js';

const HORIZON = 0.55;
const COLUMNS = 8;                 // Register 1 bis 8, danach wiederholen sich die Spalten
const WIRE = 9;                    // Register 9 bis 11: Draht, naher und ferner Schein
const BEAM = 12;                   // Register 12 und 13: Laser und sein Schein
const TILES = 2.3;                 // Kacheln je Bildtiefe
const HISTORY = 64;                // Pegel der letzten gut 1,2 Sekunden
const DELAY = 1.0;                 // so spät kommt ein Pegel am Horizont an

// Farbwelt: Boden fern und nah, Draht fern und nah, Dunst am Horizont, Pegel der Stimmen, Laser
const WORLDS = [
    [0x103, 0x001, 0x506, 0x067, 0x737, 0x705, 0x037, 0x417, 0x577],
    [0x012, 0x001, 0x046, 0x471, 0x377, 0x152, 0x046, 0x460, 0x776],
    [0x201, 0x100, 0x603, 0x760, 0x764, 0x730, 0x702, 0x506, 0x775],
    [0x001, 0x000, 0x013, 0x136, 0x124, 0x014, 0x224, 0x235, 0x467]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;
export const [FLOOR_FAR, FLOOR_NEAR, WIRE_FAR, WIRE_NEAR, HAZE, VOICE] = [0, 1, 2, 3, 4, 5];
const LASER = 8;

export class AtariLaserGrid {
    constructor() {
        this.name = 'Atari ST Laser Grid';
        this.pace = new Pace();
        this.voices = new Voices(0.04);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();

        this.travel = 0;
        this.speed = 1;
        this.sway = 0;
        this.time = 0;
        this.waveAge = Infinity;
        this.waveStrength = 0;
        this.beams = 0;
        this.history = new Float32Array(HISTORY * 3);
        this.now = 0;                  // neuster Platz in history
        this.clock = 0;
        this.line = new Uint16Array(16);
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
        for (let row = 0; row < field.rows; row++) {
            const near = (row + 0.5) / field.rows;
            this.paintColumns(row, near, w, h);
            this.loadLine(row, near);
        }
        this.paintBeams(w, h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.waveAge = 0;
        this.waveStrength = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace, voices, history } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.35 : 1;
        voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(1.6, 4.6, tension) * calm - this.speed) * approach(0.5, dt);
        this.travel = (this.travel + dt * this.speed * (1 + 0.8 * pace.impulse)) % (3 * COLUMNS);
        this.time += dt * calm;
        this.sway += dt * this.speed * 0.17;
        this.waveAge += dt;
        const beams = state === 'climax' ? 1 : 0;
        this.beams += (beams - this.beams) * approach(0.25, dt);
        for (this.clock += dt; this.clock >= 0.02 - 1e-6; this.clock -= 0.02) {
            this.now = (this.now + 1) % HISTORY;
            history.set(voices.levels, this.now * 3);
        }
    }

    // Mitte der Bahn in dieser Tiefe: vorn in Bildmitte, in der Ferne biegt sie ab
    bend(near, w, h) {
        const far = (1 - near) ** 2;
        return w / 2 + Math.sin(this.sway) * far * Math.min(w * 0.25, h * 0.55) + Math.sin(this.sway * 1.7 + near * 3) * far * h * 0.09;
    }

    paintColumns(row, near, w, h) {
        const { cells } = this.field;
        const out = row * w;
        const wide = Math.max(1.5, near * (Math.min(w, h) * 0.18 + 10));
        const middle = this.bend(near, w, h);
        const first = Math.floor(-middle / wide);
        const core = near > 0.55 ? 1 : 0;
        const glow = Math.floor(near * 3.4);
        for (let column = first, left = 0; left < w; column++) {
            const right = Math.min(w, Math.max(left, Math.round(middle + (column + 1) * wide)));
            cells.fill(1 + (((column + COLUMNS / 2) % COLUMNS) + COLUMNS) % COLUMNS, out + left, out + right);
            left = right;
        }
        for (let column = first; ; column++) {
            const x = Math.round(middle + column * wide);
            if (x - glow * 2 > w) break;
            for (let i = -glow * 2 - 1; i <= glow * 2 + 1 + core; i++) {
                if (x + i < 0 || x + i >= w) continue;
                const away = i < 0 ? -i : Math.max(0, i - core);
                const register = away === 0 ? WIRE : (away <= glow ? WIRE + 1 : WIRE + 2);
                if (away > 0 && glow === 0) continue;
                if (cells[out + x + i] < WIRE || cells[out + x + i] > register) cells[out + x + i] = register;
            }
        }
    }

    // Die 16 Register dieser Zeile: Hier entstehen Kacheln, Querlinien und Lichtfront.
    loadLine(row, near) {
        const { field, colors: { colors, light }, history, pace, line, time } = this;
        const { rows, registers } = field;
        if (!isLaid(pace.visibility, near, row)) return field.load(line.fill(0), 0, row, row + 1);

        const along = TILES / near + this.travel;
        const next = TILES / Math.min(1.02, near + 1 / rows) + this.travel;
        const tile = Math.floor(along);
        const wave = this.waveAge < 1.1 ? Math.max(0, 1 - Math.abs(1 - near - this.waveAge * 1.15) * 7) * this.waveStrength : 0;
        const fog = (1 - near) ** 9;
        const far = clamp01((near - 0.05) * 7);          // ganz hinten verschwimmen Kacheln und Linien
        const ground = lineColor([colors[FLOOR_FAR], colors[FLOOR_NEAR]], near, row);
        const wire = mix(lineColor([colors[WIRE_FAR], colors[WIRE_NEAR]], near ** 0.7, row), 0x777, wave * 0.7 * light);

        // Pegel dieser Reihe, umso älter, je weiter hinten sie liegt
        const voice = ((tile % 3) + 3) % 3;
        const past = Math.floor((1 - near) * DELAY * 50);
        const level = history[((this.now - past + HISTORY) % HISTORY) * 3 + voice];
        const lit = mix(ground, colors[VOICE + voice], 0.85);
        line[0] = 0x000;
        for (let column = 0; column < COLUMNS; column++) {
            const out = column < COLUMNS / 2 ? COLUMNS / 2 - 1 - column : column - COLUMNS / 2; // 0 in der Mitte
            const share = clamp01(level * 4.6 - out);
            line[1 + column] = mix(mix(ground, lit, share * share * 0.62 * far), wire, wave * 0.35);
        }
        line[WIRE] = wire;
        const tint = mix(ground, lit, clamp01(level * 4.6) * 0.5 * far);
        line[WIRE + 1] = mix(tint, wire, 0.68);
        line[WIRE + 2] = mix(tint, wire, 0.36);

        // Querlinie: Sie färbt alle Spalten dieser Zeile auf einmal, ihr Schein die Nachbarzeilen.
        const inside = along - tile;
        const step = along - next;                       // so viel Tiefe überspringt eine Zeile
        const away = Math.min(inside, 1 - inside) / Math.max(1e-6, step);
        const isWire = tile !== Math.floor(next) || (near > 0.6 && away < 1);
        const shine = isWire ? 1 : clamp01(1 - away / (1.5 + near * 5)) * 0.45;
        const share = shine * clamp01(1.6 - step * 1.5);
        if (share > 0) for (let i = 1; i <= COLUMNS; i++) line[i] = mix(line[i], wire, share);
        if (isWire && far === 1) line[WIRE + 1] = line[WIRE + 2] = wire;
        if (far < 1) for (let i = WIRE; i < WIRE + 3; i++) line[i] = mix(line[1], line[i], far);

        const shimmer = 0.9 + 0.1 * Math.sin(time * 2.1);
        if (fog > 0) for (let i = 1; i <= WIRE + 2; i++) line[i] = mix(line[i], colors[HAZE], fog * shimmer);
        line[BEAM] = colors[LASER];
        line[BEAM + 1] = mix(ground, colors[HAZE], 0.8);
        registers.set(line, row * 16);
    }

    // Laser vom Fluchtpunkt nach vorn, im Climax
    paintBeams(w, h) {
        if (this.beams < 0.04) return;
        const { field, time, pace } = this;
        const from = this.bend(0, w, h);
        const reach = Math.min(w * 0.5, h * 1.1);
        const long = field.rows * this.beams;
        for (let beam = 0; beam < 3; beam++) {
            const x = w / 2 + reach * Math.sin(time * (0.9 + beam * 0.23) + beam * 2.1 + pace.impulse * 0.12);
            const toX = lerp(from, x, this.beams);
            for (let i = -2; i <= 2; i++) if (i !== 0) plotLine(field, from, 0, toX + i, long - 1, BEAM + 1);
            plotLine(field, from, 0, toX, long - 1, BEAM);
        }
    }
}
