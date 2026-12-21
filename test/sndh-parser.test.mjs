import test from 'node:test';
import assert from 'node:assert/strict';
import {
    SndhFormatError,
    depackIce24,
    isIcePacked,
    loadSndhFile,
    parseSNDH
} from '../js/parsers/sndh-parser.js';

const DRIVER = [
    0x4e, 0x71, 0x4e, 0x75,
    0x4e, 0x71, 0x4e, 0x75,
    0x4e, 0x71, 0x4e, 0x75
];

function text(value) {
    return Array.from(value, character => character.charCodeAt(0));
}

function concatBytes(...parts) {
    const arrays = parts.map(part => {
        if (typeof part === 'string') return Uint8Array.from(text(part));
        if (typeof part === 'number') return Uint8Array.of(part);
        return Uint8Array.from(part);
    });
    const result = new Uint8Array(arrays.reduce((size, part) => size + part.length, 0));
    let offset = 0;
    for (const part of arrays) {
        result.set(part, offset);
        offset += part.length;
    }
    return result;
}

function cstring(value) {
    return concatBytes(value, 0);
}

function words(...values) {
    const result = new Uint8Array(values.length * 2);
    values.forEach((value, index) => {
        result[index * 2] = value >>> 8;
        result[index * 2 + 1] = value & 0xff;
    });
    return result;
}

function longs(...values) {
    const result = new Uint8Array(values.length * 4);
    values.forEach((value, index) => {
        result[index * 4] = value >>> 24;
        result[index * 4 + 1] = value >>> 16;
        result[index * 4 + 2] = value >>> 8;
        result[index * 4 + 3] = value & 0xff;
    });
    return result;
}

function flagTag(...codes) {
    return concatBytes('FLAG~', ...codes.map(code => cstring(code)));
}

function writeBranch(data, offset, target) {
    const displacement = target - offset - 2;
    assert.ok(displacement >= -32768 && displacement <= 32767);
    data[offset] = 0x60;
    data[offset + 1] = 0;
    data[offset + 2] = displacement >>> 8;
    data[offset + 3] = displacement & 0xff;
}

function writeShortBranch(data, offset, target) {
    const displacement = target - offset - 2;
    assert.ok(displacement >= -128 && displacement <= 127 && displacement !== 0);
    data[offset] = 0x60;
    data[offset + 1] = displacement & 0xff;
    data[offset + 2] = 0;
    data[offset + 3] = 0;
}

function makeSndh(tags = [], { alignHdns = true, driver = DRIVER, shortBranches = false } = {}) {
    const tagBytes = concatBytes(tags);
    const padding = alignHdns && (16 + tagBytes.length) & 1 ? [0] : [];
    const tail = concatBytes(tagBytes, padding, 'HDNS', driver);
    const result = new Uint8Array(16 + tail.length);
    result.set(text('SNDH'), 12);
    result.set(tail, 16);
    const driverOffset = 16 + tagBytes.length + padding.length + 4;
    // For a deliberately odd HDNS test, keep the synthetic branch targets valid
    // so the parser reaches the alignment check instead of failing earlier.
    const init = driverOffset + (driverOffset & 1);
    const targets = [init, init + 2, init + 4];
    for (let index = 0; index < 3; index++) {
        if (shortBranches) writeShortBranch(result, index * 4, targets[index]);
        else writeBranch(result, index * 4, targets[index]);
    }
    return result;
}

function makeHeaderOnly(tags = []) {
    const tagBytes = concatBytes(tags);
    const result = new Uint8Array(16 + tagBytes.length);
    result.set(text('SNDH'), 12);
    result.set(tagBytes, 16);
    for (let index = 0; index < 3; index++) writeBranch(result, index * 4, 0);
    return result;
}

function makeLegacySndh(tags = concatBytes('##01', 0, 'TC50', 0)) {
    const tagBytes = concatBytes(tags);
    const driverOffset = 16 + tagBytes.length;
    const result = concatBytes(new Uint8Array(16), tagBytes, DRIVER);
    result.set(text('SNDH'), 12);
    // Keep incomplete legacy fixtures executable enough to reach the intended
    // unknown-tag assertion instead of failing early on an odd branch target.
    const init = driverOffset + (driverOffset & 1);
    for (let index = 0; index < 3; index++) writeBranch(result, index * 4, init + index * 4);
    return result;
}

