// Die beiden Amiga-Kerne als echte Worklets: alle Formate, Pause, Spulen, Filter, Anzeige.
import test from 'node:test';
import assert from 'node:assert/strict';

import { AMIGA_CORES, loadAmigaTrack, measure, renderCore, startCore } from '../tools/lib/amiga-harness.mjs';
import { bandLevels } from './helpers/spectrum.mjs';

const RATE = 48000;
const FORMATS = {
    MOD: 'demoscene/stardust-memories.mod', COSO: 'games/wings-of-death/level-1.hipc',
    HIP: 'games/wings-of-death/title.hip', XM: 'tracker-xm/deadlock.xm'
};
const tracks = Object.fromEntries(await Promise.all(Object.entries(FORMATS).map(async ([format, path]) => [format, await loadAmigaTrack(path)])));
const send = (processor, type, extra = {}) => processor.port.onmessage({ data: { type, ...extra } });
const telemetry = processor => processor.messages.filter(({ type }) => type === 'TRACK_TELEMETRY').at(-1);
const rmsOf = samples => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);

for (const core of AMIGA_CORES) {
    for (const [format, track] of Object.entries(tracks)) {
        test(`${core} plays ${format} inside full scale, stops, resumes and starts over`, () => {
            const processor = startCore(core, track);
            const first = renderCore(processor, 3);
            const { rms, peak, nonFinite } = measure(first);
            assert.equal(nonFinite, 0);
            assert.ok(rms > 0.01 && peak <= 1, `RMS ${rms}, peak ${peak}`);

            send(processor, 'STOP_TRACK');
            renderCore(processor, 0.05);
            const position = processor.player.position;
            assert.equal(measure(renderCore(processor, 0.2)).peak, 0);
            assert.equal(processor.player.position, position, 'a stopped tune does not move');
            send(processor, 'RESUME_TRACK');
            assert.ok(measure(renderCore(processor, 2)).rms > 0.005);

            send(processor, 'PLAY_TRACK', { track });
            assert.equal(measure(renderCore(processor, 3)).sha256, measure(first).sha256, 'the second start sounds like the first');
        });

        test(`${core} seeks in ${format} and goes on like a tune that played until there`, () => {
            const target = 12;
            const through = startCore(core, track), jumped = startCore(core, track);
            renderCore(through, target);
            send(jumped, 'SEEK_TRACK', { frame: target * 50 });
            assert.ok(Math.abs(jumped.player.position - target * 50) < 8, `${jumped.player.position}`);
            const bands = [60, 250, 1000, 4000];
            const [played, sought] = [through, jumped].map(processor => {
                const { left, right } = renderCore(processor, 6);
                return bandLevels(left.map((value, i) => value + right[i]), RATE, bands);
            });
            played.forEach((level, i) => assert.ok(Math.abs(level - sought[i]) < 1.5, `${bands[i]} Hz: ${level.toFixed(1)} / ${sought[i].toFixed(1)} dB`));
        });
    }
}

test('exact keeps the sides apart: channels 0 and 3 left, 1 and 2 right', () => {
    const track = { ...tracks.MOD, patterns: tracks.MOD.patterns.map(({ numRows, data }) => ({
        numRows, data: data.map((value, i) => [0, 3].includes(Math.floor(i / 6) % 4) ? value : 0)
    })) };
    const { left, right } = renderCore(startCore('exact', track), 4);
    assert.ok(rmsOf(left) > 0.01);
    assert.equal(rmsOf(right), 0);
});

test('fantasy brings the sides together and the bass to the middle', () => {
    const { left, right } = renderCore(startCore('fantasy', tracks.MOD), 8);
    const side = left.map((value, i) => (value - right[i]) / 2), middle = left.map((value, i) => (value + right[i]) / 2);
    const [sideBass, sideRest] = bandLevels(side, RATE, [40, 90, 4000]), [bass, rest] = bandLevels(middle, RATE, [40, 90, 4000]);
    assert.ok(bass - sideBass > 12, `${bass - sideBass}`);
    assert.ok(rest - sideRest > 3 && rest - sideRest < 20, `${rest - sideRest}`);
});

