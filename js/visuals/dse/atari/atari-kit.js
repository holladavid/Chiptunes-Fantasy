// === js/visuals/dse/atari/atari-kit.js ===
// Werkzeug der Atari-Effekte: der Shifter. Sein Bild besteht aus vier Bitplanes, jedes Pixel ist also
// eine Nummer von 0 bis 15. Welche Farbe dahinter steckt, sagt ein Register der Form $RGB mit drei Bit
// je Kanal, 0x000 bis 0x777. Der Timer B kann alle 16 Register in jeder Zeile neu laden.
//
// Ein Effekt malt deshalb Registernummern und lädt die Farben zeilenweise dazu. Mehr als 16 Farben in
// einer Zeile sind damit gar nicht möglich, im ganzen Bild dagegen alle 512.

import { quantizeAtari9Bit, rgbToHex } from '../../utils/hardware-constraints.js';
import { BAYER, CellField, VoiceLevels, lineColor } from '../register-kit.js';

export * from '../register-kit.js';

export const SHIFTER = Object.freeze(Array.from({ length: 0x778 }, (_, color) => (
    rgbToHex(...quantizeAtari9Bit(((color >> 8) & 7) * 36, ((color >> 4) & 7) * 36, (color & 7) * 36))
)));

export class ShifterField extends CellField {
    // isLayer: Register 0 ist durchsichtig, für alles, was vor einem anderen Bild steht
    constructor(isLayer = false) {
        super(SHIFTER, Uint8Array, 1);
        if (isLayer) this.free = 0;
        this.registers = new Uint16Array(0);
    }

    fit(width, height, top = 0) {
        if (!super.fit(width, height, top)) return false;
        this.registers = new Uint16Array(this.rows * 16);
        return true;
    }

    // Rechteck und Ellipse in einem Register, am Rand abgeschnitten
    block(left, top, right, bottom, register) {
        const { cells, columns, rows } = this;
        const from = Math.max(0, Math.round(left));
        const to = Math.min(columns, Math.round(right));
        if (to <= from) return;
        const last = Math.min(rows, Math.round(bottom));
        for (let row = Math.max(0, Math.round(top)); row < last; row++) cells.fill(register, row * columns + from, row * columns + to);
    }

    disc(x, y, wide, tall, register) {
        for (let row = Math.ceil(y - tall); row <= y + tall; row++) {
            const half = wide * Math.sqrt(Math.max(0, 1 - ((row - y) / (tall + 0.3)) ** 2));
            this.block(x - half, row, x + half + 1, row + 1, register);
        }
    }

    // Lädt Farben ab Register first in jede Zeile von from bis to.
    load(colors, first = 0, from = 0, to = this.rows) {
        for (let row = from; row < to; row++) this.registers.set(colors, row * 16 + first);
    }

    // Lädt je Zeile eine Mischung: Die erste Hälfte von colors gilt oben im Bild, die zweite unten.
    blend(colors, first = 1) {
        const { registers, rows } = this;
        const count = colors.length / 2;
        const ends = [0, 0];
        for (let i = 0; i < count; i++) {
            ends[0] = colors[i];
            ends[1] = colors[count + i];
            for (let row = 0; row < rows; row++) registers[row * 16 + first + i] = lineColor(ends, row / rows, row);
        }
    }
}

// Pinsel für Bilder aus vielen Rechtecken: malt Registernummern so, wie ein Canvas-Kontext Farben malt.
export class Brush {
    constructor(field) {
        this.field = field;
        this.fillStyle = 0;
    }

    fillRect(x, y, width, height) {
        this.field.block(x, y, x + width, y + height, this.fillStyle);
    }
}

// Der YM2149 hat drei Stimmen und einen Ausgang: A, B und C stehen von links nach rechts.
export class Voices extends VoiceLevels {
    constructor(seconds = 0.07) {
        super([0, 1, 2], seconds);
    }
}

// Linie mit einem Pixel je Schritt der längeren Richtung, am Feldrand abgeschnitten
export function plotLine({ cells, columns, rows }, fromX, fromY, toX, toY, register) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))));
    let [start, end] = [0, steps];
    // Schritte, bei denen eine Koordinate zwischen 0 und limit liegt
    const clip = (from, step, limit) => {
        if (step === 0) {
            if (from < 0 || from >= limit) end = -1;
            return;
        }
        const [a, b] = [-from / step, (limit - 1e-3 - from) / step];
        start = Math.max(start, Math.ceil(Math.min(a, b)));
        end = Math.min(end, Math.floor(Math.max(a, b)));
    };
    const stepX = (toX - fromX) / steps;
    const stepY = (toY - fromY) / steps;
    clip(fromX + 0.5, stepX, columns);
    clip(fromY + 0.5, stepY, rows);
    for (let i = start; i <= end; i++) cells[((fromY + 0.5 + stepY * i) | 0) * columns + ((fromX + 0.5 + stepX * i) | 0)] = register;
}

// Konvexe Fläche: Pixelmitten zwischen den Kanten. tone ist krumm, der Dither mischt die beiden
// Register daneben. Ecken als [x, y].
export function fillFace({ cells, columns, rows }, corners, first, tone) {
    let [top, bottom] = [Infinity, -Infinity];
    for (const [, y] of corners) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
    }
    for (let row = Math.max(0, Math.ceil(top - 0.5)); row < Math.min(rows, bottom - 0.5); row++) {
        const y = row + 0.5;
        let [left, right] = [Infinity, -Infinity];
        for (let i = 0, last = corners.length - 1; i < corners.length; last = i++) {
            const [a, b] = [corners[last], corners[i]];
            if ((a[1] <= y) === (b[1] <= y)) continue;
            const x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
            left = Math.min(left, x);
            right = Math.max(right, x);
        }
        const pattern = (row & 3) * 4;
        const end = Math.min(columns, Math.ceil(right - 0.5));
        for (let x = Math.max(0, Math.ceil(left - 0.5)); x < end; x++) cells[row * columns + x] = first + ((tone + BAYER[pattern + (x & 3)]) | 0);
    }
}

// Dreht Punkte erst um die Querachse, dann um die Hochachse, dann in der Bildebene.
export function turner([aroundX, aroundY, aroundZ]) {
    const [sinX, cosX] = [Math.sin(aroundX), Math.cos(aroundX)];
    const [sinY, cosY] = [Math.sin(aroundY), Math.cos(aroundY)];
    const [sinZ, cosZ] = [Math.sin(aroundZ), Math.cos(aroundZ)];
    return (x, y, z, out) => {
        const y1 = y * cosX - z * sinX;
        const z1 = y * sinX + z * cosX;
        const x2 = x * cosY + z1 * sinY;
        out[2] = z1 * cosY - x * sinY;
        out[0] = x2 * cosZ - y1 * sinZ;
        out[1] = x2 * sinZ + y1 * cosZ;
        return out;
    };
}