function packIce30ByteLiteral(raw) {
    assert.equal(raw.length, 30);
    // One 30-byte literal run followed by three backward-read bitstream bytes.
    const packed = new Uint8Array(12 + raw.length + 3);
    packed.set(text('ICE!'), 0);
    packed.set(longs(packed.length, raw.length), 4);
    packed.set(raw, 12);
    packed.set([0xC0, 0xC3, 0xFF], 12 + raw.length);
    return packed;
}

function makeIceSndhFixture() {
    const raw = Uint8Array.of(
        0x60, 0x18, 0x00, 0x00, // Init BRA -> 26
        0x60, 0x14, 0x00, 0x00, // Exit BRA -> 26
        0x60, 0x10, 0x00, 0x00, // Play BRA -> 26
        0x53, 0x4E, 0x44, 0x48, // SNDH
        0x54, 0x43, 0x35, 0x30, 0x00, 0x00, // TC50 + even padding
        0x48, 0x44, 0x4E, 0x53, // HDNS at offset 22
        0x4E, 0x75, 0x4E, 0x75 // RTS / RTS
    );
    return { raw, packed: packIce30ByteLiteral(raw) };
}

function assertFormatError(code, callback) {
    assert.throws(callback, error => {
        assert.ok(error instanceof SndhFormatError, `expected SndhFormatError, got ${error}`);
        assert.equal(error.code, code, error.message);
        return true;
    });
}

test('minimal SNDH supplies safe defaults and owns its input bytes', () => {
    const fixture = makeSndh();
    const expectedSize = fixture.length;
    const parsed = parseSNDH(fixture);
    fixture[16] = 0;

    assert.equal(parsed.format, 'SNDH');
    assert.equal(parsed.fileSize, expectedSize);
    assert.equal(parsed.data[16], 'H'.charCodeAt(0));
    assert.equal(parsed.header.hdnsOffset, 16);
    assert.equal(parsed.header.driverOffset, 20);
    assert.equal(parsed.header.size, 20);
    assert.deepEqual(parsed.entryPoints, { init: 20, exit: 22, play: 24 });
    assert.equal(parsed.title, null);
    assert.equal(parsed.composer, null);
    assert.equal(parsed.subtuneCount, 1);
    assert.equal(parsed.defaultSubtune, 1);
    assert.deepEqual(parsed.timing, { source: 'TC', frequencyHz: 50, isDefault: true });
    assert.deepEqual(parsed.subtunes, [{
        number: 1,
        name: null,
        frames: null,
        seconds: null,
        durationSource: 'unknown',
        endless: null
    }]);
    assert.deepEqual(parsed.durations, { source: 'unknown', timeSeconds: null, frameCounts: null });
    assert.equal(parsed.flags.values.length, 0);
    assert.match(parsed.warnings[0], /Dauer ist unbekannt/);
});

test('ArrayBuffer input and BRA.S entry points are supported', () => {
    const fixture = makeSndh([], { shortBranches: true });
    const arrayBuffer = fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength);
    const parsed = parseSNDH(arrayBuffer);
    assert.deepEqual(parsed.entryPoints, { init: 20, exit: 22, play: 24 });
});

test('legacy drivers without HDNS require explicit subtunes and timing', () => {
    const parsed = parseSNDH(makeLegacySndh());
    assert.equal(parsed.header.hdnsOffset, null);
    assert.equal(parsed.header.driverOffset, 26);
    assert.deepEqual(parsed.entryPoints, { init: 26, exit: 30, play: 34 });
    assert.equal(parsed.subtuneCount, 1);
    assert.equal(parsed.timing.frequencyHz, 50);
    assert.equal(parsed.durations.source, 'unknown');
    assert.ok(parsed.warnings.some(warning => warning.includes('ohne HDNS')));

    assertFormatError('UNKNOWN_TAG', () => parseSNDH(makeLegacySndh(concatBytes('##01', 0))));
    assertFormatError('UNKNOWN_TAG', () => parseSNDH(makeLegacySndh(concatBytes('TC50', 0))));

    const badBranch = makeLegacySndh();
    writeBranch(badBranch, 0, 16);
    assertFormatError('BAD_BRANCH_TARGET', () => parseSNDH(badBranch));
});

