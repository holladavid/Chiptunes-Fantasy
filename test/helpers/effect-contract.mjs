// Was für jeden Demo-Effekt gilt, unabhängig von Rechner und Bauart. Wird je Rechner einmal aufgerufen.
import test from 'node:test';
import assert from 'node:assert/strict';

import { dseRegistry } from '../../js/visuals/dse/registry.js';
import { musicAt, playOn, silence } from './demo-screen.mjs';

const STATES = ['starting', 'playing', 'buildup', 'climax', 'afterglow', 'stopping'];
const HORIZON = 0.55;

export const effectsOf = (system) => dseRegistry
    .filter(({ metadata }) => metadata.systems.includes(system) && !metadata.isVoid && !metadata.isDisabled)
    .map(({ Class, metadata }) => ({ Class, name: Class.name, layer: metadata.layer }));

// Screen: Leinwand des Rechners; height: seine Bildhöhe; lightOf(Farbnummer): relative Leuchtdichte
export function testEffects(effects, { Screen, height, lightOf }) {
    const { system } = Screen;
    const sizes = [[32, 32], [67, height], [92, height], [112, height], [320, height], [317, height - 1], [474, height], [600, height], [92, height]];
    const play = (dse, state, seconds, options = {}) => playOn(Screen, dse, state, seconds, { width: 320, height, ...options });
    const music = (t, options) => musicAt(t, { system, ...options });

    for (const { Class, name, layer, skyline = HORIZON } of effects) {
        test(`${name}: draws nothing while idle or without a usable size, and survives missing metrics`, () => {
            const dse = new Class();
            const screen = new Screen(320, height);
            dse.render(screen.ctx, 320, height, 0, 'idle', 0, undefined);
            for (const [w, h] of [[0, height], [320, 0], [NaN, height], [320, -2]]) dse.render(screen.ctx, w, h, 0.02, 'playing', 0, undefined);
            assert.equal(screen.calls, 0);
            STATES.forEach((state, i) => dse.render(screen.ctx, 320, height, 0.1 + i * 0.5, state, 0.4, undefined));
            assert.ok(screen.calls > 0);
        });

        test(`${name}: same music, same pictures; a repeated moment changes nothing`, () => {
            const [first, second] = [new Class(), new Class()];
            let t = 0;
            for (const state of ['starting', 'playing', 'climax', 'afterglow']) {
                const a = play(first, state, 0.8, { from: t, width: 160, height: 100 });
                const b = play(second, state, 0.8, { from: t, width: 160, height: 100 });
                assert.deepEqual(a.pixels, b.pixels, state);
                t += 0.8;
            }
            const before = new Screen(160, 100);
            const again = new Screen(160, 100);
            first.render(before.ctx, 160, 100, t, 'playing', 1, silence);
            first.render(again.ctx, 160, 100, t, 'playing', 1, silence);
            assert.deepEqual(again.pixels, before.pixels);
        });

        test(`${name}: soft, medium and hard beats look different`, () => {
            const pictures = [0.2, 0.5, 0.9].map((strength) => {
                const dse = new Class();
                play(dse, 'playing', 1.92, { strength: 0.2 });
                return play(dse, 'playing', 0.1, { from: 1.92, strength }).pixels;
            });
            assert.notDeepEqual(pictures[0], pictures[1]);
            assert.notDeepEqual(pictures[1], pictures[2]);
        });

        test(`${name}: keeps moving without any beat`, () => {
            const dse = new Class();
            const quiet = () => ({ ...silence, energy: 0.4, smooth: [0.4, 0.3, 0.35, 0.3] });
            const before = play(dse, 'playing', 2, { music: quiet }).pixels;
            const after = play(dse, 'playing', 0.5, { from: 2, music: quiet }).pixels;
            assert.notDeepEqual(after, before);
        });

        test(`${name}: one instance copes with every size, turned back and forth`, () => {
            const dse = new Class();
            let t = 0;
            for (const [w, h] of sizes) {
                dse.resize?.(w, h);
                const screen = play(dse, 'climax', 0.3, { from: t, width: w, height: h });
                assert.ok(screen.calls > 0, `${w} × ${h}`);
                t += 0.3;
            }
        });

        test(`${name}: fades in from almost nothing and is gone after stopping`, () => {
            const dse = new Class();
            const first = new Screen(320, height);
            dse.render(first.ctx, 320, height, 0, 'starting', 0, music(0, { state: 'starting' }));
            const lit = (screen) => screen.pixels.filter((color) => color !== screen.nothing && lightOf(color) > 0.003).length / screen.pixels.length;
            assert.ok(lit(first) < 0.15, `erstes Bild: ${lit(first)}`);
            play(dse, 'playing', 2);
            play(dse, 'stopping', 1.48, { from: 2 });
            const last = new Screen(320, height);
            dse.render(last.ctx, 320, height, 3.52, 'stopping', 1.52, music(3.52, { state: 'stopping' }));
            assert.equal(lit(last), 0);
        });

        test(`${name}: keeps to its layer`, () => {
            const dse = new Class();
            for (const state of ['playing', 'climax']) {
                const screen = play(dse, state, 2);
                if (layer === 'background') assert.equal(screen.painted, 1, 'ein Hintergrund füllt das Bild');
                if (layer === 'foreground') assert.ok(screen.painted < 0.45, `verdeckt ${screen.painted}`);
                if (layer !== 'floor') continue;
                assert.deepEqual([...screen.colorsOf(0, Math.floor(height * skyline) * 320)], [screen.nothing], 'darüber bleibt der Himmel frei');
                assert.ok(!screen.colorsOf(Math.floor(height * HORIZON) * 320).has(screen.nothing), 'der Boden hat keine Löcher');
            }
        });
    }
}

