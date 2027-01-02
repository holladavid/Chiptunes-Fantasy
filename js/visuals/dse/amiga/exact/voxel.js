// === js/visuals/dse/amiga/exact/voxel.js ===
// Höhenflug mit 17 Bildern je Sekunde: 80 Strahlen, je vier Pixel breit, mit rund 50 Schritten in die
// Tiefe. Jede Zeile wird nur einmal gerechnet und zweimal gezeigt. Fünf Geländearten mit je drei Tönen
// füllen die 15 Farben.
//
// Der Dunst hängt an der Bildzeile, nicht an der Entfernung: Der Copper lädt alle zwei Zeilen neue
// Farben und mischt zum Horizont hin Dunst hinein.

import {
    AmigaVoxelHills, CLEARANCE, FAR, HAZE, LAYERS, LEVELS, NEAR, SIZE, SPREAD, STEPS, TALL
} from '../voxel-hills.js';
import { BAYER, ORDER, copperColor, dim, mix } from '../amiga-kit.js';
import { discSprites } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const CELL = 4;
const COLUMNS = WIDTH / CELL;
const SKYLINE = 92;                    // höher ragt kein Gipfel
const ROWS = (HEIGHT - SKYLINE) / 2;
const HORIZON = (136 - SKYLINE) / 2;
const TONES = 3;
const STEP = 1.054;                    // rund 50 Schritte von vorn nach hinten
const SUN = discSprites(24, 3);
const SUN_TOP = 36;
const FIELD_MASK = SIZE - 1;

export class ExactVoxel extends ExactPart {
    static frames = 3;
    static Motion = AmigaVoxelHills;

    constructor() {
        super();
        this.ocs.front = new Playfield(WIDTH, ROWS, 4);
        this.low = new Int16Array(COLUMNS);
    }

    compute() {
        const { ocs: { front: { pixels } }, motion, low, voices, pace } = this;
        const scale = (ROWS - HORIZON) * NEAR / CLEARANCE * 1.02;
        const wave = motion.waveAge < 1.3 ? NEAR * 1.6 + (motion.waveAge / 1.3) ** 1.6 * FAR : -1000;
        pixels.fill(0);
        low.fill(ROWS);
        for (let z = NEAR; z < FAR; z *= STEP) {
            const far = (z - NEAR) / (FAR - NEAR);
            const flash = 1.4 * motion.waveStrength * Math.max(0, 1 - Math.abs(z - wave) / (8 + z * 0.08)) + 0.25 * pace.impulse;
            const step = 2 * z * SPREAD / COLUMNS;
            for (let column = 0; column < COLUMNS; column++) {
                const x = motion.x + (column - COLUMNS / 2) * step;
                const lift = 1 + 0.55 * Math.max(0, far * 2 - 0.25) * (voices[ORDER[column * 4 / COLUMNS | 0]] - 0.35);
                const height = Math.max(LEVELS[0], motion.heightAt(x, motion.z + z) * lift);
                const top = Math.max(0, Math.round(HORIZON + (motion.eye - height * TALL) * scale / z));
                const bottom = low[column];
                if (top >= bottom) continue;
                low[column] = top;
                const layer = height <= LEVELS[0] ? 0 : (height < LEVELS[1] ? 1 : (height < LEVELS[2] ? 2 : (height < LEVELS[3] ? 3 : 4)));
                const light = (layer === 0 ? 0.35 + 0.3 * Math.sin(x * 0.45 + (motion.z + z) * 0.85 + motion.time * 2.1) : this.shadeAt(x, motion.z + z)) * TONES + flash;
                for (let row = top; row < bottom; row++) {
                    const tone = Math.max(0, Math.min(TONES - 1, Math.floor(light + (BAYER[(row & 3) * 4 + (column & 3)] - 0.5) * 0.7)));
                    pixels.fill(1 + layer * TONES + tone, row * WIDTH + column * CELL, (row * WIDTH) + (column + 1) * CELL);
                }
            }
        }
    }

    // Helligkeit aus dem Gefälle: Licht kommt von links.
    shadeAt(x, z) {
        const { motion } = this;
        const slope = motion.heightAt((x + 1) & FIELD_MASK, z) - motion.heightAt((x - 1) & FIELD_MASK, z);
        return 0.48 + slope * 5.2;
    }

    raster() {
        const { ocs, motion: { colors: { colors } }, pace } = this;
        const haze = colors[HAZE];
        const sky = [dim(mix(haze, 0x013, 0.75), 0.6), mix(haze, 0x126, 0.45), haze, mix(haze, 0xfff, 0.35)];
        const sun = [0xfff, mix(haze, 0xffd, 0.8), mix(haze, 0xfe9, 0.5)];
        const ground = mix(colors[2 * STEPS + 2], 0x000, 0.45); // nur neben dem Bild zu sehen
        const visible = pace.visibility * 1.2;
        for (let line = -TOP; line < HEIGHT + TOP; line++) {
            const isSun = line >= SUN_TOP && line < SUN_TOP + 48;
            if (isSun) for (const register of [17, 21]) ocs.setColor(line, register, copperColor(sun, (line - SUN_TOP) / 48, line));
            const row = (line - SKYLINE) >> 1;
            const isLand = line >= SKYLINE && line < HEIGHT && 1 - row / ROWS < visible;
            ocs.showFront(line, isLand ? row : -1);
            if (!isLand || (line - SKYLINE) % 2 !== 0) {
                ocs.setColor(line, 0, row > HORIZON + 8 ? ground : copperColor(sky, (line + TOP) / (2 * HORIZON + SKYLINE + TOP), line));
                continue;
            }
            const share = 0.75 * Math.max(0, 1 - Math.max(0, row - HORIZON * 0.6) / (ROWS * 0.5)) ** 1.6;
            for (let layer = 0; layer < LAYERS; layer++) {
                for (let tone = 0; tone < TONES; tone++) ocs.setColor(line, 1 + layer * TONES + tone, mix(colors[layer * STEPS + [2, 5, 8][tone]], haze, share));
            }
        }
        SUN.forEach((data, channel) => ocs.addSprite({ channel, x: 204 + channel * 16, y: SUN_TOP, data, isBehind: true }));
    }
}
