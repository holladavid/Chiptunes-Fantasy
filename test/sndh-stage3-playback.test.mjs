import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSNDH } from '../js/parsers/sndh-parser.js';
import {
    SndhMachine, SndhRenderer, SndhPlaybackError, chooseMfpTimerDivider,
    SNDH_LOAD_ADDRESS, SNDH_MAX_FILE_SIZE,
} from '../js/worklets/lib/sndh-replay.js';
import { createSndhTrackData, hasPlayableTrackData, indefiniteDurationLabel, compatibleAtariCoreEntries, preferredAtariCoreIndex } from '../js/audio/sndh-track.js';
import { workletRegistry } from '../js/worklets/registry.js';
import { loadAtariTrackFile } from '../tracks/atari/playlist.js';

const text = value => Array.from(value, character => character.charCodeAt(0));
const bytes = (...parts) => {
    const arrays = parts.map(part => typeof part === 'string' ? text(part) : Array.from(part));
    return Uint8Array.from(arrays.flat());
};
const cstring = value => bytes(value, [0]);
const words = (...values) => values.flatMap(value => [value >>> 8, value & 0xFF]);
const longs = (...values) => values.flatMap(value => [value >>> 24, value >>> 16, value >>> 8, value & 0xFF]);

function ymImmediate(register, value) {
    return words(
        0x13FC, register, 0x00FF, 0x8800,
        0x13FC, value, 0x00FF, 0x8802
    );
}

function initDriver({ infinite = false, trap = false, stop = false } = {}) {
    if (infinite) return words(0x60FE);
    if (trap) return words(0x4E42, 0x4E75);
    if (stop) return words(0x4E72, 0x2700);
    return bytes(
        words(0x33C0, 0x0000, 0x0200),           // MOVE.W D0,$200: original subtune argument
        ymImmediate(0, 0x80),
        ymImmediate(1, 0),
        ymImmediate(7, 0x3E),
        ymImmediate(8, 0x0F),
        words(0x4E75)
    );
}

function gemdosMallocDriver(size) {
    return bytes(
        words(0x2F3C), longs(size),                   // MOVE.L #size,-(A7)
        words(0x3F3C, 0x0048, 0x4E41, 0x5C8F),      // Malloc, TRAP #1, caller cleanup
        words(0x23C0, 0x0000, 0x0210, 0x4E75)       // MOVE.L D0,$210; RTS
    );
}

function gemdosFreeDriver() {
    return bytes(
        words(0x2F39, 0x0000, 0x0210),               // MOVE.L $210,-(A7)
        words(0x3F3C, 0x0049, 0x4E41, 0x5C8F, 0x4E75)
    );
}

function auxiliaryTimerAInit({ infinite = false, installHandler = true, initiallyStopped = false } = {}) {
    return ({ address }) => {
        const installerLength = 10 + 5 * 8 + 2;
        const handler = address + installerLength;
        return bytes(
            words(0x23FC), longs(typeof installHandler === 'number' ? installHandler : installHandler ? handler : 0), longs(0x4D * 4),
            words(0x13FC, 0x0000, 0x00FF, 0xFA19), // stop Timer A
            words(0x13FC, 0x00C8, 0x00FF, 0xFA1F), // data = 200
            words(0x13FC, initiallyStopped ? 0x0000 : 0x0001, 0x00FF, 0xFA19), // delay mode, divide by four
            words(0x13FC, 0x0020, 0x00FF, 0xFA07), // enable channel 13
            words(0x13FC, 0x0020, 0x00FF, 0xFA13), // unmask channel 13
            words(0x4E75),
            infinite ? words(0x60FE) : bytes(
                words(0x5279), longs(0x206),             // ADDQ.W #1,$206
                ymImmediate(8, 15),
                words(0x4E73)
            )
        );
    };
}

const timerAFlags = bytes('FLAG~a', [0], 'y', [0]);

function playDriver(kind = 'normal') {
    if (kind === 'infinite') return words(0x60FE);
    if (kind === 'stop') return words(0x4E72, 0x2000);
    return words(
        0x5279, 0x0000, 0x0204,                 // ADDQ.W #1,$204
        0x13FC, 0x0000, 0x00FF, 0x8800,         // select YM R0
        0x1039, 0x0000, 0x0205,                 // MOVE.B $205,D0 (low byte of the word counter)
        0x13C0, 0x00FF, 0x8802,                 // original code writes YM R0
        0x4E75
    );
}

