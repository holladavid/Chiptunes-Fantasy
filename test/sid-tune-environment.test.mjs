import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

let Processor;
globalThis.sampleRate = 44100;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {}, onmessage: null }; } };
globalThis.registerProcessor = (_name, processorClass) => { Processor = processorClass; };
await import('../js/worklets/c64/sid-exact.js');

const file = fs.readFileSync(new URL('../tracks/c64/games/wizball.sid', import.meta.url));
const dataOffset = file.readUInt16BE(6);
let loadAddress = file.readUInt16BE(8);
let code = file.subarray(dataOffset);
if (!loadAddress) { loadAddress = code.readUInt16LE(0); code = code.subarray(2); }

// Zählt die Holzblock-Noten (Stimme 2, Dreieck + Gate) des Highscore-Stücks, deren
// Hüllkurve tatsächlich ansteigt.
function woodBlocks({ environment, seconds = 6 }) {
    const processor = new Processor();
    processor.port.onmessage({ data: {
        isSidFile: true, c64Code: new Uint8Array(code), loadAddress,
        initAddress: file.readUInt16BE(10), playAddress: file.readUInt16BE(12), speed: file.readUInt32BE(18),
        isRsid: false, clockSystem: 'PAL', startSong: 7, length: 1e9,
    } });
    if (!environment) processor.cpu.sidWriteHook = null;
    const notes = [];
    let current = null, gate = 0, cycle = 0;
    const sid = processor.sid;
    const writeReg = sid.writeReg.bind(sid), clock = sid.clock.bind(sid);
    sid.writeReg = (register, value) => {
        if (register === 11) {
            const gateOn = value & 1;
            if (gateOn && !gate && value === 0x11) { current = { at: cycle, peak: 0 }; notes.push(current); }
            gate = gateOn;
        }
        writeReg(register, value);
    };
    sid.clock = () => {
        clock();
        if (current && cycle - current.at < 30000) current.peak = Math.max(current.peak, sid.voices[1].envelope_counter);
        cycle++;
    };
    const out = [[new Float32Array(128), new Float32Array(128)]];
    for (let index = 0; index < seconds * 44100; index += 128) processor.process([], out);
    return { audible: notes.filter(note => note.peak >= 128).length, total: notes.length };
}

test('Wizball high score: the wood blocks are lost to the ADSR delay bug without the environment profile', () => {
    const { audible, total } = woodBlocks({ environment: false });
    assert.ok(total >= 10);
    assert.ok(audible / total <= 0.25, `${audible}/${total}`);
});

test('Wizball high score: the environment profile keeps every wood block audible', () => {
    const { audible, total } = woodBlocks({ environment: true });
    assert.ok(total >= 10);
    assert.equal(audible, total);
});
