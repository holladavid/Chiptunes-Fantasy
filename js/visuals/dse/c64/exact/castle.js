// === js/visuals/dse/c64/exact/castle.js ===
// Burg mit Feuerwerk, 25 Bilder. Das Bild entsteht einmal aus der großen Fassung: Jedes Feld behält
// Schwarz und seine drei wichtigsten Farben, mehr kann Multicolor nicht. Ein Grafiker hätte das von
// Hand gelöst, hier rechnet es ein kleiner Umwandler.
//
// Die Funken fliegen auf vorgerechneten Bahnen und stehen nur im Himmel. Jeder nimmt die Farbe des
// Farb-RAMs, deshalb leuchten Funken im selben Feld gleich. Die Fledermäuse sind Sprites.

import { C64_PALETTE, createXorshift32 } from '../../../utils/hardware-constraints.js';
import { C64CastleFireworks } from '../castle-fireworks.js';
import { HEX, hash } from '../vic-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, HEIGHT, MULTIBITMAP, TOP, WIDTH, spriteData } from './vic-screen.js';

const ROCKETS = 4;
const SPARKS = 60;
const LIFE = 1.5;
const COLORS = [7, 1, 10, 13, 3, 4, 8];
const SKY_ROWS = 11;             // tiefer fliegen keine Funken
const BATS = [
    spriteData(['', '#......................#', '##....................##', '####......#..#......####', '.######...####...######.', '..####################..', '....################....', '......##.######.##......', '..........####..........', '...........##...........']),
    spriteData(['', '', '', '..........#..#..........', '......##..####..##......', '...##################...', '.######################.', '####....########....####', '##........####........##', '...........##...........'])
];

// Bahnen der Funken: Ort je Funke und Schritt, einmal gerechnet
const STEPS = Math.round(LIFE * 25);
const orbits = Array.from({ length: SPARKS }, (_, spark) => {
    const angle = spark / SPARKS * 2 * Math.PI;
    const reach = spark % 3 === 0 ? 0.55 : 0.85 + 0.25 * hash(spark);
    return Array.from({ length: STEPS }, (empty, step) => {
        const age = step / STEPS;
        const spread = 1 - (1 - age) ** 2.4;
        return [Math.round(Math.cos(angle) * reach * spread * 30), Math.round(Math.sin(angle) * reach * spread * 48 + 34 * age * age)];
    });
});

// Nimmt die große Fassung still und ohne Feuerwerk auf.
function takePicture() {
    const pixels = new Uint8Array(WIDTH * HEIGHT);
    const numbers = new Map(HEX.map((color, number) => [color, number]));
    const canvas = {
        canvas: { width: WIDTH, height: HEIGHT },
        fillStyle: HEX[0],
        fillRect(x, y, width, height) {
            const color = numbers.get(this.fillStyle) ?? 0;
            for (let line = Math.max(0, y); line < Math.min(HEIGHT, y + height); line++) {
                pixels.fill(color, line * WIDTH + Math.max(0, x), line * WIDTH + Math.max(0, Math.min(WIDTH, x + width)));
            }
        }
    };
    for (const name of ['save', 'restore', 'beginPath', 'rect', 'clip']) canvas[name] = () => {};
    const quiet = { energy: 0, pulse: 0, beat: [0], beatImpulse: [0], beatStarted: false, beatCount: 0, beatStrength: 0, beatLevel: 0, smooth: [0, 0, 0, 0], tensionPct: 0.3, system: 'c64' };
    new C64CastleFireworks().render(canvas, WIDTH, HEIGHT, 0.02, 'playing', 2, quiet);
    return pixels;
}

const distance = (a, b) => C64_PALETTE[a].reduce((sum, channel, i) => sum + [3, 6, 1][i] * (channel - C64_PALETTE[b][i]) ** 2, 0);
const nearest = (color, choice) => choice.reduce((best, other) => (distance(color, other) < distance(color, best) ? other : best));

// Multicolor-Bild mit schwarzem Hintergrund, wie aus dem Koala Painter
function toMulticolor(pixels) {
    const picture = { bitmap: new Uint8Array(8000), screen: new Uint8Array(1000), color: new Uint8Array(1000), isSky: new Uint8Array(1000) };
    for (let cell = 0; cell < 1000; cell++) {
        const left = (cell % COLUMNS) * 8;
        const top = Math.floor(cell / COLUMNS) * 8;
        const counts = new Uint16Array(16);
        const pairs = [];
        for (let y = top; y < top + 8; y++) {
            for (let x = left; x < left + 8; x += 2) {
                const [one, other] = [pixels[y * WIDTH + x], pixels[y * WIDTH + x + 1]];
                const color = one === 0 ? other : one;   // helle Kanten bleiben stehen
                pairs.push(color);
                counts[color]++;
            }
        }
        const chosen = [...counts.keys()].filter((color) => color > 0 && counts[color] > 0).sort((a, b) => counts[b] - counts[a]).slice(0, 3);
        while (chosen.length < 3) chosen.push(0);
        const sources = [0, ...chosen];
        pairs.forEach((color, i) => {
            const source = sources.indexOf(sources.includes(color) ? color : nearest(color, sources));
            picture.bitmap[cell * 8 + (i >> 2)] |= source << (6 - (i & 3) * 2);
        });
        picture.screen[cell] = (chosen[0] << 4) | chosen[1];
        picture.color[cell] = chosen[2];
        // Frei für Funken ist, wo das Farb-RAM nicht gebraucht wird.
        picture.isSky[cell] = top < SKY_ROWS * 8 && chosen[2] === 0 ? 1 : 0;
    }
    return picture;
}
let picture = null;

