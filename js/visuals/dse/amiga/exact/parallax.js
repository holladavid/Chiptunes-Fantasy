// === js/visuals/dse/amiga/exact/parallax.js ===
// Parallax-Landschaft mit 50 Bildern je Sekunde, und gezeichnet wird dabei nichts. Zwei Playfields
// liegen fertig im Speicher, der Copper verschiebt jede Zone verschieden schnell: drei Wolkenbänke, zwei
// Bergketten und neun Streifen Boden.
//
// Die Streifen wechseln sich auf beiden Playfields ab, so darf jeder über den vorigen ragen. Welches
// Playfield vorn liegt, stellt der Copper an jedem Übergang um, und er lädt dort die sieben Farben des
// nächsten Streifens.

import {
    AmigaParallaxGround, BLADES, BLADE_STEPS, BLOOM, BROOK, BUSH, FLOWER, GRASS, HAZE, MUSHROOM, POST, ROCK, SOIL_ROWS, SPARK,
    STONES, WATERS, WIDTH as LOOP, growStrips
} from '../parallax-ground.js';
import { BAYER, cloudBank, copperColor, dim, hash, mix, noiseField, once } from '../amiga-kit.js';
import { discSprites, shapeFrom } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const HORIZON = 141;
const DEPTH = HEIGHT - HORIZON;
const SHADES = 5;                      // Farben je Streifen, dazu zwei für Blüten, Pilze und Zaun
// Wolkenbänke: erste Zeile, Höhe, Tempo
const CLOUDS = [[8, 34, 0.34], [46, 26, 0.2], [76, 20, 0.11]];
const FAR_HILLS = 96;                  // ab hier Berge
const HILL_SPEEDS = [0.045, 0.085];
const SUN_RADIUS = 20;
const SUN = discSprites(SUN_RADIUS, 3);
const SPARK_SPRITE = shapeFrom(16, 5, (x, y) => (x === 2 && y === 2 ? 1 : (Math.abs(x - 2) + Math.abs(y - 2) < 3 && x < 5 ? 2 : 0))).pixels;

// Streifen, Abstand der Wiederholung, Versatz, Größe
const THINGS = [
    [BUSH, 2, 128, 30, 0.9], [BUSH, 4, 256, 90, 1.1], [FLOWER, 4, 64, 10, 1.1], [ROCK, 5, 256, 210, 1.1], [MUSHROOM, 5, 256, 60, 1.1],
    [POST, 7, 64, 20, 1.5], [MUSHROOM, 7, 256, 170, 1.6], [FLOWER, 7, 128, 110, 1.7], [BUSH, 8, 512, 330, 1.9], [MUSHROOM, 8, 512, 80, 1.9]
];

const landscape = once(() => {
    const { list } = growStrips(DEPTH);
    const fields = [0, 1].map(() => new Playfield(LOOP, HEIGHT, 3, { isLoop: true }));
    const strips = list.map((strip, index) => ({
        ...strip,
        // So hoch darf er ragen: bis dorthin, wo der nächste den vorletzten verdeckt.
        top: HORIZON + (index === 0 ? 0 : Math.max(strip.base - Math.ceil(strip.length * 1.5 + 4), list[index - 1].base + 1))
    }));
    strips.forEach((strip, index) => {
        const last = index + 2 < strips.length ? strips[index + 2].top : HEIGHT;
        drawStrip(fields[index & 1], strip, index, last);
        for (const thing of THINGS) if (thing[1] === index) drawThing(fields[index & 1], strip, thing);
    });
    drawSky(fields[0], fields[1]);
    return { fields, strips };
});

function drawStrip({ pixels }, { kind, base, top, blades, tones, soil, length, slabs, rows }, index, last) {
    for (let y = top; y < last; y++) {
        const row = y - HORIZON - base;
        for (let x = 0; x < LOOP; x++) {
            const threshold = BAYER[(y & 3) * 4 + (x & 3)];
            let level;
            if (kind === GRASS) {
                const down = row + blades[x];
                if (down < 0) continue;
                level = (down < length ? 8.6 - down * 6 / length + tones[x] : soil[(y % SOIL_ROWS) * LOOP + x] + tones[x] * 0.6) / BLADE_STEPS * SHADES;
            } else if (row < 0) continue;
            else if (kind === BROOK) level = (Math.sin((x * 4 + row * 60) / LOOP * 2 * Math.PI) + Math.sin((x * 11 - row * 90) / LOOP * 2 * Math.PI)) * 1.1 + 2;
            else level = slabs[Math.min(rows - 1, row) * LOOP + x] * 0.72;
            pixels[y * LOOP + x] = 1 + Math.max(0, Math.min(SHADES - 1, Math.floor(level + threshold * 0.9)));
        }
    }
}

