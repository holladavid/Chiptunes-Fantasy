// Tests for Step 2a: PSID header flags, PAL/NTSC timing, VBI from the raster wrap, multi-SID guard.
import test from 'node:test';
import assert from 'node:assert/strict';

import { CPU6502 } from '../js/worklets/lib/cpu6502.js';
import { SIDChip } from '../js/worklets/lib/sid-chip.js';
import { loadSidFile } from '../js/parsers/sid-parser.js';

const processors = new Map();
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor = class {
    constructor() {
        this.port = { onmessage: null, postMessage() {} };
    }
};
globalThis.registerProcessor = (name, Processor) => processors.set(name, Processor);
await import('../js/worklets/c64/sid-exact.js');

// ---------------------------------------------------------------- loader: PSID v2NG header flags
function psid({ version = 2, flags = 0, second = 0, third = 0, dataOffset = 0x7C } = {}) {
    const header = new Uint8Array(0x7C);
    const view = new DataView(header.buffer);
    header.set([0x50, 0x53, 0x49, 0x44], 0);
    view.setUint16(4, version);
    view.setUint16(6, dataOffset);
    view.setUint16(10, 0x1000);
    view.setUint16(12, 0x1003);
    view.setUint16(14, 1);
    view.setUint16(16, 1);
    if (version >= 2) {
        view.setUint16(0x76, flags);
        header[0x7A] = second;
        header[0x7B] = third;
    }
    const body = Uint8Array.from([0x00, 0x10, 0x60, 0x60, 0x60]);
    const bytes = new Uint8Array(dataOffset + body.length);
    bytes.set(header.subarray(0, Math.min(header.length, dataOffset)));
    bytes.set(body, dataOffset);
    return bytes;
}

async function parse(options) {
    const bytes = psid(options);
    globalThis.fetch = async () => ({
        ok: true,
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    });
    return loadSidFile('library/Test_Tune.sid');
}

test('header clock flag selects NTSC only when the file says NTSC (unknown and "both" stay PAL)', async () => {
    assert.equal((await parse({ flags: 0x0004 })).clockSystem, 'PAL');
    assert.equal((await parse({ flags: 0x0008 })).clockSystem, 'NTSC');
    assert.equal((await parse({ flags: 0x000C })).clockSystem, 'PAL');
    assert.equal((await parse({ flags: 0x0000 })).clockSystem, 'PAL');
    assert.equal((await parse({ flags: 0x0008 })).metadata.clock, 'NTSC');
});

test('header SID model flag is reported (the chip model itself is not switched yet)', async () => {
    assert.equal((await parse({ flags: 0x0010 })).metadata.sidModel, '6581');
    assert.equal((await parse({ flags: 0x0020 })).metadata.sidModel, '8580');
    assert.equal((await parse({ flags: 0x0030 })).metadata.sidModel, '6581/8580');
    assert.equal((await parse({ flags: 0x0000 })).metadata.sidModel, 'UNKNOWN');
});

test('second and third SID addresses come from 0x7A (v3) and 0x7B (v4)', async () => {
    const v3 = await parse({ version: 3, second: 0x42, third: 0xE0 });
    assert.deepEqual(v3.extraSidAddresses, [0xD420]);
    assert.equal(v3.metadata.sidCount, 2);

    const v4 = await parse({ version: 4, second: 0x42, third: 0xE0 });
    assert.deepEqual(v4.extraSidAddresses, [0xD420, 0xDE00]);
    assert.equal(v4.metadata.sidCount, 3);

    assert.deepEqual((await parse({ version: 2, second: 0x42, third: 0xE0 })).extraSidAddresses, [], 'v2 has no SID address fields');
    assert.deepEqual((await parse({ version: 4, second: 0x10, third: 0x80 })).extraSidAddresses, [], 'invalid address bytes are ignored');
    assert.deepEqual((await parse({ version: 4, second: 0x42, third: 0x42 })).extraSidAddresses, [0xD420], 'duplicates are dropped');
});

test('v1 headers have no flag fields and keep the existing result shape', async () => {
    const result = await parse({ version: 1, dataOffset: 0x76 });
    assert.equal(result.clockSystem, 'PAL');
    assert.deepEqual(result.extraSidAddresses, []);
    assert.equal(result.isSidFile, true);
    assert.equal(result.initAddress, 0x1000);
    assert.equal(result.playAddress, 0x1003);
    assert.equal(result.length, 180 * 50);
});

// ---------------------------------------------------------------- CPU: PAL/NTSC timing
function createCpu(program = [0xEA]) {
    const sid = {
        regs: new Uint8Array(29),
        writes: [],
        voices: [{ waveOut8Bit: 0, env8Bit: 0 }, { waveOut8Bit: 0, env8Bit: 0 }, { waveOut8Bit: 0, env8Bit: 0 }],
        writeReg(register, value) { this.regs[register] = value; this.writes.push([register, value]); }
    };
    const cpu = new CPU6502(sid);
    cpu.reset(0x1000, Uint8Array.from(program), 0x1000, 0);
    sid.writes.length = 0;
    return { cpu, sid };
}

