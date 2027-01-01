// Strenge Leinwand für die Demo-Effekte: ganze Pixel, innerhalb des Bildes, nur Farben des Rechners.
import assert from 'node:assert/strict';

const DRAWING = new Set(['fillRect', 'fillStyle', 'canvas']);

export class DemoScreen {
    // numberOf(style): Farbnummer oder undefined; takesCells: Felder aus Farbnummern auf einmal annehmen
    constructor(width, height, { Pixels, numberOf, takesCells = false }) {
        this.width = width;
        this.height = height;
        this.nothing = 256 ** Pixels.BYTES_PER_ELEMENT - 1;
        this.pixels = new Pixels(width * height).fill(this.nothing);
        this.calls = 0;
        const screen = this;
        let color = 0;
        this.ctx = new Proxy({ canvas: { width, height } }, {
            has: (_, name) => DRAWING.has(name),
            get(target, name) {
                if (name === 'canvas') return target.canvas;
                if (name === 'fillRect') return (x, y, w, h) => screen.fill(x, y, w, h, color);
                if (name === 'paintCells') return takesCells ? (...cells) => screen.paint(...cells) : undefined;
                throw new Error(`Die Effekte dürfen ctx.${String(name)} nicht benutzen`);
            },
            set(_, name, value) {
                assert.equal(name, 'fillStyle', `Die Effekte dürfen ctx.${String(name)} nicht setzen`);
                color = numberOf(value);
                assert.notEqual(color, undefined, `keine Farbe dieses Rechners: ${value}`);
                return true;
            }
        });
    }

    fill(x, y, w, h, color) {
        const { width, height, pixels } = this;
        assert.ok([x, y, w, h].every(Number.isInteger), `krumme Koordinaten: ${x}, ${y}, ${w}, ${h}`);
        assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= height, `außerhalb: ${x}, ${y}, ${w}, ${h}`);
        this.calls++;
        for (let line = y; line < y + h; line++) pixels.fill(color, line * width + x, line * width + x + w);
    }

    // Wie PixelSurface.paintCells()
    paint({ cells, columns, rows, cellWidth, palette, registers, free, top }, { left, right, first, last }) {
        const { width, height, pixels } = this;
        assert.ok(top + rows <= height && Math.ceil(width / cellWidth) === columns, 'das Feld passt nicht zum Bild');
        assert.ok(left >= 0 && first >= 0 && right <= columns && last <= rows, 'der Ausschnitt ragt aus dem Feld');
        this.calls++;
        for (let row = first; row < last; row++) {
            for (let x = left * cellWidth; x < Math.min(width, right * cellWidth); x++) {
                const cell = cells[row * columns + Math.floor(x / cellWidth)];
                if (cell === free) continue;
                if (registers) assert.ok(cell < 16, `Register ${cell}`);
                const color = registers ? registers[row * 16 + cell] : cell;
                if (color >= palette.length) assert.fail(`Farbnummer ${color}`);
                pixels[(top + row) * width + x] = color;
            }
        }
        return true;
    }

    get painted() {
        return this.pixels.reduce((count, color) => count + (color === this.nothing ? 0 : 1), 0) / this.pixels.length;
    }

    colorsOf(from = 0, to = this.pixels.length) {
        return new Set(this.pixels.subarray(from, to));
    }
}

const BEAT_SECONDS = 0.48;

// Musik mit einem Schlag alle beatSeconds, dessen Hüllkurve abklingt wie beim echten Scene DJ
export function musicAt(t, { state = 'playing', beatSeconds = BEAT_SECONDS, strength = 0.9, smooth = [0.7, 0.5, 0.6, 0.4], system = 'c64' } = {}) {
    const beat = Math.floor(t / beatSeconds + 1e-6);
    const since = t - beat * beatSeconds;
    const envelope = Math.exp(-since * 15);
    return {
        system,
        energy: 0.6,
        pulse: envelope,
        beat: [envelope],
        beatImpulse: [envelope * strength],
        beatStarted: since < 0.0199,
        beatCount: beat + 1,
        beatStrength: strength,
        beatLevel: strength < 1 / 3 ? 1 : (strength < 2 / 3 ? 2 : 3),
        smooth,
        tensionPct: { starting: 0.2, playing: 0.35, buildup: 0.7, climax: 1, afterglow: 0.2, stopping: 0.2 }[state],
        isClimaxLocked: state === 'climax'
    };
}

export const silence = { energy: 0, pulse: 0, beat: [0], beatImpulse: [0], beatStarted: false, beatCount: 0, beatStrength: 0, beatLevel: 0, smooth: [0, 0, 0, 0], tensionPct: 0.3 };

// Spielt einen Effekt mit 50 Bildern je Sekunde ab und liefert das letzte Bild.
export function playOn(Screen, dse, state, seconds, { from = 0, width, height, music = musicAt, each = null, ...options }) {
    let screen = null;
    const frames = Math.round(seconds * 50);
    for (let frame = 0; frame < frames; frame++) {
        const t = from + frame * 0.02;
        screen = new Screen(width, height);
        dse.render(screen.ctx, width, height, t, state, frame * 0.02, music(t, { state, system: Screen.system, ...options }));
        each?.(screen, t);
    }
    return screen;
}
