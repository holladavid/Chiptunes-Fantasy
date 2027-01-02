// === js/visuals/dse/atari/meta-blobs.js ===
// Metabälle als Lavalampe. Sieben Kugeln aus heißem Wachs steigen auf, kühlen ab und sinken zurück;
// wo sie sich nahe kommen, fließen sie ineinander und in den Vorrat am Boden und an der Decke.
//
// Gerechnet wird in Zellen von 2 × 2 Pixeln: Jede Kugel addiert ihren Beitrag aus einer Tabelle, die
// Steigung der Summe ergibt das Licht. Elf Register gehören dem Wachs, fünf dem Glas dahinter, und der
// Timer B kühlt beide von unten nach oben ab. Die drei großen Kugeln sind die Stimmen des YM2149.

import { BAYER, ColorFade, Pace, ShifterField, Voices, approach, clamp01, lerp, lineColor } from './atari-kit.js';

const GLASS = 5;                   // Register 0 bis 4: Schein im Glas
const WAX = 11;                    // Register 5 bis 15: Wachs vom Rand bis zum Glanzpunkt
const EDGE = 1;                    // ab dieser Summe beginnt das Wachs
const LIGHT = [-0.52, -0.6, 0.61];

const BLOBS = [                    // Stimme, Größe, Tempo, Phase und Platz quer im Bild
    [0, 0.2, 0.31, 0.0, 0.3], [1, 0.185, 0.37, 2.1, 0.68], [2, 0.17, 0.43, 4.3, 0.49],
    [0, 0.105, 0.61, 1.2, 0.18], [1, 0.1, 0.53, 3.4, 0.83], [2, 0.095, 0.67, 5.2, 0.4], [0, 0.085, 0.73, 0.4, 0.6]
];

