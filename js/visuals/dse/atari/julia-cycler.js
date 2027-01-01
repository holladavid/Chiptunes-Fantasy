// === js/visuals/dse/atari/julia-cycler.js ===
// Julia-Mengen auf einer Rundreise. Der Punkt c wandert dicht außen am Rand der Mandelbrotmenge
// entlang, wo die schönsten Formen liegen: Spiralen, Blitze, Seepferdchen. Alles hängt nur vom Ort auf
// dieser Reise ab, deshalb könnte ein ST ein Stück davon vorausrechnen und wie einen Film abspielen.
// Jede Julia-Menge ist punktsymmetrisch, also reicht die Hälfte.
//
// Bewegt wird das Bild vor allem durch die Palette: Neun Register laufen als Farbkreis durch die
// Bänder. Ruhige, dunkle Töne liegen außen, damit die großen Flächen nicht blitzen. Die Bänder
// leuchten mit den drei Stimmen des YM2149, ein Beat schickt Licht von außen in die Tiefe.

import { BAYER, ColorFade, Pace, ShifterField, Voices, approach, lerp, lineColor, mix } from './atari-kit.js';

const OUTER = 4;                   // Register 0 bis 3: außen, dunkel
const RING = 9;                    // Register 4 bis 12: Farbkreis der Bänder
const INNER = 3;                   // Register 13 bis 15: im Inneren der Menge
const FORM_SECONDS = 0.04;
const DEEPEST = 44;                // so viele Schritte rechnet eine Zelle höchstens
const ESCAPE = 36;
const FIRST_BAND = 3.4;            // ab dieser Tiefe beginnt der Farbkreis
const BANDS = 4.2;                 // Bänder, bis sich die Tiefe verdoppelt