function framePeriods(cpu, frames) {
    const periods = [];
    let last = 0;
    for (let cycle = 1; periods.length < frames; cycle++) {
        assert.ok(cycle < 200000, 'no frame wrap within 200000 cycles');
        cpu.clockHardware(1);
        if (cpu.frameWrapped) {
            cpu.frameWrapped = false;
            periods.push(cycle - last);
            last = cycle;
        }
    }
    return periods;
}

test('PAL frame is 63 x 312 = 19656 cycles and raises frameWrapped exactly once per frame', () => {
    const { cpu } = createCpu();
    assert.deepEqual(framePeriods(cpu, 3), [19656, 19656, 19656]);
});

test('NTSC frame is 65 x 263 = 17095 cycles', () => {
    const { cpu } = createCpu();
    cpu.setVideoStandard('NTSC');
    assert.equal(cpu.cyclesPerLine, 65);
    assert.equal(cpu.rasterLines, 263);
    assert.deepEqual(framePeriods(cpu, 3), [17095, 17095, 17095]);
});

test('NTSC defaults survive reset: KERNAL CIA period $4295 and a 1.022727 MHz TOD pulse', () => {
    const { cpu } = createCpu();
    cpu.setVideoStandard('NTSC');
    cpu.reset(0x1000, Uint8Array.from([0xEA]), 0x1000, 0);
    assert.equal(cpu.cia1TimerALatch, 17045);
    assert.equal(cpu.cia1TimerA, 17045);
    assert.equal(cpu.todCycleCounter, Math.round(1022727 / 50));
    cpu.setVideoStandard('PAL');
    cpu.reset(0x1000, Uint8Array.from([0xEA]), 0x1000, 0);
    assert.equal(cpu.cia1TimerALatch, 16421);
    assert.equal(cpu.cyclesPerLine, 63);
});

function cyclesUntilTenths(cpu, target, limit = 400000) {
    for (let i = 1; i <= limit; i++) {
        cpu.clockHardware(1);
        if (cpu.todTenths === target) return i;
    }
    assert.fail(`tenths never reached ${target}`);
}

test('TOD tenths stay 0.1 s long at the NTSC clock in both TOD modes', () => {
    const fifty = createCpu().cpu;
    fifty.setVideoStandard('NTSC');
    fifty.cia1CtrlA |= 0x80;
    cyclesUntilTenths(fifty, 1);
    assert.equal(cyclesUntilTenths(fifty, 2), 5 * Math.round(1022727 / 50));

    const sixty = createCpu().cpu;
    sixty.setVideoStandard('NTSC');
    sixty.cia1CtrlA &= ~0x80;
    cyclesUntilTenths(sixty, 1);
    assert.equal(cyclesUntilTenths(sixty, 2), 6 * Math.round(1022727 / 60));
});

// ---------------------------------------------------------------- CPU: extra SID windows must not fold into chip 1
test('writes and reads of an extra SID window no longer reach chip 1 through the $D400 mirror', () => {
    const { cpu, sid } = createCpu();
    cpu.setExtraSidAddresses([0xD420]);

    cpu.writeHardware(0xD420, 0x55);
    cpu.writeHardware(0xD43F, 0x66);
    assert.equal(sid.writes.length, 0, 'second chip window is ignored');

    cpu.writeHardware(0xD400, 0x11);
    assert.deepEqual(sid.writes, [[0, 0x11]], 'chip 1 still works');
    cpu.writeHardware(0xD500, 0x22);
    assert.deepEqual(sid.writes.at(-1), [0, 0x22], 'other mirrors of chip 1 are unchanged');

    sid.voices[2].waveOut8Bit = 0xAB;
    assert.equal(cpu.read(0xD41B), 0xAB, 'chip 1 OSC3');
    assert.equal(cpu.read(0xD43B), 0, 'OSC3 of the second window is not chip 1');

    cpu.setExtraSidAddresses([0xD500]);
    sid.writes.length = 0;
    cpu.writeHardware(0xD500, 0x33);
    assert.equal(sid.writes.length, 0);
});

// ---------------------------------------------------------------- SIDChip: analogue time constants are independent of the clock
test('the filter keeps its cutoff in Hz when the system clock changes', () => {
    const chip = new SIDChip();
    chip.writeReg(22, 64); // FC 512
    const cutoff = chip.activeCutoff;
    const perCycle = chip.analog.speed;
    chip.setClockRate(1022727);
    assert.equal(chip.activeCutoff, cutoff);
    assert.ok(Math.abs(chip.analog.speed / perCycle - 985248 / 1022727) < 1e-12);
});

