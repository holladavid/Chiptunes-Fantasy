// Regression tests for "Step 1" (ADSR rate counter, rate table, TOD, NOP timing).
import test from 'node:test';
import assert from 'node:assert/strict';

import { CPU6502 } from '../js/worklets/lib/cpu6502.js';
import { SIDChip } from '../js/worklets/lib/sid-chip.js';
import { RATE_COUNTER_PERIOD } from '../js/worklets/lib/sid-envelope.js';

const hex = value => value.toString(16).toUpperCase().padStart(2, '0');

// ---------------------------------------------------------------- ADSR: free-running rate counter
test('GATE does not reset the rate counter: the next attack waits until it has gone all the way round (ADSR delay bug)', () => {
    const sid = new SIDChip();
    const voice = sid.voices[0];
    sid.writeReg(5, 0x90); // attack period 977
    sid.writeReg(6, 0x0F); // release period 31251: the counter free-runs far above the attack period
    for (let i = 0; i < 5000; i++) sid.clockEnvelopes();
    const before = voice.rate_counter;
    assert.ok(before > 4980);

    sid.writeReg(4, 0x01);
    let cycles = 0;
    while (voice.envelope_counter === 0 && cycles < 40000) {
        sid.clockEnvelopes();
        cycles++;
    }
    // 15 Bit, aber nur 32767 Zustände; der Schritt erscheint zwei Takte nach dem Treffer.
    assert.equal(cycles, (0x7FFF - before) + 977 + 2);
});

test('the two slowest ADSR periods match reSID (19532 / 31251 cycles)', () => {
    assert.equal(RATE_COUNTER_PERIOD[14], 19532);
    assert.equal(RATE_COUNTER_PERIOD[15], 31251);
});

// ---------------------------------------------------------------- CPU: NOP length and timing
function createCpu(program) {
    const sid = {
        regs: new Uint8Array(29),
        voices: [{ waveOut8Bit: 0, env8Bit: 0 }, { waveOut8Bit: 0, env8Bit: 0 }, { waveOut8Bit: 0, env8Bit: 0 }],
        writeReg(register, value) { this.regs[register] = value; }
    };
    const cpu = new CPU6502(sid);
    cpu.reset(0x1000, Uint8Array.from(program), 0x1000, 0);
    cpu.pc = 0x1000;
    return cpu;
}

const NOP_CASES = [
    ...[0xEA, 0x1A, 0x3A, 0x5A, 0x7A, 0xDA, 0xFA].map(op => [op, 1, 2, 'NOP implied']),
    ...[0x80, 0x82, 0x89, 0xC2, 0xE2].map(op => [op, 2, 2, 'NOP #imm']),
    ...[0x04, 0x44, 0x64].map(op => [op, 2, 3, 'NOP zp']),
    ...[0x14, 0x34, 0x54, 0x74, 0xD4, 0xF4].map(op => [op, 2, 4, 'NOP zp,X']),
    [0x0C, 3, 4, 'NOP abs'],
    ...[0x1C, 0x3C, 0x5C, 0x7C, 0xDC, 0xFC].map(op => [op, 3, 4, 'NOP abs,X'])
];

for (const [opcode, length, cycles, name] of NOP_CASES) {
    test(`${name} $${hex(opcode)} is ${length} byte(s) and ${cycles} cycles`, () => {
        const cpu = createCpu([opcode, 0x10, 0x20, 0xEA]);
        assert.equal(cpu.step(), cycles);
        assert.equal(cpu.pc, 0x1000 + length);
    });
}

test('NOP abs,X takes one extra cycle on a page crossing', () => {
    const cpu = createCpu([0x1C, 0xF0, 0x10, 0xEA]);
    cpu.x = 0xF0; // $10F0 + $F0 = $11E0
    assert.equal(cpu.step(), 5);
    assert.equal(cpu.pc, 0x1003);
});

// ---------------------------------------------------------------- CPU: CIA TOD tenths
function cyclesUntilTenths(cpu, target, limit = 400000) {
    for (let i = 1; i <= limit; i++) {
        cpu.clockHardware(1);
        if (cpu.todTenths === target) return i;
    }
    assert.fail(`tenths never reached ${target}`);
}

test('TOD tenths advance every 5th pulse in 50 Hz mode (0.1 s per tenth)', () => {
    const cpu = createCpu([0xEA]);
    cpu.cia1CtrlA |= 0x80;
    assert.equal(cyclesUntilTenths(cpu, 1), 5 * 19705);
    assert.equal(cyclesUntilTenths(cpu, 2), 5 * 19705);
});

test('TOD tenths advance every 6th pulse in 60 Hz mode (0.1 s per tenth)', () => {
    const cpu = createCpu([0xEA]);
    cpu.cia1CtrlA &= ~0x80;
    assert.equal(cyclesUntilTenths(cpu, 1), 19705 + 5 * 16421); // first pulse after the initial counter value
    assert.equal(cyclesUntilTenths(cpu, 2), 6 * 16421);
});
