// === js/visuals/dse/atari/enchanted-castle.js ===
// Winternacht über den Karpaten, frei nach den alten Vampirfilmen: eine Burg auf ihrem Hügel, davor im
// Schnee zwei Wanderer mit einer Laterne. Die Fenster gehören den drei Stimmen des YM2149, Beats
// schießen Raketen von den Türmen. Im Climax verfinstert sich der Mond blutrot.
//
// Burg, Berge, Hügel und Fichten stehen als fertiges Bild im Speicher, gemalt mit 16 Registern. Das
// Licht darin kommt aus der Palette: Der Timer B färbt Himmel und Schnee Zeile für Zeile, deshalb
// kann eine Rakete den ganzen Hang erleuchten, ohne dass sich ein Pixel ändert.

import {
    BAYER, ColorFade, LINE_ORDER, Pace, ShifterField, Voices, approach, clamp01, cloudBank, hash, lerp, lineColor, mix, noiseField, paintClouds, plotLine, smoothstep
} from './atari-kit.js';
import { BLACK, CREST, DEEP, DRIFT, NEEDLE, SHADE, SLATE, SNOW, buildCastle } from './castle-keep.js';

const HORIZON = 0.55;
const SUMMIT = 0.47;               // Zeile, auf der die Burg steht
const VALLEY = 0.52;               // Fuß der Berge
const FLAKES = 90;
const BURSTS = 6;
const STRIKE_PAUSE = 0.9;          // Sekunden zwischen zwei Blitzen

const AIR = 1;                     // der Himmel; darunter ein kaltes Schwarz
const AURORA = NEEDLE;             // über den Bäumen malt dasselbe Register das Polarlicht
const GOLD = 12;
const CRIMSON = 13;
const CYAN = 14;
const AMETHYST = 15;

// Farbwelt: Himmel (5), Fels (2), Schnee (4), Mauerwerk (3), Nadeln, Polarlicht oben und unten, Gold,
// Blutrot, Eisblau, Amethyst
const WORLDS = [
    [0x001, 0x001, 0x012, 0x124, 0x246, 0x012, 0x123, 0x234, 0x345, 0x567, 0x777, 0x111, 0x222, 0x334, 0x021, 0x023, 0x175, 0x751, 0x601, 0x266, 0x403],
    [0x001, 0x102, 0x203, 0x402, 0x620, 0x102, 0x213, 0x324, 0x435, 0x657, 0x776, 0x111, 0x222, 0x433, 0x011, 0x203, 0x704, 0x750, 0x700, 0x755, 0x504],
    [0x000, 0x001, 0x001, 0x012, 0x134, 0x001, 0x012, 0x123, 0x234, 0x456, 0x667, 0x011, 0x112, 0x223, 0x011, 0x011, 0x034, 0x530, 0x301, 0x145, 0x202],
    [0x001, 0x002, 0x103, 0x215, 0x436, 0x012, 0x123, 0x224, 0x345, 0x567, 0x777, 0x111, 0x222, 0x334, 0x021, 0x213, 0x437, 0x760, 0x601, 0x376, 0x505]
].map((colors) => Uint16Array.from(colors));
const [CLEAR, BLOOD, CALM, VIOLET] = [0, 1, 2, 3];
const [SKY, ROCK, WHITES, STONE, NEEDLES, LIGHTS, FLAMES] = [0, 5, 7, 11, 14, 15, 17];
const CLOUD_TONES = [DEEP, DEEP, DEEP, SLATE, SLATE, SHADE, SHADE, DRIFT];

export class AtariEnchantedCastle {
    constructor() {
        this.name = 'Atari Enchanted Castle';
        this.pace = new Pace();
        this.voices = new Voices(0.05);
        this.colors = new ColorFade(WORLDS);
        this.field = new ShifterField();
        this.still = new ShifterField();   // das fertige Bild, wo es frei ist, bleibt der Himmel stehen
        this.scenery = null;

        this.time = 0;
        this.fall = 0;                     // Weg des Schnees nach unten und zur Seite
        this.gust = 0;
        this.eclipse = 0;
        this.aurora = 0;
        this.souls = 0;
        this.bats = 0.3;
        this.bursts = Array.from({ length: BURSTS }, () => ({ age: Infinity, life: 1, level: 1, tower: 0, seed: 0, first: GOLD, second: CYAN }));
        this.nextBurst = 0;
        this.glare = new Float32Array(4);  // Licht der Raketen auf dem Schnee: Rot, Grün, Blau, Stärke
        this.strikeAge = Infinity;
        this.strikeSeed = 0;
        this.shakeAge = Infinity;          // Schnee, der von den Fichten rutscht
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        this.prepare(Math.floor(width), Math.floor(height));
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        this.loadColors(this.scenery);
        this.paintScene(state);
        field.draw(ctx, field.columns);
    }

    prepare(w, h) {
        const { field, still } = this;
        field.fit(w, h);
        if (still.fit(w, h)) this.scenery = buildScenery(still, w, h, this.scenery);
    }

