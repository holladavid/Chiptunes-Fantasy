// Besonderheiten einzelner Atari-Effekte
import test from 'node:test';
import assert from 'node:assert/strict';

import { AtariBobs } from '../js/visuals/dse/atari/lissajous-bobs.js';
import { AtariDotTorus } from '../js/visuals/dse/atari/dot-torus.js';
import { AtariEnchantedCastle } from '../js/visuals/dse/atari/enchanted-castle.js';
import { AtariFlatShadedTrio, solids } from '../js/visuals/dse/atari/flat-shaded-trio.js';
import { AtariJuliaCycler } from '../js/visuals/dse/atari/julia-cycler.js';
import { AtariLaserGrid } from '../js/visuals/dse/atari/laser-grid.js';
import { AtariLineRibbons } from '../js/visuals/dse/atari/line-ribbons.js';
import { AtariMetaBlobs } from '../js/visuals/dse/atari/meta-blobs.js';
import { AtariPondRipples } from '../js/visuals/dse/atari/pond-ripples.js';
import { AtariRetroSunset } from '../js/visuals/dse/atari/retro-sunset.js';
import { WireframeMorph } from '../js/visuals/dse/atari/wireframe-morph.js';
import { YmSiliconBg, envelope, noteOf } from '../js/visuals/dse/atari/ym-silicon-bg.js';
import { musicAt, play, silence } from './helpers/atari-screen.mjs';

const BEATS = 0.48;
const SMALL = { width: 64, height: 48 };
const quiet = { music: () => silence };

test('the colour world changes on the beat of a full bar, never from a lingering envelope', () => {
    for (const Class of [
        AtariBobs, AtariDotTorus, AtariFlatShadedTrio, AtariJuliaCycler, AtariLaserGrid, AtariLineRibbons,
        AtariMetaBlobs, AtariPondRipples, WireframeMorph, YmSiliconBg
    ]) {
        const dse = new Class();
        const seen = [];
        play(dse, 'playing', BEATS * 15 + 0.1, { ...SMALL, each: (_, t) => seen.push([t, dse.colors.next]) });
        const changes = seen.filter(([, value], i) => i > 0 && value !== seen[i - 1][1]).map(([t]) => t / BEATS + 1);
        assert.ok(changes.length > 0, Class.name);
        for (const beat of changes) assert.ok(Math.abs(beat - Math.round(beat)) < 0.05 && Math.round(beat) % 8 === 0, `${Class.name}: Schlag ${beat}`);

        const held = new Class();
        const stuck = (t) => ({ ...musicAt(t), beatStarted: false, beatCount: 16, beat: [1], beatImpulse: [0.9] });
        play(held, 'playing', 1, { ...SMALL, music: stuck });
        assert.equal(held.colors.next, 0, Class.name);
    }
});

test('afterglow cools down and the old colours return afterwards', () => {
    for (const Class of [AtariBobs, AtariDotTorus, AtariJuliaCycler, AtariLaserGrid, AtariMetaBlobs, AtariRetroSunset, YmSiliconBg]) {
        const dse = new Class();
        play(dse, 'climax', 2, SMALL);
        const before = dse.colors.next;
        play(dse, 'afterglow', 2, { ...SMALL, from: 2 });
        assert.equal(dse.colors.next, dse.colors.worlds.length - 1, Class.name);
        play(dse, 'playing', 0.1, { ...SMALL, ...quiet, from: 4 });
        assert.equal(dse.colors.next, before, Class.name);
    }
});

test('bobs: three chains, painted from back to front, twice as dense in the climax', () => {
    const dse = new AtariBobs();
    const visible = () => dse.bobs.filter(({ radius }) => radius > 0).length;
    play(dse, 'playing', 3);
    assert.equal(visible(), 48);
    play(dse, 'climax', 4, { from: 3 });
    assert.ok(visible() > 90);
    for (let i = 1; i < dse.bobs.length; i++) assert.ok(dse.bobs[i].z <= dse.bobs[i - 1].z);
});

test('ribbons: a PAL frame adds one line and leaves the older ones where they are', () => {
    const dse = new AtariLineRibbons();
    play(dse, 'playing', 2);
    const before = dse.trail.map(({ points }) => [...points]);
    play(dse, 'playing', 0.02, { from: 2 });
    assert.equal(dse.trail.length, 28);
    assert.deepEqual(dse.trail.slice(1).map(({ points }) => [...points]), before.slice(0, 27));
    assert.notDeepEqual([...dse.trail[0].points], before[0]);
});

test('flat shading: every solid is closed, convex and fits the unit sphere', () => {
    assert.equal(solids().length, 9);
    for (const { corners, faces } of solids()) {
        const edges = new Map();
        for (const { around, normal } of faces) {
            around.forEach((from, i) => {
                const key = [from, around[(i + 1) % around.length]].sort((a, b) => a - b).join();
                edges.set(key, (edges.get(key) ?? 0) + 1);
            });
            const far = (corner) => corner.reduce((sum, value, axis) => sum + value * normal[axis], 0);
            const face = far(corners[around[0]]);
            assert.ok(corners.every((corner) => far(corner) <= face + 1e-6));
        }
        assert.ok([...edges.values()].every((count) => count === 2), 'jede Kante gehört zu genau zwei Flächen');
        assert.equal(corners.length - edges.size + faces.length, 2, 'Eulerscher Polyedersatz');
        assert.ok(corners.every((corner) => Math.hypot(...corner) < 1 + 1e-9));
    }
});

