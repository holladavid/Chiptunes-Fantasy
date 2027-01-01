// Strenge Leinwand für die C64-Effekte: ganze Pixel, innerhalb des Bildes, nur VIC-II-Farben.
import assert from 'node:assert/strict';

import { C64_PALETTE, rgbToHex } from '../../js/visuals/utils/hardware-constraints.js';

export const NOTHING = 255;
const COLOR_NUMBERS = new Map(C64_PALETTE.map((rgb, number) => [rgbToHex(...rgb), number]));
const DRAWING = new Set(['fillRect', 'fillStyle', 'canvas']);

export class C64Screen {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.pixels = new Uint8Array(width * height).fill(NOTHING);
        this.calls = 0;
        const screen = this;
        let color = 0;
        this.ctx = new Proxy({ canvas: { width, height } }, {
            has: (_, name) => DRAWING.has(name),
            get(target, name) {
                if (name === 'canvas') return target.canvas;
                if (name === 'fillRect') return (x, y, w, h) => screen.fill(x, y, w, h, color);
                if (name === 'paintCells') return undefined; // Node hat keinen Pixelspeicher
                throw new Error(`Die Effekte dürfen ctx.${String(name)} nicht benutzen`);
            },
            set(_, name, value) {
                assert.equal(name, 'fillStyle', `Die Effekte dürfen ctx.${String(name)} nicht setzen`);
                assert.ok(COLOR_NUMBERS.has(value), `keine VIC-II-Farbe: ${value}`);
                color = COLOR_NUMBERS.get(value);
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

    get painted() {
        return this.pixels.reduce((count, color) => count + (color === NOTHING ? 0 : 1), 0) / this.pixels.length;
    }

    colorsOf(from = 0, to = this.pixels.length) {
        return new Set(this.pixels.subarray(from, to));
    }
}

const BEAT_SECONDS = 0.48;

// Musik mit einem Schlag alle beatSeconds, dessen Hüllkurve abklingt wie beim echten Scene DJ
export function musicAt(t, { state = 'playing', beatSeconds = BEAT_SECONDS, strength = 0.9, smooth = [0.7, 0.5, 0.6] } = {}) {
    const beat = Math.floor(t / beatSeconds + 1e-6);
    const since = t - beat * beatSeconds;
    const envelope = Math.exp(-since * 15);
    return {
        system: 'c64',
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

export const silence = { system: 'c64', energy: 0, pulse: 0, beat: [0], beatImpulse: [0], beatStarted: false, beatCount: 0, beatStrength: 0, beatLevel: 0, smooth: [0, 0, 0], tensionPct: 0.3 };

// Spielt einen Effekt mit 50 Bildern je Sekunde ab und liefert das letzte Bild.
export function play(dse, state, seconds, { from = 0, width = 320, height = 200, music = musicAt, each = null, ...options } = {}) {
    let screen = null;
    const frames = Math.round(seconds * 50);
    for (let frame = 0; frame < frames; frame++) {
        const t = from + frame * 0.02;
        screen = new C64Screen(width, height);
        dse.render(screen.ctx, width, height, t, state, frame * 0.02, music(t, { state, ...options }));
        each?.(screen, t);
    }
    return screen;
}