    paintScene(state) {
        const { field, still, scenery: place } = this;
        const w = field.columns;
        field.cells.fill(AIR);
        this.paintStars(place);
        this.paintAurora(place);
        this.paintMoon(place);
        for (const { bank, top, speed } of place.clouds) paintClouds(field, bank, top, place.valley, this.time * speed, CLOUD_TONES, 0);
        this.paintBats(place);
        this.paintSouls(place, false);
        this.paintStrike(place);
        for (const burst of this.bursts) this.paintBurst(place, burst);
        // Das fertige Bild davor: unten ganz, oben nur, wo es den Himmel verdeckt
        const ground = Math.ceil(place.valley) * w;
        field.cells.set(still.cells.subarray(ground), ground);
        for (let i = 0; i < ground; i++) if (still.cells[i] !== still.free) field.cells[i] = still.cells[i];
        this.paintLights(place, state);
        this.paintSouls(place, true);
        this.paintSnow(place);
    }

    hit(state) {
        const { pace, bursts } = this;
        if (state === 'afterglow' || state === 'stopping') return;
        const { level, count } = pace;
        const colors = [[GOLD, CRIMSON], [CYAN, AMETHYST], [CRIMSON, GOLD], [AMETHYST, CYAN]][count & 3];
        Object.assign(bursts[this.nextBurst], { age: 0, life: [0.7, 1, 1.35][level - 1], level, tower: count % 3, seed: count * 101, first: colors[0], second: colors[1] });
        this.nextBurst = (this.nextBurst + 1) % BURSTS;
        if (level > 1) this.bats = Math.min(1, this.bats + 0.35);
        if (level < 3) return;
        this.shakeAge = 0;
        if (this.strikeAge > STRIKE_PAUSE && (pace.tension > 0.45 || state === 'climax')) {
            this.strikeAge = 0;
            this.strikeSeed = count * 37;
        }
    }

    move(state, metrics) {
        const { pace, colors } = this;
        const { dt, tension } = pace;
        this.voices.follow(metrics, dt);
        colors.follow(pace, CALM, pace.visibility);
        if (state === 'climax') colors.go(BLOOD);
        else if (state !== 'afterglow' && state !== 'stopping') colors.go(pace.count & 32 ? VIOLET : CLEAR);
        const isCalm = state === 'afterglow' || state === 'stopping';
        this.time += dt;
        this.fall += dt * (isCalm ? 0.35 : lerp(0.7, 2, tension));
        this.gust += dt * (isCalm ? 0.2 : 0.5 + 1.3 * tension + 0.5 * pace.impulse);
        const share = approach(1.1, dt);
        this.eclipse += ((state === 'climax' ? 1 : (state === 'buildup' ? 0.35 : 0)) - this.eclipse) * share;
        this.aurora += (({ playing: 0.6, buildup: 0.85, climax: 1 }[state] ?? 0.4) - this.aurora) * share;
        this.souls += ((state === 'buildup' || state === 'climax' ? 1 : 0) - this.souls) * share;
        this.bats += (lerp(0.2, 0.7, tension) - this.bats) * approach(2, dt);
        this.strikeAge += dt;
        this.shakeAge += dt;
        for (const burst of this.bursts) burst.age += dt / burst.life;
        this.lightHill(dt);
    }

    // Das Licht der hellsten Rakete fällt auf den Schnee. Farbe und Stärke gleiten, damit der Hang
    // leuchtet und nicht blitzt.
    lightHill(dt) {
        const { bursts, glare, colors: { colors } } = this;
        let [glow, strength] = [0x000, 0];
        for (const { age, level, first } of bursts) {
            const shine = smoothstep(0.16, 0.4, age) * clamp01(1.25 - age) ** 2 * level / 3;
            if (shine > strength) [glow, strength] = [colors[FLAMES + first - GOLD], shine];
        }
        const share = approach(strength > glare[3] ? 0.15 : 0.7, dt);
        [glow >> 8, (glow >> 4) & 15, glow & 15, strength].forEach((value, i) => { glare[i] += (value - glare[i]) * share; });
    }

