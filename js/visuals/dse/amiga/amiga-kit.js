// === js/visuals/dse/amiga/amiga-kit.js ===
// Werkzeug der Amiga-Effekte: Farbregister mit 12 Bit, Copper-Verläufe, weich überblendete Paletten,
// Verlaufsrampen für die Schattierung und Bobs.
//
// Eine Farbe ist hier das, was im Register steht: $RGB mit vier Bit je Kanal, also 0x000 bis 0xFFF.
// Der Copper darf sie in jeder Zeile neu setzen. Deshalb entstehen Himmel und Böden aus Verläufen
// über alle 4096 Farben und Farbwechsel als Blende, nicht als Sprung.

import { quantizeAmiga12Bit, rgbToHex } from '../../utils/hardware-constraints.js';
import { BAYER, CellField, LINE_ORDER, approach, clamp01, hash } from '../demo-kit.js';

export * from '../demo-kit.js';

export const OCS = Object.freeze(Array.from({ length: 4096 }, (_, color) => (
    rgbToHex(...quantizeAmiga12Bit((color >> 8) * 17, ((color >> 4) & 15) * 17, (color & 15) * 17))
)));
export const FREE = 65535; // Zelle ohne Farbe, der Hintergrund bleibt stehen

export class OcsField extends CellField {
    constructor(cellWidth = 1) {
        super(OCS, Uint16Array, cellWidth);
    }
}

const level4 = (value) => (value <= 0 ? 0 : (value >= 15 ? 15 : Math.round(value)));

// Kanäle von 0 bis 15
export const rgb = (red, green, blue) => (level4(red) << 8) | (level4(green) << 4) | level4(blue);

// share: 0 = from, 1 = to. Läuft tausendfach je Bild, deshalb ohne Umwege ausgeschrieben.
export function mix(from, to, share) {
    if (!(share > 0)) return from;
    if (share >= 1) return to;
    const red = from >> 8;
    const green = (from >> 4) & 15;
    const blue = from & 15;
    return ((red + ((to >> 8) - red) * share + 0.5) << 8)
        | ((green + (((to >> 4) & 15) - green) * share + 0.5) << 4)
        | (blue + ((to & 15) - blue) * share + 0.5);
}

export const dim = (color, light) => mix(0x000, color, light);

// Verlauf über gleichmäßig verteilte Farben
export function ramp(stops, steps) {
    return Uint16Array.from({ length: steps }, (_, step) => {
        const place = steps > 1 ? step / (steps - 1) * (stops.length - 1) : 0;
        const index = Math.min(stops.length - 2, Math.floor(place));
        return mix(stops[index], stops[index + 1], place - index);
    });
}

// Farbe einer Copper-Zeile. Zwischenstufen wechseln sich je Kanal auf anderen Zeilen ab: So wirkt der
// Verlauf feiner als die 16 Stufen, die ein Register kennt.
export function copperColor(stops, place, line, light = 1) {
    const height = clamp01(place) * (stops.length - 1);
    const index = Math.min(stops.length - 2, Math.floor(height));
    const share = height - index;
    let color = 0;
    for (let shift = 8, turn = 0; shift >= 0; shift -= 4, turn++) {
        const start = (stops[index] >> shift) & 15;
        const value = (start + (((stops[index + 1] >> shift) & 15) - start) * share) * light;
        const step = Math.floor(value);
        color |= Math.min(15, value - step > LINE_ORDER[(line + turn) & 3] ? step + 1 : step) << shift;
    }
    return color;
}

// Böden bauen sich beim Einblenden zeilenweise von vorn auf. near: 0 am Horizont, 1 vorn.
export const isLaid = (visibility, near, line) => visibility * 1.4 >= 1 - near + 0.4 * LINE_ORDER[line & 3];

// Stufe einer Rampe mit geordnetem Dither. level von 0 bis zur letzten Stufe.
export const dither = (level, column, line) => (level + BAYER[(line & 3) * 4 + (column & 3)]) | 0;

const FADE_SECONDS = 0.9;

// Farbwelten eines Effekts, jede eine Liste von Registerwerten gleicher Länge. Ein Wechsel blendet
// alle Register zusammen über, light dunkelt sie ab.
export class ColorFade {
    constructor(worlds, start = 0) {
        this.worlds = worlds;
        this.next = start;
        this.kept = start; // Farbwelt vor dem Afterglow
        this.from = Uint16Array.from(worlds[start]);
        this.colors = Uint16Array.from(worlds[start]);
        this.share = 1;
        this.light = 1;
    }

    go(index) {
        const next = ((index % this.worlds.length) + this.worlds.length) % this.worlds.length;
        if (next === this.next) return;
        for (let i = 0; i < this.from.length; i++) this.from[i] = mix(this.from[i], this.worlds[this.next][i], this.share);
        this.next = next;
        this.share = 0;
    }