function exitDriver(kind = 'normal') {
    if (kind === 'infinite') return words(0x60FE);
    return bytes(
        words(0x33FC, 0x0001, 0x0000, 0x0202), // MOVE.W #1,$202
        ymImmediate(8, 0),
        words(0x4E75)
    );
}

function makeSndh({
    tags = [], init = initDriver(), exit = exitDriver(), play = playDriver(), raw = false,
} = {}) {
    const tagBytes = bytes(...tags);
    const padding = (16 + tagBytes.length) & 1;
    const driver = 16 + tagBytes.length + padding + 4;
    if (typeof init === 'function') init = init({ address: SNDH_LOAD_ADDRESS + driver });
    if (typeof play === 'function') play = play({ address: SNDH_LOAD_ADDRESS + driver + init.length + exit.length });
    const tail = bytes(tagBytes, new Array(padding).fill(0), 'HDNS', init, exit, play);
    const result = new Uint8Array(16 + tail.length);
    result.set(text('SNDH'), 12);
    result.set(tail, 16);
    const targets = [driver, driver + init.length, driver + init.length + exit.length];
    for (let index = 0; index < 3; index++) {
        const displacement = targets[index] - index * 4 - 2;
        result.set([0x60, 0, displacement >>> 8, displacement & 0xFF], index * 4);
    }
    return raw ? result : parseSNDH(result);
}

function timerTag(source = 'TC', rate = 200) {
    return bytes(source, cstring(String(rate)));
}

function runFrames(machine, count, maximumCycles = 2_000_000) {
    let cycles = 0;
    while (machine.playCount < count && cycles < maximumCycles) {
        machine.clockCycle();
        cycles++;
    }
    assert.ok(machine.playCount >= count, `only ${machine.playCount} replay calls after ${cycles} cycles`);
    return cycles;
}

function expectCode(code, callback) {
    assert.throws(callback, error => {
        assert.ok(error instanceof SndhPlaybackError, String(error));
        assert.equal(error.code, code, error.message);
        return true;
    });
}

test('MFP divider search chooses exact Timer C 200 Hz programming', () => {
    const program = chooseMfpTimerDivider(200);
    assert.equal(program.predivide, 64);
    assert.equal(program.data, 192);
    assert.equal(program.control, 5);
    assert.equal(program.frequencyHz, 200);
    assert.equal(program.errorHz, 0);
});

test('GEMDOS Malloc uses bounded RAM after the driver and preserves caller stack cleanup', () => {
    const track = makeSndh({ init: gemdosMallocDriver(0x101) });
    const machine = new SndhMachine(track, { length: 0 });
    const address = machine.bus.read(0x210, 2);
    assert.equal(address & 3, 0);
    assert.ok(address >= SNDH_LOAD_ADDRESS + track.data.length);
    assert.equal(machine.gemdosAllocatedBytes, 0x104);
    assert.ok(address + 0x101 <= machine.gemdosHeapLimit);
    runFrames(machine, 1);
    const second = new SndhMachine(track, { length: 0 });
    assert.equal(second.bus.read(0x210, 2), address);
});

test('GEMDOS Mfree accepts owned blocks during original exit and rejects double frees', () => {
    const machine = new SndhMachine(makeSndh({
        init: gemdosMallocDriver(0x101), exit: gemdosFreeDriver()
    }), { length: 0 });
    assert.equal(machine.gemdosAllocations.size, 1);
    machine.exit();
    assert.equal(machine.gemdosAllocations.size, 0);
    expectCode('INVALID_GEMDOS_FREE', () => new SndhMachine(makeSndh({ init: gemdosFreeDriver() })));
});

test('GEMDOS rejects unsupported calls, zero queries and allocations beyond protected stacks', () => {
    expectCode('UNSUPPORTED_GEMDOS', () => new SndhMachine(makeSndh({
        init: words(0x3F3C, 0x004A, 0x4E41)
    })));
    expectCode('UNSUPPORTED_GEMDOS', () => new SndhMachine(makeSndh({ init: gemdosMallocDriver(0) })));
    expectCode('GEMDOS_MEMORY_LIMIT', () => new SndhMachine(makeSndh({ init: gemdosMallocDriver(0x400000) })));
});

