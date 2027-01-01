// Paulas Tonkanal, der Mischer für seine Sprünge und der Ausgang des Amiga 500.
import test from 'node:test';
import assert from 'node:assert/strict';

import { A500Output, FIXED_FILTER_HZ, LED_FILTER_HZ, LED_FILTER_Q } from '../js/worklets/lib/a500-output.js';
import { PaulaChannel } from '../js/worklets/lib/paula-channel.js';
import { STEP_MIXER_DELAY, StepMixer } from '../js/worklets/lib/step-mixer.js';

const RAM = Int8Array.from({ length: 64 }, (_, i) => i); // jedes Byte nennt seine Adresse

function startChannel({ location = 16, length = 4, period = 200, volume = 64 } = {}) {
    const played = [];
    const channel = new PaulaChannel(0, {
        playSample: ({ clock, sample }) => played.push([clock, sample]),
        changeVolume: ({ clock, volume: now }) => played.push([clock, `V${now}`]),
        rest: ({ clock }) => played.push([clock, 'rest'])
    });
    channel.attachRam(RAM);
    channel.writeLC(location);
    channel.writeLEN(length);
    channel.writePER(period);
    channel.writeVOL(volume);
    played.length = 0;
    channel.startDMA();
    return { channel, played, samples: () => played.filter(([, value]) => typeof value === 'number').map(([, value]) => value) };
}

test('each byte is held for exactly AUDxPER clocks, high byte first', () => {
    const { channel, played } = startChannel();
    channel.runTo(2000);
    assert.deepEqual(played.slice(0, 4).map(([, sample]) => sample), [16, 17, 18, 19]);
    for (let i = 1; i < played.length; i++) assert.equal(played[i][0] - played[i - 1][0], 200);
});

test('new AUDxLC and AUDxLEN take effect when the running block ends', () => {
    const { channel, samples } = startChannel({ location: 16, length: 2 });
    channel.writeLC(40);
    channel.writeLEN(1);
    channel.runTo(2200);
    assert.deepEqual(samples().slice(0, 8), [16, 17, 18, 19, 40, 41, 40, 41]);
});

test('a new period starts with the next byte, a new volume at once', () => {
    const { channel, played } = startChannel();
    channel.runTo(450);
    const start = played[0][0];
    channel.writePER(300);
    channel.writeVOL(10);
    assert.deepEqual(played.at(-1), [450, 'V10']);
    channel.runTo(1500);
    const times = played.filter(([, value]) => typeof value === 'number').map(([clock]) => clock - start);
    assert.deepEqual(times.slice(0, 4), [0, 200, 500, 800]);
});

test('a muted channel keeps reading', () => {
    const { channel, samples } = startChannel({ volume: 0 });
    channel.runTo(1700);
    assert.deepEqual(samples().slice(0, 4), [16, 17, 18, 19]);
});

test('without DMA the channel finishes its word and then holds the last value', () => {
    const { channel, played, samples } = startChannel();
    channel.runTo(400);
    channel.stopDMA();
    channel.runTo(5000);
    assert.deepEqual(samples(), [16, 17]);
    assert.equal(played.at(-1)[1], 'rest');
    assert.equal(channel.sample, 17);
    assert.equal(channel.isActive, false);
});

test('length 0 means 65536 words, period 0 means 65536 clocks', () => {
    const { channel } = startChannel();
    channel.writeLEN(0);
    channel.writePER(0);
    assert.equal(channel.length, 65536);
    assert.equal(channel.period, 65536);
});

test('a step lands on its level exactly, wherever it falls between two samples', () => {
    for (const position of [0, 3.25, 7.999, 20.5]) {
        const mixer = new StepMixer(64);
        mixer.add(position, 0.7);
        mixer.finish();
        assert.ok(Math.abs(mixer.output[63] - 0.7) < 1e-12);
        const centre = position + STEP_MIXER_DELAY;
        const before = mixer.output[Math.ceil(centre) - 3], after = mixer.output[Math.floor(centre) + 3];
        assert.ok(Math.abs(before) < 0.12 && Math.abs(after - 0.7) < 0.12, `${position}: ${before} ${after}`);
    }
});

