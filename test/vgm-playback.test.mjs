import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

import { parseVgm, VgmFormatError } from '../js/parsers/vgm-parser.js';
import { VgmPlayer } from '../js/worklets/lib/vgm-player.js';
import { atariPlaylist, loadAtariTrackFile } from '../tracks/atari/playlist.js';
import { hasPlayableTrackData, isVgmTrack } from '../js/audio/sndh-track.js';
import { formatFrameTime, getPlayerRate } from '../js/audio/playback-timing.js';

const VGZ_SHA256 = 'ac858c968b77f85f45262d8dbd0db955b5bd5ed782f8647c743b289f99e15fb8';
const VGM_SHA256 = '00fb23fa7f2ad4c6ba335bb6c48d638881b045e5997a132b6b557b9d0d48920b';
const realFileUrl = new URL('../tracks/atari/games/wings-of-death/title-stfm.vgz', import.meta.url);
let realTrack = null;

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function getRealTrack() {
    if (!realTrack) {
        const packed = readFileSync(realFileUrl);
        assert.equal(sha256(packed), VGZ_SHA256);
        const unpacked = gunzipSync(packed);
        assert.equal(sha256(unpacked), VGM_SHA256);
        realTrack = parseVgm(unpacked);
        realTrack.metadata.container = 'VGZ';
        realTrack.metadata.type = 'VGZ';
        realTrack.metadata.packedFileSize = packed.length;
    }
    return realTrack;
}

function countSamples(commands) {
    let samples = 0;
    for (let offset = 0; offset < commands.length;) {
        const command = commands[offset++];
        if (command === 0xA0) offset += 2;
        else if (command === 0x61) {
            samples += commands[offset] | (commands[offset + 1] << 8);
            offset += 2;
        } else if (command === 0x62) samples += 735;
        else if (command === 0x63) samples += 882;
        else if (command >= 0x70 && command <= 0x7F) samples += (command & 0x0F) + 1;
        else if (command === 0x66) break;
        else throw new Error(`Unsupported fixture command 0x${command.toString(16)}`);
    }
    return samples;
}

function makeVgm(commands, options = {}) {
    const dataOffset = 0x80;
    const bytes = new Uint8Array(dataOffset + commands.length);
    const view = new DataView(bytes.buffer);
    bytes.set([0x56, 0x67, 0x6D, 0x20], 0); // "Vgm "
    view.setUint32(0x08, 0x151, true);
    view.setUint32(0x18, options.totalSamples ?? countSamples(commands), true);
    view.setUint32(0x20, options.loopSamples || 0, true);
    view.setUint32(0x34, dataOffset - 0x34, true);
    view.setUint32(0x74, options.masterClock || 2_000_000, true);
    if (Number.isInteger(options.loopCommandOffset)) {
        view.setUint32(0x1C, dataOffset + options.loopCommandOffset - 0x1C, true);
    }
    bytes.set(commands, dataOffset);
    return bytes;
}

function expectVgmError(code, callback) {
    assert.throws(callback, error => {
        assert.ok(error instanceof VgmFormatError, String(error));
        assert.equal(error.code, code, error.message);
        return true;
    });
}

test('strict VGM parser retains event timing and rejects malformed or foreign streams', () => {
    const parsed = parseVgm(makeVgm([
        0xA0, 7, 0x3E, 0xA0, 8, 15, 0x70,
        0xA0, 9, 14, 0x61, 2, 0, 0x62, 0x63, 0x7F, 0x66,
    ]));
    assert.equal(parsed.format, 'VGM');
    assert.equal(parsed.dataOffset, 0x80);
    assert.equal(parsed.totalSamples, 1 + 2 + 735 + 882 + 16);
    assert.equal(parsed.length, parsed.totalSamples);
    assert.equal(parsed.metadata.playerRate, 44_100);
    assert.equal(parsed.metadata.digitalVoices, 2);
    assert.equal(parsed.metadata.writeCount, 3);
    assert.equal(parsed.metadata.registerWrites[8], 1);
    assert.equal(parsed.metadata.registerWrites[9], 1);
    assert.equal(parsed.metadata.usesSteDma, false);
    assert.equal(parsed.metadata.seekable, true);

    expectVgmError('UNSUPPORTED_COMMAND', () => parseVgm(makeVgm(
        [0x51, 0, 0, 0x66], { totalSamples: 1 }
    )));
    expectVgmError('INVALID_REGISTER', () => parseVgm(makeVgm(
        [0xA0, 16, 0, 0x70, 0x66]
    )));
    expectVgmError('DURATION_MISMATCH', () => parseVgm(makeVgm(
        [0xA0, 8, 15, 0x70, 0x66], { totalSamples: 2 }
    )));
    expectVgmError('INVALID_LOOP', () => parseVgm(makeVgm([
        0xA0, 8, 15, 0x70, 0xA0, 8, 0, 0x70, 0x66,
    ], { loopSamples: 1, loopCommandOffset: 5 })));
});

