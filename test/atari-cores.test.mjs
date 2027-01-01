// Die drei Atari-Kerne: Jeder spielt YM, YMT, VGM und SNDH, im selben Gerüst.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { parseYM } from '../js/parsers/ym-parser.js';
import { ST_YM_CLOCK } from '../js/worklets/lib/atari-timing.js';
import { YM_LEVELS } from '../js/worklets/lib/ym-levels.js';
import { workletRegistry } from '../js/worklets/registry.js';
import { ATARI_CORES, loadAtariTrack, measure, renderCore, startCore } from '../tools/lib/atari-harness.mjs';
import { bandLevels } from './helpers/spectrum.mjs';

const ODD_BLOCKS = [1, 17, 64, 255, 3, 128];
const FORMATS = {
    YM5: 'games/xenon/title.ym',
    'YM6 with digidrums': 'games/wings-of-death/level-1.ym',
    'YM5 with SID voice': 'demoscene/overlanders/a-sixties-slow.ym',
    YM2: 'demoscene/sowatt/techtron.ym',
    YMT2: 'demoscene/big-demo/ace-2-digital.ym',
    VGZ: 'games/wings-of-death/title-stfm.vgz',
    SNDH: 'games/jupiter-probe.sndh'
};
const loaded = new Map();
const load = async path => loaded.get(path) || loaded.set(path, await loadAtariTrack(path)).get(path);
const send = (processor, data) => processor.port.onmessage({ data });
const difference = (a, b) => a.left.reduce((most, value, i) => Math.max(most, Math.abs(value - b.left[i]), Math.abs(a.right[i] - b.right[i])), 0);

// Eine Datei aus lauter gleichen Registersätzen
function makeTrack(registers, count = 200, extra = {}) {
    const frame = new Uint8Array(16);
    frame[7] = 0x3F;
    for (const [register, value] of Object.entries(registers)) frame[register] = value;
    return { type: 'PLAY_TRACK', track: Array.from({ length: count }, () => frame), format: 'YM5!', playerRate: 50, masterClock: 2_000_000, digidrums: [], ...extra };
}
const tone = (period, volume = 15) => makeTrack({ 0: period & 255, 1: period >> 8, 7: 0x3E, 8: volume, 13: 0xFF });