test('VBL interrupt executes original init/play code with subtune in D0 and audible YM registers', () => {
    const track = makeSndh({ tags: [timerTag('!V', 50), bytes('##02', 'FRMS', longs(4, 0))] });
    const machine = new SndhMachine(track, { subtune: 2, length: 0 });
    assert.equal(machine.bus.read(0x200, 1), 2);
    assert.equal(machine.core.regs[8], 15);
    const cycles = runFrames(machine, 3);
    assert.ok(cycles >= 3 * (40_000 - 10));
    assert.equal(machine.bus.read(0x204, 1), 3);
    assert.equal(machine.core.regs[0], 3);
    assert.equal(machine.playCount, 3);
    assert.equal(machine.currentFrame, 3);
    assert.equal(machine.timerProgramming, null);
    assert.equal(machine.bus.read(28 * 4, 2), 0x800);
});

test('MFP Timer C interrupt executes original play routine at exact 200 Hz', () => {
    const track = makeSndh({ tags: [timerTag('TC', 200)] });
    const machine = new SndhMachine(track, { length: 0 });
    const cycles = runFrames(machine, 4);
    assert.ok(cycles >= 40_000 - 10 && cycles <= 40_000 + 20, String(cycles));
    assert.equal(machine.timerProgramming.channel, 5);
    assert.equal(machine.timerProgramming.vector, 0x45);
    assert.equal(machine.bus.mfp.read8(0x1D) >>> 4, 5);
    assert.equal(machine.bus.mfp.read8(0x23), 192);
    assert.equal(machine.bus.read(0x204, 1), 4);
});

test('MFP replay gives a null VBL vector an RTE stub without an extra play call', () => {
    const machine = new SndhMachine(makeSndh({ tags: [timerTag('TC', 200)] }), { length: 0 });
    assert.equal(machine.bus.read(28 * 4, 2), 0x810);
    assert.equal(machine.bus.read(0x810, 1), 0x4E73);
    assert.equal(machine.bus.read(0x45 * 4, 2), 0x800);
    runFrames(machine, 4);
    assert.ok(machine.bus.vblCount >= 1);
    for (let index = 0; index < 100 && machine.bus.verticalBlankPending; index++) machine.clockCycle();
    assert.equal(machine.bus.verticalBlankPending, false);
    assert.equal(machine.playCount, 4);
    assert.equal(machine.bus.read(0x204, 1), 4);
});

test('MFP replay preserves and executes a VBL handler installed by original init code', () => {
    let expectedVblAddress = 0;
    const track = makeSndh({
        tags: [timerTag('TC', 200)],
        init: ({ address }) => {
            const installerLength = 12; // MOVE.L #handler,$70 ; RTS
            expectedVblAddress = address + installerLength;
            return bytes(
                words(0x23FC), longs(expectedVblAddress), longs(0x70), words(0x4E75),
                words(0x5279), longs(0x206), words(0x4E73) // ADDQ.W #1,$206 ; RTE
            );
        },
    });
    const machine = new SndhMachine(track, { length: 0 });
    assert.equal(machine.bus.read(28 * 4, 2), expectedVblAddress);
    runFrames(machine, 4);
    for (let index = 0; index < 100 && machine.bus.read(0x206, 1) === 0; index++) machine.clockCycle();
    assert.equal(machine.bus.read(0x206, 1), 1);
    assert.equal(machine.bus.read(0x204, 1), 4);
});

test('declared auxiliary Timer A survives host Timer C setup and executes original code', () => {
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: auxiliaryTimerAInit(),
    }), { length: 0 });
    assert.deepEqual(machine.auxiliaryTimers, ['TA']);
    assert.equal(machine.bus.mfp.control[0], 1);
    assert.equal(machine.bus.mfp.reload[0], 200);
    assert.equal(machine.bus.mfp.read8(0x07) & 0x20, 0x20);
    assert.equal(machine.bus.mfp.read8(0x13) & 0x20, 0x20);
    runFrames(machine, 2);
    assert.equal(machine.bus.read(0x204, 1), 2);
    assert.ok(machine.bus.read(0x206, 1) > 0);
    assert.equal(machine.core.regs[8], 15);
    machine.exit();
});

