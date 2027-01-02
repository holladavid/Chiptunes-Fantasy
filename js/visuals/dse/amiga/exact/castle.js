// === js/visuals/dse/amiga/exact/castle.js ===
// Burg mit Feuerwerk, 25 Bilder je Sekunde. Das Bild entsteht einmal aus der großen Fassung: 18 Farben
// für Mauern, Hügel und See, dazu ihre halbhellen Doppelgänger über die sechste Bitplane. Der Himmel ist
// Farbe 0, der Copper färbt ihn Zeile für Zeile.
//
// Bis zu 1 000 Funken fliegen auf vorgerechneten Bahnen und stehen nur am Himmel, darunter müssen sie
// nichts retten. Ihr Schein auf den Mauern ist eine hellere Palette.

import { AmigaCastleFireworks, FIRES, FIRE_STEPS, NIGHT, SKIES, SKY_STOPS } from '../castle-fireworks.js';
import { BAYER, ColorFade, FREE, copperColor, hash, mix, once, ramp } from '../amiga-kit.js';
import { shapeFrom } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const HORIZON = Math.floor(HEIGHT * 0.72);
const LAKE_END = 214;
const CLOUDS = [1, 2, 3, 4];
const MOON = [17, 18, 19];
const BATS = [21, 25];
const SPARKS = [28, 29, 30, 31];       // gleißend, zwei Leuchtsätze, verglimmend
const SCENERY = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20, 22, 23, 24, 26, 27];

const ROCKETS = 5;
const POINTS = 200;
const STEPS = 38;                      // Bilder, die ein Stern lebt
const PATTERNS = 3;                    // Kugel, Weide, Doppelring
const STRIKE_PAUSE = 0.9;              // Sekunden zwischen zwei Blitzen

const quiet = { energy: 0, pulse: 0, beat: [0], beatImpulse: [0], beatStarted: false, beatCount: 0, beatStrength: 0, beatLevel: 0, smooth: [0, 0, 0, 0], tensionPct: 0.3, system: 'amiga' };

// Die große Fassung in Ruhe. Ohne Himmel bleiben dort freie Zellen, daran erkennt man ihn.
function paintFantasy(hasSky) {
    const castle = new AmigaCastleFireworks();
    castle.drawFireworks = castle.drawBats = castle.drawLightning = () => {};
    castle.drawMoon = () => {};
    if (!hasSky) castle.drawSky = () => castle.field.cells.fill(FREE);
    castle.render({ paintCells: () => true }, WIDTH, HEIGHT, 0.02, 'playing', 5, quiet);
    return castle;
}

const halfOf = (color) => (color >> 1) & 0x777;
const distance = (a, b) => 3 * ((a >> 8) - (b >> 8)) ** 2 + 6 * (((a >> 4) & 15) - ((b >> 4) & 15)) ** 2 + ((a & 15) - (b & 15)) ** 2;

// Die häufigsten Farben, die sich genug voneinander und von ihren Hälften unterscheiden
function choosePalette(counts) {
    const wanted = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
    for (let gap = 24; ; gap *= 0.7) {
        const chosen = [];
        for (const color of wanted) {
            if (chosen.length < SCENERY.length && chosen.every((other) => distance(color, other) > gap && distance(color, halfOf(other)) > gap / 3)) chosen.push(color);
        }
        if (chosen.length === SCENERY.length || gap < 0.5) return chosen;
    }
}

const picture = once(() => {
    const castle = paintFantasy(true);
    const full = castle.field.cells;
    const bare = paintFantasy(false).field.cells;
    const clouds = castle.skies.colors.subarray(SKY_STOPS);
    const numbers = new Uint8Array(WIDTH * HEIGHT);
    const isSky = (at) => at < HORIZON * WIDTH && bare[at] === FREE;
    const counts = new Map();
    full.forEach((color, at) => { if (!isSky(at)) counts.set(color, (counts.get(color) ?? 0) + 1); });
    const palette = choosePalette(counts);
    const nearest = new Map([...counts.keys()].map((color) => {
        const options = palette.flatMap((other, i) => [[distance(color, other), SCENERY[i]], [distance(color, halfOf(other)) + 0.5, SCENERY[i] + 32]]);
        return [color, options.reduce((best, option) => (option[0] < best[0] ? option : best))[1]];
    }));
    full.forEach((color, at) => {
        if (!isSky(at)) numbers[at] = nearest.get(color);
        else {
            const shade = clouds.indexOf(color);
            numbers[at] = shade < 0 ? 0 : CLOUDS[Math.floor(shade / clouds.length * CLOUDS.length)];
        }
    });
    return { numbers, palette };
});

