// Liest FastTracker-II-Module (XM). Samples kommen als Zahlen von -1 bis 1 heraus, mit Rand für die
// Interpolation; 16-Bit-Samples behalten ihre Auflösung.

import { FastTrackerPlayer } from '../worklets/lib/fasttracker-player.js';
import { padSample } from '../worklets/lib/sample-voice.js';

const CELL = 6;
const SAMPLE_16_BIT = 16, LOOP_MASK = 3, LOOP_PING_PONG = 2;
const ENVELOPE_ON = 1, ENVELOPE_SUSTAIN = 2, ENVELOPE_LOOP = 4;
const LONGEST_TICKS = 50 * 3600;
const SILENT_VOICE = { start() {}, stop() {}, set() {} };

const readText = bytes => String.fromCharCode(...bytes).replace(/\0.*$/s, '').trim();

export async function loadXmFile(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Datei nicht gefunden: ${url}`);
    return parseXm(new Uint8Array(await response.arrayBuffer()));
}

function readPattern(view, data, offset, channels) {
    const headerBytes = view.getUint32(offset, true);
    const numRows = view.getUint16(offset + 5, true), packedBytes = view.getUint16(offset + 7, true);
    const cells = new Uint8Array(numRows * channels * CELL);
    let at = offset + headerBytes;
    for (let i = 0; packedBytes > 0 && i < numRows * channels; i++) {
        const mask = data[at] & 0x80 ? data[at++] : 0x1F;
        const read = bit => mask & bit ? data[at++] : 0;
        const note = read(1), instrument = read(2), volume = read(4), effect = read(8), param = read(16);
        cells.set([note, 0, instrument, volume, effect, param], i * CELL);
    }
    return { pattern: { numRows, data: cells }, end: offset + headerBytes + packedBytes };
}

// Hüllkurve als Punkte [Tick, Wert]; sustain, loopStart und loopEnd sind Punktnummern oder -1.
function readEnvelope(view, data, points, count, settings, flags) {
    if ((flags & ENVELOPE_ON) === 0 || count === 0) return null;
    return {
        points: Array.from({ length: count }, (_, i) => [view.getUint16(points + i * 4, true), Math.min(64, view.getUint16(points + i * 4 + 2, true))]),
        sustain: flags & ENVELOPE_SUSTAIN ? data[settings] : -1,
        loopStart: flags & ENVELOPE_LOOP ? data[settings + 1] : -1,
        loopEnd: flags & ENVELOPE_LOOP ? data[settings + 2] : -1
    };
}

// Jeder Wert steht als Differenz zum vorigen in der Datei.
function readSampleData(view, offset, bytes, is16Bit) {
    const values = new Float32Array(is16Bit ? bytes >> 1 : bytes);
    let value = 0;
    for (let i = 0; i < values.length; i++) {
        value = is16Bit ? (value + view.getInt16(offset + i * 2, true)) << 16 >> 16 : (value + view.getInt8(offset + i)) << 24 >> 24;
        values[i] = value / (is16Bit ? 32768 : 128);
    }
    return values;
}

function buildSample(header, data) {
    const { type } = header;
    const divisor = type & SAMPLE_16_BIT ? 2 : 1;
    let loopStart = Math.floor(header.loopStart / divisor);
    let loopLength = type & LOOP_MASK ? Math.floor(header.loopLength / divisor) : 0;
    loopStart = Math.min(loopStart, data.length);
    loopLength = Math.min(loopLength, data.length - loopStart);
    let values = data;
    if ((type & LOOP_MASK) === LOOP_PING_PONG && loopLength > 0) {
        // Hin und zurück wird zu einer doppelt so langen Schleife nach vorn.
        values = new Float32Array(loopStart + loopLength * 2);
        values.set(data.subarray(0, loopStart + loopLength));
        values.set(data.slice(loopStart, loopStart + loopLength).reverse(), loopStart + loopLength);
        loopLength *= 2;
    }
    return {
        data: padSample(values, loopStart, loopLength),
        end: loopLength > 0 ? loopStart + loopLength : values.length,
        loopStart, loopLength,
        volume: Math.min(64, header.volume), pan: header.pan, finetune: header.finetune, relativeNote: header.relativeNote
    };
}

function readInstrument(view, data, offset) {
    const headerBytes = view.getUint32(offset, true), sampleCount = view.getUint16(offset + 27, true);
    let at = offset + headerBytes;
    if (sampleCount === 0) return { instrument: null, end: at };

    const sampleHeaderBytes = view.getUint32(offset + 29, true);
    const headers = [];
    for (let s = 0; s < sampleCount; s++, at += sampleHeaderBytes) {
        headers.push({
            bytes: view.getUint32(at, true), loopStart: view.getUint32(at + 4, true), loopLength: view.getUint32(at + 8, true),
            volume: data[at + 12], finetune: view.getInt8(at + 13), type: data[at + 14], pan: data[at + 15], relativeNote: view.getInt8(at + 16)
        });
    }
    const samples = [];
    for (const header of headers) {
        samples.push(buildSample(header, readSampleData(view, at, header.bytes, (header.type & SAMPLE_16_BIT) !== 0)));
        at += header.bytes;
    }
    return {
        instrument: {
            samples,
            keymap: data.slice(offset + 33, offset + 129),
            volumeEnvelope: readEnvelope(view, data, offset + 129, data[offset + 225], offset + 227, data[offset + 233]),
            panEnvelope: readEnvelope(view, data, offset + 177, data[offset + 226], offset + 230, data[offset + 234]),
            vibratoType: data[offset + 235], vibratoSweep: data[offset + 236], vibratoDepth: data[offset + 237], vibratoRate: data[offset + 238],
            fadeout: view.getUint16(offset + 239, true)
        },
        bytes: headers.reduce((sum, header) => sum + header.bytes, 0),
        end: at
    };
}

// Dauer bis zur ersten Wiederholung in Fünfzigstelsekunden
function measure(module) {
    const player = new FastTrackerPlayer(module, Array(module.numChannels).fill(SILENT_VOICE));
    let frames = 0;
    for (let tick = 0; tick < LONGEST_TICKS && player.passes === 0; tick++) {
        player.run();
        if (player.passes === 0) frames = player.position;
    }
    return Math.max(1, Math.round(frames));
}

export function parseXm(data) {
    if (readText(data.subarray(0, 17)) !== 'Extended Module:') throw new Error('Ungültiges Dateiformat! Kein FastTracker II XM-Header gefunden.');
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const word = offset => view.getUint16(offset, true);
    const songLength = word(64), restart = word(66), numChannels = word(68), patternCount = word(70), instrumentCount = word(72);
    const linearFreq = (word(74) & 1) === 1;
    const speed = word(76) || 6, bpm = word(78) || 125;

    let offset = 60 + view.getUint32(60, true);
    const patterns = [];
    for (let i = 0; i < patternCount; i++) {
        const { pattern, end } = readPattern(view, data, offset, numChannels);
        patterns.push(pattern);
        offset = end;
    }
    const instruments = [null]; // gezählt wird ab 1
    let totalSampleBytes = 0;
    for (let i = 0; i < instrumentCount; i++) {
        const { instrument, bytes = 0, end } = readInstrument(view, data, offset);
        instruments.push(instrument);
        totalSampleBytes += bytes;
        offset = end;
    }

    const module = {
        songLength, restart: restart < songLength ? restart : 0, orderTable: data.slice(80, 80 + songLength),
        patterns, instruments, numChannels, linearFreq, speed, bpm
    };
    const samples = instruments.flatMap(instrument => instrument?.samples || []).filter(({ end }) => end > 0);
    return {
        isSequenced: true,
        type: 'XM',
        ...module,
        length: measure(module),
        metadata: {
            name: readText(data.subarray(17, 37)) || 'UNTITLED XM TRACK',
            author: 'UNKNOWN SCENER',
            comment: `MADE WITH ${readText(data.subarray(38, 58)) || 'AN UNKNOWN TRACKER'}`,
            voices: `${numChannels} SOFTWARE VOICES`,
            type: `FastTracker II (${numChannels}-Channel)`,
            magic: 'XM',
            songLength, numChannels, bpm, speed, linearFreq, totalSampleBytes, patternCount,
            loopedSampleCount: samples.filter(({ loopLength }) => loopLength > 0).length,
            instrumentCount: samples.length,
            fileSize: data.length
        }
    };
}