test('declared stopped Timer A stays routed until the original play routine starts it', () => {
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: auxiliaryTimerAInit({ initiallyStopped: true }),
        play: words(
            0x13FC, 0x0001, 0x00FF, 0xFA19, // original play starts Timer A
            0x4E75
        ),
    }), { length: 0 });
    assert.deepEqual(machine.auxiliaryTimers, ['TA']);
    assert.equal(machine.bus.mfp.control[0], 0);
    assert.equal(machine.bus.mfp.read8(0x07) & 0x20, 0x20);
    assert.equal(machine.bus.mfp.read8(0x13) & 0x20, 0x20);
    assert.equal(machine.bus.read(0x206, 1), 0);
    runFrames(machine, 2);
    assert.equal(machine.bus.mfp.control[0], 1);
    assert.ok(machine.bus.read(0x206, 1) > 0);
    assert.equal(machine.core.regs[8], 15);
    machine.exit();
});

test('stopped Timer A may install its original handler during play before the first interrupt', () => {
    let handlerAddress = 0;
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: args => {
            handlerAddress = args.address + 10 + 5 * 8 + 2;
            return auxiliaryTimerAInit({ initiallyStopped: true, installHandler: false })(args);
        },
        play: () => bytes(
            words(0x23FC), longs(handlerAddress), longs(0x4D * 4),
            words(0x13FC, 0x0001, 0x00FF, 0xFA19),
            words(0x4E75)
        ),
    }), { length: 0 });
    assert.deepEqual(machine.auxiliaryTimers, ['TA']);
    assert.equal(machine.bus.mfp.control[0], 0);
    runFrames(machine, 2);
    assert.ok(machine.bus.read(0x206, 1) > 0);
    assert.equal(machine.core.regs[8], 15);
    machine.exit();
});

test('generated Timer A handler runs from bounded RAM beyond the file bytes', () => {
    const generatedHandler = 0x20000;
    const track = makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: args => bytes(
            words(0x23FC), longs(0x52790000), longs(generatedHandler),
            words(0x23FC), longs(0x02064E73), longs(generatedHandler + 4),
            auxiliaryTimerAInit({ initiallyStopped: true, installHandler: generatedHandler })(args)
        ),
        play: words(
            0x13FC, 0x0001, 0x00FF, 0xFA19,
            0x4E75
        ),
    });
    assert.ok(generatedHandler >= SNDH_LOAD_ADDRESS + track.data.length);
    const machine = new SndhMachine(track, { length: 0 });
    runFrames(machine, 2);
    assert.ok(machine.bus.read(0x206, 1) > 0);
    machine.exit();
});

test('stopped Timer A with an invalid handler is rejected before interrupt entry', () => {
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: auxiliaryTimerAInit({ initiallyStopped: true, installHandler: false }),
        play: words(
            0x13FC, 0x0001, 0x00FF, 0xFA19,
            0x4E75
        ),
    }), { length: 0 });
    assert.deepEqual(machine.auxiliaryTimers, ['TA']);
    expectCode('INVALID_REPLAY_VECTOR', () => runFrames(machine, 2));
    assert.equal(machine.bus.read(0x206, 1), 0);
});

test('undeclared auxiliary Timer A remains stopped and masked', () => {
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50)],
        init: auxiliaryTimerAInit(),
    }), { length: 0 });
    assert.deepEqual(machine.auxiliaryTimers, []);
    assert.equal(machine.bus.mfp.control[0], 0);
    assert.equal(machine.bus.mfp.read8(0x07) & 0x20, 0);
    assert.equal(machine.bus.mfp.read8(0x13) & 0x20, 0);
    runFrames(machine, 2);
    assert.equal(machine.bus.read(0x204, 1), 2);
    assert.equal(machine.bus.read(0x206, 1), 0);
    machine.exit();
});

test('active auxiliary timer rejects a handler outside bounded SNDH RAM', () => {
    expectCode('INVALID_REPLAY_VECTOR', () => new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: auxiliaryTimerAInit({ installHandler: false }),
    }), { length: 0 }));
});

test('auxiliary interrupt code is contained by the playback instruction limit', () => {
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 50), timerAFlags],
        init: auxiliaryTimerAInit({ infinite: true }),
    }), { length: 0, playInstructionLimit: 100 });
    expectCode('PLAY_INSTRUCTION_LIMIT', () => {
        for (let index = 0; index < 5000; index++) machine.clockCycle();
    });
});

