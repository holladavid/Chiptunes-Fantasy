// Liest ProTracker-Module mit vier Kanälen. Die Datei bleibt als Ganzes im (nachgebildeten) Chip-RAM, so
// wie sie ein Amiga laden würde; die Samples sind darin nur Adressen.

import { CHIP_RAM_MODULE_BASE } from '../worklets/lib/protracker-player.js';
import { findSongs } from '../worklets/lib/protracker-songs.js';

const HEADER_BYTES = 1084, PATTERN_BYTES = 1024, SAMPLE_COUNT = 31, SAMPLE_HEADER_BYTES = 30;
const ROWS = 64, CHANNELS = 4, CELL = 6;
const MAGICS = ['M.K.', 'M!K!', '4CHN', 'FLT4'];
const SILENCE = { start: 0, length: 1, finetune: 0, volume: 0, loopStart: 0, loopLength: 1 };
const LOWEST_PERIOD = 113; // B-3, der höchste Ton von ProTracker

const readText = bytes => String.fromCharCode(...bytes.subarray(0, (bytes.indexOf(0) + bytes.length + 1) % (bytes.length + 1)));

function readPattern(data, offset) {
    const cells = new Uint8Array(ROWS * CHANNELS * CELL);
    for (let i = 0; i < ROWS * CHANNELS; i++) {
        const [b0, b1, b2, b3] = data.subarray(offset + i * 4, offset + i * 4 + 4);
        cells.set([b1, b0 & 0x0F, (b0 & 0xF0) | (b2 >> 4), 0, b2 & 0x0F, b3], i * CELL);
    }
    return { numRows: ROWS, data: cells };
}

// options.song: Nummer des Liedes ab 0, falls das Modul mehrere enthält
export async function loadModFile(url, options = {}) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Datei nicht gefunden: ${url}`);
    return parseMod(new Uint8Array(await response.arrayBuffer()), options);
}

export function parseMod(data, { song } = {}) {
    const magic = String.fromCharCode(...data.subarray(1080, 1084));
    if (!MAGICS.includes(magic)) throw new Error(`Kein gültiges 4-Kanal ProTracker MOD-Format. Tag gefunden: ${magic}`);

    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const songLength = data[950];
    const patternCount = Math.max(...data.subarray(952, 1080)) + 1;
    const patterns = Array.from({ length: patternCount }, (_, i) => readPattern(data, HEADER_BYTES + i * PATTERN_BYTES));

    let offset = HEADER_BYTES + patternCount * PATTERN_BYTES;
    const samplesAt = offset;
    const sampleTable = [null];
    for (let i = 0; i < SAMPLE_COUNT; i++) {
        const header = 20 + i * SAMPLE_HEADER_BYTES + 22;
        const length = view.getUint16(header);
        const loopStart = view.getUint16(header + 4), loopLength = Math.max(1, view.getUint16(header + 6));
        const start = CHIP_RAM_MODULE_BASE + offset;
        const finetune = data[header + 2] & 15, volume = Math.min(64, data[header + 3]);
        // Alle Längen in Wörtern. Beginnt die Schleife nicht am Anfang, spielt ProTracker nur bis zu ihrem Ende.
        sampleTable.push(length === 0 ? { ...SILENCE, finetune, volume } : {
            start,
            length: loopStart > 0 ? loopStart + loopLength : length,
            finetune,
            volume,
            loopStart: start + loopStart * 2,
            loopLength
        });
        offset += length * 2;
    }

    const chipRam = new Int8Array(CHIP_RAM_MODULE_BASE + Math.max(offset, data.length) + 2);
    chipRam.set(data, CHIP_RAM_MODULE_BASE);
    // Ohne Schleife läuft Paula nach dem Ende auf dem ersten Wort weiter; ProTracker löscht es deshalb.
    const used = sampleTable.filter(sample => sample && sample.start > 0);
    for (const sample of used) if (sample.loopLength === 1) chipRam.fill(0, sample.loopStart, sample.loopStart + 2);

    const lowestPeriod = patterns.reduce((lowest, { data: cells }) => {
        for (let at = 0; at < cells.length; at += CELL) {
            const period = cells[at] | (cells[at + 1] << 8);
            if (period > 0 && period < lowest) lowest = period;
        }
        return lowest;
    }, LOWEST_PERIOD);

    const module = { lowestPeriod, songLength, orderTable: data.slice(952, 952 + songLength), patterns, sampleTable };
    const songs = findSongs(module);
    const selected = Number(song) || 0;
    if (!songs[selected]) throw new Error(`Das Modul enthält nur ${songs.length} Stücke`);

    return {
        isSequenced: true,
        type: 'MOD',
        ...module,
        chipRam,
        numChannels: CHANNELS,
        startOrder: songs[selected].order,
        selectedSong: selected,
        lengths: songs.map(({ frames }) => frames / 50),
        length: Math.max(1, Math.round(songs[selected].frames)),
        metadata: {
            name: readText(data.subarray(0, 20)).trim() || 'UNTITLED AMIGA TRACK',
            author: 'UNKNOWN SCENER',
            comment: 'PROTRACKER PATTERNS LOADED',
            type: 'ProTracker 4-Channel',
            magic,
            songs: songs.length,
            songLength,
            bpm: 125,
            speed: 6,
            totalSampleBytes: offset - samplesAt,
            loopedSampleCount: used.filter(({ loopLength }) => loopLength > 1).length,
            usesFinetune: used.some(({ finetune }) => finetune !== 0),
            instrumentCount: used.length,
            patternCount,
            fileSize: data.length
        }
    };
}