    // calm: Farbwelt des Afterglow; danach kehrt die alte zurück
    follow(pace, calm, light = 1) {
        if (pace.hasChanged && pace.state === 'afterglow') {
            this.kept = this.next;
            this.go(calm);
        } else if (pace.hasChanged && pace.previousState === 'afterglow' && pace.state !== 'stopping') {
            this.go(this.kept);
        }
        if (this.share >= 1 && light === this.light) return;
        this.share = Math.min(1, this.share + pace.dt / FADE_SECONDS);
        this.light = light;
        const target = this.worlds[this.next];
        for (let i = 0; i < target.length; i++) {
            const color = this.share < 1 ? mix(this.from[i], target[i], this.share) : target[i];
            this.colors[i] = light < 1 ? dim(color, light) : color;
        }
    }
}

// Spiegelnde Fläche: Tabelle, die jede Farbe abdunkelt und zur Farbe des Materials hin mischt
export class Mirror {
    constructor(light, share) {
        this.light = light;
        this.share = share;
        this.material = -1;
        this.table = new Uint16Array(4096);
    }

    tint(material) {
        if (material === this.material) return this.table;
        this.material = material;
        const channel = (shift) => Uint16Array.from({ length: 16 }, (_, value) => (
            level4(value * this.light * (1 - this.share) + ((material >> shift) & 15) * this.share) << shift
        ));
        const [red, green, blue] = [channel(8), channel(4), channel(0)];
        for (let color = 0; color < 4096; color++) this.table[color] = red[color >> 8] | green[(color >> 4) & 15] | blue[color & 15];
        return this.table;
    }
}

// Vier geglättete Stimmen. Paula liegt links, rechts, rechts, links; ORDER sortiert sie von links nach rechts.
export const ORDER = Object.freeze([0, 3, 1, 2]);

export class Voices {
    constructor(seconds = 0.07) {
        this.seconds = seconds;
        this.levels = new Float32Array(4);
    }

    follow(metrics, dt) {
        for (let voice = 0; voice < 4; voice++) {
            const level = clamp01(metrics?.smooth?.[voice]);
            const seconds = level > this.levels[voice] ? this.seconds : this.seconds * 2.5;
            this.levels[voice] += (level - this.levels[voice]) * approach(seconds, dt);
        }
    }

    // place von 0 (links) bis 1 (rechts), weich zwischen den Stimmen
    at(place) {
        const height = clamp01(place) * 3;
        const index = Math.min(2, Math.floor(height));
        const left = this.levels[ORDER[index]];
        return left + (this.levels[ORDER[index + 1]] - left) * (height - index);
    }
}

// Tabelle, die erst beim ersten Gebrauch entsteht und dann bleibt
export function once(make) {
    let made;
    return () => (made ??= make());
}

// Geglättetes Rauschen von 0 bis 1 über einem Gitter, das sich nach columns × rows Zellen wiederholt
export function noiseField(columns, rows, seed) {
    const grid = Float32Array.from({ length: columns * rows }, (_, cell) => hash(cell + seed * 7919));
    return (x, y) => {
        const left = Math.floor(x);
        const upper = Math.floor(y);
        const column = ((left % columns) + columns) % columns;
        const row = ((upper % rows) + rows) % rows * columns;
        const nextColumn = column + 1 === columns ? 0 : column + 1;
        const nextRow = row + columns === grid.length ? 0 : row + columns;
        const partX = x - left;
        const partY = y - upper;
        const shareX = partX * partX * (3 - 2 * partX);
        const shareY = partY * partY * (3 - 2 * partY);
        const above = grid[row + column] + (grid[row + nextColumn] - grid[row + column]) * shareX;
        const below = grid[nextRow + column] + (grid[nextRow + nextColumn] - grid[nextRow + column]) * shareX;
        return above + (below - above) * shareY;
    };
}

export const CLOUD_WIDTH = 512;   // danach wiederholt sich eine Wolkenbank, Zweierpotenz
export const CLOUD_STEPS = 8;

