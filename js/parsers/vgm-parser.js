// Minimal, strict VGM/VGZ reader for YM2149 register streams.
// Unsupported devices are rejected instead of being silently ignored.

const VGM_SAMPLE_RATE = 44_100;
const MAX_VGM_BYTES = 64 * 1024 * 1024;

export class VgmFormatError extends Error {
    constructor(code, message, offset = null) {
        super(message);
        this.name = 'VgmFormatError';
        this.code = code;
        this.offset = offset;
    }
}

function fail(code, message, offset = null) {
    throw new VgmFormatError(code, `Ungültige VGM-Datei: ${message}`, offset);
}

function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    fail('INVALID_INPUT', 'erwartet werden ein ArrayBuffer oder Uint8Array');
}

function ascii(bytes, offset, length) {
    let result = '';
    for (let index = 0; index < length; index++) result += String.fromCharCode(bytes[offset + index]);
    return result;
}

function u16(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
}

function u32(bytes, offset) {
    return (bytes[offset] + bytes[offset + 1] * 0x100 +
        bytes[offset + 2] * 0x10000 + bytes[offset + 3] * 0x1000000) >>> 0;
}

function requireRange(bytes, offset, length, description) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 0 || offset + length > bytes.length) {
        fail('TRUNCATED', `${description} liegt außerhalb der Datei`, offset);
    }
}

function readGd3(bytes) {
    const relative = u32(bytes, 0x14);
    if (relative === 0) return {};
    const offset = 0x14 + relative;
    requireRange(bytes, offset, 12, 'GD3-Header');
    if (ascii(bytes, offset, 4) !== 'Gd3 ') fail('INVALID_GD3', 'GD3-Magic fehlt', offset);
    const length = u32(bytes, offset + 8);
    requireRange(bytes, offset + 12, length, 'GD3-Text');
    if (length % 2 !== 0) fail('INVALID_GD3', 'ungerade UTF-16-Länge', offset + 8);
    const text = new TextDecoder('utf-16le').decode(bytes.subarray(offset + 12, offset + 12 + length));
    const fields = text.replace(/\0+$/, '').split('\0');
    const names = [
        'trackEn', 'trackJp', 'gameEn', 'gameJp', 'systemEn', 'systemJp',
        'authorEn', 'authorJp', 'releaseDate', 'creator', 'notes'
    ];
    return Object.fromEntries(names.map((name, index) => [name, fields[index] || '']));
}

/**
 * Parses the timing/command subset used by YM2149 VGM rips:
 * A0 register writes, 16-bit/60 Hz/50 Hz waits, short waits and stream end.
 */
