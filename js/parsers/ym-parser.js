// ==========================================
// YM BINARY FILE PARSER (YM2! / YM3! / YM3b / YM5! / YM6! / YMT1 / YMT2)
// ==========================================

import { YM_LEVELS, stepOfVolume } from '../worklets/lib/ym-levels.js';

const YM3_CLOCK = 2000000;
const YM3_PLAYER_RATE = 50;
const YM_HEADER_SIZE = 34;
const YM_FRAME_REGISTERS = 16;

function ascii(data, offset, length) {
    let value = '';
    for (let i = 0; i < length; i++) value += String.fromCharCode(data[offset + i]);
    return value;
}

function u16(data, offset) {
    return (data[offset] << 8) | data[offset + 1];
}

function u32(data, offset) {
    return data[offset] * 0x1000000 + (data[offset + 1] << 16) + (data[offset + 2] << 8) + data[offset + 3];
}

function requireBytes(data, offset, length, description) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > data.length) {
        throw new Error(`Ungültige oder abgeschnittene YM-Datei: ${description}`);
    }
}

function requireRange(value, maximum, description) {
    if (!Number.isSafeInteger(value) || value < 0 || value >= maximum) {
        throw new Error(`Ungültige YM-Datei: ${description}`);
    }
}

function readMetadataString(data, state, description) {
    const start = state.position;
    while (state.position < data.length && data[state.position] !== 0) state.position++;
    if (state.position >= data.length) throw new Error(`Ungültige oder abgeschnittene YM-Datei: ${description}`);
    const value = ascii(data, start, state.position - start);
    state.position++;
    return value;
}

// Digidrum als Spannung von 0 bis 1, wie eine Stimme des Chips sie ausgibt. Manche Dateien nennen statt des
// Samples schon die Lautstärken 0 bis 15, mit denen der ST es spielt.
function decodeDigidrum(data, offset, size, signed, already4Bit) {
    const bytes = data.subarray(offset, offset + size);
    if (!already4Bit) return Float32Array.from(bytes, byte => (signed ? byte ^ 0x80 : byte) / 255);
    if (bytes.some(byte => byte > 15)) throw new Error('Ungültige YM-Datei: 4-Bit-Digidrumwert außerhalb 0...15');
    return Float32Array.from(bytes, volume => YM_LEVELS[stepOfVolume(volume)]);
}

function parseYM2OrYM3(data, signature) {
    const isYM2 = signature === 'YM2!';
    const isYM3b = signature === 'YM3b';
    const trailerSize = isYM3b ? 4 : 0;
    const registerBytes = data.length - 4 - trailerSize;
    if (registerBytes < 14 || registerBytes % 14 !== 0) {
        throw new Error(`Ungültige oder abgeschnittene YM-Datei: ${signature}-Registerdaten müssen aus 14-Byte-Frames bestehen`);
    }

    const frameCount = registerBytes / 14;
    const loopFrame = isYM3b ? u32(data, data.length - 4) : 0;
    requireRange(loopFrame, frameCount, 'Loop-Frame außerhalb des Songs');
    const frames = new Array(frameCount);
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
        const frame = new Uint8Array(YM_FRAME_REGISTERS);
        for (let register = 0; register < 14; register++) frame[register] = data[4 + register * frameCount + frameIndex];
        if (isYM2) {
            // Leonard's YM2 replay uses a fixed envelope shape and a zero fine period.
            if (frame[13] !== 0xFF) {
                frame[12] = 0;
                frame[13] = 10;
            }
            // YM2 optionally addresses ST-Sound's built-in Mad Max drum bank. That
            // bank is not embedded in the file and is deliberately not guessed here.
            if ((frame[10] & 0x80) !== 0) {
                throw new Error('YM2-Datei verwendet die nicht eingebettete Mad-Max-Digidrumbank');
            }
        }
        frames[frameIndex] = frame;
    }

    return {
        frames,
        digidrums: [],
        metadata: {
            name: 'Unknown', author: 'Unknown', comment: '', type: signature,
            masterClock: YM3_CLOCK, playerRate: YM3_PLAYER_RATE, loopFrame,
            interleaved: true, digidrumCount: 0, digidrumSizes: [],
            sampleAttributes: { signed: false, already4Bit: false }
        }
    };
}