// Strobe-Schutz nach dem Maß der WCAG 2.3.1: Ein Blitz ist ein Helligkeitssprung um mindestens zehn
// Prozent und zurück. Mehr als drei je Sekunde darf es auf keinem großen Teil des Bildes geben.
const TILES_X = 16;
const TILES_Y = 9;

function flashingShare(Class, beatSeconds, Screen, lightOf) {
    const width = 178;
    const height = 100;
    const extremes = new Float32Array(TILES_X * TILES_Y).fill(-1);
    const directions = new Int8Array(TILES_X * TILES_Y);
    const turns = Array.from(extremes, () => []);
    const dse = new Class();
    playOn(Screen, dse, 'buildup', 1, { width, height, beatSeconds });
    playOn(Screen, dse, 'climax', 5, {
        from: 1, width, height, beatSeconds,
        each(screen, t) {
            const light = new Float32Array(extremes.length);
            const count = new Uint16Array(extremes.length);
            screen.pixels.forEach((color, at) => {
                const tile = Math.floor(Math.floor(at / width) * TILES_Y / height) * TILES_X + Math.floor((at % width) * TILES_X / width);
                light[tile] += color === screen.nothing ? 0 : lightOf(color);
                count[tile]++;
            });
            light.forEach((sum, tile) => {
                const value = sum / count[tile];
                const change = value - extremes[tile];
                if (extremes[tile] < 0 || Math.sign(change) === directions[tile]) extremes[tile] = value;
                else if (Math.abs(change) >= 0.1 && Math.min(value, extremes[tile]) < 0.8) {
                    turns[tile].push(t);
                    directions[tile] = Math.sign(change);
                    extremes[tile] = value;
                }
            });
        }
    });
    let worst = 0;
    for (let start = 1; start < 5; start += 0.2) {
        const flashing = turns.filter((times) => times.filter((t) => t >= start && t < start + 1).length > 6).length;
        worst = Math.max(worst, flashing / turns.length);
    }
    return worst;
}

export function testStrobeGuard(effects, { Screen, lightOf }) {
    for (const { Class, name } of effects) {
        test(`${name}: strobe guard, no more than three flashes per second on a third of the picture`, () => {
            const share = flashingShare(Class, 0.15, Screen, lightOf);
            assert.ok(share <= 1 / 3, `${Math.round(share * 100)} % der Fläche`);
        });
    }
}

// Relative Leuchtdichte einer Farbe mit Kanälen von 0 bis 255
export function luminance(channels) {
    const [r, g, b] = channels.map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
