// === js/visuals/dse/amiga/exact/sunset.js ===
// Sonnenuntergang mit 50 Bildern je Sekunde, und der Prozessor hat frei. Himmel: Farbe 0, in jeder Zeile
// neu. Wolken und Berge: zwei Playfields mit je drei Bitplanes, die der Copper Zone für Zone verschieden
// schnell verschiebt. Die Sonne: sechs Sprites nebeneinander.
//
// Das Wasser steht nirgends im Speicher. Unter dem Horizont liest der Chip dieselben Zeilen rückwärts,
// mit negativem Modulo, und der Copper rückt jede ein Stück zur Seite.

import {
    AmigaRetroSunset, BOAT, DOLPHIN, FAR_CLOUDS, GLOW, GULLS, HILLS, NEAR_CLOUDS, RIM, SKY, SUN, SUN_STEPS, WATER, buildScenery
} from '../retro-sunset.js';
import { copperColor, hash, lerp, mix, once } from '../amiga-kit.js';
import { discSprites, shapeFrom } from '../../pixel-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, Playfield, TOP, WIDTH } from './ocs-screen.js';

const LOOP = 512;                       // danach wiederholen sich Wolken und Berge
const HORIZON = 141;
const RADIUS = 48;
const SUN_LEFT = WIDTH / 2 - RADIUS;
const SUN_CHANNELS = 6;
const DISC = discSprites(RADIUS, SUN_CHANNELS);
const CLOUD_TONES = 4;
const STAR = 15;
const GLITTERS = 4;                     // Fassungen des Lichtwegs, zwischen denen gewechselt wird
const ZONE_CLOUDS = 104;                // darunter stehen die Berge

// Hinten: ferne Wolken und zwei Bergketten, dazu Sterne. Vorn: nahe Wolken und die nächste Kette.
const scenery = once(() => {
    const { clouds, hills } = buildScenery(WIDTH, HORIZON);
    const back = new Playfield(LOOP, HORIZON, 3, { isLoop: true });
    const front = new Playfield(LOOP, HORIZON, 3, { isLoop: true });
    const layClouds = (field, { top, rows, levels }, limit) => {
        for (let row = 0; row < rows && top + row < limit; row++) {
            for (let x = 0; x < LOOP; x++) {
                const level = levels[row * LOOP + x];
                if (level > 0) field.pixels[(top + row) * LOOP + x] = 1 + ((level - 1) >> 1);
            }
        }
    };
    const layHills = (field, heights, number, rim = 0) => {
        for (let x = 0; x < LOOP; x++) {
            const top = Math.max(ZONE_CLOUDS, HORIZON - heights[x]);
            for (let y = top; y < HORIZON; y++) field.pixels[y * LOOP + x] = rim > 0 && y === top && heights[x] >= heights[(x + 1) % LOOP] ? rim : number;
        }
    };
    layClouds(back, clouds[0], ZONE_CLOUDS);
    layClouds(front, clouds[1], ZONE_CLOUDS);
    layHills(back, hills[0], 5, 6);
    layHills(front, hills[1], 5, 7);
    layHills(front, hills[2], 6);
    for (let star = 0; star < 50; star++) {
        const at = Math.floor(hash(star * 3 + 1) ** 1.4 * 66) * LOOP + Math.floor(hash(star * 3) * LOOP);
        if (back.pixels[at] === 0) back.pixels[at] = STAR - 8;
    }
    return { back, front };
});

// Lichtweg auf dem Wasser: kurze Striche, vorn länger, als Sprites wie die Sonne selbst
const glitters = once(() => Array.from({ length: GLITTERS }, (_, frame) => {
    const tall = HEIGHT - HORIZON - 1;
    const wide = 2 * RADIUS;
    const picture = new Uint8Array(wide * tall);
    for (let row = 1; row < tall; row++) {
        const near = row / tall;
        const half = RADIUS * (0.3 + 0.7 * near);
        if (hash((row >> 1) * 7 + frame * 3) > 0.72) continue;
        for (let dash = 0; dash < 3 + 3 * near; dash++) {
            const middle = RADIUS + (hash((row >> 1) * 31 + dash * 101 + frame * 53) * 2 - 1) * half;
            const length = 1 + near * 9 * hash(row * 57 + dash * 13 + frame);
            for (let x = Math.max(0, Math.round(middle - length)); x < Math.min(wide, middle + length); x++) picture[row * wide + x] = Math.abs(x - RADIUS) < half * 0.5 ? 1 : 2;
        }
    }
    return Array.from({ length: SUN_CHANNELS }, (empty, channel) => shapeFrom(16, tall, (x, y) => picture[y * wide + channel * 16 + x]).pixels);
}));

