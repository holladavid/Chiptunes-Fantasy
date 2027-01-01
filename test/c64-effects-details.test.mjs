// Besonderheiten einzelner C64-Effekte
import test from 'node:test';
import assert from 'node:assert/strict';

import { C64BorderRasters } from '../js/visuals/dse/c64/border-rasters.js';
import { C64DanceFloor } from '../js/visuals/dse/c64/dance-floor.js';
import { C64FireWall } from '../js/visuals/dse/c64/fire-wall.js';
import { C64RasterRoad } from '../js/visuals/dse/c64/raster-road.js';
import { C64RasterTunnel } from '../js/visuals/dse/c64/raster-tunnel.js';
import { C64RetroSunset } from '../js/visuals/dse/c64/retro-sunset.js';
import { C64SineScroller } from '../js/visuals/dse/c64/sine-scroller.js';
import { C64VectorStar } from '../js/visuals/dse/c64/vector-star.js';
import { ChunkyPlasma } from '../js/visuals/dse/c64/chunky-plasma.js';
import { SidSiliconBg } from '../js/visuals/dse/c64/sid-silicon-bg.js';
import { SetlistManager } from '../js/visuals/dj/setlist-manager.js';
import { C64Screen, NOTHING, musicAt, play, silence } from './helpers/c64-screen.mjs';

const BEATS = 0.48;

test('the colour world changes once per bar, on the beat, and never from a lingering envelope', () => {
    for (const [Class, read] of [
        [C64RasterTunnel, (dse) => dse.colors.next],
        [C64FireWall, (dse) => dse.colors.next],
        [ChunkyPlasma, (dse) => dse.paletteIndex],
        [C64VectorStar, (dse) => dse.colors.next],
        [C64SineScroller, (dse) => dse.colors.next],
        [C64RasterRoad, (dse) => dse.nextLand],
        [C64BorderRasters, (dse) => dse.rotation]
    ]) {
        const dse = new Class();
        const seen = [];
        play(dse, 'playing', BEATS * 7 + 0.1, { each: (_, t) => seen.push([t, read(dse)]) });
        const changes = seen.filter(([, value], i) => i > 0 && value !== seen[i - 1][1]).map(([t]) => t);
        assert.equal(changes.length, 2, `${Class.name}: ${changes}`);
        assert.ok(Math.abs(changes[0] - BEATS * 3) < 0.021 && Math.abs(changes[1] - BEATS * 7) < 0.021, `${Class.name}: ${changes}`);

        const held = new Class();
        const stuck = (t) => ({ ...musicAt(t), beatStarted: false, beatCount: 8, beat: [1], beatImpulse: [0.9] });
        const start = read(held);
        play(held, 'playing', 1, { music: stuck });
        assert.equal(read(held), start, Class.name);
    }
});

test('afterglow cools down and the old colours return afterwards', () => {
    for (const [Class, calm] of [[C64RasterTunnel, 0], [C64FireWall, 0], [C64SineScroller, 0], [C64VectorStar, 4]]) {
        const dse = new Class();
        play(dse, 'climax', BEATS * 5);
        const before = dse.colors.next;
        play(dse, 'afterglow', 2, { from: BEATS * 5 });
        assert.equal(dse.colors.next, calm, Class.name);
        play(dse, 'playing', 0.1, { from: BEATS * 5 + 2, music: () => silence });
        assert.equal(dse.colors.next, before, Class.name);
    }
});

test('tunnel: each ring keeps the loudness of its voice from the moment it appeared', () => {
    const tunnel = new C64RasterTunnel();
    play(tunnel, 'playing', 1, { music: () => silence });
    assert.deepEqual([...tunnel.ringLight], new Array(32).fill(0));
    const farBefore = tunnel.farRing;
    play(tunnel, 'playing', 2, { from: 1, music: () => ({ ...silence, smooth: [1, 0, 0] }) });
    assert.ok(tunnel.farRing > farBefore + 3);
    for (let ring = farBefore + 1; ring <= tunnel.farRing; ring++) assert.equal(tunnel.ringLight[ring % 32], ring % 3 === 0 ? 3 : 0);
});

test('tunnel: rapid beats brighten the latest light ring instead of sending a second one', () => {
    const tunnel = new C64RasterTunnel();
    play(tunnel, 'climax', 3, { beatSeconds: 0.15 });
    const depths = tunnel.pulses.filter((pulse) => pulse.isActive).map((pulse) => pulse.depth).sort((a, b) => a - b);
    assert.ok(depths.length >= 1);
    for (let i = 1; i < depths.length; i++) assert.ok(depths[i] - depths[i - 1] > 4, depths.join(', '));
});

test('fire: loud voices burn higher over their own third, and resizing keeps the fire', () => {
    const fire = new C64FireWall();
    play(fire, 'playing', 4, { music: () => ({ ...silence, smooth: [1, 0, 0] }) });
    const heatOf = (from, to) => {
        let sum = 0;
        for (let row = 0; row < fire.rows; row++) for (let x = Math.floor(from * fire.columns); x < Math.floor(to * fire.columns); x++) sum += fire.heat[row * fire.columns + x];
        return sum;
    };
    assert.ok(heatOf(0, 1 / 3) > heatOf(2 / 3, 1) * 1.3);
    const heat = heatOf(0, 1) / fire.heat.length;
    fire.resize(92, 200);
    assert.ok(Math.abs(heatOf(0, 1) / fire.heat.length / heat - 1) < 0.15);
});