test('all metadata strings, subtune count and default subtune are decoded', () => {
    const parsed = parseSNDH(makeSndh(concatBytes(
        'TITL', cstring('Led Storm'),
        'COMM', cstring('Tim Follin'),
        'RIPP', cstring('Mr Hacker'),
        'CONV', cstring('Who Knows'),
        '##03', 0, // accepted legacy terminator
        '#!02', 0,
        'YEAR', cstring('1996')
    )));
    assert.equal(parsed.title, 'Led Storm');
    assert.equal(parsed.composer, 'Tim Follin');
    assert.equal(parsed.ripper, 'Mr Hacker');
    assert.equal(parsed.converter, 'Who Knows');
    assert.equal(parsed.year, '1996');
    assert.equal(parsed.subtuneCount, 3);
    assert.equal(parsed.defaultSubtune, 2);
    assert.deepEqual(parsed.subtunes.map(subtune => subtune.number), [1, 2, 3]);
});

test('empty metadata strings remain absent instead of becoming invented labels', () => {
    const parsed = parseSNDH(makeSndh(concatBytes('TITL', 0, 'COMM', 0, 'YEAR', 0)));
    assert.equal(parsed.title, null);
    assert.equal(parsed.composer, null);
    assert.equal(parsed.year, null);
});

test('timer A/B/C/D and VBL accept variable-width positive decimal rates', async t => {
    const cases = [
        ['TA', '7', 7],
        ['TB', '60', 60],
        ['TC', '200', 200],
        ['TD', '1000', 1000],
        ['!V', '50', 50]
    ];
    for (const [source, digits, frequencyHz] of cases) {
        await t.test(`${source} ${frequencyHz} Hz`, () => {
            const parsed = parseSNDH(makeSndh(concatBytes(source, cstring(digits))));
            assert.deepEqual(parsed.timing, { source, frequencyHz, isDefault: false });
        });
    }
});

test('subtune names use the official initial offset plus subsequent deltas', () => {
    const names = [cstring('One'), cstring('Two'), cstring('Three')];
    const table = words(6, 4, 4); // table -> One, One -> Two, Two -> Three
    const parsed = parseSNDH(makeSndh(concatBytes('##03', '#!02', '#!SN', table, ...names)));
    assert.equal(parsed.subtuneCount, 3);
    assert.equal(parsed.defaultSubtune, 2);
    assert.deepEqual(parsed.subtunes.map(subtune => subtune.name), ['One', 'Two', 'Three']);
});