function parseYM5OrYM6(data, signature) {
    requireBytes(data, 0, YM_HEADER_SIZE + 4, 'YM5/YM6-Header');
    if (ascii(data, 4, 8) !== 'LeOnArD!') throw new Error('Ungültige YM-Datei: LeOnArD!-Signatur fehlt');

    const frameCount = u32(data, 12);
    if (frameCount === 0) throw new Error('Ungültige YM-Datei: keine Frames');
    const attributes = u32(data, 16);
    const digidrumCount = u16(data, 20);
    const masterClock = u32(data, 22);
    const playerRate = u16(data, 26);
    const loopFrame = u32(data, 28);
    const additionalDataSize = u16(data, 32);
    if (masterClock === 0) throw new Error('Ungültige YM-Datei: YM-Masterclock ist null');
    if (playerRate === 0) throw new Error('Ungültige YM-Datei: Playerrate ist null');
    requireRange(loopFrame, frameCount, 'Loop-Frame außerhalb des Songs');

    const state = { position: YM_HEADER_SIZE };
    requireBytes(data, state.position, additionalDataSize, 'Zusatzdaten');
    state.position += additionalDataSize;

    const signed = (attributes & 2) !== 0;
    const already4Bit = (attributes & 4) !== 0;
    const digidrums = new Array(digidrumCount);
    const digidrumSizes = new Array(digidrumCount);
    for (let index = 0; index < digidrumCount; index++) {
        requireBytes(data, state.position, 4, `Samplegröße ${index}`);
        const size = u32(data, state.position);
        state.position += 4;
        requireBytes(data, state.position, size, `Sampledaten ${index}`);
        digidrums[index] = decodeDigidrum(data, state.position, size, signed, already4Bit);
        digidrumSizes[index] = size;
        state.position += size;
    }

    const name = readMetadataString(data, state, 'Songname ist nicht terminiert') || 'Unknown';
    const author = readMetadataString(data, state, 'Autor ist nicht terminiert') || 'Unknown';
    const comment = readMetadataString(data, state, 'Kommentar ist nicht terminiert');
    const registerBytes = frameCount * YM_FRAME_REGISTERS;
    requireBytes(data, state.position, registerBytes + 4, 'Registerdaten oder End!-Marker');
    const registerStart = state.position;
    if (ascii(data, registerStart + registerBytes, 4) !== 'End!') throw new Error('Ungültige YM-Datei: End!-Marker fehlt');

    const interleaved = (attributes & 1) !== 0;
    const frames = new Array(frameCount);
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
        const frame = new Uint8Array(YM_FRAME_REGISTERS);
        for (let register = 0; register < YM_FRAME_REGISTERS; register++) {
            const offset = interleaved
                ? registerStart + register * frameCount + frameIndex
                : registerStart + frameIndex * YM_FRAME_REGISTERS + register;
            frame[register] = data[offset];
        }
        frames[frameIndex] = frame;
    }

    return {
        frames,
        digidrums,
        metadata: {
            name, author, comment, type: signature, masterClock, playerRate, loopFrame,
            interleaved, digidrumCount, digidrumSizes,
            sampleAttributes: { signed, already4Bit }
        }
    };
}

