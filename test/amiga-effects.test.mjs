// Der gemeinsame Vertrag für alle Amiga-Effekte, dazu die Grenzen des Rechners
import test from 'node:test';
import assert from 'node:assert/strict';

import { AmigaScreen, NOTHING, play } from './helpers/amiga-screen.mjs';
import { effectsOf, luminance, testEffects, testStrobeGuard } from './helpers/effect-contract.mjs';

const EFFECTS = effectsOf('amiga').map((effect) => (
    effect.name === 'AmigaVoxelHills' ? { ...effect, skyline: 0.41 } : effect // Gipfel dürfen in den Himmel ragen
));
const LIGHT = Float32Array.from({ length: 4096 }, (_, color) => luminance([(color >> 8) * 17, ((color >> 4) & 15) * 17, (color & 15) * 17]));
const AMIGA = { Screen: AmigaScreen, height: 256, lightOf: (color) => LIGHT[color] };
const EHB_COLORS = 64;

test('all twelve Amiga effects are registered', () => {
    assert.deepEqual(EFFECTS.map(({ name }) => name).sort(), [
        'AmigaBoingBall', 'AmigaCastleFireworks', 'AmigaCube', 'AmigaParallaxGround', 'AmigaRetroSunset', 'AmigaRotoZoomer',
        'AmigaTechTech', 'AmigaTwister', 'AmigaVectorBalls', 'AmigaVoxelHills', 'KefrensCheckerboard', 'PaulaSiliconBg'
    ]);
});

testEffects(EFFECTS, AMIGA);
testStrobeGuard(EFFECTS, AMIGA);

for (const { Class, name } of EFFECTS) {
    test(`${name}: no raster line needs more than 64 colours, as in extra half-brite`, () => {
        const dse = new Class();
        let from = 0;
        for (const state of ['playing', 'climax', 'afterglow']) {
            play(dse, state, 2.4, {
                from, width: 455,
                each(screen, t) {
                    if (Math.round(t * 50) % 12 !== 0) return;
                    for (let line = 0; line < 256; line++) {
                        const colors = screen.colorsOf(line * 455, (line + 1) * 455);
                        colors.delete(NOTHING);
                        assert.ok(colors.size <= EHB_COLORS, `Zeile ${line}: ${colors.size} Farben`);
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
            const screen = new AmigaScreen(90, 64, takesCells);
            dse.render(screen.ctx, 90, 64, 1, 'climax', 1, undefined);
            return screen.pixels;
        });
        assert.deepEqual(pictures[1], pictures[0]);
    });
}
