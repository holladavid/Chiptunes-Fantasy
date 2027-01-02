// === js/visuals/dse/amiga/retro-sunset.js ===
// Sonnenuntergang am Meer. Den Himmel mischt der Copper Zeile für Zeile aus 4096 Farben, Wolken und
// Berge sind Playfields mit eigenem Tempo. Das Wasser ist kein gemaltes Wasser: Es liest die Zeilen
// über dem Horizont rückwärts, wie mit negativem Modulo, und verschiebt sie im Takt der Wellen.
// Alles, was am Himmel geschieht, spiegelt sich also von selbst.
//
// Die Spannung hebt die Sonne. Im Afterglow sinkt sie ins Meer, und die blaue Stunde kommt.

import {
    BAYER, Bob, CLOUD_STEPS, CLOUD_WIDTH, ColorFade, Mirror, OcsField, Pace, Voices,
    approach, clamp01, cloudBank, copperColor, hash, lerp, mix, noiseField, paintClouds, ramp, smoothstep
} from './amiga-kit.js';

const HORIZON = 0.55;
export const SUN_STEPS = 16;
const GLOW_STEPS = 12;

// Aufbau einer Farbwelt
export const SKY = 0;                          // sechs Farben von oben nach unten
export const SUN = 6;                          // Sonnenscheibe von unten nach oben
export const FAR_CLOUDS = SUN + SUN_STEPS;     // Schatten bis Licht
export const NEAR_CLOUDS = FAR_CLOUDS + CLOUD_STEPS;
export const HILLS = NEAR_CLOUDS + CLOUD_STEPS; // drei Ketten von fern nach nah
export const GLOW = HILLS + 3;
export const RIM = GLOW + 1;                   // Sonnenlicht auf Kämmen und Wellen
export const WATER = RIM + 1;

const world = ({ sky, sun, far, near, hills, glow, rim, water }) => Uint16Array.from([
    ...sky, ...ramp(sun, SUN_STEPS), ...ramp(far, CLOUD_STEPS), ...ramp(near, CLOUD_STEPS), ...hills, glow, rim, water
]);
const WORLDS = [
    world({
        sky: [0x104, 0x518, 0xb28, 0xf64, 0xfa4, 0xfe8], sun: [0xf52, 0xf93, 0xfd6, 0xffd], glow: 0xfe9,
        far: [0x927, 0xe57, 0xfa8, 0xfdb], near: [0x414, 0x936, 0xf74, 0xfc9], hills: [0xb46, 0x725, 0x314], rim: 0xfd9, water: 0x215
    }),
    world({
        sky: [0x013, 0x038, 0x27a, 0x8ab, 0xeb8, 0xfda], sun: [0xf73, 0xfa5, 0xfd8, 0xffe], glow: 0xffc,
        far: [0x468, 0x9ab, 0xecb, 0xffd], near: [0x235, 0x569, 0xc9a, 0xfdb], hills: [0x79a, 0x457, 0x223], rim: 0xffc, water: 0x025
    }),
    world({
        sky: [0x204, 0x419, 0x94c, 0xe6b, 0xf99, 0xfcb], sun: [0xe37, 0xf69, 0xfab, 0xfee], glow: 0xfcc,
        far: [0x63a, 0xb6c, 0xf9c, 0xfcd], near: [0x317, 0x72a, 0xd6a, 0xfac], hills: [0xa4a, 0x627, 0x314], rim: 0xfbd, water: 0x217
    }),
    world({
        sky: [0x001, 0x002, 0x014, 0x137, 0x35a, 0x86a], sun: [0x725, 0xa46, 0xd78, 0xfab], glow: 0xa7a,
        far: [0x024, 0x136, 0x349, 0x66b], near: [0x012, 0x024, 0x136, 0x358], hills: [0x248, 0x136, 0x013], rim: 0xadf, water: 0x012
    })
];
const NIGHT = 3;

// Höhe der Sonnenmitte über dem Horizont, in Sonnenradien
const SUN_HEIGHT = { starting: -0.1, playing: 0.25, buildup: 0.6, climax: 1, afterglow: -1.5, stopping: -0.6 };
const FIELD_WIDTH = CLOUD_WIDTH;        // Wolken und Berge wiederholen sich gleich oft

