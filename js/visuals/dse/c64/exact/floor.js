// === js/visuals/dse/c64/exact/floor.js ===
// Tanzboden mit 17 Bildern je Sekunde. Die Platten liegen als vier fertige Bilder bereit, zwischen denen
// der Boden auf einen zurollt. Licht an heißt nur: andere Farben in Bildspeicher und Farb-RAM. Ferne
// Platten teilen sich ein Farbfeld, dort leuchten sie gemeinsam.
//
// Darüber hängt eine Spiegelkugel aus vier Sprites, ihre Lichtflecken sind die übrigen vier.

import { createXorshift32 } from '../../../utils/hardware-constraints.js';
import { LADDER, approach, clamp01, lerp, rasterColor } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, HEIGHT, MULTIBITMAP, ROWS, TOP, WIDTH, spriteFrom } from './vic-screen.js';

const LADDERS = [LADDER.BLUE, LADDER.PURPLE, LADDER.GREEN, LADDER.FIRE];
const FIRST_ROW = 12;
const HORIZON = FIRST_ROW * 8;
const PHASES = 4;
const PLATE_ROWS = 12;
const PLATE_COLUMNS = 32;
const CENTER = PLATE_COLUMNS / 2;
const NO_PLATE = 65535;
const DEPTH = 0.5;

// Lichtkugel: 48 × 42 Pixel in vier Hires-Sprites, zwei Drehlagen
const BALL = Array.from({ length: 2 }, (_, turn) => Array.from({ length: 4 }, (empty, tile) => spriteFrom((x, y) => {
    const dx = ((tile % 2) * 24 + x + 0.5 - 24) / 20;
    const dy = ((tile >> 1) * 21 + y + 0.5 - 21) / 20;
    const distance = dx * dx + dy * dy;
    if (distance > 1) return 0;
    const row = Math.floor((Math.asin(dy) / Math.PI + 0.5) * 11);
    const column = Math.floor((Math.asin(dx / Math.sqrt(1 - dy * dy + 1e-9)) / Math.PI + 0.5) * 11 + turn * 0.5 + row * 0.5);
    const isLit = dx * -0.6 - dy * 0.6 > 0.05;
    return isLit ? ((column + row) % 3 !== 0 ? 1 : 0) : ((column + row) % 3 === 0 ? 1 : 0);
})));
const SPOT = spriteFrom((x, y) => (((x + 0.5 - 12) / 12) ** 2 + ((y + 0.5 - 5) / 5) ** 2 <= 1 && (x + y) & 1 ? 1 : 0));

// Je Phase ein Bild und die Nummer der Platte, die in einem Farbfeld überwiegt
function drawPhases() {
    return Array.from({ length: PHASES }, (_, phase) => {
        const bitmap = new Uint8Array(8000);
        const plates = new Uint16Array(COLUMNS * ROWS).fill(NO_PLATE);
        for (let y = HORIZON; y < HEIGHT; y++) {
            const z = (HEIGHT - HORIZON) / (y - HORIZON + 1);
            const nextZ = (HEIGHT - HORIZON) / (y - HORIZON + 2);
            const place = (z - 1) / DEPTH + phase / PHASES;
            const row = Math.floor(place);
            const isJoint = Math.floor((nextZ - 1) / DEPTH + phase / PHASES) !== row && z < 6;
            for (let x = 0; x < 160; x++) {
                const across = (x + 0.5 - 80) * z / 21 + CENTER;
                const column = Math.floor(across);
                const inPlate = Math.max(Math.abs(across - column - 0.5), Math.abs(place - row - 0.5)) * 2;
                const isGap = isJoint || (across - column < z / 21 && z < 6);
                const source = isGap ? 0 : (inPlate < 0.45 ? 3 : (inPlate < 0.78 ? 2 : 1));
                bitmap[(y >> 3) * COLUMNS * 8 + (x >> 2) * 8 + (y & 7)] |= source << (6 - (x & 3) * 2);
                const isMiddle = (y & 7) === 4 && (x & 3) === 2;
                if (isMiddle && row < PLATE_ROWS && column >= 0 && column < PLATE_COLUMNS) plates[(y >> 3) * COLUMNS + (x >> 2)] = row * PLATE_COLUMNS + column;
            }
        }
        return { bitmap, plates };
    });
}
let phases = null;

export class ExactFloor extends ExactPart {
    static frames = 3;

    constructor() {
        super();
        phases ??= drawPhases();
        this.vic.modes.fill(MULTIBITMAP);
        this.random = createXorshift32(0x464C4F52).float; // 'FLOR'
        this.heat = new Float32Array(PLATE_ROWS * PLATE_COLUMNS);
        this.family = new Uint8Array(PLATE_ROWS * PLATE_COLUMNS);
        this.world = 0;
        this.pattern = 0;
        this.step = 0;
        this.scroll = 0;
        this.ball = 0;
        this.ring = { row: 2, column: CENTER, radius: 99, strength: 1 };
    }