test('real-world !#SN alias uses absolute offsets from the tag start', () => {
    const parsed = parseSNDH(makeSndh(concatBytes('##02', '!#SN', words(8, 12), cstring('One'), cstring('Two'))));
    assert.deepEqual(parsed.subtunes.map(subtune => subtune.name), ['One', 'Two']);
    assert.match(parsed.warnings[0], /Historisches !#SN-Tag/);
    assertFormatError('DUPLICATE_TAG', () => parseSNDH(makeSndh(concatBytes(
        '#!SN', words(2), cstring('One'), '!#SN', words(6), cstring('Two')
    ))));
});

test('TIME uses big-endian seconds, final timing and explicit endless zeroes', () => {
    const parsed = parseSNDH(makeSndh(concatBytes(
        '##03',
        'TIME', words(2, 0, 3),
        'TC', cstring('200') // deliberately after TIME
    )));
    assert.deepEqual(parsed.durations, { source: 'TIME', timeSeconds: [2, 0, 3], frameCounts: null });
    assert.deepEqual(parsed.subtunes.map(subtune => ({
        frames: subtune.frames,
        seconds: subtune.seconds,
        source: subtune.durationSource,
        endless: subtune.endless
    })), [
        { frames: 400, seconds: 2, source: 'TIME', endless: false },
        { frames: 0, seconds: null, source: 'TIME', endless: true },
        { frames: 600, seconds: 3, source: 'TIME', endless: false }
    ]);
});

test('TIME accepts an even-alignment byte before its word table', () => {
    const oddPrefix = concatBytes('TITL', cstring('AB')); // seven bytes
    const parsed = parseSNDH(makeSndh(concatBytes(oddPrefix, 'TIME', 0, words(225))));
    assert.equal(parsed.title, 'AB');
    assert.equal(parsed.subtunes[0].seconds, 225);
    assert.ok(parsed.header.paddingBytes >= 1);
});

test('FRMS provides exact frames and preserves endless entries', () => {
    const parsed = parseSNDH(makeSndh(concatBytes('##02', 'FRMS', longs(3000, 0))));
    assert.deepEqual(parsed.durations.frameCounts, [3000, 0]);
    assert.equal(parsed.subtunes[0].frames, 3000);
    assert.equal(parsed.subtunes[0].seconds, 60);
    assert.equal(parsed.subtunes[0].durationSource, 'FRMS');
    assert.equal(parsed.subtunes[0].endless, false);
    assert.equal(parsed.subtunes[1].frames, 0);
    assert.equal(parsed.subtunes[1].seconds, null);
    assert.equal(parsed.subtunes[1].endless, true);
});

test('FRMS takes priority over TIME without discarding legacy source data', () => {
    const parsed = parseSNDH(makeSndh(concatBytes(
        '##01', 'TIME', words(10), 'FRMS', longs(2500)
    )));
    assert.deepEqual(parsed.durations, { source: 'FRMS', timeSeconds: [10], frameCounts: [2500] });
    assert.equal(parsed.subtunes[0].seconds, 50);
    assert.equal(parsed.subtunes[0].frames, 2500);
});

test('YEAR accepts both terminated data and the official unterminated example', () => {
    const terminated = parseSNDH(makeSndh(concatBytes('YEAR', cstring('1990'))));
    const unterminated = parseSNDH(makeSndh(concatBytes('YEAR1990', 'FRMS', longs(3000))));
    assert.equal(terminated.year, '1990');
    assert.equal(unterminated.year, '1990');
    assert.equal(unterminated.subtunes[0].seconds, 60);
    assert.match(unterminated.warnings[0], /ohne NUL-Terminierung/);
});

test('FLAG decodes every behavioural and hardware capability', () => {
    const codes = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j', 'k', 'l', 'p', 's', 'x', 'y', 'B', 'C', 'F', 'S'];
    const parsed = parseSNDH(makeSndh(concatBytes(flagTag(...codes), 'COMM', cstring('Composer'))));
    assert.deepEqual(parsed.flags.values, codes);
    assert.deepEqual(parsed.flags.timers, ['A', 'B', 'C', 'D']);
    for (const property of [
        'ste', 'sfx', 'digital', 'hbl', 'jingles', 'killSystem', 'lmc1992',
        'aga', 'dsp', 'ym2149', 'blitter', 'cpu68020', 'filters', 'stereo'
    ]) assert.equal(parsed.flags[property], true, property);
    assert.equal(parsed.flags.dmaRate, null);
    // COMM starts with C, which is also a flag; a known following tag wins.
    assert.equal(parsed.composer, 'Composer');
});

test('compact real-world FLAG form preserves capabilities and following tags', () => {
    const parsed = parseSNDH(makeSndh(concatBytes('FLAG~ady', 0, 'FRMS', longs(2500))));
    assert.deepEqual(parsed.flags.values, ['a', 'd', 'y']);
    assert.deepEqual(parsed.flags.timers, ['A', 'D']);
    assert.equal(parsed.flags.ym2149, true);
    assert.equal(parsed.subtunes[0].frames, 2500);
    assert.match(parsed.warnings[0], /Kompakte FLAG-Kodierung/);

    const ste = parseSNDH(makeSndh(concatBytes('FLAG~ey', 0)));
    assert.deepEqual(ste.flags.values, ['e', 'y']);
    assert.equal(ste.flags.ste, true);
    assert.equal(ste.flags.ym2149, true);
});

test('legacy FLAG/TIME mixed form keeps exact word times and compact capabilities', () => {
    const parsed = parseSNDH(makeSndh(concatBytes(
        '##02',
        'FLAG', words(38, 39), cstring('ay'), 0,
        'FRMS', longs(1900, 1950)
    )));
    assert.deepEqual(parsed.durations, {
        source: 'FRMS',
        timeSeconds: [38, 39],
        frameCounts: [1900, 1950]
    });
    assert.deepEqual(parsed.flags.values, ['a', 'y']);
    assert.deepEqual(parsed.flags.timers, ['A']);
    assert.equal(parsed.flags.ym2149, true);
    assert.deepEqual(parsed.subtunes.map(subtune => subtune.seconds), [38, 39]);
    assert.ok(parsed.warnings.some(warning => warning.includes('FLAG-/TIME-Mischform')));
});

test('legacy FLAG/TIME mixed form retains strict structural rejection', async t => {
    await t.test('explicit subtune count is required', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeSndh(concatBytes(
            'FLAG', words(38), cstring('ay'), 0, 'FRMS', longs(1900)
        ))));
    });
    await t.test('unknown legacy flag', () => {
        assertFormatError('UNKNOWN_FLAG', () => parseSNDH(makeSndh(concatBytes(
            '##02', 'FLAG', words(38, 39), cstring('az'), 0, 'FRMS', longs(1900, 1950)
        ))));
    });
    await t.test('truncated legacy time table', () => {
        assertFormatError('TRUNCATED_TABLE', () => parseSNDH(makeHeaderOnly(concatBytes(
            '##02', 'FLAG', words(38)
        ))));
    });
    await t.test('missing following structure', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeHeaderOnly(concatBytes(
            '##02', 'FLAG', words(38, 39), cstring('ay')
        ))));
    });
    await t.test('unknown following tag does not validate the layout', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeSndh(concatBytes(
            '##02', 'FLAG', words(38, 39), cstring('ay'), 0, 'JUNK'
        ))));
    });
});