export const BOAT = new Bob([
    '......1.......',
    '.....11.......',
    '.....111......',
    '....1111......',
    '....11111.....',
    '...111111.....',
    '...1111111....',
    '..11111111....',
    '......1.......',
    '.111111111111.',
    '..1111111111..'
]);
export const GULLS = [
    new Bob(['1.......1', '.1.....1.', '..11.11..', '....1....']),
    new Bob(['..11.11..', '.1..1..1.', '1.......1'])
];
export const DOLPHIN = [
    new Bob(['.........11.', '......11111.', '....111111..', '...111111...', '..111111....', '.11111......', '.1111.......', '11.1........', '1...........']),
    new Bob(['.......1.......', '.....1111111...', '1..11111111111.', '11111111111.111', '11.......1.....']),
    new Bob(['1...........', '11.1........', '.1111.......', '.11111......', '..111111....', '...111111...', '....111111..', '......11111.', '.........11.'])
];

export class AmigaRetroSunset {
    constructor() {
        this.name = 'Amiga Retro Sunset';
        this.pace = new Pace();
        this.voices = new Voices(0.12);
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.time = 0;
        this.waveTime = 0;
        this.night = 0;
        this.sunHeight = -0.6;
        this.waveAge = Infinity;     // Lichtstreifen, den ein Beat übers Wasser schickt
        this.waveStrength = 0;
        this.jumpAge = Infinity;     // Sprung des Delfins
        this.jumpPlace = 0.7;
        this.scenery = null;
        this.mirror = new Mirror(0.86, 0.3);
        this.glowLine = new Uint16Array(GLOW_STEPS + 1);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.max(1, Math.floor(h * HORIZON)));
        this.field.fit(w, h);
        if (this.scenery?.horizon !== horizon || this.scenery.width !== w) this.scenery = buildScenery(w, horizon);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);

        const radius = Math.max(3, Math.min(w, h) * (0.21 + 0.012 * pace.impulse));
        const sun = { x: w * 0.5, y: horizon - this.sunHeight * radius, radius };
        this.paintSky(w, horizon, sun);
        this.paintStars(w, horizon);
        this.paintSun(w, horizon, sun);
        this.paintSkyClouds(horizon);
        this.paintHills(w, horizon, sun);
        this.paintLife(w, h, horizon);
        this.paintWater(w, h, horizon, sun);
        this.field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.waveAge = 0;
        this.waveStrength = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 16 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
        if (pace.count % 8 === 4 && this.jumpAge > 2) {
            this.jumpAge = 0;
            this.jumpPlace = pace.count & 8 ? 0.24 : 0.7;
        }
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt } = pace;
        const isCalm = state === 'afterglow' || state === 'stopping';
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.time += dt * (isCalm ? 0.5 : 1);
        this.waveTime += dt * (isCalm ? 0.6 : lerp(0.9, 1.9, pace.tension)) * (1 + 0.7 * pace.impulse);
        this.waveAge += dt;
        this.jumpAge += dt;
        this.night += ((state === 'afterglow' ? 1 : 0) - this.night) * approach(1, dt);
        this.sunHeight += ((SUN_HEIGHT[state] ?? 0.25) - this.sunHeight) * approach(isCalm ? 1 : 1.2, dt);
    }

    paintSky(w, horizon, sun) {
        const { field: { cells }, colors: { colors }, glowLine, night, pace } = this;
        const stops = colors.subarray(SKY, SKY + 6);
        const reach = sun.radius * (2.7 + 0.5 * pace.tension + 0.35 * pace.impulse);
        const strength = 0.85 * (1 - 0.6 * night) * smoothstep(-1.7, -0.1, this.sunHeight);
        const half = Math.ceil(w / 2);
        for (let y = 0; y < horizon; y++) {
            const out = y * w;
            const color = copperColor(stops, y / horizon, y);
            cells.fill(color, out, out + w);
            const dy = y + 0.5 - sun.y;
            const span = reach * reach - dy * dy;
            if (span <= 0 || strength < 0.03) continue;
            // Der Hof: Register zwischen Himmel und Sonnenlicht, gemischt mit geordnetem Dither.
            for (let step = 0; step <= GLOW_STEPS; step++) glowLine[step] = mix(color, colors[GLOW], step / GLOW_STEPS * strength);
            const pattern = (y & 3) * 4;
            for (let x = Math.max(0, Math.floor(half - Math.sqrt(span))); x < half; x += 2) {
                const dx = half - x;
                const near = 1 - Math.sqrt(dx * dx + dy * dy) / reach;
                if (near <= 0) continue;
                const level = near * near * 1.35 * GLOW_STEPS;
                const step = Math.min(GLOW_STEPS, (level + BAYER[pattern + (x >> 1 & 3)]) | 0);
                if (step === 0) continue;
                const right = w - 1 - x;
                cells[out + x] = glowLine[step];
                cells[out + x + 1] = glowLine[step];
                cells[out + right] = glowLine[step];
                cells[out + right - 1] = glowLine[step];
            }
        }
    }

    paintStars(w, horizon) {
        if (this.night < 0.4) return;
        const { field: { cells }, colors: { light } } = this;
        for (let i = 0; i < 46; i++) {
            if (hash(i + 7) > (this.night - 0.35) * 1.7) continue;
            const row = Math.floor(hash(i * 3 + 1) ** 1.4 * horizon * 0.62);
            const twinkle = Math.sin(this.time * (1.2 + 3 * hash(i + 40)) + i * 2.1);
            const at = row * w + Math.floor(hash(i * 3) * w);
            cells[at] = mix(cells[at], 0xeff, (0.55 + 0.35 * twinkle) * light);
        }
    }

    paintSun(w, horizon, sun) {
        const { field: { cells }, colors: { colors }, time } = this;
        const { x, y: middle, radius } = sun;
        for (let y = Math.max(0, Math.ceil(middle - radius)); y < Math.min(horizon, middle + radius); y++) {
            const dy = y + 0.5 - middle;
            const inside = radius * radius - dy * dy;
            if (inside <= 0) continue;
            // Über dem Wasser flimmert die Luft.
            const heat = Math.max(0, 1 - (horizon - y) / (radius * 0.55));
            const shift = Math.round(heat * 2.4 * Math.sin(y * 0.9 + time * 7));
            const half = Math.sqrt(inside) - heat * 1.5 * (0.5 + 0.5 * Math.sin(y * 1.7 - time * 5));
            const color = copperColor(colors.subarray(SUN, SUN + SUN_STEPS), 0.5 - dy / (2 * radius), y);
            const out = y * w;
            cells.fill(color, out + Math.max(0, Math.round(x - half) + shift), out + Math.min(w, Math.round(x + half) + shift));
        }
    }

    paintSkyClouds(horizon) {
        const { field, colors: { colors }, scenery, time } = this;
        scenery.clouds.forEach((bank, layer) => {
            const scroll = Math.floor(time * (layer === 0 ? 4 : 9)) + layer * 170;
            paintClouds(field, bank, bank.top, horizon, scroll, colors, layer === 0 ? FAR_CLOUDS : NEAR_CLOUDS);
        });
    }

    paintHills(w, horizon, sun) {
        const { field: { cells }, colors: { colors }, scenery, time, night } = this;
        scenery.hills.forEach((heights, layer) => {
            const body = colors[HILLS + layer];
            // Nach unten hin versinken die fernen Ketten im Dunst.
            const haze = [0, 1, 2, 3].map((step) => mix(body, colors[SKY + 5], step / 3 * [0.55, 0.35, 0][layer]));
            const scroll = Math.floor(time * [1.2, 2.6, 5][layer]);
            for (let x = 0; x < w; x++) {
                const at = (x + scroll) & (FIELD_WIDTH - 1);
                const tall = heights[at];
                if (tall < 1) continue;
                const top = horizon - tall;
                const lit = heights[(at + (x < sun.x ? 1 : FIELD_WIDTH - 1)) & (FIELD_WIDTH - 1)] <= tall
                    ? clamp01(1.15 - Math.abs(x - sun.x) / (w * 0.42)) * (1 - 0.75 * night) : 0;
                for (let y = Math.max(0, top); y < horizon; y++) {
                    const level = (y - top) / tall * 3;
                    cells[y * w + x] = haze[Math.min(3, (level + BAYER[(y & 3) * 4 + (x & 3)]) | 0)];
                }
                if (top >= 0 && lit > 0.12) cells[top * w + x] = mix(body, colors[RIM], lit * 0.8);
            }
        });
    }

    paintLife(w, h, horizon) {
        const { field, colors: { colors }, time, night, jumpAge } = this;
        const size = Math.max(1, Math.min(w, h) / 200);
        const dark = [0, mix(colors[HILLS + 2], 0x000, 0.45)];
        const above = { cells: field.cells, columns: w, rows: horizon };
        const course = (time * 3.2 + w * 0.12) % (w + 60) - 30;
        BOAT.paint(above, course, horizon, dark, size * 1.6);
        if (night < 0.5) {
            for (let i = 0; i < 5; i++) {
                const path = (time * (11 + i) + i * 21) % (w + 220) - 60;
                const y = horizon * (0.27 + 0.05 * (i % 3)) + 5 * Math.sin(time * 0.8 + i);
                GULLS[Math.sin(time * (6 + i * 0.7) + i * 2) > 0 ? 0 : 1].paint(above, path + i * 9, y, dark, size * (i < 2 ? 1 : 0.7));
            }
        }
        if (jumpAge < 1.1) {
            const share = jumpAge / 1.1;
            const wide = Math.min(w, h) * 0.3;
            const place = w * this.jumpPlace + (share - 0.5) * wide;
            const lift = 4 * share * (1 - share) * Math.min(w, h) * 0.17;
            DOLPHIN[share < 0.36 ? 0 : (share < 0.64 ? 1 : 2)].paint(above, place, horizon - lift + 6 * size, dark, size * 1.5);
        }
    }

    paintWater(w, h, horizon, sun) {
        const { field: { cells }, colors: { colors }, waveTime, voices, pace, night } = this;
        const reflection = this.mirror.tint(colors[WATER]);
        const depth = h - horizon;
        const shine = clamp01(1.3 + this.sunHeight);
        const crest = this.waveAge < 1 ? this.waveAge : 2;
        for (let line = 0; line < depth; line++) {
            const near = line / depth;
            const out = (horizon + line) * w;
            // Wellen: nahe am Horizont flach und dicht, vorn weit und hoch
            const swell = Math.sin(170 / (line + 9) * 6 - waveTime * 2.6) + 0.6 * Math.sin(line * 0.55 + waveTime * 3.4);
            const shift = Math.round(swell * (0.6 + near * (5 + 5 * voices.at(near))));
            const mirrored = horizon - 1 - Math.round(line * (horizon / depth) * 0.86 + swell * near * 3.5);
            const source = Math.max(0, Math.min(horizon - 1, mirrored)) * w;
            const from = Math.max(0, -shift);
            const to = Math.min(w, w - shift);
            for (let x = from; x < to; x++) cells[out + x] = reflection[cells[source + shift + x]];
            if (from > 0) cells.fill(reflection[cells[source]], out, out + from);
            if (to < w) cells.fill(reflection[cells[source + w - 1]], out + to, out + w);

            // Glitzern auf den Wellenrücken, am dichtesten im Weg der Sonne
            const isLit = Math.abs(near - crest) < 0.07;
            const back = swell > 0.75;
            if (!back && !isLit) continue;
            const half = sun.radius * (0.5 + 1.1 * near);
            const tick = Math.floor(waveTime * 5);
            const count = 5 + Math.round(6 * near + 5 * voices.at(0.5));
            for (let i = 0; i < count; i++) {
                const seed = hash(line * 57 + i * 13 + tick * 7);
                const place = (hash(line * 31 + i * 101 + (tick >> 1)) * 2 - 1) * (isLit ? w * 0.5 : half);
                const length = 1 + Math.round((1 + near * 7) * seed);
                const fade = 1 - Math.abs(place) / (isLit ? w * 0.62 : half * 1.1);
                const light = clamp01(fade * (0.35 + 0.5 * shine) + (isLit ? 0.5 * this.waveStrength * (1 - near) : 0)) * (1 - 0.45 * night);
                if (light < 0.15) continue;
                const left = Math.max(0, Math.round(sun.x + place - length / 2));
                const right = Math.min(w, left + length);
                for (let x = left; x < right; x++) cells[out + x] = mix(cells[out + x], colors[RIM], Math.round(light * 6) / 6 * (0.75 + 0.25 * pace.impulse));
            }
        }
    }
}

