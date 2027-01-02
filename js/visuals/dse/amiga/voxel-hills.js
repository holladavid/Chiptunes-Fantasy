// === js/visuals/dse/amiga/voxel-hills.js ===
// Flug über eine Höhenlandschaft. Jede Bildspalte ist ein Strahl von vorn nach hinten: Wo das Gelände
// höher ragt als alles davor, wird ein Stück Spalte gemalt. Licht von links, Dunst in der Ferne, und
// unter der Wasserlinie liegen Seen.
//
// Paulas Stimmen heben die Berge am Horizont, von links nach rechts wie im Stereobild. Ein Beat
// schickt eine Lichtwelle über das Land. Neues Gelände taucht hinten auf und kommt dann näher.

import { BAYER, ColorFade, FREE, OcsField, Pace, Voices, approach, clamp01, hash, isLaid, lerp, mix, noiseField, once, ramp, smoothstep } from './amiga-kit.js';

const HORIZON = 0.55;
const SKYLINE = 0.41;            // höher ragt kein Gipfel
export const SIZE = 256;                // Kantenlänge der Karte, Zweierpotenz
const MASK = SIZE - 1;
export const NEAR = 15;
export const FAR = 210;
export const TALL = 34;                 // Höhe der höchsten Gipfel in Kartenfeldern
export const CLEARANCE = 11;            // Flughöhe über dem Gelände
export const SPREAD = 0.62;             // halbe Bildbreite je Feld Entfernung
const SEAM = 14;                 // so breit geht altes Gelände in neues über
const FOGS = 14;                 // Dunststufen
const MOST_RAYS = 640;           // auf sehr breiten Bühnen werden die Spalten breiter statt mehr

// Farben des Geländes: Wasser, Ufer, Wiese, Fels, Gipfel; darunter der Dunst
export const LAYERS = 5;
export const STEPS = 10;
export const HAZE = LAYERS * STEPS;
export const LEVELS = [0.2, 0.25, 0.57, 0.8]; // Höhe, ab der die nächste Farbe beginnt

const world = (layers, haze, wave) => Uint16Array.from([...layers.flatMap((stops) => [...ramp(stops, STEPS)]), haze, wave]);
const WORLDS = [
    world([[0x025, 0x16a, 0x5bd, 0xdff], [0x652, 0xb95, 0xfec], [0x021, 0x263, 0x6a4, 0xce7], [0x323, 0x755, 0xb98, 0xedc], [0x568, 0xaad, 0xfff]], 0x8ac, 0xffb),
    world([[0x034, 0x187, 0x6cb, 0xefe], [0x631, 0xb73, 0xfda], [0x511, 0xb42, 0xf94, 0xfe9], [0x412, 0x923, 0xe64, 0xfb8], [0x734, 0xd86, 0xfec]], 0xda8, 0xffc),
    world([[0x013, 0x13a, 0x57e, 0xcdf], [0x315, 0x74a, 0xcad], [0x114, 0x428, 0x94c, 0xe9f], [0x103, 0x427, 0x86a, 0xcbe], [0x437, 0xa8d, 0xfdf]], 0x94b, 0xcff),
    world([[0x014, 0x159, 0x4ac, 0xcff], [0x357, 0x8ac, 0xdff], [0x135, 0x47a, 0x9cd, 0xeff], [0x224, 0x557, 0x99b, 0xdde], [0x68a, 0xbde, 0xfff]], 0xacd, 0xfff),
    world([[0x001, 0x013, 0x137, 0x48b], [0x112, 0x235, 0x58a], [0x001, 0x013, 0x136, 0x37a], [0x001, 0x113, 0x336, 0x669], [0x124, 0x358, 0x79c]], 0x014, 0x6be)
];
const NIGHT = 4;