// Bahnen der Funken: Ort je Muster, Funke und Schritt
const orbits = once(() => Array.from({ length: PATTERNS }, (_, pattern) => Array.from({ length: POINTS }, (empty, point) => {
    const angle = hash(point * 7 + pattern) * 2 * Math.PI;
    const height = hash(point * 7 + 3) * 2 - 1;
    const reach = pattern === 0 ? Math.sqrt(1 - height * height) * 0.35 + 0.65 * Math.sqrt(hash(point + 50))
        : (pattern === 1 ? 0.25 + 0.75 * hash(point + 90) : (point & 1 ? 1 : 0.55) + 0.05 * hash(point));
    return Int16Array.from({ length: STEPS * 2 }, (none, i) => {
        const age = (i >> 1) / STEPS;
        const spread = (1 - (1 - age) ** 3) * reach * 46;
        const fall = (pattern === 1 ? 64 : 30) * age * age;
        return Math.round(i & 1 ? Math.sin(angle) * spread + fall : Math.cos(angle) * spread);
    });
})));

const MOON_SPRITES = [0, 1].map((side) => shapeFrom(16, 32, (x, y) => {
    const [dx, dy] = [(side * 16 + x - 15.5) / 16, (y - 15.5) / 16];
    if (dx * dx + dy * dy > 1) return 0;
    const light = 0.75 - 0.35 * dx - 0.35 * dy - 0.5 * Math.max(0, hash((x >> 2) * 13 + (y >> 2) * 131 + side * 7) - 0.6);
    return 1 + Math.max(0, Math.min(2, Math.floor(light * 2.2 + BAYER[(y & 3) * 4 + (x & 3)] * 0.9)));
}).pixels);
const WINGS = [
    ['#......##......#', '##....####....##', '.##############.', '..############..', '....#..##..#....', '.......##.......'],
    ['......#..#......', '......####......', '....########....', '..############..', '.###...##...###.', '#......##......#']
].map((rows) => shapeFrom(16, rows.length, (x, y) => (rows[y][x] === '#' ? 1 : 0)).pixels);

export class ExactCastle extends ExactPart {
    static frames = 2;

    constructor() {
        super();
        const { ocs } = this;
        ocs.front = new Playfield(WIDTH, HEIGHT, 6);
        ocs.isHalfBright = true;
        this.skies = new ColorFade(SKIES);
        this.rockets = Array.from({ length: ROCKETS }, () => ({ step: STEPS, rise: 0, x: 0, y: 0, pattern: 0, slot: 0 }));
        this.touched = [];
        this.fires = [0, 1];           // Leuchtsätze in den beiden Registern
        this.launched = 0;
        this.sinceBeat = 0;
        this.glow = 0;
        this.sinceStrike = STRIKE_PAUSE;
        this.palette = null;
    }

    build() {
        this.ocs.front.pixels.set(picture().numbers);
        this.palette = picture().palette;
    }

    compute(dt) {
        const { ocs: { front: { pixels } }, touched, pace, skies } = this;
        if (this.isEvery(16)) skies.go((skies.next + 1) % NIGHT);
        this.sinceBeat += dt;
        this.sinceStrike += dt;
        this.glow *= Math.exp(-dt / 0.3);
        const count = this.hit > 0 ? this.hit : (this.sinceBeat > 1.6 ? 1 : 0);
        for (let i = 0; i < count; i++) this.launch(count);
        if (count > 0) this.sinceBeat = 0;

        for (const at of touched) pixels[at] = 0;
        touched.length = 0;
        if (this.hit === 3 && pace.tension > 0.5 && this.sinceStrike > STRIKE_PAUSE) this.sinceStrike = 0;
        if (this.sinceStrike < 0.2) this.strike();
        for (const rocket of this.rockets) this.fly(rocket);
    }

    // Die älteste Rakete macht Platz. Je kräftiger der Schlag, desto früher geht die neue auf.
    launch(strength) {
        const rocket = this.rockets.reduce((oldest, other) => (other.step > oldest.step ? other : oldest));
        const seed = ++this.launched * 5;
        Object.assign(rocket, {
            step: 0, rise: 7 - 2 * strength, pattern: this.launched % PATTERNS, slot: this.launched & 1,
            x: 24 + Math.floor(hash(seed) * (WIDTH - 48)), y: 26 + Math.floor(hash(seed + 1) * 44)
        });
        this.fires[this.launched & 1] = Math.floor(hash(seed + 2) * FIRES.length);
    }

