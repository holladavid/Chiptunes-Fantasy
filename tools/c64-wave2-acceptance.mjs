// Focused long-form acceptance for the two Wave-2 RSID stress cases.
//   node tools/c64-wave2-acceptance.mjs \
//     --report doc/verification/c64/curation-wave2-stress.json
// Production-worklet regression measurements; no hardware-reference claim.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index];
    if (!key?.startsWith('--') || index + 1 >= process.argv.length) throw new Error(`Ungültiges Argument: ${key}`);
    args.set(key.slice(2), process.argv[index + 1]);
}
const sampleRate = 48000;
const source = relative => readFileSync(path.join(root, relative));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function parseSid(relative) {
    const bytes = source(relative);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = bytes.toString('ascii', 0, 4);
    if (magic !== 'PSID' && magic !== 'RSID') throw new Error(`${relative}: PSID/RSID required`);
    const dataOffset = view.getUint16(6, false);
    let loadAddress = view.getUint16(8, false);
    let initAddress = view.getUint16(10, false);
    const playAddress = view.getUint16(12, false);
    const startSong = view.getUint16(16, false);
    const speed = view.getUint32(18, false);
    let start = dataOffset;
    const fileLoadAddress = bytes[start] | (bytes[start + 1] << 8);
    if (loadAddress === 0) {
        loadAddress = fileLoadAddress;
        start += 2;
    } else if (fileLoadAddress === loadAddress) {
        start += 2;
    }
    if (initAddress === 0) initAddress = loadAddress;
    return {
        bytes,
        track: {
            isSidFile: true, isRsid: magic === 'RSID', c64Code: bytes.subarray(start),
            loadAddress, initAddress, playAddress, startSong, speed,
            lengths: [136.527], length: 7500,
            metadata: { name: path.basename(relative), songs: view.getUint16(14, false) }
        }
    };
}

const processors = new Map();
globalThis.sampleRate = sampleRate;
globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { onmessage: null, postMessage() {} }; }
};
globalThis.registerProcessor = (name, processor) => processors.set(name, processor);
await import('../js/worklets/c64/sid-exact.js');
const Processor = processors.get('sid-exact-processor');
Math.random = () => 0.5;