test('original VBL interrupt code is contained by the playback instruction limit', () => {
    const machine = new SndhMachine(makeSndh({
        tags: [timerTag('TC', 200)],
        init: ({ address }) => bytes(
            words(0x23FC), longs(address + 12), longs(0x70), words(0x4E75),
            words(0x60FE)
        ),
    }), { length: 0, playInstructionLimit: 100 });
    expectCode('PLAY_INSTRUCTION_LIMIT', () => {
        for (let index = 0; index < 50_000; index++) machine.clockCycle();
    });
});

test('NTSC VBL and all four MFP timer sources reach their replay handler', async t => {
    for (const [source, rate] of [['!V', 60], ['TA', 100], ['TB', 100], ['TC', 200], ['TD', 100]]) {
        await t.test(`${source} ${rate}`, () => {
            const machine = new SndhMachine(makeSndh({ tags: [timerTag(source, rate)] }), { length: 0 });
            runFrames(machine, 1);
            assert.equal(machine.bus.read(0x204, 1), 1);
            if (source === '!V') assert.equal(machine.bus.region, 'NTSC');
        });
    }
});

test('finite duration stops after its declared replay frames; zero and missing durations do not', () => {
    const track = makeSndh({ tags: [timerTag('TC', 200), bytes('##03', 'FRMS', longs(2, 0, 0))] });
    const finite = new SndhMachine(track, { subtune: 1, length: 2 });
    runFrames(finite, 2);
    assert.equal(finite.finished, true);
    assert.equal(finite.currentFrame, 2);
    const before = finite.cpu.instructions;
    finite.clockCycle();
    assert.equal(finite.cpu.instructions, before);

    const endless = new SndhMachine(track, { subtune: 2, length: 0 });
    runFrames(endless, 5);
    assert.equal(endless.finished, false);

    const unknown = new SndhMachine(makeSndh({ tags: [timerTag('TC', 200)] }), { length: 0 });
    runFrames(unknown, 5);
    assert.equal(unknown.finished, false);
});

test('exit entry point is original code and silences YM exactly once', () => {
    const machine = new SndhMachine(makeSndh({ tags: [timerTag('TC', 200)] }), { length: 0 });
    runFrames(machine, 1);
    assert.equal(machine.core.regs[8], 15);
    machine.exit();
    machine.exit();
    assert.equal(machine.bus.read(0x202, 1), 1);
    assert.equal(machine.core.regs[8], 0);
    assert.equal(machine.exited, true);
});

test('renderer produces finite non-silent stereo-ready PCM through the existing YM/filter path', () => {
    const track = makeSndh({ tags: [timerTag('TC', 200)] });
    const renderer = new SndhRenderer(track, { sampleRate: 48_000, length: 0, autoLoop: false });
    const pcm = new Float32Array(4096);
    let peak = 0;
    for (let index = 0; index < pcm.length; index++) {
        const value = renderer.renderSample();
        assert.ok(Number.isFinite(value));
        pcm[index] = value;
        peak = Math.max(peak, Math.abs(value));
    }
    assert.ok(peak > 0.001, `peak=${peak}`);
    assert.ok(pcm.some(value => value !== pcm[0]), 'PCM must vary');
    assert.ok(renderer.machine.playCount >= 5);
    renderer.dispose();
});

test('renderer deterministically repeats a synthetic original-code render', () => {
    const track = makeSndh({ tags: [timerTag('TC', 200)] });
    const render = () => {
        const renderer = new SndhRenderer(track, { sampleRate: 24_000, length: 0, autoLoop: false });
        const result = new Float32Array(1024);
        for (let index = 0; index < result.length; index++) result[index] = renderer.renderSample();
        renderer.dispose();
        return result;
    };
    assert.deepEqual(render(), render());
});

test('finite renderer loops by executing exit and init again without inventing duration', () => {
    const track = makeSndh({ tags: [timerTag('TC', 200), bytes('FRMS', longs(2))] });
    const renderer = new SndhRenderer(track, { sampleRate: 24_000, length: 2, autoLoop: true });
    const firstMachine = renderer.machine;
    for (let index = 0; index < 1024 && renderer.machine === firstMachine; index++) renderer.renderSample();
    assert.notEqual(renderer.machine, firstMachine);
    assert.equal(firstMachine.exited, true);
    assert.equal(renderer.machine.currentFrame < 2, true);
    renderer.dispose();
});