    compute(dt) {
        const { pace, heat, vic } = this;
        if (this.isEvery(4)) this.pattern = (this.pattern + 1) % 3;
        if (this.isEvery(8)) this.world = (this.world + 1) % LADDERS.length;
        const calm = pace.state === 'afterglow' ? 0.4 : 1;
        const decay = Math.exp(-dt / lerp(0.42, 0.26, pace.tension));
        for (let plate = 0; plate < heat.length; plate++) heat[plate] *= decay;
        this.scroll += dt * calm * lerp(0.5, 1.6, pace.tension);
        while (this.scroll >= 1) {
            this.scroll -= 1;
            heat.copyWithin(0, PLATE_COLUMNS);
            heat.fill(0, (PLATE_ROWS - 1) * PLATE_COLUMNS);
            this.family.copyWithin(0, PLATE_COLUMNS);
            this.ring.row--;
        }
        if (this.hit > 0) this.strike();
        this.ring.radius += 9 * dt;
        this.lightVoices();
        const phase = phases[Math.floor(this.scroll * PHASES) % PHASES];
        vic.bitmap = phase.bitmap;
        this.colorPlates(phase.plates);
    }

    strike() {
        this.step++;
        this.ring = { row: 1 + Math.floor(this.random() * 3), column: CENTER + Math.floor((this.random() - 0.5) * 8), radius: 0, strength: 0.55 + 0.15 * this.hit };
        if (this.pattern !== 1) return;
        for (let row = 0; row < PLATE_ROWS; row++) {
            for (let column = 0; column < PLATE_COLUMNS; column++) if ((row + column + this.step) & 1) this.light(row, column, 0.3 + 0.2 * this.hit, row);
        }
    }

    lightVoices() {
        const { voices, ring, pattern, pace } = this;
        for (let row = 0; row < PLATE_ROWS; row++) {
            for (let column = 0; column < PLATE_COLUMNS; column++) {
                const away = Math.abs(Math.hypot(row - ring.row, column - ring.column) - ring.radius);
                if (away < 0.6 && ring.radius < 9) this.light(row, column, ring.strength * (1.05 - ring.radius / 10), 0);
            }
        }
        for (let column = -6; column < 6; column++) {
            const voice = Math.floor((column + 6) / 4);
            const tall = pattern === 2 ? voices[voice] * 7 : voices[voice] * 2.4 * (0.5 + 0.5 * Math.sin(this.time * 5 + column * 1.9));
            for (let row = 0; row < tall; row++) this.light(row, CENTER + column, 0.45 + 0.07 * row, voice);
        }
        if (this.random() < 0.5 + pace.tension) this.light(Math.floor(this.random() * 6), CENTER + Math.floor((this.random() - 0.5) * 16), 0.9, 1);
    }

    light(row, column, heat, shade) {
        const plate = row * PLATE_COLUMNS + column;
        if (row < 0 || row >= PLATE_ROWS || column < 0 || column >= PLATE_COLUMNS || heat <= this.heat[plate]) return;
        this.heat[plate] = Math.min(1, heat);
        this.family[plate] = (this.world + (this.pace.state === 'climax' ? shade : 0)) % LADDERS.length;
    }

    colorPlates(plates) {
        const { vic, heat, family, pace } = this;
        for (let cell = FIRST_ROW * COLUMNS; cell < COLUMNS * ROWS; cell++) {
            const plate = plates[cell];
            const isPlate = plate !== NO_PLATE;
            const ladder = LADDERS[pace.state === 'afterglow' ? 0 : (isPlate ? family[plate] : this.world)];
            const level = isPlate ? Math.round(heat[plate] * 3) : 0;
            vic.screen[cell] = level === 0 ? ladder[1] * 17 : (ladder[level] << 4) | ladder[Math.max(1, level + (level > 1 ? 1 : 0))];
            vic.color[cell] = ladder[Math.min(ladder.length - 1, level === 0 ? 1 : level + 1)];
        }
    }

    raster(dt) {
        const { vic, pace, voices } = this;
        this.ball += ((pace.state === 'climax' ? 1 : 0.25) - this.ball) * approach(0.6, dt);
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const near = clamp01(1 - (HORIZON - line) / 46);
            vic.setLine(line, line < HORIZON ? rasterColor(LADDERS[this.world], near * (1 + 1.1 * voices[0] + 0.8 * pace.impulse), line) : 0);
        }
        const turn = Math.floor(this.time * 7) % 2;
        for (let tile = 0; tile < 4; tile++) {
            vic.addSprite({ x: 136 + (tile % 2) * 24, y: 8 + (tile >> 1) * 21, data: BALL[turn][tile], color: pace.impulse > 0.45 ? 1 : 15 });
        }
        for (let spot = 0; spot < 4; spot++) {
            const angle = this.time * 1.1 + spot * Math.PI / 2;
            const depth = 0.5 + 0.5 * Math.cos(angle);
            const isNear = depth > 0.5;
            vic.addSprite({
                x: Math.round(WIDTH / 2 + Math.sin(angle) * lerp(60, 150, depth)) - (isNear ? 24 : 12),
                y: Math.round(HORIZON + 10 + 66 * depth), data: SPOT, color: this.ball > 0.5 ? 1 : 14, isWide: isNear, isTall: isNear
            });
        }
    }
}
