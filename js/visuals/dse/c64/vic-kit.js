// === js/visuals/dse/c64/vic-kit.js ===
// Werkzeug der C64-Effekte: Farben nach Helligkeit, Multicolor-Feld mit geordnetem Dither,
// Rasterverläufe und mehrfarbige Sprites.
//
// Der VIC-II kennt sechzehn Farben und keine Zwischentöne. Verläufe entstehen deshalb wie bei
// einem Grafiker am Koala Painter: Nachbarn auf der Helligkeitsleiter, dazwischen ein Muster aus
// doppelt breiten Pixeln.

import { C64_PALETTE, rgbToHex } from '../../utils/hardware-constraints.js';
import { BAYER, CellField, LINE_ORDER, box } from '../demo-kit.js';

export * from '../demo-kit.js';

export const HEX = Object.freeze(C64_PALETTE.map(([r, g, b]) => rgbToHex(r, g, b)));
export const FREE = 255; // Zelle ohne Farbe, der Hintergrund bleibt stehen

// Von dunkel nach hell. Jede Leiter bleibt in einer Farbwelt und steigt in der Helligkeit stetig an.
export const LADDER = Object.freeze({
    BLUE: Object.freeze([0, 6, 14, 3, 1]),
    PURPLE: Object.freeze([0, 6, 4, 10, 1]),
    GREEN: Object.freeze([0, 11, 5, 13, 1]),
    FIRE: Object.freeze([0, 9, 2, 8, 7, 1]),
    GREY: Object.freeze([0, 11, 12, 15, 1])
});

// Farbe einer Rasterzeile in einem Verlauf über mehrere Leiterstufen. Wechselt nur zeilenweise,
// so wie es ein Rasterinterrupt auf $D021 kann.
export function rasterColor(ladder, level, line) {
    const top = ladder.length - 1;
    const height = Math.max(0, Math.min(top, level));
    const step = Math.floor(height);
    return ladder[Math.min(top, height - step > LINE_ORDER[line & 3] ? step + 1 : step)];
}

// In Multicolor ist eine Zelle zwei Bildpunkte breit, in Hires einen.
export class ColorField extends CellField {
    constructor(cellWidth = 2) {
        super(HEX, Uint8Array, cellWidth);
    }
}

// Sprite aus Zeichen: jede Ziffer ist eine Farbe aus colors, alles andere bleibt frei.
export class Sprite {
    constructor(rows) {
        this.width = Math.max(...rows.map((row) => row.length));
        this.height = rows.length;
        this.runs = [];
        rows.forEach((row, y) => {
            for (let from = 0; from < row.length;) {
                let to = from + 1;
                while (to < row.length && row[to] === row[from]) to++;
                const color = parseInt(row[from], 16);
                if (Number.isFinite(color)) this.runs.push([from, y, to - from, color]);
                from = to;
            }
        });
    }

    // x, y: linke obere Ecke; scaleX, scaleY: Bildpunkte je Zeichen (auch krumme Werte für ferne Sprites)
    draw(ctx, x, y, colors, width, height, { scaleX = 1, scaleY = 1, top = 0, flip = false } = {}) {
        for (const [from, line, length, color] of this.runs) {
            const left = flip ? this.width - from - length : from;
            const x0 = Math.round(x + left * scaleX);
            const x1 = Math.round(x + (left + length) * scaleX);
            const y0 = Math.round(y + line * scaleY);
            const y1 = Math.round(y + (line + 1) * scaleY);
            if (x1 <= x0 || y1 <= y0) continue;
            ctx.fillStyle = HEX[colors[color]];
            box(ctx, x0, y0, x1 - x0, y1 - y0, width, height, top);
        }
    }
}

// Malt eine schattierte Kugel mit schwarzem Rand in ein Multicolor-Feld. x, y und radius in
// Bildpunkten; das Licht kommt von links oben.
export function paintBall(field, x, y, radius, ladder, light = 1) {
    const { cells, columns, rows } = field;
    const top = ladder.length - 1;
    const outer = (radius + 1.6) ** 2;
    const inner = radius * radius;
    for (let line = Math.max(0, Math.floor(y - radius - 2)); line < Math.min(rows, y + radius + 2); line++) {
        const dy = line + 0.5 - y;
        const pattern = (line & 3) * 4;
        for (let column = Math.max(0, Math.floor((x - radius) / 2) - 1); column < Math.min(columns, (x + radius) / 2 + 2); column++) {
            const dx = column * 2 + 1 - x;
            const distance = dx * dx + dy * dy;
            if (distance > outer) continue;
            let color = 0;
            if (distance <= inner) {
                const facing = (-0.5 * dx - 0.62 * dy + 0.6 * Math.sqrt(inner - distance)) / radius;
                const level = Math.max(1, Math.min(top, 0.8 + light * Math.max(0, facing) ** 1.7 * (top - 0.5)));
                const step = Math.floor(level);
                color = ladder[level - step > BAYER[pattern + (column & 3)] ? Math.min(top, step + 1) : step];
            }
            cells[line * columns + column] = color;
        }
    }
}
