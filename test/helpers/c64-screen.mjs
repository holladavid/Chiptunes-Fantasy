// Leinwand für die C64-Effekte: nur die sechzehn Farben des VIC-II
import { C64_PALETTE, rgbToHex } from '../../js/visuals/utils/hardware-constraints.js';
import { DemoScreen, playOn } from './demo-screen.mjs';

export { musicAt, silence } from './demo-screen.mjs';

export const NOTHING = 255;
const COLOR_NUMBERS = new Map(C64_PALETTE.map((rgb, number) => [rgbToHex(...rgb), number]));

export class C64Screen extends DemoScreen {
    static system = 'c64';

    constructor(width, height) {
        super(width, height, { Pixels: Uint8Array, numberOf: (style) => COLOR_NUMBERS.get(style) });
    }
}

export const play = (dse, state, seconds, options = {}) => playOn(C64Screen, dse, state, seconds, { width: 320, height: 200, ...options });