test('FLAG decodes all STE/Falcon DMA rate codes', () => {
    const expected = {
        '0': [6258, true, false],
        '1': [12517, true, true],
        '2': [25033, true, true],
        '3': [50066, true, true],
        '4': [12292, false, true],
        '5': [14049, false, true],
        '6': [16390, false, true],
        '7': [19668, false, true],
        '8': [24585, false, true],
        '9': [32780, false, true],
        A: [49170, false, true]
    };
    for (const [code, [hz, ste, falcon]] of Object.entries(expected)) {
        const parsed = parseSNDH(makeSndh(flagTag(code)));
        assert.equal(parsed.flags.dmaRate.code, code);
        assert.equal(parsed.flags.dmaRate.hz, hz);
        assert.equal(parsed.flags.dmaRate.ste, ste);
        assert.equal(parsed.flags.dmaRate.falcon, falcon);
    }
});

test('odd-address even-padding is skipped only between known structures', () => {
    const parsed = parseSNDH(makeSndh(concatBytes('TITL', cstring('AB'), 0, 'COMM', cstring('C'))));
    assert.equal(parsed.title, 'AB');
    assert.equal(parsed.composer, 'C');
    assert.ok(parsed.header.paddingBytes >= 1);
});

test('ICE! 2.4 unpacks a literal-only stream and recognizes only complete headers', () => {
    const packed = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21, // ICE!
        0x00, 0x00, 0x00, 0x11, // packedSize = 17
        0x00, 0x00, 0x00, 0x04, // origSize = 4
        0x41, 0x42, 0x43, 0x44, // ABCD
        0xE8 // literal flag, length 4, sentinel and padding
    );
    assert.equal(isIcePacked(packed), true);
    assert.equal(isIcePacked(packed.buffer), true);
    assert.equal(isIcePacked(packed.subarray(0, 11)), false);
    assert.equal(isIcePacked('ICE!'), false);
    assert.deepEqual(depackIce24(packed), Uint8Array.of(0x41, 0x42, 0x43, 0x44));
});

test('ICE! 2.4 unpacks sliding-dictionary matches and permits trailing archive padding', () => {
    const packedWithPadding = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21,
        0x00, 0x00, 0x00, 0x12, // packedSize excludes the two trailing bytes
        0x00, 0x00, 0x00, 0x06,
        0x80, 0x00, 0x01, // two matches with rawLen = 0 and pos = 1
        0x41, 0x42,
        0xC8,
        0x00, 0x00
    );
    assert.deepEqual(depackIce24(packedWithPadding), Uint8Array.of(0x41, 0x42, 0x41, 0x42, 0x41, 0x42));
});

