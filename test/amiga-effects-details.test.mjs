// Besonderheiten einzelner Amiga-Effekte
import test from 'node:test';
import assert from 'node:assert/strict';

import { AmigaBoingBall } from '../js/visuals/dse/amiga/boing-ball.js';
import { AmigaCastleFireworks, MAX_FIREWORK_BURSTS } from '../js/visuals/dse/amiga/castle-fireworks.js';
import { AmigaCube } from '../js/visuals/dse/amiga/glenz-cube.js';
import { AmigaParallaxGround } from '../js/visuals/dse/amiga/parallax-ground.js';
import { AmigaRetroSunset } from '../js/visuals/dse/amiga/retro-sunset.js';
import { AmigaRotoZoomer } from '../js/visuals/dse/amiga/rotozoomer.js';
import { AmigaTechTech } from '../js/visuals/dse/amiga/tech-tech.js';
import { AmigaTwister } from '../js/visuals/dse/amiga/twister.js';
import { AmigaVectorBalls } from '../js/visuals/dse/amiga/vector-balls.js';
import { AmigaVoxelHills } from '../js/visuals/dse/amiga/voxel-hills.js';
import { KefrensCheckerboard } from '../js/visuals/dse/amiga/kefrens-checkerboard.js';
import { PaulaSiliconBg } from '../js/visuals/dse/amiga/paula-silicon-bg.js';
import { AmigaScreen, musicAt, play, silence } from './helpers/amiga-screen.mjs';

const BEATS = 0.48;
const brightness = (color) => (color >> 8) + ((color >> 4) & 15) + (color & 15);

test('the colour world changes on the beat of every second bar, never from a lingering envelope', () => {
    for (const Class of [
        AmigaRotoZoomer, AmigaTechTech, PaulaSiliconBg, KefrensCheckerboard, AmigaParallaxGround, AmigaVoxelHills,
        AmigaCube, AmigaTwister, AmigaVectorBalls
    ]) {
        const dse = new Class();
        const seen = [];
        play(dse, 'playing', BEATS * 15 + 0.1, { width: 64, height: 48, each: (_, t) => seen.push([t, dse.colors.next]) });
        const changes = seen.filter(([, value], i) => i > 0 && value !== seen[i - 1][1]).map(([t]) => t);
        assert.equal(changes.length, 2, `${Class.name}: ${changes}`);
        assert.ok(Math.abs(changes[0] - BEATS * 7) < 0.021 && Math.abs(changes[1] - BEATS * 15) < 0.021, `${Class.name}: ${changes}`);

        const held = new Class();
        const stuck = (t) => ({ ...musicAt(t), beatStarted: false, beatCount: 8, beat: [1], beatImpulse: [0.9] });
        play(held, 'playing', 1, { width: 64, height: 48, music: stuck });
        assert.equal(held.colors.next, 0, Class.name);
    }
});

test('afterglow cools down and the old colours return afterwards', () => {
    for (const Class of [AmigaRotoZoomer, AmigaTechTech, AmigaRetroSunset, KefrensCheckerboard, AmigaCube, AmigaBoingBall]) {
        const dse = new Class();
        const size = { width: 64, height: 48 };
        play(dse, 'climax', 2, size);
        const before = dse.colors.next;
        play(dse, 'afterglow', 2, { ...size, from: 2 });
        assert.equal(dse.colors.next, dse.colors.worlds.length - 1, Class.name);
        play(dse, 'playing', 0.1, { ...size, from: 4, music: () => silence });
        assert.equal(dse.colors.next, before, Class.name);
    }
});

test('tech-tech: the logo is there from the first second and stays inside the picture', () => {
    for (const [width, height] of [[455, 256], [118, 256]]) {
        const dse = new AmigaTechTech();
        play(dse, 'playing', BEATS * 7, {
            width, height,
            each(screen, t) {
                if (t < 1 || Math.round(t * 50) % 10 !== 0) return;
                let lines = 0;
                for (let line = 0; line < height; line++) if (screen.colorsOf(line * width, (line + 1) * width).size > 3) lines++;
                assert.ok(lines > height * 0.3, `${lines} Zeilen bei ${t}`);
                for (let line = 0; line < height; line++) {
                    assert.equal(screen.pixels[line * width], screen.pixels[line * width + 1], 'links bleibt ein Rand');
                }
            }
        });
    }
});

