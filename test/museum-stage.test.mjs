// Die Bühne des Museums: Vergleich, Röntgenblick in die Chip-Modelle und die Monitore der Halle
import test from 'node:test';
import assert from 'node:assert/strict';

import { exhibits, findExhibit } from '../js/content/exhibits.js';
import { createPart } from '../js/visuals/dse/casts.js';
import { ExhibitStage } from '../js/visuals/museum/exhibit-stage.js';
import { MonitorWall } from '../js/visuals/museum/monitor-wall.js';
import { inspect, paintXray } from '../js/visuals/museum/xray.js';
import { wordOf } from '../js/visuals/utils/pixel-surface.js';
import { musicAt } from './helpers/music.mjs';

const WIDTH = 420;
const HEIGHT = 300;
const WINDOW = wordOf('#ff9a3c');
const EDGE = wordOf('#2c5d8c');

// Leinwand, die nur mitzählt
function fakeCanvas() {
    const canvas = { width: 0, height: 0, calls: [] };
    const note = (name) => (...args) => { canvas.calls.push([name, ...args]); };
    const ctx = {
        canvas, fillStyle: '', imageSmoothingEnabled: true, globalAlpha: 1, paintCells: () => true,
        createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) })
    };
    for (const name of ['fillRect', 'clearRect', 'drawImage', 'putImageData', 'save', 'restore', 'beginPath', 'rect', 'clip']) ctx[name] = note(name);
    canvas.getContext = () => ctx;
    return canvas;
}

// Spielt die Exact-Fassung eines Exponats und röntgt sie.
function scan(id, { state = 'climax', seconds = 4, from = 0, part = null } = {}) {
    const exhibit = findExhibit(id);
    const played = part ?? createPart(exhibit.effect, 'exact', exhibit.system);
    const { ctx } = { ctx: fakeCanvas().getContext() };
    for (let frame = 0; frame < seconds * 50; frame++) {
        const t = from + frame * 0.02;
        played.render(ctx, WIDTH, HEIGHT, t, state, t, musicAt(t, { state, system: exhibit.system }));
    }
    const picture = { width: WIDTH, height: HEIGHT, pixels: new Uint32Array(WIDTH * HEIGHT) };
    paintXray(picture, played, exhibit.view);
    return { part: played, picture, exhibit };
}

const count = ({ pixels }, color) => pixels.reduce((sum, pixel) => sum + (pixel === color ? 1 : 0), 0);

// Nur der Bildspeicher, ohne die Farbregister am rechten Rand
const memoryOf = ({ pixels, area }) => {
    const rows = [];
    for (let y = area.top; y < area.top + area.height; y++) rows.push(...pixels.subarray(y * WIDTH + area.left, y * WIDTH + area.left + area.width));
    return rows;
};

test('the x-ray shows something different for every exhibit', () => {
    const seen = new Set();
    for (const { id } of exhibits) {
        const { picture, part } = scan(id);
        const colors = new Set(picture.pixels);
        assert.ok(colors.size >= 5, `${id}: nur ${colors.size} Farben`);
        seen.add(picture.pixels.join());
        const { memory, writes, sprites } = inspect(part);
        assert.ok(memory >= 0 && writes > 0 && sprites >= 0 && [memory, writes, sprites].every(Number.isInteger), id);
    }
    assert.equal(seen.size, exhibits.length);
});

test('raster bars: the memory is empty, the colours are all in the registers', () => {
    const { part, picture } = scan('raster-bars');
    assert.equal(inspect(part).memory, 0);
    assert.ok(new Set(memoryOf(picture)).size <= 2, 'leerer Speicher und das Raster der Zeichen');
    assert.ok(new Set(part.screen.background).size > 6, 'im Bild sind trotzdem viele Farben');
});

test('Boing Ball: the ball rests in memory, only the window moves', () => {
    const { part } = scan('boing-ball');
    const pixelsOf = () => part.screen.front.pixels.map((number) => (number > 0 ? 1 : 0)); // ohne die Karos
    const windowOf = () => `${part.screen.frontLeft[100]}/${part.screen.frontRow.findIndex((row) => row === 0)}`;
    const before = { pixels: pixelsOf(), window: windowOf() };
    const { picture } = scan('boing-ball', { part, from: 4, seconds: 0.2 });
    assert.deepEqual(pixelsOf(), before.pixels);
    assert.notEqual(windowOf(), before.window);
    assert.ok(count(picture, WINDOW) > 100, 'der Ausschnitt ist eingezeichnet');
});

test('Tech-Tech: the logo stays straight while the window bends', () => {
    const { part } = scan('tech-tech');
    const shown = [...part.screen.frontLeft].filter((_, at) => part.screen.frontRow[at] >= 0);
    assert.ok(new Set(shown).size > 10, 'jede Zeile steht woanders');
});

test('Kefrens bars: the whole curtain is a single line', () => {
    const { part } = scan('kefrens-bars');
    assert.equal(part.screen.front.height, 1);
});

test('unlimited bobs: eight pictures in memory, one of them on screen', () => {
    const { part, picture } = scan('unlimited-bobs');
    assert.equal(inspect(part).memory, 8 * 32000);
    assert.ok(count(picture, WINDOW) > 50, 'das gezeigte Bild ist markiert');
    assert.ok(count(picture, EDGE) > 300, 'die anderen sind umrandet');
});