test('sunset: tension raises the sun, afterglow sinks it and brings the night', () => {
    const sunset = new C64RetroSunset();
    play(sunset, 'playing', 4);
    const low = sunset.sunHeight;
    play(sunset, 'climax', 4, { from: 4 });
    assert.ok(sunset.sunHeight > low + 0.5);
    play(sunset, 'afterglow', 5, { from: 8 });
    assert.ok(sunset.sunHeight < -1 && sunset.night > 0.9);
});

test('sunset: above the sun the sky changes colour only from line to line, like a raster interrupt', () => {
    const screen = play(new C64RetroSunset(), 'playing', 3, { music: () => silence });
    for (let y = 0; y < 12; y++) assert.equal(screen.colorsOf(y * 320, (y + 1) * 320).size, 1, `Zeile ${y}`);
});

test('star: spikes stretch with their voice', () => {
    const reach = (smooth) => {
        const star = new C64VectorStar();
        play(star, 'playing', 1, { music: () => ({ ...silence, smooth }) });
        return star.space.slice(8).map((point) => Math.hypot(...point));
    };
    const quiet = reach([0, 0, 0]);
    const first = reach([1, 0, 0]);
    assert.ok(first[0] > quiet[0] + 0.3 && first[1] > quiet[1] + 0.3);
    assert.ok(Math.abs(first[2] - quiet[2]) < 0.01);
});

test('scroller: names the tune and leaves out what nobody knows', () => {
    const scroller = new C64SineScroller();
    assert.ok(!scroller.text.includes('NOW PLAYING'));
    scroller.announceTrack({ name: 'Commando', author: 'Rob Hubbard' });
    assert.ok(scroller.text.includes('NOW PLAYING: COMMANDO BY ROB HUBBARD'));
    scroller.announceTrack({ name: 'Jäger', author: 'Unknown' });
    assert.ok(scroller.text.includes('NOW PLAYING: JAGER * '), scroller.text);
    scroller.announceTrack(null);
    assert.ok(!scroller.text.includes('NOW PLAYING'));
});

test('scroller: the setlist announces every new tune', () => {
    const setlist = new SetlistManager();
    const heard = [];
    setlist.registeredDSEs.push({ metadata: { systems: ['c64'], lifecycle: 'managed' }, announceTrack: (track) => heard.push(track.name) });
    setlist.triggerPresenter({ activeDSEs: [] }, { system: 'c64' }, { name: 'Commando' });
    assert.deepEqual(heard, ['Commando']);
});

test('scroller: text runs out while stopping and keeps its place when the screen turns', () => {
    const scroller = new C64SineScroller();
    play(scroller, 'playing', 8);
    const place = scroller.scrollPos;
    play(scroller, 'playing', 0.02, { from: 8, width: 92 });
    assert.ok(Math.abs(scroller.scrollPos - place) < 0.2);
    play(scroller, 'playing', 0.02, { from: 8.02 });
    const last = play(scroller, 'stopping', 1.48, { from: 8.04 });
    assert.deepEqual([...last.colorsOf()], [NOTHING]);
});

test('road: beats send cars that never crowd each other; only the player drives red', () => {
    const road = new C64RasterRoad();
    let most = 0;
    play(road, 'climax', 12, {
        each() {
            const places = road.cars.filter((car) => car.isActive).map((car) => car.z).sort((a, b) => a - b);
            most = Math.max(most, places.length);
            for (let i = 1; i < places.length; i++) assert.ok(places[i] - places[i - 1] > 1, places.join(', '));
            assert.ok(road.speed <= 2.8);
            assert.ok(road.cars.every((car) => !car.isActive || (car.paint >= 1 && car.lane !== 1)));
        }
    });
    assert.ok(most >= 2);
});

test('dance floor: keeps its own time when no beat comes', () => {
    const floor = new C64DanceFloor();
    const lit = () => floor.heat.reduce((sum, heat) => sum + heat, 0);
    play(floor, 'playing', 1, { music: () => silence });
    assert.ok(lit() < 0.01);
    play(floor, 'playing', 1, { from: 1, music: () => silence });
    assert.ok(lit() > 0.5);
    assert.equal(floor.pattern, 0);
});

test('border: never thicker than a quarter of the picture, never more than eight balls', () => {
    for (const [width, height] of [[32, 32], [92, 200], [474, 200]]) {
        const border = new C64BorderRasters();
        play(border, 'climax', 3, { width, height });
        assert.ok(border.thickness <= Math.floor(Math.min(width, height) / 4));
        assert.ok(border.balls <= 8);
    }
});

test('SID silicon: the register file shows the bits the player has set', () => {
    const dse = new SidSiliconBg();
    const regs = new Uint8Array(33);
    regs[24] = 0b00001111;
    const music = (t) => ({ ...musicAt(t), regs });
    play(dse, 'playing', 1, { music });
    assert.deepEqual([...dse.shownRegs], [...regs.subarray(0, 25)]);
    assert.ok(dse.bitAge.every((age) => age === 0), 'ruhende Bits glühen nicht');
    regs[4] = 0x41;
    play(dse, 'playing', 0.02, { from: 1, music });
    assert.deepEqual([...dse.bitAge.subarray(32, 40)].map((age) => age > 0.9), [true, false, false, false, false, false, true, false]);
});
