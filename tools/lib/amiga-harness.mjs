// Spielt Stücke aus der Amiga-Bibliothek offline durch die echten Worklets, ohne Master-Stufe.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const AMIGA_CORES = ['exact', 'fantasy'];

const processors = new Map();
globalThis.sampleRate = 48000;
globalThis.currentFrame ??= 0;
globalThis.AudioWorkletProcessor = class {
    constructor() {
        this.messages = []; // alles außer den Registerbildern
        this.port = { onmessage: null, postMessage: message => message instanceof Float32Array || this.messages.push(message) };
    }
};
globalThis.registerProcessor = (name, processor) => processors.set(name, processor);
globalThis.fetch = async url => {
    const bytes = readFileSync(path.resolve(PROJECT_ROOT, String(url)));
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
};
for (const core of AMIGA_CORES) await import(`../../js/worklets/amiga/paula-${core}.js`);
const { amigaPlaylist } = await import('../../tracks/amiga/playlist.js');

export { amigaPlaylist };
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const sourceBytes = relative => readFileSync(path.join(PROJECT_ROOT, relative));

// trackPath wie in der Playlist, song ab 0
export function loadAmigaTrack(trackPath, song) {
    const entry = amigaPlaylist.find(candidate => candidate.path === trackPath);
    if (!entry) throw new Error(`Nicht in der Playlist: ${trackPath}`);
    return entry.loadAsync(song === undefined ? {} : { song });
}

export function startCore(core, track, rate = 48000) {
    globalThis.sampleRate = rate;
    const processor = new (processors.get(`paula-${core}-processor`))();
    processor.port.onmessage({ data: { type: 'PLAY_TRACK', track } });
    return processor;
}

// blocks: Blockgrößen, der Reihe nach wiederholt
export function renderCore(processor, seconds, { rate = 48000, blocks = [128] } = {}) {
    const frames = Math.round(seconds * rate);
    const left = new Float32Array(frames), right = new Float32Array(frames);
    for (let at = 0, i = 0; at < frames; i++) {
        const end = Math.min(frames, at + blocks[i % blocks.length]);
        processor.process([], [[left.subarray(at, end), right.subarray(at, end)]]);
        at = end;
    }
    return { left, right };
}

export function measure({ left, right }) {
    let peak = 0, sum = 0, nonFinite = 0;
    for (const side of [left, right]) {
        for (const value of side) {
            if (!Number.isFinite(value)) nonFinite++;
            sum += value * value;
            if (Math.abs(value) > peak) peak = Math.abs(value);
        }
    }
    return { sha256: sha256(Buffer.concat([left, right].map(side => Buffer.from(side.buffer)))), rms: Math.sqrt(sum / (2 * left.length)), peak, nonFinite };
}

// channels: je Kanal ein Float32Array
export function encodeWav(channels, rate) {
    const frames = channels[0].length, frameBytes = channels.length * 2;
    const data = Buffer.alloc(frames * frameBytes);
    for (let i = 0; i < frames; i++) {
        channels.forEach((samples, c) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * frameBytes + c * 2));
    }
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + data.length, 4);
    header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(channels.length, 22);
    header.writeUInt32LE(rate, 24);
    header.writeUInt32LE(rate * frameBytes, 28);
    header.writeUInt16LE(frameBytes, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(data.length, 40);
    return Buffer.concat([header, data]);
}
