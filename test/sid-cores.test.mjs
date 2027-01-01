// Die vier C64-Kerne: gemeinsames Gerüst, Modellwahl, Zeit, Stereo und Telemetrie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadSidFile } from '../js/parsers/sid-parser.js';
import { SIDChip } from '../js/worklets/lib/sid-chip.js';
import { SidLight } from '../js/worklets/lib/sid-light.js';
import { bandLevels } from './helpers/spectrum.mjs';

const processors = new Map();
globalThis.sampleRate = 48000;
globalThis.currentFrame = 0;
globalThis.AudioWorkletProcessor = class {
    constructor() {
        this.messages = [];
        this.port = { onmessage: null, postMessage: message => message instanceof Float32Array || this.messages.push(message) };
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

const CORES = ['exact', 'fantasy', 'bladerunner', 'simple'];
for (const core of CORES) await import(`../js/worklets/c64/sid-${core}.js`);

const tune = name => loadSidFile(fileURLToPath(new URL(`../tracks/c64/${name}.sid`, import.meta.url)));

function start(core, track) {
    const processor = new (processors.get(`sid-${core}-processor`))();
    processor.port.onmessage({ data: { ...track, startSong: track.startSong || 1, length: 50 * 600 } });
    return processor;
}

function render(processor, seconds) {
    const length = Math.round(seconds * sampleRate / 128) * 128;
    const left = new Float32Array(length), right = new Float32Array(length);
    for (let at = 0; at < length; at += 128) processor.process([], [[left.subarray(at, at + 128), right.subarray(at, at + 128)]]);
    return { left, right };
}

const peak = samples => samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

for (const core of CORES) {
    test(`sid-${core} plays, stays inside full scale, stops and resumes`, async () => {
        const processor = start(core, await tune('games/commando'));
        const { left, right } = render(processor, 3);
        assert.ok([...left, ...right].every(Number.isFinite));
        assert.ok(peak(left) > 0.05 && peak(left) <= 1, `${peak(left)}`);
        assert.ok(peak(right) <= 1);

        const frame = processor.currentFrame;
        processor.port.onmessage({ data: { type: 'STOP_TRACK' } });
        render(processor, 0.1);
        assert.equal(peak(render(processor, 0.1).left), 0, 'silent after the fade');
        const stopped = processor.currentFrame;
        assert.ok(stopped - frame <= 1);
        processor.port.onmessage({ data: { type: 'RESUME_TRACK' } });
        assert.ok(peak(render(processor, 0.5).left) > 0.01);
        assert.ok(processor.currentFrame > stopped);
    });

    test(`sid-${core} starts without a thump`, async () => {
        // Das Stück schweigt am Anfang noch; der geladene Koppelkondensator darf nicht knallen.
        const silence = { ...await tune('games/commando'), c64Code: new Uint8Array([0x60, 0x60]), loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0x2001 };
        assert.ok(peak(render(start(core, silence), 0.3).left) < 0.02);
    });

    test(`sid-${core} takes the 6581 or the 8580 from the file header`, async () => {
        assert.match(start(core, await tune('games/commando')).sid.model, /6581/);
        assert.match(start(core, await tune('demoscene/edge-of-disgrace')).sid.model, /8580/);
        assert.match(start(core, await tune('games/bionic-commando')).sid.model, /6581/, 'unknown means 6581');
    });

    test(`sid-${core} keeps 50 display frames per second whatever the play rate`, async () => {
        const fast = { ...await tune('games/commando'), c64Code: Uint8Array.from([0xA9, 0x08, 0x8D, 0x05, 0xDC, 0x60, 0x60]), loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0x2006, speed: 1 };
        const processor = start(core, fast);
        render(processor, 1.01);
        assert.equal(processor.currentFrame, 50);
    });

    test(`sid-${core} reports what drives the tune`, async () => {
        const processor = start(core, await tune('games/barbarian'));
        render(processor, 1.1);
        const report = processor.messages.findLast(({ type }) => type === 'TRACK_TELEMETRY');
        assert.equal(report.timerSource, 'CIA1');
        assert.ok(Math.abs(report.timerHz - 400) < 1);
        assert.equal(report.clockSystem, 'PAL');
    });
}

test('CIA tunes that never set the timer run at 60 Hz', async () => {
    const processor = start('simple', await tune('games/driller'));
    render(processor, 2);
    const { play } = processor.machine.counters;
    assert.ok(Math.abs(play / 2 - 60) < 1.5, `${play / 2} Hz`);
});

test('the light core sounds like the exact one', async () => {
    const bands = [60, 250, 500, 1000, 2000, 4000, 8000, 14000];
    for (const name of ['games/last-ninja-3', 'demoscene/edge-of-disgrace']) {
        const track = await tune(name);
        const [exact, simple] = ['exact', 'simple'].map(core => bandLevels(render(start(core, track), 6).left, sampleRate, bands));
        exact.forEach((level, i) => assert.ok(Math.abs(simple[i] - level) < 1.5, `${name} ${bands[i]} Hz: ${(simple[i] - level).toFixed(2)} dB`));
    }
});

test('the studio core is stereo above the bass and sums to the exact sound', async () => {
    const track = await tune('games/sanxion');
    const { left, right } = render(start('fantasy', track), 6);
    const side = left.map((value, i) => (value - right[i]) / 2), middle = left.map((value, i) => (value + right[i]) / 2);
    const [sideBass, sideTreble] = bandLevels(side, sampleRate, [40, 90, 4000]);
    const [middleBass, middleTreble] = bandLevels(middle, sampleRate, [40, 90, 4000]);
    assert.ok(middleTreble - sideTreble < 25, 'there is a stereo image');
    assert.ok(middleBass - sideBass > 12, 'the bass stays in the middle');
    const exact = bandLevels(render(start('exact', track), 6).left, sampleRate, [250, 500, 1000, 2000, 4000]);
    bandLevels(middle, sampleRate, [250, 500, 1000, 2000, 4000]).forEach((level, i) => assert.ok(Math.abs(level - exact[i]) < 2.5, `${level - exact[i]} dB`));
});

test('volume digis are audible on an 8580 in the studio core', async () => {
    // Spielt ein Rechteck über $D418: STA $D418 mit 15 und 0 im Wechsel, ohne jede Stimme.
    const code = Uint8Array.from([0xA9, 0x0F, 0x8D, 0x18, 0xD4, 0xA2, 0x60, 0xCA, 0xD0, 0xFD, 0xA9, 0x00, 0x8D, 0x18, 0xD4, 0xA2, 0x60, 0xCA, 0xD0, 0xFD, 0x4C, 0x00, 0x20]);
    const digi = { ...await tune('demoscene/edge-of-disgrace'), c64Code: code, loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0 };
    const level = core => peak(render(start(core, digi), 0.5).left.subarray(12000));
    assert.ok(level('fantasy') > 2 * level('exact'), `${level('fantasy')} / ${level('exact')}`);
});

test('the light engine has no wobble in its sampling time: a triangle brings no false tones', async () => {
    // Stimme 1: Dreieck mit 1924 Hz. Zwischen Grundton und erster Oberschwingung darf nichts liegen.
    const registers = [[5, 0], [6, 0xF0], [0, 0], [1, 0x80], [24, 15], [4, 0x11]];
    const code = Uint8Array.from([...registers.flatMap(([register, value]) => [0xA9, value, 0x8D, register, 0xD4]), 0x60]);
    const tone = { ...await tune('games/commando'), c64Code: code, loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0x2000 + code.length - 1 };
    for (const core of ['simple', 'fantasy']) {
        const [note, , between] = bandLevels(render(start(core, tone), 1.5).left.subarray(24000), sampleRate, [1800, 2050, 2300, 3500]);
        assert.ok(note - between > 75, `${core}: ${(note - between).toFixed(1)} dB`);
    }
});

// „Transcend the Game“ tut das; bis v1.8.10 blieben dabei drei der vier Kerne stehen.
test('noise held by the test bit keeps its voltage instead of stopping the core', () => {
    const sid = new SidLight('MOS8580', 985248);
    sid.setRate(48000);
    for (const [register, value] of [[6, 0xF0], [1, 0x40], [24, 15], [4, 0x81]]) sid.writeReg(register, value);
    const step = () => {
        for (let cycle = 0; cycle < 20; cycle++) sid.clock();
        return sid.render(0.5);
    };
    for (let i = 0; i < 200; i++) step();
    sid.writeReg(4, 0x89);
    const held = Array.from({ length: 50 }, () => {
        assert.ok(Number.isFinite(step()));
        return sid.voiceVolts[0];
    }).slice(5);
    assert.ok(Math.max(...held) - Math.min(...held) < 1e-3, 'the shift register stands still');
});

test('a voice without a waveform holds the momentary DAC voltage', () => {
    // So entstehen die Digis neuerer Demos: Zähler zurücksetzen, Dreieck 31 Takte laufen lassen, abschalten.
    const sid = new SidLight('MOS8580', 985248);
    const chip = new SIDChip('MOS8580');
    const write = (register, value) => { sid.writeReg(register, value); chip.writeReg(register, value); };
    write(5, 0); write(6, 0xF0); write(1, 0xF0); write(24, 15); write(4, 1);
    const held = [];
    let time = 0;
    for (let round = 0; round < 300; round++) {
        for (let cycle = 0; cycle < 126; cycle++) {
            if (cycle === 0) write(4, 0x09);
            if (cycle === 4) write(4, 0x11);
            if (cycle === 35) write(4, 0x01);
            sid.clock();
            chip.clock();
            time += 96000 / 985248;
            if (time < 1) continue;
            time--;
            sid.render(time * 985248 / 96000);
            if (round > 200 && cycle > 50) held.push(sid.voiceVolts[0]);
        }
    }
    assert.ok(Math.max(...held) - Math.min(...held) < 1e-9, 'the same voltage every time');
    const { wave, envelope } = chip.analog.model;
    const expected = wave[chip.voices[0].waveOut12Bit] * envelope[255];
    // Der 8580 gibt Dreieck und Säge einen Takt später aus; so weit geht der Zähler in einem Takt.
    const oneCycle = Math.abs(wave[4095] - wave[0]) * envelope[255] * 2 * 0xF000 / 0x1000000;
    assert.ok(Math.abs(held[0] - expected) < 1.1 * oneCycle, `${held[0]} / ${expected}, ${oneCycle} per cycle`);
});