    // Himmel und Schnee je Zeile, dazu das Licht der Raketen und Blitze
    loadColors({ h, valley, woods }) {
        const { field: { registers }, colors: { colors, light }, voices, pace, strikeAge, time } = this;
        const [red, green, blue, strength] = this.glare;
        const glow = (Math.round(red) << 8) | (Math.round(green) << 4) | Math.round(blue);
        const flash = smoothstep(0, 0.06, strikeAge) * clamp01(1 - strikeAge / 0.36) ** 2;
        const sky = colors.subarray(SKY, SKY + 5);
        const flicker = 0.82 + 0.1 * Math.sin(time * 16) + 0.08 * Math.sin(time * 7.3);
        const line = new Uint16Array(16);
        for (let i = 0; i < 3; i++) line[BASALT_FIRST + i] = colors[STONE + i];
        line[GOLD] = mix(0x000, colors[FLAMES], flicker);
        for (let i = 1; i < 4; i++) line[GOLD + i] = colors[FLAMES + i];
        for (let row = 0; row < h; row++) {
            const isAbove = row < valley;
            const near = isAbove ? 0 : (row - valley) / (h - valley);
            line[AIR] = isAbove ? mix(lineColor(sky, (row / valley) ** 1.25, row), 0x456, 0.22 * flash * light) : colors[SKY];
            line[DEEP] = colors[ROCK];
            line[SLATE] = colors[ROCK + 1];
            // Vorn liegt der Schnee ein wenig dunkler, dazu das Licht einer Rakete oder eines Blitzes.
            const dusk = clamp01((near - 0.55) * 0.7 + (LINE_ORDER[row & 3] - 0.5) * 0.16) * 0.6;
            for (let i = 0; i < 4; i++) {
                const snow = mix(colors[WHITES + i], colors[WHITES + Math.max(0, i - 1)], dusk);
                line[[SHADE, DRIFT, SNOW, CREST][i]] = mix(mix(snow, glow, 0.18 * strength), 0x777, 0.14 * flash * light);
            }
            line[NEEDLE] = row < woods
                ? lineColor(colors.subarray(LIGHTS, LIGHTS + 2), clamp01(row / woods * 1.5 - 0.2), row, light < 1 ? 1 : 0.75 + 0.25 * voices.levels[1] * (1 - 0.3 * pace.impulse))
                : colors[NEEDLES];
            registers.set(line, row * 16);
        }
    }

    paintStars({ w, valley }) {
        const { field: { cells }, voices, time } = this;
        for (let i = 0; i < 40; i++) {
            const twinkle = Math.sin(time * (1 + 2 * hash(i + 50)) + i * 1.9) + 0.4 * voices.levels[2];
            if (twinkle < -0.1) continue;
            const row = Math.floor(hash(i * 3 + 2) ** 1.3 * valley * 0.7);
            cells[row * w + Math.floor(hash(i * 3) * w)] = twinkle > 0.85 ? CREST : (i & 1 ? DRIFT : SHADE);
        }
    }

    // Polarlicht: Vorhänge, die nach oben ausfransen. Nur ein Register, den Verlauf macht die Palette.
    paintAurora({ w, h, valley, woods }) {
        const { field: { cells }, aurora, time, voices } = this;
        for (let x = 0; x < w; x += 2) {
            const place = x * 200 / h;
            const foot = valley * (0.6 + 0.09 * Math.sin(place * 0.021 + time * 0.33) + 0.05 * Math.sin(place * 0.053 - time * 0.5));
            const tall = valley * (0.34 + 0.12 * Math.sin(place * 0.034 - time * 0.27)) * (0.5 + 0.6 * aurora);
            const rays = 0.5 + 0.3 * Math.sin(place * 0.19 + time * 1.1) + 0.2 * Math.sin(place * 0.43 - time * 1.7);
            const curtain = clamp01(0.45 + 0.9 * Math.sin(place * 0.017 + time * 0.16));
            const dense = aurora * rays * curtain * (0.6 + 0.5 * voices.at(x / w));
            if (dense < 0.05) continue;
            for (let y = Math.max(0, Math.floor(foot - tall)); y < Math.min(woods, foot); y++) {
                const share = (y - foot + tall) / tall;
                const level = dense * share * (1.75 - 0.4 * share) * Math.min(1, (foot - y) * 0.25);
                if (level > BAYER[(y & 3) * 4 + (x & 3)]) cells[y * w + x] = AURORA;
                if (level > BAYER[(y & 3) * 4 + (x + 1 & 3)] && x + 1 < w) cells[y * w + x + 1] = AURORA;
            }
        }
    }

    // Vollmond mit Meeren und Hof; der Erdschatten wandert von links hinein.
    paintMoon({ w, moon: { x: middle, y: height, radius } }) {
        const { field: { cells }, eclipse, pace } = this;
        const reach = radius * (2.1 + 0.25 * pace.impulse);
        const shadow = middle - radius * 2.3 * (1 - eclipse);
        for (let y = Math.max(0, Math.floor(height - reach)); y < height + reach; y++) {
            for (let x = Math.max(0, Math.floor(middle - reach)); x < Math.min(w, middle + reach); x++) {
                const [dx, dy] = [(x + 0.5 - middle) / radius, (y + 0.5 - height) / radius];
                const far = Math.hypot(dx, dy);
                const threshold = BAYER[(y & 3) * 4 + (x & 3)];
                if (far > 1) {
                    const level = (1 - (far - 1) / (reach / radius - 1)) ** 2 * 2.2;
                    if (level > threshold) cells[y * w + x] = level - 1 > threshold ? (eclipse > 0.6 ? AMETHYST : SLATE) : DEEP;
                    continue;
                }
                const sea = Math.max(0, 1 - Math.hypot(dx + 0.15, dy + 0.3) * 2.4) + Math.max(0, 1 - Math.hypot(dx - 0.38, dy + 0.05) * 3) + Math.max(0, 1 - Math.hypot(dx + 0.25, dy - 0.4) * 2.8);
                const light = 1.9 - far ** 4 * 1.1 - sea * 2.4 + threshold - 0.5;
                const inShadow = Math.hypot(x + 0.5 - shadow, y + 0.5 - height) / radius < 1.12 + (threshold - 0.5) * 0.12;
                if (inShadow) cells[y * w + x] = light > 0.6 ? CRIMSON : AMETHYST;
                else cells[y * w + x] = light > 1 ? CREST : (light > 0 ? SNOW : DRIFT);
            }
        }
    }