test('tech-tech: names one chip after the other', () => {
    const dse = new AmigaTechTech();
    const words = new Set();
    play(dse, 'playing', BEATS * 34, { width: 40, height: 24, each: () => words.add(dse.logo.word) });
    assert.deepEqual([...words], ['PAULA', 'DENISE', 'AGNUS', 'COPPER', 'BLITTER']);
});

test('rotozoomer: the second layer only opens in the climax', () => {
    const dse = new AmigaRotoZoomer();
    play(dse, 'buildup', 2);
    assert.equal(dse.depth, 0);
    play(dse, 'climax', 3, { from: 2 });
    assert.ok(dse.depth > 0.95);
});

test('sunset: tension lifts the sun, the afterglow sinks it, and the water repeats the sky', () => {
    const dse = new AmigaRetroSunset();
    play(dse, 'playing', 4);
    const low = dse.sunHeight;
    play(dse, 'climax', 4, { from: 4 });
    assert.ok(dse.sunHeight > low + 0.5);
    const screen = play(dse, 'climax', 0.02, { from: 8, music: () => silence });
    const average = (line) => {
        const row = screen.pixels.subarray(line * 320, (line + 1) * 320);
        return row.reduce((sum, color) => sum + brightness(color), 0) / 320;
    };
    assert.ok(average(165) > average(250) + 5, 'unter dem Horizont spiegelt sich der helle Himmel, vorn der dunkle');
    play(dse, 'afterglow', 5, { from: 8.02 });
    assert.ok(dse.sunHeight < -1.1);
});

test('Paula: samples fall as fast as AUDxPER says and stop with their DMA channel', () => {
    const regs = new Uint8Array(33);
    const setChannel = (channel, period, volume) => regs.set([0, 0, 0, 0, period >> 8, period & 255, volume], channel * 7);
    setChannel(0, 856, 64);
    setChannel(1, 428, 64);
    setChannel(2, 428, 64);
    setChannel(3, 0, 0);
    regs[31] = 0b1011;
    const dse = new PaulaSiliconBg();
    play(dse, 'playing', 1, { width: 96, height: 64, music: (t) => ({ ...musicAt(t), regs }) });
    const [slow, fast, stopped, silent] = dse.fallen;
    assert.ok(Math.abs(fast / slow - 2) < 0.001);
    assert.equal(stopped, 0);
    assert.equal(silent, 0);
});

test('parallax ground: every strip is faster than the one behind it', () => {
    const dse = new AmigaParallaxGround();
    play(dse, 'playing', 0.1);
    const speeds = dse.strips.list.map((strip) => strip.near);
    for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] > speeds[i - 1]);
    const { list } = dse.strips;
    assert.equal(list.at(-1).end, dse.strips.depth);
    for (let i = 1; i < list.length; i++) assert.ok(list[i].base <= list[i - 1].end, 'keine Lücke zwischen den Streifen');
});

test('voxel hills: the camera never dives into the ground, and new land only comes from afar', () => {
    const dse = new AmigaVoxelHills();
    let lands = 0;
    play(dse, 'climax', 40, {
        width: 32, height: 32,
        each() {
            assert.ok(dse.eye > dse.heightAt(dse.x, dse.z) * 34 + 1, `Auge ${dse.eye}`);
            if (dse.nextLand === dse.lastSeen) return;
            dse.lastSeen = dse.nextLand;
            assert.ok(lands++ === 0 || dse.seam > dse.z + 100);
        }
    });
    assert.ok(lands >= 3);
});

test('glenz: neighbouring triangles share an edge without gap or overlap', () => {
    const dse = new AmigaCube();
    play(dse, 'playing', 0.02, { width: 60, height: 60 });
    dse.planes.fill(0);
    const corners = [[3.2, 4.7], [51.6, 8.1], [47.3, 55.9], [7.9, 41.4]];
    dse.fill(corners[0], corners[1], corners[2], 1);
    dse.fill(corners[0], corners[2], corners[3], 2);
    assert.ok(!dse.planes.includes(3), 'kein Pixel gehört beiden');
    for (let line = 6; line < 54; line++) {
        const row = dse.planes.subarray(line * 60, (line + 1) * 60);
        const [first, last] = [row.findIndex(Boolean), row.findLastIndex(Boolean)];
        if (first >= 0) assert.ok(row.subarray(first, last + 1).every(Boolean), `Lücke in Zeile ${line}`);
    }
});

