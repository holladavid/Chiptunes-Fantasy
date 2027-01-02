// === js/visuals/dse/atari/retro-sunset.js ===
// Abend im Hof eines Tempels: Die Sonne steht im Torii, über dem See ziehen Wolken, unter der alten
// Kiefer trainiert ein Kämpfer. Sein Auftritt verneigt sich vor den Kampfsportspielen auf dem ST.
//
// Das Bild ist ein Lehrstück über Rasterinterrupts. Der Timer B teilt es in vier Zonen, Wolkenhimmel,
// Sonne, See und Hof, und gibt vier der 16 Register in jeder Zone eine neue Aufgabe. Himmel, Wasser
// und Boden sind ein einziges Register, das in jeder Zeile eine andere Farbe hat. Die Sonne auch.

import {
    BAYER, Brush, ColorFade, LINE_ORDER, Pace, ShifterField, Voices,
    approach, clamp01, cloudBank, hash, lerp, lineColor, mix, noiseField, paintClouds, smoothstep
} from './atari-kit.js';
import { IkFighter } from './ik-fighter.js';

const HORIZON = 0.55;
const SPLIT = 0.48;                // Anteil des Himmels, der den Wolken gehört
const SHORE = 0.15;                // Tiefe des Sees, gemessen an der kürzeren Seite

// Im ganzen Bild gleich
const RASTER = 0;                  // Himmel, Wasser, Boden
const INK = 1;
const RED = 2;                     // Torii, dazu sein Licht
const RED_LIT = 3;
const BARK = 4;
const BARK_LIT = 5;                // auch die dunklere Haut
const SKIN = 6;
const LEAF = 7;                    // drei Grüntöne
const WHITE = 10;
const GREY = 11;
// Je Zone neu belegt
const [CLOUD, CLOUD_MID, CLOUD_LIT, PLAQUE] = [12, 13, 14, 15];
const [FAR_HILL, NEAR_HILL, RIM, SUN] = [12, 13, 14, 15];
const HALO = [SKIN, WHITE, GREY];  // in der Sonnenzone frei: Schein in drei Stufen
const [INDIGO, SHINE, GLOW, GLINT] = [12, 13, 14, 15];
const [STONE, JOINT, GOLD] = [13, 14, 15];
const OVER_LAKE = { [STONE]: GREY, [JOINT]: INK, [GOLD]: GLOW };

// Farbwelt: Himmel (6), Sonne (3), Schein, Wolken (3), Berge (3), Wasser, Lichtbahn (2), Glitzern,
// Stein fern und nah, Fuge, Boden fern und nah, Gold, Indigo, feste Register 1 bis 11
const world = (colors) => Uint16Array.from(colors.flat());
const WORLDS = [
    world([
        [0x001, 0x203, 0x503, 0x611, 0x730, 0x763], [0x776, 0x760, 0x720], 0x774, [0x202, 0x413, 0x754], [0x413, 0x201, 0x721],
        0x013, [0x741, 0x775], 0x245, [0x655, 0x444], 0x222, [0x211, 0x111], 0x740, 0x123,
        [0x000, 0x200, 0x510, 0x321, 0x532, 0x754, 0x120, 0x241, 0x461, 0x777, 0x445]
    ]),
    world([
        [0x002, 0x104, 0x215, 0x436, 0x645, 0x764], [0x777, 0x765, 0x743], 0x776, [0x103, 0x326, 0x757], [0x325, 0x102, 0x636],
        0x024, [0x645, 0x776], 0x357, [0x556, 0x334], 0x112, [0x112, 0x001], 0x751, 0x124,
        [0x000, 0x200, 0x510, 0x321, 0x532, 0x754, 0x021, 0x142, 0x362, 0x777, 0x446]
    ]),
    world([
        [0x000, 0x001, 0x012, 0x023, 0x124, 0x246], [0x777, 0x667, 0x556], 0x467, [0x001, 0x113, 0x346], [0x123, 0x001, 0x245],
        0x001, [0x245, 0x667], 0x134, [0x234, 0x112], 0x012, [0x011, 0x000], 0x630, 0x012,
        [0x000, 0x101, 0x213, 0x211, 0x422, 0x544, 0x011, 0x022, 0x133, 0x556, 0x224]
    ])
];
const NIGHT = 2;
const [SKY, DISC, HAZE, CLOUDS, HILLS, WATER, LANE, SPARKLE, PAVING, SEAM, EARTH, LANTERN, CLOTH, FIXED] = [0, 6, 9, 10, 13, 16, 17, 19, 20, 22, 23, 25, 26, 27];

