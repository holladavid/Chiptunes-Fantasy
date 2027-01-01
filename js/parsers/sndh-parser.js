// SNDH v2.2 header parser with bounded Pack-Ice 2.4 ('ICE!') unpacking
// and legacy TIME support.
// This module validates, unpacks if needed, and describes the file. It neither
// executes the embedded 68000 driver nor claims that its hardware requirements
// are supported. Grammar: https://sndh.atari.org/fileformat.php

export class SndhFormatError extends Error {
    constructor(code, message, offset = null) {
        super(message);
        this.name = 'SndhFormatError';
        this.code = code;
        this.offset = offset;
    }
}

const MAGIC_OFFSET = 12;
const FIRST_TAG_OFFSET = 16;
const MAX_UINT32 = 0xFFFFFFFF;
const ICE_MAGIC = 'ICE!';
const ICE_LEGACY_MAGIC = 'Ice!';
const ICE_HEADER_SIZE = 12;
// Keep the allocation boundary identical to SNDH_MAX_FILE_SIZE in sndh-machine.js.
const MAX_ICE_ORIG_SIZE = 3 * 1024 * 1024;
const ICE_LITERAL_LEN_BITS = [1, 2, 2, 3, 8, 15];
const ICE_LITERAL_MAX_LEN = [1, 3, 3, 7, 255, 32768];
const ICE_LITERAL_OFFSET = [1, 2, 5, 8, 15, 270];
const ICE_SLD_LEN_BITS = [0, 0, 1, 2, 10];
const ICE_SLD_LEN_OFFSET = [0, 1, 2, 4, 8];
const ICE_SLD_POS_BITS = [8, 5, 12];
const ICE_SLD_POS_OFFSET = [32, 0, 288];
const STRING_TAGS = Object.freeze({
    TITL: 'title',
    COMM: 'composer',
    RIPP: 'ripper',
    CONV: 'converter'
});
const TIMER_SOURCES = new Set(['TA', 'TB', 'TC', 'TD', '!V']);
const KNOWN_FOUR_BYTE_TAGS = new Set([
    'TITL', 'COMM', 'RIPP', 'CONV', 'YEAR', 'TIME', 'FRMS', 'FLAG', '#!SN', '!#SN', 'HDNS'
]);
const DMA_RATES = Object.freeze({
    '0': { hz: 6258, label: '6.25 kHz DMA', ste: true, falcon: false },
    '1': { hz: 12517, label: '12.5 kHz DMA', ste: true, falcon: true },
    '2': { hz: 25033, label: '25 kHz DMA', ste: true, falcon: true },
    '3': { hz: 50066, label: '50 kHz DMA', ste: true, falcon: true },
    '4': { hz: 12292, label: '12.2 kHz DMA', ste: false, falcon: true },
    '5': { hz: 14049, label: '14 kHz DMA', ste: false, falcon: true },
    '6': { hz: 16390, label: '16.3 kHz DMA', ste: false, falcon: true },
    '7': { hz: 19668, label: '19.6 kHz DMA', ste: false, falcon: true },
    '8': { hz: 24585, label: '24.5 kHz DMA', ste: false, falcon: true },
    '9': { hz: 32780, label: '32.8 kHz DMA', ste: false, falcon: true },
    A: { hz: 49170, label: '49.1 kHz DMA', ste: false, falcon: true }
});
const FLAG_NAMES = new Set([
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j', 'k', 'l', 'p', 's', 'x', 'y',
    'B', 'C', 'F', 'S', ...Object.keys(DMA_RATES)
]);

function fail(code, message, offset = null) {
    throw new SndhFormatError(code, `Ungültige SNDH-Datei: ${message}`, offset);
}

function ascii(data, offset, length) {
    let value = '';
    for (let i = 0; i < length; i++) value += String.fromCharCode(data[offset + i]);
    return value;
}

function u16(data, offset) {
    return (data[offset] << 8) | data[offset + 1];
}

function signed16(data, offset) {
    const value = u16(data, offset);
    return value & 0x8000 ? value - 0x10000 : value;
}

function u32(data, offset) {
    return data[offset] * 0x1000000 + (data[offset + 1] << 16) + (data[offset + 2] << 8) + data[offset + 3];
}

function toUint8Array(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    fail('INVALID_INPUT', 'erwartet werden ein ArrayBuffer oder Uint8Array');
}