// Wolkenbank als Playfield: 0 bleibt frei, sonst Helligkeit von 1 bis CLOUD_STEPS. cells: Wolken je
// Umlauf, flat: Höhe zu Breite, light: 1 von unten beleuchtet, -1 von oben
export function cloudBank(rows, { cells, flat, light, cover = 0.42, seed = 0 }) {
    const scale = CLOUD_WIDTH / cells;
    const deepest = rows + 3;
    const layers = [[1, 0.55], [2, 0.28], [4, 0.17]].map(([fine, weight], i) => ({
        fine, weight, sample: noiseField(cells * fine, Math.ceil(deepest / (scale * flat) * fine) + 2, seed + i)
    }));
    // Dichte an jedem Punkt, mit drei Zeilen Rand für das Licht von oben oder unten
    const density = new Float32Array(CLOUD_WIDTH * (deepest + 3));
    for (let y = -3; y < deepest; y++) {
        const thin = cover + 0.42 * (y / rows * 2 - 1) ** 2;
        for (let x = 0; x < CLOUD_WIDTH; x++) {
            let value = -thin;
            for (const { fine, weight, sample } of layers) value += weight * sample(x / scale * fine, Math.max(0, y) / (scale * flat) * fine);
            density[(y + 3) * CLOUD_WIDTH + x] = value;
        }
    }
    const levels = new Uint8Array(CLOUD_WIDTH * rows);
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < CLOUD_WIDTH; x++) {
            const thick = density[(y + 3) * CLOUD_WIDTH + x];
            const threshold = BAYER[(y & 3) * 4 + (x & 3)];
            if (thick * 22 <= threshold) continue;
            const lit = clamp01(0.45 + (thick - density[(y + 3 + 3 * light) * CLOUD_WIDTH + x]) * 9 - thick * 0.9);
            levels[y * CLOUD_WIDTH + x] = 1 + Math.min(CLOUD_STEPS - 1, (lit * (CLOUD_STEPS - 1) + threshold) | 0);
        }
    }
    // Belegte Strecken je Zeile, damit das Malen die Lücken überspringt
    const runs = Array.from({ length: rows }, (_, row) => {
        const list = [];
        for (let x = 0; x < CLOUD_WIDTH; x++) {
            if (levels[row * CLOUD_WIDTH + x] === 0) continue;
            const from = x;
            while (x < CLOUD_WIDTH && levels[row * CLOUD_WIDTH + x] > 0) x++;
            list.push([from, x]);
        }
        return list;
    });
    return { rows, levels, runs };
}

// Malt eine Wolkenbank ab Feldzeile top, um scroll nach links verschoben. first: Farbe der Stufe 1
export function paintClouds({ cells, columns }, { rows, levels, runs }, top, limit, scroll, colors, first) {
    const shift = ((scroll % CLOUD_WIDTH) + CLOUD_WIDTH) % CLOUD_WIDTH;
    for (let row = 0; row < rows && top + row < limit; row++) {
        const out = (top + row) * columns;
        const source = row * CLOUD_WIDTH;
        for (const [from, to] of runs[row]) {
            for (let left = from - shift; left < columns; left += CLOUD_WIDTH) {
                const start = left < 0 ? 0 : left;
                const end = Math.min(columns, left + to - from);
                for (let x = start; x < end; x++) cells[out + x] = colors[first + levels[source + from + x - left] - 1];
            }
        }
    }
}

// Schatten auf dem Boden: jedes zweite Pixel schwarz, wo nichts anderes steht. rx, ry: Halbachsen.
export function castShadow(field, x, y, rx, ry) {
    const { cells, columns, rows } = field;
    for (let line = Math.max(0, Math.ceil(y - ry)); line < Math.min(rows, y + ry); line++) {
        const half = rx * Math.sqrt(Math.max(0, 1 - ((line - y) / ry) ** 2));
        for (let column = Math.max(0, Math.ceil(x - half)); column < Math.min(columns, x + half); column++) {
            const at = line * columns + column;
            if ((line + column) & 1 && cells[at] === FREE) cells[at] = 0x000;
        }
    }
}

// Bob aus Zeichen: jede Hexziffer ist eine Farbe aus colors, alles andere bleibt frei.
export class Bob {
    constructor(rows) {
        this.width = Math.max(...rows.map((row) => row.length));
        this.height = rows.length;
        this.cells = new Int8Array(this.width * this.height).fill(-1);
        rows.forEach((row, y) => [...row].forEach((letter, x) => {
            const color = parseInt(letter, 16);
            if (Number.isFinite(color)) this.cells[y * this.width + x] = color;
        }));
    }

    // x: Mitte, y: Unterkante. scale auch krumm, für ferne Bobs. Nichts oberhalb von Feldzeile 0.
    paint(field, x, y, colors, scale = 1, flip = false) {
        const { cells, columns, rows } = field;
        const wide = Math.max(1, Math.round(this.width * scale));
        const tall = Math.max(1, Math.round(this.height * scale));
        const left = Math.round(x - wide / 2);
        const upper = Math.round(y) - tall;
        for (let line = Math.max(0, -upper); line < tall && upper + line < rows; line++) {
            const source = Math.floor(line * this.height / tall) * this.width;
            const out = (upper + line) * columns + left;
            for (let i = Math.max(0, -left); i < wide && left + i < columns; i++) {
                const place = Math.floor(i * this.width / wide);
                const color = this.cells[source + (flip ? this.width - 1 - place : place)];
                if (color >= 0) cells[out + i] = colors[color];
            }
        }
    }
}