// So hoch steht die Sonnenmitte über dem Wasser, in Sonnenradien
const SUN_HEIGHT = { starting: 0.1, playing: 0.3, buildup: 0.6, climax: 0.9, afterglow: 0.55, stopping: 0.2 };

const LANTERNS = [0.05, 0.25, 0.55, 0.85].flatMap((z) => [{ side: -1, z }, { side: 1, z }]);

// Kissen der Kiefer: Ansatz am Stamm, Ort, Größe, Biegung und Dicke des Astes
const PADS = [
    { at: 0.34, x: -0.185, y: 0.56, wide: 0.108, tall: 0.042, bendX: -0.11, bendY: 0.59, from: 0.025, to: 0.010, leaves: 44 },
    { at: 0.48, x: 0.125, y: 0.43, wide: 0.095, tall: 0.039, bendX: 0.07, bendY: 0.47, from: 0.022, to: 0.009, leaves: 40 },
    { at: 0.66, x: -0.130, y: 0.25, wide: 0.092, tall: 0.037, bendX: -0.05, bendY: 0.29, from: 0.019, to: 0.008, leaves: 38 },
    { at: 0.80, x: 0.088, y: 0.16, wide: 0.078, tall: 0.032, bendX: 0.04, bendY: 0.19, from: 0.015, to: 0.007, leaves: 32 },
    { at: 0.96, x: -0.025, y: 0.02, wide: 0.090, tall: 0.038, bendX: -0.03, bendY: 0.05, from: 0.013, to: 0.006, leaves: 38 }
];
const PETALS = 18;

