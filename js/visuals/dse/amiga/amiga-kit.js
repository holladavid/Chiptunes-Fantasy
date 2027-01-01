// === js/visuals/dse/amiga/amiga-kit.js ===
// Werkzeug der Amiga-Effekte. Eine Farbe ist hier das, was im Register steht: $RGB mit vier Bit je
// Kanal, also 0x000 bis 0xFFF. Der Copper darf sie in jeder Zeile neu setzen. Deshalb entstehen Himmel
// und Böden aus Verläufen über alle 4096 Farben und Farbwechsel als Blende, nicht als Sprung.

import { quantizeAmiga12Bit, rgbToHex } from '../../utils/hardware-constraints.js';
import { CellField, VoiceLevels } from '../register-kit.js';

export * from '../register-kit.js';
export { lineColor as copperColor } from '../register-kit.js';

export const OCS = Object.freeze(Array.from({ length: 4096 }, (_, color) => (
    rgbToHex(...quantizeAmiga12Bit((color >> 8) * 17, ((color >> 4) & 15) * 17, (color & 15) * 17))
)));

export class OcsField extends CellField {
    constructor(cellWidth = 1) {
        super(OCS, Uint16Array, cellWidth);
    }
}

const level4 = (value) => (value <= 0 ? 0 : (value >= 15 ? 15 : Math.round(value)));

// Kanäle von 0 bis 15
export const rgb = (red, green, blue) => (level4(red) << 8) | (level4(green) << 4) | level4(blue);

// Vier geglättete Stimmen. Paula liegt links, rechts, rechts, links; ORDER sortiert sie von links nach rechts.
export const ORDER = Object.freeze([0, 3, 1, 2]);

export class Voices extends VoiceLevels {
    constructor(seconds = 0.07) {
        super(ORDER, seconds);
    }
}
