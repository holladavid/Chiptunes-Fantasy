import test from 'node:test';
import assert from 'node:assert/strict';

import {
    SndhFormatError,
    depackIce24,
    isIcePacked,
    parseSNDH
} from '../js/parsers/sndh-parser.js';

function packIceLiteralsAndZeroPosMatchesForTests(bytes) {
    // Minimaler Validierungs-Encoder fuer einzelne Tests: speichert Literale direkt
    // als einzelnen ICE!-2.4-Block (1..14 Bytes) fuer exaktes Rundtrip-Testen von parseSNDH.
    assert.ok(bytes.length >= 2 && bytes.length <= 7);
    const lenCode = bytes.length === 2 ? [1, 0, 0]
        : bytes.length === 3 ? [1, 0, 1]
        : bytes.length === 4 ? [1, 1, 0]
        : [1, 1, 1]; // nur bis 4 kompakt ueber Tabelle 1; fuer laengere nutzen wir 2..4
    assert.ok(bytes.length <= 4, 'helper supports 2..4 literal bytes');
    const bits = [1, ...lenCode, 1]; // literal flag + lenCode + sentinel 1
    let cmd = 0;
    for (let i = 0; i < bits.length; i++) {
        if (bits[i]) cmd |= 1 << (7 - i);
    }
    const packedSize = 12 + bytes.length + 1;
    const out = new Uint8Array(packedSize);
    out.set([0x49, 0x43, 0x45, 0x21], 0); // 'ICE!'
    out.set([(packedSize >>> 24) & 0xFF, (packedSize >>> 16) & 0xFF, (packedSize >>> 8) & 0xFF, packedSize & 0xFF], 4);
    out.set([(bytes.length >>> 24) & 0xFF, (bytes.length >>> 16) & 0xFF, (bytes.length >>> 8) & 0xFF, bytes.length & 0xFF], 8);
    out.set(bytes, 12);
    out[packedSize - 1] = cmd;
    return out;
}

test('depackIce24 unpacks literal-only ICE! 2.4 stream ("ABCD")', () => {
    const packed = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21, // 'ICE!'
        0x00, 0x00, 0x00, 0x11, // packedSize = 17
        0x00, 0x00, 0x00, 0x04, // origSize = 4
        0x41, 0x42, 0x43, 0x44, // 'ABCD'
        0xE8                    // 1 (lit) + 1 10 (len=4) + 1 (sentinel) + 000
    );
    assert.equal(isIcePacked(packed), true);
    assert.deepEqual(Array.from(depackIce24(packed)), [0x41, 0x42, 0x43, 0x44]);
});

test('depackIce24 unpacks sliding dictionary matches ("ABABAB") including trailing padding', () => {
    const packedWithPadding = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21, // 'ICE!'
        0x00, 0x00, 0x00, 0x12, // packedSize = 18
        0x00, 0x00, 0x00, 0x06, // origSize = 6
        0x80, 0x00, 0x01,       // match 1 & 2 (rawLen=0, pos=1)
        0x41, 0x42,             // literal 'A', 'B'
        0xC8,                   // 1 (lit) + 1 00 (len=2) + 1 (sentinel) + 000
        0x00, 0x00              // trailing archive padding
    );
    assert.deepEqual(Array.from(depackIce24(packedWithPadding)), [0x41, 0x42, 0x41, 0x42, 0x41, 0x42]);
});

test('depackIce24 rejects corrupted zero end-byte without hanging and rejects truncated streams', () => {
    const badEndByte = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21,
        0x00, 0x00, 0x00, 0x0E,
        0x00, 0x00, 0x00, 0x01,
        0x41, 0x00
    );
    assert.throws(() => depackIce24(badEndByte), SndhFormatError);

    const truncated = Uint8Array.of(
        0x49, 0x43, 0x45, 0x21,
        0x00, 0x00, 0x00, 0x20,
        0x00, 0x00, 0x00, 0x04,
        0x41, 0xE8
    );
    assert.throws(() => depackIce24(truncated), { code: 'PACKED_SNDH_TRUNCATED' });
});