export class AtariRetroSunset {
    constructor() {
        this.name = 'Atari Retro Sunset';
        this.pace = new Pace();
        this.voices = new Voices(0.08);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();
        this.brush = new Brush(this.field);

        this.rolls = 0;
        const random = () => hash(this.rolls++ * 31 + 0x494B);
        this.random = random;
        this.fighter = new IkFighter({
            ink: INK, skin: SKIN, skinDark: BARK_LIT, hair: BARK, white: WHITE, grey: GREY, red: RED_LIT, blue: INDIGO, gold: GOLD, ground: JOINT
        }, random);
        this.isEmpty = true;               // noch niemand auf der Bühne

        this.time = 0;
        this.waveTime = 0;
        this.wind = 0;
        this.sunHeight = 0;
        this.waveAge = Infinity;           // Licht, das ein Beat über den See schickt
        this.waveStrength = 0;
        this.scenery = null;
        this.foliage = PADS.flatMap((pad) => Array.from({ length: pad.leaves }, () => growLeaf(pad, random)));
        this.petals = Array.from({ length: PETALS }, () => ({ isActive: false, x: 0, y: 0, ground: 0, driftX: 0, fall: 0, phase: 0, rest: 0, color: 0 }));
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) {
            if (state === 'idle') this.isEmpty = true;
            return;
        }
        this.prepare(Math.floor(width), Math.floor(height), state);
        this.move(state, metrics, this.scenery);
        this.paintScene(metrics);
        field.draw(ctx, field.columns);
    }

    prepare(w, h, state) {
        this.field.fit(w, h);
        if (this.scenery?.w !== w || this.scenery.h !== h) this.scenery = buildScenery(w, h, this.scenery);
        if (this.isEmpty) this.fighter.reset(state === 'starting');
        this.isEmpty = false;
    }

    paintScene(metrics) {
        const { pace, field, scenery: place } = this;
        const { w, h } = place;
        const sun = { x: place.middle, y: place.horizon - this.sunHeight * place.sunRadius, radius: place.sunRadius + pace.impulse * 1.2 };
        this.loadColors(place, sun);
        field.cells.fill(RASTER);
        this.paintSky(place, sun);
        this.paintLake(place, sun);
        field.cells.set(place.court.cells.subarray((place.shore + 1) * w), (place.shore + 1) * w);
        this.paintLanterns(place);
        this.paintTorii(place);
        this.paintPine(place);
        this.paintPetals(place, true);
        const energy = clamp01(metrics?.energy ?? 0.35);
        this.fighter.update(pace, this.voices, energy, place.roam);
        this.fighter.paint(this.brush, place.middle + this.fighter.place * place.roam, place.ground, place.figure, w, h, place.shore, pace, 0.6 * this.voices.levels[2]);
        this.paintPetals(place, false);
    }

    move(state, metrics, { h, shore }) {
        const { pace, petals } = this;
        const { dt, tension } = pace;
        const isCalm = state === 'afterglow' || state === 'stopping';
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        const speed = isCalm ? 0.4 : lerp(0.9, 2, tension);
        this.time += dt * speed;
        this.waveTime += dt * (speed + 0.7 * pace.impulse);
        this.wind += dt * speed * (1 + pace.impulse + 0.5 * this.voices.levels[2]);
        this.waveAge += dt;
        this.sunHeight += ((SUN_HEIGHT[state] ?? 0.3) - this.sunHeight) * approach(1.6, dt);
        if (pace.level > 0) {
            this.waveAge = 0;
            this.waveStrength = pace.level / 3;
            if (state === 'buildup' || state === 'climax') this.dropPetals(pace.level > 2 ? 3 : 1);
            if (!isCalm && pace.count > 0 && pace.count % 32 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
        }
        for (const petal of petals) {
            if (!petal.isActive) continue;
            if (petal.y < petal.ground) {
                petal.x += dt * (petal.driftX + 0.016 * Math.sin(this.time * 2.5 + petal.phase)) * speed;
                petal.y = Math.min(petal.ground, petal.y + dt * petal.fall * speed);
                petal.ground = Math.max(petal.ground, (shore + 3) / h);
                if (petal.x < 0.01) petal.isActive = false;
                continue;
            }
            // Am Boden weht der nächste Schlag das Blatt ein Stück weiter.
            petal.rest += dt;
            petal.x = Math.max(0.03, petal.x - dt * 0.12 * pace.impulse);
            if (petal.rest > 3.4) petal.isActive = false;
        }
    }

    dropPetals(count) {
        const { petals, random } = this;
        for (const petal of petals.filter(({ isActive }) => !isActive).slice(0, count)) {
            Object.assign(petal, {
                isActive: true, x: 0.68 + random() * 0.22, y: 0.3 + random() * 0.18, ground: 0.72 + random() * 0.23,
                driftX: -0.035 - random() * 0.055, fall: 0.09 + random() * 0.08, phase: random() * 7, rest: 0, color: [GOLD, RED_LIT, LEAF + 1][Math.floor(random() * 3)]
            });
        }
    }

    // Lädt die 16 Register jeder Zeile, je Zone mit anderer Bedeutung.
    loadColors({ h, horizon, split, shore }, sun) {
        const { field: { registers }, colors: { colors }, pace, voices, time } = this;
        const sky = colors.subarray(SKY, SKY + 6);
        const disc = colors.subarray(DISC, DISC + 3);
        const flame = clamp01(0.6 + 0.3 * voices.levels[1] + 0.35 * pace.impulse + 0.08 * Math.sin(time * 9));
        const gold = mix(colors[SEAM], colors[LANTERN], flame);
        for (let y = 0; y < h; y++) {
            const line = y * 16;
            registers.set(colors.subarray(FIXED, FIXED + 11), line + INK);
            if (y < horizon) {
                const air = lineColor(sky, (y / horizon) ** 1.1, y);
                registers[line + RASTER] = air;
                if (y < split) {
                    for (let i = 0; i < 3; i++) registers[line + CLOUD + i] = colors[CLOUDS + i];
                    registers[line + PLAQUE] = gold;
                    continue;
                }
                registers[line + FAR_HILL] = mix(colors[HILLS], air, 0.3);
                registers[line + NEAR_HILL] = colors[HILLS + 1];
                registers[line + RIM] = colors[HILLS + 2];
                registers[line + SUN] = lineColor(disc, 0.5 + (y - sun.y) / (2 * sun.radius), y);
                HALO.forEach((register, i) => { registers[line + register] = mix(air, colors[HAZE], (i + 1) * 0.17); });
            } else if (y < shore) {
                const deep = (y - horizon) / (shore - horizon);
                // Das Wasser zeigt den Himmel darüber, dunkler und zur Tiefe hin blauer.
                registers[line + RASTER] = mix(lineColor(sky, 0.94 - 0.7 * deep, y), colors[WATER], 0.45 + 0.25 * deep);
                registers[line + INDIGO] = mix(registers[line + RASTER], 0x000, 0.5);   // hier das Spiegelbild der Berge
                registers[line + SHINE] = mix(registers[line + RASTER], colors[LANE], 0.8);
                registers[line + GLOW] = colors[LANE + 1];
                registers[line + GLINT] = colors[SPARKLE];
            } else {
                const near = (y - shore) / Math.max(1, h - 1 - shore);
                // Beide Kanten des Verlaufs springen gemeinsam, sonst färben sich einzelne Zeilen.
                const share = clamp01(near + (LINE_ORDER[y & 3] - 0.5) * 0.35);
                registers[line + RASTER] = mix(colors[EARTH], colors[EARTH + 1], share);
                registers[line + INDIGO] = colors[CLOTH];
                registers[line + STONE] = mix(colors[PAVING], colors[PAVING + 1], share);
                registers[line + JOINT] = colors[SEAM];
                registers[line + GOLD] = gold;
            }
        }
    }

    paintSky({ w, h, horizon, split, clouds, hills }, sun) {
        const { field, voices, time, pace } = this;
        const { cells } = field;
        for (let i = 0; i < 26; i++) {
            const y = Math.floor(hash(i * 3 + 1) ** 1.3 * split * 0.95);
            if (Math.sin(time * (0.9 + hash(i + 40)) + i * 2.3) + 0.4 * voices.levels[2] > 0.1) cells[y * w + Math.floor(hash(i * 3) * w)] = i % 4 === 0 ? WHITE : CLOUD_LIT;
        }
        for (const { bank, top, speed } of clouds) paintClouds(field, bank, top, split, time * speed, CLOUD_TONES, 0);

        // Schein der Sonne in drei Stufen, mit Dither gemischt
        const reach = sun.radius * (2.35 + 0.4 * pace.impulse + 0.25 * pace.tension);
        const left = Math.max(0, Math.floor(sun.x - reach));
        const right = Math.min(w, Math.ceil(sun.x + reach));
        for (let y = split; y < horizon; y++) {
            const dy = (y + 0.5 - sun.y) ** 2;
            for (let x = left; x < right; x++) {
                const near = 1 - Math.sqrt((x + 0.5 - sun.x) ** 2 + dy) / reach;
                if (near <= 0) continue;
                const level = Math.min(3, (near * near * 6.5 + BAYER[(y & 3) * 4 + (x & 3)]) | 0);
                if (level > 0) cells[y * w + x] = HALO[level - 1];
            }
        }
        // Die Scheibe selbst, unten von Streifen durchschnitten, die langsam sinken
        for (let y = Math.max(split, Math.ceil(sun.y - sun.radius)); y < Math.min(horizon, sun.y + sun.radius); y++) {
            const dy = y + 0.5 - sun.y;
            const below = dy / sun.radius;
            const slit = (y - time * 1.5) / (h * 0.03);
            if (below > 0.05 && slit - Math.floor(slit) < 0.14 + 0.26 * below) continue;
            const half = Math.sqrt(Math.max(0, sun.radius ** 2 - dy * dy));
            field.block(sun.x - half, y, sun.x + half, y + 1, SUN);
        }
        for (let x = 0; x < w; x++) {
            const [far, near, snow] = [hills.far[x], hills.near[x], hills.snow[x]];
            for (let y = Math.max(split, horizon - far); y < horizon; y++) cells[y * w + x] = y - horizon + snow < BAYER[(y & 3) * 4 + (x & 3)] * 3 - 3 ? RIM : FAR_HILL;
            for (let y = Math.max(split, horizon - near); y < horizon; y++) cells[y * w + x] = NEAR_HILL;
            // Gegenlicht auf dem Kamm, der Sonne zugewandt
            if (near > 1 && Math.abs(x - sun.x) < w * 0.42) cells[Math.max(split, horizon - near) * w + x] = RIM;
        }
    }

    paintLake({ w, h, horizon, shore, hills }, sun) {
        const { field, waveTime, voices, pace, waveAge, waveStrength } = this;
        const { cells } = field;
        const depth = shore - horizon;
        const wave = waveAge * 1.5;
        const drift = Math.floor(waveTime * 8);
        for (let y = horizon; y < shore; y++) {
            const row = y - horizon;
            const deep = (row + 0.5) / depth;
            const out = y * w;
            // Berge spiegeln sich als dunkler Saum, von Wellen zerrissen.
            for (let x = 0; x < w; x++) {
                const dark = hills.near[x] * 0.45 + RIPPLE[(x + drift) & 31] - row * 1.25;
                if (dark > BAYER[(y & 3) * 4 + (x & 3)] * 5) cells[out + x] = INDIGO;
            }
            // Lichtbahn unter der Sonne: jede zweite Zeile reißt sie weiter auf.
            const crest = Math.max(0, 1 - Math.abs(deep - wave) * 6) * waveStrength;
            const sway = Math.round(Math.sin(y * 0.9 + waveTime * 4.2) * (1 + 3 * deep) + Math.sin(y * 2.1 - waveTime * 2.7) * 2 * deep);
            const wide = sun.radius * (1.05 - 0.35 * deep + 0.18 * voices.levels[0] + 0.5 * crest) * (0.72 + 0.28 * Math.sin(y * 1.35 - waveTime * 5.4));
            for (let x = Math.max(0, Math.floor(sun.x - wide + sway)); x < Math.min(w, sun.x + wide + sway); x++) {
                const off = Math.abs(x - sun.x - sway) / wide;
                const level = 1.9 - 1.5 * off - (row & 1) * 0.75 + crest;
                const tone = (level + BAYER[(y & 3) * 4 + (x & 3)] * 0.8) | 0;
                if (tone > 0) cells[out + x] = tone > 1 ? GLOW : SHINE;
            }
            // Glitzern auf dem übrigen See
            for (let i = 0; i < 3; i++) {
                const phase = hash(row * 7 + i) * 6.3 + waveTime * (0.8 + hash(row * 5 + i));
                if (Math.sin(phase) < 0.35 - 0.4 * pace.impulse) continue;
                const x = hash(row * 11 + i * 3) * w + Math.sin(waveTime * 0.7 + row) * 5;
                field.block(x, y, x + 2 + 7 * deep * Math.min(w, h) / 200, y + 1, GLINT);
            }
        }
        field.block(0, shore - 1, w, shore, GLINT);
        field.block(0, shore, w, shore + 1, INK);
    }

    paintLanterns({ w, h, horizon, shore, middle, minimum, pathTop, pathBottom }) {
        const { field } = this;
        for (const { side, z } of LANTERNS) {
            const scale = z ** 1.45;
            const foot = Math.min(h - 1, Math.floor(shore + scale * (h - shore)));
            const half = (pathTop + (foot - horizon) / (h - horizon) * (pathBottom - pathTop)) / 2;
            const wide = Math.max(4, Math.min(w * 0.14, 7 + scale * minimum * 0.12));
            const tall = Math.max(6, Math.min(h * 0.24, 11 + scale * minimum * 0.17));
            const edge = Math.max(3, wide * 0.6);
            const x = Math.min(w - edge, Math.max(edge, middle + side * (half + 4 + scale * Math.min(34, w * 0.11))));
            const [base, post, box, roof] = [0.18, 0.42, 0.22, 0.22].map((share) => Math.max(1, Math.floor(tall * share)));
            const slim = Math.max(2, Math.floor(wide * 0.34)) / 2;
            const head = Math.max(3, Math.floor(wide * 0.64)) / 2;
            // Vor dem See bedeuten die Register des Hofs etwas anderes.
            const paint = (left, top, right, bottom, register) => {
                field.block(x + left, Math.max(top, shore), x + right, bottom, register);
                field.block(x + left, top, x + right, Math.min(bottom, shore), OVER_LAKE[register] ?? register);
            };
            let y = foot - base;
            paint(-wide * 0.48, y, wide * 0.48, foot, JOINT);
            y -= post;
            paint(-slim, y, slim, y + post, GREY);
            paint(side < 0 ? -slim : slim - 1, y, side < 0 ? 1 - slim : slim, y + post, INK);
            y -= box;
            paint(-head, y, head, y + box, JOINT);
            if (head >= 2) paint(-Math.max(1, head / 2), y + 1, Math.max(1, head / 2), y + box, GOLD);
            for (let row = 0; row < roof; row++) {
                const span = Math.max(2, wide * 1.15 * (1 - row / roof * 0.72)) / 2;
                paint(-span, y - row - 1, span, y - row, row === 0 ? INK : GREY);
                // Auf der Seite zur Sonne fängt das Dach Licht.
                paint(side < 0 ? 0 : -span, y - row - 1, side < 0 ? span : 0, y - row, row === 0 ? JOINT : STONE);
            }
        }
    }

    paintTorii({ middle, minimum, gate }) {
        const { field } = this;
        const { top, foot, span } = gate;
        for (let y = top; y <= foot; y++) {
            const share = (y - top) / Math.max(1, foot - top);
            const post = Math.max(2, span * (0.032 + share * 0.012));
            const isSocket = y >= foot - Math.max(2, minimum * 0.025);
            for (const side of [-1, 1]) {
                const x = middle + side * span * (0.215 + share * 0.02);
                field.block(x - post / 2, y, x + post / 2, y + 1, RED);
                // Gegenlicht innen, wo die Sonne steht; außen Schatten
                field.block(side < 0 ? x + post / 2 - 1 : x - post / 2, y, side < 0 ? x + post / 2 : x - post / 2 + 1, y + 1, RED_LIT);
                field.block(side < 0 ? x - post / 2 : x + post / 2 - 1, y, side < 0 ? x - post / 2 + 1 : x + post / 2, y + 1, INK);
                if (isSocket) field.block(x - post / 2 - 1, y, x + post / 2 + 1, y + 1, INK);
            }
        }
        // Oberster Balken, an beiden Enden aufgebogen
        const half = Math.floor(span * 0.31);
        const thick = Math.max(2, Math.floor(minimum * 0.038));
        for (let x = -half - 2; x <= half + 2; x++) {
            const lift = Math.round(Math.max(0, Math.abs(x) / half - 0.55) ** 2 * thick * 2.2);
            field.block(middle + x, top - lift, middle + x + 1, top - lift + thick, INK);
            field.block(middle + x, top - lift, middle + x + 1, top - lift + 1, RED);
            field.block(middle + x, top - lift + thick - 1, middle + x + 1, top - lift + thick, RED_LIT);
        }
        const beam = top + Math.max(3, Math.floor(minimum * 0.062));
        const reach = Math.floor(span * 0.26);
        field.block(middle - reach, beam, middle + reach, beam + Math.max(1, Math.floor(minimum * 0.02)), RED);
        field.block(middle - reach, beam + Math.max(1, Math.floor(minimum * 0.02)) - 1, middle + reach, beam + Math.max(1, Math.floor(minimum * 0.02)), RED_LIT);
        const plate = Math.max(4, Math.floor(span * 0.048));
        const tall = beam - top;
        field.block(middle - plate / 2, top + 1, middle + plate / 2, top + 1 + tall, INK);
        if (tall < 4) return;
        field.block(middle - 1, top + 2, middle + 2, top + 3, PLAQUE);
        field.block(middle, top + 2, middle + 1, top + tall, PLAQUE);
        field.block(middle - 1, top + Math.floor(tall * 0.65), middle + 2, top + Math.floor(tall * 0.65) + 1, PLAQUE);
    }

    // Kiefer in geschwungener Form: Stamm, fünf Äste, Kissen aus Nadeln, die im Wind rascheln
    paintPine({ pine, minimum }) {
        const { field, foliage, wind, pace, voices } = this;
        const { x: rootX, top, foot, scale } = pine;
        const tall = foot - top;
        if (scale >= 32) {
            field.disc(rootX, foot, scale * 0.115, scale * 0.025, INK);
            field.disc(rootX, foot - 1, scale * 0.105, scale * 0.018, LEAF);
        }
        const bend = (share) => -Math.sin(share * Math.PI * 2.25) * scale * (0.095 - 0.035 * share);
        for (let y = top; y <= foot; y++) {
            const share = 1 - (y - top) / tall;
            const flare = share < 0.2 ? ((0.2 - share) / 0.2) ** 1.5 * 0.075 : 0;
            const wide = Math.max(2, Math.round(scale * (0.016 + (1 - share) * 0.076 + flare + Math.sin(share * 18) * 0.006)));
            const left = Math.floor(rootX + bend(share) - wide / 2);
            field.block(left, y, left + wide, y + 1, INK);
            field.block(left, y, left + wide * 0.74, y + 1, BARK);
            if (wide < 4) continue;
            field.block(left + 1, y, left + 1 + Math.max(1, wide * 0.24), y + 1, BARK_LIT);
            if (wide >= 7 && (y + (left & 3)) % 5 === 0) field.block(left + wide * 0.44, y, left + wide * 0.44 + 1, y + 2, INK);
        }
        const spot = (pad) => [Math.floor(rootX + pad.x * scale), Math.floor(top + pad.y * tall)];
        for (const pad of PADS) {
            const [x, y] = spot(pad);
            field.disc(x, y + Math.max(1, pad.tall * scale * 0.3), Math.max(3, pad.wide * scale), Math.max(2, pad.tall * scale * 0.9), INK);
            field.disc(x, y, Math.max(2, pad.wide * scale * 0.94), Math.max(1, pad.tall * scale * 0.78), LEAF);
        }
        for (const pad of PADS) {
            const [x, y] = spot(pad);
            const end = [x - pad.x * scale * 0.1, y + 0.025 * tall];
            const knee = [rootX + pad.bendX * scale, top + pad.bendY * tall];
            this.paintBranch([rootX + bend(pad.at), foot - pad.at * tall], knee, end, pad.from * scale, pad.to * scale);
            if (scale < 48) continue;
            const side = pad.x < 0 ? -1 : 1;
            const fork = [(knee[0] + end[0]) / 2, (knee[1] + end[1]) / 2];
            const tip = [end[0] + side * Math.max(2, scale * 0.035), end[1] - scale * 0.01];
            this.paintBranch(fork, [fork[0] + side * 2, tip[1] + 1], tip, pad.to * scale, 1);
        }
        const size = Math.max(0.55, Math.min(1.15, minimum / 170));
        const rustle = 0.75 + 1.6 * pace.impulse + voices.levels[2];
        for (const { pad, x, y, radius, color, phase } of foliage) {
            const [padX, padY] = spot(pad);
            const left = padX + x * scale + Math.sin(wind * 1.6 + phase) * rustle;
            const upper = padY + y * scale + Math.cos(wind * 1.1 + phase) * 0.4 * rustle;
            field.disc(Math.round(left), Math.round(upper), Math.max(1, Math.round(radius * size)), Math.max(1, Math.round(radius * size)), color);
        }
    }

    paintBranch(from, knee, to, thickFrom, thickTo) {
        const { field } = this;
        for (let i = 0; i <= 20; i++) {
            const s = i / 20;
            const [x, y] = [0, 1].map((axis) => Math.floor((1 - s) ** 2 * from[axis] + 2 * (1 - s) * s * knee[axis] + s * s * to[axis]));
            const radius = Math.max(1, Math.round(lerp(thickFrom, thickTo, s)));
            field.disc(x, y + 1, radius, radius, INK);
            field.disc(x, y, radius, radius - 0.5, BARK);
            if (radius >= 2) field.block(x - radius / 2, y - radius + 1, x + radius * 0.6, y - radius + 2, BARK_LIT);
        }
    }

    paintPetals({ w, h }, isLanded) {
        const { field, petals } = this;
        for (const petal of petals) {
            if (!petal.isActive || petal.y >= petal.ground !== isLanded) continue;
            const [x, y] = [Math.floor(petal.x * w), Math.min(h - 2, Math.floor(petal.y * h))];
            if (isLanded) field.block(x, y + 1, x + 2, y + 2, INK);
            field.block(x, y, x + 2, y + 1, petal.color);
        }
    }
}