test('sprites stand out because they are not in the picture memory', () => {
    const { part, picture } = scan('open-border');
    assert.equal(inspect(part).sprites, 8);
    assert.ok(count(picture, WINDOW) > 8 * 60);
});

test('the x-ray fits any stage', () => {
    for (const { id, view } of exhibits) {
        const { part } = scan(id, { seconds: 1 });
        for (const [width, height] of [[320, 200], [320, 256], [384, 272], [700, 256], [330, 480]]) {
            const picture = { width, height, pixels: new Uint32Array(width * height) };
            paintXray(picture, part, view);
            assert.ok(picture.pixels.every((pixel) => pixel !== 0), `${id}: Löcher bei ${width} × ${height}`);
        }
    }
});

// --- Bühne ---

function createDj(system) {
    const dj = { dt: 0.02, metricsWrapper: { regs: null }, monitor: { info: { system, isPlaying: true, sessionId: 1 }, dynamics: null } };
    dj.hear = (t) => {
        const music = musicAt(t, { system });
        dj.monitor.dynamics = {
            masterEnergy: [0.6], beatEnvelope: music.beat, beatImpulse: music.beatImpulse, beatStarted: music.beatStarted, beatCount: music.beatCount,
            beatStrength: music.beatStrength, beatLevel: music.beatLevel, transientPulse: [music.pulse], channelSmooth: music.smooth, rawEnergyState: 'playing'
        };
    };
    return dj;
}

function play(stage, dj, seconds, from = 0) {
    const canvas = fakeCanvas();
    for (let frame = 0; frame < seconds * 50; frame++) {
        dj.hear(from + frame * 0.02);
        canvas.calls.length = 0;
        stage.render(canvas.getContext(), 840, 600, dj);
    }
    return canvas.calls.filter(([name]) => name === 'drawImage').map(([, view]) => view);
}

test('the stage shows two versions side by side, or one version and its memory', () => {
    const stage = new ExhibitStage({ createCanvas: fakeCanvas });
    stage.show(findExhibit('glenz'));
    const dj = createDj('amiga');
    stage.split = 0.5;
    const { fantasy, exact } = stage.lanes;
    assert.deepEqual(play(stage, dj, 0.1), [fantasy.canvas, exact.canvas]);
    stage.mode = 'xray';
    assert.deepEqual(play(stage, dj, 0.1), [exact.canvas, stage.xray]);
    stage.split = 1;
    assert.deepEqual(play(stage, dj, 0.02), [exact.canvas], 'was verdeckt ist, wird nicht gezeichnet');
    assert.equal(exact.canvas.width, fantasy.canvas.width, 'beide in derselben Auflösung, sonst passen sie nicht zusammen');
    stage.show(null);
    assert.deepEqual(play(stage, dj, 0.02), []);
});

test('the exhibit stops with the music, but never starts in the dark', () => {
    const stage = new ExhibitStage({ createCanvas: fakeCanvas });
    stage.show(findExhibit('plasma'));
    const dj = createDj('c64');
    dj.monitor.info.isPlaying = false;
    play(stage, dj, 4);
    assert.ok(stage.time > 2 && stage.time < 3, 'läuft auch in der Stille an und bleibt dann stehen');
    const { time } = stage;
    dj.monitor.info.isPlaying = true;
    play(stage, dj, 1, 4);
    assert.ok(stage.time > time + 0.9);
});

test('an exhibit that needs a head start has one', () => {
    const stage = new ExhibitStage({ createCanvas: fakeCanvas });
    stage.show(findExhibit('sine-scroller'));
    play(stage, createDj('c64'), 0.02);
    assert.ok(stage.time >= 5);
});

// --- Halle ---

test('the monitors take turns, and the one you look at never waits', () => {
    const wall = new MonitorWall(exhibits, exhibits.map(fakeCanvas));
    const drawn = wall.monitors.map(() => 0);
    wall.monitors.forEach((monitor, index) => { monitor.draw = () => { drawn[index]++; }; });
    const { now } = performance;
    let clock = 0;
    performance.now = () => (clock += 2); // zwei Millisekunden je Abfrage: Nach zweien ist das Budget verbraucht
    try {
        wall.render(0, {});
        assert.deepEqual(new Set(drawn), new Set([0]), 'unsichtbare Monitore kosten nichts');
        wall.monitors.forEach((_, index) => wall.setVisible(index, true));
        wall.wake(3);
        for (let frame = 0; frame < 60; frame++) wall.render(frame * 0.016, {});
    } finally {
        performance.now = now;
    }
    assert.equal(drawn[3], 60);
    const others = drawn.filter((_, index) => index !== 3);
    assert.ok(Math.min(...others) >= 9 && Math.max(...others) - Math.min(...others) <= 1, drawn.join(' '));
});

test('for visitors who prefer less motion only the monitor in front of them moves', () => {
    const wall = new MonitorWall(exhibits, exhibits.map(fakeCanvas), { isCalm: true });
    const drawn = wall.monitors.map(() => 0);
    wall.monitors.forEach((monitor, index) => {
        monitor.draw = () => { drawn[index]++; monitor.hasPicture = true; };
        wall.setVisible(index, true);
    });
    for (let frame = 0; frame < 30; frame++) wall.render(frame * 0.016, {});
    assert.deepEqual(new Set(drawn), new Set([1]));
    wall.wake(5);
    for (let frame = 0; frame < 10; frame++) wall.render(1 + frame * 0.016, {});
    assert.equal(drawn[5], 11);
    assert.equal(drawn[4], 1);
});
