import test from 'node:test';
import assert from 'node:assert/strict';

import { C64_PALETTE } from '../js/visuals/utils/hardware-constraints.js';
import { ColorField, FREE, LADDER, LadderWipe, Pace, Sprite, paintBall, rasterColor } from '../js/visuals/dse/c64/vic-kit.js';
import { C64Screen, NOTHING } from './helpers/c64-screen.mjs';

const brightness = (color) => {
    const [r, g, b] = C64_PALETTE[color];
    return 0.299 * r + 0.587 * g + 0.114 * b;
};

test('every ladder climbs from black to white without a step back', () => {
    for (const [name, ladder] of Object.entries(LADDER)) {
        assert.equal(ladder[0], 0);
        assert.equal(ladder.at(-1), 1);
        for (let i = 1; i < ladder.length; i++) assert.ok(brightness(ladder[i]) > brightness(ladder[i - 1]), `${name} Stufe ${i}`);
    }
});

test('a raster gradient mixes two neighbours over four lines', () => {
    const lines = (level) => [0, 1, 2, 3].map((y) => rasterColor(LADDER.BLUE, level, y));
    assert.deepEqual(lines(1), [6, 6, 6, 6]);
    assert.equal(lines(1.5).filter((color) => color === 14).length, 2);
    assert.deepEqual(lines(9), [1, 1, 1, 1]);
    assert.deepEqual(lines(-3), [0, 0, 0, 0]);
});

test('a colour field draws merged runs, leaves free cells alone and stops at an odd edge', () => {
    const field = new ColorField();
    field.fit(9, 2);
    assert.deepEqual([field.columns, field.rows], [5, 2]);
    field.cells.set([6, 6, FREE, 1, 1, 2, 2, 2, 2, 2]);
    const screen = new C64Screen(9, 2);
    field.draw(screen.ctx, 9);
    assert.equal(screen.calls, 3);
    assert.deepEqual([...screen.pixels.subarray(0, 9)], [6, 6, 6, 6, NOTHING, NOTHING, 1, 1, 1]);
});

test('a colour field hands all cells over at once where the surface can take them', () => {
    const field = new ColorField();
    field.fit(8, 2);
    const received = [];
    field.draw({ paintCells: (...args) => received.push(args) > 0, fillRect: () => assert.fail('doppelt gezeichnet') }, 8);
    assert.deepEqual(received, [[field, { left: 0, right: 4, first: 0, last: 2 }]]);
});

test('registered boxes are all that is drawn, and they are empty again in the next picture', () => {
    const field = new ColorField(1);
    field.fit(8, 4);
    const show = () => {
        const screen = new C64Screen(8, 4);
        field.draw(screen.ctx, 8);
        return screen.pixels.filter((color) => color !== NOTHING).length;
    };
    field.wipe();
    const box = field.use(1.4, -2, 3.2, 2);
    assert.deepEqual(box, { left: 1, right: 4, first: 0, last: 2 });
    field.cells.fill(5);
    assert.equal(show(), 6);
    field.wipe();
    assert.equal(field.cells[1], FREE);
    field.use(0, 0, 8, 4);
    assert.equal(show(), 32 - 6);
});

test('sprites scale, flip and respect the horizon', () => {
    const sprite = new Sprite(['1.', '12']);
    const screen = new C64Screen(8, 8);
    sprite.draw(screen.ctx, 2, 0, { 1: 7, 2: 5 }, 8, 8, { scaleX: 2, scaleY: 2, top: 2, flip: true });
    assert.deepEqual([...screen.pixels.subarray(2 * 8, 3 * 8)], [NOTHING, NOTHING, 5, 5, 7, 7, NOTHING, NOTHING]);
    assert.ok([...screen.pixels.subarray(0, 16)].every((color) => color === NOTHING));
});

test('balls are lit from the upper left and have a black rim', () => {
    const field = new ColorField();
    field.fit(40, 40);
    field.cells.fill(FREE);
    paintBall(field, 20, 20, 12, LADDER.BLUE);
    const at = (x, y) => field.cells[y * field.columns + (x >> 1)];
    assert.ok(brightness(at(16, 14)) > brightness(at(26, 28)));
    assert.equal(at(20, 7), 0);
    assert.equal(at(2, 2), FREE);
});

test('colour worlds move through the picture and wait out the afterglow', () => {
    const wipe = new LadderWipe([LADDER.BLUE, LADDER.FIRE, LADDER.GREEN]);
    const pace = new Pace();
    const screen = new C64Screen(8, 8);
    const step = (t, state) => {
        pace.step(screen.ctx, 8, 8, t, state, 0, undefined);
        wipe.follow(pace, 0);
    };
    step(0, 'playing');
    wipe.go(1);
    for (let t = 0.02; t < 0.3; t += 0.02) step(t, 'playing');
    assert.equal(wipe.at(0), LADDER.FIRE);
    assert.equal(wipe.at(0.95), LADDER.BLUE);
    for (let t = 0.3; t < 1; t += 0.02) step(t, 'playing');
    assert.equal(wipe.at(0.95), LADDER.FIRE);
    step(1.02, 'afterglow');
    assert.equal(wipe.next, 0);
    step(1.04, 'playing');
    assert.equal(wipe.next, 1);
});

test('the shared clock survives pauses, jumps back and broken input', () => {
    const pace = new Pace();
    const { ctx } = new C64Screen(8, 8);
    assert.equal(pace.step(ctx, 8, 8, 10, 'playing', 0, undefined), true);
    assert.equal(pace.dt, 0.02);
    pace.step(ctx, 8, 8, 60, 'playing', 0, undefined);
    assert.equal(pace.dt, 0.1);
    pace.step(ctx, 8, 8, 59, 'playing', 0, { tensionPct: NaN, beatImpulse: [NaN], beat: null });
    assert.equal(pace.dt, 0.02);
    assert.ok(Number.isFinite(pace.tension) && pace.impulse === 0);
    assert.equal(pace.step(null, 8, 8, 60, 'playing', 0, undefined), false);
});
