// === js/visuals/dse/c64/vic-kit.js ===
// Werkzeug der C64-Effekte: Farben nach Helligkeit, Multicolor-Feld mit geordnetem Dither,
// Rasterverläufe und mehrfarbige Sprites.
//
// Der VIC-II kennt sechzehn Farben und keine Zwischentöne. Verläufe entstehen deshalb wie bei
// einem Grafiker am Koala Painter: Nachbarn auf der Helligkeitsleiter, dazwischen ein Muster aus
// doppelt breiten Pixeln.

import { C64_PALETTE, rgbToHex } from '../../utils/hardware-constraints.js';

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

// Schwellen von 0 bis 1 für ein Muster aus 4 × 4 Zellen
export const BAYER = Float32Array.from([
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5
], (rank) => (rank + 0.5) / 16);

// Reihenfolge, in der die Zeilen eines Rasterverlaufs umspringen: vier Zeilen, ohne feines Flimmern
const LINE_ORDER = [0.125, 0.625, 0.375, 0.875];

export function clamp01(value) {
    if (!Number.isFinite(value)) return 0;
    return value < 0 ? 0 : (value > 1 ? 1 : value);
}

export const lerp = (from, to, share) => from + (to - from) * share;

export function smoothstep(from, to, value) {
    const share = clamp01((value - from) / (to - from));
    return share * share * (3 - 2 * share);
}

export const approach = (seconds, dt) => 1 - Math.exp(-dt / seconds);