export function isIcePacked(input) {
    let bytes;
    if (input instanceof Uint8Array) bytes = input;
    else if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
    else return false;
    return bytes.length >= ICE_HEADER_SIZE && ascii(bytes, 0, 4) === ICE_MAGIC;
}

export function depackIce24(input) {
    const src = toUint8Array(input);
    if (src.length < ICE_HEADER_SIZE || ascii(src, 0, 4) !== ICE_MAGIC) {
        fail('PACKED_SNDH_INVALID', 'fehlender ICE!-Header', 0);
    }

    const packedSize = u32(src, 4);
    const origSize = u32(src, 8);
    if (packedSize < ICE_HEADER_SIZE + 1 || packedSize > src.length) {
        fail(
            'PACKED_SNDH_TRUNCATED',
            `ICE!-Archiv unvollständig oder beschädigt (packedSize=${packedSize}, length=${src.length})`,
            4
        );
    }
    if (origSize === 0 || origSize > MAX_ICE_ORIG_SIZE) {
        fail('PACKED_SNDH_INVALID', `ungültige ICE!-Zielgröße (${origSize} Bytes; Maximum ${MAX_ICE_ORIG_SIZE})`, 8);
    }

    const dst = new Uint8Array(origSize);
    let srcPos = packedSize;
    let dstPos = origSize;
    let cmd = 0;
    let mask = 0;

    function getBits(bitCount) {
        let value = 0;
        for (let i = 0; i < bitCount; i++) {
            value <<= 1;
            mask >>>= 1;
            if (mask === 0) {
                if (srcPos <= ICE_HEADER_SIZE) {
                    fail('PACKED_SNDH_CORRUPT', 'unerwartetes Ende des ICE!-Bitstroms', srcPos);
                }
                srcPos--;
                cmd = src[srcPos];
                mask = 0x80;
            }
            if ((cmd & mask) !== 0) value |= 1;
        }
        return value;
    }

    // Load the final byte, then position the reader after its rightmost set bit.
    // That bit is the stream sentinel; zero is therefore invalid.
    getBits(1);
    if (cmd === 0) {
        fail('PACKED_SNDH_CORRUPT', 'ungültiges ICE!-Endbyte ohne Sentinel-Bit', srcPos);
    }
    mask = 0x80;
    while ((cmd & 1) === 0) {
        cmd >>>= 1;
        mask >>>= 1;
    }
    cmd >>>= 1;

    // Every outer iteration emits at least one byte; getBits() and literal copies
    // also stop at the packed header. Malformed streams cannot loop indefinitely.
    while (dstPos > 0) {
        if (getBits(1) !== 0) {
            let tablePos = 0;
            let literalLen = 0;
            while (true) {
                literalLen = getBits(ICE_LITERAL_LEN_BITS[tablePos]);
                if (literalLen !== ICE_LITERAL_MAX_LEN[tablePos]) break;
                tablePos++;
                if (tablePos >= ICE_LITERAL_LEN_BITS.length) break;
            }
            const count = Math.min(literalLen + ICE_LITERAL_OFFSET[tablePos], dstPos);
            if (srcPos - count < ICE_HEADER_SIZE) {
                fail('PACKED_SNDH_CORRUPT', 'ICE!-Literalblock überschreitet Quelldaten', srcPos);
            }
            for (let i = 0; i < count; i++) {
                srcPos--;
                dstPos--;
                dst[dstPos] = src[srcPos];
            }
            if (dstPos === 0) break;
        }

        let lenIndex = 0;
        while (getBits(1) !== 0) {
            lenIndex++;
            if (lenIndex === 4) break;
        }
        const rawLen = ICE_SLD_LEN_OFFSET[lenIndex] + getBits(ICE_SLD_LEN_BITS[lenIndex]);

        let pos = 0;
        if (rawLen !== 0) {
            let posIndex = 0;
            while (getBits(1) !== 0) {
                posIndex++;
                if (posIndex === 2) break;
            }
            pos = ICE_SLD_POS_OFFSET[posIndex] + getBits(ICE_SLD_POS_BITS[posIndex]);
            if (pos !== 0) pos += rawLen;
        } else if (getBits(1) !== 0) {
            pos = 64 + getBits(9);
        } else {
            pos = getBits(6);
        }

        const copyLen = Math.min(rawLen + 2, dstPos);
        let readPos = dstPos + pos + 1;
        for (let i = 0; i < copyLen; i++) {
            readPos--;
            if (readPos < 0 || readPos >= origSize) {
                fail('PACKED_SNDH_CORRUPT', 'ICE!-Rückverweis liegt außerhalb bereits entpackter Daten', srcPos);
            }
            dstPos--;
            dst[dstPos] = dst[readPos];
        }
    }

    return dst;
}