test('init, play and exit instruction limits contain non-returning original code', () => {
    expectCode('INIT_INSTRUCTION_LIMIT', () => new SndhMachine(
        makeSndh({ init: initDriver({ infinite: true }) }), { initInstructionLimit: 100 }
    ));

    const play = new SndhMachine(makeSndh({ play: playDriver('infinite') }), {
        length: 0, playInstructionLimit: 50,
    });
    expectCode('PLAY_INSTRUCTION_LIMIT', () => {
        for (let index = 0; index < 50_000; index++) play.clockCycle();
    });

    const exit = new SndhMachine(makeSndh({ exit: exitDriver('infinite') }), {
        length: 0, exitInstructionLimit: 50,
    });
    expectCode('EXIT_INSTRUCTION_LIMIT', () => exit.exit());
});

test('Captain Blood runs its audited STF-only driver and rejects altered STE-flagged bytes', () => {
    const bytes = readFileSync(new URL('../tracks/atari/games/captain-blood.sndh', import.meta.url));
    const track = parseSNDH(bytes);
    assert.equal(track.flags.ste, true);
    assert.equal(track.flags.dmaRate, null);
    assert.equal(track.subtuneCount, 1);
    assert.equal(track.durations.source, 'unknown');

    const renderer = new SndhRenderer(track, { sampleRate: 48_000, length: 0, autoLoop: false });
    let peak = 0;
    for (let index = 0; index < 9_600; index++) {
        const value = renderer.renderSample();
        assert.ok(Number.isFinite(value));
        peak = Math.max(peak, Math.abs(value));
    }
    assert.ok(peak > 0.001, `peak=${peak}`);
    assert.ok(renderer.machine.playCount > 0);
    assert.deepEqual(renderer.machine.auxiliaryTimers, ['TA']);
    renderer.dispose();

    const altered = parseSNDH(bytes);
    altered.data[altered.data.length - 1] ^= 1;
    expectCode('UNSUPPORTED_HARDWARE', () => new SndhMachine(altered));
});

test('Wings of Death title uses its STFM YM/MFP replay without STE or DMA', () => {
    const bytes = readFileSync(new URL('../tracks/atari/games/wings-of-death/title-stfm.sndh', import.meta.url));
    const track = parseSNDH(bytes);
    assert.equal(track.title, 'Wings of Death STFM');
    assert.equal(track.composer, 'Mad Max');
    assert.equal(track.defaultSubtune, 1);
    assert.equal(track.subtuneCount, 9);
    assert.equal(track.subtunes[0].frames, 10752);
    assert.equal(track.subtunes[0].seconds, 215.04);
    assert.deepEqual(track.flags.timers, ['A']);
    assert.equal(track.flags.ste, false);
    assert.equal(track.flags.stereo, false);
    assert.equal(track.flags.dmaRate, null);

    const transport = createSndhTrackData(track);
    assert.equal(transport.selectedSubtune, 1);
    assert.equal(transport.length, 10752);
    assert.equal(transport.metadata.durationSeconds, 215.04);

    const renderer = new SndhRenderer(track, { sampleRate: 48_000, length: 0, subtune: 1, autoLoop: false });
    let peak = 0;
    for (let index = 0; index < 9_600; index++) {
        const value = renderer.renderSample();
        assert.ok(Number.isFinite(value));
        peak = Math.max(peak, Math.abs(value));
    }
    assert.ok(peak > 0.001, `peak=${peak}`);
    assert.ok(renderer.machine.playCount > 0);
    assert.deepEqual(renderer.machine.auxiliaryTimers, ['TA']);
    renderer.dispose();
});

test('unsupported traps, STOP in init and unsupported hardware fail with controlled codes', () => {
    expectCode('UNSUPPORTED_TRAP', () => new SndhMachine(makeSndh({ init: initDriver({ trap: true }) })));
    expectCode('INIT_STOPPED', () => new SndhMachine(makeSndh({ init: initDriver({ stop: true }) })));
    const unsupported = makeSndh();
    unsupported.flags = { ...unsupported.flags, dsp: true };
    expectCode('UNSUPPORTED_HARDWARE', () => new SndhMachine(unsupported));
    const ste = makeSndh();
    ste.flags = { ...ste.flags, ste: true };
    expectCode('UNSUPPORTED_HARDWARE', () => new SndhMachine(ste));
});

