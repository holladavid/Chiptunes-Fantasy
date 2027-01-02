// === js/visuals/dse/atari/line-ribbons.js ===
// Drei Bänder aus Linien, eines je Stimme des YM2149. Jedes Band ist eine einzige Linie, deren Enden
// auf Kurven wandern. Ihre letzten 28 Lagen bleiben stehen und spannen die Fläche auf.
//
// Der ST muss dafür je Bild nur die neuste Linie ziehen und die älteste löschen. Dass die Spur
// verblasst, erledigt die Palette: Fünf Register je Band rücken reihum weiter, vom Glanz bis fast
// schwarz. Alle acht Schläge ordnen sich die Bänder neu, frei, gespiegelt oder als Stern.

import { ColorFade, Pace, ShifterField, Voices, approach, clamp01, lerp, plotLine, smoothstep } from './atari-kit.js';

export const RIBBONS = 3;
const LINES = 28;
export const TONES = 5;
const LINE_SECONDS = 0.02;         // eine neue Linie je PAL-Bild
const MODE_SECONDS = 0.9;

// Farbwelt: fünf Töne je Band vom Ende bis zum Kopf, erst oben im Bild, dann unten
const WORLDS = [
    [0x100, 0x300, 0x610, 0x740, 0x774, 0x001, 0x013, 0x036, 0x167, 0x677, 0x101, 0x203, 0x406, 0x727, 0x767,
        0x101, 0x302, 0x604, 0x726, 0x767, 0x011, 0x022, 0x054, 0x275, 0x777, 0x001, 0x103, 0x316, 0x547, 0x777],
    [0x010, 0x130, 0x360, 0x672, 0x776, 0x011, 0x023, 0x046, 0x267, 0x677, 0x210, 0x420, 0x740, 0x763, 0x777,
        0x001, 0x023, 0x046, 0x267, 0x677, 0x001, 0x103, 0x316, 0x537, 0x767, 0x200, 0x501, 0x711, 0x744, 0x776],
    [0x100, 0x302, 0x604, 0x726, 0x767, 0x110, 0x320, 0x640, 0x761, 0x776, 0x011, 0x033, 0x065, 0x276, 0x777,
        0x001, 0x204, 0x506, 0x737, 0x777, 0x200, 0x510, 0x730, 0x753, 0x776, 0x001, 0x023, 0x046, 0x267, 0x677],
    [0x001, 0x002, 0x013, 0x135, 0x357, 0x001, 0x101, 0x112, 0x224, 0x446, 0x001, 0x011, 0x023, 0x135, 0x457,
        0x001, 0x101, 0x213, 0x325, 0x547, 0x001, 0x001, 0x012, 0x124, 0x346, 0x001, 0x101, 0x112, 0x324, 0x546]
].map((colors) => Uint16Array.from(colors));
const NIGHT = 3;

// Bringt die Enden einer Linie ins Bild. copy: 0 das Band selbst, dann sein Spiegelbild oder die Arme des
// Sterns. Der Stern lässt die Enden auf einer Seite der Mitte wandern und dreht jede Kopie weiter.
export function placer({ mode, opened, turn }, copy, { middleX, middleY, reachX, reachY }) {
    const angle = mode === 2 ? copy * 2 * Math.PI / 3 * opened + turn : 0;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const wide = mode === 2 ? lerp(reachX, reachY, opened) : reachX * (copy === 1 ? lerp(1, -1, opened) : 1);
    return (points, at) => {
        let [x, y] = [points[at], points[at + 1]];
        if (mode === 2) [x, y] = [lerp(x, 0.5 + x * 0.42, opened), lerp(y, y * 0.55, opened)];
        return [middleX + (x * cos - y * sin) * wide, middleY + (x * sin + y * cos) * reachY];
    };
}

// Enden der Linie auf der Bahn, je Band vier Frequenzen und Phasen
const PATHS = [
    [[0.9, 0.0, 1.3, 1.1], [1.1, 2.2, 0.8, 0.4]],
    [[1.2, 1.7, 0.9, 2.6], [0.8, 3.9, 1.4, 1.8]],
    [[1.0, 4.1, 1.5, 0.2], [1.3, 0.9, 1.0, 3.3]]
];