function requireBytes(data, offset, length, code, description) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > data.length) {
        fail(code, description, offset);
    }
}

function readCString(data, start, description) {
    let end = start;
    while (end < data.length && data[end] !== 0) end++;
    if (end >= data.length) fail('UNTERMINATED_STRING', `${description} ohne abschließendes NUL-Byte`, start);
    return { value: ascii(data, start, end - start), next: end + 1 };
}

function parseDecimal(value, code, description, offset) {
    if (!value || !/^[0-9]+$/.test(value)) fail(code, `${description} ist keine Dezimalzahl`, offset);
    let result = 0;
    for (let i = 0; i < value.length; i++) {
        result = result * 10 + value.charCodeAt(i) - 48;
        if (result > MAX_UINT32) fail(code, `${description} überschreitet 32 Bit`, offset);
    }
    return result;
}

function readBranch(data, offset, name) {
    if (data[offset] !== 0x60) fail('BAD_BRANCH', `${name}-Einsprung ist kein BRA-Befehl`, offset);
    const displacement = data[offset + 1] !== 0
        ? (data[offset + 1] << 24 >> 24)
        : signed16(data, offset + 2);
    const target = offset + 2 + displacement;
    if (target < 0 || target >= data.length || target & 1) {
        fail('BAD_BRANCH_TARGET', `${name}-Einsprungziel liegt außerhalb der Datei oder auf einer ungeraden Adresse`, offset);
    }
    return target;
}

function isKnownTagAt(data, offset) {
    if (offset < 0 || offset + 4 > data.length) return false;
    const tag = ascii(data, offset, 4);
    return KNOWN_FOUR_BYTE_TAGS.has(tag)
        || tag.startsWith('##')
        || tag.startsWith('#!')
        || TIMER_SOURCES.has(tag.slice(0, 2));
}

function emptyFlags() {
    return {
        values: [],
        timers: [],
        ste: false,
        sfx: false,
        digital: false,
        hbl: false,
        jingles: false,
        killSystem: false,
        lmc1992: false,
        aga: false,
        dsp: false,
        ym2149: false,
        blitter: false,
        cpu68020: false,
        filters: false,
        stereo: false,
        dmaRate: null
    };
}

function applyFlag(flags, code, offset) {
    if (!FLAG_NAMES.has(code)) fail('UNKNOWN_FLAG', `unbekanntes FLAG-Zeichen "${code}"`, offset);
    if (!flags.values.includes(code)) flags.values.push(code);
    if (code >= 'a' && code <= 'd') {
        const timer = code.toUpperCase();
        if (!flags.timers.includes(timer)) flags.timers.push(timer);
        return;
    }
    if (Object.hasOwn(DMA_RATES, code)) {
        if (flags.dmaRate && flags.dmaRate.code !== code) {
            fail('DUPLICATE_DMA_RATE', 'FLAG enthält mehrere verschiedene DMA-Raten', offset);
        }
        flags.dmaRate = { code, ...DMA_RATES[code] };
        return;
    }
    switch (code) {
        case 'e': flags.ste = true; break;
        case 'f':
        case 'x': flags.sfx = true; break;
        case 'g': flags.digital = true; break;
        case 'h': flags.hbl = true; break;
        case 'j': flags.jingles = true; break;
        case 'k': flags.killSystem = true; break;
        case 'l': flags.lmc1992 = true; break;
        case 'p': flags.aga = true; break;
        case 's': flags.dsp = true; break;
        case 'y': flags.ym2149 = true; break;
        case 'B': flags.blitter = true; break;
        case 'C': flags.cpu68020 = true; break;
        case 'F': flags.filters = true; break;
        case 'S': flags.stereo = true; break;
    }
}