// Farbwelt: Glas und Wachs oben, dann beides unten; je drei Farben, aus denen die Rampen entstehen
const WORLDS = [
    [0x001, 0x102, 0x204, 0x100, 0x603, 0x757, 0x101, 0x302, 0x621, 0x200, 0x730, 0x775],
    [0x001, 0x012, 0x034, 0x011, 0x055, 0x577, 0x010, 0x032, 0x253, 0x020, 0x360, 0x775],
    [0x001, 0x013, 0x036, 0x102, 0x425, 0x767, 0x101, 0x204, 0x516, 0x201, 0x714, 0x776],
    [0x001, 0x001, 0x012, 0x001, 0x124, 0x457, 0x001, 0x011, 0x123, 0x001, 0x134, 0x567]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

export class AtariMetaBlobs {
    // cell: Kantenlänge einer Rechenzelle in Pixeln
    constructor({ cell = 2 } = {}) {
        this.name = 'Atari ST Meta Blobs';
        this.cell = cell;
        this.pace = new Pace();
        this.voices = new Voices(0.09);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();

        this.time = 0;
        this.speed = 1;
        this.punch = 0;
        this.heat = 0.5;
        this.kicks = new Float32Array(BLOBS.length);
        this.blobs = BLOBS.map(([voice, size, tempo, phase, place]) => ({ voice, size, tempo, phase, place, x: 0, y: 0, radius: 0 }));
        this.sum = new Float32Array(0);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        field.fit(w, h);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics, w, h);
        this.loadColors(h);
        this.addUp(w, h);
        this.paint(w, h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace, kicks } = this;
        this.punch = pace.level / 3;
        kicks[pace.count % 3] = 1;                       // reihum hebt sich eine große Kugel
        if (pace.level > 1) kicks[3 + pace.count % 4] = 1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics, w, h) {
        const { pace, kicks, voices } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.45 : 1;
        voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.75, 1.9, tension) * calm - this.speed) * approach(0.6, dt);
        this.time += dt * this.speed;
        this.punch *= Math.exp(-dt / 0.2);
        const heat = { playing: 0.5, buildup: 0.75, climax: 1 }[state] ?? 0.25;
        this.heat += (heat - this.heat) * approach(0.8, dt);
        const minimum = Math.min(w, h);
        this.blobs.forEach((blob, i) => {
            kicks[i] *= Math.exp(-dt / 0.35);
            const at = this.time * blob.tempo + blob.phase;
            const sway = 0.11 * Math.sin(at * 0.83 + blob.phase * 2) + 0.05 * Math.sin(at * 1.7);
            blob.x = w * (0.5 + (blob.place - 0.5 + sway) * Math.min(1.15, 0.55 + minimum / w));
            // Aufsteigen geht schneller als Absinken.
            blob.y = h * (0.5 + 0.43 * Math.sin(at + 0.45 * Math.cos(at)) - 0.05 * kicks[i]);
            blob.radius = minimum * blob.size * (0.78 + 0.18 * this.heat + 0.34 * voices.levels[blob.voice] + 0.14 * kicks[i]);
        });
    }

    loadColors(h) {
        const { field: { registers }, colors: { colors }, punch } = this;
        const stops = [0, 0, 0];
        for (let row = 0; row < h; row++) {
            // Zur Mitte hin mischen sich die beiden Enden der Lampe schneller.
            const place = clamp01((row / h - 0.5) * 1.25 + 0.5);
            for (let part = 0; part < 2; part++) {
                for (let i = 0; i < 3; i++) stops[i] = lineColor([colors[part * 3 + i], colors[6 + part * 3 + i]], place, row);
                const count = part === 0 ? GLASS : WAX;
                for (let i = 0; i < count; i++) {
                    const tone = part === 0 ? i / (GLASS - 1) : (i / (WAX - 1)) ** (1.05 - 0.2 * punch);
                    registers[row * 16 + (part === 0 ? 0 : GLASS) + i] = lineColor(stops, tone, row + i);
                }
            }
        }
    }

    // Summe aller Beiträge je Zelle. Jede Kugel wirkt nur bis zum Doppelten ihres Halbmessers.
    addUp(w, h) {
        const { cell: edge } = this;
        const wide = Math.ceil(w / edge) + 2;          // ein Rand für die Steigung
        const tall = Math.ceil(h / edge) + 2;
        if (this.sum.length !== wide * tall) this.sum = new Float32Array(wide * tall);
        const { sum, time, heat, punch } = this;
        // Der Vorrat: zwei wogende Flächen, unten mehr als oben
        sum.fill(0);
        for (let column = 0; column < wide; column++) {
            const x = column * edge / Math.min(w, h);
            const swell = 0.022 * Math.sin(x * 5.1 + time * 0.9) + 0.017 * Math.sin(x * 8.3 - time * 1.3);
            const lower = tall * (0.955 - 0.035 * heat - 0.02 * punch + swell);
            const upper = tall * (0.02 + 0.02 * heat - swell);
            for (let row = Math.max(0, Math.floor(lower - tall * 0.1)); row < tall; row++) {
                const deep = Math.max(0, 1 - (lower - row) / (tall * 0.1));
                sum[row * wide + column] = Math.min(2.6, deep * deep * EDGE);
            }
            for (let row = 0; row < upper + tall * 0.08; row++) {
                const deep = Math.max(0, 1 - (row - upper) / (tall * 0.08));
                sum[row * wide + column] = Math.max(sum[row * wide + column], Math.min(2.6, deep * deep * EDGE));
            }
        }
        for (const { x, y, radius } of this.blobs) {
            const reach = radius * 2 / edge;            // Wirkradius in Zellen
            const [middleX, middleY] = [x / edge + 1, y / edge + 1];
            const area = reach * reach;
            for (let row = Math.max(0, Math.ceil(middleY - reach)); row < Math.min(tall, middleY + reach); row++) {
                const dy = (row - middleY) ** 2;
                const span = Math.sqrt(area - dy);
                for (let column = Math.max(0, Math.ceil(middleX - span)); column < Math.min(wide, middleX + span); column++) {
                    const share = 1 - ((column - middleX) ** 2 + dy) / area;
                    sum[row * wide + column] += share * share * 1.78 * EDGE;
                }
            }
        }
    }

    paint(w, h) {
        const { field: { cells }, sum, cell: edge } = this;
        const wide = Math.ceil(w / edge) + 2;
        const steep = Math.min(w, h) * 0.21 / edge;     // so hoch wölbt sich eine Kugel
        cells.fill(0);
        for (let row = 0; row < h; row += edge) {
            const at = (row / edge + 1) * wide + 1;
            for (let x = 0; x < w; x += edge) {
                const cell = at + x / edge;
                const value = sum[cell];
                if (value < 0.1) continue;               // klares Glas
                let level = value * value * (GLASS - 1) * 0.9;
                let first = 0;
                let top = GLASS - 1;
                if (value >= EDGE) {
                    const slopeX = (sum[cell - 1] - sum[cell + 1]) * steep * 0.5 / value;
                    const slopeY = (sum[cell - wide] - sum[cell + wide]) * steep * 0.5 / value;
                    const long = 1 / Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
                    const facing = (slopeX * LIGHT[0] + slopeY * LIGHT[1] + LIGHT[2]) * long;
                    const deep = Math.min(1, (value - EDGE) * 3.2);
                    first = GLASS;
                    top = WAX - 1;
                    level = facing > 0 ? facing * (0.35 + 0.5 * deep) * WAX : 0;
                    if (facing > 0.93) level += (facing - 0.93) * 60 * deep;
                }
                // Der Dither arbeitet auf ganzen Pixeln, deshalb wirken die Zellen feiner, als sie sind.
                for (let line = row; line < Math.min(h, row + edge); line++) {
                    const pattern = (line & 3) * 4;
                    for (let pixel = x; pixel < Math.min(w, x + edge); pixel++) cells[line * w + pixel] = first + Math.min(top, (level + BAYER[pattern + (pixel & 3)]) | 0);
                }
            }
        }
    }
}