test('flat shading: the three bodies never collide', () => {
    const dse = new AtariFlatShadedTrio();
    play(dse, 'climax', 12, {
        width: 356,
        each() {
            for (const [a, b] of [[0, 1], [1, 2], [0, 2]].map((pair) => pair.map((i) => dse.bodies[i]))) {
                const depth = (a.z - b.z) * 200 * 0.66;
                assert.ok(Math.hypot(a.x - b.x, a.y - b.y, depth) > (a.size + b.size) * 0.75);
            }
        }
    });
});

test('wireframe: 42 corners morph through six forms and stretch with their voice', () => {
    const loud = (voice) => (t) => ({ ...musicAt(t), beatStarted: false, beatCount: 0, beatImpulse: [0], beat: [0], smooth: [0, 1, 2].map((i) => (i === voice ? 1 : 0)) });
    const reach = [0, 1].map((voice) => {
        const dse = new WireframeMorph();
        play(dse, 'playing', 1, { music: loud(voice) });
        assert.equal(dse.points.length, 42);
        return Math.hypot(dse.points[0][0] - 160, dse.points[0][1] - 94);
    });
    assert.ok(reach[0] > reach[1] * 1.15, 'Ecke 0 gehört zu Stimme A');
    const dse = new WireframeMorph();
    const forms = new Set();
    play(dse, 'playing', BEATS * 24, { ...SMALL, each: () => forms.add(dse.form) });
    assert.equal(forms.size, 6);
});

test('blobs: a loud voice blows up its blob, and the wax never fills the picture', () => {
    const radius = (level) => {
        const dse = new AtariMetaBlobs();
        play(dse, 'playing', 1, { music: () => ({ ...silence, smooth: [level, 0, 0] }) });
        return dse.blobs[0].radius;
    };
    assert.ok(radius(1) > radius(0) * 1.25);
    const dse = new AtariMetaBlobs();
    play(dse, 'climax', 12, {
        ...SMALL,
        each() {
            const wax = dse.field.cells.filter((register) => register > 4).length / dse.field.cells.length;
            assert.ok(wax > 0.05 && wax < 0.8, `${wax}`);
        }
    });
});

test('julia: only half the picture is calculated, the rest is its mirror image', () => {
    const dse = new AtariJuliaCycler();
    play(dse, 'playing', 1);
    const { lower, upper, shares } = dse;
    for (const cells of [lower, upper, shares]) assert.ok(cells.every((value, i) => value === cells[cells.length - 1 - i]));
    assert.ok(new Set(shares).size > 1000, 'weiche Verläufe statt Stufen');
});

test('julia: between two forms only the palette moves', () => {
    const dse = new AtariJuliaCycler();
    let repainted = 0;
    let recoloured = 0;
    let [cells, registers] = [[], []];
    play(dse, 'playing', 1, {
        each() {
            if (Buffer.compare(Buffer.from(cells), Buffer.from(dse.field.cells)) !== 0) repainted++;
            if (dse.field.registers.some((color, i) => color !== registers[i])) recoloured++;
            [cells, registers] = [dse.field.cells.slice(), dse.field.registers.slice()];
        }
    });
    assert.ok(repainted <= 26, `${repainted} von 50 Bildern neu gemalt`);
    assert.ok(recoloured > repainted);
});

test('laser grid: the ride only changes the palette, not a single pixel in screen memory', () => {
    const dse = new AtariLaserGrid();
    Object.defineProperty(dse, 'sway', { get: () => 0.4, set() {} });   // geradeaus, ohne Kurve
    play(dse, 'playing', 1);
    const [cells, registers] = [dse.field.cells.slice(), dse.field.registers.slice()];
    play(dse, 'playing', 0.3, { from: 1 });
    assert.deepEqual(dse.field.cells, cells);
    assert.notDeepEqual(dse.field.registers, registers);
});

test('pond: a drop spreads evenly in all directions and dies down', () => {
    const dse = new AtariPondRipples();
    dse.drop(63 / 127, 27 / 55, 2, 1);
    const at = (dx, dz) => dse.water[(27 + dz) * 128 + 63 + dx];
    const strongest = () => dse.water.reduce((high, value) => Math.max(high, Math.abs(value)), 0);
    for (let step = 0; step < 12; step++) dse.flow();
    for (const [dx, dz] of [[7, 0], [5, 4]]) {
        for (const [x, z] of [[-dx, dz], [dx, -dz], [-dx, -dz], [dz, dx]]) assert.ok(Math.abs(at(x, z) - at(dx, dz)) < 1e-6);
    }
    const early = strongest();
    for (let step = 0; step < 400; step++) dse.flow();
    assert.ok(early > 0.05 && strongest() < early * 0.05);
});

