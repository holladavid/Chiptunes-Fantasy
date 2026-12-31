// Jeder Klangkern meldet der Anzeige, was er wirklich spielt. Geprüft an echten Stücken.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { CHIP_DETAIL_OFFSET, SID_DETAIL, YM_DETAIL, YM_EFFECT_KIND } from '../js/audio/chip-details.js';
import { parseSNDH } from '../js/parsers/sndh-parser.js';
import { loadSidFile } from '../js/parsers/sid-parser.js';
import { parseYM } from '../js/parsers/ym-parser.js';
import { CUTOFF_HZ_6581_R3 } from '../js/worklets/lib/sid-filter-6581.js';

const processors = new Map();
globalThis.sampleRate = 48000;
globalThis.currentFrame = 0;
globalThis.AudioWorkletProcessor = class {
    constructor() {
        this.packets = [];
        this.port = {
            onmessage: null,
            postMessage: message => message instanceof Float32Array && this.packets.push(message.slice())
        };
    }
};
globalThis.registerProcessor = (name, processor) => processors.set(name, processor);
globalThis.fetch = async url => ({
    ok: true,
    arrayBuffer: async () => {
        const bytes = readFileSync(url);
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
});

const YM_CORES = ['ym-exact', 'ym-standard', 'ym-fantasy', 'ym-bladerunner'];
const SID_CORES = ['sid-exact', 'sid-fantasy', 'sid-bladerunner'];
for (const core of [...YM_CORES, 'sndh-exact']) await import(`../js/worklets/atari/${core}.js`);
for (const core of SID_CORES) await import(`../js/worklets/c64/${core}.js`);

const trackPath = path => new URL(`../tracks/${path}`, import.meta.url);

function play(core, messages, seconds) {
    const processor = new (processors.get(core === 'ym-standard' ? 'ym-processor' : `${core}-processor`))();
    for (const data of messages) processor.port.onmessage({ data });
    let peak = 0;
    for (let block = 0; block < seconds * sampleRate / 128; block++) {
        const output = [new Float32Array(128), new Float32Array(128)];
        processor.process([], [output]);
        for (const value of output[0]) peak = Math.max(peak, Math.abs(value));
    }
    return { processor, peak, details: processor.packets.map(packet => packet.subarray(CHIP_DETAIL_OFFSET)) };
}

// Spielt ab dem Frame, in dem das erste Digidrum startet.
function playFromFirstDrum(core, path, isDrumFrame) {
    const { frames, digidrums, metadata } = parseYM(readFileSync(trackPath(path)));
    return play(core, [
        { type: 'PLAY_TRACK', track: frames, digidrums, masterClock: metadata.masterClock, playerRate: metadata.playerRate, format: metadata.type },
        { type: 'SEEK_TRACK', frame: frames.findIndex(isDrumFrame) }
    ], 0.15);
}

for (const core of YM_CORES) {
    test(`${core} plays and names the digidrums of YM5 and YM6 files`, () => {
        const files = [
            ['atari/games/lethal-xcess/music-1.ym', frame => (frame[3] & 0x30) !== 0 && frame[15] > 0, 6024],
            ['atari/games/wings-of-death/level-1.ym', frame => (frame[1] & 0xF0) >= 0x50 && frame[14] > 0, 6083]
        ];
        for (const [path, isDrumFrame, timerHz] of files) {
            const { details, processor } = playFromFirstDrum(core, path, isDrumFrame);
            const drums = details.filter(values => values[YM_DETAIL.EFFECT + 2] === YM_EFFECT_KIND.DIGIDRUM);
            assert.ok(drums.length > 3, `${path}: ${drums.length} views with a digidrum on voice C`);
            assert.ok(drums[0][YM_DETAIL.EFFECT_VALUE + 2] < processor.digidrums.length, 'a sample number, not the timer count');
            assert.ok(Math.abs(drums[0][YM_DETAIL.EFFECT_HZ + 2] - timerHz) < 2, `${drums[0][YM_DETAIL.EFFECT_HZ + 2]} Hz`);
            assert.ok(drums.some(values => values[YM_DETAIL.LEVEL + 2] > 0.1), 'the sample moves the level of its voice');
        }
    });
}

test('a tone held at one volume never drops out of the display', () => {
    const { frames, digidrums, metadata } = parseYM(readFileSync(trackPath('atari/games/turrican/turrican-1-world-1-1.ym')));
    const { processor } = play('ym-exact', [{ type: 'PLAY_TRACK', track: frames, digidrums, playerRate: 50, format: metadata.type }], 2);
    for (const voice of [0, 1, 2]) {
        const volume = packet => packet[4 + 8 + voice] & 0x0F;
        const level = packet => packet[CHIP_DETAIL_OFFSET + YM_DETAIL.LEVEL + voice];
        const held = processor.packets.filter((packet, i, all) => i > 0 && volume(packet) > 0 && volume(all[i - 1]) > 0);
        assert.ok(held.length > 100);
        assert.equal(held.filter(packet => level(packet) === 0).length, 0, `voice ${voice} drops out`);
    }
});

test('SNDH timers show up as SID voices, a plain music routine does not', () => {
    const kinds = path => {
        const track = parseSNDH(readFileSync(trackPath(path)));
        const { details } = play('sndh-exact', [{ type: 'PLAY_TRACK', track, subtune: 1, length: 0, playerRate: 50 }], 2);
        return new Set(details.flatMap(values => Array.from(values.subarray(YM_DETAIL.EFFECT, YM_DETAIL.EFFECT + 3))));
    };
    assert.ok(kinds('atari/games/a-prehistoric-tale.sndh').has(YM_EFFECT_KIND.SID_VOICE));
    assert.deepEqual([...kinds('atari/games/jupiter-probe.sndh')], [YM_EFFECT_KIND.NONE]);
});

for (const core of SID_CORES) {
    test(`${core} reports its own cutoff and clock`, async () => {
        const track = await loadSidFile(fileURLToPath(trackPath('c64/games/forbidden-forest.sid')));
        const { processor, details } = play(core, [{ ...track, startSong: 1 }], 0.1);
        const last = details.at(-1);
        assert.equal(last[SID_DETAIL.CUTOFF_HZ], Math.fround(processor.sid.activeCutoff));
        assert.equal(last[SID_DETAIL.CLOCK_HZ], core === 'sid-exact' ? 1022727 : 985248);
        processor.sid.writeReg(21, 0);
        processor.sid.writeReg(22, 0x80);
        assert.ok(processor.sid.activeCutoff > 4000, 'the middle of the register range is far above the old 2.2 kHz');
        // Jeder emulierte Chip streut um bis zu 40 Hz, wie echte auch.
        if (core === 'sid-exact') assert.ok(Math.abs(processor.sid.activeCutoff - CUTOFF_HZ_6581_R3[0x400]) <= 40);
    });
}