export function buildScenery(width, horizon) {
    const bank = (place, height, options) => ({
        top: Math.round(horizon * place), ...cloudBank(Math.max(1, Math.round(horizon * height)), { light: 1, ...options })
    });
    return {
        width,
        horizon,
        clouds: [bank(0.5, 0.34, { cells: 16, flat: 0.16 }), bank(0.1, 0.4, { cells: 8, flat: 0.3, seed: 977 })],
        hills: [0, 1, 2].map((layer) => ridge(horizon, layer))
    };
}

// Bergkette, die sich nach FIELD_WIDTH Punkten wiederholt
function ridge(horizon, layer) {
    const wide = [10, 8, 5][layer];
    const tall = horizon * [0.2, 0.15, 0.085][layer];
    const octaves = [[1, 0.6], [3, 0.27], [8, 0.13]].map(([fine, weight], i) => ({ fine, weight, sample: noiseField(wide * fine, 1, 300 + i * 10 + layer) }));
    return Uint8Array.from({ length: FIELD_WIDTH }, (_, x) => {
        const shape = octaves.reduce((sum, { fine, weight, sample }) => sum + weight * sample(x / FIELD_WIDTH * wide * fine, 0), 0);
        return Math.max(0, Math.round((shape - [0.24, 0.32, 0.42][layer]) * tall * 1.5));
    });
}
