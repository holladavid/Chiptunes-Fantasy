// === js/visuals/dse/c64/exact/sunset.js ===
// Sonnenuntergang fast ohne Rechenzeit. Der Himmel ist $D021 und $D020, in jeder Zeile neu. Die Sonne
// besteht aus 16 Sprites, vier nebeneinander und viermal wiederverwendet; links und rechts stehen
// Palmen aus je zwei. Macht acht in einer Zeile, mehr geht nicht.
//
// Das Meer ist ein fertiges Bild in vier Fassungen, zwischen denen nur ein Zeiger wechselt, und wird
// Zeile für Zeile mit $D016 verschoben.

import { approach, hash, lerp, rasterColor, smoothstep } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, HEIGHT, MULTIBITMAP, SPRITE_HEIGHT, TOP, WIDTH, spriteData, spriteFrom } from './vic-screen.js';

const HORIZON_ROW = 14;
const HORIZON = HORIZON_ROW * 8;
const SKIES = [[0, 6, 4, 2, 8, 7, 1], [0, 6, 14, 4, 10, 7, 1]];
const NIGHT_SKY = [0, 0, 6, 6, 14, 4, 10];
const SEA = [0, 6, 14, 4, 8, 7];
const NIGHT_SEA = [0, 0, 6, 11, 14, 14];
const SUN = [1, 7, 7, 8, 10, 2, 4];   // von oben nach unten
const SUN_HEIGHT = { starting: 20, playing: 46, buildup: 62, climax: 84, afterglow: -30, stopping: -20 };
const RADIUS = 42;
const SEA_FRAMES = 4;

const SUN_TILES = Array.from({ length: 16 }, (_, tile) => spriteFrom((x, y) => {
    const dx = (tile % 4) * 24 + x + 0.5 - 48;
    const dy = (tile >> 2) * SPRITE_HEIGHT + y + 0.5 - RADIUS;
    return dx * dx + dy * dy <= RADIUS * RADIUS ? 1 : 0;
}));
const MOON = spriteFrom((x, y) => {
    const inside = (x - 12) ** 2 + (y - 10) ** 2 <= 90;
    return inside && (x - 17) ** 2 + (y - 7) ** 2 > 80 ? 1 : 0;
});
const GULLS = [
    spriteData(['.....#.....#', '....#.#...#.#', '...#...###...#']),
    spriteData(['', '...###.###', '..#...#...#'])
];
const PALMS = [drawPalm(0.18, 1), drawPalm(-0.2, 4)];

// Palme in zwei mal vier Sprites: 48 × 84 Pixel
function drawPalm(lean, seed) {
    const wide = 48;
    const tall = 4 * SPRITE_HEIGHT;
    const dots = new Uint8Array(wide * tall);
    const dot = (x, y, size) => {
        for (let v = 0; v < size; v++) {
            for (let u = 0; u < size; u++) {
                const [column, line] = [Math.round(x) + u, Math.round(y) + v];
                if (column >= 0 && line >= 0 && column < wide && line < tall) dots[line * wide + column] = 1;
            }
        }
    };
    const crownX = 24;
    for (let y = 26; y < tall; y++) {
        const share = (tall - y) / (tall - 26);
        dot(lerp(24 - lean * 90, crownX, share * share), y, share > 0.5 ? 3 : 4);
    }
    for (const [turn, length] of [[-1.04, 19], [-0.87, 22], [-0.7, 20], [-0.52, 15], [-0.33, 20], [-0.14, 22], [0.04, 19]]) {
        for (let i = 0; i <= 40; i++) {
            const share = i / 40;
            const x = crownX + Math.cos(turn * Math.PI) * length * share;
            const y = 24 + Math.sin(turn * Math.PI) * length * share + length * 0.75 * share * share;
            dot(x, y, 2);
            for (let leaf = 0; leaf < 6 * Math.sin(share * 3) * (i % 3 === 0 ? 1 : 0.4); leaf++) dot(x + hash(i + seed) * 0.5, y + leaf, 1);
        }
    }
    return Array.from({ length: 8 }, (_, tile) => spriteFrom((x, y) => dots[((tile >> 1) * SPRITE_HEIGHT + y) * wide + (tile % 2) * 24 + x]));
}