test('the power LED starts dark, E00 lights it and the listener can take over', async () => {
    const agony = await loadAmigaTrack('games/agony-intro.mod');
    const processor = startCore('exact', agony);
    renderCore(processor, 0.1);
    assert.equal(telemetry(processor).ledFilterOn, true, 'Agony switches it on in the first row');

    const stardust = startCore('exact', tracks.MOD);
    renderCore(stardust, 0.1);
    assert.equal(telemetry(stardust).ledFilterOn, false);
    const states = [];
    for (let i = 0; i < 3; i++) {
        send(stardust, 'CYCLE_FILTER');
        renderCore(stardust, 0.1);
        states.push([telemetry(stardust).filterModeState, telemetry(stardust).ledFilterOn]);
    }
    assert.deepEqual(states, [[1, true], [2, false], [0, false]]);
});

test('the LED filter takes the treble away', () => {
    const levels = [0, 1].map(presses => {
        const processor = startCore('exact', tracks.MOD);
        for (let i = 0; i < presses; i++) send(processor, 'CYCLE_FILTER');
        return bandLevels(renderCore(processor, 4).left, RATE, [100, 1000, 6000, 10000]);
    });
    assert.ok(Math.abs(levels[0][0] - levels[1][0]) < 0.5);
    assert.ok(levels[0][2] - levels[1][2] > 10);
});

test('only MOD, COSO and HIP on the exact core go through the A500', () => {
    for (const [core, format, hasFilter] of [['exact', 'MOD', true], ['exact', 'XM', false], ['fantasy', 'MOD', false]]) {
        const processor = startCore(core, tracks[format]);
        renderCore(processor, 0.1);
        assert.equal(telemetry(processor).hasFilter, hasFilter, `${core} ${format}`);
    }
});

test('telemetry names tempo, speed, order and the effects that came up', async () => {
    const processor = startCore('exact', await loadAmigaTrack('demoscene/physical-presence.mod'));
    renderCore(processor, 20);
    const report = telemetry(processor);
    assert.equal(report.bpm, 140);
    assert.equal(report.tickHz, 56);
    assert.equal(report.speed, 6);
    assert.ok(report.order > 0);
    assert.ok(report.effectsMask & 8, '9xx');
    assert.ok(report.effectsMask & 64, 'tempo');

    const coso = startCore('exact', tracks.COSO);
    renderCore(coso, 0.2);
    assert.equal(telemetry(coso).bpm, 0);
    assert.ok(Math.abs(telemetry(coso).tickHz - 49.9985) < 0.001);
});

test('game modules open with their first tune, the others are subsongs', async () => {
    const lemmings = await loadAmigaTrack('games/lemmings.mod');
    assert.equal(lemmings.metadata.songs, 18);
    assert.equal(lemmings.lengths.length, 18);
    const third = await loadAmigaTrack('games/lemmings.mod', 2);
    assert.equal(third.selectedSong, 2);
    const processor = startCore('exact', third);
    renderCore(processor, 1);
    assert.equal(processor.player.playedOrder, third.startOrder);
    await assert.rejects(loadAmigaTrack('games/lemmings.mod', 18), /18 Stücke/);

    const pinball = await loadAmigaTrack('games/pinball-dreams-beatbox.mod');
    assert.ok(pinball.length / 50 > 30, 'the nine second waiting loop is no tune');
});

test('tunes do not get louder than full scale and both cores are about equally loud', () => {
    for (const track of Object.values(tracks)) {
        const [exact, fantasy] = AMIGA_CORES.map(core => measure(renderCore(startCore(core, track), 10)).rms);
        const difference = 20 * Math.log10(fantasy / exact);
        assert.ok(difference > -1.5 && difference < 3.5, `${track.metadata.name}: ${difference.toFixed(1)} dB`);
    }
});

test('the audio loop does not allocate (needs --expose-gc)', { skip: typeof globalThis.gc !== 'function' }, () => {
    for (const core of AMIGA_CORES) {
        for (const track of [tracks.MOD, tracks.HIP, tracks.XM]) {
            const processor = startCore(core, track);
            const block = [[new Float32Array(128), new Float32Array(128)]];
            for (let i = 0; i < 4000; i++) processor.process([], block);
            globalThis.gc();
            const before = process.memoryUsage().heapUsed;
            for (let i = 0; i < 12000; i++) processor.process([], block);
            globalThis.gc();
            const growth = process.memoryUsage().heapUsed - before;
            assert.ok(growth < 512 * 1024, `${core} ${track.type}: ${growth} bytes`);
        }
    }
});
