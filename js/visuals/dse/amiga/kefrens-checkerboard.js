// === js/visuals/dse/amiga/kefrens-checkerboard.js ===
// Schachboden bis zum Horizont. Der Copper setzt in jeder Zeile helle und dunkle Platten neu und
// lässt sie in der Ferne im Dunst zusammenlaufen, deshalb flimmert dort nichts.
//
// Darüber laufen Kefrens-Balken, je einer für Paulas vier Stimmen: ein Stück Balken je Zeile, ohne
// den Zeilenpuffer dazwischen zu löschen. So wird aus vier Farbklecksen ein Band mit Tiefe. Auf den
// dunklen Platten spiegeln sie sich nur.

import { ColorFade, FREE, OcsField, ORDER, Pace, Voices, approach, copperColor, isLaid, lerp, mix, ramp, smoothstep } from './amiga-kit.js';

const HORIZON = 0.55;
export const BAR_STEPS = 7;

// Aufbau einer Farbwelt
export const HAZE = 0;                 // Dunst, dann helle Platten fern und nah, dunkle Platten fern und nah
export const LIGHT = 1;
export const DARK = 3;
export const EDGE = 5;                 // Horizontlinie und Glanz
export const BARS = 6;                 // vier Balken von Rand zu Mitte

const world = (floor, bars) => Uint16Array.from([...floor, ...bars.flatMap((stops) => [...ramp(stops, BAR_STEPS)])]);
const WORLDS = [
    world([0x024, 0x05b, 0x07f, 0x013, 0x026, 0x6df], [[0x013, 0x08c, 0xaff], [0x201, 0xd36, 0xfcb], [0x210, 0xfa2, 0xffb], [0x102, 0x84e, 0xecf]]),
    world([0x313, 0x837, 0xd4a, 0x203, 0x416, 0xfa7], [[0x210, 0xe80, 0xfe9], [0x201, 0xe25, 0xfb9], [0x013, 0x3ae, 0xcff], [0x210, 0xea0, 0xffa]]),
    world([0x022, 0x075, 0x1ba, 0x012, 0x034, 0x8fb], [[0x011, 0x2c8, 0xcfe], [0x120, 0xae2, 0xffb], [0x013, 0x29e, 0xbef], [0x210, 0xeb3, 0xffc]]),
    world([0x211, 0x833, 0xd55, 0x112, 0x224, 0xfc7], [[0x200, 0xe42, 0xfca], [0x210, 0xe92, 0xfea], [0x112, 0x88c, 0xeef], [0x201, 0xd3a, 0xfbd]]),
    world([0x001, 0x124, 0x247, 0x001, 0x012, 0x58b], [[0x001, 0x147, 0x59c], [0x001, 0x236, 0x67a], [0x001, 0x147, 0x59c], [0x001, 0x236, 0x67a]])
];
const NIGHT = 4;

const FALL_STEPS = 3;            // so oft wird das herabhängende Stück dunkler

// So viele Zeilen fällt ein Balken herab, bis der Boden wieder frei liegt
const fallOf = (near) => 2 + 13 * near;