    paintBats({ w, h, valley }) {
        const { field, time, bats } = this;
        const count = 2 + Math.round(5 * bats);
        for (let bat = 0; bat < count; bat++) {
            const flight = (time * (0.05 + 0.03 * hash(bat + 9)) * (1 + bats) + hash(bat)) % 1;
            const x = Math.round(w / 2 + (0.5 - flight) * Math.min(w, h * 2.4) + 9 * Math.sin(time * 2.1 + bat));
            const y = Math.round(valley * (0.2 + 0.4 * hash(bat + 20) + 0.09 * Math.sin(time * 1.6 + bat * 2)));
            const wing = [-1, 0, 1, 0][Math.floor(time * 13 + bat * 3) & 3];
            field.block(x - 1, y, x + 2, y + 1, BLACK);
            field.block(x - 1, y - 1, x, y, BLACK);
            field.block(x + 1, y - 1, x + 2, y, BLACK);
            for (const side of [-1, 1]) {
                field.block(x + side * 2, y + Math.min(0, wing), x + side * 2 + 1, y + 1 + Math.max(0, wing), BLACK);
                field.block(x + side * 3, y + wing, x + side * 3 + 1, y + wing + 1, BLACK);
                field.block(x + side * 4, y + wing * 2, x + side * 4 + 1, y + wing * 2 + 1, BLACK);
            }
        }
    }

    // Irrlichter kreisen um den Bergfried, die hintere Hälfte hinter dem Dach.
    paintSouls({ orbit }, isFront) {
        if (this.souls < 0.1) return;
        const { field, time, voices } = this;
        for (let soul = 0; soul < 6; soul++) {
            const angle = time * 2.6 + soul * Math.PI / 3;
            if (Math.sin(angle) >= 0 !== isFront) continue;
            const wide = orbit.wide * this.souls * (1 + 0.3 * voices.levels[soul % 3]);
            for (let tail = 3; tail >= 0; tail--) {
                const at = angle - tail * 0.16;
                const x = Math.round(orbit.x + Math.cos(at) * wide);
                const y = Math.round(orbit.y + Math.sin(at) * wide * 0.3);
                field.block(x, y, x + 1, y + (tail < 2 ? 2 : 1), tail === 0 ? CREST : (soul & 1 ? CYAN : CRIMSON));
            }
        }
    }

    // Ein Blitz behält seine Bahn, solange er steht, und verlischt.
    paintStrike({ tips }) {
        const { field, strikeAge, strikeSeed } = this;
        if (strikeAge > 0.3) return;
        const [toX, toY] = tips[strikeSeed % 3];
        const fromX = toX + (hash(strikeSeed) - 0.5) * field.rows * 0.5;
        const steps = 9;
        const point = (step, spread, seed) => [
            lerp(fromX, toX, step / steps) + (step === steps ? 0 : (hash(seed + step) - 0.5) * spread), Math.max(0, toY * step / steps)
        ];
        for (let step = 0; step < steps; step++) {
            const [a, b] = [point(step, 16, strikeSeed), point(step + 1, 16, strikeSeed)];
            if (strikeAge < 0.16) for (const side of [-1, 1]) plotLine(field, a[0] + side, a[1], b[0] + side, b[1], CYAN);
            plotLine(field, ...a, ...b, strikeAge < 0.2 ? CREST : CYAN);
            if (step !== 3 && step !== 5) continue;
            // Seitenast
            let [x, y] = b;
            for (let twig = 0; twig < 3; twig++) {
                const next = [x + (step === 3 ? -1 : 1) * (4 + 5 * hash(strikeSeed + twig * 7)), y + 4 + 4 * hash(strikeSeed + twig * 5)];
                plotLine(field, x, y, ...next, CYAN);
                [x, y] = next;
            }
        }
    }