test('a VGM track counts its position in samples of 44.1 kHz', () => {
    const parsed = parseVgm(makeVgm([0xA0, 8, 15, 0x70, 0x66]));
    assert.equal(isVgmTrack(parsed), true);
    assert.equal(hasPlayableTrackData(parsed), true);
    assert.equal(getPlayerRate(parsed), 44_100);
});

function startPlayer(track) {
    const writes = [];
    const player = new VgmPlayer({ track }, { add: (clock, register, value) => writes.push({ clock, register, value }) });
    return { player, writes };
}

const SHORT_LOOP = [0xA0, 7, 0x3E, 0xA0, 8, 15, 0x70, 0xA0, 8, 0, 0x70, 0x66];

test('writes reach the chip at their recorded time and the loop keeps the time', () => {
    const { player, writes } = startPlayer(parseVgm(makeVgm(SHORT_LOOP, { loopSamples: 1, loopCommandOffset: 7 })));
    const tick = player.clockHz / 44_100;
    player.runTo(5.5 * tick);
    assert.deepEqual(writes.map(({ clock, register, value }) => [Math.round(clock / tick * 1000) / 1000, register, value]),
        [[0, 7, 0x3E], [0, 8, 15], [1, 8, 0], [2, 8, 0], [3, 8, 0], [4, 8, 0], [5, 8, 0]]);
    assert.ok(player.position >= 1 && player.position <= 2);
});

test('without a loop the stream ends; a loop without duration is refused', () => {
    const { player, writes } = startPlayer(parseVgm(makeVgm(SHORT_LOOP)));
    player.runTo(1e6);
    assert.equal(player.finished, true);
    assert.equal(player.position, 2);
    assert.equal(writes.length, 3);

    const stuck = startPlayer({ data: Uint8Array.of(0xA0, 8, 1, 0x66), dataOffset: 0, loopOffset: 0, loopSample: 0, totalSamples: 1, masterClock: 2_000_000 });
    assert.throws(() => stuck.player.runTo(100), { code: 'ZERO_TIME_LOOP' });
    const broken = startPlayer({ data: Uint8Array.of(0x51), dataOffset: 0, totalSamples: 1, masterClock: 2_000_000 });
    assert.throws(() => broken.player.runTo(100), { code: 'UNSUPPORTED_COMMAND' });
});

test('seeking reads up to the target and hands the last value of every register to the chip', () => {
    const commands = [];
    for (let i = 0; i < 200; i++) commands.push(0xA0, 0, i, 0xA0, 8, i & 15, 0x62);
    const { player, writes } = startPlayer(parseVgm(makeVgm([0xA0, 7, 0x3E, ...commands, 0x66])));
    const target = 150 * 735;
    const silent = player.seekTo(target);
    const start = writes.filter(({ clock }) => clock === 0);
    assert.deepEqual(start.map(({ register }) => register).sort((a, b) => a - b), [0, 7, 8]);
    player.runTo(silent + 1);
    assert.ok(Math.abs(player.position - target - 735) < 2);
    assert.equal(writes.filter(({ register }) => register === 0).at(-1).value, 150);
});

