// === js/visuals/dse/amiga/exact/paula.js ===
// Paula als Schaltpult mit 50 Bildern je Sekunde. Am Himmel liegen zwei Ringbilder mit je einer
// Bitplane übereinander, jedes doppelt so groß wie der Bildschirm. Bewegt werden nur ihre Zeiger, das
// Moiré rechnet niemand. Wo beide Ringe sich treffen, zeigt ein eigenes Register die Farbe des Himmels.
//
// Die vier Türme sind acht Sprites. Von oben fallen die Samples, die der Chip gerade holt, unten zeigt
// eine Leuchtsäule AUDxVOL. Auf der Platine stehen Periode und Lautstärke in Zahlen.

import { BODY, BOARD, LEFT, PULSE_SECONDS, PaulaSiliconBg, RIGHT, RINGS, TRACE, readChannels } from '../paula-silicon-bg.js';
import { ORDER, clamp01, copperColor, dim, lerp, mix, once } from '../amiga-kit.js';
import { fillRect, write } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, MIXED, Playfield, TOP, WIDTH } from './ocs-screen.js';

const HORIZON = 150;
const RING = 9;                          // Breite eines Rings
const PICTURE_WIDTH = 2 * WIDTH;
const PICTURE_ROWS = 2 * HORIZON;
const PLACES = [44, 122, 198, 276];      // Mitte der Türme
const TOWER_TOP = 84;
const TOWER_ROWS = HORIZON - TOWER_TOP;
const LEDS = 16;
const GAP = 11;                          // Abstand der fallenden Päckchen
const GRID = 2;
const CHANNELS = 3;                      // vier Nummern, eine je Leiterbahn
const TEXT = 7;
const BACK_RING = 8;

const isRing = (x, y) => Math.floor(Math.hypot(x - WIDTH, (y - HORIZON) * 1.08) / RING) & 1;

const ringPicture = once(() => {
    const field = new Playfield(PICTURE_WIDTH, PICTURE_ROWS, 1);
    for (let y = 0; y < PICTURE_ROWS; y++) for (let x = 0; x < PICTURE_WIDTH; x++) field.pixels[y * PICTURE_WIDTH + x] = isRing(x, y);
    return field;
});

// Vorderes Playfield: oben die Ringe, darunter im Speicher die Platine mit Gitter und Leiterbahnen
function createBoard() {
    const field = new Playfield(PICTURE_WIDTH, PICTURE_ROWS + HEIGHT - HORIZON, 3);
    field.pixels.set(ringPicture().pixels);
    const depth = HEIGHT - HORIZON;
    for (let row = 0; row < depth; row++) {
        const near = (row + 0.5) / depth;
        const out = (PICTURE_ROWS + row) * PICTURE_WIDTH;
        const isRung = [0.05, 0.13, 0.25, 0.42, 0.66, 0.95].some((place) => Math.floor(place * depth) === row);
        if (isRung) field.pixels.fill(GRID, out, out + WIDTH);
        for (let line = -14; line <= 14; line++) {
            const x = Math.round(WIDTH / 2 + line * 24 * (0.5 + near));
            if (x >= 0 && x < WIDTH) field.pixels[out + x] = GRID;
        }
        PLACES.forEach((place, i) => {
            const x = Math.round(place + (place - WIDTH / 2) * near * 0.3);
            const wide = 2 + Math.round(near * 4);
            for (let dx = -wide; dx <= wide; dx++) if (x + dx >= 0 && x + dx < WIDTH) field.pixels[out + x + dx] = CHANNELS + i;
        });
    }
    return field;
}

export class ExactPaula extends ExactPart {
    static Motion = PaulaSiliconBg;

    constructor() {
        super();
        this.ocs.mode = MIXED;
        this.towers = Array.from({ length: 8 }, () => new Uint8Array(16 * HORIZON));
        this.labels = new Array(4).fill('');
        this.channels = readChannels(null);
    }

    build() {
        this.ocs.front = createBoard();
        this.ocs.back = ringPicture();
    }

    follow(state, metrics) {
        this.channels = readChannels(metrics);
        this.motion.move(state, metrics, this.channels, HEIGHT);
    }

    compute() {
        for (let place = 0; place < 4; place++) {
            const channel = this.channels[ORDER[place]];
            this.dropSamples(place, channel);
            this.drawTower(place, channel);
            this.writeLabel(place, channel);
        }
    }

    plotRow(place, row, numberAt) {
        for (let x = 0; x < 32; x++) this.towers[place * 2 + (x >> 4)][row * 16 + (x & 15)] = numberAt(x);
    }

    dropSamples(place, { isFetching }) {
        const fallen = this.motion.fallen[ORDER[place]];
        for (let row = 0; row < TOWER_TOP - 2; row++) {
            const far = fallen - row;
            const packet = Math.floor(far / GAP);
            const isOn = isFetching && far - packet * GAP < GAP * 0.6;
            const wide = 2 + 11 * Math.abs(Math.sin(packet * 2.4));
            const number = row > TOWER_TOP * 0.55 ? 2 : 1;
            this.plotRow(place, row, (x) => (isOn && Math.abs(x - 15.5) < wide ? number : 0));
        }
    }

