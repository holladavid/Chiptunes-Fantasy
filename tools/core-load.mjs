// Misst, wie viel Rechenzeit jeder Audio-Kern braucht, und leitet daraus die Stufe der
// CPU-Anzeige ab (cpu in js/worklets/registry.js).
//   node tools/core-load.mjs [--seconds 20]
// Gemessen wird nur process() in 128er-Blöcken bei 48 kHz, in Prozent eines Prozessorkerns.
// Absolute Werte hängen vom Rechner ab, die Reihenfolge der Kerne kaum. Der Lauf sagt nichts
// über Aussetzer auf einem bestimmten Gerät.
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const SAMPLE_RATE = 48000;
const BLOCK = 128;
const WARMUP_SECONDS = 4;

const TRACKS = {
    c64: ['games/commando.sid', 'games/last-ninja.sid', 'games/wizball.sid'],
    amiga: ['demoscene/space-debris.mod', 'games/wings-of-death/level-1.hipc', 'tracker-xm/space-debris.xm'],
    atari: ['games/xenon/title.ym', 'games/ik-plus.ym', 'games/xenon-2/megablast.ym'],
    'sndh-exact': ['games/jupiter-probe.sndh', 'games/turrican/turrican-1-suite.sndh', 'games/spherical.sndh'],
    'vgm-exact': [/\.vg[mz]$/i]
};

export function cpuStep(percent) {
    if (percent < 10) return 1;
    if (percent < 25) return 2;
    return percent < 50 ? 3 : 4;
}

async function measure({ system, core, tracks, seconds }) {
    globalThis.window = globalThis;
    globalThis.sampleRate = SAMPLE_RATE;
    globalThis.currentFrame = 0;
    globalThis.currentTime = 0;
    globalThis.fetch = async (url) => {
        const bytes = readFileSync(new URL(decodeURIComponent(String(url)).replace(/^.*?tracks\//, 'tracks/'), ROOT));
        return new Response(bytes);
    };
    const processors = new Map();
    globalThis.registerProcessor = (name, type) => processors.set(name, type);
    globalThis.AudioWorkletProcessor = class {
        constructor() { this.port = { onmessage: null, postMessage() {} }; }
    };
    console.log = console.warn = () => {};

    const { trackRegistry } = await import(new URL('tracks/index.js', ROOT));
    const { createSndhTrackData } = await import(new URL('js/audio/sndh-track.js', ROOT));
    await import(new URL(core.file, ROOT));

    const results = [];
    for (const wanted of tracks) {
        const track = trackRegistry[system].find(({ path }) => (wanted instanceof RegExp ? wanted.test(path) : path === wanted));
        if (!track) throw new Error(`Messstück fehlt in der Playlist: ${wanted}`);
        const parsed = await track.loadAsync({});
        const processor = new (processors.get(core.processor))({ outputChannelCount: [2] });
        const send = (data) => processor.port.onmessage({ data });

        // Dieselben Nachrichten wie startPlayback() in js/app.js.
        if (system === 'c64') {
            send({ ...parsed, length: 50 * 600, startSong: parsed.startSong || 1 });
        } else if (system === 'amiga') {
            for (const [name, data] of Object.entries(parsed.samples || {})) send({ type: 'UPLOAD_SAMPLE', name, data });
            const data = parsed.isSequenced ? parsed : Object.assign(parsed.frames, { metadata: parsed.metadata });
            send({ type: 'PLAY_TRACK', track: data });
        } else if (parsed.format === 'SNDH') {
            const data = createSndhTrackData(parsed);
            send({
                type: 'PLAY_TRACK', track: data.sndh, subtune: data.selectedSubtune, length: data.length,
                playerRate: data.metadata.playerRate, format: 'SNDH'
            });
        } else if (parsed.format === 'VGM') {
            send({ type: 'PLAY_TRACK', track: parsed });
        } else {
            send({
                type: 'PLAY_TRACK', track: parsed.frames, digidrums: parsed.digidrums || [],
                masterClock: parsed.metadata?.masterClock, playerRate: parsed.metadata?.playerRate || 50,
                loopFrame: parsed.metadata?.loopFrame || 0, format: parsed.metadata?.type, tracker: parsed.tracker || null
            });
        }

        const output = [[new Float32Array(BLOCK), new Float32Array(BLOCK)]];
        const warmup = Math.round(WARMUP_SECONDS * SAMPLE_RATE / BLOCK);
        const blocks = Math.round(seconds * SAMPLE_RATE / BLOCK);
        let elapsed = 0;
        let energy = 0;
        for (let block = 0; block < warmup + blocks; block++) {
            const start = performance.now();
            processor.process([], output, {});
            if (block >= warmup) elapsed += performance.now() - start;
            globalThis.currentFrame += BLOCK;
            globalThis.currentTime = globalThis.currentFrame / SAMPLE_RATE;
            for (const sample of output[0][0]) energy += sample * sample;
        }
        if (!(energy > 0)) throw new Error(`${core.id}: ${track.path} blieb stumm, die Messung wäre wertlos`);
        results.push({ path: track.path, percent: elapsed / (seconds * 10) });
    }
    return results;
}

if (!isMainThread) {
    parentPort.postMessage(await measure(workerData));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const index = process.argv.indexOf('--seconds');
    const seconds = index < 0 ? 20 : Number(process.argv[index + 1]);
    if (!(seconds > 0)) throw new RangeError('--seconds muss positiv sein');
    const { workletRegistry } = await import(new URL('js/worklets/registry.js', ROOT));

    console.log('Kern            Anzeige  Messung  Stufe  Einzelwerte');
    for (const [system, cores] of Object.entries(workletRegistry)) {
        for (const { id, file, processor, cpu } of cores) {
            // Eigener Thread je Kern: frische Globals, kein gemeinsam aufgewärmter JIT.
            const results = await new Promise((resolve, reject) => {
                const worker = new Worker(new URL(import.meta.url), {
                    workerData: { system, core: { id, file, processor }, tracks: TRACKS[id] || TRACKS[system], seconds }
                });
                worker.once('message', resolve);
                worker.once('error', reject);
            });
            const mean = results.reduce((sum, { percent }) => sum + percent, 0) / results.length;
            const step = cpuStep(mean);
            console.log(`${id.padEnd(16)}${String(cpu).padStart(4)}/4${mean.toFixed(0).padStart(8)} %${String(step).padStart(5)}/4${step === cpu ? '  ' : ' !'} `
                + results.map(({ path, percent }) => `${path.split('/').pop()} ${percent.toFixed(0)} %`).join(', '));
        }
    }
}