export class AmigaVoxelHills {
    constructor() {
        this.name = 'Amiga Voxel Hills';
        this.pace = new Pace();
        this.voices = new Voices(0.16);
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField(2);

        this.land = 0;
        this.nextLand = 0;
        this.seam = -Infinity;   // ab hier liegt das neue Gelände
        this.x = 40;
        this.z = 0;
        this.speed = 40;
        this.turn = 0;
        this.eye = TALL * 0.6;
        this.time = 0;
        this.waveAge = Infinity;
        this.waveStrength = 0;
        this.fog = new Uint16Array(FOGS * (HAZE + 1));
        this.low = new Int16Array(0);     // je Spalte: bis hier ist schon gemalt
        this.lifts = new Float32Array(0);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const top = Math.floor(h * SKYLINE);
        field.cellWidth = Math.max(2, Math.ceil(w / MOST_RAYS));
        if (field.fit(w, h, top)) {
            this.low = new Int16Array(field.columns);
            this.lifts = new Float32Array(field.columns);
        }
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        this.mixFog();
        this.paint(Math.min(h - 1, Math.floor(h * HORIZON)) - top, w / h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.waveAge = 0;
        this.waveStrength = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0 || pace.count % 8 !== 0) return;
        this.colors.go((this.colors.next + 1) % NIGHT);
        if (this.z + NEAR > this.seam + SEAM) {   // das letzte neue Gelände ist schon überflogen
            this.land = this.nextLand;
            this.nextLand = (this.nextLand + 1) % LANDS.length;
            this.seam = this.z + FAR * 0.8;
        }
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT);
        this.time += dt * calm;
        this.waveAge += dt;
        const speed = lerp(26, 62, tension) * calm * (1 + 0.35 * pace.impulse);
        this.speed += (speed - this.speed) * approach(0.5, dt);
        this.z += this.speed * dt;
        this.turn = Math.sin(this.time * 0.31) * 0.8;
        this.x += this.turn * this.speed * dt * 0.35;
        // Die Kamera folgt dem höchsten Punkt voraus, sanft genug für den Magen, aber nie zu tief.
        let highest = 0;
        let nearest = 0;
        for (let ahead = 0; ahead < 64; ahead += 7) {
            const height = this.heightAt(this.x, this.z + ahead) * TALL;
            highest = Math.max(highest, height);
            if (ahead <= NEAR) nearest = Math.max(nearest, height);
        }
        const goal = highest + CLEARANCE;
        this.eye += (goal - this.eye) * approach(goal > this.eye ? 0.35 : 0.9, dt);
        this.eye = Math.max(this.eye, nearest + CLEARANCE * 0.55);
    }

    heightAt(x, z) {
        const share = smoothstep(this.seam - SEAM, this.seam + SEAM, z);
        const at = ((z & MASK) << 8) | (x & MASK);
        return lerp(LANDS[this.land]().heights[at], LANDS[this.nextLand]().heights[at], share);
    }

    mixFog() {
        const { fog, colors: { colors } } = this;
        for (let step = 0; step < FOGS; step++) {
            const share = 0.92 * (step / (FOGS - 1)) ** 1.5;
            for (let i = 0; i <= HAZE; i++) fog[step * (HAZE + 1) + i] = mix(colors[i], colors[HAZE], share);
        }
    }

    paint(horizon, aspect) {
        const { field, low, lifts, fog, voices, pace, eye, time, colors: { colors } } = this;
        const { cells, columns, rows } = field;
        const wave = this.waveAge < 1.3 ? NEAR * 1.6 + (this.waveAge / 1.3) ** 1.6 * FAR : -1000;
        const spread = SPREAD * Math.min(1.35, aspect / 1.78 + 0.25);
        const scale = (rows - horizon) * NEAR / CLEARANCE * 1.02;
        cells.fill(FREE);
        low.fill(rows);
        for (let column = 0; column < columns; column++) lifts[column] = voices.at(column / columns) - 0.35;

        for (let z = NEAR; z < FAR; z *= 1.017 + 0.03 * z / FAR) {
            const landZ = this.z + z;
            const share = smoothstep(this.seam - SEAM, this.seam + SEAM, landZ);
            const { heights, shades } = LANDS[share < 0.5 ? this.land : this.nextLand]();
            const other = share > 0 && share < 1 ? LANDS[share < 0.5 ? this.nextLand : this.land]().heights : null;
            const otherShare = share < 0.5 ? share : 1 - share;
            const lineZ = Math.floor(landZ);
            const partZ = landZ - lineZ;
            const row = (lineZ & MASK) << 8;
            const nextRow = ((lineZ + 1) & MASK) << 8;
            const far = (z - NEAR) / (FAR - NEAR);
            const lift = 0.55 * smoothstep(0.12, 0.6, far);
            const tones = Math.min(FOGS - 1, Math.floor(far * FOGS)) * (HAZE + 1);
            const flash = 0.9 * pace.impulse + 4.5 * this.waveStrength * Math.max(0, 1 - Math.abs(z - wave) / (8 + z * 0.08));
            const step = 2 * z * spread / columns;
            let landX = this.x - z * spread;
            for (let column = 0; column < columns; column++, landX += step) {
                const lineX = Math.floor(landX);
                const partX = landX - lineX;
                const left = lineX & MASK;
                const right = (lineX + 1) & MASK;
                let height = (heights[row | left] * (1 - partX) + heights[row | right] * partX) * (1 - partZ)
                    + (heights[nextRow | left] * (1 - partX) + heights[nextRow | right] * partX) * partZ;
                if (other !== null) height += (other[row | left] - height) * otherShare;
                height *= 1 + lift * lifts[column];
                const isWater = height < LEVELS[0];
                if (isWater) height = LEVELS[0];
                const top = Math.max(0, Math.round(horizon + (eye - height * TALL) * scale / z));
                const bottom = low[column];
                if (top >= bottom) continue;
                low[column] = top;

                let layer = 0;
                let level;
                if (isWater) {
                    level = 2.8 + Math.sin(landX * 0.45 + landZ * 0.85 + time * 2.1) + 0.8 * Math.sin(landZ * 0.5 - landX * 0.75 - time * 1.6) + 3 * far;
                } else {
                    const grain = hash((landX * 3 | 0) * 7919 + (landZ * 3 | 0) * 104729) - 0.5;
                    const place = height + grain * 0.035;
                    layer = place < LEVELS[1] ? 1 : (place < LEVELS[2] ? 2 : (place < LEVELS[3] ? 3 : 4));
                    level = ((shades[row | left] * (1 - partX) + shades[row | right] * partX) * (1 - partZ)
                        + (shades[nextRow | left] * (1 - partX) + shades[nextRow | right] * partX) * partZ) * (STEPS - 1) + grain * 2;
                }
                level += flash;
                const first = tones + layer * STEPS;
                for (let y = top; y < bottom; y++) {
                    const tone = (level + BAYER[(y & 3) * 4 + (column & 3)]) | 0;
                    cells[y * columns + column] = fog[first + (tone < 0 ? 0 : (tone >= STEPS ? STEPS - 1 : tone))];
                }
            }
        }
        // Reicht das Land nicht bis zum Horizont, schließt der Dunst die Lücke.
        const haze = colors[HAZE];
        for (let column = 0; column < columns; column++) {
            for (let y = horizon; y < low[column]; y++) cells[y * columns + column] = haze;
        }
        if (pace.visibility < 1) {
            for (let y = 0; y < rows; y++) {
                if (!isLaid(pace.visibility, (y + 0.5) / rows, y)) cells.fill(FREE, y * columns, (y + 1) * columns);
            }
        }
    }
}