// Buchstaben der Bobs: 0 bis 4 sind Töne des Streifens, 5 und 6 die Zusatzfarben; der Zaun besteht ganz daraus.
function drawThing({ pixels }, { base, near, top }, [bob, index, spacing, offset, size]) {
    const scale = size * (0.55 + 0.9 * near);
    const isWood = bob === POST;
    const wide = Math.round(bob.width * scale);
    const tall = Math.round(bob.height * scale);
    const foot = HORIZON + base + 3;
    for (let x = offset; x < LOOP; x += spacing) {
        if (!isWood && hash(x * 7 + index * 131) < 0.2) continue;
        for (let row = 0; row < tall; row++) {
            const y = foot - tall + row;
            if (y < top) continue;
            for (let column = 0; column < wide; column++) {
                const letter = bob.cells[Math.floor(row / scale) * bob.width + Math.floor(column / scale)];
                if (letter >= 0) pixels[y * LOOP + (x + column) % LOOP] = isWood ? (letter > 2 ? 7 : 6) : 1 + letter;
            }
        }
    }
    if (!isWood) return;
    for (const [height, number] of [[0.8, 7], [0.74, 6], [0.45, 7], [0.39, 6]]) {
        const y = foot - Math.round(tall * height);
        for (let x = 0; x < LOOP; x++) if ((x & 63) !== 52) pixels[y * LOOP + x] = number;
    }
}

// Wolken hinten, zwei Bergketten auf beiden Playfields
function drawSky(back, front) {
    CLOUDS.forEach(([top, rows], bank) => {
        const { levels } = cloudBank(rows, { cells: [7, 10, 16][bank], flat: [0.3, 0.24, 0.16][bank], light: -1, seed: 40 + bank * 31 });
        levels.forEach((level, at) => { if (level > 0) back.pixels[top * LOOP + at] = 1 + ((level - 1) >> 1); });
    });
    [[back, 9, 40, 5], [front, 6, 24, 1]].forEach(([field, cells, tall, first], layer) => {
        const noise = [noiseField(cells, 1, 70 + layer), noiseField(cells * 4, 1, 90 + layer)];
        for (let x = 0; x < LOOP; x++) {
            const shape = 0.7 * noise[0](x / LOOP * cells, 0) + 0.3 * noise[1](x / LOOP * cells * 4, 0);
            const top = HORIZON - Math.max(0, Math.round((shape - 0.2) * tall * 1.4));
            for (let y = Math.max(FAR_HILLS, top); y < HORIZON; y++) field.pixels[y * LOOP + x] = first + (y - top < 2 ? 1 : 0);
        }
    });
}

export class ExactParallax extends ExactPart {
    static Motion = AmigaParallaxGround;

    build() {
        const { fields: [back, front] } = landscape();
        this.ocs.back = back;
        this.ocs.front = front;
    }

    raster() {
        const { ocs, motion, pace } = this;
        const { colors: { colors }, scroll } = motion;
        const haze = colors[HAZE];
        const sky = [dim(mix(haze, 0x013, 0.7), 0.7), mix(haze, 0x147, 0.45), haze, mix(haze, 0xffe, 0.45)];
        for (let line = -TOP; line < HORIZON; line++) ocs.setColor(line, 0, copperColor(sky, (line + TOP) / (HORIZON + TOP), line));
        ocs.setColor(HORIZON, 0, mix(colors[BLADES + 3], haze, 0.75));
        ocs.setColor(HEIGHT, 0, mix(colors[BLADES + 1], 0x000, 0.3));

        for (let tone = 0; tone < 4; tone++) ocs.colors[9 + tone] = mix(haze, 0xfff, [0.12, 0.35, 0.6, 0.85][tone]);
        ocs.colors.set([mix(haze, colors[BLADES + 3], 0.3), mix(haze, 0xfff, 0.3)], 13);
        ocs.colors.set([mix(haze, colors[BLADES + 2], 0.6), mix(haze, colors[BLADES + 7], 0.5)], 1);
        for (let line = 0; line < HORIZON; line++) {
            const cloud = CLOUDS.find(([top, rows]) => line >= top && line < top + rows);
            const isHill = line >= FAR_HILLS;
            ocs.showBack(line, line, Math.round(scroll * (isHill ? HILL_SPEEDS[0] : cloud?.[2] ?? 0) + this.time * (isHill ? 0 : 3)));
            ocs.showFront(line, isHill ? line : -1, Math.round(scroll * HILL_SPEEDS[1]));
        }
        landscape().strips.forEach((strip, index) => this.showStrip(strip, index));
        this.placeSprites(haze, pace);
    }