const RIPPLE = Float32Array.from({ length: 32 }, (_, i) => 1.5 * Math.sin(i / 32 * 2 * Math.PI));
const CLOUD_TONES = [CLOUD, CLOUD, CLOUD, CLOUD_MID, CLOUD_MID, CLOUD_MID, CLOUD_LIT, CLOUD_LIT];

function growLeaf(pad, random) {
    const angle = random() * 2 * Math.PI;
    const far = Math.sqrt(random());
    const upward = Math.sin(angle);
    const roll = random();
    let color = roll > 0.45 ? 1 : (roll > 0.15 ? 0 : 2);
    if (upward < -0.3) color = roll > 0.35 ? 2 : 1;        // oben fällt Licht auf die Nadeln
    else if (upward > 0.2) color = roll > 0.25 ? 0 : 1;
    return {
        pad, color: LEAF + color, x: Math.cos(angle) * far * pad.wide, y: (upward > 0 ? upward * 0.45 : upward) * far * pad.tall,
        radius: Math.floor(random() * 3) + 2, phase: random() * 2 * Math.PI
    };
}

// Alles, was nur von der Bildgröße abhängt. Die Wolken brauchen nur die Höhe.
function buildScenery(w, h, before) {
    const horizon = Math.min(h - 3, Math.max(2, Math.floor(h * HORIZON)));
    const minimum = Math.min(w, h);
    const middle = Math.floor(w / 2);
    const shore = Math.min(h - 2, horizon + Math.max(3, Math.floor(minimum * SHORE)));
    const split = Math.floor(horizon * SPLIT);
    const sunRadius = Math.max(3, Math.floor(minimum * 0.135));
    const span = Math.min(minimum, w * 0.8);
    const foot = Math.min(h - 1, shore + Math.floor(minimum * 0.05));
    const gate = { top: Math.max(2, Math.floor(horizon * 0.2)), foot, span, foothold: span * 0.235, post: Math.max(2, span * 0.044) };

    const [pathTop, pathBottom] = [Math.min(w * 0.16, h * 0.4), Math.min(w * 0.88, h * 1.9)];
    const ground = Math.min(h - 3, Math.floor(shore + (h - shore) * 0.68));
    const figure = w >= 84 && h >= 140 ? 1 : Math.max(0.25, Math.min(1, w / 84, h / 140));
    const scale = Math.min(minimum, w * 0.78);
    const pine = {
        x: Math.min(w - Math.max(10, Math.floor(scale * 0.2)), Math.floor(middle + Math.min(w * 0.35, h * 0.75))),
        top: Math.max(4, shore - Math.floor(minimum * 0.28)), foot: Math.min(h - 1, shore + Math.floor(minimum * 0.14)), scale
    };
    pine.foot = Math.max(pine.foot, pine.top + 1);
    const pathHere = pathTop + (ground - horizon) / (h - horizon) * (pathBottom - pathTop);
    const roam = Math.max(4, Math.min(pathHere * 0.43, Math.max(10, pine.x - middle - Math.floor(18 * figure)), w * 0.39));

    // Zwei Bergketten, die sich vor der Sonne öffnen; links in der Ferne ein Vulkan mit Schnee
    const rough = noiseField(97, 1, 5);
    const valley = Math.min(w * 0.16, sunRadius * 2.2);
    const hills = { far: new Int16Array(w), near: new Int16Array(w), snow: new Int16Array(w) };
    const cone = { x: middle - Math.min(w * 0.33, h * 0.62), wide: Math.min(h * 0.36, w * 0.28), tall: horizon * 0.44 };
    for (let x = 0; x < w; x++) {
        const out = Math.max(0, (Math.abs(x - middle) - valley) / h);
        const side = x < middle ? 0 : 31;
        const ridge = smoothstep(0, 0.6, out) * (0.2 + 0.1 * rough(x / h * 5 + side, 0) + 0.04 * rough(x / h * 17 + side, 0));
        const volcano = Math.max(0, 1 - Math.abs(x - cone.x) / cone.wide) ** 1.7 * cone.tall;
        const crater = Math.min(volcano, cone.tall * 0.8);
        hills.far[x] = Math.round(Math.max(crater, horizon * ridge * 1.25));
        hills.snow[x] = crater > horizon * ridge * 1.25 ? Math.round(cone.tall * (0.54 + 0.07 * Math.sin(x * 0.45) + 0.05 * Math.sin(x * 1.1))) : 9999;
        hills.near[x] = Math.round(horizon * smoothstep(0.02, 0.8, out) * (0.2 + 0.12 * rough(x / h * 7 + side + 11, 0) + 0.05 * rough(x / h * 23 + side, 0)));
    }
    const tall = Math.max(4, Math.floor(split * 0.62));
    const court = new ShifterField();
    court.fit(w, h);
    paintCourt(court, { w, h, horizon, shore, middle, pathTop, pathBottom, gate });
    return {
        w, h, horizon, minimum, middle, shore, split, sunRadius, gate, pathTop, pathBottom, ground, figure, pine, roam, hills, court,
        clouds: before?.split === split ? before.clouds : [
            { bank: cloudBank(tall, { cells: 5, flat: 0.42, light: 1, cover: 0.46, seed: 3 }), top: Math.floor(split * 0.05), speed: 3.1 },
            { bank: cloudBank(Math.max(4, Math.floor(split * 0.4)), { cells: 7, flat: 0.3, light: 1, cover: 0.5, seed: 3 }), top: Math.floor(split * 0.55), speed: 5.3 }
        ]
    };
}

