// Was verlangt ein Demo-Effekt der alten Hardware ab? Misst jeden Effekt für sich in der Auflösung
// seines Rechners: wie viele Pixel sich je Bild ändern, wie viele Farben eine Rasterzeile braucht und,
// auf dem C64, wie viele Zeichenfelder mit den Farben des Grafikmodus auskommen.
//
//   node tools/dse-hardware-profile.mjs [c64|amiga|atari]
//
// Die Bewertung dazu steht in doc/concepts/dse_hardware_feasibility.md.

import { dseRegistry } from '../js/visuals/dse/registry.js';
import { musicAt } from '../test/helpers/demo-screen.mjs';

const MACHINES = { c64: [320, 200], amiga: [320, 256], atari: [320, 200] };
const STATES = { playing: 6, climax: 6 };              // Sekunden je Zustand
const NOTHING = -1;
const percent = (share) => `${Math.round(share * 100)} %`.padStart(7);

// Leinwand aus Farbnummern. Was ein Effekt außer Rechtecken und Farbfeldern aufruft, ändert ein voll
// sichtbares Bild nicht und wird übergangen.
class Picture {
    constructor(width, height) {
        this.canvas = { width, height };
        this.pixels = new Int32Array(width * height).fill(NOTHING);
        this.fillStyle = '#000000';
        for (const name of ['save', 'restore', 'beginPath', 'rect', 'clip']) this[name] = () => {};
    }

    fillRect(x, y, w, h) {
        const { width, height } = this.canvas;
        const color = parseInt(this.fillStyle.slice(1), 16);
        for (let line = Math.max(0, y); line < Math.min(height, y + h); line++) {
            this.pixels.fill(color, line * width + Math.max(0, x), line * width + Math.max(0, Math.min(width, x + w)));
        }
    }

    paintCells({ cells, columns, cellWidth, palette, registers, free, top }, { left, right, first, last }) {
        const { width } = this.canvas;
        for (let row = first; row < last; row++) {
            for (let x = left * cellWidth; x < Math.min(width, right * cellWidth); x++) {
                const cell = cells[row * columns + Math.floor(x / cellWidth)];
                if (cell !== free) this.pixels[(top + row) * width + x] = parseInt(palette[registers ? registers[row * 16 + cell] : cell].slice(1), 16);
            }
        }
        return true;
    }
}

for (const system of process.argv[2] ? [process.argv[2]] : Object.keys(MACHINES)) {
    const [width, height] = MACHINES[system];
    console.log(`\n${system}, ${width} × ${height}`);
    console.log('Effekt'.padEnd(22), 'belegt', 'neu/Bild', 'höchstens', 'Farben je Zeile', system === 'c64' ? '  Felder: Hires, Multicolor, FLI, freier' : '  Farben im Bild');
    for (const { Class, metadata } of dseRegistry) {
        if (!metadata.systems.includes(system) && !metadata.systems.includes('all')) continue;
        if (metadata.isVoid || metadata.isDisabled) continue;
        const { painted, changed, most, lineColors, colors, modes } = measure(new Class(), system, width, height);
        console.log(metadata.name.padEnd(22), percent(painted), percent(changed), percent(most), String(lineColors).padStart(10), '      ',
            system === 'c64' ? Object.values(modes).map(percent).join('') : colors);
    }
}

function measure(dse, system, width, height) {
    dse.announceTrack?.({ name: 'Chiptunes Fantasy', author: 'Nobody' });
    dse.setTrackInfo?.({ name: 'CHIPTUNES FANTASY', author: 'NOBODY', type: 'TEST' });
    const totals = { painted: 0, changed: 0, most: 0, lineColors: 0, colors: 0, modes: { hires: 0, multicolor: 0, fli: 0, free: 0 } };
    let [frames, samples, before, t] = [0, 0, null, 0];
    for (const [state, seconds] of Object.entries(STATES)) {
        for (let frame = 0; frame < seconds * 50; frame++, t += 0.02) {
            const picture = new Picture(width, height);
            dse.render(picture, width, height, t, state, frame * 0.02, musicAt(t, { state, system }));
            const { pixels } = picture;
            if (t > 1) {
                const changed = pixels.reduce((count, color, i) => count + (color === before[i] ? 0 : 1), 0) / pixels.length;
                totals.changed += changed;
                totals.most = Math.max(totals.most, changed);
                totals.painted += pixels.reduce((count, color) => count + (color === NOTHING ? 0 : 1), 0) / pixels.length;
                frames++;
                if (frame % 10 === 0) {
                    for (let line = 0; line < height; line++) totals.lineColors = Math.max(totals.lineColors, new Set(pixels.subarray(line * width, (line + 1) * width)).size);
                    totals.colors = Math.max(totals.colors, new Set(pixels).size);
                    if (system === 'c64') addModes(totals.modes, pixels, width, height);
                    samples++;
                }
            }
            before = pixels;
        }
    }
    totals.changed /= frames;
    totals.painted /= frames;
    for (const mode of Object.keys(totals.modes)) totals.modes[mode] /= samples;
    return totals;
}

// Ordnet jedes Feld von 8 × 8 Pixeln dem einfachsten Grafikmodus zu, der seine Farben zeigen kann.
function addModes(modes, pixels, width, height) {
    const cells = (width / 8) * (height / 8);
    for (let top = 0; top < height; top += 8) {
        for (let left = 0; left < width; left += 8) {
            const all = new Set();
            const lines = [];
            let isDoubled = true;                       // Doppelpixel wie im Multicolor-Modus
            for (let y = top; y < top + 8; y++) {
                const line = new Set();
                for (let x = left; x < left + 8; x += 2) {
                    const [a, b] = [pixels[y * width + x], pixels[y * width + x + 1]];
                    if (a !== b) isDoubled = false;
                    line.add(a).add(b);
                    all.add(a).add(b);
                }
                lines.push(line.size);
            }
            const fitsLines = lines.every((size) => size <= (isDoubled ? 4 : 2)); // Farben je Zeile neu, wie bei FLI
            const mode = all.size <= 2 ? 'hires' : (isDoubled && all.size <= 4 ? 'multicolor' : (fitsLines ? 'fli' : 'free'));
            modes[mode] += 1 / cells;
        }
    }
}