// octaves: Zellen je Kartenkante; shape bekommt für jede ein Rauschen von 0 bis 1
function buildLand(octaves, seed, shape) {
    const samples = octaves.map((cells, i) => noiseField(cells, cells, seed + i));
    const values = new Array(octaves.length);
    const heights = new Float32Array(SIZE * SIZE);
    for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
            for (let i = 0; i < octaves.length; i++) values[i] = samples[i](x / SIZE * octaves[i], z / SIZE * octaves[i]);
            heights[z * SIZE + x] = clamp01(shape(values));
        }
    }
    // Licht von links: Hänge zur Sonne hell, abgewandte dunkel
    const shades = new Float32Array(SIZE * SIZE);
    for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
            const at = (column, row) => heights[((row & MASK) << 8) | (column & MASK)];
            const slope = (at(x + 1, z) - at(x - 1, z)) * 5.2 + (at(x, z - 1) - at(x, z + 1)) * 2.4;
            shades[z * SIZE + x] = clamp01(0.48 + slope);
        }
    }
    return { heights, shades };
}

const LANDS = [
    // sanfte Hügel und Seen
    once(() => buildLand([7, 15, 37], 11, ([hills, bumps, grit]) => 1.35 * (0.62 * hills + 0.26 * bumps + 0.12 * grit) - 0.24)),
    // Grate
    once(() => buildLand([6, 5, 17, 41], 23, ([ridges, peaks, bumps, grit]) => (
        1.05 * (1 - Math.abs(ridges * 2 - 1)) ** 1.6 * (0.45 + 0.7 * peaks) + 0.22 * bumps + 0.08 * grit
    ))),
    // Tafelberge mit Stufen
    once(() => buildLand([6, 13, 31], 37, ([hills, bumps, grit]) => {
        const high = 1.5 * (0.68 * hills + 0.32 * bumps) - 0.32;
        const shelf = Math.floor(high * 5);
        return (shelf + smoothstep(0.62, 1, high * 5 - shelf)) / 5 + 0.05 * grit;
    }))
];
