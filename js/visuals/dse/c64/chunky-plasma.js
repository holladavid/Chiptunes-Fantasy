// === js/visuals/dse/c64/chunky-plasma.js ===
// Plasma aus vier überlagerten Wellen, jede gerechnete Zelle 2 × 2 Bildpunkte groß und mit
// Multicolor-Dither zwischen den Farbstufen verfeinert.
//
// Die Farbkreise steigen in einer Farbwelt auf und in einer anderen wieder ab. So wirkt jede Welle
// wie von zwei Seiten beleuchtet, obwohl der VIC-II nur sechzehn feste Farben hat. Jede SID-Stimme
// hebt und senkt eine der Wellen.

import { BAYER, ColorField, Pace, approach, clamp01, voiceLevel } from './vic-kit.js';

// Aufstieg | Abstieg, jeweils nach Helligkeit
const CIRCLES = [
    [0, 9, 2, 8, 7, 1, 10, 4, 6],      // Feuer | Violett
    [0, 6, 14, 3, 1, 13, 5, 11],       // Eis | Moos
    [0, 11, 12, 15, 1, 7, 8, 2, 9],    // Chrom | Kupfer
    [0, 6, 4, 10, 7, 13, 3, 14, 6]     // Beere | Lagune
].map((circle) => Uint8Array.from(circle));
const NIGHT = Uint8Array.from([0, 0, 6, 11, 14, 12, 14, 11, 6]);
const PATTERNS = 4;

const SINE_STEPS = 1024;
const SINE = Float32Array.from({ length: SINE_STEPS + 1 }, (_, i) => Math.sin(i / SINE_STEPS * 2 * Math.PI));
// Sinus aus der Tabelle; turn: Umdrehungen
const wave = (turn) => SINE[Math.floor((turn - Math.floor(turn)) * SINE_STEPS)];

// Tempo der Wellen, Umläufe der Farben je Sekunde, Zahl der Farbumläufe im Bild
const MOODS = {
    starting: { speed: 0.8, cycle: 0.1, bands: 0.55 },
    playing: { speed: 1, cycle: 0.13, bands: 0.68 },
    buildup: { speed: 1.3, cycle: 0.17, bands: 0.85 },
    climax: { speed: 1.65, cycle: 0.16, bands: 0.95 },
    afterglow: { speed: 0.35, cycle: 0.06, bands: 0.5 },
    stopping: { speed: 0.4, cycle: 0.06, bands: 0.5 }
};
const RING_SECONDS = 0.8;

export class ChunkyPlasma {
    constructor() {
        this.name = 'C64 Chunky Plasma';
        this.pace = new Pace();
        this.field = new ColorField();

        this.time = 0;
        this.speed = 1;
        this.bands = 0.6;
        this.cycle = 0;            // Drehung des Farbkreises
        this.paletteIndex = 0;
        this.patternIndex = 0;
        this.night = 0;            // 0 bis 1: Anteil der Nachtfarben im Afterglow
        this.direction = 1;
        this.drift = 0;            // dreht bei jedem Beat sanft die Laufrichtung einer Welle
        this.ringAge = Infinity;
        this.ringStrength = 0;
        this.punch = 0;            // Beat, weich gemacht: Ein Ruck durchs ganze Bild würde flackern
        this.voices = new Float32Array(3);
        this.columnWaves = [];
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (pace.level > 0) this.hit(state);
        this.advance(state, metrics);
        if (this.field.fit(w, h)) {
            this.columnWaves = Array.from({ length: 3 }, () => new Float32Array(this.field.columns));
        }
        this.paint(w, h);
        this.field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.ringAge = 0;
        this.ringStrength = pace.level / 3;
        this.direction = pace.count & 1 ? 1 : -1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.paletteIndex = (this.paletteIndex + 1) % CIRCLES.length;
        if (pace.count % 8 === 0) this.patternIndex = (this.patternIndex + 1) % (state === 'playing' ? 2 : PATTERNS);
    }

    advance(state, metrics) {
        const { pace } = this;
        const { dt } = pace;
        const mood = MOODS[state] ?? MOODS.playing;
        this.punch += (pace.impulse - this.punch) * approach(0.09, dt);
        this.speed += (mood.speed * (0.85 + 0.35 * pace.tension) - this.speed) * approach(0.3, dt);
        this.bands += (mood.bands - this.bands) * approach(0.6, dt);
        this.night += ((state === 'afterglow' ? 1 : 0) - this.night) * approach(0.5, dt);
        this.time += dt * this.speed;
        this.drift += dt * this.speed * this.direction * 0.6;
        this.cycle = (this.cycle + dt * mood.cycle * (1 + this.punch)) % 1;
        this.ringAge += dt;
        const fallback = clamp01(metrics?.energy ?? 0.35);
        for (let voice = 0; voice < 3; voice++) {
            const level = Number.isFinite(metrics?.smooth?.[voice]) ? voiceLevel(metrics, voice) : fallback;
            this.voices[voice] += (level - this.voices[voice]) * approach(0.25, dt);
        }
    }