export class ExactCastle extends ExactPart {
    static frames = 2;

    constructor() {
        super();
        const { vic } = this;
        vic.modes.fill(MULTIBITMAP);
        this.random = createXorshift32(0x42555247).float; // 'BURG'
        this.rockets = Array.from({ length: ROCKETS }, () => ({ step: STEPS, rise: 0, x: 0, y: 0, color: 7 }));
        this.touched = [];
        this.glow = 0;
        this.sinceBeat = 0;
        this.isLoaded = false;
    }

    load() {
        const { vic } = this;
        picture ??= toMulticolor(takePicture());
        vic.bitmap.set(picture.bitmap);
        vic.screen.set(picture.screen);
        vic.color.set(picture.color);
        this.isLoaded = true;
    }

    compute(dt) {
        if (!this.isLoaded) this.load();
        this.sinceBeat += dt;
        const rockets = this.hit > 0 ? this.hit : (this.sinceBeat > 1.8 ? 1 : 0);
        for (let i = 0; i < rockets; i++) this.launch(rockets);
        if (rockets > 0) this.sinceBeat = 0;
        this.glow *= Math.exp(-dt / 0.3);

        const { vic, touched } = this;
        for (const at of touched) vic.bitmap[at] = picture.bitmap[at];
        touched.length = 0;
        for (const rocket of this.rockets) this.fly(rocket);
    }

    // Die älteste Rakete macht Platz. Je kräftiger der Schlag, desto früher geht die neue auf.
    launch(strength) {
        const rocket = this.rockets.reduce((oldest, other) => (other.step > oldest.step ? other : oldest));
        rocket.step = 0;
        rocket.rise = 6 - strength;
        rocket.x = 20 + Math.floor(this.random() * 120);
        rocket.y = 16 + Math.floor(this.random() * 34);
        rocket.color = COLORS[Math.floor(this.random() * COLORS.length)];
    }

    fly(rocket) {
        if (rocket.step >= STEPS) return;
        if (rocket.rise > 0) {
            rocket.rise--;
            for (let tail = 0; tail < 3; tail++) this.plot(rocket.x, rocket.y + rocket.rise * 9 + tail * 3, 7);
            if (rocket.rise === 0) this.glow = 1;
            return;
        }
        const age = rocket.step / STEPS;
        const color = age < 0.12 ? 1 : (age < 0.72 ? rocket.color : 11);
        for (let spark = 0; spark < SPARKS; spark++) {
            if (age > 0.55 && (spark + rocket.step) % 3 === 0) continue;
            const [x, y] = orbits[spark][rocket.step];
            this.plot(rocket.x + x, rocket.y + y, color);
            if (rocket.step > 2) {
                const [u, v] = orbits[spark][rocket.step - 2];
                this.plot(rocket.x + u, rocket.y + v, color);
            }
        }
        rocket.step++;
    }

    plot(x, y, color) {
        if (x < 0 || y < 0 || x >= WIDTH / 2 || y >= SKY_ROWS * 8) return;
        const cell = (y >> 3) * COLUMNS + (x >> 2);
        if (!picture.isSky[cell]) return;
        const at = cell * 8 + (y & 7);
        this.vic.bitmap[at] |= 3 << (6 - (x & 3) * 2);
        this.vic.color[cell] = color;
        this.touched.push(at);
    }

    raster() {
        const { vic, pace, glow } = this;
        // Der Widerschein ist nur ein anderer Hintergrund im oberen Himmel.
        vic.fillRegister(vic.background, 0);
        if (glow > 0.35) vic.fillRegister(vic.background, 6, 0, 40);
        vic.fillRegister(vic.border, 0, -TOP);
        const bats = pace.state === 'climax' ? 6 : 3;
        for (let bat = 0; bat < bats; bat++) {
            const speed = 22 + 9 * hash(bat);
            const way = (this.time * speed + bat * 97) % (WIDTH + 60) - 40;
            vic.addSprite({
                x: Math.round(bat & 1 ? WIDTH - way : way), y: Math.round(26 + 15 * bat + 9 * Math.sin(this.time * 1.9 + bat * 2)),
                data: BATS[Math.sin(this.time * 13 + bat * 1.7) > 0 ? 0 : 1], color: 11
            });
        }
    }
}
