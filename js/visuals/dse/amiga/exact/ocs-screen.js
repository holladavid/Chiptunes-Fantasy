// === js/visuals/dse/amiga/exact/ocs-screen.js ===
// Ein kleines Modell von Denise und Copper für die Exact-Effekte. Sie malen keine Farben, sondern
// schreiben Farbnummern in Playfields und stellen eine Copperliste auf, wie ein Amiga-Programm. Was die
// Chips nicht können, kann deshalb auch kein Effekt: 320 × 256 Pixel, 32 Farbregister und ihre
// halbhellen Doppelgänger, 16 Copper-Befehle je Zeile, acht Sprites mit 16 Pixeln Breite.
//
// Ein Playfield steht hier als ein Byte je Pixel, nicht als Bitplanes. Nicht nachgebaut ist, wer wann
// auf den Bus darf; was in ein Bild passt, steht in doc/concepts/dse_hardware_feasibility.md.

import { OcsField, dim } from '../amiga-kit.js';

export const WIDTH = 320;
export const HEIGHT = 256;
export const TOP = 16;                 // sichtbare Zeilen über und unter dem Bild
export const LINES = HEIGHT + 2 * TOP;
export const REGISTERS = 32;
export const MOVES_PER_LINE = 16;      // so viele Befehle passen in die Lücke zwischen zwei Zeilen
export const SPRITE_WIDTH = 16;
export const SPRITE_COLORS = 16;       // Sprites nehmen ihre Farben aus den Registern 16 bis 31.
export const STRIPE_LEFT = -32;        // erster Farbwechsel mitten in der Zeile
const STRIPE_WIDTH = 8;                // schneller als alle acht Pixel schreibt der Copper nicht

// Wie zwei Playfields zusammenkommen
export const DUAL = 0;      // vorn Register 1 bis 7, hinten 9 bis 15; Farbe 0 ist durchsichtig
export const MIXED = 1;     // ihre Bits bilden zusammen eine Farbnummer: vorn 0 bis 7, hinten mal 8

const halfBright = (color) => (color >> 1) & 0x777;

export class Playfield {
    // isLoop: wiederholt sich seitlich; im Speicher steht der Anfang dafür zweimal
    constructor(width, height, planes, { isLoop = false } = {}) {
        this.width = width;
        this.height = height;
        this.planes = planes;
        this.isLoop = isLoop;
        this.pixels = new Uint8Array(width * height);
    }
}

export class OcsScreen {
    constructor() {
        this.colors = new Uint16Array(REGISTERS);  // Farbregister am Bildanfang, $RGB
        this.front = null;
        this.back = null;
        this.mode = DUAL;
        this.isHalfBright = false;                 // sechste Bitplane: Nummer + 32 zeigt die halbe Helligkeit

        // Copperliste: je Zeile, welche Zeile des Playfields ab welcher Spalte zu sehen ist
        this.frontRow = new Int16Array(LINES);
        this.frontLeft = new Int16Array(LINES);
        this.backRow = new Int16Array(LINES);
        this.backLeft = new Int16Array(LINES);
        this.moveCount = new Uint8Array(LINES);
        this.moveTo = new Uint8Array(LINES * MOVES_PER_LINE);
        this.moveColor = new Uint16Array(LINES * MOVES_PER_LINE);
        this.isDim = new Uint8Array(LINES);        // sechste Bitplane voll gesetzt: die Zeile zeigt halbe Helligkeit
        this.isBackFirst = new Uint8Array(LINES);  // das hintere Playfield liegt in dieser Zeile vorn
        this.stripes = new Map();                  // Zeile: Farben für Register 0 mitten in der Zeile
        this.sprites = [];
        this.race = null;                          // schreibt im Wettlauf mit dem Strahl, kurz bevor die Zeile dran ist

        this.field = new OcsField();
        this.shown = new Uint16Array(64);          // was die 64 Farbnummern in dieser Zeile zeigen
        this.numbers = new Uint8Array(WIDTH);
        this.startFrame();
    }

    startFrame() {
        for (let at = 0; at < LINES; at++) this.frontRow[at] = this.backRow[at] = at - TOP;
        this.frontLeft.fill(0);
        this.backLeft.fill(0);
        this.moveCount.fill(0);
        this.isDim.fill(0);
        this.isBackFirst.fill(0);
        this.stripes.clear();
        this.sprites.length = 0;
    }

    // Farbwechsel zu Beginn einer Zeile; er gilt bis zum nächsten. Was nicht mehr passt, fällt weg.
    setColor(line, register, color) {
        const at = line + TOP;
        if (at < 0 || at >= LINES || this.moveCount[at] >= MOVES_PER_LINE) return;
        const move = at * MOVES_PER_LINE + this.moveCount[at]++;
        this.moveTo[move] = register;
        this.moveColor[move] = color;
    }

    showFront(line, row, left = 0) {
        this.frontRow[line + TOP] = row;
        this.frontLeft[line + TOP] = left;
    }

    showBack(line, row, left = 0) {
        this.backRow[line + TOP] = row;
        this.backLeft[line + TOP] = left;
    }

    // channel: 0 bis 7, je zwei teilen sich drei Farben. data: 16 Werte von 0 bis 3 je Zeile. isAttached:
    // zwei Kanäle zusammen, 15 Farben. isBehind: hinter den Playfields, aber vor der Farbe 0.
    addSprite(sprite) {
        this.sprites.push(sprite);
    }

