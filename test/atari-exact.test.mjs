// Die Exact-Fassungen der Atari-Effekte: derselbe Vertrag wie für die Show, dazu die Regeln der Hardware
import test from 'node:test';
import assert from 'node:assert/strict';

import { dseRegistry } from '../js/visuals/dse/registry.js';
import { ExactBobs } from '../js/visuals/dse/atari/exact/bobs.js';
import { HEIGHT, LINES, REGISTERS, ShifterScreen, TOP, WIDTH } from '../js/visuals/dse/atari/exact/shifter-screen.js';
import { AtariScreen, play } from './helpers/atari-screen.mjs';
import { luminance, testEffects, testStrobeGuard } from './helpers/effect-contract.mjs';

const CYCLES_PER_FRAME = 150000;       // ein PAL-Bild hat 160 256 Takte, den Rest bekommt die Musik
const WRITING_SHARE = 0.5;             // die andere Hälfte braucht der Prozessor zum Rechnen und Löschen
const CYCLES_PER_GROUP = 36;           // 16 Pixel, also acht Bytes, fertig aus dem Speicher kopiert
const LIGHT = Float32Array.from({ length: 0x778 }, (_, color) => luminance([(color >> 8) * 36, ((color >> 4) & 15) * 36, (color & 15) * 36]));
const ATARI = { Screen: AtariScreen, height: HEIGHT, lightOf: (color) => LIGHT[color] };
const PARTS = dseRegistry.filter(({ metadata }) => metadata.exact.atari)
    .map(({ metadata }) => ({ Class: metadata.exact.atari.Class, name: metadata.exact.atari.Class.name, layer: 'background' }));
const MANAGED = PARTS.filter(({ name }) => name !== 'ExactPresenter');

test('every Atari effect has an exact version', () => {
    const own = dseRegistry.filter(({ metadata }) => metadata.hardware.atari);
    assert.deepEqual(own.filter(({ metadata }) => !metadata.exact.atari).map(({ metadata }) => metadata.name), []);
    assert.equal(PARTS.length, 15);
});

testEffects(MANAGED, ATARI);
testStrobeGuard(PARTS, { ...ATARI, size: [WIDTH, HEIGHT] });

function watch(part, state, seconds, onFrame) {
    const { draw } = part.st;
    part.st.draw = function (...args) {
        onFrame(this);
        draw.apply(this, args);
    };
    play(part, state, seconds);
    part.st.draw = draw;
}

// Gruppen zu 16 Pixeln, in denen sich etwas geändert hat
function changedGroups(picture, before) {
    let groups = 0;
    for (let start = 0; start < picture.length; start += 16) {
        for (let at = start; at < start + 16; at++) {
            if (picture[at] === before[at]) continue;
            groups++;
            break;
        }
    }
    return groups;
}

for (const { Class, name } of PARTS) {
    test(`${name}: pixels and colours leave the 68000 half of its time`, () => {
        const part = new Class();
        const copies = new Map();
        const spent = [];
        for (const state of ['playing', 'climax']) {
            watch(part, state, 2, ({ picture, rasterCycles }) => {
                assert.ok(picture.every((register) => register < REGISTERS));
                const before = copies.get(picture);
                spent.push(rasterCycles + (before ? changedGroups(picture, before) * CYCLES_PER_GROUP : 0));
                copies.set(picture, picture.slice());
            });
        }
        const { frames } = Class;
        const settled = spent.slice(frames); // vorher werden die Bilder geladen
        const busiest = Math.max(...settled.map((_, at) => settled.slice(at, at + frames).reduce((sum, cycles) => sum + cycles, 0)));
        assert.ok(busiest <= CYCLES_PER_FRAME * WRITING_SHARE * frames, `${busiest} Takte in ${frames} Bildern`);
    });
}

test('endless bobs: three new ones a frame, and the chains still move', () => {
    const part = new ExactBobs();
    play(part, 'playing', 1);
    play(part, 'climax', 1, { from: 1 });
    let pasted = 0;
    const { paintBob } = part.motion;
    part.motion.paintBob = function (bob) {
        pasted++;
        return paintBob.call(this, bob);
    };
    const shown = new Set();
    let frames = 0;
    play(part, 'climax', 1, { from: 2, each: () => { shown.add(part.st.picture); frames++; } });
    assert.ok(Math.abs(pasted - 3 * frames) <= 6, `${pasted} Bobs in ${frames} Bildern`);
    assert.equal(shown.size, 8);
});

test('the chip model keeps 16 registers, changes them per line and shows register 0 in the border', () => {
    const st = new ShifterScreen();
    const show = (width = WIDTH, height = HEIGHT) => {
        const screen = new AtariScreen(width, height);
        st.draw(screen.ctx, width, height);
        return (x, y) => screen.pixels[y * width + x];
    };
    st.colors.set([0x123, 0x700]);
    st.picture[0] = st.picture[WIDTH] = 1;
    st.setColor(1, 1, 0x070);
    st.setColor(-TOP, 0, 0x007);
    let at = show();
    assert.deepEqual([at(0, 0), at(1, 0), at(0, 1)], [0x700, 0x007, 0x070]);
    at = show(WIDTH + 20, LINES + 10);
    assert.deepEqual([at(0, 0), at(10, TOP + 5), at(5, TOP + 5)], [0x007, 0x700, 0x007], 'der Rahmen hat Register 0');
    assert.equal(st.rasterCycles, 2 * 110);

    st.startFrame();
    assert.equal(st.rasterCycles, 0);
    for (let i = 0; i < REGISTERS + 1; i++) st.setColor(0, i === REGISTERS ? 0 : 1, i === REGISTERS ? 0x777 : 0x070);
    at = show();
    assert.deepEqual([at(0, 0), at(1, 0)], [0x070, 0x123], 'die siebzehnte Farbe kommt zu spät');
});

test('loading whole lines writes only the registers that change', () => {
    const st = new ShifterScreen();
    const registers = new Uint16Array(3 * REGISTERS).fill(0x111);
    registers[2 * REGISTERS + 4] = 0x222;
    st.loadLines(registers, { top: 10 });
    assert.deepEqual([...st.loadCount.subarray(TOP + 10, TOP + 13)], [REGISTERS, 0, 1]);
});
