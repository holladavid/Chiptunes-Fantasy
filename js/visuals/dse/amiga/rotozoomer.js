// === js/visuals/dse/amiga/rotozoomer.js ===
// Drehzoomer in Copper-Chunky: Zellen von 2 × 2 Pixeln, jede holt ihre Farbe aus einer Textur mit
// Relief. Je Zeile dürfen Winkel und Maßstab leicht abweichen, daraus werden Biegung und Linse.
//
// Der Maßstab bleibt so, dass keine Texturzelle übersprungen wird. Deshalb ist das Muster auch in
// voller Fahrt scharf. Im Climax werden die Felder der zweiten Farbe zu Fenstern, durch die eine
// zweite, tiefer liegende Ebene zu sehen ist.

import { GLYPHS } from '../../utils/bitmap-font.js';
import { BAYER, ColorFade, OcsField, Pace, Voices, approach, clamp01, lerp, once, ramp, smoothstep } from './amiga-kit.js';

export const SIZE = 128;            // Kantenlänge einer Textur, Zweierpotenz
export const MASK = SIZE - 1;
export const FINE_BITS = 4;         // 16 Teilstufen je Helligkeitsstufe, damit die Pixelschleife ganzzahlig bleibt
const FINE = 1 << FINE_BITS;
export const STEPS = 28;            // Stufen einer Rampe
export const MARGIN = 10;           // Spielraum für Licht, oben und unten
export const RAMP = STEPS + 2 * MARGIN;
export const WINDOW = 1024;         // Kennzeichen der zweiten Farbe
const THRESHOLDS = Int16Array.from(BAYER, (share) => share * FINE);
const MODES = 3;             // 0 gerade, 1 gebogen, 2 Linse

const WORLDS = [
    [[0x013, 0x15a, 0x4af, 0xdff], [0x113, 0x346, 0x79b, 0xfff]],
    [[0x201, 0x822, 0xe73, 0xfe9], [0x112, 0x424, 0xa56, 0xfdb]],
    [[0x011, 0x054, 0x3b7, 0xdfb], [0x121, 0x452, 0xba4, 0xffb]],
    [[0x103, 0x428, 0xa6d, 0xfdf], [0x012, 0x146, 0x5ac, 0xdff]],
    [[0x001, 0x124, 0x458, 0x9bd], [0x001, 0x223, 0x556, 0xaac]]
].map((pair) => Uint16Array.from(pair.flatMap(litRamp)));
const NIGHT = 4;

export class AmigaRotoZoomer {
    constructor() {
        this.name = 'Amiga RotoZoomer';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField(2);

        this.texture = 0;
        this.lastTexture = 0;
        this.textureShare = 1;     // Wechsel als Vorhang aus Zeilen
        this.mode = 0;
        this.bend = 0;
        this.lens = 0;
        this.angle = 0.3;
        this.turnSpeed = 0.2;
        this.direction = 1;
        this.phase = 0;
        this.travel = 0;
        this.depth = 0;            // 0 bis 1: so weit sind die Fenster offen
        this.columnLight = new Int16Array(0);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        if (this.field.fit(width, height)) this.columnLight = new Int16Array(this.field.columns);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        this.paint(Math.min(width, height));
        this.field.draw(ctx, Math.floor(width));
    }

