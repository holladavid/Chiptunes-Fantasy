// Die Exact-Fassungen der Amiga-Effekte: derselbe Vertrag wie für die Show, dazu die Regeln der Hardware
import test from 'node:test';
import assert from 'node:assert/strict';

import { dseRegistry } from '../js/visuals/dse/registry.js';
import { ExactKefrens } from '../js/visuals/dse/amiga/exact/kefrens.js';
import { HEIGHT, LINES, MIXED, MOVES_PER_LINE, OcsScreen, Playfield, SPRITE_WIDTH, TOP, WIDTH } from '../js/visuals/dse/amiga/exact/ocs-screen.js';
import { AmigaScreen, play } from './helpers/amiga-screen.mjs';
import { luminance, testEffects, testStrobeGuard } from './helpers/effect-contract.mjs';

const SLOTS_PER_FRAME = 40000;  // freie Speicherzugriffe eines PAL-Bildes neben fünf Bitplanes, Musik und Auffrischung
const SLOTS_PER_WORD = 2;       // Kopieren: einmal lesen, einmal schreiben
const LIGHT = Float32Array.from({ length: 4096 }, (_, color) => luminance([(color >> 8) * 17, ((color >> 4) & 15) * 17, (color & 15) * 17]));
const AMIGA = { Screen: AmigaScreen, height: 256, lightOf: (color) => LIGHT[color] };
const PARTS = dseRegistry.filter(({ metadata }) => metadata.exact.amiga)
    .map(({ metadata }) => ({ Class: metadata.exact.amiga.Class, name: metadata.exact.amiga.Class.name, layer: 'background' }));
const MANAGED = PARTS.filter(({ name }) => name !== 'ExactPresenter');

test('every Amiga effect has an exact version', () => {
    const own = dseRegistry.filter(({ metadata }) => metadata.hardware.amiga);
    assert.deepEqual(own.filter(({ metadata }) => !metadata.exact.amiga).map(({ metadata }) => metadata.name), []);
    assert.equal(PARTS.length, 15);
});

testEffects(MANAGED, AMIGA);
testStrobeGuard(PARTS, { ...AMIGA, size: [WIDTH, HEIGHT] });

function watch(part, state, seconds, onFrame) {
    const { draw } = part.ocs;
    part.ocs.draw = function (...args) {
        onFrame(this);
        draw.apply(this, args);
    };
    play(part, state, seconds, { width: WIDTH, height: HEIGHT });
    part.ocs.draw = draw;
}

// Worte zu 16 Pixeln, in denen sich etwas geändert hat
function changedWords(pixels, before, width) {
    let words = 0;
    for (let row = 0; row < pixels.length; row += width) {
        for (let start = row; start < row + width; start += 16) {
            for (let at = start; at < start + 16 && at < row + width; at++) {
                if (pixels[at] === before[at]) continue;
                words++;
                break;
            }
        }
    }
    return words;
}

for (const { Class, name } of PARTS) {
    test(`${name}: the Copper list fits between the lines`, () => {
        const part = new Class();
        for (const state of ['starting', 'playing', 'climax', 'afterglow']) {
            watch(part, state, 1.4, (ocs) => {
                for (let line = -TOP; line < LINES - TOP; line++) {
                    assert.ok(ocs.movesAt(line) <= MOVES_PER_LINE, `${state}, Zeile ${line}: ${ocs.movesAt(line)} Befehle`);
                }
            });
        }
    });

    test(`${name}: no sprite channel is used twice in a line`, () => {
        const part = new Class();
        for (const state of ['playing', 'climax', 'afterglow']) {
            watch(part, state, 2, ({ sprites }) => {
                const busy = new Uint8Array(LINES);
                for (const { channel, y, data, isAttached } of sprites) {
                    assert.ok(channel >= 0 && channel < 8 && Number.isInteger(y), `Kanal ${channel}`);
                    for (let line = Math.max(0, y); line < Math.min(HEIGHT, y + data.length / SPRITE_WIDTH); line++) {
                        const bits = (isAttached ? 3 : 1) << channel;
                        assert.equal(busy[line] & bits, 0, `${state}, Kanal ${channel}, Zeile ${line}`);
                        busy[line] |= bits;
                    }
                }
            });
        }
    });

    test(`${name}: the Blitter can keep up`, () => {
        const part = new Class();
        const copies = new Map();
        const written = [];
        const count = ({ front, back }) => {
            let slots = 0;
            for (const field of [front, back]) {
                if (!field) continue;
                const before = copies.get(field);
                if (before) slots += changedWords(field.pixels, before, field.width) * field.planes * SLOTS_PER_WORD;
                copies.set(field, field.pixels.slice());
            }
            written.push(slots);
        };
        for (const state of ['playing', 'climax']) watch(part, state, 2, count);
        const { frames } = Class;
        const settled = written.slice(frames); // vorher werden die Bilder geladen
        const busiest = Math.max(...settled.map((_, at) => settled.slice(at, at + frames).reduce((sum, slots) => sum + slots, 0)));
        assert.ok(busiest <= SLOTS_PER_FRAME * frames, `${busiest} Zugriffe in ${frames} Bildern`);
        assert.ok([...copies.keys()].every(({ planes, pixels }) => pixels.every((number) => number < 2 ** planes)), 'mehr Farben als Bitplanes');
    });
}

test('Kefrens bars: four pieces take no more than the Blitter moves in two lines', () => {
    const part = new ExactKefrens();
    const { ocs } = part;
    const race = ocs.race;
    let most = 0;
    ocs.race = (line) => {
        const before = ocs.front.pixels.slice();
        race(line);
        most = Math.max(most, changedWords(ocs.front.pixels, before, WIDTH) * ocs.front.planes * 4);
    };
    play(part, 'climax', 2, { width: WIDTH, height: HEIGHT });
    assert.ok(most > 0 && most <= 170, `${most} Zugriffe`);
});

test('the chip model keeps its registers, mixes two playfields and halves colours', () => {
    const ocs = new OcsScreen();
    const show = () => {
        const screen = new AmigaScreen(WIDTH, HEIGHT);
        ocs.draw(screen.ctx, WIDTH, HEIGHT);
        return (x, y) => screen.pixels[y * WIDTH + x];
    };
    ocs.colors.set([0x123, 0xf00, 0x0f0]);
    ocs.colors[9] = 0x00f;
    ocs.front = new Playfield(WIDTH, 2, 3);
    ocs.back = new Playfield(WIDTH, 2, 3);
    ocs.front.pixels.set([1, 0, 1, 0]);
    ocs.back.pixels.set([1, 1, 0, 0]);
    let at = show();
    assert.deepEqual([at(0, 0), at(1, 0), at(2, 0), at(3, 0)], [0xf00, 0x00f, 0xf00, 0x123]);
    ocs.isBackFirst[TOP] = 1;
    at = show();
    assert.deepEqual([at(0, 0), at(2, 0)], [0x00f, 0xf00]);

    ocs.startFrame();
    ocs.mode = MIXED;
    at = show();
    assert.deepEqual([at(0, 0), at(1, 0)], [0x00f, ocs.colors[8]]); // 1 + 8 = Register 9

    ocs.back = null;
    ocs.isHalfBright = true;
    ocs.front.pixels[0] = 33;
    for (let i = 0; i < MOVES_PER_LINE + 1; i++) ocs.setColor(1, i === MOVES_PER_LINE ? 0 : 5, 0xfff);
    at = show();
    assert.equal(at(0, 0), 0x700, 'halbe Helligkeit');
    assert.equal(at(0, 1), 0x123, 'der siebzehnte Befehl kommt zu spät');
});