function render(relative, seconds) {
    const loaded = parseSid(relative);
    const processor = new Processor();
    processor.port.onmessage({ data: loaded.track });
    const { cpu, sid } = processor;
    const d418Histogram = new Map();
    const pitches = new Set();
    const pitchHash = createHash('sha256');
    const originalWrite = sid.writeReg;
    sid.writeReg = function (register, value) {
        const result = originalWrite.call(this, register, value);
        if (register === 24) d418Histogram.set(value, (d418Histogram.get(value) || 0) + 1);
        if ([0, 1, 7, 8, 14, 15].includes(register)) {
            const lowRegister = register & 14;
            const pitch = this.regs[lowRegister] | (this.regs[lowRegister + 1] << 8);
            pitches.add(pitch);
            pitchHash.update(Buffer.from([register, value, pitch & 0xFF, pitch >> 8]));
        }
        return result;
    };

    let frames = 0;
    let endJump = null;
    let writesAfterEnd = 0;
    let irqsAfterEnd = 0;
    let endWrites = null;
    let endIrqs = null;
    const originalBegin = cpu.beginInstruction;
    cpu.beginInstruction = function () {
        if (this.pc === 0x0048 && !endJump) {
            endJump = {
                seconds: frames / sampleRate,
                opcode: this.read(this.pc),
                target: this.read(this.pc + 1) | (this.read(this.pc + 2) << 8),
                irqCount: processor.machine.counters.irq,
                globalBar: this.ram[0x20],
                registerWrites: this.sid.registerWrites
            };
            endWrites = this.sid.registerWrites;
            endIrqs = processor.machine.counters.irq;
        }
        return originalBegin.call(this);
    };

    const totalFrames = Math.ceil(seconds * sampleRate);
    let sumSquare = 0, peak = 0, nonFinite = 0;
    let postEndSumSquare = 0, postEndPeak = 0, postEndFrames = 0;
    while (frames < totalFrames) {
        const left = new Float32Array(128);
        const right = new Float32Array(128);
        processor.process([], [[left, right]]);
        for (let index = 0; index < 128 && frames < totalFrames; index++, frames++) {
            const sample = left[index];
            if (!Number.isFinite(sample) || !Number.isFinite(right[index])) nonFinite++;
            sumSquare += sample * sample;
            peak = Math.max(peak, Math.abs(sample), Math.abs(right[index]));
            if (endJump) {
                postEndSumSquare += sample * sample;
                postEndPeak = Math.max(postEndPeak, Math.abs(sample));
                postEndFrames++;
            }
        }
    }
    if (endJump) {
        writesAfterEnd = sid.registerWrites - endWrites;
        irqsAfterEnd = processor.machine.counters.irq - endIrqs;
    }
    return {
        path: relative.replace(/^tracks\/c64\//, ''),
        tuneSha256: sha256(loaded.bytes),
        seconds,
        frames,
        rms: Math.sqrt(sumSquare / totalFrames),
        peak,
        nonFinite,
        irqCount: processor.machine.counters.irq,
        nmiCount: processor.machine.counters.nmi,
        registerWrites: sid.registerWrites,
        d418Writes: [...d418Histogram.values()].reduce((sum, count) => sum + count, 0),
        d418Histogram: Object.fromEntries([...d418Histogram].sort((a, b) => a[0] - b[0])),
        distinctPitches: pitches.size,
        pitchEventSha256: pitchHash.digest('hex'),
        finalPc: cpu.pc,
        finalGlobalBar: cpu.ram[0x20],
        endJump,
        afterEnd: endJump ? {
            seconds: postEndFrames / sampleRate,
            rms: Math.sqrt(postEndSumSquare / postEndFrames),
            peak: postEndPeak,
            irqCount: irqsAfterEnd,
            registerWrites: writesAfterEnd
        } : null
    };
}

const fanta = render('tracks/c64/demoscene/fanta-in-space.sid', 12);
fanta.checks = {
    finite: fanta.nonFinite === 0,
    audible: fanta.rms > 1e-5 && fanta.peak > 1e-4,
    sustainedNmiActivity: fanta.nmiCount > 1000,
    sustainedSidActivity: fanta.registerWrites > 10000,
    digitalVolumeActivity: fanta.d418Writes > 100 && Object.keys(fanta.d418Histogram).length >= 2
};
fanta.passed = Object.values(fanta.checks).every(Boolean);
console.log(`Fanta in Space: ${fanta.passed ? 'PASS' : 'FAIL'} RMS=${fanta.rms} NMIs=${fanta.nmiCount}`);

const mind = render('tracks/c64/demoscene/a-mind-is-born.sid', 142);
mind.checks = {
    finite: mind.nonFinite === 0,
    audible: mind.rms > 1e-5 && mind.peak > 1e-4,
    allIrqBarsCompleted: mind.irqCount === 8177 && mind.finalGlobalBar === 0x40,
    evolvingMelody: mind.distinctPitches > 100,
    sidechainDucking: mind.d418Histogram[31] === 8048 && mind.d418Histogram[109] === 128,
    deliberateTerminalLoop: mind.endJump?.opcode === 0x4C && mind.endJump?.target === 0x0048 &&
        mind.endJump.seconds < 136.527 && mind.finalPc === 0x0048,
    silentTuneStateAfterEnd: mind.endJump?.registerWrites === 204777 && mind.d418Histogram[64] === 1 &&
        mind.afterEnd?.irqCount === 0 && mind.afterEnd?.registerWrites === 0
};
mind.passed = Object.values(mind.checks).every(Boolean);
console.log(`A Mind Is Born: ${mind.passed ? 'PASS' : 'FAIL'} IRQs=${mind.irqCount} end=${mind.endJump?.seconds}`);

const report = {
    format: 'chiptunes-fantasy-c64-wave2-stress-v1',
    referenceStatus: 'Production-worklet regression measurements; no hardware-reference or browser-dropout claim.',
    sampleRate,
    calibrationRandomValue: 0.5,
    workletSha256: sha256(source('js/worklets/c64/sid-exact.js')),
    cpuSha256: sha256(source('js/worklets/lib/cpu6502.js')),
    tracks: [fanta, mind]
};
report.passed = fanta.passed && mind.passed;
const filename = path.resolve(root, args.get('report') || 'doc/verification/c64/curation-wave2-stress.json');
mkdirSync(path.dirname(filename), { recursive: true });
writeFileSync(filename, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, fanta: fanta.checks, mind: mind.checks }, null, 2));
if (!report.passed) process.exitCode = 1;