function parseYMT(data, signature) {
    requireBytes(data, 0, 30, 'YMT-Header');
    if (ascii(data, 4, 8) !== 'LeOnArD!') throw new Error('Ungültige YM-Datei: LeOnArD!-Signatur fehlt');

    const voices = u16(data, 12);
    const playerRate = u16(data, 14);
    const frameCount = u32(data, 16);
    const loopFrame = u32(data, 20);
    const sampleCount = u16(data, 24);
    const attributes = u32(data, 26);
    if (voices < 1 || voices > 4) throw new Error('Ungültige YM-Datei: YMT unterstützt ein bis vier Stimmen');
    if (playerRate === 0) throw new Error('Ungültige YM-Datei: Playerrate ist null');
    if (frameCount === 0) throw new Error('Ungültige YM-Datei: keine Frames');
    requireRange(loopFrame, frameCount, 'Loop-Frame außerhalb des Songs');

    const state = { position: 30 };
    const name = readMetadataString(data, state, 'Songname ist nicht terminiert') || 'Unknown';
    const author = readMetadataString(data, state, 'Autor ist nicht terminiert') || 'Unknown';
    const comment = readMetadataString(data, state, 'Kommentar ist nicht terminiert');
    const samples = new Array(sampleCount);

    for (let index = 0; index < sampleCount; index++) {
        requireBytes(data, state.position, signature === 'YMT2' ? 6 : 2, `YMT-Sampleheader ${index}`);
        const size = u16(data, state.position);
        state.position += 2;
        let repeatLength = size;
        if (signature === 'YMT2') {
            repeatLength = Math.min(u16(data, state.position), size);
            state.position += 4; // Repeat length plus the reserved word.
        }
        requireBytes(data, state.position, size, `YMT-Sampledaten ${index}`);
        samples[index] = {
            data: Float32Array.from(data.subarray(state.position, state.position + size), byte => (byte - 128) / 128),
            repeatLength
        };
        state.position += size;
    }

    const frameStride = voices * 4;
    const patternBytes = frameCount * frameStride;
    requireBytes(data, state.position, patternBytes, 'YMT-Patterndaten');
    const patternStart = state.position;
    const interleaved = (attributes & 1) !== 0;
    const frames = new Array(frameCount);
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
        const frame = new Uint8Array(frameStride);
        for (let byteIndex = 0; byteIndex < frameStride; byteIndex++) {
            frame[byteIndex] = data[patternStart + (interleaved
                ? byteIndex * frameCount + frameIndex
                : frameIndex * frameStride + byteIndex)];
        }
        for (let voice = 0; voice < voices; voice++) {
            const offset = voice * 4;
            const frequency = (frame[offset + 2] << 8) | frame[offset + 3];
            const sampleIndex = frame[offset];
            if (frequency !== 0 && sampleIndex !== 0xFF && sampleIndex >= sampleCount) {
                throw new Error(`Ungültige YM-Datei: Sampleindex ${sampleIndex} außerhalb der YMT-Samplebank`);
            }
        }
        frames[frameIndex] = frame;
    }

    return {
        frames,
        digidrums: [],
        tracker: {
            voices,
            frequencyShift: signature === 'YMT2' ? attributes >>> 28 : 0,
            samples
        },
        metadata: {
            name, author, comment, type: signature,
            masterClock: YM3_CLOCK, playerRate, loopFrame, interleaved,
            voices, sampleCount, digidrumCount: 0, digidrumSizes: [],
            sampleAttributes: { signed: false, already4Bit: false }
        }
    };
}

export function parseYM(input) {
    const data = input instanceof Uint8Array
        ? input
        : input instanceof ArrayBuffer
            ? new Uint8Array(input)
            : null;
    if (!data || data.length < 4) throw new Error('Ungültige oder abgeschnittene YM-Datei: Signatur fehlt');
    if (data.length >= 7) {
        const compression = ascii(data, 2, 5);
        if (compression === '-lh5-' || compression === '-lh0-') {
            throw new Error('DATEI IST KOMPRIMIERT! Bitte entpacke sie zuerst lokal mit 7-Zip.');
        }
    }

    const signature = ascii(data, 0, 4);
    if (signature === 'YM2!' || signature === 'YM3!' || signature === 'YM3b') return parseYM2OrYM3(data, signature);
    if (signature === 'YM5!' || signature === 'YM6!') return parseYM5OrYM6(data, signature);
    if (signature === 'YMT1' || signature === 'YMT2') return parseYMT(data, signature);
    throw new Error(`Nicht unterstützte YM-Signatur: ${signature}`);
}

export async function loadYmFile(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Datei nicht gefunden: ${url}`);
    return parseYM(await response.arrayBuffer());
}
