import test from 'node:test';
import assert from 'node:assert/strict';

const processors = new Map();

globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor = class {
    constructor() {
        this.port = { onmessage: null, postMessage() {} };
    }
};
globalThis.registerProcessor = (name, processor) => processors.set(name, processor);

await import('../js/worklets/c64/sid-exact.js');
await import('../js/worklets/c64/sid-fantasy.js');

function exercise(name, channels) {
    const Processor = processors.get(name);
    const processor = new Processor();
    processor.prgCode = new Uint8Array([0x60]); // RTS from init into the idle stub
    processor.loadAddr = 0x2000;
    processor.initAddress = 0x2000;
    processor.playAddress = 0;
    processor.songSpeedFlags = 0;
    processor.runSubsongInit(0, 100);
    processor.isPlaying = true;
    processor.fadeVol = 1.0;

    const output = [new Float32Array(128), new Float32Array(128)];
    assert.equal(processor.process([], [output]), true);
    assert.equal(processor.resampler.outputRate, 48000);
    assert.equal(processor.resampler.channels, channels);
    assert.deepEqual(processor.resampler.stages.map(stage => stage.taps), [81, 297]);
    assert.ok(processor.resampler.stages.every(stage => stage.ringL.some(value => value !== 0)));
    for (const channel of output) {
        for (const sample of channel) assert.ok(Number.isFinite(sample));
    }
    return { processor, output };
}

test('sid-exact worklet runs a complete 128-frame process block with the shared resampler', () => {
    const { processor } = exercise('sid-exact-processor', 1);
    assert.equal(processor.c64Output.cComp, 0.0);
});

test('sid-fantasy worklet runs stereo blocks with the shared coefficient path', () => {
    const { processor } = exercise('sid-fantasy-processor', 2);
    assert.ok(processor.resampler.stages.every(stage => stage.ringR instanceof Float32Array));
});

for (const name of ['sid-exact-processor', 'sid-fantasy-processor']) {
    test(`${name} keeps the 50Hz display timeline independent of play-call rate`, () => {
        const Processor = processors.get(name);
        const processor = new Processor();
        processor.prgCode = new Uint8Array([0x60, 0x60]); // Init and play both return immediately.
        processor.loadAddr = 0x2000;
        processor.initAddress = 0x2000;
        processor.playAddress = 0x2001;
        processor.songSpeedFlags = 1;
        processor.runSubsongInit(0, 1000);
        processor.isPlaying = true;
        processor.fadeVol = 1.0;

        const output = [new Float32Array(128), new Float32Array(128)];
        // Step just beyond the one-second fractional input-cycle boundary.
        for (let block = 0; block < 376; block++) {
            // Deliberately request play at 375Hz. UI time must still advance at 50Hz.
            processor.hostPlayPending = true;
            processor.process([], [output]);
        }
        assert.equal(processor.currentFrame, 50);
    });
}