    paint(w, h) {
        const { field, pace, voices, columnWaves, patternIndex, bands } = this;
        const { cells, columns, rows } = field;
        const time = this.time * 0.16;
        const drift = this.drift * 0.16;
        // Maßstab der Wellen, bezogen auf die kürzere Bildseite. Ein Beat holt das Bild kurz heran.
        const unit = (1 - 0.1 * this.punch) * 2.8 / Math.min(w, h);
        const middleX = columns / 2;
        const middleY = rows / 2;
        const weight0 = 0.45 + 0.6 * voices[0];
        const weight1 = 0.45 + 0.6 * voices[1];
        const weight2 = 0.5 + 0.8 * voices[2];
        const [first, second, third] = columnWaves;
        for (let x = 0; x < columns; x++) {
            const u = (x - middleX) * 2 * unit;
            first[x] = wave(u * 0.31 + time * 0.85);
            second[x] = wave(u * 0.21 + drift * 1.3);
            third[x] = u;
        }

        const circle = CIRCLES[this.paletteIndex];
        const steps = circle.length;
        const nightSteps = NIGHT.length;
        const { night } = this;
        const ringRadius = this.ringAge * 4.5;
        const ringHeight = this.ringAge < RING_SECONDS ? this.ringStrength * (1 - this.ringAge / RING_SECONDS) * 0.2 : 0;
        const orbX = 0.8 * w / Math.min(w, h) * wave(time * 0.5);
        const orbY = 0.7 * wave(time * 0.67 + 0.25);
        const { visibility } = pace;
        const isFading = visibility < 1;

        for (let y = 0; y < rows; y += 2) {
            const v = (y + 1 - middleY) * unit;
            const rowFirst = weight0 * wave(v * 0.31 + time * 1.2);
            const rowSecond = wave(v * 0.27 - time * 0.65);
            const upper = (y & 3) * 4;
            const lower = ((y + 1) & 3) * 4;
            const out = y * columns;
            const hasLower = y + 1 < rows;
            for (let x = 0; x < columns; x++) {
                const u = third[x];
                const distance = Math.sqrt(u * u + v * v);
                let height;
                if (patternIndex === 1) { // zwei kreisende Quellen
                    const du = u - orbX;
                    const dv = v - orbY;
                    const eu = u + orbX;
                    const ev = v + orbY;
                    height = 0.6 * (weight0 * first[x] + rowFirst)
                        + weight1 * wave(Math.sqrt(du * du + dv * dv) * 0.48 - time * 1.7)
                        + weight2 * wave(Math.sqrt(eu * eu + ev * ev) * 0.48 + time * 1.4);
                } else if (patternIndex === 2) { // Rauten
                    height = weight0 * first[x] + rowSecond * weight1
                        + 1.1 * weight2 * wave((Math.abs(u) + Math.abs(v)) * 0.42 - drift * 2);
                } else if (patternIndex === 3) { // Diagonalen um einen Wirbel
                    height = weight0 * wave((u + v) * 0.3 + drift * 1.5)
                        + weight1 * wave((u - v) * 0.3 - time * 1.2)
                        + weight2 * wave(distance * 0.5 - time * 1.9);
                } else { // klassisch: zwei Sinus, einer davon verbogen, dazu Ringe
                    height = weight0 * first[x] + rowFirst
                        + weight1 * wave((second[x] + rowSecond) * 0.16)
                        + weight2 * wave(distance * 0.42 - drift * 1.8);
                }

                let turn = height * 0.25 * bands + this.cycle;
                if (ringHeight > 0) {
                    const near = 1 - Math.abs(distance - ringRadius) * 2.6;
                    if (near > 0) turn += near * ringHeight;
                }
                turn -= Math.floor(turn);

                const upperRank = BAYER[upper + (x & 3)];
                cells[out + x] = isFading && upperRank > visibility ? 0
                    : (night > upperRank ? shade(NIGHT, nightSteps, turn, upperRank) : shade(circle, steps, turn, upperRank));
                if (!hasLower) continue;
                const lowerRank = BAYER[lower + (x & 3)];
                cells[out + columns + x] = isFading && lowerRank > visibility ? 0
                    : (night > lowerRank ? shade(NIGHT, nightSteps, turn, lowerRank) : shade(circle, steps, turn, lowerRank));
            }
        }
    }
}

// Farbe auf dem Kreis: zwischen zwei Stufen entscheidet die Schwelle der Zelle
function shade(circle, steps, turn, rank) {
    const place = turn * steps;
    let step = Math.floor(place);
    if (place - step > rank) step++;
    return circle[step >= steps ? step - steps : step];
}
