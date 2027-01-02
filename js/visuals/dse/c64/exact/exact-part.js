// === js/visuals/dse/c64/exact/exact-part.js ===
// Gerüst der Exact-Effekte für den C64: schreibt in einen nachgebauten VIC-II.

import { TimedPart } from '../../timed-part.js';
import { HEIGHT, VicScreen, WIDTH } from './vic-screen.js';

export class ExactPart extends TimedPart {
    static frame = [WIDTH, HEIGHT];    // was auf die Bühne passen muss

    constructor() {
        super(new VicScreen(), 3);
        this.vic = this.screen;
    }
}