test('parseSNDH transparently unpacks ICE!-2.4-compressed SNDH headers', () => {
    // Minimal gueltiges SNDH (BRA.S +24 -> Offset 26, HDNS an Offset 22, 4 Bytes Code)
    const rawSndh = Uint8Array.of(
        0x60, 0x18, 0x00, 0x00, // Init BRA -> 26
        0x60, 0x14, 0x00, 0x00, // Exit BRA -> 26
        0x60, 0x10, 0x00, 0x00, // Play BRA -> 26
        0x53, 0x4E, 0x44, 0x48, // 'SNDH'
        0x54, 0x43, 0x35, 0x30, 0x00, 0x00, // 'TC50\0' + even pad
        0x48, 0x44, 0x4E, 0x53, // 'HDNS' (Offset 22)
        0x4E, 0x75,             // RTS (Offset 26)
        0x4E, 0x75              // RTS
    );

    // Verpacke rawSndh in gueltigen ICE!-2.4-Container per 33037-Literal-Block (LEN_BITS[4]=8 fuer 30 Bytes: 30-15=15)
    // Headerbits (1 + 1 + 11 + 11 + 111 + 00001111 = 16 Bits):
    // 1 (lit) 1 11 11 111 00001111 + sentinel 1 => 3 Bytes:
    // Bits: 1111_1111 | 0000_1111 | 1_000_0000 = 0xFF, 0x0F, 0x80
    // Moment: mask liest rueckwaerts: zuerst last byte (0xFF? Nein, last byte enthaelt die ERSTEN Bits + Sentinel!)
    // Einfacher: 0x0F hat Datenbits 0000_1111? Packen wir 30 Bytes in 3 Bytes Bitstream:
    // Letztes Byte (wird zuerst gelesen): 1111_1111? Dann kein Sentinel! Also max 7 Datenbits + Sentinel:
    // Byte N-1 (zuerst): 1111_111_1? Wait: nach 1 1 11 11 111 (9 Einsen) folgt 00001111!
    // Also Byte N-1 = 1111111_1 (7 Datenbits '1111111' + Sentinel '1' = 0xFF!)
    // Byte N-2 = 11000011 (2 Einsen + '000011') = 0xC3!
    // Byte N-3 = 11000000 (restliche '11' oben -> ab MSB!) = 0xC0!
    // Pruefe:
    //   0xFF -> 7x '1' (1 [lit], 1 [i=0], 11 [i=1], 11 [i=2], 11 [2 von 3 Bits bei i=3])
    //   0xC3 -> bit7='1' (3. Bit von i=3 -> 111!), bits6..1='000011' (6 von 8 Bits bei i=4)
    //   0xC0 -> bit7='1', bit6='1' (letzte 2 Bits von i=4 -> 00001111 = 15 -> 15+15 = 30!)
    // Danach 30 Bytes rawSndh in [12..41], Bitstream [42..44], total = 45 Bytes!
    const packedSndh = new Uint8Array(12 + rawSndh.length + 3);
    packedSndh.set([0x49, 0x43, 0x45, 0x21], 0);
    packedSndh.set([0, 0, 0, packedSndh.length], 4);
    packedSndh.set([0, 0, 0, rawSndh.length], 8);
    packedSndh.set(rawSndh, 12);
    packedSndh.set([0xC0, 0xC3, 0xFF], 12 + rawSndh.length);

    const parsed = parseSNDH(packedSndh);
    assert.equal(parsed.format, 'SNDH');
    assert.equal(parsed.fileSize, rawSndh.length);
    assert.equal(parsed.timing.source, 'TC');
    assert.equal(parsed.timing.frequencyHz, 50);
    assert.equal(parsed.entryPoints.init, 26);
    assert.ok(parsed.warnings.some(w => w.includes('ICE!-2.4')));
});