    // Ein Streifen gilt auf seinem Playfield, bis dort der übernächste beginnt, und liegt vorn, bis der nächste kommt.
    showStrip({ top, near, kind }, index) {
        const { ocs, motion, pace } = this;
        const { strips } = landscape();
        const isBack = (index & 1) === 0;
        const last = strips[index + 2]?.top ?? HEIGHT;
        const sway = kind === GRASS ? motion.wind(WIDTH / 2, WIDTH, near, index) * 0.5 : 0;
        const left = Math.round(motion.scroll * near + sway) + index * 97;
        const ends = strips[index + 1]?.top ?? HEIGHT;
        for (let line = top; line < last; line++) {
            const isLaid = (line - HORIZON) / DEPTH > 1 - pace.visibility * 1.1;
            const ripple = kind === BROOK ? Math.round(1.5 * Math.sin(line * 1.3 + motion.time * 3)) : 0;
            if (isBack) ocs.showBack(line, isLaid ? line : -1, left + ripple);
            else ocs.showFront(line, isLaid ? line : -1, left + ripple);
            if (line < ends) ocs.isBackFirst[line + TOP] = isBack ? 1 : 0;
        }
        const tones = this.stripColors(kind, near, index);
        tones.forEach((color, i) => ocs.setColor(top, (isBack ? 9 : 1) + i, color));
    }

    stripColors(kind, near, index) {
        const { colors: { colors }, time, gustAge, gustStrength } = this.motion;
        const haze = 0.8 * (1 - near) ** 2.2;
        const lift = 0.8 * this.voices[index & 3];
        const steps = kind === GRASS ? [0, 2, 4, 6, 9].map((step) => BLADES + step)
            : (kind === BROOK ? [0, 1, 2, 3, 5].map((step) => WATERS + (step + Math.floor(time * 6)) % 6) : [1, 2, 4, 5, 7].map((step) => STONES + step));
        const gust = gustStrength * Math.max(0, 1 - gustAge / 0.5);
        const light = mix(0x000, 0xfff, 0.12 * lift + 0.2 * gust);
        const brighten = (color) => Math.min(0xf00, (color & 0xf00) + (light & 0xf00)) | Math.min(0x0f0, (color & 0x0f0) + (light & 0x0f0)) | Math.min(0x00f, (color & 0x00f) + (light & 0x00f));
        return [...steps, BLOOM, BLOOM + 1].map((step) => mix(brighten(colors[step]), colors[HAZE], haze));
    }

    placeSprites(haze, { impulse }) {
        const { ocs, motion } = this;
        const { colors: { colors }, sparks, time } = motion;
        ocs.colors[17] = ocs.colors[21] = mix(haze, 0xffe, 0.8);
        SUN.forEach((data, channel) => ocs.addSprite({ channel, x: 218 + channel * 16, y: 40, data, isBehind: true }));
        // Glühwürmchen, so viele, wie Kanäle frei sind
        ocs.colors[25] = ocs.colors[29] = 0xfff;
        ocs.colors[26] = ocs.colors[30] = mix(colors[SPARK], 0xfff, 0.3 * impulse);
        let channel = 4;
        for (const { age, x, near, seed } of [...sparks].sort((a, b) => a.age - b.age)) {
            if (age > 1.5 || channel > 7) continue;
            ocs.addSprite({
                channel: channel++, x: Math.round(x * (WIDTH - 20) + 7 * Math.sin(time * 2.6 + seed)),
                y: Math.round(HORIZON + near * DEPTH - age * 24 * near - 8), data: SPARK_SPRITE
            });
        }
    }
}