    hit(state) {
        const { pace } = this;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) {
            this.direction = -this.direction;
            this.mode = (this.mode + 1) % (state === 'playing' ? 2 : MODES);
        }
        if (pace.count % 8 === 0) {
            this.lastTexture = this.texture;
            this.texture = (this.texture + 1) % TEXTURES.length;
            this.textureShare = 0;
            this.colors.go((this.colors.next + 1) % NIGHT);
        }
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension, impulse } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        const turn = this.direction * calm * (lerp(0.12, 0.42, tension) + 0.9 * impulse);
        this.turnSpeed += (turn - this.turnSpeed) * approach(0.35, dt);
        this.angle += this.turnSpeed * dt;
        this.phase += dt * calm * lerp(0.35, 0.8, tension);
        this.travel += dt * calm * lerp(7, 22, tension);
        this.bend += ((this.mode === 1 ? 1 : 0) - this.bend) * approach(0.5, dt);
        this.lens += ((this.mode === 2 ? 1 : 0) - this.lens) * approach(0.5, dt);
        this.depth += ((state === 'climax' ? 1 : 0) - this.depth) * approach(0.5, dt);
        this.textureShare = Math.min(1, this.textureShare + dt / 0.7);
    }

    paint(minimum) {
        const { field, voices, pace, phase, depth, columnLight, colors: { colors } } = this;
        const { cells, columns, rows } = field;
        const middle = columns / 2;
        const lines = Math.ceil(rows / 2);
        const flat = Math.min(1, 1.8 * lines / columns);        // auf breiten Bühnen nur sanft biegen
        const zoom = lerp(0.62, 0.4 + 0.24 * Math.sin(phase * 1.1), 0.7) * (1 - 0.13 * pace.impulse) * 256 / Math.max(120, minimum);
        const driftX = this.travel + 26 * Math.sin(phase * 0.7);
        const driftY = this.travel * 0.6 + 26 * Math.cos(phase * 0.9);
        const beam = middle + Math.sin(phase * 1.7) * middle * 0.9;
        for (let x = 0; x < columns; x++) {
            const near = 1 - Math.min(1, Math.abs(x - beam) / (columns * 0.32));
            columnLight[x] = FINE * (5 * voices.at(x / columns) - 5.5 * ((x - middle) / middle) ** 2 + 4 * near * near);
        }

        for (let line = 0; line < lines; line++) {
            const dy = line - lines / 2;
            const place = dy / lines;                                       // -0,5 bis 0,5
            const angle = this.angle + this.bend * flat * 0.45 * Math.sin(place * 4.2 + phase * 2.3);
            const scale = zoom * (1 - this.lens * flat * 0.42 * Math.cos(place * Math.PI));
            const light = Math.round(FINE * (0.5 - 20 * place * place + 2.5 * pace.impulse));
            const texture = TEXTURES[(line * 7 % 16) / 16 < this.textureShare ? this.texture : this.lastTexture]();
            const stepU = Math.round(Math.cos(angle) * scale * 65536);
            const stepV = Math.round(Math.sin(angle) * scale * 65536);
            let u = Math.round((driftX - Math.cos(angle) * scale * middle - Math.sin(angle) * scale * dy) * 65536);
            let v = Math.round((driftY - Math.sin(angle) * scale * middle + Math.cos(angle) * scale * dy) * 65536);
            // Tiefere Ebene: doppelt so fern, dreht langsamer mit
            const farAngle = angle * 0.6 + 0.8;
            const farU = Math.round(Math.cos(farAngle) * scale * 1.9 * 65536);
            const farV = Math.round(Math.sin(farAngle) * scale * 1.9 * 65536);
            const farStartU = Math.round((driftX * 0.5 - Math.cos(farAngle) * scale * 1.9 * middle - Math.sin(farAngle) * scale * 1.9 * dy) * 65536);
            const farStartV = Math.round((driftY * 0.5 - Math.sin(farAngle) * scale * 1.9 * middle + Math.cos(farAngle) * scale * 1.9 * dy) * 65536);

            const out = line * 2 * columns;
            const pattern = (line & 3) * 4;
            const isOpen = depth > 0.02;
            for (let x = 0; x < columns; x++, u += stepU, v += stepV) {
                const threshold = pattern + (x & 3);
                let value = texture[((v >> 16) & MASK) * SIZE + ((u >> 16) & MASK)];
                let lift = light + columnLight[x] + THRESHOLDS[threshold];
                if (isOpen && value >= WINDOW && depth > BAYER[threshold]) {
                    value = texture[(((farStartV + farV * x) >> 16) & MASK) * SIZE + (((farStartU + farU * x) >> 16) & MASK)] | WINDOW;
                    lift -= 8 * FINE;
                }
                const level = MARGIN + (((value & (WINDOW - 1)) + lift) >> FINE_BITS);
                cells[out + x] = colors[(value >= WINDOW ? RAMP : 0) + (level < 0 ? 0 : (level >= RAMP ? RAMP - 1 : level))];
            }
            if (line * 2 + 1 < rows) cells.copyWithin(out + columns, out, out + columns);
        }
    }
}