function parseLegacyFlagTimeTable(data, position, subtuneCount, flags) {
    // Some early Mad Max/Grazey rips store the TIME words directly after FLAG,
    // followed by compact flags without the otherwise mandatory '~'. Accept this
    // only as a complete, self-describing structure after an explicit ## count.
    if (position & 1) return null;
    const tableSize = subtuneCount * 2;
    requireBytes(data, position, tableSize, 'TRUNCATED_TABLE', 'abgeschnittene TIME-Worttabelle im historischen FLAG-Feld');

    const compactStart = position + tableSize;
    let compactEnd = compactStart;
    while (compactEnd < data.length && data[compactEnd] !== 0) {
        if (isKnownTagAt(data, compactEnd) || compactEnd - compactStart >= 64) return null;
        compactEnd++;
    }
    if (compactEnd === compactStart || compactEnd >= data.length) return null;

    const followingTag = compactEnd + 1;
    const hasFollowingTag = isKnownTagAt(data, followingTag)
        || ((followingTag & 1) && data[followingTag] === 0 && isKnownTagAt(data, followingTag + 1));
    if (!hasFollowingTag) return null;

    const timeSeconds = new Array(subtuneCount);
    for (let index = 0; index < subtuneCount; index++) {
        timeSeconds[index] = u16(data, position + index * 2);
    }
    for (let flagPosition = compactStart; flagPosition < compactEnd; flagPosition++) {
        applyFlag(flags, String.fromCharCode(data[flagPosition]), flagPosition);
    }
    return { timeSeconds, next: followingTag };
}

function markSeen(seen, tag, offset) {
    if (seen.has(tag)) fail('DUPLICATE_TAG', `doppeltes ${tag}-Tag`, offset);
    seen.add(tag);
}

