// === js/visuals/dse/atari/ym-silicon-bg.js ===
// Der YM2149 von innen, gezeichnet aus seinen 14 Registern. Die drei Oszilloskope raten nicht, sie
// rechnen: Teiler, Mixer, Rauschen und Hüllkurve ergeben dieselbe Welle, die der Chip gerade ausgibt.
// Läuft die Hüllkurve schnell genug, sieht man deshalb auch den Buzzer. Oben schiebt das 17 Bit lange
// Rauschregister, daneben steht die Form aus R13.
//
// Unten verlässt jede Stimme den Chip auf ihrer Leiterbahn. Die Impulse darauf bewegt niemand: Die Bahn
// steht still, der Timer B lädt nur in jeder Zeile eine andere Farbe. Vorn liegen die Register selbst.

import { GLYPHS } from '../../utils/bitmap-font.js';
import { ColorFade, Pace, ShifterField, Voices, approach, clamp01, dim, hash, isLaid, lerp, lineColor, mix } from './atari-kit.js';

const HORIZON = 0.55;
const CLOCK = 2000000;
const SCOPE_SECONDS_PER_PIXEL = 0.012 / 100; // gut zwölf Millisekunden auf 100 Pixeln
const TRACES = 4;                  // so viele Bilder leuchtet der Phosphor nach
const HIGHEST = 6;                 // Teiler bis hier liegen über dem Hörbaren und stehen für „Ton aus“
const NOTES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];

// Register des Shifters. Unter dem Horizont bedeuten einige etwas anderes.
const BACK = 0;
const BODY = 1;                    // unten: das Gitter der Platine
const GRID = 2;                    // unten: die Schrifttafel
const TRACE = 3;                   // drei Stimmen, hell
const GHOST = 6;                   // drei Stimmen, nachleuchtend
const TEXT = 9;
const FAINT = 10;
const GOLD = 11;
const BRASS = 12;
const EDGE = 13;
const HOT = 14;
const WHITE = 15;