test('ICE! rejects a zero end-byte and truncated input with controlled errors', () => {
    const badEndByte = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21,
        0x00, 0x00, 0x00, 0x0E,
        0x00, 0x00, 0x00, 0x01,
        0x41, 0x00
    );
    assertFormatError('PACKED_SNDH_CORRUPT', () => depackIce24(badEndByte));

    const truncated = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21,
        0x00, 0x00, 0x00, 0x20,
        0x00, 0x00, 0x00, 0x04,
        0x41, 0xE8
    );
    assertFormatError('PACKED_SNDH_TRUNCATED', () => depackIce24(truncated));
});

test('ICE! rejects out-of-range backreferences instead of manufacturing zero bytes', () => {
    const invalidMatch = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21,
        0x00, 0x00, 0x00, 0x12,
        0x00, 0x00, 0x00, 0x06,
        0x80, 0x02, 0x01, // corrupted position bits reference beyond the output
        0x41, 0x42,
        0xC8,
        0x00, 0x00
    );
    assertFormatError('PACKED_SNDH_CORRUPT', () => depackIce24(invalidMatch));
});

test('ICE! rejects zero and larger-than-replay target sizes before allocation', () => {
    const zero = concatBytes('ICE!', longs(13, 0), 0);
    assertFormatError('PACKED_SNDH_INVALID', () => depackIce24(zero));
    const oversized = concatBytes('ICE!', longs(13, 3 * 1024 * 1024 + 1), 0);
    assertFormatError('PACKED_SNDH_INVALID', () => depackIce24(oversized));
});

test('parseSNDH transparently owns and validates unpacked ICE! data', () => {
    const { raw, packed } = makeIceSndhFixture();
    const parsed = parseSNDH(packed);
    assert.equal(parsed.format, 'SNDH');
    assert.equal(parsed.fileSize, raw.length);
    assert.deepEqual(parsed.timing, { source: 'TC', frequencyHz: 50, isDefault: false });
    assert.deepEqual(parsed.entryPoints, { init: 26, exit: 26, play: 26 });
    assert.ok(parsed.warnings.some(warning => warning.includes('ICE!-2.4')));

    packed.fill(0);
    assert.deepEqual(parsed.data, raw);

    const nestedRaw = Uint8Array.from(raw);
    nestedRaw.set(text('ICE!'), 0);
    assertFormatError('PACKED_SNDH_NESTED', () => parseSNDH(packIce30ByteLiteral(nestedRaw)));
});

test('invalid inputs, signatures, packed data and branch opcodes are rejected', async t => {
    await t.test('input type', () => assertFormatError('INVALID_INPUT', () => parseSNDH('not bytes')));
    await t.test('short header', () => assertFormatError('TOO_SHORT', () => parseSNDH(new Uint8Array(15))));
    await t.test('magic', () => {
        const fixture = makeSndh();
        fixture[12] = 0;
        assertFormatError('BAD_MAGIC', () => parseSNDH(fixture));
    });
    await t.test('malformed packed data is explicit', () => {
        assertFormatError('PACKED_SNDH_TRUNCATED', () => parseSNDH(concatBytes('ICE!', longs(13, 1))));
    });
    await t.test('legacy Ice! remains a controlled rejection', () => {
        const fixture = makeSndh();
        fixture.set(text('Ice!'), 0);
        assertFormatError('PACKED_SNDH', () => parseSNDH(fixture));
    });
    for (const offset of [0, 4, 8]) {
        await t.test(`branch opcode at ${offset}`, () => {
            const fixture = makeSndh();
            fixture[offset] = 0x61;
            assertFormatError('BAD_BRANCH', () => parseSNDH(fixture));
        });
    }
    await t.test('branch outside file', () => {
        const fixture = makeSndh();
        writeBranch(fixture, 0, fixture.length + 2);
        assertFormatError('BAD_BRANCH_TARGET', () => parseSNDH(fixture));
    });
    await t.test('odd branch target', () => {
        const fixture = makeSndh();
        writeBranch(fixture, 4, 21);
        assertFormatError('BAD_BRANCH_TARGET', () => parseSNDH(fixture));
    });
    await t.test('branch into metadata', () => {
        const fixture = makeSndh();
        writeBranch(fixture, 8, 16);
        assertFormatError('BAD_BRANCH_TARGET', () => parseSNDH(fixture));
    });
});

