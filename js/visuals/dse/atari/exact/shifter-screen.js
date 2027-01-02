// === js/visuals/dse/atari/exact/shifter-screen.js ===
// Ein kleines Modell von Shifter und Timer B für die Exact-Effekte. Der ST kann fast nichts: ein Bild
// aus 320 × 200 Pixeln, 16 Farbregister mit je 512 möglichen Farben, kein Scrolling, keine Sprites. Was
// sich bewegt, setzt der Prozessor um. Dafür darf ein Interrupt nach jeder Zeile neue Farben laden, und
// die Anzeige darf zwischen mehreren Bildern im Speicher wechseln.
//
// Das Bild steht hier als ein Byte je Pixel, nicht als Bitplanes. Nicht nachgebaut sind Taktzyklen und
// die Tricks, die den Rahmen öffnen; was in ein Bild passt, steht in doc/concepts/dse_hardware_feasibility.md.

import { ShifterField, dim } from '../atari-kit.js';

export const WIDTH = 320;
export const HEIGHT = 200;
export const TOP = 30;                 // sichtbare Rahmenzeilen über und unter dem Bild
export const LINES = HEIGHT + 2 * TOP;
export const REGISTERS = 16;
const INTERRUPT_CYCLES = 100;          // Eintritt, Register retten, Austritt
const LOAD_CYCLES = 10;                // ein Farbregister, mit MOVEM geladen

export const createPicture = () => new Uint8Array(WIDTH * HEIGHT);

export class ShifterScreen {
    constructor() {
        this.picture = createPicture();                // wohin die Videoadresse zeigt
        this.colors = new Uint16Array(REGISTERS);      // Farbregister am Bildanfang, $RGB
        this.loadCount = new Uint8Array(LINES);
        this.loadTo = new Uint8Array(LINES * REGISTERS);
        this.loadColor = new Uint16Array(LINES * REGISTERS);
        this.field = new ShifterField();
        this.now = new Uint16Array(REGISTERS);
    }

    startFrame() {
        this.loadCount.fill(0);
    }

    // Neue Farbe ab dieser Zeile; sie gilt bis zur nächsten. Mehr als 16 je Zeile gibt es nicht.
    setColor(line, register, color) {
        const at = line + TOP;
        if (at < 0 || at >= LINES || this.loadCount[at] >= REGISTERS) return;
        const load = at * REGISTERS + this.loadCount[at]++;
        this.loadTo[load] = register;
        this.loadColor[load] = color;
    }

    // Lädt Registerzeilen, 16 Farben je Zeile, ab Bildzeile top. Geschrieben wird nur, was sich ändert.
    // first: erstes Register, das gilt; every: nur jede so vielte Zeile
    loadLines(registers, { top = 0, first = 0, every = 1 } = {}) {
        const { now } = this;
        for (let row = 0; row * REGISTERS < registers.length; row += every) {
            for (let register = first; register < REGISTERS; register++) {
                const color = registers[row * REGISTERS + register];
                if (row > 0 && color === now[register]) continue;
                now[register] = color;
                this.setColor(top + row, register, color);
            }
        }
    }

    // Rechenzeit, die das Umfärben in diesem Bild kostet
    get rasterCycles() {
        return this.loadCount.reduce((sum, count) => sum + (count > 0 ? INTERRUPT_CYCLES + count * LOAD_CYCLES : 0), 0);
    }

    // Setzt das Bild in die Mitte der Bühne; der Rahmen zeigt Register 0.
    draw(ctx, width, height, visibility = 1) {
        const { field, picture, now, colors } = this;
        field.fit(width, height);
        const { cells, registers } = field;
        const left = Math.floor((width - WIDTH) / 2);
        const top = Math.floor((height - HEIGHT) / 2);
        const from = Math.max(0, left);
        const to = Math.min(width, left + WIDTH);
        for (let register = 0; register < REGISTERS; register++) now[register] = visibility < 1 ? dim(colors[register], visibility) : colors[register];
        let done = 0;
        for (let y = 0; y < height; y++) {
            const line = Math.max(-TOP, Math.min(HEIGHT + TOP - 1, y - top));
            for (; done <= line + TOP; done++) this.runInterrupt(done, visibility);
            registers.set(now, y * REGISTERS);
            const out = y * width;
            cells.fill(0, out, out + width);
            if (line >= 0 && line < HEIGHT) cells.set(picture.subarray(line * WIDTH + from - left, line * WIDTH + to - left), out + from);
        }
        field.draw(ctx, width);
    }

    runInterrupt(at, visibility) {
        for (let load = at * REGISTERS, end = load + this.loadCount[at]; load < end; load++) {
            const color = this.loadColor[load];
            this.now[this.loadTo[load]] = visibility < 1 ? dim(color, visibility) : color;
        }
    }
}