test('the registry offers the three cores and nothing else', () => {
    assert.deepEqual(workletRegistry.atari.map(({ id }) => id), ATARI_CORES.map(core => `ym-${core}`));
    for (const { file, processor, id } of workletRegistry.atari) {
        assert.ok(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').includes(`registerProcessor('${processor}'`), id);
    }
});

for (const core of ATARI_CORES) {
    for (const [format, path] of Object.entries(FORMATS)) {
        test(`${core} plays ${format}, whatever the block size, and starts again identically`, async () => {
            const message = await load(path);
            const first = renderCore(startCore(core, message), 1.5);
            const { rms, peak, nonFinite, sha256 } = measure(first);
            assert.ok(rms > 1e-3 && peak <= 1 && nonFinite === 0, `${rms} ${peak} ${nonFinite}`);
            assert.ok(difference(first, renderCore(startCore(core, message), 1.5, { blocks: ODD_BLOCKS })) < 1e-5);

            const processor = startCore(core, await load(FORMATS.YM5));
            renderCore(processor, 0.3);
            send(processor, message);
            assert.equal(measure(renderCore(processor, 1.5)).sha256, sha256, 'nothing is left of the tune before');
        });
    }

    test(`${core} stops without a click, keeps its place and resumes`, async () => {
        const processor = startCore(core, await load(FORMATS.YM5));
        renderCore(processor, 1);
        send(processor, { type: 'STOP_TRACK' });
        const fading = renderCore(processor, 0.05).left;
        assert.ok(fading.slice(600).every(value => value === 0));
        const position = processor.player.position;
        renderCore(processor, 0.5);
        assert.equal(processor.player.position, position);
        send(processor, { type: 'RESUME_TRACK' });
        assert.ok(measure(renderCore(processor, 0.5)).rms > 1e-3);
        assert.ok(processor.player.position > position);
    });

    test(`${core} plays at 44.1 and 96 kHz with the same pitch and loudness`, () => {
        const level = rate => {
            const { left } = renderCore(startCore(core, tone(250), rate), 1, { rate });
            const middle = left.subarray(rate / 2);
            const [below, note, above] = bandLevels(middle, rate, [200, 440, 560, 900]);
            return [note - Math.max(below, above), measure({ left: middle, right: middle }).rms];
        };
        const [, rms48] = level(48000);
        for (const rate of [44100, 96000]) {
            const [purity, rms] = level(rate);
            assert.ok(purity > 10, `${rate} Hz: the note is at 501 Hz, ${purity.toFixed(1)} dB`);
            assert.ok(Math.abs(rms / rms48 - 1) < 0.15, `${rate} Hz: ${rms} ${rms48}`);
        }
        globalThis.sampleRate = 48000;
    });

    test(`${core} seeks in YM, YMT and VGM files; SNDH programs say no and play on`, async () => {
        for (const [format, target] of [['YM5', 2000], ['YMT2', 3000], ['VGZ', 44_100 * 30]]) {
            const processor = startCore(core, await load(FORMATS[format]));
            renderCore(processor, 0.2);
            send(processor, { type: 'SEEK_TRACK', frame: target });
            renderCore(processor, 0.1);
            const passed = processor.player.position - target;
            const perSecond = format === 'VGZ' ? 44_100 : 50;
            assert.ok(passed > 0 && passed < 0.2 * perSecond, `${format}: ${passed}`);
            assert.ok(measure(renderCore(processor, 1)).rms > 1e-3, format);
        }
        const program = startCore(core, await load(FORMATS.SNDH));
        send(program, { type: 'SEEK_TRACK', frame: 100 });
        assert.equal(program.messages.at(-1).code, 'SEEK_UNSUPPORTED');
        assert.ok(measure(renderCore(program, 0.5)).rms > 1e-3);
    });

    test(`${core} survives a tune that breaks while it plays`, async () => {
        const broken = { type: 'PLAY_TRACK', track: { data: Uint8Array.of(0xA0, 8, 15, 0x70, 0x51), dataOffset: 0, totalSamples: 10, masterClock: 2_000_000 } };
        const processor = startCore(core, broken);
        assert.ok(renderCore(processor, 0.1).left.every(Number.isFinite));
        const [failure] = processor.messages.filter(({ type }) => type === 'PLAYBACK_ERROR');
        assert.equal(failure.code, 'UNSUPPORTED_COMMAND');
        assert.equal(processor.messages.filter(({ type }) => type === 'PLAYBACK_ERROR').length, 1);
        send(processor, await load(FORMATS.YM5));
        assert.ok(measure(renderCore(processor, 0.5)).rms > 1e-3, 'the next tune plays');
    });

    test(`${core} tells what drives the tune`, async () => {
        const report = async path => startCore(core, await load(path)).messages.find(({ type }) => type === 'TRACK_TELEMETRY');
        assert.deepEqual(await report(FORMATS.YM5), { type: 'TRACK_TELEMETRY', system: 'atari', isSndh: false, timerSource: 'YM', timerHz: 50, masterClock: ST_YM_CLOCK });
        assert.equal((await report(FORMATS.VGZ)).timerSource, 'VGM');
        const processor = startCore(core, await load('games/a-prehistoric-tale.sndh'));
        renderCore(processor, 2.5);
        const last = processor.messages.filter(({ type }) => type === 'TRACK_TELEMETRY').at(-1);
        assert.deepEqual([last.isSndh, last.timerSource, last.timerHz], [true, 'TC', 50]);
        assert.match(last.auxActiveStr, /^TA .* · TB/);
    });
}

test('every song returns to its own loop frame', () => {
    const root = new URL('../tracks/atari/', import.meta.url);
    let checked = 0;
    for (const name of readdirSync(root, { recursive: true }).filter(name => name.endsWith('.ym'))) {
        const { frames, digidrums, metadata, tracker } = parseYM(readFileSync(new URL(name, root)));
        if (metadata.loopFrame === 0) continue;
        const processor = startCore('exact', { type: 'PLAY_TRACK', track: frames, digidrums, format: metadata.type, playerRate: metadata.playerRate, loopFrame: metadata.loopFrame, tracker });
        send(processor, { type: 'SEEK_TRACK', frame: frames.length - 1 });
        renderCore(processor, 0.001);
        assert.equal(processor.player.position, metadata.loopFrame, name);
        checked++;
    }
    assert.equal(checked, 12);
});

test('a 200 Hz file plays four times as fast as a 50 Hz file', async () => {
    const message = await load('games/future-wars.ym');
    assert.equal(message.playerRate, 200);
    const processor = startCore('exact', message);
    renderCore(processor, 1);
    assert.ok(Math.abs(processor.player.position - 200) <= 2);
});

test('Exact: a high tone brings no false tones', () => {
    // 5013 Hz: Alles, was nicht auf einem Vielfachen liegt, wäre ein Fehler der Umrechnung.
    const { left } = renderCore(startCore('exact', tone(25)), 2);
    const hz = ST_YM_CLOCK / 400;
    const levels = bandLevels(left.subarray(48000), 48000, [hz - 300, hz + 300, 2 * hz - 300, 2 * hz + 300, 3 * hz - 300, 3 * hz + 300, 19_000]);
    const [note, betweenFirst, , betweenSecond, , above] = levels;
    for (const between of [betweenFirst, betweenSecond, above]) assert.ok(note - between > 75, `${(note - between).toFixed(1)} dB`);
});

test('Exact is mono; the studio core puts the voices side by side and keeps the bass in the middle', () => {
    const exact = renderCore(startCore('exact', tone(250)), 0.5);
    assert.deepEqual(exact.left, exact.right);

    const balance = (voice, period) => {
        const registers = { [voice * 2]: period & 255, [voice * 2 + 1]: period >> 8, 7: 0x3F & ~(1 << voice), [8 + voice]: 15, 13: 0xFF };
        const { left, right } = renderCore(startCore('fantasy', makeTrack(registers)), 1);
        return 20 * Math.log10(measure({ left: left.subarray(24000), right: left.subarray(24000) }).rms / measure({ left: right.subarray(24000), right: right.subarray(24000) }).rms);
    };
    assert.ok(balance(0, 125) > 4, 'voice A left');
    assert.ok(Math.abs(balance(1, 125)) < 2, 'voice B in the middle, apart from the room');
    assert.ok(balance(2, 125) < -4, 'voice C right');
    assert.ok(Math.abs(balance(0, 2000)) < Math.abs(balance(0, 125)) / 2, 'a bass note moves to the middle');
});

// 8 Bit statt 16 Lautstärken: Der Studio-Kern spielt das Sample selbst.
test('digidrums: the studio core keeps what the sixteen volumes of the chip lose', () => {
    const rate = 2457600 / 4 / 100;
    const sine = Float32Array.from({ length: 3000 }, (_, i) => 0.5 + 0.06 * Math.sin(2 * Math.PI * 200 * i / rate));
    const message = makeTrack({ 3: 0x10 | 0, 8: 1 << 5, 15: 100, 13: 0xFF }, 1, { digidrums: [sine] });
    message.track = [message.track[0], ...Array.from({ length: 99 }, () => Uint8Array.from({ length: 16 }, (_, i) => i === 7 ? 0x3F : i === 13 ? 0xFF : 0))];
    const purity = core => {
        const { left } = renderCore(startCore(core, message), 0.45);
        const [low, note, high] = bandLevels(left.subarray(4800), 48000, [60, 180, 220, 3000]);
        return note - Math.max(low, high);
    };
    assert.ok(purity('fantasy') > 30, `${purity('fantasy')}`);
    assert.ok(purity('exact') < purity('fantasy') - 10, 'on the ST the volumes distort it');
});

test('a voice without tone and noise is a sample: the studio cores mix it like the ST', () => {
    const processor = startCore('fantasy', makeTrack({ 7: 0x38, 8: 15, 9: 15, 10: 15, 13: 0xFF }));
    renderCore(processor, 0.05);
    assert.deepEqual([...processor.isBare], [1, 1, 1], 'period zero is above hearing');
    const mixed = startCore('fantasy', makeTrack({ 0: 200, 7: 0x3E, 8: 15, 9: 7, 10: 16, 11: 50, 13: 8 }));
    renderCore(mixed, 0.05);
    assert.deepEqual([...mixed.isBare], [0, 1, 0], 'a tone and a buzzer are voices');
});

test('Blade Runner plays tones, buzzers and SID voices on synthesizers and leaves drums to the chip', async () => {
    const read = (message, seconds = 0.3) => {
        const processor = startCore('bladerunner', message);
        renderCore(processor, seconds);
        return processor.readers.map(({ input }) => input);
    };
    const [note, silent] = read(tone(284));
    assert.ok(Math.abs(note.hz - 441.3) < 1 && note.pulse && !note.saw && note.level === 1 && note.gate);
    assert.equal(silent.level, 0);

    const [buzzer] = read(makeTrack({ 7: 0x3F, 8: 16, 11: 71, 13: 8 }));
    assert.ok(Math.abs(buzzer.hz - ST_YM_CLOCK / 256 / 71) < 0.1 && buzzer.saw && !buzzer.pulse);
    const [triangle] = read(makeTrack({ 7: 0x3F, 8: 16, 11: 71, 13: 10 }));
    assert.ok(Math.abs(triangle.hz - ST_YM_CLOCK / 512 / 71) < 0.1 && triangle.triangle);

    const [hiss] = read(makeTrack({ 6: 5, 7: 0x37, 8: 12, 13: 0xFF }));
    assert.ok(hiss.noise && !hiss.pulse);
    // Die SID-Stimme schaltet 1000-mal je Sekunde stumm; für den Synthesizer ist sie ein gehaltener Ton.
    const [gated] = read(makeTrack({ 0: 200, 1: 0x10, 6: 5 << 5, 7: 0x3E, 8: 13, 13: 0xFF, 14: 38 }));
    assert.ok(gated.level > YM_LEVELS[27] ** 0.7 * 0.8);
});

test('the filters start empty: no thump at the beginning of a tune', () => {
    for (const core of ATARI_CORES) {
        const { left } = renderCore(startCore(core, makeTrack({ 8: 0, 13: 0xFF })), 0.3);
        assert.ok(left.every(value => Math.abs(value) < 1e-3), core);
    }
});
