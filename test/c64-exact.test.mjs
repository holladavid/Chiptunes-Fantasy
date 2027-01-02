// Die Exact-Fassungen der C64-Effekte: derselbe Vertrag wie für die Show, dazu die Regeln der Hardware
import test from 'node:test';
import assert from 'node:assert/strict';

import { dseRegistry } from '../js/visuals/dse/registry.js';
import { SPRITES_PER_LINE, SPRITE_HEIGHT, TEXT, VicScreen, spriteData } from '../js/visuals/dse/c64/exact/vic-screen.js';
import { C64_PALETTE } from '../js/visuals/utils/hardware-constraints.js';
import { C64Screen } from './helpers/c64-screen.mjs';
import { playOn } from './helpers/demo-screen.mjs';
import { luminance, testEffects, testStrobeGuard } from './helpers/effect-contract.mjs';

const CYCLES_PER_FRAME = 17000;  // was ein PAL-Bild nach Bad Lines und Musik übrig lässt
const CYCLES_PER_BYTE = 9;       // LDA und STA mit Index, ohne Schleife
const LIGHT = C64_PALETTE.map(luminance);
const C64 = { Screen: C64Screen, height: 200, lightOf: (color) => LIGHT[color] };
const PARTS = dseRegistry.filter(({ metadata }) => metadata.exact.c64)
    .map(({ metadata }) => ({ Class: metadata.exact.c64.Class, name: metadata.exact.c64.Class.name, layer: 'background' }));
const MANAGED = PARTS.filter(({ name }) => name !== 'ExactPresenter');

test('every C64 effect has an exact version', () => {
    const own = dseRegistry.filter(({ metadata }) => metadata.hardware.c64);
    assert.deepEqual(own.filter(({ metadata }) => !metadata.exact.c64).map(({ metadata }) => metadata.name), []);
    assert.equal(PARTS.length, 14);
});

testEffects(MANAGED, C64);
testStrobeGuard(PARTS, { ...C64, size: [320, 200] });

function watch(part, state, seconds, onFrame) {
    const draw = part.vic.draw;
    part.vic.draw = function (...args) {
        onFrame(this);
        draw.apply(this, args);
    };
    playOn(C64Screen, part, state, seconds, { width: 384, height: 272 });
    part.vic.draw = draw;
}

for (const { Class, name } of PARTS) {
    test(`${name}: writes no more memory than the 6510 can move`, () => {
        const part = new Class();
        const copies = new Map();
        const { color } = part.vic;
        const written = [];
        watch(part, 'playing', 4, (vic) => {
            let bytes = 0;
            for (const memory of [vic.screen, vic.color, vic.charset, vic.bitmap]) {
                const before = copies.get(memory);
                if (before) memory.forEach((value, at) => { bytes += Number(value !== before[at]); });
                copies.set(memory, memory.slice());
            }
            written.push(bytes);
            assert.equal(vic.color, color, 'das Farb-RAM gibt es nur einmal');
        });
        assert.ok(copies.size <= 12, `${copies.size} Speicherbereiche`);
        const { frames } = Class;
        const busiest = Math.max(...written.slice(frames).map((_, at) => written.slice(at + 1, at + 1 + frames).reduce((sum, bytes) => sum + bytes, 0)));
        assert.ok(busiest * CYCLES_PER_BYTE <= CYCLES_PER_FRAME * frames, `${busiest} Bytes in ${frames} Bildern`);
    });

    test(`${name}: never needs a ninth sprite in a line`, () => {
        const part = new Class();
        for (const state of ['playing', 'climax']) {
            watch(part, state, 3, ({ sprites }) => {
                const perLine = new Map();
                for (const { y, until = Infinity, isTall } of sprites) {
                    for (let line = Math.floor(y); line < Math.min(until, Math.floor(y) + SPRITE_HEIGHT * (isTall ? 2 : 1)); line++) perLine.set(line, (perLine.get(line) ?? 0) + 1);
                }
                assert.ok(Math.max(0, ...perLine.values()) <= SPRITES_PER_LINE, `${Math.max(...perLine.values())} Sprites`);
            });
        }
    });
}

test('the VIC model shows eight sprites per line, and the border hides them until it is open', () => {
    const vic = new VicScreen();
    const block = spriteData(Array(21).fill('#'.repeat(24)));
    vic.modes.fill(TEXT);
    for (let i = 0; i < 9; i++) vic.addSprite({ x: -24 + i * 30, y: 10, data: block, color: i + 1 });
    const colors = () => {
        const screen = new C64Screen(384, 272);
        vic.draw(screen.ctx, 384, 272);
        return screen.colorsOf(0);
    };
    assert.deepEqual([...colors()].sort((a, b) => a - b), [0, 2, 3, 4, 5, 6, 7, 8]);
    vic.isOpen = true;
    assert.deepEqual([...colors()].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});