export class AtariLineRibbons {
    constructor() {
        this.name = 'Atari ST Line Ribbons';
        this.pace = new Pace();
        this.voices = new Voices(0.1);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField(true);

        this.places = new Float32Array(RIBBONS); // Stelle jedes Bandes auf seiner Bahn
        this.trail = [];           // die letzten Lagen, die neuste zuerst
        this.clock = 0;
        this.speed = 1;
        this.turn = 0;
        this.mode = 0;             // 0 frei, 1 gespiegelt, 2 Stern
        this.modeAge = Infinity;
        this.pulseAge = Infinity;  // Licht, das ein Beat vom Kopf zum Ende schickt
        this.pulseStrength = 0;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field, colors } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        field.fit(w, h);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        field.blend(colors.colors);
        field.wipe();
        this.paint(w, h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.pulseAge = 0;
        this.pulseStrength = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 8 === 0) {
            this.mode = (this.mode + 1) % 3;
            this.modeAge = 0;
        }
        if (pace.count % 16 === 8) this.colors.go((this.colors.next + 1) % NIGHT);
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.speed += (lerp(0.55, 1.25, tension) * calm - this.speed) * approach(0.5, dt);
        this.pulseAge += dt;
        this.modeAge += dt;
        for (this.clock += dt; this.clock >= LINE_SECONDS - 1e-6; this.clock -= LINE_SECONDS) this.addLines();
    }

    // Je lauter die Stimme, desto schneller läuft ihre Linie und desto weiter fächert das Band auf.
    addLines() {
        const { places, voices, trail, speed, pace } = this;
        const lines = trail.length < LINES ? { points: new Float32Array(RIBBONS * 4) } : trail.pop();
        this.turn += LINE_SECONDS * speed * 0.25;
        for (let ribbon = 0; ribbon < RIBBONS; ribbon++) {
            const at = places[ribbon] += LINE_SECONDS * speed * (0.75 + 1.5 * voices.levels[ribbon] + 0.9 * pace.impulse);
            const [head, foot] = PATHS[ribbon];
            lines.points.set([
                Math.sin(head[0] * at + head[1]), Math.sin(head[2] * at + head[3]),
                Math.sin(foot[0] * at + foot[1]), Math.sin(foot[2] * at + foot[3])
            ], ribbon * 4);
        }
        lines.mode = this.mode;
        lines.opened = this.mode === 0 ? 1 : smoothstep(0, MODE_SECONDS, this.modeAge);
        lines.turn = this.turn;
        trail.unshift(lines);
    }

    paint(w, h) {
        const { field, trail } = this;
        const minimum = Math.min(w, h);
        // Breite Bühnen dehnen das Bild nur wenig, sonst werden aus Bändern Drähte.
        const reachX = Math.min(w * 0.47, minimum * 0.82);
        const reachY = h * 0.45;
        const middleX = w / 2 + Math.sin(this.turn) * Math.max(0, w / 2 - reachX) * 0.8;
        field.use(middleX - reachX * 1.45, 0, middleX + reachX * 1.45, h); // gedreht reicht ein Band bis zur Diagonale
        for (let line = trail.length - 1; line >= 0; line--) {
            const { points, mode } = trail[line];
            const age = line / LINES;
            const light = Math.max(0, 1 - Math.abs(age - this.pulseAge * 2.2) * 6) * this.pulseStrength;
            const tone = Math.min(TONES - 1, Math.floor(clamp01((1 - age) ** 1.3 * 0.82 + 0.6 * light) * TONES));
            for (let copy = 0; copy <= mode; copy++) {
                const place = placer(trail[line], copy, { middleX, middleY: h * 0.48, reachX, reachY });
                for (let ribbon = 0; ribbon < RIBBONS; ribbon++) {
                    plotLine(field, ...place(points, ribbon * 4), ...place(points, ribbon * 4 + 2), 1 + ribbon * TONES + tone);
                }
            }
        }
    }
}