// Zufallszahl von 0 bis 1, die für dieselbe ganze Zahl immer gleich ist
export function hash(value) {
    let h = Math.imul((value | 0) ^ 0x9E3779B9, 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Rechteck, auf ganze Pixel gerundet und am Bildrand abgeschnitten
export function box(ctx, x, y, width, height, bufferWidth, bufferHeight, top = 0) {
    const left = Math.max(0, Math.round(x));
    const upper = Math.max(top, Math.round(y));
    const right = Math.min(bufferWidth, Math.round(x + width));
    const lower = Math.min(bufferHeight, Math.round(y + height));
    if (right > left && lower > upper) ctx.fillRect(left, upper, right - left, lower - upper);
}

// Farbe einer Rasterzeile in einem Verlauf über mehrere Leiterstufen. Wechselt nur zeilenweise,
// so wie es ein Rasterinterrupt auf $D021 kann.
export function rasterColor(ladder, level, line) {
    const top = ladder.length - 1;
    const height = Math.max(0, Math.min(top, level));
    const step = Math.floor(height);
    return ladder[Math.min(top, height - step > LINE_ORDER[line & 3] ? step + 1 : step)];
}

// Feld aus Farbnummern, eine je Zelle. In Multicolor ist eine Zelle zwei Bildpunkte breit, in
// Hires einen.
export class ColorField {
    constructor(cellWidth = 2) {
        this.cellWidth = cellWidth;
        this.columns = 0;
        this.rows = 0;
        this.cells = new Uint8Array(0);
    }

    // true, wenn sich die Größe geändert hat
    fit(width, height) {
        const columns = Math.max(1, Math.ceil(width / this.cellWidth));
        const rows = Math.max(1, Math.ceil(height));
        if (columns === this.columns && rows === this.rows) return false;
        this.columns = columns;
        this.rows = rows;
        this.cells = new Uint8Array(columns * rows);
        return true;
    }

    draw(ctx, width) {
        const { cells, columns, rows, cellWidth } = this;
        if (typeof ctx.paintCells === 'function' && ctx.paintCells(cells, columns, rows, cellWidth, HEX)) return;

        let style = -1;
        for (let row = 0; row < rows; row++) {
            const start = row * columns;
            for (let from = 0; from < columns;) {
                const color = cells[start + from];
                let to = from + 1;
                while (to < columns && cells[start + to] === color) to++;
                if (color !== FREE) {
                    if (color !== style) ctx.fillStyle = HEX[style = color];
                    ctx.fillRect(from * cellWidth, row, Math.min(width, to * cellWidth) - from * cellWidth, 1);
                }
                from = to;
            }
        }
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

const FALLBACK_TENSION = Object.freeze({
    starting: 0.25, playing: 0.3, buildup: 0.65, climax: 1, afterglow: 0.2, stopping: 0.2
});

// Gemeinsame Uhr der Effekte: Zeitschritt, Zustandsalter, Ein- und Ausblenden, Spannung, Beat.
export class Pace {
    constructor() {
        this.lastT = null;
        this.state = 'idle';
        this.previousState = 'idle';
        this.age = 0;          // Sekunden im laufenden Zustand
        this.dt = 0;
        this.tension = 0.3;
        this.visibility = 1;   // 0 bis 1 in starting und stopping
        this.impulse = 0;      // abklingender Beat
        this.lastCount = -1;
        this.count = 0;
        this.level = 0;        // 1 bis 3 im Bild eines neuen Beats, sonst 0
        this.hasChanged = false;
    }

    // false: in diesem Bild gibt es nichts zu zeichnen
    step(ctx, width, height, t, state, stateTime, metrics) {
        const now = Number.isFinite(t) ? t : (this.lastT ?? 0);
        const isDrawable = Boolean(ctx) && width >= 1 && height >= 1 && Number.isFinite(width) && Number.isFinite(height);
        if (!isDrawable || state === 'idle') {
            this.lastT = now;
            if (state === 'idle') {
                this.state = 'idle';
                this.age = 0;
            }
            return false;
        }
        const dt = this.lastT === null ? 0.02 : now - this.lastT;
        this.lastT = now;
        this.dt = !Number.isFinite(dt) || dt < 0 ? 0.02 : Math.min(dt, 0.1);

        this.hasChanged = state !== this.state;
        if (this.hasChanged) {
            this.previousState = this.state;
            this.state = state;
            this.age = 0;
        } else {
            this.age += this.dt;
        }

        const age = Number.isFinite(stateTime) ? stateTime : this.age;
        this.visibility = 1;
        if (state === 'starting') this.visibility = clamp01((age + 0.06) / 1.5);
        else if (state === 'stopping') this.visibility = 1 - clamp01(age / 1.5);

        let target = clamp01(metrics?.tensionPct ?? FALLBACK_TENSION[state] ?? 0.2);
        if (state === 'afterglow') target = Math.min(target, 0.3);
        if (state === 'starting' || state === 'stopping') target = Math.min(target, 0.25);
        this.tension += (target - this.tension) * approach(target > this.tension ? 0.3 : 0.9, this.dt);

        this.readBeat(metrics);
        return this.visibility > 0.001;
    }

    readBeat(metrics) {
        const impulse = metrics?.beatImpulse?.[0];
        this.impulse = clamp01(Number.isFinite(impulse) ? impulse : metrics?.beat?.[0]);
        this.count = Number.isFinite(metrics?.beatCount) ? Math.floor(metrics.beatCount) : this.lastCount + 1;
        this.level = 0;
        if (metrics?.beatStarted !== true || this.count === this.lastCount) return;
        this.lastCount = this.count;
        const strength = Number.isFinite(metrics.beatStrength) ? metrics.beatStrength : 1;
        this.level = [1, 2, 3].includes(metrics.beatLevel) ? metrics.beatLevel : (strength < 1 / 3 ? 1 : (strength < 2 / 3 ? 2 : 3));
    }
}

export const voiceLevel = (metrics, voice) => clamp01(metrics?.smooth?.[voice]);

const WIPE_SECONDS = 0.6;

// Farbwelt eines Effekts. Ein Wechsel wandert als Kante durchs Bild statt schlagartig umzuspringen.
export class LadderWipe {
    constructor(ladders, start = 0) {
        this.ladders = ladders;
        this.current = start;
        this.next = start;
        this.share = 1; // 0 bis 1: so weit ist die neue Farbwelt schon eingezogen
        this.kept = start; // Farbwelt vor dem Afterglow
    }

    get isMoving() {
        return this.share < 1;
    }

    go(index) {
        const next = ((index % this.ladders.length) + this.ladders.length) % this.ladders.length;
        if (next === this.next) return;
        this.current = this.next;
        this.next = next;
        this.share = 0;
    }

    // calm: Farbwelt des Afterglow; danach kehrt die alte zurück
    follow(pace, calm) {
        if (pace.hasChanged && pace.state === 'afterglow') {
            this.kept = this.next;
            this.go(calm);
        } else if (pace.hasChanged && pace.previousState === 'afterglow' && pace.state !== 'stopping') {
            this.go(this.kept);
        }
        this.share = Math.min(1, this.share + pace.dt / WIPE_SECONDS);
        if (this.share >= 1) this.current = this.next;
    }

    // place: 0 bis 1 entlang der Richtung, in der die Kante wandert
    at(place) {
        return this.ladders[place < this.share ? this.next : this.current];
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
