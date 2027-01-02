// === js/visuals/dse/c64/exact/road.js ===
// Landstraße mit 25 Bildern. Zu jeder der 104 Zeilen stehen Breite und Kurve in Tabellen, gezeichnet
// werden nur Randstein, Asphalt und Mittelstreifen. Die Wiese ist der Hintergrund: Ihre Streifen sind
// zwei Werte für $D021, die mit der Fahrt durch die Zeilen wandern.
//
// Wagen und Bäume sind Sprites in drei Größen, höchstens acht in einer Zeile.

import { approach, hash, lerp, rasterColor, voiceLevel } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, HEIGHT, MULTIBITMAP, TOP, WIDTH, spriteFrom } from './vic-screen.js';

const FIRST_ROW = 12;
const HORIZON = FIRST_ROW * 8;
const DEPTH = HEIGHT - HORIZON;
const WIDE = 160;                       // Multicolor-Pixel
const BAND = 0.5;
const LANDS = [
    { sky: [6, 14, 3, 1], grass: [5, 13], hills: 11, tree: 5 },
    { sky: [6, 4, 10, 7], grass: [9, 8], hills: 2, tree: 5 },
    { sky: [11, 12, 15, 1], grass: [15, 1], hills: 14, tree: 11 },
    { sky: [0, 0, 6, 4], grass: [0, 11], hills: 6, tree: 6 }
];
const NIGHT = 3;
const CAR_COLORS = [14, 7, 13];

const CAR = [
    '......3333333333......',
    '.....311111111113.....',
    '....31111111111113....',
    '...2311111111111132...',
    '.33333333333333333333.',
    '2222222222222222222222',
    '2333222222222222223332',
    '2333222111111112223332',
    '2222222111111112222222',
    '1111111111111111111111',
    '11111............11111',
    '.1111............1111.'
];
const TREE = ['.....3.....', '....333....', '....323....', '...33222...', '....322....', '...33222...', '..3332222..', '...33222...', '..3332222..', '.333322222.', '333322222.2', '.....1.....', '.....1.....'];

// Ein Bild aus Zeichen auf zwölf Spalten und 21 Zeilen gebracht, unten bündig
function shrink(rows, wide, tall, from = 0) {
    const columns = Math.max(...rows.map((row) => row.length));
    return spriteFrom((x, y) => {
        const row = rows[Math.floor((y - (21 - tall)) / tall * rows.length)];
        const column = Math.floor((x + from) / wide * columns);
        return Number(row?.[column]) || 0;
    }, true);
}
const OWN_CAR = [shrink(CAR, 24, 21, 0), shrink(CAR, 24, 21, 12)];
const CARS = [shrink(CAR, 12, 15), shrink(CAR, 8, 9), shrink(CAR, 5, 5)];
const TREES = [shrink(TREE, 12, 21), shrink(TREE, 8, 16), shrink(TREE, 5, 9)];
const sizeOf = (z) => (z < 2.4 ? 0 : (z < 4.2 ? 1 : 2));

const path = (z) => 1.9 * Math.sin(z * 0.21) + 1.1 * Math.sin(z * 0.47 + 1);

export class ExactRoad extends ExactPart {
    static frames = 2;

    constructor() {
        super();
        const { vic } = this;
        vic.modes.fill(MULTIBITMAP);
        vic.spriteMulti1 = 0;
        vic.spriteMulti2 = 15;
        vic.screen.fill((2 << 4) | 1);      // Randstein rot und weiß, Mittelstreifen weiß
        this.grass = new Uint8Array(DEPTH);
        this.middles = new Float32Array(DEPTH);
        this.driven = 0;
        this.land = 0;
        this.curve = 0.5;
        this.mirror = 1;
        this.mirrorTarget = 1;
        this.car = { z: 0, lane: 0, color: 0 };
        this.drawHills();
    }

    drawHills() {
        const { bitmap } = this.vic;
        for (let x = 0; x < WIDE; x++) {
            const tall = Math.round(12 + 7 * Math.sin(x * 0.07) + 4 * Math.sin(x * 0.19 + 2) + 2 * hash(x >> 1));
            for (let y = HORIZON - tall; y < HORIZON; y++) bitmap[(y >> 3) * COLUMNS * 8 + (x >> 2) * 8 + (y & 7)] |= 3 << (6 - (x & 3) * 2);
        }
    }

    compute(dt) {
        const { pace, car } = this;
        if (this.isEvery(8)) {
            this.land = (this.land + 1) % LANDS.length;
            this.mirrorTarget = -this.mirrorTarget;
        }
        const calm = pace.state === 'afterglow' ? 0.45 : 1;
        const speed = lerp(0.8, 2.2, pace.tension) * calm * (1 + 0.5 * pace.impulse);
        this.driven += speed * dt;
        this.mirror += (this.mirrorTarget - this.mirror) * approach(0.7, dt);
        this.curve += (lerp(0.4, 1, pace.tension) * calm - this.curve) * approach(0.8, dt);
        if (this.hit === 3 && car.z <= 0.8 && this.mayChange) {
            car.z = 9;
            car.lane = voiceLevel(this.metrics, 0) > voiceLevel(this.metrics, 2) ? -1 : 1;
            car.color = (car.color + 1) % CAR_COLORS.length;
        }
        if (car.z > 0.8) car.z -= speed * dt * 1.2;
        this.drawRoad();
        this.lightLanes();
    }