// Farbwelt: Himmel oben und unten, Chip oben und unten, Raster, Stimmen A bis C, Schrift, Gold, Kante,
// Platine fern und nah, Leiterbahn
const WORLDS = [
    [0x001, 0x103, 0x012, 0x001, 0x023, 0x070, 0x067, 0x740, 0x567, 0x751, 0x245, 0x022, 0x010, 0x043],
    [0x001, 0x201, 0x101, 0x001, 0x212, 0x760, 0x716, 0x167, 0x756, 0x752, 0x425, 0x203, 0x100, 0x415],
    [0x001, 0x012, 0x011, 0x000, 0x122, 0x276, 0x470, 0x715, 0x676, 0x750, 0x344, 0x013, 0x001, 0x146],
    [0x000, 0x001, 0x001, 0x000, 0x012, 0x145, 0x235, 0x425, 0x346, 0x431, 0x123, 0x001, 0x000, 0x013]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;
const [SKY, CHIP, MESH, VOICE, LETTERS, PINS, RIM, BOARD, LANE] = [0, 2, 4, 5, 8, 9, 10, 11, 13];

export class YmSiliconBg {
    constructor() {
        this.name = 'YM2149F Microverse';
        this.pace = new Pace();
        this.voices = new Voices(0.03);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();

        this.registers = new Uint8Array(14);
        this.ages = new Float32Array(14).fill(9); // Sekunden seit der letzten Änderung
        this.shape = 8;
        this.noise = 1;                  // das 17 Bit lange Schieberegister
        this.noiseClock = 0;
        this.traces = Array.from({ length: TRACES }, () => new Int16Array(0));
        this.newest = 0;
        this.travel = 0;
        this.speed = 1;
        this.scroll = 0;
        this.punch = 0;
        this.waveAge = Infinity;
        this.waveStrength = 0;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.max(1, Math.floor(h * HORIZON)));
        this.prepare(w, h);
        this.listen(metrics);
        this.move(state, metrics);
        this.loadColors(h, horizon);
        this.paintScene(w, h, horizon);
        field.draw(ctx, w);
    }

    prepare(w, h) {
        if (this.field.fit(w, h)) this.traces.forEach((_, i) => { this.traces[i] = new Int16Array(w).fill(-1); });
    }

    paintScene(w, h, horizon) {
        this.field.cells.fill(BACK);
        this.paintChip(w, h, horizon);
        this.paintBoard(w, h, horizon);
        this.paintRegisters(w, h, horizon);
    }

    // Übernimmt das Registerbild. Ohne eines spielen drei gedachte Stimmen nach den Pegeln.
    listen(metrics) {
        const { registers, ages, pace } = this;
        const regs = metrics?.regs?.length >= 14 ? metrics.regs : inventRegisters(metrics);
        for (let i = 0; i < 14; i++) {
            ages[i] += pace.dt;
            if (i === 13 && regs[i] === 255) continue;      // R13 wurde nicht beschrieben
            if (registers[i] !== regs[i]) ages[i] = 0;
            registers[i] = regs[i];
        }
        this.shape = registers[13] & 15;
        for (this.noiseClock += pace.dt * 260 / ((registers[6] & 31) + 6); this.noiseClock >= 1; this.noiseClock--) {
            this.noise = (this.noise >> 1) | (((this.noise ^ (this.noise >> 3)) & 1) << 16);
        }
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(1.1, 2.8, tension) * calm - this.speed) * approach(0.5, dt);
        this.travel = (this.travel + dt * this.speed * (1 + 0.5 * pace.impulse)) % 1024;
        this.scroll += dt * calm;
        this.punch *= Math.exp(-dt / 0.14);
        this.waveAge += dt;
        if (pace.level === 0) return;
        this.punch = pace.level / 3;
        this.waveAge = 0;
        this.waveStrength = pace.level / 3;
        if (state !== 'afterglow' && state !== 'stopping' && pace.count > 0 && pace.count % 16 === 0) {
            this.colors.go((this.colors.next + 1) % NIGHT);
        }
    }

    loadColors(h, horizon) {
        const { field, colors: { colors, light }, punch, voices, pace, waveAge, travel, registers } = this;
        const line = new Uint16Array(16);
        const shine = (color, share) => mix(color, 0x777, share * light);
        line[WHITE] = dim(0x777, light);
        line[TEXT] = colors[LETTERS];
        line[FAINT] = dim(colors[LETTERS], 0.45);
        line[HOT] = shine(colors[PINS], 0.35);
        line[GOLD] = colors[PINS];
        line[BRASS] = dim(colors[PINS], 0.5);
        line[EDGE] = shine(colors[RIM], 0.5 * punch);
        for (let row = 0; row < horizon; row++) {
            const place = row / horizon;
            line[BACK] = lineColor(colors.subarray(SKY, SKY + 2), place ** 1.6, row, light);
            line[BODY] = lineColor(colors.subarray(CHIP, CHIP + 2), place, row);
            line[GRID] = mix(line[BODY], colors[MESH], 0.75);
            for (let voice = 0; voice < 3; voice++) {
                line[TRACE + voice] = shine(colors[VOICE + voice], 0.45 * punch);
                line[GHOST + voice] = mix(line[BODY], colors[VOICE + voice], 0.4);
            }
            field.load(line, 0, row, row + 1);
        }
        const wave = waveAge * 1.2;
        for (let row = horizon; row < h; row++) {
            const near = (row - horizon + 0.5) / (h - horizon);
            if (!isLaid(pace.visibility, near, row)) {
                field.registers.fill(0, row * 16, row * 16 + 16);
                continue;
            }
            const crest = Math.max(0, 1 - Math.abs(near - wave) * 9) * this.waveStrength;
            line[BACK] = mix(lineColor(colors.subarray(BOARD, BOARD + 2), near, row), colors[LANE], 0.45 * crest);
            line[BODY] = shine(mix(line[BACK], colors[LANE], 0.45 + 0.35 * near), 0.4 * crest);
            line[GRID] = mix(line[BACK], 0x000, 0.6);
            // Impulse auf den Leiterbahnen: Abstand nach dem Teiler, Helligkeit nach dem Pegel
            const along = 1.35 / near + travel;
            for (let voice = 0; voice < 3; voice++) {
                const color = colors[VOICE + voice];
                const { period, hasTone, hasNoise } = readVoice(registers, voice);
                const spacing = lerp(0.28, 1.5, clamp01(Math.log2(Math.max(16, period) / 16) / 8));
                const isTone = hasTone && ((along / spacing) % 1) < 0.5;
                const isNoise = hasNoise && hash(Math.floor(along * 7)) > 0.5;
                const blurred = hasTone || hasNoise ? 0.45 : 0;    // am Horizont verschwimmt der Takt
                const pulse = lerp(blurred, isTone || isNoise ? 1 : 0, clamp01(near * 5));
                const level = pulse * voices.levels[voice];
                line[TRACE + voice] = shine(mix(dim(color, 0.22), color, level), 0.35 * level * level);
                line[GHOST + voice] = mix(line[BACK], color, 0.18 + 0.4 * level);
            }
            field.load(line, 0, row, row + 1);
        }
    }

    paintChip(w, h, horizon) {
        const { field, registers } = this;
        const pins = Math.max(2, Math.round(h * 0.035));
        const left = Math.round(w * 0.035) + 1;
        const right = w - left;
        const top = Math.max(1, Math.round(h * 0.025));
        const bottom = horizon - pins;
        if (right - left < 12 || bottom - top < 12) return;
        field.block(left, top, right, bottom, BODY);
        field.block(left, top, right, top + 1, EDGE);
        field.block(left, top, left + 1, bottom, EDGE);
        field.block(right - 1, top, right, bottom, GRID);
        field.block(left, bottom - 1, right, bottom, GRID);
        // Beinchen stehen auf der Platine
        const gap = Math.max(5, Math.round((right - left) / 20));
        for (let x = left + (gap >> 1); x + 2 < right; x += gap) {
            field.block(x, bottom, x + 3, horizon, BRASS);
            field.block(x, bottom, x + 2, horizon, GOLD);
        }

        const isWide = right - left > 170;
        const head = bottom - top > 70 ? 13 : 0;
        if (head > 0) this.paintHead(left + 5, top + 4, right - 5);
        const upper = top + head + 3;
        const lower = bottom - 4;
        for (let voice = 0; voice < 3; voice++) {
            const across = isWide ? (right - left - 8) / 3 : right - left - 8;
            const tall = isWide ? lower - upper : (lower - upper) / 3;
            const x = Math.round(left + 4 + (isWide ? voice * across : 0));
            const y = Math.round(upper + (isWide ? 0 : voice * tall));
            this.paintScope(voice, readVoice(registers, voice), x + 2, y, Math.round(x + across - 3), Math.round(y + tall) - 2);
        }
        this.newest = (this.newest + 1) % TRACES;
    }

    // Kopfzeile: Name, Rauschregister, Hüllkurve
    paintHead(left, top, right) {
        const { field, noise, shape, registers } = this;
        const last = write(field, 'YM2149F', left, top, TEXT);
        const cells = 17 * 4;
        if (right - last < cells + 40) return;
        const isNoisy = (registers[7] & 0x38) !== 0x38;
        const middle = Math.round((last + right) / 2 - cells / 2);
        for (let bit = 0; bit < 17; bit++) {
            field.block(middle + bit * 4, top + 1, middle + bit * 4 + 3, top + 6, (noise >> (16 - bit)) & 1 ? (isNoisy ? HOT : BRASS) : GRID);
        }
        const isUsed = [8, 9, 10].some((i) => registers[i] & 16);
        const wide = Math.min(48, right - middle - cells - 10);
        for (let x = 0, before = -1; x < wide; x++) {
            const y = Math.round(top + 6 - 6 * envelope(shape, x / wide * 3.99));
            const from = before < 0 ? y : before;
            field.block(right - wide + x, Math.min(from, y), right - wide + x + 1, Math.max(from, y) + 1, isUsed ? HOT : FAINT);
            before = y;
        }
    }

    paintScope(voice, info, left, top, right, bottom) {
        const { field, traces, newest, shape, registers, voices, pace, scroll } = this;
        const [wide, tall] = [right - left, bottom - top];
        if (wide < 8 || tall < 6) return;
        const middle = (top + bottom) >> 1;
        for (let x = left; x < right; x += 4) field.block(x, middle, x + 1, middle + 1, GRID);
        for (let part = 0; part <= 4; part++) {
            const x = Math.round(left + (wide - 8) * part / 4);
            for (let y = top; y < bottom; y += 4) field.block(x, y, x + 1, y + 1, GRID);
        }

        // Pegelleiter: 16 Stufen des DA-Wandlers
        const level = info.hasEnvelope ? Math.round(voices.levels[voice] * 15) : info.volume;
        const step = Math.max(1, Math.floor(tall / 16));
        for (let i = 0; i < 16; i++) {
            const y = bottom - (i + 1) * step;
            if (y >= top) field.block(right - 5, y, right, y + Math.max(1, step - 1), i < level ? (i > 12 ? WHITE : TRACE + voice) : GRID);
        }

        // Die Welle selbst. Der Phosphor hält die letzten Bilder.
        const trace = traces[newest];
        const from = left;
        const to = right - 8;
        const envelopeHz = CLOCK / (256 * Math.max(1, registers[11] | (registers[12] << 8)));
        const isBuzzer = info.hasEnvelope && envelopeHz > 18;
        const steady = info.hasEnvelope ? voices.levels[voice] : loudness(info.volume);
        const reach = tall * 0.46;
        for (let x = from; x < to; x++) {
            const time = (x - from) * SCOPE_SECONDS_PER_PIXEL;
            let height = isBuzzer ? envelope(shape, time * envelopeHz + 8) : steady;
            if (info.hasTone && (time * info.hertz) % 1 >= 0.5) height = -height;
            if (info.hasNoise) height *= hash(Math.floor(time * 6000) + Math.floor(scroll * 50) * 977) > 0.5 ? 1 : 0.15;
            if (!info.hasTone && !info.hasNoise && !isBuzzer) height = 0;
            trace[x] = Math.round(middle - height * reach * (0.94 + 0.06 * pace.impulse));
        }
        for (let age = TRACES - 1; age >= 0; age--) {
            const line = traces[(newest - age + TRACES) % TRACES];
            let before = line[from];
            for (let x = from; x < to; x++) {
                const y = line[x];
                if (y >= top && before >= top) field.block(x, Math.min(before, y), x + 1, Math.min(bottom, Math.max(before, y) + 1), age === 0 ? TRACE + voice : GHOST + voice);
                before = y;
            }
        }
        if (tall < 24 || wide < 60) return;
        let label = '---';
        if (info.hasTone && (info.volume > 0 || info.hasEnvelope)) label = noteOf(info.hertz);
        else if (isBuzzer) label = 'BUZZ';
        else if (info.hasNoise) label = 'NOISE';
        const text = `${'ABC'[voice]} ${label}`;
        field.block(left, top, left + text.length * 6 + 1, top + 9, BODY);
        write(field, text, left + 1, top + 1, TRACE + voice);
    }

    paintBoard(w, h, horizon) {
        const { field: { cells }, scroll } = this;
        const depth = h - horizon;
        const lanes = [1 / 6, 0.5, 5 / 6].map((place) => (w > 180 ? place : 0.5 + (place - 0.5) * 0.8));
        for (let row = horizon; row < h; row++) {
            const near = (row - horizon + 0.5) / depth;
            const out = row * w;
            const along = Math.floor(2.4 / near + scroll * 0.5);
            const next = Math.floor(2.4 / Math.min(1, near + 1 / depth) + scroll * 0.5);
            if (along !== next && near > 0.06) cells.fill(BODY, out, out + w);
            const gap = Math.max(4, (0.35 + near) * Math.min(w, h) * 0.2);
            for (let x = (w / 2) % gap; x < w; x += gap) cells[out + (x | 0)] = BODY;
            for (let voice = 0; voice < 3; voice++) {
                const x = Math.round(w / 2 + (lanes[voice] - 0.5) * w * (0.86 + 0.3 * near));
                const half = Math.max(1, Math.round(near * Math.min(w, h) * 0.055));
                const rim = 1 + Math.round(near * 3);
                for (let i = -half - rim; i <= half + rim; i++) {
                    if (x + i >= 0 && x + i < w) cells[out + x + i] = Math.abs(i) <= half ? TRACE + voice : GHOST + voice;
                }
            }
        }
        cells.fill(GOLD, horizon * w, horizon * w + w);
    }

    // Alle 14 Register als Hexzahlen auf der Platine; wer sich ändert, leuchtet auf.
    paintRegisters(w, h, horizon) {
        const { field, registers, ages, pace } = this;
        const columns = Math.min(7, Math.floor((w - 8) / 46));
        const lines = columns > 0 ? Math.ceil(14 / columns) : 9;
        const tall = lines * 11 + 3;
        if (tall > (h - horizon) * 0.62 || !isLaid(pace.visibility, 0.7, 0)) return;
        const left = Math.round((w - columns * 46) / 2);
        const top = h - tall - 3;
        field.block(left - 3, top, left + columns * 46 + 1, h - 3, GRID);
        for (let i = 0; i < 14; i++) {
            const x = left + (i % columns) * 46 + 1;
            const y = top + 3 + Math.floor(i / columns) * 11;
            const after = write(field, `R${i.toString(16).toUpperCase()}`, x, y, FAINT);
            write(field, registers[i].toString(16).toUpperCase().padStart(2, '0'), after + 4, y, ages[i] < 0.12 ? HOT : TEXT);
        }
    }
}