    fly(rocket) {
        if (rocket.step >= STEPS) return;
        if (rocket.rise > 0) {
            rocket.rise--;
            for (let tail = 0; tail < 6; tail++) this.plot(rocket.x + (tail & 1), rocket.y + rocket.rise * 16 + tail * 2, tail < 2 ? SPARKS[0] : SPARKS[3]);
            if (rocket.rise === 0) this.glow = 1;
            return;
        }
        const age = rocket.step / STEPS;
        const number = age < 0.1 ? SPARKS[0] : (age < 0.72 ? SPARKS[1 + rocket.slot] : SPARKS[3]);
        const paths = orbits()[rocket.pattern];
        for (let point = 0; point < POINTS; point++) {
            if (age > 0.5 && (point + rocket.step) % 3 === 0) continue;
            const path = paths[point];
            const at = rocket.step * 2;
            this.plot(rocket.x + path[at], rocket.y + path[at + 1], number);
        }
        rocket.step++;
    }

    plot(x, y, number) {
        if (x < 0 || y < 0 || x >= WIDTH || y >= HORIZON) return;
        const at = y * WIDTH + x;
        const { pixels } = this.ocs.front;
        if (pixels[at] !== 0) return;
        pixels[at] = number;
        this.touched.push(at);
    }

    strike() {
        let x = 60 + hash(this.pace.count) * 200;
        for (let y = 0; y < HORIZON; y++) {
            x += (hash(this.pace.count * 61 + (y >> 2)) - 0.5) * 5;
            for (let wide = 0; wide < 2; wide++) this.plot(Math.round(x) + wide, y, SPARKS[0]);
        }
    }

    raster() {
        const { ocs, skies, pace, fires, glow, palette, voices } = this;
        skies.follow(pace, NIGHT);
        const sky = skies.colors.subarray(0, SKY_STOPS);
        const flash = this.sinceStrike < 0.2 ? 0.35 * (1 - this.sinceStrike / 0.2) : 0;
        const shine = FIRES[fires[this.launched & 1]].colors[FIRE_STEPS - 4];
        SCENERY.forEach((register, i) => { ocs.colors[register] = mix(mix(palette[i], shine, 0.24 * glow), 0xdef, flash); });
        const clouds = ramp([skies.colors[SKY_STOPS], skies.colors[SKY_STOPS + 3], skies.colors[SKY_STOPS + 7]], CLOUDS.length);
        CLOUDS.forEach((register, i) => { ocs.colors[register] = mix(mix(clouds[i], shine, 0.18 * glow), 0xfff, flash); });
        MOON.forEach((register, i) => { ocs.colors[register] = [0x68a, 0xbcd, 0xffe][i]; });
        for (const register of BATS) ocs.colors[register] = 0x102;
        ocs.colors[SPARKS[0]] = 0xfff;
        fires.forEach((fire, slot) => { ocs.colors[SPARKS[1 + slot]] = FIRES[fire].colors[FIRE_STEPS - 3]; });
        ocs.colors[SPARKS[3]] = FIRES[fires[0]].colors[3];

        for (let line = -TOP; line < HORIZON; line++) ocs.setColor(line, 0, mix(mix(copperColor(sky, line / HORIZON, line), shine, 0.1 * glow), 0xfff, flash));
        ocs.setColor(HORIZON, 0, 0x001); // seitlich neben dem Bild
        // Der See steht im Bild, seine Wellen macht der Copper.
        for (let line = HORIZON + 2; line < LAKE_END; line++) {
            const near = (line - HORIZON) / (LAKE_END - HORIZON);
            ocs.showFront(line, line, Math.round((0.7 + 0.8 * voices[0]) * near * Math.sin(line * 1.1 + this.time * 4)));
        }
        this.placeSprites();
    }

    placeSprites() {
        const { ocs, pace, time } = this;
        MOON_SPRITES.forEach((data, channel) => ocs.addSprite({ channel, x: 48 + channel * 16, y: 22, data, isBehind: true }));
        const bats = pace.state === 'climax' ? 4 : 2;
        for (let bat = 0; bat < bats; bat++) {
            const way = (time * (26 + 9 * hash(bat)) + bat * 97) % (WIDTH + 40) - 20;
            ocs.addSprite({
                channel: 2 + bat, x: Math.round(bat & 1 ? WIDTH - way : way), y: Math.round(40 + 14 * bat + 10 * Math.sin(time * 1.9 + bat * 2)),
                data: WINGS[Math.sin(time * 14 + bat * 1.7) > 0 ? 0 : 1]
            });
        }
    }
}