const spriteOf = ({ width, height, cells }) => shapeFrom(16, height, (x, y) => (x < width && cells[y * width + x] > 0 ? 1 : 0)).pixels;
const BOAT_SPRITE = spriteOf(BOAT);
const GULL_SPRITES = GULLS.map(spriteOf);
const DOLPHIN_SPRITES = DOLPHIN.map(spriteOf);

export class ExactSunset extends ExactPart {
    static Motion = AmigaRetroSunset;

    build() {
        this.ocs.back = scenery().back;
        this.ocs.front = scenery().front;
    }

    raster() {
        const { ocs, motion } = this;
        const { colors: { colors }, time } = motion;
        const above = this.palette((color) => color);
        const below = this.palette((color) => mix(mix(color, 0x000, 0.14), colors[WATER], 0.34));
        for (let register = 0; register < 16; register++) ocs.colors[register] = above[register];

        // Himmelszone, dann Berge
        for (let line = 0; line < HORIZON; line++) {
            const isSky = line < ZONE_CLOUDS;
            ocs.showBack(line, line, Math.floor(time * (isSky ? 4 : 1.2)) + (isSky ? 170 : 0));
            ocs.showFront(line, line, Math.floor(time * (isSky ? 9 : 4)) + (isSky ? 340 : 0));
        }
        // Die Spiegelfarben müssen vor dem Horizont stehen. Was oben nicht mehr gebraucht wird, zuerst.
        for (let tone = 1; tone <= CLOUD_TONES; tone++) {
            ocs.setColor(ZONE_CLOUDS, tone, below[tone]);
            ocs.setColor(ZONE_CLOUDS, 8 + tone, below[8 + tone]);
        }
        for (const register of [5, 6, 7, 13, 14, 15]) ocs.setColor(HORIZON, register, below[register]);
        this.paintLines();
        this.placeSprites();
    }

    // Farbregister 1 bis 15, für das Bild oder sein Spiegelbild
    palette(change) {
        const { colors: { colors }, night } = this.motion;
        const list = new Uint16Array(16);
        for (let tone = 0; tone < CLOUD_TONES; tone++) {
            list[1 + tone] = change(colors[NEAR_CLOUDS + tone * 2 + (tone > 1 ? 1 : 0)]);
            list[9 + tone] = change(colors[FAR_CLOUDS + tone * 2 + (tone > 1 ? 1 : 0)]);
        }
        list[5] = change(colors[HILLS + 1]);
        list[6] = change(colors[HILLS + 2]);
        list[7] = change(mix(colors[HILLS + 1], colors[RIM], 0.45 * (1 - night)));
        list[13] = change(colors[HILLS]);
        list[14] = change(mix(colors[HILLS], colors[RIM], 0.6 * (1 - night)));
        return list;
    }

