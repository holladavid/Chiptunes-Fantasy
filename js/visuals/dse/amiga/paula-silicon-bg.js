// === js/visuals/dse/amiga/paula-silicon-bg.js ===
// Paula von innen. Vier DMA-Kanäle stehen als Türme vor dem Himmel, von links nach rechts so, wie sie
// im Stereobild liegen. Von oben fallen die Samples, die der Chip gerade aus dem Speicher holt: Ihr
// Tempo folgt AUDxPER, die Leuchtsäule AUDxVOL und dem wirklich gespielten Pegel. Auf der Platine
// stehen beide Register in Zahlen.
//
// Am Himmel liegen zwei Ringbilder übereinander, das Moiré, das jede Amiga-Demo einmal gezeigt hat.
// Der Boden ist poliert und spiegelt, was darüber steht.

import { GLYPHS } from '../../utils/bitmap-font.js';
import { BAYER, ColorFade, Mirror, ORDER, OcsField, Pace, Voices, approach, clamp01, copperColor, dim, lerp, mix } from './amiga-kit.js';

const HORIZON = 0.55;
const PAULA_CLOCK = 3546895;     // PAL
const PLACES = [0.14, 0.38, 0.62, 0.86];
const RING = 15;                 // Abstand der Ringe in Bildpunkten
const RING_LEVELS = 8;
const LEDS = 16;                 // eine Leuchte für je vier Lautstärkestufen
export const PULSE_SECONDS = 1.1;

// Aufbau einer Farbwelt
const SKY = 0;                   // fünf Farben von oben nach unten
export const RINGS = 5;
export const BOARD = 6;
export const TRACE = 7;
export const LEFT = 8;                  // Leuchtfarben: dunkel, voll, Glanz
export const RIGHT = 11;
export const BODY = 14;                 // Gehäuse: Schatten, Fläche, Kante
export const PINS = 17;