// Farbwelt: außen von dunkel nach hell (4), Farbkreis (6), Inneres (3)
const WORLDS = [
    [0x001, 0x002, 0x103, 0x205, 0x306, 0x716, 0x743, 0x773, 0x475, 0x137, 0x000, 0x101, 0x203],
    [0x001, 0x011, 0x022, 0x033, 0x044, 0x265, 0x673, 0x775, 0x740, 0x512, 0x000, 0x010, 0x021],
    [0x100, 0x200, 0x301, 0x401, 0x603, 0x730, 0x762, 0x776, 0x656, 0x415, 0x000, 0x100, 0x201],
    [0x001, 0x001, 0x002, 0x012, 0x013, 0x025, 0x147, 0x467, 0x336, 0x114, 0x000, 0x001, 0x002]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

export class AtariJuliaCycler {
    constructor() {
        this.name = 'Atari ST Julia Cycler';
        this.pace = new Pace();
        this.voices = new Voices(0.08);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();

        this.journey = 0.62;               // Ort auf der Reise, eine Runde ist 1
        this.speed = 1;
        this.phase = 0;                    // Drehung des Farbkreises
        this.waveAge = Infinity;
        this.waveStrength = 0;
        this.ring = new Uint16Array(RING);
        this.clock = 0;
        // Je Zelle von 2 × 2 Pixeln zwei Register und ihr Mischungsverhältnis
        this.lower = new Uint8Array(0);
        this.upper = new Uint8Array(0);
        this.shares = new Float32Array(0);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        field.fit(w, h);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        this.loadColors(h);
        if (this.isDue(w, h)) {
            this.calculate(w, h);
            this.paint(w, h);
        }
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.waveAge = 0;
        this.waveStrength = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.35 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.5, 1.4, tension) * calm - this.speed) * approach(0.5, dt);
        this.journey = (this.journey + dt * this.speed * (1 + 1.6 * pace.impulse) * 0.016) % 1;
        this.phase = (this.phase + dt * this.speed * (0.16 + 0.24 * pace.impulse)) % 1;
        this.waveAge += dt;
    }

    loadColors(h) {
        const { field: { registers }, colors: { colors, light }, voices, ring, phase } = this;
        const cycle = colors.subarray(OUTER, OUTER + 6);
        for (let band = 0; band < RING; band++) {
            // Weich zwischen den sechs Farben des Kreises
            const place = ((band / RING - phase + 1) % 1) * 6;
            const from = Math.floor(place) % 6;
            const color = mix(cycle[from], cycle[(from + 1) % 6], place - Math.floor(place));
            const wave = Math.max(0, 1 - Math.abs(band / RING - this.waveAge * 1.9 + 0.1) * 5) * this.waveStrength;
            const level = voices.at(band / (RING - 1));
            ring[band] = mix(mix(0x000, color, 0.6 + 0.4 * level), 0x777, wave * 0.55 * light);
        }
        const ends = [0, 0];
        for (let row = 0; row < h; row++) {
            const line = row * 16;
            const near = 1 - Math.abs(row / h * 2 - 1);
            for (let i = 0; i < OUTER; i++) {
                ends[0] = mix(colors[i], 0x000, 0.55);
                ends[1] = colors[i];
                registers[line + i] = lineColor(ends, 0.35 + 0.65 * near, row);
            }
            registers.set(ring, line + OUTER);
            registers.set(colors.subarray(OUTER + 6, OUTER + 6 + INNER), line + OUTER + RING);
        }
    }

    // Die Form wechselt mit 25 Bildern je Sekunde. Dazwischen bewegt sich allein die Palette.
    isDue(w, h) {
        const cells = Math.ceil(w / 2) * Math.ceil(h / 2);
        this.clock += this.pace.dt;
        if (this.shares.length === cells && this.clock < FORM_SECONDS - 1e-6) return false;
        this.clock = 0;
        if (this.shares.length !== cells) {
            this.lower = new Uint8Array(cells);
            this.upper = new Uint8Array(cells);
            this.shares = new Float32Array(cells);
        }
        return true;
    }

    calculate(w, h) {
        const { lower, upper, shares } = this;
        const wide = Math.ceil(w / 2);
        const tall = Math.ceil(h / 2);
        const angle = this.journey * 2 * Math.PI;
        // Rand der Hauptkardioide, ein wenig nach außen geschoben
        const cx = 1.045 * (0.5 * Math.cos(angle) - 0.25 * Math.cos(2 * angle));
        const cy = 1.045 * (0.5 * Math.sin(angle) - 0.25 * Math.sin(2 * angle));
        const scale = (1.12 + 0.13 * Math.cos(angle)) * 2 / Math.min(wide * 0.8, tall);
        const [sin, cos] = [Math.sin(angle) * scale, Math.cos(angle) * scale];
        const last = wide * tall - 1;
        for (let row = 0; row < Math.ceil(tall / 2); row++) {
            const v = row - (tall - 1) / 2;
            for (let column = 0; column < wide; column++) {
                const u = column - (wide - 1) / 2;
                let x = u * cos - v * sin;
                let y = u * sin + v * cos;
                let x2 = x * x;
                let y2 = y * y;
                let step = 0;
                let closest = 9;
                while (step < DEEPEST && x2 + y2 < ESCAPE) {
                    y = 2 * x * y + cy;
                    x = x2 - y2 + cx;
                    x2 = x * x;
                    y2 = y * y;
                    if (x2 + y2 < closest) closest = x2 + y2;
                    step++;
                }
                let tone;
                let [first, count] = [OUTER + RING, INNER];
                if (step === DEEPEST) tone = Math.min(INNER - 1, Math.sqrt(closest) * 1.6 * (INNER - 1));
                else {
                    // Der gebrochene Anteil macht aus den Stufen einen Verlauf.
                    const level = Math.max(0, step + 1.84 - Math.log2(Math.log2(x2 + y2)));
                    if (level < FIRST_BAND) [tone, first, count] = [Math.min(OUTER - 1, level / FIRST_BAND * (OUTER - 0.6)), 0, OUTER];
                    else [tone, first, count] = [Math.log2(level / FIRST_BAND) * BANDS % RING, OUTER, RING];
                }
                const below = tone | 0;
                const cell = row * wide + column;
                lower[cell] = lower[last - cell] = first + below;
                upper[cell] = upper[last - cell] = first + (count === RING ? (below + 1) % RING : Math.min(count - 1, below + 1));
                shares[cell] = shares[last - cell] = tone - below;
            }
        }
    }

    paint(w, h) {
        const { field: { cells }, lower, upper, shares } = this;
        const wide = Math.ceil(w / 2);
        for (let row = 0; row < h; row++) {
            const pattern = (row & 3) * 4;
            const out = row * w;
            for (let x = 0, cell = (row >> 1) * wide; x < w; cell++) {
                const share = shares[cell];
                const near = lower[cell];
                const far = upper[cell];
                // Der Dither arbeitet auf ganzen Pixeln, zwei je Zelle und Zeile.
                cells[out + x] = share + BAYER[pattern + (x & 3)] >= 1 ? far : near;
                x++;
                if (x < w) cells[out + x] = share + BAYER[pattern + (x & 3)] >= 1 ? far : near;
                x++;
            }
        }
    }
}