    paintLines() {
        const { ocs, motion, pace, voices } = this;
        const { colors: { colors }, waveTime, sunHeight, night } = motion;
        const stops = colors.subarray(SKY, SKY + 6);
        const sunY = HORIZON - sunHeight * RADIUS;
        const glow = 0.55 * (1 - 0.7 * night);
        const skyAt = (line) => {
            const near = Math.max(0, 1 - Math.abs(line - sunY) / (RADIUS * (1.7 + 0.4 * pace.impulse)));
            return mix(copperColor(stops, Math.max(0, line) / HORIZON, line), colors[GLOW], glow * near * near);
        };
        const sunAt = (line) => copperColor(colors.subarray(SUN, SUN + SUN_STEPS), 0.5 - (line - sunY) / (2 * RADIUS), line);
        for (let line = -TOP; line < HORIZON; line++) {
            const sky = skyAt(line);
            ocs.setColor(line, 0, sky);
            if (line < ZONE_CLOUDS) ocs.setColor(line, STAR, mix(sky, 0xeff, Math.max(0, night * 1.5 - 0.6)));
            if (Math.abs(line - sunY) <= RADIUS + 1) for (const register of [17, 21, 25]) ocs.setColor(line, register, sunAt(line));
        }
        const crest = motion.waveAge < 1 ? motion.waveAge : 2;
        for (let line = HORIZON; line < HEIGHT + TOP; line++) {
            const near = (line - HORIZON) / (HEIGHT - HORIZON);
            const swell = Math.sin(170 / (line - HORIZON + 9) * 6 - waveTime * 2.6) + 0.6 * Math.sin((line - HORIZON) * 0.55 + waveTime * 3.4);
            const mirrored = Math.max(0, HORIZON - 1 - Math.round((line - HORIZON) * 1.05 + swell * near * 3));
            const lit = Math.abs(near - crest) < 0.06 ? 0.4 * motion.waveStrength : 0;
            ocs.setColor(line, 0, mix(mix(mix(skyAt(mirrored), 0x000, 0.14), colors[WATER], 0.34), colors[RIM], lit));
            if (line >= HEIGHT) continue;
            const shift = Math.round(swell * (0.6 + near * (4 + 5 * voices[1])));
            ocs.showBack(line, mirrored, ocs.backLeft[mirrored + TOP] + shift);
            ocs.showFront(line, mirrored, ocs.frontLeft[mirrored + TOP] + shift);
        }
    }

    placeSprites() {
        const { ocs, motion } = this;
        const { colors: { colors }, sunHeight, time, night, waveTime, jumpAge, jumpPlace } = motion;
        const top = Math.round(HORIZON - sunHeight * RADIUS) - RADIUS;
        const rows = Math.max(0, Math.min(2 * RADIUS, HORIZON - top));
        const light = mix(colors[WATER], colors[RIM], lerp(0.95, 0.5, night));
        if (HORIZON + 1 < HEIGHT) {
            for (const first of [17, 21, 25]) {
                ocs.setColor(HORIZON + 1, first, light);
                ocs.setColor(HORIZON + 1, first + 1, mix(colors[WATER], colors[RIM], lerp(0.55, 0.3, night)));
            }
        }
        const glitter = glitters()[Math.floor(waveTime * 7) % GLITTERS];
        for (let channel = 0; channel < SUN_CHANNELS; channel++) {
            const x = SUN_LEFT + channel * 16;
            if (rows > 0) ocs.addSprite({ channel, x, y: top, data: DISC[channel].subarray(0, rows * 16), isBehind: true });
            ocs.addSprite({ channel, x, y: HORIZON + 1, data: glitter[channel], isBehind: true });
        }
        ocs.colors[29] = mix(colors[HILLS + 2], 0x000, 0.45);
        ocs.addSprite({ channel: 6, x: Math.round((time * 3.2 + 40) % (WIDTH + 40)) - 20, y: HORIZON - 10, data: BOAT_SPRITE });
        if (jumpAge < 1.1) {
            const share = jumpAge / 1.1;
            ocs.addSprite({
                channel: 7, x: Math.round(WIDTH * jumpPlace + (share - 0.5) * 76), y: Math.round(HORIZON - 8 - 4 * share * (1 - share) * 42),
                data: DOLPHIN_SPRITES[share < 0.36 ? 0 : (share < 0.64 ? 1 : 2)]
            });
        } else if (night < 0.5) {
            for (let gull = 0; gull < 3; gull++) {
                ocs.addSprite({
                    channel: 7, x: Math.round((time * (11 + gull) + gull * 90) % (WIDTH + 60)) - 30, y: 26 + gull * 12 + Math.round(3 * Math.sin(time * 0.8 + gull)),
                    data: GULL_SPRITES[Math.sin(time * 6 + gull * 2) > 0 ? 0 : 1]
                });
            }
        }
    }
}