// Steinplatten bis zum Betrachter, darauf die langen Schatten des Torii. Das Bild ändert sich nie, es
// genügt also, es einmal zu malen.
function paintCourt({ cells }, { w, h, horizon, shore, middle, pathTop, pathBottom, gate }) {
    const full = h - horizon;
    cells.fill(RASTER);
    for (let y = shore + 1; y < h; y++) {
        const deep = (y - horizon) / full;
        const out = y * w;
        const half = (pathTop + deep * (pathBottom - pathTop)) / 2;
        const along = 3.1 / deep;
        const next = 3.1 / ((y + 1 - horizon) / full);
        const slab = Math.floor(along);
        const isJoint = slab !== Math.floor(next);
        const left = Math.max(0, Math.round(middle - half));
        const right = Math.min(w, Math.round(middle + half));
        for (let x = 0; x < left; x++) if (hash(y * w + x) < 0.03) cells[out + x] = JOINT;
        for (let x = right; x < w; x++) if (hash(y * w + x) < 0.03) cells[out + x] = JOINT;
        for (let x = left; x < right; x++) {
            const lane = Math.floor((x - middle + half) / (2 * half) * 6);
            const worn = hash(slab * 37 + lane * 5) < 0.3 ? 0.13 : 0;
            cells[out + x] = isJoint || BAYER[(y & 3) * 4 + (x & 3)] < worn ? JOINT : STONE;
        }
        for (let lane = 0; lane <= 6; lane++) {
            const x = Math.round(middle + half * (lane / 3 - 1));
            if (x >= 0 && x < w) cells[out + x] = INK;
        }
        // Die Sonne steht hinter dem Tor, also fällt sein Schatten auf den Betrachter zu.
        for (const side of [-1, 1]) {
            const share = (y - horizon) / (gate.foot - horizon);
            if (y < gate.foot) continue;
            const x = middle + side * gate.foothold * share;
            const wide = gate.post * share * 0.6;
            for (let column = Math.max(left, Math.round(x - wide)); column < Math.min(right, x + wide); column++) {
                if ((column + y) & 1 || Math.abs(column - x) < wide * 0.55) cells[out + column] = cells[out + column] === STONE ? JOINT : INK;
            }
        }
    }
}
