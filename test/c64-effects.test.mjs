// Der gemeinsame Vertrag für alle C64-Effekte
import test from 'node:test';
import assert from 'node:assert/strict';

import { C64_PALETTE } from '../js/visuals/utils/hardware-constraints.js';
import { C64Screen } from './helpers/c64-screen.mjs';
import { effectsOf, luminance, testEffects, testStrobeGuard } from './helpers/effect-contract.mjs';

const EFFECTS = effectsOf('c64');
// Die Burg hat eigene, ältere Prüfungen für die Leinwand.
const COVERED = EFFECTS.filter(({ name }) => name !== 'C64CastleFireworks');
const LIGHT = C64_PALETTE.map(luminance);
const C64 = { Screen: C64Screen, height: 200, lightOf: (color) => LIGHT[color] };

test('all eleven C64 effects are registered', () => {
    assert.deepEqual(EFFECTS.map(({ name }) => name).sort(), [
        'C64BorderRasters', 'C64CastleFireworks', 'C64DanceFloor', 'C64FireWall', 'C64RasterRoad', 'C64RasterTunnel',
        'C64RetroSunset', 'C64SineScroller', 'C64VectorStar', 'ChunkyPlasma', 'SidSiliconBg'
    ]);
});

testEffects(COVERED, C64);
testStrobeGuard(COVERED, C64);