const WORLDS = [
    [0x001, 0x103, 0x317, 0x62b, 0xb5d, 0x5cf, 0x013, 0x28c, 0x024, 0x0bf, 0xcff, 0x310, 0xf80, 0xfeb, 0x112, 0x334, 0x779, 0xaab],
    [0x001, 0x012, 0x035, 0x178, 0x6ca, 0xafc, 0x011, 0x196, 0x021, 0x0d8, 0xdfc, 0x302, 0xe3a, 0xfce, 0x111, 0x233, 0x688, 0xabb],
    [0x101, 0x302, 0x714, 0xc43, 0xfa5, 0xfd8, 0x101, 0xa43, 0x024, 0x3af, 0xdff, 0x310, 0xfa2, 0xffb, 0x112, 0x323, 0x867, 0xbab],
    [0x000, 0x001, 0x013, 0x125, 0x348, 0x59c, 0x001, 0x147, 0x012, 0x169, 0x8bd, 0x210, 0x853, 0xcb9, 0x001, 0x123, 0x456, 0x678]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

export class PaulaSiliconBg {
    constructor() {
        this.name = 'Paula 8364 Microverse';
        this.pace = new Pace();
        this.voices = new Voices(0.03);
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();
        this.mirrors = [0.15, 0.4, 0.62, 0.82, 0.94].map((share) => new Mirror(0.75, share)); // vorn matter

        this.phase = 0;
        this.fallen = new Float32Array(4);  // so weit sind die Samples je Kanal gefallen
        this.pulses = new Float32Array(4).fill(PULSE_SECONDS); // Alter des Lichts auf jeder Leiterbahn
        this.scroll = 0;
        this.waveAge = Infinity;
        this.waveStrength = 0;
        this.moire = 0;
        this.rings = null;
        this.ringLine = new Uint16Array(RING_LEVELS);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.max(1, Math.floor(h * HORIZON)));
        this.field.fit(w, h);
        if (this.rings?.width !== w * 2 || this.rings.height !== horizon * 2) this.rings = ringPicture(w * 2, horizon * 2);
        const channels = readChannels(metrics);
        this.move(state, metrics, channels, h);
        this.paintSky(w, horizon);
        for (let place = 0; place < 4; place++) this.paintTower(w, h, horizon, place, channels[ORDER[place]]);
        this.paintBoard(w, h, horizon);
        this.paintLabels(w, h, horizon, channels);
        this.field.draw(ctx, w);
    }

    move(state, metrics, channels, h) {
        const { pace, voices } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        if (pace.level > 0) {
            this.waveAge = 0;
            this.waveStrength = pace.level / 3;
            if (state !== 'afterglow' && state !== 'stopping' && pace.count > 0 && pace.count % 8 === 0) {
                this.colors.go((this.colors.next + 1) % NIGHT);
            }
        }
        this.waveAge += dt;
        this.phase += dt * calm * lerp(0.35, 0.95, tension);
        this.scroll += dt * calm * lerp(0.6, 1.9, tension);
        const moire = { starting: 0.3, playing: 0.55, buildup: 0.8, climax: 1 }[state] ?? 0.3;
        this.moire += (moire - this.moire) * approach(0.5, dt);
        for (let channel = 0; channel < 4; channel++) {
            const { rate, isFetching } = channels[channel];
            if (isFetching) this.fallen[channel] += dt * calm * h * rate / 26000;
            this.pulses[channel] += dt;
            if (metrics?.channelBeatStarted?.[channel] === 1) this.pulses[channel] = 0;
        }
    }

    paintSky(w, horizon) {
        const { field: { cells }, colors: { colors }, rings, ringLine, phase, pace } = this;
        const stops = colors.subarray(SKY, SKY + 5);
        const orbit = (speed, turn) => [
            Math.round(w * (0.5 - 0.34 * Math.sin(phase * speed + turn))),
            Math.round(horizon * (0.5 - 0.42 * Math.cos(phase * speed * 1.31 + turn)))
        ];
        const [leftA, upperA] = orbit(1, 0);
        const [leftB, upperB] = orbit(0.83, 2.6);
        const strength = this.moire * (0.26 + 0.12 * pace.impulse);
        for (let y = 0; y < horizon; y++) {
            const color = copperColor(stops, (y / horizon) ** 1.25, y);
            const lift = strength * (0.45 + 0.55 * y / horizon);
            for (let level = 0; level < RING_LEVELS; level++) ringLine[level] = mix(color, colors[RINGS], level / (RING_LEVELS - 1) * lift);
            const rowA = (y + upperA) * rings.width + leftA;
            const rowB = (y + upperB) * rings.width + leftB;
            const out = y * w;
            for (let x = 0; x < w; x++) cells[out + x] = ringLine[rings.cells[rowA + x] ^ rings.cells[rowB + x]];
        }
    }

    paintTower(w, h, horizon, place, { volume, isFetching }) {
        const { field: { cells }, colors: { colors }, fallen, voices, pace } = this;
        const channel = ORDER[place];
        const light = place === 0 || place === 1 ? LEFT : RIGHT;
        const minimum = Math.min(w, h);
        const half = Math.max(3, Math.round(Math.min(w * 0.05, minimum * 0.062)));
        const middle = Math.round(w * PLACES[place]);
        const tall = Math.round(horizon * 0.46);
        const top = horizon - tall;
        const level = voices.levels[channel];
        const plot = (x, y, color) => {
            if (x >= 0 && x < w && y >= 0 && y < horizon) cells[y * w + x] = color;
        };

        // Samples auf dem Weg in den Chip
        const glow = isFetching ? 0.35 + 0.65 * level : 0;
        const gap = Math.max(6, Math.round(horizon * 0.075));
        if (glow > 0) {
            for (let y = 0; y < top - 2; y++) {
                const far = fallen[channel] - y;
                const packet = Math.floor(far / gap);
                const inside = far - packet * gap;
                if (inside >= gap * 0.55) continue;
                const wide = Math.max(1, Math.round((half - 2) * (0.25 + 0.75 * Math.abs(Math.sin(packet * 2.4)))));
                const share = glow * (0.25 + 0.75 * y / top) * (1 - inside / gap);
                for (let x = middle - wide; x <= middle + wide; x++) {
                    if (x >= 0 && x < w) cells[y * w + x] = mix(cells[y * w + x], colors[light + 1], Math.round(share * 6) / 6);
                }
            }
        }

        // Gehäuse mit Beinchen und Kerbe
        for (let y = top; y < horizon; y++) {
            const row = y - top;
            const hasPin = row % 7 > 1 && row % 7 < 5 && row > 3 && row < tall - 3;
            for (let x = -half - 2; x <= half + 2; x++) {
                const isPin = Math.abs(x) > half;
                if (isPin && !hasPin) continue;
                if (row === 0 && Math.abs(x) < half * 0.3) continue;
                let color = colors[BODY + 1];
                if (isPin) color = colors[PINS];
                else if (x === -half || row === 0) color = colors[BODY + 2];
                else if (x === half) color = colors[BODY];
                else if (x > half * 0.35) color = dim(colors[BODY + 1], 0.78);
                plot(middle + x, y, color);
            }
        }

        // Leuchtsäule: ganz AUDxVOL, hell der gespielte Pegel
        const span = tall - 10;
        const step = Math.max(2, Math.floor(span / LEDS));
        const inner = Math.max(1, half - 3);
        for (let led = 0; led < LEDS; led++) {
            const isSet = volume > led * 4;
            const isLoud = level * LEDS > led + 0.3;
            const shade = isLoud ? 1 : (isSet ? 0.42 : 0.12);
            const base = horizon - 4 - led * step;
            for (let line = 0; line < step - 1; line++) {
                for (let x = -inner; x <= inner; x++) {
                    const round = 1 - (x / (inner + 1)) ** 2 * 0.55;
                    const full = isLoud && round > 0.93 - 0.2 * pace.impulse ? colors[light + 2] : colors[light + 1];
                    plot(middle + x, base - line, mix(colors[light], full, shade * round));
                }
            }
        }
    }

    paintBoard(w, h, horizon) {
        const { field: { cells }, colors: { colors }, scroll, pace, pulses, voices } = this;
        const tables = this.mirrors.map((mirror) => mirror.tint(colors[BOARD]));
        const depth = h - horizon;
        const middle = w / 2;
        const wave = this.waveAge < 1 ? this.waveAge * 1.15 : 5;
        for (let line = 0; line < depth; line++) {
            const near = (line + 0.5) / depth;
            const out = (horizon + line) * w;
            const source = Math.max(0, horizon - 1 - line) * w;
            const level = Math.min(tables.length - 1, near * 1.25 * (tables.length - 1));
            const pattern = (line & 3) * 4;
            const [clear, matt] = [tables[Math.floor(level)], tables[Math.ceil(level)]];
            const share = level - Math.floor(level);
            for (let start = 0; start < 4; start++) {
                const table = share > BAYER[pattern + start] ? matt : clear;
                for (let x = start; x < w; x += 4) cells[out + x] = table[cells[source + x]];
            }

            // Raster aus Leiterbahnen, eine Welle je Beat
            const isCrest = Math.abs(near - wave) < 0.06;
            const boost = (isCrest ? 0.55 * this.waveStrength : 0) + 0.12 * pace.impulse;
            const along = 1 / near;
            const next = 1 / Math.min(1, near + 1 / depth);
            const isRung = Math.floor(along * 1.6 + scroll) !== Math.floor(next * 1.6 + scroll);
            const lit = clamp01(0.12 + 0.55 * near + boost);
            if (isRung) {
                for (let x = 0; x < w; x++) cells[out + x] = mix(cells[out + x], colors[TRACE], lit * 0.75);
            }
            const gap = Math.max(3, (w * 0.05 + 12) * (0.16 + near * 1.6));
            for (let x = middle % gap; x < w; x += gap) cells[out + (x | 0)] = mix(cells[out + (x | 0)], colors[TRACE], lit * 0.8);

            // Leiterbahnen der vier Kanäle mit dem Licht des letzten Anschlags
            for (let place = 0; place < 4; place++) {
                const channel = ORDER[place];
                const light = place < 2 ? LEFT : RIGHT;
                const start = w * PLACES[place];
                const x = Math.round(start + (start - middle) * near * 0.75);
                const wide = Math.max(1, Math.round(1 + near * 3));
                const place01 = pulses[channel] / PULSE_SECONDS;
                const pulse = Math.max(0, 1 - Math.abs(near - place01 * 1.3) * 7) * (1 - place01);
                const shade = clamp01(0.25 + 0.4 * voices.levels[channel] + pulse);
                const shown = mix(colors[light], pulse > 0.5 ? colors[light + 2] : colors[light + 1], shade);
                for (let i = Math.max(0, x - wide); i <= Math.min(w - 1, x + wide); i++) {
                    cells[out + i] = Math.abs(i - x) === wide && wide > 1 ? dim(shown, 0.5) : shown;
                }
            }
        }
        const edge = mix(colors[TRACE], colors[RINGS], 0.4 + 0.5 * pace.impulse);
        cells.fill(edge, horizon * w, horizon * w + w);
    }

    paintLabels(w, h, horizon, channels) {
        const { colors: { colors } } = this;
        if (w < 200 || h - horizon < 60) return;
        for (let place = 0; place < 4; place++) {
            const channel = ORDER[place];
            const { period, volume } = channels[channel];
            const left = Math.round(w * PLACES[place]) + (place < 2 ? 8 : -46); // zur Bildmitte hin, neben der Leiterbahn
            const upper = horizon + Math.round((h - horizon) * 0.3);
            const color = mix(colors[BOARD], colors[(place < 2 ? LEFT : RIGHT) + 2], 0.75);
            const dark = mix(colors[BOARD], colors[TRACE], 0.8);
            this.write(`AUD${channel}`, left, upper, color);
            this.write('PER', left, upper + 10, dark);
            this.write(String(period).padStart(3, '0'), left + 20, upper + 10, color);
            this.write('VOL', left, upper + 20, dark);
            this.write(String(volume).padStart(2, '0'), left + 20, upper + 20, color);
        }
    }

    write(text, left, upper, color) {
        const { cells, columns, rows } = this.field;
        for (let i = 0; i < text.length; i++) {
            const glyph = GLYPHS[text[i]];
            for (let y = 0; y < 7; y++) {
                for (let x = 0; x < 5; x++) {
                    const column = left + i * 6 + x;
                    if (glyph[y] & (16 >> x) && column >= 0 && column < columns && upper + y < rows) cells[(upper + y) * columns + column] = color;
                }
            }
        }
    }
}

// Register der vier Kanäle. Ohne Registerbild steht die Lautstärke für alles.
export function readChannels(metrics) {
    const regs = metrics?.regs;
    const mask = regs ? regs[31] & 15 : 15;
    return [0, 1, 2, 3].map((channel) => {
        const at = channel * 7;
        const period = regs ? (regs[at + 4] << 8) | regs[at + 5] : 428;
        const volume = regs ? Math.min(64, regs[at + 6]) : Math.round(clamp01(metrics?.smooth?.[channel]) * 64);
        const isFetching = Boolean(mask & (1 << channel)) && period > 0;
        return { period: period || 0, volume: volume || 0, rate: isFetching ? Math.min(32000, PAULA_CLOCK / period) : 0, isFetching };
    });
}

// Konzentrische Ringe mit weichem Profil um die Bildmitte, doppelt so groß wie der Himmel
function ringPicture(width, height) {
    const cells = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const distance = Math.hypot(x - width / 2, (y - height / 2) * 1.08);
            cells[y * width + x] = Math.round((0.5 + 0.5 * Math.cos(distance / RING * Math.PI)) * (RING_LEVELS - 1));
        }
    }
    return { cells, width, height };
}