    centerAt(z) {
        const slope = (path(this.driven + 0.6) - path(this.driven)) / 0.6;
        const drift = path(this.driven + z) - path(this.driven) - slope * z * 0.55;
        return WIDE / 2 + drift * this.curve * this.mirror * 52 / z;
    }

    drawRoad() {
        const { bitmap } = this.vic;
        for (let line = 0; line < DEPTH; line++) {
            const near = (line + 1) / DEPTH;
            const z = 1 / near;
            const place = (z + this.driven) / BAND;
            const isLight = Math.floor(place) & 1;
            this.grass[line] = z > 6 ? line & 1 : isLight;
            const middle = this.centerAt(z);
            this.middles[line] = middle;
            const half = 52 * near;
            const kerb = half + Math.max(1, half * 0.1);
            const dash = Math.max(0.5, half * 0.022);
            const hasDash = place * 0.5 - Math.floor(place * 0.5) < 0.5;
            const y = HORIZON + line;
            const row = (y >> 3) * COLUMNS * 8 + (y & 7);
            for (let cell = 0; cell < COLUMNS; cell++) {
                let byte = 0;
                for (let x = cell * 4; x < cell * 4 + 4; x++) {
                    const across = x + 0.5 - middle;
                    const away = Math.abs(across);
                    const source = away > kerb ? 0
                        : away > half ? (Math.floor(place * 2) & 1) + 1
                            : hasDash && Math.abs(away - half / 3) < dash ? 2 : 3;
                    byte = (byte << 2) | source;
                }
                bitmap[row + cell * 8] = byte;
            }
        }
    }

    // Die Fahrspuren leuchten mit den SID-Stimmen, Feld für Feld im Farb-RAM.
    lightLanes() {
        const { vic, voices, pace } = this;
        const land = LANDS[pace.state === 'afterglow' ? NIGHT : this.land];
        vic.color.fill(land.hills, 0, FIRST_ROW * COLUMNS);
        for (let cell = FIRST_ROW * COLUMNS; cell < vic.color.length; cell++) {
            const line = (Math.floor(cell / COLUMNS) - FIRST_ROW) * 8 + 4;
            const across = ((cell % COLUMNS) * 4 + 2 - this.middles[line]) / (52 * (line + 1) / DEPTH);
            const level = voices[across < -1 / 3 ? 0 : (across > 1 / 3 ? 2 : 1)];
            vic.color[cell] = level > 0.72 ? 15 : (level > 0.42 ? 12 : 11);
        }
    }

    raster() {
        const { vic, grass, pace } = this;
        const land = LANDS[pace.state === 'afterglow' ? NIGHT : this.land];
        for (let line = -TOP; line < HORIZON; line++) vic.setLine(line, rasterColor(land.sky, Math.max(0, line) / HORIZON * 3.1, line));
        for (let line = 0; line < DEPTH + TOP; line++) vic.setLine(HORIZON + line, land.grass[grass[Math.min(DEPTH - 1, line)]]);
        vic.addSprite(this.ownCar(0));
        vic.addSprite(this.ownCar(1));
        this.addCar();
        this.addTrees(land);
    }

    ownCar(part) {
        const lean = (this.centerAt(2.5) - this.centerAt(1)) * 0.25;
        return {
            x: Math.round(WIDTH / 2 - 24 + (this.centerAt(1.3) - WIDE / 2) + lean) + part * 24, y: 168 - Math.round(2 * this.pace.impulse),
            data: OWN_CAR[part], isMulti: true, color: this.pace.impulse > 0.5 ? 10 : 2
        };
    }

    addCar() {
        const { car } = this;
        if (car.z <= 0.95) return;
        const ground = HORIZON + DEPTH / car.z;
        const size = sizeOf(car.z);
        this.vic.addSprite({
            x: Math.round((this.centerAt(car.z) + car.lane * 34 / car.z) * 2) - [12, 8, 5][size], y: Math.round(ground) - 21,
            data: CARS[size], isMulti: true, color: CAR_COLORS[car.color]
        });
    }

    // Von nah nach fern, denn das erste Sprite liegt vorn
    addTrees(land) {
        const step = 1.5;
        const first = Math.floor(this.driven / step) + 1;
        for (let i = 0; i < 4; i++) {
            const z = (first + i) * step - this.driven + 0.55;
            if (z < 1.05) continue;
            const size = sizeOf(z);
            const isHuge = z < 1.7;
            for (const side of [-1, 1]) {
                const offset = (66 + 26 * hash((first + i) * 2 + side)) / z;
                this.vic.addSprite({
                    x: Math.round((this.centerAt(z) + side * offset) * 2) - [12, 8, 5][size] * (isHuge ? 2 : 1),
                    y: Math.round(HORIZON + DEPTH / z) - (isHuge ? 42 : 21),
                    data: TREES[size], isMulti: true, color: land.tree, isWide: isHuge, isTall: isHuge
                });
            }
        }
    }
}