    // Leichte Schläge streuen Funken um eine Turmspitze, mittlere schicken eine Rakete, harte zwei Ringe.
    paintBurst({ w, h, tips }, { age, level, tower, seed, first, second }) {
        if (age >= 1) return;
        const { field } = this;
        const [fromX, fromY] = tips[tower];
        const middle = level === 1 ? [fromX, fromY] : [w / 2 + [0, -0.42, 0.48][tower] * Math.min(w / 2, h) * (0.8 + 0.4 * hash(seed)), h * (0.08 + 0.12 * hash(seed + 1))];
        if (level > 1 && age < 0.18) {
            const share = age / 0.18;
            for (let i = 0; i < 6; i++) {
                const at = Math.max(0, share - i * 0.06);
                const [x, y] = [lerp(fromX, middle[0], at), lerp(fromY, middle[1], 1 - (1 - at) ** 1.6)].map(Math.round);
                field.block(x, y, x + 1, y + 2, i === 0 ? CREST : first);
            }
            return;
        }
        const share = level > 1 ? (age - 0.18) / 0.82 : age;
        const open = 1 - Math.exp(-3.4 * share);
        const sparks = [12, 34, 58][level - 1];
        const reach = Math.min(w, h) * [0.07, 0.17, 0.25][level - 1];
        for (let i = 0; i < sparks; i++) {
            if (share > 0.45 && hash(seed + i * 5) < (share - 0.45) * 1.7) continue;
            const isInner = level === 3 && i & 1;
            const angle = (i + 0.9 * hash(seed + i * 11)) / sparks * 2 * Math.PI;
            const far = reach * (isInner ? 0.35 + 0.25 * hash(seed + i) : 0.68 + 0.4 * hash(seed + i)) * open;
            const drop = h * 0.09 * share * share * level / 2;
            const x = Math.round(middle[0] + Math.cos(angle) * far);
            const y = Math.round(middle[1] + Math.sin(angle) * far * 0.92 + drop);
            const color = share < 0.16 ? CREST : (isInner ? second : (share > 0.6 && i % 3 === 0 ? second : first));
            field.block(x, y, x + 1, y + 1, color);
            if (level === 1 || share < 0.1) continue;
            // Schweif zur Mitte hin
            for (let tail = 1; tail < 4; tail++) {
                const back = 1 - tail * 0.07;
                const [tailX, tailY] = [Math.round(middle[0] + Math.cos(angle) * far * back), Math.round(middle[1] + Math.sin(angle) * far * 0.92 * back + drop * (1 - tail * 0.16))];
                if (hash(seed + i * 3 + tail) > share * 0.9) field.block(tailX, tailY, tailX + 1, tailY + 1, isInner ? second : first);
            }
        }
    }

    // Fenster, Fackel, Rauch und die Laterne der Wanderer
    paintLights({ castle, walker }, state) {
        const { field, voices, pace, time } = this;
        const isCalm = state === 'afterglow' || state === 'stopping';
        const [low, middle, high] = voices.levels;
        const shine = {
            keep: low > 0.55 ? CRIMSON : GOLD,
            hall: state === 'climax' || low > 0.7 ? GOLD : BLACK,
            west: high > 0.4 ? CYAN : BLACK,
            attic: middle > 0.25 ? GOLD : CRIMSON,
            round: middle > 0.6 ? CRIMSON : GOLD,
            east: high > 0.65 || state === 'climax' ? CRIMSON : BLACK
        };
        for (const { x, y, width, height, kind } of castle.windows) {
            const register = isCalm && kind !== 'round' ? BLACK : shine[kind];
            if (register === BLACK) continue;
            field.block(x, y, x + width, y + height, register);
            if (width >= 3) field.block(x, y, x + 1, y + 1, BLACK);
            if (width >= 3) field.block(x + width - 1, y, x + width, y + 1, BLACK);
            if (width >= 3 && height >= 5) field.block(x, y + Math.floor(height * 0.45), x + width, y + Math.floor(height * 0.45) + 1, BLACK);
            if (width >= 5) field.block(x + (width >> 1), y, x + (width >> 1) + 1, y + height, BLACK);
        }
        const { gate, smoke } = castle;
        field.block(gate.torch[0], gate.torch[1], gate.torch[0] + 1, gate.torch[1] + 2, GOLD);
        this.glow(gate.torch[0], gate.torch[1] + 2, 4 + 3 * low, 3 + 2 * low, 0.35 + 0.3 * low);
        if (!isCalm) this.glow(gate.x, gate.y, gate.width * 0.9 + 4 * low, 3 + 3 * low, 0.5 + 0.4 * low);
        for (let puff = 0; puff < 9; puff++) {
            const age = (time * 0.3 + puff / 9) % 1;
            const x = Math.round(smoke[0] + age * 15 + Math.sin(age * 6 + time) * 2);
            const y = Math.round(smoke[1] - age * 13);
            if (age < 0.95 - 0.3 * hash(puff)) field.block(x, y, x + (age > 0.4 ? 2 : 1), y + 1, age > 0.55 ? SLATE : SHADE);
        }
        if (!walker) return;
        const swing = Math.round(Math.sin(time * 2.2) * 0.8);
        this.glow(walker.x + swing, walker.foot, 8 + 2 * pace.impulse, 3, 0.6);
        field.block(walker.x + swing, walker.y, walker.x + swing + 1, walker.y + 2, pace.impulse > 0.5 ? CREST : GOLD);
    }

    // Warmer Schein auf Schnee und Stein, als Dither
    glow(x, y, wide, tall, strength) {
        const { cells, columns, rows } = this.field;
        for (let row = Math.max(0, Math.ceil(y - tall)); row < Math.min(rows, y + tall); row++) {
            for (let column = Math.max(0, Math.ceil(x - wide)); column < Math.min(columns, x + wide); column++) {
                const near = 1 - Math.hypot((column - x) / wide, (row - y) / tall);
                if (near * strength > BAYER[(row & 3) * 4 + (column & 3)] && cells[row * columns + column] !== BLACK) cells[row * columns + column] = GOLD;
            }
        }
    }