// Schreibt Text und liefert die Spalte dahinter
function write(field, text, left, top, register) {
    const { cells, columns, rows } = field;
    [...text].forEach((letter, i) => {
        const glyph = GLYPHS[letter];
        for (let y = 0; y < 7; y++) {
            for (let x = 0; x < 5; x++) {
                const column = left + i * 6 + x;
                if (glyph[y] & (16 >> x) && column >= 0 && column < columns && top + y >= 0 && top + y < rows) cells[(top + y) * columns + column] = register;
            }
        }
    });
    return left + text.length * 6;
}

function readVoice(registers, voice) {
    const period = Math.max(1, ((registers[voice * 2 + 1] & 15) << 8) | registers[voice * 2]);
    const mode = registers[8 + voice];
    return {
        period,
        hertz: CLOCK / (16 * period),
        hasTone: !(registers[7] & (1 << voice)) && period > HIGHEST,
        hasNoise: !(registers[7] & (8 << voice)),
        volume: mode & 15,
        hasEnvelope: Boolean(mode & 16)
    };
}

// Der DA-Wandler ist logarithmisch: jede Stufe drei Dezibel. Zur Anzeige etwas angehoben.
const loudness = (volume) => (volume === 0 ? 0 : 2 ** ((volume - 15) / 4));