// Rampe mit Reserve: unten bis fast schwarz, oben bis fast weiß
function litRamp(stops) {
    const middle = ramp(stops, STEPS);
    const dark = ramp([0x000, middle[0]], MARGIN + 1).subarray(0, MARGIN);
    const bright = ramp([middle[STEPS - 1], 0xfff], MARGIN + 1).subarray(1);
    return [...dark, ...middle, ...bright];
}

function paintTexture(shade) {
    const cells = new Uint16Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const [level, isWindow] = shade(x, y);
            cells[y * SIZE + x] = Math.round(clamp01(level) * (STEPS - 1) * FINE) + (isWindow ? WINDOW : 0);
        }
    }
    return cells;
}

// Abgeschrägte Platten mit Nieten, abwechselnd in beiden Farben
function plates(x, y) {
    const tileX = x & 31;
    const tileY = y & 31;
    const isWindow = ((x >> 5) + (y >> 5)) % 2 === 1;
    const edge = Math.min(tileX, tileY, 31 - tileX, 31 - tileY);
    if (edge < 3) return [tileX + tileY < 31 ? 0.86 - edge * 0.05 : 0.16 + edge * 0.05, isWindow];
    return [dome(tileX - 15.5, tileY - 15.5, 9.5) ?? 0.44, isWindow];
}

// Geflecht aus runden Bändern, die abwechselnd oben und unten liegen
function weave(x, y) {
    const isAcross = ((x >> 5) + (y >> 5)) % 2 === 0;
    const along = (isAcross ? x : y) & 31;
    const across = ((isAcross ? y : x) & 31) - 15.5;
    if (Math.abs(across) > 13) return [0.05, !isAcross];
    const round = Math.sqrt(1 - (across / 15) ** 2);
    const under = smoothstep(0, 7, Math.min(along, 31 - along));
    const strands = 0.06 * Math.cos(across * 1.45);
    return [(0.14 + 0.62 * round - 0.012 * across + strands) * (0.45 + 0.55 * under), !isAcross];
}

// Platine mit den Chips des Rechners
function board(x, y) {
    const names = ['PAULA', 'DENISE', 'AGNUS', '68000'];
    const chip = names[(x >> 6) + 2 * (y >> 6)];
    const left = (x & 63) - 6;
    const upper = (y & 63) - 18;
    if (left >= 0 && left < 52 && upper >= 0 && upper < 28) {
        if (upper < 4 || upper >= 24) return [left % 6 > 1 && left % 6 < 5 ? 0.92 : 0.12, false];
        if (upper === 4 || left === 0) return [0.55, false];
        if (upper === 23 || left === 51) return [0.05, false];
        const letterX = left - Math.floor((52 - chip.length * 6) / 2);
        const row = upper - 10;
        const glyph = GLYPHS[chip[Math.floor(letterX / 6)]];
        if (glyph && row >= 0 && row < 7 && letterX >= 0 && letterX % 6 < 5 && glyph[row] & (16 >> (letterX % 6))) return [1, false];
        return [0.24, false];
    }
    const lane = (x + (((y & 63) < 32) ? y & 15 : 15 - (y & 15))) & 15;
    return [lane < 2 ? 0.8 : (lane === 2 ? 0.24 : 0.42), true];
}

// Kuppeln in runden Mulden
function domes(x, y) {
    const shifted = (y >> 5) & 1 ? x + 16 : x;
    const dx = (shifted & 31) - 15.5;
    const dy = (y & 31) - 15.5;
    const distance = Math.hypot(dx, dy);
    if (distance < 10.5) return [dome(dx, dy, 10.5), false];
    if (distance < 14.5) return [0.45 + (dx + dy) / distance * 0.27, true];
    return [0.4, true];
}

// Helligkeit einer Kugel mit Licht von links oben, null außerhalb
function dome(dx, dy, radius) {
    const inside = radius * radius - dx * dx - dy * dy;
    if (inside <= 0) return null;
    const facing = (-0.5 * dx - 0.55 * dy + 0.67 * Math.sqrt(inside)) / radius;
    return 0.16 + 0.66 * Math.max(0, facing) + (facing > 0.93 ? 0.2 : 0);
}

export const TEXTURES = [plates, weave, board, domes].map((shade) => once(() => paintTexture(shade)));