test('playlist loader decompresses VGZ through the VGM parser', async () => {
    const unpacked = makeVgm([0xA0, 8, 15, 0x70, 0x66]);
    const packed = gzipSync(unpacked);
    const originalFetch = globalThis.fetch;
    let requestedUrl = '';
    globalThis.fetch = async url => {
        requestedUrl = String(url);
        return {
            ok: true,
            arrayBuffer: async () => packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength),
        };
    };
    try {
        const parsed = await loadAtariTrackFile('custom/title.VGZ');
        assert.equal(requestedUrl, 'tracks/atari/custom/title.VGZ');
        assert.equal(parsed.format, 'VGM');
        assert.equal(parsed.metadata.container, 'VGZ');
        assert.equal(parsed.metadata.type, 'VGZ');
        assert.equal(parsed.metadata.packedFileSize, packed.length);
        assert.equal(parsed.totalSamples, 1);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('Wings of Death VGZ retains verified identity, bytes, writes and ST-only command set', () => {
    const parsed = getRealTrack();
    const playlistEntry = atariPlaylist.find(song => song.sourcePath === 'games/wings-of-death/title-stfm.vgz');
    assert.ok(playlistEntry);
    assert.equal(atariPlaylist.filter(song => /\.vg[zm]$/i.test(song.sourcePath)).length, 1);
    // Das SNDH-Original liegt seit v1.7.4 als Referenz neben dem VGZ, ist aber nicht in der Playlist.
    assert.equal(existsSync(new URL('../tracks/atari/games/wings-of-death/title-stfm.sndh', import.meta.url)), true);
    assert.equal(atariPlaylist.some(song => /title-stfm\.sndh$/i.test(song.sourcePath)), false);

    assert.equal(parsed.metadata.name, 'Title Theme');
    assert.equal(parsed.metadata.game, 'Wings of Death');
    assert.equal(parsed.metadata.system, 'Atari ST');
    assert.equal(parsed.metadata.author, 'Jochen Hippel');
    assert.equal(parsed.metadata.year, '1990');
    assert.equal(parsed.metadata.creator, 'GTheGuardian');
    assert.equal(parsed.metadata.version, 0x151);
    assert.equal(parsed.metadata.fileSize, 24_087_560);
    assert.equal(parsed.metadata.packedFileSize, 6_141_061);
    assert.equal(parsed.masterClock, 2_005_311);
    assert.equal(parsed.dataOffset, 0x80);
    assert.equal(parsed.loopOffset, 0xC0);
    assert.equal(parsed.totalSamples, 14_907_168);
    assert.equal(parsed.loopSample, 1_255);
    assert.equal(parsed.metadata.loopSeconds, 14_905_913 / 44_100);
    assert.equal(parsed.metadata.durationSeconds, 338.0310204081633);
    assert.equal(formatFrameTime(parsed.length, parsed), '05:38');

    assert.equal(parsed.metadata.digitalVoices, 3);
    assert.equal(parsed.metadata.writeCount, 6_643_537);
    assert.deepEqual(parsed.metadata.registerWrites, [
        2, 2, 2, 2, 2, 2, 1, 1,
        1_171_581, 2_681_303, 2_790_636,
        1, 1, 1, 0, 0,
    ]);
    const allowed = new Set([0xA0, 0x61, 0x62, 0x63, 0x66,
        ...Array.from({ length: 16 }, (_, index) => 0x70 + index)]);
    for (const command of Object.keys(parsed.metadata.commandCounts)) {
        assert.ok(allowed.has(Number(command)), `unexpected VGM command ${command}`);
    }
    assert.equal(parsed.metadata.commandCounts[0xA0], 6_643_537);
    assert.deepEqual(parsed.metadata.devices, ['YM2149']);
    assert.equal(parsed.metadata.usesSteDma, false);
});

test('the real title uses all three voices for its samples and finds its way back from the end', () => {
    const { player, writes } = startPlayer(getRealTrack());
    player.runTo(player.clockHz);
    assert.ok(writes.length > 10_000);
    for (const register of [8, 9, 10]) assert.ok(writes.some(write => write.register === register && write.value > 0), `R${register}`);

    const { player: late } = startPlayer(getRealTrack());
    late.seekTo(getRealTrack().totalSamples - 44_100);
    late.runTo(3 * late.clockHz);
    assert.equal(late.finished, false);
    assert.ok(late.position >= getRealTrack().loopSample && late.position < 2 * 44_100, `${late.position}`);
});
