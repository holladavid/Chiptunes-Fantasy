// Baut kleine ProTracker-Module für Tests.
import { parseMod } from '../../js/parsers/mod-parser.js';

// rows: { "zeile:kanal": [periode, sample, effekt, parameter] }, samples: { nummer: { words, loop: [anfang, länge], finetune, volume } }
export function buildMod({ patterns = [{}], orders = patterns.map((_, i) => i), samples = { 1: {} } } = {}) {
    const sizes = Array.from({ length: 31 }, (_, i) => samples[i + 1] ? samples[i + 1].words ?? 64 : 0);
    const bytes = new Uint8Array(1084 + patterns.length * 1024 + sizes.reduce((sum, words) => sum + words * 2, 0));
    const view = new DataView(bytes.buffer);
    let data = 1084 + patterns.length * 1024;
    sizes.forEach((words, i) => {
        const { finetune = 0, volume = 64, loop = [0, 1] } = samples[i + 1] || {};
        const header = 42 + i * 30;
        view.setUint16(header, words);
        bytes[header + 2] = finetune & 15;
        bytes[header + 3] = words ? volume : 0;
        view.setUint16(header + 4, loop[0]);
        view.setUint16(header + 6, loop[1]);
        for (let b = 0; b < words * 2; b++) bytes[data++] = (i + 1) * 16 + b % 16;
    });
    bytes[950] = orders.length;
    bytes[951] = 127;
    bytes.set(orders, 952);
    bytes.set([...'M.K.'].map(letter => letter.charCodeAt(0)), 1080);
    patterns.forEach((rows, p) => {
        for (const [place, [period, sample = 0, effect = 0, param = 0]] of Object.entries(rows)) {
            const [row, channel] = place.split(':').map(Number);
            bytes.set([(sample & 0xF0) | (period >> 8), period & 255, ((sample & 15) << 4) | effect, param], 1084 + p * 1024 + (row * 4 + channel) * 4);
        }
    });
    return parseMod(bytes);
}

// Attrappe, die mitschreibt; period, volume, location und length zeigen den letzten Stand.
export class RecordingChannel {
    constructor() {
        this.starts = [];
        this.volume = 0;
    }
    writeLC(value) { this.location = value; }
    writeLEN(value) { this.length = value; }
    writePER(value) { this.period = value; }
    writeVOL(value) { this.volume = Math.max(0, Math.min(64, value)); }
    stopDMA() {}
    startDMA() { this.starts.push({ location: this.location, length: this.length, period: this.period }); }
}