test('invalid subtunes, non-50/60 VBL and oversized files are rejected before playback', () => {
    const track = makeSndh();
    expectCode('INVALID_OPTION', () => new SndhMachine(track, { subtune: 2 }));
    const oddVbl = makeSndh({ tags: [timerTag('!V', 48)] });
    expectCode('UNSUPPORTED_VBL_RATE', () => new SndhMachine(oddVbl));
    const oversized = { ...track, data: new Uint8Array(SNDH_MAX_FILE_SIZE + 1) };
    expectCode('FILE_TOO_LARGE', () => new SndhMachine(oversized));
});

test('SNDH transport model preserves subtune rates and distinguishes finite, endless and unknown', () => {
    const parsed = makeSndh({
        tags: [timerTag('TD', 100), bytes('##03', '#!02', 'FRMS', longs(250, 0, 300))],
    });
    const finite = createSndhTrackData(parsed, { song: 2 });
    assert.equal(finite.length, 300);
    assert.equal(finite.selectedSubtune, 3);
    assert.equal(finite.metadata.playerRate, 100);
    assert.equal(finite.metadata.seekable, false);
    assert.equal(indefiniteDurationLabel(finite), null);
    assert.equal(hasPlayableTrackData(finite), true);

    const endless = createSndhTrackData(parsed, { song: 1 });
    assert.equal(endless.length, 0);
    assert.equal(endless.metadata.endless, true);
    assert.equal(indefiniteDurationLabel(endless), '∞');
    assert.equal(hasPlayableTrackData(endless), true);

    const unknown = createSndhTrackData(makeSndh());
    assert.equal(unknown.length, 0);
    assert.equal(unknown.metadata.unknownDuration, true);
    assert.equal(indefiniteDurationLabel(unknown), '--:--');
    assert.equal(hasPlayableTrackData(unknown), true);
    assert.equal(hasPlayableTrackData([]), false);
    assert.throws(() => createSndhTrackData(parsed, { song: 4 }), RangeError);
});

test('Atari core routing is format-locked and remembers the preferred YM core', () => {
    const cores = workletRegistry.atari;
    const sndh = createSndhTrackData(makeSndh());
    const sndhIndex = cores.findIndex(core => core.id === 'sndh-exact');
    assert.ok(sndhIndex > 0);
    assert.deepEqual(compatibleAtariCoreEntries(cores, sndh).map(entry => entry.index), [sndhIndex]);
    assert.equal(preferredAtariCoreIndex(cores, sndh, 2), sndhIndex);

    const ymEntries = compatibleAtariCoreEntries(cores, { length: 100, isYmFile: true });
    assert.equal(ymEntries.some(entry => entry.core.id === 'sndh-exact'), false);
    assert.equal(ymEntries.length, cores.length - 1);
    assert.equal(preferredAtariCoreIndex(cores, { isYmFile: true }, 2), 2);
    assert.equal(preferredAtariCoreIndex(cores, { isYmFile: true }, 99), 0);
    assert.equal(preferredAtariCoreIndex(cores, null, 0), 0);
});

test('Atari playlist loader routes custom .sndh paths through the SNDH parser', async () => {
    const originalFetch = globalThis.fetch;
    const fixture = makeSndh({ raw: true, tags: [timerTag('TC', 200)] });
    let requestedUrl = '';
    globalThis.fetch = async url => {
        requestedUrl = String(url);
        return {
            ok: true,
            arrayBuffer: async () => fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength),
        };
    };
    try {
        const parsed = await loadAtariTrackFile('custom/original-replay.SNDH');
        assert.equal(requestedUrl, 'tracks/atari/custom/original-replay.SNDH');
        assert.equal(parsed.format, 'SNDH');
        assert.equal(parsed.timing.source, 'TC');
        assert.equal(parsed.timing.frequencyHz, 200);
        assert.ok(parsed.data instanceof Uint8Array);
    } finally {
        globalThis.fetch = originalFetch;
    }
});