test('glenz: the inner body appears with the tension', () => {
    const dse = new AmigaCube();
    play(dse, 'playing', 1);
    assert.equal(dse.core, 0);
    play(dse, 'climax', 2, { from: 1 });
    assert.ok(dse.core > 0.9);
});

test('boing ball: learns the tempo and lands on the beat', () => {
    for (const beatSeconds of [0.4, 0.48, 0.66]) {
        const dse = new AmigaBoingBall();
        const landings = [];
        play(dse, 'playing', 14, {
            width: 64, height: 48, beatSeconds,
            each(_, t) { if (dse.landing === dse.time) landings.push(t); }
        });
        for (const t of landings.filter((time) => time > 5)) {
            const off = Math.abs(t / beatSeconds - Math.round(t / beatSeconds)) * beatSeconds;
            assert.ok(off < 0.05, `${beatSeconds} s: Aufschlag bei ${t.toFixed(2)}, ${off.toFixed(3)} s daneben`);
        }
        assert.ok(landings.length > 8);
    }
});

test('boing ball: keeps bouncing without any beat', () => {
    const dse = new AmigaBoingBall();
    play(dse, 'playing', 5, { music: () => silence });
    assert.ok(dse.landing > 3);
});

test('twister: a quarter turn always runs over at least two dozen lines', () => {
    const dse = new AmigaTwister();
    play(dse, 'climax', 4);
    assert.ok(Math.PI / 2 / 0.062 > 24);
    assert.ok(dse.tight <= 0.062);
});

test('vector balls: 56 balls in every formation, painted from back to front', () => {
    const dse = new AmigaVectorBalls();
    const formations = new Set();
    play(dse, 'climax', BEATS * 21, {
        width: 96, height: 72,
        each() {
            formations.add(dse.formation);
            assert.equal(new Set(dse.balls.map(({ ball }) => ball)).size, 56);
            for (let i = 1; i < 56; i++) assert.ok(dse.balls[i].z <= dse.balls[i - 1].z);
            assert.ok(dse.place.every((value) => Math.abs(value) < 1.4));
        }
    });
    assert.equal(formations.size, 5);
});

test('castle: one rocket per accepted beat, harder beats bigger, the pool never grows', () => {
    const burst = (strength) => {
        const dse = new AmigaCastleFireworks();
        play(dse, 'playing', 0.02, { strength });
        assert.equal(dse.burstCursor, 1);
        return dse.bursts[0];
    };
    const [soft, medium, hard] = [0.2, 0.5, 0.9].map(burst);
    assert.ok(soft.radiusFactor < medium.radiusFactor && medium.radiusFactor < hard.radiusFactor);
    assert.ok(soft.particleCount < medium.particleCount && medium.particleCount < hard.particleCount);

    const dse = new AmigaCastleFireworks();
    const strikes = [];
    play(dse, 'climax', 8, {
        width: 96, height: 64, beatSeconds: 0.15,
        each(_, t) { if (dse.lightningAge === 0) strikes.push(t); }
    });
    assert.equal(dse.bursts.length, MAX_FIREWORK_BURSTS);
    assert.ok(strikes.length > 2);
    for (let i = 1; i < strikes.length; i++) assert.ok(strikes[i] - strikes[i - 1] >= 0.89, 'Blitze brauchen Abstand');
});

test('castle: the lake mirrors what stands on its shore', () => {
    const dse = new AmigaCastleFireworks();
    const screen = new AmigaScreen(455, 256);
    dse.render(screen.ctx, 455, 256, 0, 'playing', 0, silence);
    const lake = 195 * 455;
    const before = screen.pixels.slice(lake, lake + 455);
    const drawCastle = dse.drawCastle;
    dse.drawCastle = (...scene) => {
        drawCastle.apply(dse, scene);
        dse.rect(100, 120, 260, 60, 23); // weiße Wand über dem Ufer
    };
    const lit = new AmigaScreen(455, 256);
    dse.render(lit.ctx, 455, 256, 0.02, 'playing', 0, silence);
    const sum = (row) => row.reduce((light, color) => light + brightness(color), 0);
    assert.ok(sum(lit.pixels.subarray(lake, lake + 455)) > sum(before) * 1.5);
});
