// Der gemeinsame Vertrag für alle Atari-Effekte, dazu die Grenzen des Shifters
import test from 'node:test';
import assert from 'node:assert/strict';

import { AtariScreen, play } from './helpers/atari-screen.mjs';
import { effectsOf, luminance, testEffects, testStrobeGuard } from './helpers/effect-contract.mjs';

const EFFECTS = effectsOf('atari');
const LIGHT = Float32Array.from({ length: 0x778 }, (_, color) => luminance([(color >> 8) * 36, ((color >> 4) & 15) * 36, (color & 15) * 36]));
const ATARI = { Screen: AtariScreen, height: 200, lightOf: (color) => LIGHT[color] };
const REGISTERS = 16;

test('all twelve Atari effects are registered', () => {
    assert.deepEqual(EFFECTS.map(({ name }) => name).sort(), [
        'AtariBobs', 'AtariDotTorus', 'AtariEnchantedCastle', 'AtariFlatShadedTrio', 'AtariJuliaCycler', 'AtariLaserGrid',
        'AtariLineRibbons', 'AtariMetaBlobs', 'AtariPondRipples', 'AtariRetroSunset', 'WireframeMorph', 'YmSiliconBg'
    ]);
});

testEffects(EFFECTS, ATARI);
testStrobeGuard(EFFECTS, ATARI);

for (const { Class, name } of EFFECTS) {
    test(`${name}: no raster line needs more than the 16 registers of the shifter`, () => {
        const dse = new Class();
        let from = 0;
        for (const state of ['starting', 'playing', 'climax', 'afterglow']) {
            play(dse, state, 2.4, {
                from, width: 356,
                each(screen, t) {
                    if (Math.round(t * 50) % 12 !== 0) return;
                    // Was durchsichtig bleibt, belegt ebenfalls ein Register.
                    for (let line = 0; line < 200; line++) {
                        const { size } = screen.colorsOf(line * 356, (line + 1) * 356);
                        assert.ok(size <= REGISTERS, `Zeile ${line}: ${size} Farben`);
                    }
                }
            });
            from += 2.4;
        }
    });

    test(`${name}: looks the same on a plain canvas without cell support`, () => {
        const pictures = [true, false].map((takesCells) => {
            const dse = new Class();
            play(dse, 'climax', 1, { width: 90, height: 64 });
            const screen = new AtariScreen(90, 64, takesCells);
            dse.render(screen.ctx, 90, 64, 1, 'climax', 1, undefined);
            return screen.pixels;
        });
        assert.deepEqual(pictures[1], pictures[0]);
    });
}