export class KefrensCheckerboard {
    constructor() {
        this.name = 'Kefrens Checkerboard';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.travel = 0;
        this.speed = 1;
        this.phase = 0;
        this.curve = 0;
        this.waveAge = Infinity;
        this.waveStrength = 0;
        this.ribbon = 0;                    // 0 bis 1: Breite der Balken
        this.bars = new Uint16Array(0);     // Zeilenpuffer der Balken
        this.barEnd = new Float32Array(0);  // bis zu dieser Zeile bleibt ein Stück stehen
        this.reach = [0, 0];                // Spalten, in denen Balken liegen
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.floor(h * HORIZON));
        if (field.fit(w, h, horizon)) {
            this.bars = new Uint16Array(w);
            this.barEnd = new Float32Array(w);
        }
        this.move(state, metrics);
        this.paint(w, h - horizon, Math.min(w, h));
        field.draw(ctx, w);
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        if (pace.level > 0) {
            this.waveAge = 0;
            this.waveStrength = pace.level / 3;
            if (state !== 'afterglow' && state !== 'stopping' && pace.count > 0 && pace.count % 8 === 0) {
                this.colors.go((this.colors.next + 1) % NIGHT);
            }
        }
        this.waveAge += dt;
        const speed = lerp(1.1, 3, tension) * calm;
        this.speed += (speed - this.speed) * approach(0.4, dt);
        this.travel = (this.travel + dt * this.speed * (1 + 0.8 * pace.impulse)) % 1024;
        this.phase += dt * calm * lerp(0.8, 1.9, tension);
        this.curve += (lerp(0.15, 1, tension) - this.curve) * approach(0.6, dt);
        const ribbon = { playing: 0.45, buildup: 0.75, climax: 1 }[state] ?? 0.3;
        this.ribbon += (ribbon - this.ribbon) * approach(0.5, dt);
    }

    paint(w, depth, minimum) {
        const { field: { cells }, colors: { colors }, bars, barEnd, reach, phase, pace } = this;
        const middle = w / 2;
        const lift = 1 - 0.1 * pace.impulse;                  // der Beat drückt die Kamera etwas herunter
        const wave = this.waveAge < 0.9 ? this.waveAge / 0.9 * 1.15 : 5;
        const sheen = 0.5 + 0.42 * Math.sin(phase * 0.6);     // Glanzstreifen, der über den Boden wandert
        const lights = [colors[HAZE], colors[LIGHT], colors[LIGHT + 1]];
        const darks = [colors[HAZE], colors[DARK], colors[DARK + 1]];
        barEnd.fill(0);
        reach[0] = w;
        reach[1] = 0;

        for (let line = 0; line < depth; line++) {
            const near = (line + 0.5) / depth;
            const out = line * w;
            this.layBars(w, line, depth, minimum);
            if (!isLaid(pace.visibility, near, line)) {
                cells.fill(FREE, out, out + w);
                continue;
            }
            const boost = 0.5 * this.waveStrength * Math.max(0, 1 - Math.abs(near - wave) * 9)
                + 0.28 * Math.max(0, 1 - Math.abs(near - sheen) * 6);
            // Der Verlauf beginnt im Dunst; erst nach einigen Zeilen trennen sich die Platten.
            const place = 0.05 + 0.95 * smoothstep(0.05, 0.62, near);
            const light = mix(copperColor(lights, place, line), colors[EDGE], boost);
            const dark = mix(copperColor(darks, place, line), colors[LIGHT + 1], boost * 0.35);

            const far = lift / near;
            const row = Math.floor(far * 1.7 + this.travel);
            const bend = this.curve * Math.min(middle * 0.55, minimum * 0.6) * Math.sin(far * 0.55 + phase) * (1 - near) * near * 2.4;
            const tile = Math.max(1.5, minimum * 0.3 * near / lift);
            const first = Math.floor((-middle - bend) / tile);
            const fall = fallOf(near);
            for (let column = first, x = 0; x < w; column++) {
                const end = Math.min(w, Math.max(x + 1, Math.round(middle + bend + (column + 1) * tile)));
                const isLight = ((column + row) & 1) === 0;
                cells.fill(isLight ? light : dark, out + x, out + end);
                const share = isLight ? 0.92 : 0.5;
                for (let i = Math.max(x, reach[0]); i < Math.min(end, reach[1]); i++) {
                    const left = barEnd[i] - line;
                    if (left <= 0) continue;
                    const fresh = Math.min(FALL_STEPS, Math.ceil(left / fall * FALL_STEPS)) / FALL_STEPS;
                    cells[out + i] = mix(dark, bars[i], share * (0.2 + 0.8 * fresh));
                }
                x = end;
            }
        }
        if (pace.visibility >= 1) cells.fill(mix(colors[HAZE], colors[EDGE], 0.6 + 0.4 * pace.impulse), 0, w);
    }

    // Ein Stück jedes Balkens in den Zeilenpuffer. Frühere Stücke bleiben stehen und verblassen, bis sie
    // jemand übermalt. Läuft ein Balken schräg, füllen Zwischenschritte die Lücke zur letzten Zeile.
    layBars(w, line, depth, minimum) {
        const { bars, barEnd, reach, voices, ribbon, colors: { colors } } = this;
        const near = (line + 0.5) / depth;
        const end = line + fallOf(near);
        for (let place = 0; place < 4; place++) {
            const half = minimum * (0.008 + 0.045 * near) * (0.35 + 0.9 * voices.levels[ORDER[place]]) * ribbon + 1;
            const from = this.barPlace(place, w, Math.max(0, near - 1 / depth));
            const to = this.barPlace(place, w, near);
            const parts = Math.min(12, Math.max(1, Math.ceil(Math.abs(to - from))));
            for (let part = 1; part <= parts; part++) {
                const x = lerp(from, to, part / parts);
                const left = Math.max(0, Math.ceil(x - half));
                const right = Math.min(w, Math.ceil(x + half));
                reach[0] = Math.min(reach[0], left);
                reach[1] = Math.max(reach[1], right);
                for (let i = left; i < right; i++) {
                    const round = Math.sqrt(Math.max(0, 1 - ((i - x) / half) ** 2));
                    bars[i] = colors[BARS + place * BAR_STEPS + Math.min(BAR_STEPS - 1, Math.floor(round * BAR_STEPS))];
                    barEnd[i] = end;
                }
            }
        }
    }

    barPlace(place, w, near) {
        const { phase } = this;
        const home = (place - 1.5) * w * 0.2 * (0.35 + 0.75 * near);
        return w / 2 + home + w * 0.09 * (0.3 + near) * (Math.sin(phase * 1.3 + place * 1.7 + 2.6 / (near + 0.25))
            + 0.6 * Math.sin(phase * 0.8 - place + near * 7));
    }
}