test('missing, odd and empty driver boundaries are rejected', async t => {
    await t.test('missing HDNS', () => {
        assertFormatError('MISSING_HDNS', () => parseSNDH(makeHeaderOnly(concatBytes('TITL', cstring('X')))));
    });
    await t.test('truncated final tag', () => {
        assertFormatError('MISSING_HDNS', () => parseSNDH(makeHeaderOnly(concatBytes('TITL', cstring('X'), 'HD'))));
    });
    await t.test('odd HDNS', () => {
        const oddPrefix = concatBytes('TITL', cstring('AB'));
        assertFormatError('UNALIGNED_HDNS', () => parseSNDH(makeSndh(oddPrefix, { alignHdns: false })));
    });
    await t.test('empty driver', () => {
        const fixture = makeSndh([], { driver: [] });
        for (const offset of [0, 4, 8]) writeBranch(fixture, offset, 0);
        assertFormatError('EMPTY_DRIVER', () => parseSNDH(fixture));
    });
});

test('invalid subtune counts and defaults never get silently clamped', async t => {
    for (const tag of ['##00', '##0x', '## 2']) {
        await t.test(tag, () => assertFormatError('INVALID_SUBTUNE_COUNT', () => parseSNDH(makeSndh(tag))));
    }
    await t.test('zero default', () => {
        assertFormatError('INVALID_DEFAULT_SUBTUNE', () => parseSNDH(makeSndh('#!00')));
    });
    await t.test('non-numeric default', () => {
        assertFormatError('INVALID_DEFAULT_SUBTUNE', () => parseSNDH(makeSndh('#!x1')));
    });
    await t.test('default above count', () => {
        assertFormatError('INVALID_DEFAULT_SUBTUNE', () => parseSNDH(makeSndh(concatBytes('##02', '#!03'))));
    });
    await t.test('default above implicit single subtune', () => {
        assertFormatError('INVALID_DEFAULT_SUBTUNE', () => parseSNDH(makeSndh('#!02')));
    });
});

test('count-dependent tables cannot be reinterpreted by a later count tag', () => {
    assertFormatError('SUBTUNE_COUNT_AFTER_TABLE', () => parseSNDH(makeSndh(concatBytes(
        'FRMS', longs(3000), '##02'
    ))));
});

test('duplicate metadata and conflicting timing tags are rejected', async t => {
    await t.test('duplicate title', () => {
        assertFormatError('DUPLICATE_TAG', () => parseSNDH(makeSndh(concatBytes(
            'TITL', cstring('One'), 'TITL', cstring('Two')
        ))));
    });
    await t.test('two different timers', () => {
        assertFormatError('DUPLICATE_TIMING', () => parseSNDH(makeSndh(concatBytes(
            'TC', cstring('50'), 'TA', cstring('200')
        ))));
    });
});

test('timer rates must be terminated, numeric, non-zero and at most 32-bit', async t => {
    for (const digits of ['', '0', '5x', '4294967296']) {
        await t.test(JSON.stringify(digits), () => {
            assertFormatError('INVALID_TIMER_RATE', () => parseSNDH(makeSndh(concatBytes('TC', cstring(digits)))));
        });
    }
    await t.test('unterminated', () => {
        assertFormatError('UNTERMINATED_STRING', () => parseSNDH(makeSndh('TC50')));
    });
});

test('unterminated metadata strings are rejected', () => {
    assertFormatError('UNTERMINATED_STRING', () => parseSNDH(makeHeaderOnly('TITLNo terminator')));
});

test('truncated TIME, FRMS and name tables are rejected by bounds checks', async t => {
    await t.test('TIME', () => {
        assertFormatError('TRUNCATED_TABLE', () => parseSNDH(makeHeaderOnly(concatBytes('##02', 'TIME', words(60)))));
    });
    await t.test('FRMS', () => {
        assertFormatError('TRUNCATED_TABLE', () => parseSNDH(makeHeaderOnly(concatBytes('FRMS', words(1)))));
    });
    await t.test('name offsets', () => {
        assertFormatError('TRUNCATED_TABLE', () => parseSNDH(makeHeaderOnly(concatBytes('##02', '#!SN', words(4)))));
    });
});