    paintSnow({ w, h, trees }) {
        const { field, fall, gust, shakeAge, pace } = this;
        const flakes = Math.round(FLAKES * (0.45 + 0.55 * pace.tension) * Math.min(3, Math.max(1, w / h / 1.8)));
        for (let i = 0; i < flakes; i++) {
            const layer = i % 3;
            const drop = fall * (0.045 + 0.03 * layer + 0.02 * hash(i + 300));
            const drift = gust * (0.05 + 0.03 * layer) * h / w + 0.01 * Math.sin(fall * (1 + hash(i + 200)) + i);
            const x = Math.floor(((hash(i * 2 + 100) + drift) % 1 + 1) % 1 * w);
            const y = Math.floor((hash(i * 2 + 101) + drop) % 1 * h);
            field.block(x, y, x + (layer === 2 && i % 2 === 0 ? 2 : 1), y + 1, [DRIFT, SNOW, CREST][layer]);
        }
        // Harte Schläge schütteln den Schnee von den Fichten.
        if (shakeAge > 0.9) return;
        for (const { x, foot, tall } of trees) {
            for (let i = 0; i < 14; i++) {
                const from = foot - tall * (0.2 + 0.65 * hash(x + i * 3));
                const half = (from - foot + tall) * 0.32;
                const flakeX = Math.round(x + (hash(x + i * 7) * 2 - 1) * half + gust * 0.2);
                const flakeY = Math.round(from + shakeAge * shakeAge * h * 0.55 + shakeAge * 8);
                if (flakeY < foot && hash(x + i) > shakeAge) field.block(flakeX, flakeY, flakeX + 1, flakeY + 1, i & 1 ? CREST : SNOW);
            }
        }
    }
}

const BASALT_FIRST = 6;

// Malt alles, was stillsteht, und merkt sich die Stellen, an denen sich etwas bewegt. Die Wolken hängen
// nur von der Höhe ab und überleben einen Wechsel der Breite.
function buildScenery(still, w, h, before) {
    const horizon = Math.max(2, Math.floor(h * HORIZON));
    const valley = Math.max(2, Math.min(horizon - 2, Math.floor(h * VALLEY)));
    const base = Math.max(4, Math.min(horizon - 5, Math.floor(h * SUMMIT)));
    const minimum = Math.min(w, h);
    const isNarrow = w < h * 0.85;
    const { cells } = still;
    const plot = (x, y, register) => {
        if (x >= 0 && x < w && y >= 0 && y < h) cells[y * w + x] = register;
    };
    cells.fill(still.free);
    paintMountains(plot, w, h, valley);

    const castleWide = Math.max(24, Math.min(Math.floor(w * (isNarrow ? 0.84 : 0.56)), Math.floor(minimum * 0.95)));
    const path = (y) => {
        const share = (y - base) / (h - base);
        return { x: w / 2 - castleWide * 0.09 + Math.sin(share * 5.2) * h * 0.14 * share ** 0.8 + share * h * 0.06, half: 1 + 8 * share };
    };
    paintSnowfields(plot, w, h, valley, base, castleWide, path);
    paintWoods(plot, w, h, valley);
    const castle = buildCastle(still, w, h, base);
    const walker = minimum >= 100 ? paintPath(still, h, base, path) : null;

    const trees = [];
    const room = h - horizon - 2;
    const tree = (x, share) => {
        const spot = { x: Math.floor(x), foot: h - 1, tall: Math.max(8, Math.floor(room * share)) };
        paintSpruce(plot, spot);
        trees.push(spot);
    };
    // Auf breiten Bühnen stehen die Fichten am Rand des Hügels, nicht am Rand des Bildes.
    const reach = Math.min(w / 2, h * 0.92);
    if (!isNarrow) tree(w / 2 - reach * 0.93, 0.54);
    tree(w / 2 - reach * (isNarrow ? 0.78 : 0.6), 0.9);
    tree(w / 2 + reach * (isNarrow ? 0.78 : 0.62), 0.97);
    if (!isNarrow) tree(w / 2 + reach * 0.92, 0.62);
    for (let x = w / 2 + reach * 1.15, i = 0; x < w; x += h * (0.17 + 0.16 * hash(i)), i++) {
        tree(x, 0.4 + 0.5 * hash(i + 60));
        tree(w - x, 0.4 + 0.5 * hash(i + 90));
    }

    const radius = Math.max(4, minimum * 0.085);
    return {
        w, h, valley, castle, walker, trees, tips: castle.tips, orbit: castle.orbit,
        woods: Math.floor(h * 0.37),
        moon: { x: Math.round(w / 2 - Math.min(w * 0.36, h * 0.66)), y: Math.round(Math.max(radius + 2, valley * 0.24)), radius },
        clouds: before?.valley === valley ? before.clouds : [
            { bank: cloudBank(Math.max(4, Math.floor(valley * 0.26)), { cells: 9, flat: 0.2, light: -1, cover: 0.5, seed: 4 }), top: Math.floor(valley * 0.03), speed: 3.4 },
            { bank: cloudBank(Math.max(4, Math.floor(valley * 0.2)), { cells: 8, flat: 0.18, light: -1, cover: 0.47, seed: 7 }), top: Math.floor(valley * 0.45), speed: 5.8 }
        ]
    };
}

