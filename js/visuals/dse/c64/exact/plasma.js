// === js/visuals/dse/c64/exact/plasma.js ===
// Das klassische Zeichen-Plasma: 1 000 Felder, jedes zeigt eines von 256 gerasterten Zeichen. Je Feld
// eine Addition aus zwei Tabellen, das schafft der 6510 in jedem Bild. Jede Zeile liest die erste
// Tabelle an einer anderen Stelle, erst das verbiegt die Streifen zu Blasen.

import { approach, lerp } from '../../demo-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, MULTITEXT, ROWS, gradientCharset } from './vic-screen.js';

// $D021, $D022, $D023 und Farb-RAM; dort gehen nur die Farben 0 bis 7.
const WORLDS = [[9, 2, 8, 7], [6, 14, 3, 1], [11, 5, 13, 7], [6, 4, 10, 7]];
const NIGHT = [0, 6, 11, 6];
const SWAY = 20;

export class ExactPlasma extends ExactPart {
    static frames = 1;

    constructor() {
        super();
        this.vic.modes.fill(MULTITEXT);
        this.vic.charset = gradientCharset(true);
        this.acrossTable = new Float32Array(COLUMNS + 2 * SWAY + 1);
        this.world = 0;
        this.rowWorlds = new Uint8Array(ROWS); // wandert Zeile für Zeile nach, das Farb-RAM ist langsam
        this.phase = 0;
        this.cycle = 0;
        this.speed = 1;
    }

    compute(dt) {
        const { vic, acrossTable, voices, pace } = this;
        if (this.isEvery(4)) this.world = (this.world + 1) % WORLDS.length;
        const calm = pace.state === 'afterglow' ? 0.35 : 1;
        this.speed += (lerp(0.8, 1.8, pace.tension) * calm - this.speed) * approach(0.3, dt);
        this.phase += dt * this.speed;
        this.cycle += dt * 34 * this.speed * (1 + 1.5 * pace.impulse);

        const { phase } = this;
        const first = 34 + 46 * voices[0];
        const second = 20 + 34 * voices[1];
        const down = 30 + 50 * voices[2];
        for (let x = 0; x < acrossTable.length; x++) {
            acrossTable[x] = first * Math.sin(x * 0.17 + phase * 1.1) + second * Math.sin(x * 0.29 - phase * 1.7);
        }
        for (let y = 0; y < ROWS; y++) {
            const sway = Math.round(SWAY * (1 + 0.55 * Math.sin(y * 0.21 + phase * 0.9) + 0.45 * Math.sin(y * 0.13 - phase * 0.6)));
            const rowHeight = down * Math.sin(y * 0.19 - phase * 1.3) + 22 * Math.sin(y * 0.33 + phase * 0.8) + this.cycle;
            for (let x = 0; x < COLUMNS; x++) vic.screen[y * COLUMNS + x] = Math.floor(acrossTable[x + sway] + rowHeight) & 255;
        }

        // Eine Zeile Farb-RAM je Bild: Die neue Farbwelt läuft von oben durch.
        const wanted = pace.state === 'afterglow' ? WORLDS.length : this.world;
        const late = this.rowWorlds.findIndex((world) => world !== wanted);
        if (late < 0) return;
        this.rowWorlds[late] = wanted;
        vic.color.fill(colorsOf(wanted)[3], late * COLUMNS, (late + 1) * COLUMNS);
    }

    raster() {
        const { vic, rowWorlds } = this;
        for (let row = 0; row < ROWS; row++) {
            const [background, first, second] = colorsOf(rowWorlds[row]);
            vic.fillRegister(vic.background, background, row * 8, row * 8 + 8);
            vic.fillRegister(vic.multi1, first, row * 8, row * 8 + 8);
            vic.fillRegister(vic.multi2, second, row * 8, row * 8 + 8);
        }
    }
}

const colorsOf = (world) => WORLDS[world] ?? NIGHT;