test('steps carry over from block to block', () => {
    const whole = new StepMixer(64), halves = new StepMixer(64);
    whole.add(30.3, 1);
    whole.add(33.6, -0.4);
    whole.finish();
    halves.add(30.3, 1);
    halves.finish(32);
    const joined = [...halves.output.subarray(0, 32)];
    halves.add(1.6, -0.4);
    halves.finish(32);
    joined.push(...halves.output.subarray(0, 32));
    joined.forEach((value, i) => assert.ok(Math.abs(value - whole.output[i]) < 1e-12, `${i}`));
});

test('a square wave of steps brings no false tones below 20 kHz', () => {
    // 7013 Hz bei 96 kHz: Jede Spiegelung läge zwischen den Obertönen.
    const RATE = 96000, SIZE = 32768, HZ = 7013;
    const mixer = new StepMixer(SIZE, 8);
    for (let i = 0; i * RATE / HZ / 2 < SIZE; i++) mixer.add(i * RATE / HZ / 2, i % 2 ? -1 : 1);
    mixer.finish();
    const window = i => 0.35875 - 0.48829 * Math.cos(2 * Math.PI * i / SIZE) + 0.14128 * Math.cos(4 * Math.PI * i / SIZE) - 0.01168 * Math.cos(6 * Math.PI * i / SIZE);
    const level = hz => {
        let re = 0, im = 0;
        for (let i = 0; i < SIZE; i++) {
            const value = (mixer.output[i] - 0.5) * window(i), angle = 2 * Math.PI * hz * i / RATE;
            re += value * Math.cos(angle);
            im += value * Math.sin(angle);
        }
        return 10 * Math.log10(re * re + im * im);
    };
    const note = level(HZ);
    for (let hz = 500; hz < 20000; hz += 487) {
        if (Math.abs(hz / HZ - Math.round(hz / HZ)) < 0.02) continue;
        assert.ok(level(hz) - note < -85, `${hz} Hz: ${(level(hz) - note).toFixed(1)} dB`);
    }
});

test('the filters of the A500 follow from its parts', () => {
    assert.ok(Math.abs(FIXED_FILTER_HZ - 4421) < 1);
    assert.ok(Math.abs(LED_FILTER_HZ - 3090.5) < 1);
    assert.ok(Math.abs(LED_FILTER_Q - 0.66) < 0.001);
});

for (const rate of [88200, 96000]) {
    test(`the output stage matches the circuit within 0.1 dB up to 20 kHz at ${rate} Hz`, () => {
        for (const isLedOn of [false, true]) {
            const output = new A500Output(rate);
            const response = Array.from({ length: rate }, (_, i) => output.process(i === 0 ? 1 : 0, isLedOn));
            for (const hz of [20, 100, 1000, 3090, 4421, 8000, 12000, 16000, 20000]) {
                let re = 0, im = 0;
                response.forEach((value, i) => {
                    re += value * Math.cos(2 * Math.PI * hz * i / rate);
                    im += value * Math.sin(2 * Math.PI * hz * i / rate);
                });
                const r = hz / LED_FILTER_HZ, coupling = (hz / 5.2) ** 2;
                const circuit = 1 / (1 + (hz / FIXED_FILTER_HZ) ** 2) * coupling / (1 + coupling) *
                    (isLedOn ? 1 / ((1 - r * r) ** 2 + (r / LED_FILTER_Q) ** 2) : 1);
                const error = 10 * Math.log10((re * re + im * im) / circuit);
                assert.ok(Math.abs(error) < 0.1, `${isLedOn ? 'LED' : 'fest'} ${hz} Hz: ${error.toFixed(3)} dB`);
            }
        }
    });
}