// Fertiges Bild: Küste über dem Horizont, darunter Wellen und der Lichtweg in einer der Fassungen
function drawPicture(frame) {
    const bitmap = new Uint8Array(8000);
    const set = (x, y, source) => {
        const at = (y >> 3) * COLUMNS * 8 + (x >> 2) * 8 + (y & 7);
        bitmap[at] = (bitmap[at] & ~(3 << (6 - (x & 3) * 2))) | (source << (6 - (x & 3) * 2));
    };
    for (let x = 0; x < 160; x++) {
        const side = Math.max(0, Math.abs(x / 160 - 0.5) * 2.6 - 0.42);
        const far = side * (22 + 7 * Math.sin(x * 0.13 + 1) + 4 * Math.sin(x * 0.31));
        const near = Math.max(0, Math.abs(x / 160 - 0.47) * 2.4 - 0.75) * (34 + 8 * Math.sin(x * 0.19 + 4));
        for (let y = HORIZON - Math.round(far); y < HORIZON; y++) set(x, y, 2);
        for (let y = HORIZON - Math.round(near); y < HORIZON; y++) set(x, y, 3);
    }
    let row = 0;
    for (let y = HORIZON + 1; y < HEIGHT; row++) {
        const near = (y - HORIZON) / (HEIGHT - HORIZON);
        const tall = 1 + Math.round(near * 2.4);
        const length = 3 + Math.floor(near * 11);
        for (let wave = 0; wave < 160 / length; wave++) {
            const seed = hash(wave * 31 + row * 977 + frame * 7);
            if (seed > 0.34) continue;
            for (let x = 0; x < length * (0.4 + seed); x++) if (wave * length + x < 160) set(wave * length + x, y, 1);
        }
        const half = 15 + 26 * near;
        for (let glint = 0; glint < 6; glint++) {
            const place = 80 + (hash(row * 13 + glint * 71 + frame * 199) * 2 - 1) * half * 0.9;
            const size = (1.5 + near * 8) * (0.5 + hash(row * 7 + glint * 29 + frame * 83));
            for (let line = 0; line < tall; line++) {
                for (let x = Math.round(place - size / 2); x < place + size / 2; x++) if (y + line < HEIGHT) set(x, y + line, Math.abs(x - 80) < half * 0.55 ? 3 : 2);
            }
        }
        y += tall + 1 + Math.round(near * 3);
    }
    return bitmap;
}
let pictures = null;

export class ExactSunset extends ExactPart {
    static frames = 1;

    constructor() {
        super();
        const { vic } = this;
        pictures ??= Array.from({ length: SEA_FRAMES }, (_, frame) => drawPicture(frame));
        vic.modes.fill(MULTIBITMAP);
        this.sunTiles = SUN_TILES.map((tile) => tile.slice());
        this.sky = 0;
        this.skyShare = 1;
        this.night = 0;
        this.isNight = null;
        this.sunHeight = -20;
        this.water = 0;
        this.waveAge = 9;
        this.waveStrength = 0;
        this.breeze = 0;
    }

    compute(dt) {
        const { vic, pace } = this;
        if (this.isEvery(8)) {
            this.sky = 1 - this.sky;
            this.skyShare = 0;
        }
        if (this.hit > 0) {
            this.waveAge = 0;
            this.waveStrength = this.hit / 3;
            this.breeze += 0.8 * this.hit * (pace.count & 1 ? 1 : -1);
        }
        const isAfterglow = pace.state === 'afterglow';
        this.skyShare = Math.min(1, this.skyShare + dt / 1.6);
        this.night += ((isAfterglow ? 1 : 0) - this.night) * approach(1.1, dt);
        this.sunHeight += ((SUN_HEIGHT[pace.state] ?? 46) - this.sunHeight) * approach(1.1, dt);
        this.water += dt * (isAfterglow ? 0.5 : lerp(1, 2.2, pace.tension) + 1.5 * pace.impulse);
        this.waveAge += dt;
        this.breeze *= Math.exp(-dt / 0.5);
        vic.bitmap = pictures[Math.floor(this.water * 4) % SEA_FRAMES];
        this.cutSlits();
        this.paintCells(this.night > 0.5);
    }