test('unaligned TIME data requires a real zero padding byte', () => {
    const oddPrefix = concatBytes('TITL', cstring('AB'));
    assertFormatError('UNALIGNED_TIME', () => parseSNDH(makeSndh(concatBytes(
        oddPrefix, 'TIME', words(0x0102)
    ))));
});

test('malformed subtune-name offsets and alignment are rejected', async t => {
    await t.test('first offset points into table', () => {
        assertFormatError('BAD_NAME_TABLE', () => parseSNDH(makeSndh(concatBytes(
            '#!SN', words(0), cstring('Name')
        ))));
    });
    await t.test('zero delta', () => {
        assertFormatError('BAD_NAME_TABLE', () => parseSNDH(makeSndh(concatBytes(
            '##02', '#!SN', words(4, 0), cstring('One'), cstring('Two')
        ))));
    });
    await t.test('overlapping names', () => {
        assertFormatError('BAD_NAME_TABLE', () => parseSNDH(makeSndh(concatBytes(
            '##02', '#!SN', words(4, 1), cstring('One'), cstring('Two')
        ))));
    });
    await t.test('offset outside file', () => {
        assertFormatError('BAD_NAME_TABLE', () => parseSNDH(makeSndh(concatBytes(
            '#!SN', words(0x7fff), cstring('Name')
        ))));
    });
    await t.test('unterminated name', () => {
        assertFormatError('UNTERMINATED_STRING', () => parseSNDH(makeSndh(concatBytes(
            '#!SN', words(2), 'Name'
        ))));
    });
    await t.test('odd tag address', () => {
        const oddPrefix = concatBytes('TITL', cstring('AB'));
        assertFormatError('UNALIGNED_SUBTUNE_NAMES', () => parseSNDH(makeSndh(concatBytes(
            oddPrefix, '#!SN', words(2), cstring('Name')
        ))));
    });
});

test('unknown tags are rejected instead of guessed or skipped', () => {
    assertFormatError('UNKNOWN_TAG', () => parseSNDH(makeSndh(concatBytes('JUNK', cstring('payload')))));
});

test('FLAG syntax errors and conflicting DMA requirements are rejected', async t => {
    await t.test('missing tilde', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeSndh(concatBytes('FLAG', cstring('y')))));
    });
    await t.test('unknown flag', () => {
        assertFormatError('UNKNOWN_FLAG', () => parseSNDH(makeSndh(flagTag('z'))));
    });
    await t.test('unknown compact flag', () => {
        assertFormatError('UNKNOWN_FLAG', () => parseSNDH(makeSndh(concatBytes('FLAG~yz', 0))));
    });
    await t.test('empty flag', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeSndh(concatBytes('FLAG~', 0))));
    });
    await t.test('unterminated flag character', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeSndh('FLAG~a')));
    });
    await t.test('unterminated compact flags', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeHeaderOnly('FLAG~ady')));
    });
    await t.test('mixed terminated and compact flags', () => {
        assertFormatError('BAD_FLAG', () => parseSNDH(makeSndh(concatBytes('FLAG~a', 0, 'dy', 0))));
    });
    await t.test('multiple DMA rates', () => {
        assertFormatError('DUPLICATE_DMA_RATE', () => parseSNDH(makeSndh(flagTag('0', '1'))));
    });
});

test('loader fetches and parses bytes, and reports HTTP errors', async t => {
    const originalFetch = globalThis.fetch;
    t.after(() => { globalThis.fetch = originalFetch; });
    const fixture = makeSndh();

    globalThis.fetch = async () => ({
        ok: true,
        arrayBuffer: async () => fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength)
    });
    const parsed = await loadSndhFile('/music/test.sndh');
    assert.equal(parsed.format, 'SNDH');

    globalThis.fetch = async () => ({ ok: false });
    await assert.rejects(loadSndhFile('/music/missing.sndh'), /Datei nicht gefunden/);
});