test('YM2149: all envelope shapes run as the data sheet draws them', () => {
    const shapes = { 0: [1, 0, 0, 0], 4: [0, 0, 0, 0], 8: [1, 1, 1, 1], 9: [1, 0, 0, 0], 10: [1, 0, 1, 0], 11: [1, 1, 1, 1], 12: [0, 0, 0, 0], 13: [0, 1, 1, 1], 14: [0, 1, 0, 1], 15: [0, 0, 0, 0] };
    for (const [shape, starts] of Object.entries(shapes)) {
        starts.forEach((start, cycle) => assert.equal(Math.round(envelope(Number(shape), cycle + 0.001)), start, `Form ${shape}, Durchlauf ${cycle}`));
    }
    assert.ok(envelope(8, 0.5) > 0.4 && envelope(8, 0.5) < 0.6);
});

test('YM2149: the scopes show the real pitch, and R13 = 255 keeps the envelope', () => {
    assert.deepEqual([440, 261.63, 125000 / 119].map(noteOf), ['A-4', 'C-4', 'C-6']);
    const regs = new Uint8Array(32);
    regs.set([284 & 255, 284 >> 8, 142, 0, 0, 0, 0, 0x3c, 15, 15, 0, 0, 0, 10]);
    const dse = new YmSiliconBg();
    const play1 = (from) => play(dse, 'playing', 0.1, { from, width: 356, music: (t) => ({ ...musicAt(t), regs }) });
    play1(0);
    const trace = dse.traces[(dse.newest + 3) % 4];
    const turns = (from, to) => Array.from({ length: to - from - 1 }, (_, i) => trace[from + i] !== trace[from + i + 1]).filter(Boolean).length;
    const [low, high] = [turns(22, 115), turns(130, 223)];
    assert.ok(Math.abs(high / low - 2) < 0.25, `eine Oktave höher schwingt doppelt so schnell: ${low}, ${high}`);
    assert.equal(dse.shape, 10);
    regs[13] = 255;
    play1(0.1);
    assert.equal(dse.shape, 10);
});

test('YM2149: the noise register is the 17 bit LFSR of the chip', () => {
    const dse = new YmSiliconBg();
    const seen = new Set();
    let steps = 0;
    for (let value = 1; !seen.has(value); steps++) {
        seen.add(value);
        dse.noise = value;
        dse.noiseClock = 1;
        dse.pace.dt = 0;
        dse.listen(undefined);
        value = dse.noise;
    }
    assert.equal(steps, 2 ** 17 - 1);
});

test('sunset: tension lifts the sun into the gate, the afterglow turns it into the moon', () => {
    const dse = new AtariRetroSunset();
    play(dse, 'playing', 4);
    const low = dse.sunHeight;
    play(dse, 'climax', 6, { from: 4 });
    assert.ok(dse.sunHeight > low + 0.4);
    play(dse, 'afterglow', 2, { from: 10 });
    assert.equal(dse.colors.next, 2);
});

test('sunset: the fighter bows, fights with the music and never leaves the yard', () => {
    const dse = new AtariRetroSunset();
    play(dse, 'starting', 0.5);
    assert.equal(dse.fighter.name, 'BOW_OPEN');
    const moves = new Set();
    play(dse, 'climax', 40, { from: 0.5, each() { moves.add(dse.fighter.name); assert.ok(Math.abs(dse.fighter.place) <= 0.95); } });
    assert.ok(['SPLIT_KICK', 'FLYING_KICK', 'BACKFLIP', 'HIGH_KICK'].filter((move) => moves.has(move)).length >= 3, [...moves].join());
    play(dse, 'stopping', 1.2, { from: 40.5 });
    assert.equal(dse.fighter.name, 'BOW_CLOSE');

    const soft = new AtariRetroSunset();
    play(soft, 'playing', 20, { strength: 0.2, each: () => assert.equal(soft.fighter.jump, 0) });
});

test('castle: the picture stands still, only sky, light and snow move', () => {
    const dse = new AtariEnchantedCastle();
    play(dse, 'playing', 1);
    const still = dse.still.cells.slice();
    play(dse, 'climax', 3, { from: 1 });
    assert.deepEqual(dse.still.cells, still);
    assert.ok(dse.scenery.castle.windows.length >= 5);
    assert.ok(dse.eclipse > 0.8);
});

test('castle: lightning keeps its distance and the rocket pool never grows', () => {
    const dse = new AtariEnchantedCastle();
    const strikes = [];
    play(dse, 'climax', 8, { ...SMALL, beatSeconds: 0.15, each(_, t) { if (dse.strikeAge <= 0.02) strikes.push(t); } });
    assert.equal(dse.bursts.length, 6);
    assert.ok(strikes.length > 2);
    for (let i = 1; i < strikes.length; i++) assert.ok(strikes[i] - strikes[i - 1] >= 0.89);
});