    // Gehäuse mit Beinchen, darin 16 Leuchten: hell der gespielte Pegel, dunkel der Rest von AUDxVOL
    drawTower(place, { volume }) {
        const level = this.voices[ORDER[place]];
        for (let i = 0; i < TOWER_ROWS; i++) {
            const row = TOWER_TOP + i;
            const isPin = i % 7 > 1 && i % 7 < 5 && i > 2;
            const led = LEDS - 1 - Math.floor((i - 1) / 4);
            const isGap = i < 1 || (i - 1) % 4 === 3;
            const number = isGap || led < 0 ? 0 : (level * LEDS > led + 0.3 ? 3 : (volume > led * 4 ? 2 : 0));
            this.plotRow(place, row, (x) => {
                const side = Math.min(x, 31 - x);
                if (side < 3) return isPin ? 2 : 0;
                if (side < 6 || i === 0) return 1;
                return number || 1;
            });
        }
    }

    writeLabel(place, { period, volume }) {
        const text = `${String(period).padStart(3, '0')}${String(volume).padStart(2, '0')}`;
        if (text === this.labels[place]) return;
        this.labels[place] = text;
        const { front } = this.ocs;
        const left = PLACES[place] + (place < 2 ? 12 : -48);
        const top = PICTURE_ROWS + [42, 22, 62, 42][place]; // die mittleren beiden teilen sich eine Lücke
        fillRect(front, left - 2, top - 2, 40, 33, 0);
        write(front, `AUD${ORDER[place]}`, left, top, TEXT);
        write(front, 'PER', left, top + 10, GRID);
        write(front, text.slice(0, 3), left + 19, top + 10, TEXT);
        write(front, 'VOL', left, top + 20, GRID);
        write(front, text.slice(3), left + 19, top + 20, TEXT);
    }

    raster() {
        const { ocs, motion, pace } = this;
        const { colors: { colors }, phase } = motion;
        const orbit = (speed, turn) => [Math.round(WIDTH * (0.5 - 0.34 * Math.sin(phase * speed + turn))), Math.round(HORIZON * (0.5 - 0.42 * Math.cos(phase * speed * 1.31 + turn)))];
        const [leftA, topA] = orbit(1, 0);
        const [leftB, topB] = orbit(0.83, 2.6);
        const strength = motion.moire * (0.4 + 0.2 * pace.impulse);
        const sky = (line) => copperColor(colors.subarray(0, 5), Math.max(0, line / HORIZON) ** 1.25, line);
        const crest = motion.waveAge < 1 ? motion.waveAge * 1.15 : 5;
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const row = line - HORIZON;
            const near = row / (HEIGHT - HORIZON);
            const source = row < 0 ? line : Math.max(0, HORIZON - 1 - row);
            const base = row < 0 ? sky(line) : mix(dim(sky(source), 0.7), colors[BOARD], clamp01(0.2 + near));
            const ring = mix(base, colors[RINGS], strength * (0.35 + 0.65 * source / HORIZON) * (row < 0 ? 1 : 0.5));
            ocs.setColor(line, 0, base);
            ocs.setColor(line, BACK_RING, ring);
            ocs.showBack(line, source + topB, leftB);
            if (row < 0) {
                ocs.setColor(line, 1, ring);
                ocs.setColor(line, BACK_RING + 1, base);      // beide Ringe: wieder Himmel
                ocs.showFront(line, line + topA, leftA);
                continue;
            }
            ocs.showFront(line, row < HEIGHT - HORIZON ? PICTURE_ROWS + row : -1);
            this.lightTraces(line, near, Math.abs(near - crest) < 0.05 ? 0.5 * motion.waveStrength : 0);
        }
        // Nummern der Platine, mit und ohne Ring dahinter
        for (const offset of [0, BACK_RING]) {
            ocs.colors[offset + GRID] = mix(colors[BOARD], colors[TRACE], 0.55 + 0.3 * pace.impulse);
            ocs.colors[offset + TEXT] = 0xdef;
        }
        this.placeTowers();
    }

    // Auf jeder Leiterbahn läuft das Licht des letzten Anschlags nach vorn.
    lightTraces(line, near, boost) {
        const { ocs, motion: { colors: { colors }, pulses }, voices } = this;
        for (let place = 0; place < 4; place++) {
            const channel = ORDER[place];
            const first = place < 2 ? LEFT : RIGHT;
            const age = pulses[channel] / PULSE_SECONDS;
            const pulse = Math.max(0, 1 - Math.abs(near - age * 1.3) * 6) * clamp01(1 - age);
            const color = mix(mix(colors[first], colors[first + 1], 0.25 + 0.4 * voices[channel] + boost), colors[first + 2], pulse);
            ocs.setColor(line, CHANNELS + place, color);
            ocs.setColor(line, BACK_RING + CHANNELS + place, color);
        }
    }

    placeTowers() {
        const { ocs, motion: { colors: { colors } }, pace, voices } = this;
        PLACES.forEach((middle, place) => {
            const first = 17 + place * 4;
            const light = place < 2 ? LEFT : RIGHT;
            ocs.colors[first] = mix(colors[BODY + 1], colors[light], 0.35);
            ocs.colors[first + 1] = dim(colors[light + 1], lerp(0.5, 0.8, voices[ORDER[place]]));
            ocs.colors[first + 2] = mix(colors[light + 1], colors[light + 2], 0.4 + 0.6 * pace.impulse);
            for (const side of [0, 1]) ocs.addSprite({ channel: place * 2 + side, x: middle - 16 + side * 16, y: 0, data: this.towers[place * 2 + side] });
        });
    }
}