export function parseSNDH(input) {
    let source = toUint8Array(input);
    let icePacked = false;
    let packedFileSize = null;

    if (source.length >= 4 && ascii(source, 0, 4) === ICE_LEGACY_MAGIC) {
        fail('PACKED_SNDH', 'ältere Pack-Ice-Variante "Ice!" wird in diesem Parser nicht entpackt', 0);
    }

    if (isIcePacked(source)) {
        icePacked = true;
        packedFileSize = source.length;
        source = depackIce24(source);
        if (isIcePacked(source)) {
            fail('PACKED_SNDH_NESTED', 'verschachtelte ICE!-Kompression wird nicht unterstützt', 0);
        }
    }

    // Own the bytes: later driver execution must not observe caller mutations.
    // depackIce24() already returned a fresh owned buffer for packed inputs.
    const data = icePacked ? source : new Uint8Array(source);
    if (data.length < FIRST_TAG_OFFSET) fail('TOO_SHORT', 'der 16-Byte-Grundheader ist abgeschnitten', data.length);
    if (ascii(data, MAGIC_OFFSET, 4) !== 'SNDH') fail('BAD_MAGIC', 'SNDH-Signatur an Offset 12 fehlt', MAGIC_OFFSET);

    const entryPoints = {
        init: readBranch(data, 0, 'Init'),
        exit: readBranch(data, 4, 'Exit'),
        play: readBranch(data, 8, 'Play')
    };
    const seen = new Set();
    const durationTables = [];
    const flags = emptyFlags();
    const warnings = [];
    if (icePacked) {
        warnings.push(`ICE!-2.4-komprimierte SNDH-Datei automatisch entpackt (${packedFileSize} -> ${data.length} Bytes).`);
    }
    let title = null;
    let composer = null;
    let ripper = null;
    let converter = null;
    let year = null;
    let subtuneCount = 1;
    let defaultSubtune = 1;
    let subtuneNames = null;
    let timeSeconds = null;
    let frameCounts = null;
    let timing = { source: 'TC', frequencyHz: 50, isDefault: true };
    let timingSeen = false;
    let tagCount = 0;
    let paddingBytes = 0;
    let hdnsOffset = null;
    let driverOffset = null;
    let position = FIRST_TAG_OFFSET;

    while (position < data.length) {
        // 68k "even" emits one zero only when the current address is odd.
        if ((position & 1) && data[position] === 0) {
            position++;
            paddingBytes++;
            continue;
        }
        if (position + 4 > data.length) fail('MISSING_HDNS', 'HDNS-Headerende fehlt oder ist abgeschnitten', position);

        const tag = ascii(data, position, 4);
        const tagOffset = position;
        if (tag === 'HDNS') {
            if (position & 1) fail('UNALIGNED_HDNS', 'HDNS muss auf einer geraden Adresse beginnen', position);
            hdnsOffset = position;
            position += 4;
            break;
        }

        if (tag.startsWith('##')) {
            markSeen(seen, '##', tagOffset);
            const count = parseDecimal(tag.slice(2), 'INVALID_SUBTUNE_COUNT', 'Subtune-Anzahl', tagOffset + 2);
            if (count < 1 || count > 99) fail('INVALID_SUBTUNE_COUNT', 'Subtune-Anzahl muss zwischen 1 und 99 liegen', tagOffset + 2);
            subtuneCount = count;
            position += 4;
            if (data[position] === 0) position++; // legacy SNDH v2 optional terminator
            tagCount++;
            continue;
        }

        if (tag === '#!SN' || tag === '!#SN') {
            markSeen(seen, '#!SN', tagOffset);
            if (tag === '!#SN') warnings.push('Historisches !#SN-Tag als Subtune-Namenstabelle erkannt.');
            if (position & 1) fail('UNALIGNED_SUBTUNE_NAMES', `${tag} muss auf einer geraden Adresse beginnen`, tagOffset);
            position += 4;
            const tableBase = position;
            const tableSize = subtuneCount * 2;
            requireBytes(data, tableBase, tableSize, 'TRUNCATED_TABLE', `abgeschnittene ${tag}-Offsettabelle`);

            // The official example defines the first word as table-base -> name 1,
            // and every following word as previous name -> next name (deltas).
            // The historical !#SN spelling instead stores absolute offsets from
            // the beginning of that tag for every name.
            const names = [];
            let namePosition = -1;
            let previousNameEnd = -1;
            for (let index = 0; index < subtuneCount; index++) {
                const delta = u16(data, tableBase + index * 2);
                if (tag === '!#SN') {
                    if (index === 0 && delta < 4 + tableSize) {
                        fail('BAD_NAME_TABLE', 'erster !#SN-Offset zeigt in Tag oder Offsettabelle', tableBase);
                    }
                    namePosition = tagOffset + delta;
                } else if (index === 0) {
                    if (delta < tableSize) {
                        fail('BAD_NAME_TABLE', 'erster #!SN-Offset zeigt in die Offsettabelle', tableBase);
                    }
                    namePosition = tableBase + delta;
                } else {
                    if (delta === 0) fail('BAD_NAME_TABLE', '#!SN-Namensdistanzen müssen größer als null sein', tableBase + index * 2);
                    namePosition += delta;
                }
                if (index > 0 && namePosition < previousNameEnd) {
                    fail('BAD_NAME_TABLE', `${tag}-Namen überlappen sich`, tableBase + index * 2);
                }
                if (namePosition >= data.length) {
                    fail('BAD_NAME_TABLE', `${tag}-Offset zeigt außerhalb der Datei`, tableBase + index * 2);
                }
                const name = readCString(data, namePosition, `Subtune-Name ${index + 1}`);
                names.push(name.value);
                previousNameEnd = name.next;
            }
            subtuneNames = names;
            position = previousNameEnd;
            durationTables.push({ tag, count: subtuneCount, offset: tagOffset });
            tagCount++;
            continue;
        }

        if (tag.startsWith('#!')) {
            markSeen(seen, '#!', tagOffset);
            defaultSubtune = parseDecimal(tag.slice(2), 'INVALID_DEFAULT_SUBTUNE', 'Default-Subtune', tagOffset + 2);
            if (defaultSubtune < 1) fail('INVALID_DEFAULT_SUBTUNE', 'Default-Subtune muss mindestens 1 sein', tagOffset + 2);
            position += 4;
            if (data[position] === 0) position++; // legacy SNDH v2 optional terminator
            tagCount++;
            continue;
        }

        if (Object.hasOwn(STRING_TAGS, tag)) {
            markSeen(seen, tag, tagOffset);
            const result = readCString(data, position + 4, `${tag}-Text`);
            const value = result.value.length ? result.value : null;
            if (tag === 'TITL') title = value;
            else if (tag === 'COMM') composer = value;
            else if (tag === 'RIPP') ripper = value;
            else converter = value;
            position = result.next;
            tagCount++;
            continue;
        }

        if (tag === 'YEAR') {
            markSeen(seen, tag, tagOffset);
            const start = position + 4;
            requireBytes(data, start, 1, 'UNTERMINATED_STRING', 'YEAR-Text fehlt');
            // The v2.2 table shows a NUL, while its complete example omits it.
            // Accept the unambiguous four-digit form only before another known tag.
            if (start + 8 <= data.length && /^[0-9]{4}$/.test(ascii(data, start, 4)) && isKnownTagAt(data, start + 4)) {
                year = ascii(data, start, 4);
                position = start + 4;
                warnings.push('YEAR ohne NUL-Terminierung anhand des folgenden Tags erkannt.');
            } else {
                const result = readCString(data, start, 'YEAR-Text');
                year = result.value.length ? result.value : null;
                position = result.next;
            }
            tagCount++;
            continue;
        }

        if (TIMER_SOURCES.has(tag.slice(0, 2))) {
            const sourceTag = tag.slice(0, 2);
            markSeen(seen, sourceTag, tagOffset);
            if (timingSeen) fail('DUPLICATE_TIMING', 'es ist mehr als ein Wiedergabe-Timing angegeben', tagOffset);
            const result = readCString(data, position + 2, `${sourceTag}-Frequenz`);
            const frequencyHz = parseDecimal(result.value, 'INVALID_TIMER_RATE', `${sourceTag}-Frequenz`, position + 2);
            if (frequencyHz === 0) fail('INVALID_TIMER_RATE', `${sourceTag}-Frequenz muss größer als null sein`, position + 2);
            timing = { source: sourceTag, frequencyHz, isDefault: false };
            timingSeen = true;
            position = result.next;
            tagCount++;
            continue;
        }

        if (tag === 'TIME') {
            markSeen(seen, tag, tagOffset);
            position += 4;
            if (position & 1) {
                if (data[position] !== 0) fail('UNALIGNED_TIME', 'TIME-Worttabelle beginnt auf einer ungeraden Adresse', position);
                position++;
                paddingBytes++;
            }
            requireBytes(data, position, subtuneCount * 2, 'TRUNCATED_TABLE', 'abgeschnittene TIME-Tabelle');
            timeSeconds = new Array(subtuneCount);
            for (let index = 0; index < subtuneCount; index++) {
                timeSeconds[index] = u16(data, position);
                position += 2;
            }
            durationTables.push({ tag, count: subtuneCount, offset: tagOffset });
            tagCount++;
            continue;
        }

        if (tag === 'FRMS') {
            markSeen(seen, tag, tagOffset);
            position += 4;
            requireBytes(data, position, subtuneCount * 4, 'TRUNCATED_TABLE', 'abgeschnittene FRMS-Tabelle');
            frameCounts = new Array(subtuneCount);
            for (let index = 0; index < subtuneCount; index++) {
                frameCounts[index] = u32(data, position);
                position += 4;
            }
            durationTables.push({ tag, count: subtuneCount, offset: tagOffset });
            tagCount++;
            continue;
        }

        if (tag === 'FLAG') {
            markSeen(seen, tag, tagOffset);
            position += 4;
            if (position < data.length && data[position] !== 0x7E && seen.has('##')) {
                const legacy = parseLegacyFlagTimeTable(data, position, subtuneCount, flags);
                if (legacy) {
                    timeSeconds = legacy.timeSeconds;
                    durationTables.push({ tag: 'FLAG/TIME', count: subtuneCount, offset: tagOffset });
                    position = legacy.next;
                    warnings.push('Historische FLAG-/TIME-Mischform mit Worttabelle und kompakten Flags ohne Tilde erkannt.');
                    tagCount++;
                    continue;
                }
            }
            if (position >= data.length || data[position] !== 0x7E) {
                fail('BAD_FLAG', 'FLAG muss mit "~" eingeleitet werden', position);
            }
            position++;
            if (position >= data.length || data[position] === 0 || isKnownTagAt(data, position)) {
                fail('BAD_FLAG', 'FLAG enthält keine Zeichen', position);
            }

            if (position + 1 < data.length && data[position + 1] === 0) {
                // SNDH v2.2: every flag is an individually terminated string.
                while (position + 1 < data.length && data[position + 1] === 0) {
                    const code = String.fromCharCode(data[position]);
                    applyFlag(flags, code, position);
                    position += 2;
                }
                if (!isKnownTagAt(data, position)
                    && !((position & 1) && data[position] === 0 && isKnownTagAt(data, position + 1))) {
                    fail('BAD_FLAG', 'FLAG-Zeichen müssen entweder einzeln oder kompakt NUL-terminiert sein', position);
                }
            } else {
                // Converters in the wild also emit FLAG~ady\0. Accept that
                // unambiguous compact form, but never scan into a following tag.
                const compactStart = position;
                while (position < data.length && data[position] !== 0) {
                    if (isKnownTagAt(data, position) || position - compactStart >= 64) {
                        fail('BAD_FLAG', 'kompaktes FLAG ohne abschließendes NUL-Byte', compactStart);
                    }
                    applyFlag(flags, String.fromCharCode(data[position]), position);
                    position++;
                }
                if (position >= data.length) fail('BAD_FLAG', 'kompaktes FLAG ohne abschließendes NUL-Byte', compactStart);
                position++;
                warnings.push('Kompakte FLAG-Kodierung statt einzeln terminierter Zeichen erkannt.');
            }
            tagCount++;
            continue;
        }

        // Early SNDH files in the wild end their tagged header directly at the
        // 68000 driver. Accept that layout only after both an explicit subtune
        // declaration and explicit timing have been validated. Otherwise a
        // corrupt tag must not silently turn arbitrary bytes into executable
        // driver data. Branch targets are checked against this boundary below.
        if (seen.has('##') && timingSeen && position + 2 <= data.length) {
            driverOffset = position;
            warnings.push(`Historischer SNDH-Treiber ohne HDNS-Headerende an Offset ${driverOffset}.`);
            break;
        }

        fail('UNKNOWN_TAG', `unbekanntes Tag "${tag}"; Länge kann nicht sicher bestimmt werden`, tagOffset);
    }

    if (hdnsOffset === null && driverOffset === null) fail('MISSING_HDNS', 'HDNS-Headerende fehlt', position);
    if (driverOffset === null) driverOffset = hdnsOffset + 4;
    if (driverOffset >= data.length) fail('EMPTY_DRIVER', 'nach dem SNDH-Header fehlt der Musikdriver', driverOffset);
    for (const [name, target] of Object.entries(entryPoints)) {
        if (target < driverOffset) fail('BAD_BRANCH_TARGET', `${name}-Einsprung zeigt nicht in den Musikdriver hinter dem SNDH-Header`);
    }
    for (const table of durationTables) {
        if (table.count !== subtuneCount) {
            fail('SUBTUNE_COUNT_AFTER_TABLE', `${table.tag} wurde mit ${table.count} Subtunes gelesen, ## nennt später ${subtuneCount}`, table.offset);
        }
    }
    if (defaultSubtune > subtuneCount) {
        fail('INVALID_DEFAULT_SUBTUNE', `Default-Subtune ${defaultSubtune} übersteigt die Anzahl ${subtuneCount}`);
    }

    const durationSource = frameCounts ? 'FRMS' : timeSeconds ? 'TIME' : 'unknown';
    const subtunes = new Array(subtuneCount);
    for (let index = 0; index < subtuneCount; index++) {
        let frames = null;
        let seconds = null;
        let endless = null;
        if (durationSource === 'FRMS') {
            frames = frameCounts[index];
            endless = frames === 0;
            seconds = endless ? null : frames / timing.frequencyHz;
        } else if (durationSource === 'TIME') {
            const legacySeconds = timeSeconds[index];
            endless = legacySeconds === 0;
            frames = endless ? 0 : legacySeconds * timing.frequencyHz;
            seconds = endless ? null : legacySeconds;
        }
        subtunes[index] = {
            number: index + 1,
            name: subtuneNames ? subtuneNames[index] : null,
            frames,
            seconds,
            durationSource,
            endless
        };
    }
    if (durationSource === 'unknown') warnings.push('Keine TIME-/FRMS-Längenangabe; die Dauer ist unbekannt.');

    return {
        format: 'SNDH',
        data,
        fileSize: data.length,
        icePacked,
        packedFileSize,
        entryPoints,
        header: {
            hdnsOffset,
            driverOffset,
            size: driverOffset,
            tagCount,
            paddingBytes
        },
        title,
        composer,
        ripper,
        converter,
        year,
        subtuneCount,
        defaultSubtune,
        subtunes,
        timing,
        durations: {
            source: durationSource,
            timeSeconds: timeSeconds ? [...timeSeconds] : null,
            frameCounts: frameCounts ? [...frameCounts] : null
        },
        flags,
        warnings
    };
}

export async function loadSndhFile(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Datei nicht gefunden: ${url}`);
    return parseSNDH(await response.arrayBuffer());
}