    // Leere Zeilen in der unteren Sonnenhälfte wandern nach oben.
    cutSlits() {
        for (let y = RADIUS; y < 4 * SPRITE_HEIGHT; y++) {
            const share = (y - RADIUS) / RADIUS;
            const place = y / 11 + this.time * 0.9;
            const isSlit = place - Math.floor(place) < share * 0.62;
            const row = (y % SPRITE_HEIGHT) * 3;
            for (let column = 0; column < 4; column++) {
                const tile = Math.floor(y / SPRITE_HEIGHT) * 4 + column;
                for (let i = row; i < row + 3; i++) this.sunTiles[tile][i] = isSlit ? 0 : SUN_TILES[tile][i];
            }
        }
    }

    paintCells(isNight) {
        if (isNight === this.isNight) return;
        this.isNight = isNight;
        const { screen, color } = this.vic;
        const split = HORIZON_ROW * COLUMNS;
        screen.fill(isNight ? 6 : 4, 0, split);                               // ferne Küste
        color.fill(0, 0, split);                                              // nahe Küste
        screen.fill(isNight ? (11 << 4) | 14 : (4 << 4) | 8, split);          // Wellenkamm und Rand des Lichtwegs
        color.fill(isNight ? 15 : 7, split);                                  // Mitte des Lichtwegs
    }

    raster() {
        const { vic, pace, night, voices } = this;
        for (let line = -TOP; line < HORIZON; line++) {
            const place = Math.max(0, line) / HORIZON;
            const sky = place < 1 - this.skyShare ? SKIES[1 - this.sky] : SKIES[this.sky];
            const ladder = night > place * 0.6 + 0.35 * hash(line) ? NIGHT_SKY : sky;
            vic.setLine(line, rasterColor(ladder, 0.5 + 4.9 * place ** 1.3 + (0.3 + 0.5 * voices[1]) * place + 0.6 * pace.impulse * place, line));
        }
        const crest = this.waveAge / 0.8;
        for (let line = HORIZON; line < HEIGHT + TOP; line++) {
            const near = Math.min(1, (line - HORIZON) / (HEIGHT - HORIZON));
            const lit = Math.abs(near - crest) < 0.07 ? 1.6 * this.waveStrength : 0;
            vic.setLine(line, rasterColor(night > 0.45 ? NIGHT_SEA : SEA, lerp(2.1, 0.7, near) + lit, line));
            const swell = Math.sin(line * (0.9 - 0.55 * near) + this.water * 3) * (1 + 2.5 * near) + 3.5;
            vic.shift[line + TOP] = Math.max(0, Math.min(7, Math.round(swell)));
        }
        this.placePalms();
        if (night < 0.6) this.placeSun();
        else vic.addSprite({ x: 222, y: 18, data: MOON, color: 15 });
        if (night > 0.4) return;
        for (let gull = 0; gull < 2; gull++) {
            vic.addSprite({
                x: Math.round((this.time * (16 + 5 * gull) + gull * 150) % (WIDTH + 60)) - 40, y: 1 + 6 * gull,
                data: GULLS[Math.sin(this.time * 7 + gull * 2) > 0 ? 0 : 1], color: 0
            });
        }
    }

    placePalms() {
        const lean = 1.2 * Math.sin(this.time * 1.3) + this.breeze;
        for (let tile = 0; tile < 8; tile++) {
            const row = tile >> 1;
            const sway = Math.round(lean * (1 - row / 3));
            for (const [palm, x] of [[0, 2], [1, 270]]) {
                this.vic.addSprite({ x: x + (tile % 2) * 24 + sway, y: 50 + row * 2 * SPRITE_HEIGHT - 20, data: PALMS[palm][tile], color: 0, isTall: true });
            }
        }
    }

    placeSun() {
        const top = Math.round(HORIZON - this.sunHeight);
        const warm = smoothstep(0.1, 0.5, this.night);
        for (let tile = 0; tile < 16; tile++) {
            const first = (tile >> 2) * SPRITE_HEIGHT;
            const colors = Uint8Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
                rasterColor(SUN, (first + y) / (4 * SPRITE_HEIGHT) * (SUN.length - 1) + warm * 2, first + y));
            this.vic.addSprite({ x: 112 + (tile % 4) * 24, y: top + first, data: this.sunTiles[tile], colors, until: HORIZON, isBehind: true });
        }
    }
}
