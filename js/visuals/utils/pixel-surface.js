// === js/visuals/utils/pixel-surface.js ===
// Zeichenfläche für die Demo-Effekte. Fast alle malen nur mit fillRect() in ganzen Pixeln und
// deckenden Farben, manche aber mehrere zehntausend Mal je Bild. Als Canvas-Befehle bremst das vor
// allem die Grafikkarte aus. Hier landen diese Rechtecke direkt in einem Pixelspeicher, der einmal
// je Bild auf die Leinwand kommt. Das Ergebnis ist Pixel für Pixel dasselbe.
//
// Dichte Bilder wie Plasma oder Feuer gehen mit paintCells() noch schneller: ein ganzes Feld aus
// Farbnummern auf einmal.
//
// Sobald ein Effekt etwas anderes benutzt (Muster, Bilder, Transparenz, Pfade), zeichnet er den
// Rest dieses Bildes auf dem echten Kontext weiter.

const SHORT_RUN = 12; // darunter ist eine Schleife schneller als TypedArray.fill()
const OPAQUE_HEX = /^#[0-9a-f]{6}$/i;
const OWN_MEMBERS = new Set(['constructor', 'canvas', 'fillStyle', 'fillRect', 'clearRect', 'globalAlpha', 'imageSmoothingEnabled']);

// Farbe als 32-Bit-Wort in der Bytefolge des Pixelspeichers
const colorBytes = new Uint8Array(4);
const colorWord = new Uint32Array(colorBytes.buffer);

export function wordOf(style) {
    const rgb = parseInt(style.slice(1), 16);
    colorBytes.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255]);
    return colorWord[0];
}

// Für alle Effekte gemeinsam: Die Amiga-Palette hat 4096 Einträge.
const paletteWords = new WeakMap();

export function wordsOf(palette) {
    let words = paletteWords.get(palette);
    if (!words) {
        words = Uint32Array.from(palette, wordOf);
        paletteWords.set(palette, words);
    }
    return words;
}

const lineWords = new Uint32Array(16); // Farben der Register in der Zeile, die gerade entsteht

class PixelSurface {
    constructor(context) {
        this.context = context;
        this.canvas = context.canvas;
        this.image = null;
        this.pixels = null;
        this.width = 0;
        this.height = 0;
        this.isDirect = false;
        this.colors = new Map();
        this.style = '#000000';
        this.color = wordOf(this.style); // 0 wäre durchsichtig
    }

    begin() {
        const { width, height } = this.canvas;
        if (this.width !== width || this.height !== height) {
            this.image = this.context.createImageData(width, height);
            this.pixels = new Uint32Array(this.image.data.buffer);
            this.width = width;
            this.height = height;
        } else {
            this.pixels.fill(0);
        }
        this.context.globalAlpha = 1;
        this.context.imageSmoothingEnabled = false;
        this.isDirect = false;
        this.fillStyle = '#000000';
    }

    end() {
        if (!this.isDirect) this.context.putImageData(this.image, 0, 0);
    }

    drawDirectly() {
        if (this.isDirect) return;
        this.context.putImageData(this.image, 0, 0);
        this.context.fillStyle = this.style;
        this.isDirect = true;
    }

    get fillStyle() {
        return this.isDirect ? this.context.fillStyle : this.style;
    }

    set fillStyle(value) {
        if (this.isDirect) {
            this.context.fillStyle = value;
            return;
        }
        if (value === this.style) return;
        let color = this.colors.get(value);
        if (color === undefined) {
            if (typeof value !== 'string' || !OPAQUE_HEX.test(value)) {
                this.drawDirectly();
                this.context.fillStyle = value;
                return;
            }
            color = wordOf(value);
            this.colors.set(value, color);
        }
        this.style = value;
        this.color = color;
    }

    get globalAlpha() {
        return this.context.globalAlpha;
    }

    set globalAlpha(value) {
        if (value !== 1) this.drawDirectly();
        this.context.globalAlpha = value;
    }

    get imageSmoothingEnabled() {
        return this.context.imageSmoothingEnabled;
    }

    set imageSmoothingEnabled(value) {
        this.context.imageSmoothingEnabled = value;
    }

    fillRect(x, y, width, height) {
        if (this.isDirect) this.context.fillRect(x, y, width, height);
        else this.paint(x, y, width, height, this.color);
    }

    clearRect(x, y, width, height) {
        if (this.isDirect) this.context.clearRect(x, y, width, height);
        else this.paint(x, y, width, height, 0);
    }

    // Zeichnet einen Ausschnitt eines Farbfelds (CellField), jede Zelle eine Zeile hoch und cellWidth
    // Pixel breit. Mit registers steht in den Zellen nur die Nummer eines Registers; 16 davon je Zeile
    // halten die Farbe. false: Das Bild entsteht gerade auf der echten Leinwand, dort geht das nicht.
    paintCells({ cells, columns, cellWidth, palette, registers, free, top }, { left, right, first, last }) {
        if (this.isDirect) return false;
        const { pixels, width } = this;
        const colors = wordsOf(palette);
        const words = registers ? lineWords : colors;
        const lastRow = Math.min(last, this.height - top);
        const from = left * cellWidth;
        const to = Math.min(width, right * cellWidth);
        for (let row = first; row < lastRow; row++) {
            let cell = row * columns + left;
            let pixel = (top + row) * width + from;
            const end = (top + row) * width + to;
            if (registers) for (let i = 0; i < 16; i++) lineWords[i] = colors[registers[row * 16 + i]];
            if (cellWidth === 1) {
                for (; pixel < end; pixel++, cell++) {
                    const color = cells[cell];
                    if (color !== free) pixels[pixel] = words[color];
                }
                continue;
            }
            for (; pixel < end; cell++) {
                const color = cells[cell];
                const next = Math.min(end, pixel + cellWidth);
                if (color === free) pixel = next;
                else for (const word = words[color]; pixel < next; pixel++) pixels[pixel] = word;
            }
        }
        return true;
    }

    paint(x, y, width, height, color) {
        const left = x > 0 ? x : 0;
        const top = y > 0 ? y : 0;
        const right = x + width < this.width ? x + width : this.width;
        const bottom = y + height < this.height ? y + height : this.height;
        const run = right - left;
        if (!(run > 0)) return;

        const pixels = this.pixels;
        for (let row = top; row < bottom; row++) {
            const start = row * this.width + left;
            const end = start + run;
            if (run > SHORT_RUN) pixels.fill(color, start, end);
            else for (let i = start; i < end; i++) pixels[i] = color;
        }
    }
}

// Alles, was der Pixelspeicher nicht selbst kann, reicht er an den echten Kontext durch.
function forwardOtherMembers(contextPrototype) {
    for (const [name, member] of Object.entries(Object.getOwnPropertyDescriptors(contextPrototype))) {
        if (OWN_MEMBERS.has(name)) continue;
        Object.defineProperty(PixelSurface.prototype, name, typeof member.value === 'function'
            ? { value(...args) { this.drawDirectly(); return this.context[name](...args); } }
            : {
                get() { return this.context[name]; },
                set(value) { this.drawDirectly(); this.context[name] = value; }
            });
    }
}

let isPrepared = false;

// null, wenn der Kontext keinen Pixelzugriff bietet (Testumgebungen ohne echte Leinwand)
export function createPixelSurface(context) {
    if (typeof CanvasRenderingContext2D === 'undefined' || !(context instanceof CanvasRenderingContext2D)) return null;
    if (!isPrepared) {
        forwardOtherMembers(CanvasRenderingContext2D.prototype);
        isPrepared = true;
    }
    return new PixelSurface(context);
}