// Zwei Ketten. Jede Flanke übernimmt die Neigung des Kamms schräg über ihr, so entstehen Grate.
function paintMountains(plot, w, h, valley) {
    const noise = noiseField(251, 1, 77);
    const ranges = [
        { tall: 0.62, rough: 3.1, seed: 0, tones: [SHADE, SLATE, DEEP], snow: 0.42 },
        { tall: 0.36, rough: 4.7, seed: 90, tones: [SNOW, DRIFT, SHADE], snow: 0.7 }
    ];
    for (const { tall, rough, seed, tones, snow } of ranges) {
        const crest = (x) => {
            const place = x / h * rough + seed;
            const peaks = (fine) => 1 - Math.abs(noise(place * fine, 0) * 2 - 1);
            const side = smoothstep(0.1, 0.75, Math.abs(x - w / 2) / h);
            return valley * tall * (0.3 + 0.7 * side) * (0.55 * peaks(1) + 0.28 * peaks(2.3) + 0.12 * peaks(5.1) + 0.05 * peaks(13));
        };
        const heights = Float32Array.from({ length: w + 64 }, (_, i) => crest(i - 32));
        for (let x = 0; x < w; x++) {
            const top = valley - heights[x + 32];
            for (let y = Math.max(0, Math.round(top)); y < valley; y++) {
                const deep = y - top;
                const from = Math.max(1, Math.min(w + 62, Math.round(x + 32 - deep * 0.55)));
                const slope = heights[from + 1] - heights[from - 1];
                const threshold = BAYER[(y & 3) * 4 + (x & 3)];
                const isLit = slope + (threshold - 0.5) * 0.5 > 0;
                const isSnowy = deep < heights[x + 32] * snow + (threshold - 0.5) * 9;
                plot(x, y, isLit ? tones[isSnowy ? 0 : 1] : tones[isSnowy && slope > -0.7 ? 1 : 2]);
            }
        }
    }
}

// Talwiesen und der Burghügel, Schnee in fünf Tönen
function paintSnowfields(plot, w, h, valley, base, castleWide, path) {
    const drifts = noiseField(83, 61, 5);
    const tones = [CREST, SNOW, DRIFT, SHADE, SLATE];
    for (let y = Math.min(valley, base - 2); y < h; y++) {
        const share = Math.max(0, (y - base + 2) / (h - base));
        const spread = castleWide / 2 + 4 + share ** 0.72 * Math.min(w * 0.6, h * 1.05);
        const { x: pathX, half } = path(y);
        const near = Math.max(0, (y - valley) / (h - valley));
        for (let x = 0; x < w; x++) {
            const across = (x - w / 2) / spread;
            const drift = drifts(x / 34, y / 9) - 0.5;
            let level;
            if (Math.abs(across) <= 1) {
                level = 3.4 * smoothstep(-0.55, 1.05, across) + 0.9 * smoothstep(-0.7, -1, across) + drift * 0.9;
                // Die Burg wirft ihren Schatten den Hang hinab.
                const skew = (x - (y - base) * 1.9 - w / 2) / castleWide;
                if (y > base && skew > -0.2 && skew < 0.5) level += 1.1 * clamp01(1 - (y - base) / (h * 0.16));
            } else {
                if (y < valley) continue;
                level = (across < 0 ? 1.5 : 2.8) + drift * 1.4 - 0.7 * (1 - near) + 0.9 * clamp01(1 - (Math.abs(across) - 1) * 9);
            }
            // Getretener Schnee: rechts dunkler, links ein heller Rand
            const off = (x - pathX) / half;
            if (y > base && Math.abs(off) < 1.25) level += Math.abs(off) < 0.85 ? 0.9 + 0.5 * off : (off < 0 ? -0.9 : 0.5);
            plot(x, y, tones[Math.max(0, Math.min(4, Math.floor(level + BAYER[(y & 3) * 4 + (x & 3)])))]);
        }
    }
}

// Waldstreifen am Fuß der Berge und einzelne Fichten im Tal
function paintWoods(plot, w, h, valley) {
    for (let x = 0, i = 0; x < w; x += 2 + Math.floor(hash(i) * 4), i++) {
        const out = Math.abs(x - w / 2) / h;
        if (out < 0.42) continue;
        const deep = hash(i + 400) ** 2;
        const foot = Math.floor(valley + 1 + deep * h * 0.13);
        if (deep > 0.35 && out < 0.62) continue;
        paintSpruce(plot, { x, foot, tall: Math.floor(h * (0.03 + 0.05 * deep + 0.02 * hash(i + 500))) });
    }
}