    // Befehle, die der Copper vor einer Zeile ausführt, samt Zeilensprung und Verschiebung
    movesAt(line) {
        const at = line + TOP;
        if (at === 0) return 0; // vor dem Bild ist Zeit für alles
        let moves = this.moveCount[at];
        const isShifted = (left) => left[at] !== left[at - 1];
        const isJump = (row) => row[at] !== row[at - 1] + 1;
        if ((this.front && isShifted(this.frontLeft)) || (this.back && isShifted(this.backLeft))) moves++;
        if (this.front && (isJump(this.frontRow) || isShifted(this.frontLeft))) moves++;
        if (this.back && (isJump(this.backRow) || isShifted(this.backLeft))) moves++;
        if (this.isDim[at] !== this.isDim[at - 1]) moves += 2; // Zeiger der sechsten Plane, zwei Hälften
        if (this.isBackFirst[at] !== this.isBackFirst[at - 1]) moves++;
        return moves;
    }

    // Setzt das Bild in die Mitte der Bühne; außen herum läuft Farbe 0 weiter.
    draw(ctx, width, height, visibility = 1) {
        const { field, shown, colors } = this;
        field.fit(width, height);
        const { cells } = field;
        const left = Math.floor((width - WIDTH) / 2);
        const top = Math.floor((height - HEIGHT) / 2);
        const from = Math.max(0, left);
        const to = Math.min(width, left + WIDTH);
        for (let register = 0; register < REGISTERS; register++) this.load(register, colors[register], visibility);
        let done = 0;
        for (let y = 0; y < height; y++) {
            const line = Math.max(-TOP, Math.min(HEIGHT + TOP - 1, y - top));
            for (; done <= line + TOP; done++) this.runCopper(done, visibility);
            const out = y * width;
            cells.fill(shown[0], out, out + width);
            const stripe = this.stripes.get(line);
            if (stripe) this.drawStripe(stripe, out, left, width, visibility);
            if (line < 0 || line >= HEIGHT) continue;
            this.race?.(line);
            if (this.front || this.back) this.drawFields(line, out, left, from, to);
            if (this.sprites.length > 0) this.drawSprites(line, out, left, from, to);
        }
        field.draw(ctx, width);
    }

    load(register, color, visibility) {
        const light = visibility < 1 ? dim(color, visibility) : color;
        this.shown[register] = light;
        this.shown[register + 32] = halfBright(light);
    }

    runCopper(at, visibility) {
        for (let move = at * MOVES_PER_LINE, end = move + this.moveCount[at]; move < end; move++) {
            this.load(this.moveTo[move], this.moveColor[move], visibility);
        }
    }

    drawStripe(stripe, out, left, width, visibility) {
        const { cells } = this.field;
        for (let i = 0; i < stripe.length; i++) {
            const start = left + STRIPE_LEFT + i * STRIPE_WIDTH;
            const end = i === stripe.length - 1 ? width : Math.min(width, start + STRIPE_WIDTH);
            if (end <= 0 || start >= width) continue;
            cells.fill(visibility < 1 ? dim(stripe[i], visibility) : stripe[i], out + Math.max(0, start), out + end);
        }
    }

    drawFields(line, out, left, from, to) {
        const { numbers, shown, mode, field: { cells } } = this;
        const at = line + TOP;
        numbers.fill(0);
        const showBack = () => this.back && this.readRow(this.back, this.backRow[at], this.backLeft[at], 8, false);
        if (!this.isBackFirst[at]) showBack();
        if (this.front) this.readRow(this.front, this.frontRow[at], this.frontLeft[at], 1, mode === MIXED);
        if (this.isBackFirst[at]) showBack();
        const half = this.isDim[at] ? 32 : 0;
        for (let x = from; x < to; x++) {
            const number = numbers[x - left] | half;
            if (number > 0) cells[out + x] = shown[number];
        }
    }

    // weight 8: Das hintere Playfield beginnt bei Register 8.
    readRow({ pixels, width, height, isLoop }, row, left, weight, isAdded) {
        if (row < 0 || row >= height) return;
        const { numbers, mode } = this;
        const start = row * width;
        const offset = weight > 1 && mode === DUAL ? 8 : 0;
        const scale = weight > 1 && mode === MIXED ? 8 : 1;
        let column = isLoop ? ((left % width) + width) % width : left;
        for (let x = 0; x < WIDTH; x++, column++) {
            if (column >= width) {
                if (!isLoop) return;
                column = 0;
            }
            if (column < 0) continue;
            const value = pixels[start + column];
            if (value > 0) numbers[x] = isAdded ? numbers[x] + value : value * scale + offset;
        }
    }

    // Ein Kanal zeigt je Zeile nur ein Sprite. Kleinere Nummern liegen vorn.
    drawSprites(line, out, left, from, to) {
        const { shown, numbers, field: { cells }, front, back } = this;
        const hasFields = Boolean(front || back);
        let busy = 0;
        const onLine = [];
        for (const sprite of this.sprites) {
            if (line < sprite.y || line >= sprite.y + sprite.data.length / SPRITE_WIDTH) continue;
            const channels = (sprite.isAttached ? 3 : 1) << sprite.channel;
            if (busy & channels) continue;
            busy |= channels;
            onLine.push(sprite);
        }
        onLine.sort((a, b) => b.channel - a.channel);
        for (const { x, y, data, channel, isAttached, isBehind } of onLine) {
            const row = (line - y) * SPRITE_WIDTH;
            const first = SPRITE_COLORS + (isAttached ? 0 : (channel >> 1) * 4);
            for (let i = 0; i < SPRITE_WIDTH; i++) {
                const value = data[row + i];
                const pixel = left + x + i;
                if (value === 0 || pixel < from || pixel >= to) continue;
                if (isBehind && hasFields && numbers[x + i] > 0) continue;
                cells[out + pixel] = shown[first + value];
            }
        }
    }
}
