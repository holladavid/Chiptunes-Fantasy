import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { simulateTrackerPass, findTimelineRow } from '../js/worklets/lib/tracker-timeline.js';

// Ein Pattern mit 64 Zeilen und 4 Kanälen; cells: { "row:channel": [Effekt, Parameter] }
function pattern(cells = {}) {
    const data = new Uint8Array(64 * 4 * 6);
    for (const [key, [effect, param]] of Object.entries(cells)) {
        const [row, channel] = key.split(':').map(Number);
        data[(row * 4 + channel) * 6 + 4] = effect;
        data[(row * 4 + channel) * 6 + 5] = param;
    }
    return { numRows: 64, data };
}
const sim = (orderTable, patterns, extra = {}) => simulateTrackerPass({ orderTable, songLength: orderTable.length, patterns, numChannels: 4, ...extra });

test('one pattern at speed 6 and 125 BPM lasts 384 frames', () => {
    assert.equal(sim([0], [pattern()]).frames, 384);
});

test('Fxx changes speed and tempo, and the row that carries it already uses the new value', () => {
    assert.equal(sim([0], [pattern({ '0:0': [0x0F, 3] })]).frames, 192);
    assert.equal(sim([0], [pattern({ '0:0': [0x0F, 150] })]).frames, 320);
});

test('Dxx skips the rest of a pattern, Bxx forward jumps skip orders', () => {
    assert.equal(sim([0, 1], [pattern({ '10:0': [0x0D, 0] }), pattern()]).frames, 11 * 6 + 64 * 6);
    assert.equal(sim([0, 1, 2], [pattern({ '63:0': [0x0B, 2] }), pattern(), pattern()]).frames, 2 * 64 * 6);
});

test('a jump back to the same or an earlier order ends the pass', () => {
    assert.equal(sim([0, 1], [pattern(), pattern({ '63:0': [0x0B, 0] })]).frames, 2 * 64 * 6);
    assert.equal(sim([0], [pattern({ '63:0': [0x0B, 0] })]).frames, 64 * 6);
});

test('EEx pattern delay stretches a row', () => {
    assert.equal(sim([0], [pattern({ '0:0': [0x0E, 0xE2] })]).frames, 63 * 6 + 6 * 3);
});

test('the timeline records every played row and is found by time', () => {
    const timeline = sim([0, 1], [pattern({ '0:0': [0x0F, 3] }), pattern()]);
    assert.equal(timeline.count, 128);
    assert.equal(findTimelineRow(timeline, 0), 0);
    assert.equal(findTimelineRow(timeline, 192 + 3 * 5 + 1), 64 + 5); // Speed 3 gilt auch in der zweiten Order weiter
    assert.equal(timeline.orders[64], 1);
    assert.equal(timeline.speeds[64], 3);
});

// --- echte Module im echten Worklet ---------------------------------------------------------
globalThis.fetch = async (url) => {
    const file = new URL(`../${url}`, import.meta.url);
    if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: 'not found' };
    const buffer = fs.readFileSync(file);
    return { ok: true, status: 200, arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) };
};
globalThis.sampleRate = 44100;
globalThis.currentFrame = 0;
let Processor;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage: (message) => this.onPost?.(message), onmessage: null }; } };
globalThis.registerProcessor = (_name, processorClass) => { Processor = processorClass; };
await import('../js/worklets/amiga/paula-exact.js');
const { loadModFile } = await import('../js/parsers/mod-parser.js');

async function positions(url, seconds) {
    const track = await loadModFile(url);
    const processor = new Processor();
    const seen = [];
    processor.onPost = (message) => { if (message instanceof Float32Array) seen.push(message[2]); };
    processor.port.onmessage({ data: { type: 'CLEAR_SAMPLES' } });
    for (const name in (track.samples || {})) processor.port.onmessage({ data: { type: 'UPLOAD_SAMPLE', name, data: track.samples[name] } });
    processor.port.onmessage({ data: { type: 'PLAY_TRACK', track } });
    const out = [[new Float32Array(128), new Float32Array(128)]];
    globalThis.currentFrame = 0;
    for (let index = 0; index < seconds * 44100; index += 128) { processor.process([], out); globalThis.currentFrame += 128; }
    return { track, seen };
}

test('the module length follows the real speed instead of assuming speed 6', async () => {
    assert.equal((await loadModFile('tracks/amiga/games/giana-sisters/title-screen.mod')).length, 4800);
});

test('Shadow of the Beast alternates speed 4 and 5 and its time never runs backwards', async () => {
    const { seen } = await positions('tracks/amiga/games/shadow-of-the-beast-title.mod', 25);
    assert.ok(seen.length > 1000);
    for (let index = 1; index < seen.length; index++) assert.ok(seen[index] >= seen[index - 1], `${index}: ${seen[index - 1]} -> ${seen[index]}`);
    assert.ok(seen.at(-1) >= 1200 && seen.at(-1) <= 1260, String(seen.at(-1)));
});