// Fichte aus überlappenden Astkränzen: oben Schnee, darunter Nadeln, rechts im Schatten
function paintSpruce(plot, { x, foot, tall }) {
    if (tall < 20) {
        // In der Ferne genügt eine dunkle Spitze mit Schnee auf der Mondseite.
        for (let row = 0; row < tall; row++) {
            const half = Math.floor((row / tall) * tall * 0.27 + (row & 1) * 0.8);
            for (let i = -half; i <= half; i++) plot(x + i, foot - tall + row, i < 0 && (row & 3) === 1 ? SNOW : (i <= 0 ? NEEDLE : BLACK));
        }
        plot(x, foot - tall, SNOW);
        return;
    }
    const tiers = Math.max(3, Math.min(9, Math.round(tall / 9)));
    for (let row = 0; row < tall * 0.12; row++) for (let i = -1; i <= tall / 60; i++) plot(x + i, foot - row, BLACK);
    for (let i = 0; i < tall * 0.45; i++) plot(x + i, foot, SHADE);
    for (let row = 0; row < tall * 0.92; row++) {
        const share = row / tall;
        const place = share * tiers;
        const tier = Math.floor(place);
        const inside = place - tier;
        const half = tall * 0.3 * (0.12 + share * 0.95) * (0.55 + 0.45 * inside) + 0.4;
        const y = foot - tall + row;
        const edge = Math.round(half + (hash(x + row * 3) - 0.5) * 1.6);
        const other = Math.round(half + (hash(x + row * 3 + 1) - 0.5) * 1.6);
        for (let i = -edge; i <= other; i++) {
            const side = i / (half + 1);                     // -1 links im Mondlicht, 1 rechts
            const threshold = BAYER[(y & 3) * 4 + (x + i & 3)];
            // Schnee liegt oben auf jedem Kranz und hängt in Zungen über den Ast.
            const cover = 0.56 + 0.22 * Math.sin(i * 1.7 + tier * 2.3) - Math.abs(side) * 0.16 + (threshold - 0.5) * 0.2;
            if (inside < cover) plot(x + i, y, side < -0.15 ? CREST : (side < 0.3 + (threshold - 0.5) * 0.4 ? SNOW : (side < 0.7 ? DRIFT : SHADE)));
            else plot(x + i, y, side < 0.15 + (threshold - 0.5) * 0.5 ? NEEDLE : BLACK);
        }
    }
    for (let row = 0; row < 3; row++) plot(x, foot - tall - row, row === 0 ? SNOW : CREST);
}

// Zaun, Fußspuren und zwei Wanderer auf dem Weg zum Tor
function paintPath(still, h, base, path) {
    const posts = [0.26, 0.34, 0.43, 0.53, 0.64, 0.77, 0.92].map((share) => {
        const y = Math.round(base + share * (h - base));
        const { x, half } = path(y);
        return { x: Math.round(x - half * 1.5 - 2), y, tall: Math.round(3 + 9 * share) };
    });
    posts.forEach(({ x, y, tall }, i) => {
        const next = posts[i + 1];
        for (const rail of next ? [0.35, 0.8] : []) {
            plotLine(still, x, y - tall * rail, next.x, next.y - next.tall * rail, BLACK);
            if (rail > 0.5) plotLine(still, x, y - tall * rail - 1, next.x, next.y - next.tall * rail - 1, SNOW);
        }
    });
    for (const { x, y, tall } of posts) {
        still.block(x, y - tall, x + 1 + (tall > 7), y + 1, BLACK);
        still.block(x, y - tall - 1, x + 1 + (tall > 7), y - tall, CREST);
        still.block(x + 1, y, x + 3 + tall / 3, y + 1, SHADE);
    }
    for (let i = 0; i < 26; i++) {
        const y = Math.round(lerp(base + (h - base) * 0.56, h - 2, (i / 26) ** 0.9));
        const { x, half } = path(y);
        const step = Math.round(x + (i & 1 ? 0.28 : -0.28) * half);
        still.block(step, y, step + 2, y + 1, SLATE);
    }
    const figure = (share, tall) => {
        const y = Math.round(base + share * (h - base));
        const x = Math.round(path(y).x);
        for (let i = 0; i < tall * 1.3; i++) still.block(x + 1 + i, y + Math.round(i * 0.3), x + 3 + i, y + Math.round(i * 0.3) + 1, SLATE);
        still.block(x - 1, y - tall * 0.35, x, y + 1, BLACK);
        still.block(x + 1, y - tall * 0.35, x + 2, y, BLACK);
        for (let row = 0; row < tall * 0.5; row++) still.block(x - 1 - row / tall * 1.6, y - tall * 0.8 + row, x + 2 + row / tall * 2.4, y - tall * 0.8 + row + 1, BLACK);
        still.block(x - 1, y - tall * 0.62, x, y - tall * 0.35, SLATE);    // Mondlicht auf dem Mantel
        still.block(x - 0.4, y - tall, x + 2, y - tall * 0.78, BLACK);
        still.block(x - 1, y - tall * 0.86, x + 3, y - tall * 0.86 + 1, BLACK); // Hutkrempe
        still.block(x - 4, y - tall * 0.6, x - 1, y - tall * 0.6 + 1, BLACK);
        return { x: x - 4, y: Math.round(y - tall * 0.6) + 1, foot: y };
    };
    figure(0.34, 7);
    return figure(0.54, 12);
}