// ---------------------------------------------------------------- driver: clock system + VBI from the raster
// init ($2000) burns ~1.3k cycles (about 20 raster lines); play ($2006) stores the raster line it sees and counts calls.
const PROGRAM = Uint8Array.from([
    0xA2, 0x00, 0xCA, 0xD0, 0xFD, 0x60,
    0xAD, 0x12, 0xD0, 0x8D, 0x01, 0x02, 0xEE, 0x00, 0x02, 0x60
]);

function startTune(clockSystem) {
    const Processor = processors.get('sid-exact-processor');
    const processor = new Processor();
    processor.port.onmessage({
        data: {
            isSidFile: true, c64Code: PROGRAM, loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0x2006,
            startSong: 1, speed: 0, length: 50000, clockSystem
        }
    });
    return processor;
}

function runSeconds(processor, seconds) {
    const output = [new Float32Array(128), new Float32Array(128)];
    const blocks = Math.round(seconds * 48000 / 128);
    for (let block = 0; block < blocks; block++) processor.process([], [output]);
}

test('PAL tune: play is called at the VIC frame rate (~50.125 Hz) and always at raster line 0', () => {
    const processor = startTune('PAL');
    assert.equal(processor.clock, 985248);
    runSeconds(processor, 1);
    const calls = processor.cpu.ram[0x0200];
    assert.ok(calls === 50 || calls === 51, `play calls in one second: ${calls}`);
    assert.equal(processor.cpu.ram[0x0201], 0, 'play sees raster line 0 although init took ~20 lines');
});

test('NTSC tune: clock, CPU, SID filter and resampler switch to NTSC and play runs at ~59.83 Hz', () => {
    const processor = startTune('NTSC');
    assert.equal(processor.machine.system, 'NTSC');
    assert.equal(processor.clock, 1022727);
    assert.equal(processor.cpu.cyclesPerLine, 65);
    assert.ok(processor.sid.analog.rate < 1, 'the analogue part takes smaller steps');
    assert.equal(processor.resampler.inputRate, 1022727 / 2, 'two cycles per input sample');
    runSeconds(processor, 1);
    const calls = processor.cpu.ram[0x0200];
    assert.ok(calls === 59 || calls === 60, `play calls in one second: ${calls}`);
    assert.equal(processor.cpu.ram[0x0201], 0);
});

test('subsong change keeps the NTSC clock for the fresh SID chip', () => {
    const processor = startTune('NTSC');
    const before = processor.sid;
    processor.port.onmessage({ data: { type: 'CHANGE_SUBSONG', frame: 1, length: 5000 } });
    assert.notEqual(processor.sid, before);
    assert.ok(processor.sid.analog.rate < 1, 'the analogue part takes smaller steps');
    assert.equal(processor.cpu.cyclesPerLine, 65);
});

test('switching back to PAL reuses the cached PAL resampler', () => {
    const processor = startTune('PAL');
    const pal = processor.resampler;
    const tune = clockSystem => ({ isSidFile: true, c64Code: PROGRAM, loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0x2006, startSong: 1, speed: 0, length: 50000, clockSystem });
    processor.port.onmessage({ data: tune('NTSC') });
    assert.notEqual(processor.resampler, pal);
    processor.port.onmessage({ data: tune('PAL') });
    assert.equal(processor.resampler, pal);
    assert.equal(processor.clock, 985248);
});

test('a program can tell PAL from NTSC and sees no key pressed', () => {
    for (const [system, flag] of [['PAL', 1], ['NTSC', 0]]) {
        const { cpu } = createCpu();
        cpu.setVideoStandard(system);
        cpu.reset(0x1000, Uint8Array.from([0xEA]), 0x1000, 0);
        assert.equal(cpu.read(0x02A6), flag, `$02A6 on ${system}`);
        assert.equal(cpu.read(0xDC01), 0xFF);
        assert.equal(cpu.read(0xDC00), 0x7F);
    }
});

test('interrupts that arrive while play is still running are lost, as with a real interrupt handler', () => {
    // Play wartet rund 1,5 Timer-Perioden; der Timer läuft mit 2000 Takten.
    const code = Uint8Array.from([0xA9, 0xD0, 0x8D, 0x04, 0xDC, 0xA9, 0x07, 0x8D, 0x05, 0xDC, 0x60,
        0xEE, 0x00, 0x02, 0xA0, 0x02, 0xA2, 0x00, 0xCA, 0xD0, 0xFD, 0x88, 0xD0, 0xF8, 0x60]);
    const processor = new (processors.get('sid-exact-processor'))();
    processor.port.onmessage({ data: { isSidFile: true, c64Code: code, loadAddress: 0x2000, initAddress: 0x2000, playAddress: 0x200B, startSong: 1, speed: 1, length: 50000, clockSystem: 'PAL' } });
    runSeconds(processor, 0.4);
    const calls = processor.cpu.ram[0x0200];
    const perSecond = calls / 0.4;
    assert.ok(perSecond > 225 && perSecond < 260, `every second interrupt is dropped: ${perSecond} calls per second`);
});