export function parseVgm(input) {
    const bytes = toBytes(input);
    if (bytes.length < 0x40 || bytes.length > MAX_VGM_BYTES) {
        fail('INVALID_SIZE', `Dateigröße ${bytes.length} Bytes ist nicht zulässig`);
    }
    if (ascii(bytes, 0, 4) !== 'Vgm ') fail('INVALID_MAGIC', 'Vgm-Magic fehlt', 0);

    const version = u32(bytes, 0x08);
    const totalSamples = u32(bytes, 0x18);
    const loopSamples = u32(bytes, 0x20);
    const masterClock = u32(bytes, 0x74);
    if (masterClock === 0) fail('NO_YM2149', 'kein YM2149-Takt deklariert', 0x74);
    if (totalSamples === 0) fail('EMPTY_STREAM', 'die Gesamtdauer beträgt null Samples', 0x18);
    if (loopSamples > totalSamples) fail('INVALID_LOOP', 'Loopdauer übersteigt die Gesamtdauer', 0x20);

    const relativeData = u32(bytes, 0x34);
    const dataOffset = relativeData === 0 ? 0x40 : 0x34 + relativeData;
    requireRange(bytes, dataOffset, 1, 'VGM-Datenanfang');
    const relativeLoop = u32(bytes, 0x1c);
    const loopOffset = relativeLoop === 0 ? null : 0x1c + relativeLoop;
    if (loopOffset !== null && (loopOffset < dataOffset || loopOffset >= bytes.length)) {
        fail('INVALID_LOOP', 'Loop-Offset liegt außerhalb des Datenstroms', 0x1c);
    }

    const gd3 = readGd3(bytes);
    const commandCounts = Object.create(null);
    const registerWrites = new Uint32Array(16);
    let offset = dataOffset;
    let sampleCount = 0;
    let writeCount = 0;
    let ended = false;
    let loopOffsetSample = null;

    while (offset < bytes.length) {
        if (offset === loopOffset) loopOffsetSample = sampleCount;
        const commandOffset = offset;
        const command = bytes[offset++];
        commandCounts[command] = (commandCounts[command] || 0) + 1;

        if (command === 0xA0) {
            requireRange(bytes, offset, 2, 'YM2149-Schreibbefehl');
            const register = bytes[offset++];
            const value = bytes[offset++];
            if (register > 15) fail('INVALID_REGISTER', `YM2149-Register ${register} ist ungültig`, commandOffset);
            // The value is consumed here so malformed streams cannot desynchronize validation.
            void value;
            registerWrites[register]++;
            writeCount++;
        } else if (command === 0x61) {
            requireRange(bytes, offset, 2, '16-Bit-Wartezeit');
            sampleCount += u16(bytes, offset);
            offset += 2;
        } else if (command === 0x62) {
            sampleCount += 735;
        } else if (command === 0x63) {
            sampleCount += 882;
        } else if (command >= 0x70 && command <= 0x7F) {
            sampleCount += (command & 0x0F) + 1;
        } else if (command === 0x66) {
            ended = true;
            break;
        } else {
            fail(
                'UNSUPPORTED_COMMAND',
                `Befehl 0x${command.toString(16).padStart(2, '0')} wird nicht unterstützt; andere Chips oder PCM-Blöcke werden nicht still übersprungen`,
                commandOffset
            );
        }
        if (!Number.isSafeInteger(sampleCount) || sampleCount > 0xFFFFFFFF) {
            fail('DURATION_OVERFLOW', 'Samplezähler überläuft', commandOffset);
        }
    }

    if (!ended) fail('MISSING_END', 'Endebefehl 0x66 fehlt', offset);
    if (sampleCount !== totalSamples) {
        fail('DURATION_MISMATCH', `Header nennt ${totalSamples} Samples, der Strom enthält ${sampleCount}`, 0x18);
    }
    if (loopSamples > 0 && loopOffset === null) fail('INVALID_LOOP', 'Loopdauer ohne Loop-Offset', 0x1c);

    const loopSample = loopSamples > 0 ? totalSamples - loopSamples : null;
    if (loopSample !== null && loopOffsetSample !== loopSample) {
        fail(
            'INVALID_LOOP',
            loopOffsetSample === null
                ? 'Loop-Offset zeigt auf keinen Befehlsanfang'
                : `Loop-Offset liegt bei Sample ${loopOffsetSample}, erwartet wird ${loopSample}`,
            0x1c
        );
    }
    const digitalVoices = [8, 9, 10].filter(register => registerWrites[register] > 0).length;
    const fileSize = bytes.length;

    return {
        format: 'VGM',
        isVgmFile: true,
        data: bytes,
        dataOffset,
        loopOffset,
        length: totalSamples,
        totalSamples,
        loopSample,
        masterClock,
        metadata: {
            type: 'VGM',
            container: 'VGM',
            version,
            name: gd3.trackEn || gd3.trackJp || gd3.gameEn || 'VGM',
            author: gd3.authorEn || gd3.authorJp || '',
            game: gd3.gameEn || gd3.gameJp || '',
            system: gd3.systemEn || gd3.systemJp || '',
            year: gd3.releaseDate || '',
            creator: gd3.creator || '',
            comment: gd3.notes || '',
            fileSize,
            packedFileSize: null,
            songs: 1,
            playerRate: VGM_SAMPLE_RATE,
            masterClock,
            voices: 3,
            digitalVoices,
            durationSeconds: totalSamples / VGM_SAMPLE_RATE,
            loopSeconds: loopSamples / VGM_SAMPLE_RATE,
            loopFrame: loopSample,
            writeCount,
            registerWrites: Array.from(registerWrites),
            commandCounts,
            devices: ['YM2149'],
            usesSteDma: false,
            seekable: false,
        },
    };
}

async function decompressGzip(bytes) {
    if (typeof DecompressionStream !== 'function') {
        fail('GZIP_UNSUPPORTED', 'dieser Browser unterstützt keine VGZ-Dekompression');
    }
    try {
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        const buffer = await new Response(stream).arrayBuffer();
        if (buffer.byteLength > MAX_VGM_BYTES) {
            fail('INVALID_SIZE', `entpackte Größe ${buffer.byteLength} Bytes überschreitet ${MAX_VGM_BYTES}`);
        }
        return new Uint8Array(buffer);
    } catch (error) {
        if (error instanceof VgmFormatError) throw error;
        fail('GZIP_INVALID', `VGZ-Dekompression fehlgeschlagen: ${error.message || error}`);
    }
}

export async function loadVgmFile(url) {
    const response = await fetch(url);
    if (!response.ok) fail('HTTP_ERROR', `Abruf fehlgeschlagen (${response.status})`);
    const packed = new Uint8Array(await response.arrayBuffer());
    const isGzip = packed.length >= 2 && packed[0] === 0x1F && packed[1] === 0x8B;
    const bytes = isGzip ? await decompressGzip(packed) : packed;
    const parsed = parseVgm(bytes);
    if (isGzip) {
        parsed.metadata.container = 'VGZ';
        parsed.metadata.type = 'VGZ';
        parsed.metadata.packedFileSize = packed.length;
    }
    return parsed;
}