// Verlauf der Hüllkurve nach den vier Bits aus R13. cycles: verstrichene Durchläufe
export function envelope(shape, cycles) {
    const [goesOn, isAttack, alternates, holds] = [shape & 8, shape & 4, shape & 2, shape & 1];
    const round = Math.floor(cycles);
    const share = cycles - round;
    if (round === 0) return isAttack ? share : 1 - share;
    if (!goesOn) return 0;
    if (holds) return Boolean(isAttack) !== Boolean(alternates) ? 1 : 0;
    const rises = Boolean(isAttack) !== Boolean(alternates && round & 1);
    return rises ? share : 1 - share;
}

export function noteOf(hertz) {
    const note = Math.round(12 * Math.log2(hertz / 440)) + 57;
    return note >= 0 && note < 120 ? `${NOTES[note % 12]}${Math.floor(note / 12)}` : '---';
}

// Für Proben ohne Chip: drei ruhige Töne, so laut wie die gemessenen Pegel
const TONES = [851, 338, 169];

function inventRegisters(metrics) {
    const regs = new Uint8Array(14);
    TONES.forEach((period, voice) => {
        regs[voice * 2] = period & 255;
        regs[voice * 2 + 1] = period >> 8;
        regs[8 + voice] = Math.round(clamp01(metrics?.smooth?.[voice]) * 15);
    });
    regs[7] = 0x38;
    regs[13] = 8;
    return regs;
}
