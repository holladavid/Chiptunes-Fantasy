// === js/visuals/dse/amiga/exact/boing.js ===
// Der karierte Ball in einem eigenen Playfield. Bewegt wird er nicht gezeichnet, sondern verschoben:
// Zeiger und $DFF102 stellen das ganze Playfield an eine andere Stelle, den Zusammenstoß mit dem Boden
// staucht der Copper, indem er Zeilen auslässt. Nur die Drehung kostet etwas, der Blitter kopiert das
// nächste von 24 fertigen Bildern.
//
// Dahinter steht im zweiten Playfield ein Gitterraum. Der Schatten ist ein Sieb aus jedem zweiten Pixel.

import { AmigaBoingBall, SEGMENTS, STEPS, TABLE, sphere } from '../boing-ball.js';
import { BAYER, copperColor, mix, once } from '../amiga-kit.js';
import { blit, fillRect } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const RADIUS = 52;
const TURNS = 24;                      // Bilder für die Drehung um zwei Karos, danach sieht der Ball wieder gleich aus
const SHADOW = 7;
const SHADOW_X = 22;
const SHADOW_Y = 8;
const BOX_WIDTH = 2 * RADIUS + SHADOW_X + 2;
const BOX_HEIGHT = 2 * RADIUS + SHADOW_Y + 2;
const FIELD_WIDTH = 2 * WIDTH + 128;   // links und rechts so viel Leere, dass der Ball überall hinkommt
const HOME = WIDTH;                    // hier steht er im Speicher
const GROUND = 226;
const WALL = 184;                      // hier treffen sich Wand und Boden
const SKIES = [[0x002, 0x115, 0x339, 0x126, 0x013], [0x000, 0x002, 0x014, 0x013, 0x001]];
const LINES = [0x36b, 0x148];

// Farbnummern: 1 bis 3 rot, 4 bis 6 weiß, jeweils von dunkel nach hell
const turns = once(() => {
    const { turns: longitude, bands, shades } = sphere();
    return Array.from({ length: TURNS }, (_, turn) => {
        const pixels = new Uint8Array(BOX_WIDTH * BOX_HEIGHT);
        const spin = Math.round(turn / TURNS * 2 * 1024 / SEGMENTS);
        for (let y = 0; y < BOX_HEIGHT; y++) {
            for (let x = 0; x < BOX_WIDTH; x++) {
                const at = Math.floor((y + 0.5) / (2 * RADIUS) * TABLE) * TABLE + Math.floor((x + 0.5) / (2 * RADIUS) * TABLE);
                const isBall = x < 2 * RADIUS && y < 2 * RADIUS && shades[at] >= 0;
                if (!isBall) {
                    const [dx, dy] = [x + 0.5 - RADIUS - SHADOW_X, y + 0.5 - RADIUS - SHADOW_Y];
                    pixels[y * BOX_WIDTH + x] = dx * dx + dy * dy < RADIUS * RADIUS && (x + y) & 1 ? SHADOW : 0;
                    continue;
                }
                const segment = ((longitude[at] + spin) & 1023) * SEGMENTS >> 10;
                const tone = Math.min(2, Math.floor(shades[at] / (STEPS - 1) * 3.1 + BAYER[(y & 3) * 4 + (x & 3)] * 0.9));
                pixels[y * BOX_WIDTH + x] = ((segment + bands[at]) & 1 ? 4 : 1) + tone;
            }
        }
        return { width: BOX_WIDTH, height: BOX_HEIGHT, pixels };
    });
});

// Rückwand und Boden aus Linien; der Boden läuft auf einen zu
const room = once(() => {
    const field = new Playfield(WIDTH, HEIGHT, 2);
    for (let x = 16; x < WIDTH; x += 24) fillRect(field, x, 0, 1, WALL, 1);
    for (let y = 16; y < WALL; y += 24) fillRect(field, 0, y, WIDTH, 1, 1);
    fillRect(field, 0, WALL, WIDTH, 1, 2);
    for (const near of [0.12, 0.28, 0.5, 0.78]) fillRect(field, 0, WALL + Math.round(near * (HEIGHT - WALL)), WIDTH, 1, 2);
    for (let y = WALL; y < HEIGHT; y++) {
        const spread = 1 + (y - WALL) / (HEIGHT - WALL) * 0.9;
        for (let x = 16 - WIDTH / 2; x < WIDTH / 2; x += 24) {
            const column = Math.round(WIDTH / 2 + x * spread);
            if (column >= 0 && column < WIDTH) field.pixels[y * WIDTH + column] = 2;
        }
    }
    return field;
});

export class ExactBoing extends ExactPart {
    static Motion = AmigaBoingBall;

    constructor() {
        super();
        this.ocs.front = new Playfield(FIELD_WIDTH, BOX_HEIGHT, 3);
        this.turn = -1;
    }

    build() {
        this.ocs.back = room();
    }

    compute() {
        const { front } = this.ocs;
        const period = 2 / SEGMENTS;
        const turn = Math.floor((((this.motion.spin % period) + period) % period) / period * TURNS) % TURNS;
        if (turn === this.turn) return;
        this.turn = turn;
        for (let y = 0; y < BOX_HEIGHT; y++) front.pixels.fill(0, y * FIELD_WIDTH + HOME, y * FIELD_WIDTH + HOME + BOX_WIDTH);
        blit(front, turns()[turn], HOME, 0);
    }

    raster() {
        const { ocs, motion, pace, voices } = this;
        const { x, y, squash } = motion.locate(WIDTH, HEIGHT, RADIUS, GROUND, pace.state);
        const left = HOME + RADIUS - Math.round(x);
        const top = Math.round(y - RADIUS * squash);
        for (let line = 0; line < HEIGHT; line++) {
            const row = line < top ? -1 : Math.floor((line - top) / squash);
            ocs.showFront(line, row < BOX_HEIGHT ? row : -1, left);
        }

        const { colors } = motion.colors;
        const light = Math.round(2.5 * motion.flash + 2 * voices[0]);
        const pick = (first, step) => colors[first + Math.min(STEPS - 1, step + light)];
        ocs.colors.set([0, pick(0, 2), pick(0, 5), pick(0, 8), pick(STEPS, 3), pick(STEPS, 6), pick(STEPS, 11), 0x001], 0);
        const night = pace.state === 'afterglow' ? 1 : 0;
        const wall = mix(LINES[night], 0xfff, 0.35 * pace.impulse);
        ocs.colors[9] = wall;
        ocs.colors[10] = mix(wall, 0x9df, 0.35);
        for (let line = -TOP; line < HEIGHT + TOP; line++) ocs.setColor(line, 0, copperColor(SKIES[night], line / HEIGHT, line));
    }
}
