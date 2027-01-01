// Leinwand für die Amiga-Effekte: nur Farben, die in ein Register mit 12 Bit passen
import { DemoScreen, playOn } from './demo-screen.mjs';

export { musicAt, silence } from './demo-screen.mjs';

export const NOTHING = 65535;

function registerOf(style) {
    const [, red, green, blue] = /^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3$/.exec(style) ?? [];
    return red === undefined ? undefined : parseInt(red + green + blue, 16);
}

export class AmigaScreen extends DemoScreen {
    static system = 'amiga';

    constructor(width, height, takesCells = true) {
        super(width, height, { Pixels: Uint16Array, numberOf: registerOf, takesCells });
    }
}

export const play = (dse, state, seconds, options = {}) => playOn(AmigaScreen, dse, state, seconds, { width: 320, height: 256, ...options });
