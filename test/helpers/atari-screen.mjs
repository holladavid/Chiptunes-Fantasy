// Leinwand für die Atari-Effekte: nur Farben, die in ein Register mit 9 Bit passen
import { DemoScreen, playOn } from './demo-screen.mjs';

export { musicAt, silence } from './demo-screen.mjs';

export const NOTHING = 65535;

const channelsOf = (style) => (/^#[0-9a-f]{6}$/.test(style) ? [1, 3, 5].map((at) => parseInt(style.slice(at, at + 2), 16) / 36) : [NaN]);

function registerOf(style) {
    const channels = channelsOf(style);
    return channels.every(Number.isInteger) ? (channels[0] << 8) | (channels[1] << 4) | channels[2] : undefined;
}

export class AtariScreen extends DemoScreen {
    static system = 'atari';

    constructor(width, height, takesCells = true) {
        super(width, height, { Pixels: Uint16Array, numberOf: registerOf, takesCells });
    }
}

export const play = (dse, state, seconds, options = {}) => playOn(AtariScreen, dse, state, seconds, { width: 320, height: 200, ...options });
