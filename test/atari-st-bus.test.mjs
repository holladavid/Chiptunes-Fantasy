// Der kleine Atari ST hinter den SNDH-Stücken: MFP68901, Bus, Wartetakte und die Interrupts des 68000.

import test from 'node:test';
import assert from 'node:assert/strict';
import { M68000 } from '../js/worklets/lib/m68k.js';
import {
    MFP68901, MFP_TIMER_A, MFP_TIMER_B, MFP_TIMER_C, MFP_TIMER_D,
} from '../js/worklets/lib/mfp68901.js';
import { AtariStBus } from '../js/worklets/lib/atari-st-bus.js';

const TIMER_CHANNELS = [13, 8, 5, 4];
const u = value => value >>> 0;

function enable(mfp, ...channels) {
    for (const channel of channels) {
        const enablePort = channel >= 8 ? 0x07 : 0x09;
        const maskPort = channel >= 8 ? 0x13 : 0x15;
        const bit = 1 << (channel & 7);
        mfp.write8(enablePort, mfp.read8(enablePort) | bit);
        mfp.write8(maskPort, mfp.read8(maskPort) | bit);
    }
}

function startDelayTimer(mfp, timer, data, predivide = 1) {
    mfp.write8(0x17, (mfp.read8(0x17) & 0x08) | 0x40);
    enable(mfp, TIMER_CHANNELS[timer]);
    mfp.write8(0x1F + timer * 2, data);
    if (timer < 2) mfp.write8(0x19 + timer * 2, predivide);
    else mfp.write8(0x1D, timer === 2 ? predivide << 4 : predivide);
}

function rawCpu(words, base = 0x1000) {
    const cpu = new M68000(0x10000);
    cpu.a[7] = 0x8000;
    words.forEach((word, index) => {
        cpu.mem[base + index * 2] = word >>> 8;
        cpu.mem[base + index * 2 + 1] = word & 0xFF;
    });
    cpu.pc = base;
    return cpu;
}

function rawVector(cpu, vector, handler) {
    const address = vector * 4;
    cpu.mem[address] = handler >>> 24;
    cpu.mem[address + 1] = handler >>> 16;
    cpu.mem[address + 2] = handler >>> 8;
    cpu.mem[address + 3] = handler;
}

function busWords(bus, address, words) {
    const bytes = new Uint8Array(words.length * 2);
    words.forEach((word, index) => { bytes[index * 2] = word >>> 8; bytes[index * 2 + 1] = word & 0xFF; });
    bus.load(address, bytes);
}

test('MFP: TOS-Timer-C-Vorgabe erzeugt exakt 200 Hz über Vektor $45', () => {
    const mfp = new MFP68901();
    assert.equal(mfp.read8(0x01) & 0x80, 0x80);       // Monochrom-Detect ist standardmäßig high
    mfp.configureTosTimerC();
    assert.equal(mfp.read8(0x17), 0x40);
    assert.equal(mfp.read8(0x1D), 0x50);
    assert.equal(mfp.counter[MFP_TIMER_C], 192);
    mfp.advance(12287);                               // 64 * 192 MFP-Takte pro Periode
    assert.equal(mfp.counter[MFP_TIMER_C], 1);
    assert.equal(mfp.getInterruptVector(), -1);
    mfp.advance(1);
    assert.equal(mfp.counter[MFP_TIMER_C], 192);
    assert.equal(mfp.getInterruptVector(), 0x45);
    assert.equal(mfp.acknowledge(), 0x45);
    assert.equal(mfp.getInterruptVector(), -1);
});

test('MFP: Delay-Prescaler behält Resttakte und Timerdaten sind live lesbar', () => {
    const mfp = new MFP68901();
    startDelayTimer(mfp, MFP_TIMER_A, 2, 3);          // Teilung 16
    mfp.advance(15);
    assert.equal(mfp.counter[MFP_TIMER_A], 2);
    mfp.advance(1);
    assert.equal(mfp.counter[MFP_TIMER_A], 1);
    assert.equal(mfp.read8(0x1F), 1);
    mfp.advance(16);
    assert.equal(mfp.counter[MFP_TIMER_A], 2);
    assert.equal(mfp.getInterruptVector(), 0x4D);
});

test('MFP: Timerdaten 0 bedeuten 256 Zählungen', () => {
    const mfp = new MFP68901();
    startDelayTimer(mfp, MFP_TIMER_B, 0, 1);          // Teilung 4
    mfp.advance(4 * 255);
    assert.equal(mfp.counter[MFP_TIMER_B], 1);
    assert.equal(mfp.getInterruptVector(), -1);
    mfp.advance(4);
    assert.equal(mfp.counter[MFP_TIMER_B], 256);
    assert.equal(mfp.read8(0x21), 0);
    assert.equal(mfp.timeouts[MFP_TIMER_B], 1);
    assert.equal(mfp.getInterruptVector(), 0x48);
});

test('MFP: Stoppen verwirft Prescalerreste und Nachladen startet deterministisch', () => {
    const mfp = new MFP68901();
    startDelayTimer(mfp, MFP_TIMER_A, 2, 1);
    mfp.advance(3);
    mfp.write8(0x19, 0);
    mfp.write8(0x1F, 2);
    mfp.advance(100);
    assert.equal(mfp.counter[MFP_TIMER_A], 2);
    mfp.write8(0x19, 1);
    mfp.advance(4);
    assert.equal(mfp.counter[MFP_TIMER_A], 1);
    assert.equal(mfp.getInterruptVector(), -1);
});

test('MFP: ein großer Zeitschritt zählt mehrere Überläufe ohne Tick-Schleife', () => {
    const mfp = new MFP68901();
    startDelayTimer(mfp, MFP_TIMER_D, 2, 1);
    mfp.advance(28);                                  // sieben Zählungen: drei Timeouts, Rest 1
    assert.equal(mfp.timeouts[MFP_TIMER_D], 3);
    assert.equal(mfp.counter[MFP_TIMER_D], 1);
    assert.equal(mfp.output[MFP_TIMER_D], 1);
    assert.equal(mfp.getInterruptVector(), 0x44);
});

test('MFP: Timer A und B zählen externe Ereignisse nur im Event-Modus', () => {
    const mfp = new MFP68901();
    mfp.write8(0x17, 0x40);
    for (const timer of [MFP_TIMER_A, MFP_TIMER_B]) {
        const controlPort = timer === MFP_TIMER_A ? 0x19 : 0x1B;
        enable(mfp, TIMER_CHANNELS[timer]);
        mfp.write8(0x1F + timer * 2, 2);
        mfp.write8(controlPort, 8);
        mfp.pulse(timer);
        assert.equal(mfp.counter[timer], 1);
        assert.equal(mfp.getInterruptVector(), -1);
        mfp.pulse(timer);
        assert.equal(mfp.getInterruptVector(), timer === MFP_TIMER_A ? 0x4D : 0x48);
        assert.equal(mfp.acknowledge(), timer === MFP_TIMER_A ? 0x4D : 0x48);
        mfp.write8(controlPort, 0);
        const stopped = mfp.counter[timer];
        mfp.pulse(timer);
        assert.equal(mfp.counter[timer], stopped);
    }
});

test('MFP: Pending-Bits löschen nur mit Null; Maskierung und Enable bleiben getrennt', () => {
    const mfp = new MFP68901();
    startDelayTimer(mfp, MFP_TIMER_A, 1, 1);
    mfp.write8(0x13, mfp.read8(0x13) & ~0x20);
    mfp.advance(4);
    assert.equal(mfp.read8(0x0B) & 0x20, 0x20);       // maskiert, aber pending
    assert.equal(mfp.getInterruptVector(), -1);
    mfp.write8(0x0B, 0xFF);                           // Einsen verändern nichts
    assert.equal(mfp.read8(0x0B) & 0x20, 0x20);
    mfp.write8(0x13, mfp.read8(0x13) | 0x20);
    assert.equal(mfp.getInterruptVector(), 0x4D);
    mfp.write8(0x0B, 0xDF);                           // nur Timer-A-Pending wird gelöscht
    assert.equal(mfp.read8(0x0B) & 0x20, 0);
    mfp.advance(4);
    mfp.write8(0x07, mfp.read8(0x07) & ~0x20);        // Disable löscht Pending sofort
    assert.equal(mfp.read8(0x0B) & 0x20, 0);
    assert.equal(mfp.getInterruptVector(), -1);
});

test('MFP: Kanalpriorität und automatischer End-of-Interrupt', () => {
    const mfp = new MFP68901();
    mfp.write8(0x17, 0x40);
    enable(mfp, 15, 13, 8, 5, 4);
    for (const channel of [4, 5, 8, 13, 15]) mfp.assertInterrupt(channel);
    for (const vector of [0x4F, 0x4D, 0x48, 0x45, 0x44]) {
        assert.equal(mfp.getInterruptVector(), vector);
        assert.equal(mfp.acknowledge(), vector);
        assert.equal(mfp.read8(0x0F) | mfp.read8(0x11), 0);
    }
    assert.equal(mfp.getInterruptVector(), -1);
});

test('MFP: Software-EOI sperrt niedrigere Kanäle bis zum ISR-Löschen', () => {
    const mfp = new MFP68901();
    mfp.write8(0x17, 0x48);
    enable(mfp, 13, 5);
    mfp.assertInterrupt(13);
    mfp.assertInterrupt(5);
    assert.equal(mfp.acknowledge(), 0x4D);
    assert.equal(mfp.read8(0x0F) & 0x20, 0x20);
    assert.equal(mfp.getInterruptVector(), -1);       // Timer C ist niedriger als Timer A
    mfp.write8(0x0F, 0xDF);
    assert.equal(mfp.acknowledge(), 0x45);
    assert.equal(mfp.read8(0x11) & 0x20, 0x20);
    mfp.write8(0x17, 0x40);                           // Rückkehr zu automatischem EOI
    assert.equal(mfp.read8(0x0F) | mfp.read8(0x11), 0);
});

test('MFP: ungültige Zeitschritte und Timer werden kontrolliert abgelehnt', () => {
    const mfp = new MFP68901();
    assert.throws(() => mfp.advance(-1), RangeError);
    assert.throws(() => mfp.advance(0.5), RangeError);
    assert.throws(() => mfp.pulse(4), RangeError);
    assert.throws(() => mfp.assertInterrupt(16), RangeError);
});

function putRaw(cpu, address, words) {
    words.forEach((word, index) => {
        cpu.mem[address + index * 2] = word >>> 8;
        cpu.mem[address + index * 2 + 1] = word & 0xFF;
    });
}

test('68000: Interruptmaske, Autovektor, Exceptionframe und RTE', () => {
    const cpu = rawCpu([0x4E71, 0x4E71, 0x4E75]);
    putRaw(cpu, 0x2000, [0x7001, 0x4E73]);            // MOVEQ #1,D0 ; RTE
    rawVector(cpu, 30, 0x2000);                       // Level-6-Autovektor
    const supervisorSp = cpu.a[7];
    cpu.sr = 0x0600;                                  // User-Modus: A7 ist jetzt der USP
    cpu.requestInterrupt(6);
    cpu.step();
    assert.equal(cpu.pc, 0x1002);                     // maskiert: NOP läuft normal
    assert.equal(cpu.pendingInterruptLevel, 6);

    cpu.sr = 0x8500;                                  // Trace + Maske 5 im alten SR
    const userSp = cpu.a[7];
    cpu.step();                                       // Exceptioneintritt vor nächstem Opcode
    assert.equal(cpu.pc, 0x2000);
    // Seit v1.7.2 wie echte 68000: der Frame liegt auf dem Supervisor-Stack, der USP bleibt unberührt.
    assert.equal(cpu.a[7], supervisorSp - 6);
    assert.equal(cpu.usp, userSp);
    assert.equal(cpu.read(cpu.a[7] + 2, 2), 0x1002); // vollständiger PC
    assert.equal(cpu.read(cpu.a[7], 1), 0x8500);     // SR liegt über dem PC
    assert.equal(cpu.sr & 0xA700, 0x2600);            // Supervisor, Trace aus, Maske 6
    assert.equal(cpu.pendingInterruptLevel, 0);
    cpu.step();
    assert.equal(cpu.d[0], 1);
    cpu.step();                                       // RTE
    assert.equal(cpu.pc, 0x1002);
    assert.equal(cpu.a[7], userSp);                   // RTE stellt SR und damit den User-Stack wieder her
    assert.equal(cpu.sr, 0x8500);
});

test('68000: höchster Interrupt gewinnt; niedrigere Anforderung bleibt erhalten', () => {
    const cpu = rawCpu([0x4E71]);
    rawVector(cpu, 0x45, 0x2000);
    rawVector(cpu, 0x44, 0x2100);
    const acknowledgements = [];
    cpu.onInterruptAcknowledge = (level, vector) => { acknowledgements.push([level, vector]); return vector; };
    cpu.requestInterrupt(4, 0x44);
    cpu.requestInterrupt(6, 0x45);
    cpu.step();
    assert.equal(cpu.pc, 0x2000);
    assert.deepEqual(acknowledgements, [[6, 0x45]]);
    assert.equal(cpu.pendingInterruptLevel, 4);
    cpu.clearInterrupt(4);
    assert.equal(cpu.pendingInterruptLevel, 0);
    assert.throws(() => cpu.requestInterrupt(0), RangeError);
    assert.throws(() => cpu.requestInterrupt(8), RangeError);
    assert.throws(() => cpu.requestInterrupt(6, 256), RangeError);
});

test('68000: STOP wartet auf einen zulässigen Interrupt und setzt danach fort', () => {
    const cpu = rawCpu([0x4E72, 0x2000, 0x7001, 0x4E75]);
    putRaw(cpu, 0x2000, [0x7202, 0x4E73]);            // MOVEQ #2,D1 ; RTE
    rawVector(cpu, 27, 0x2000);                       // Level-3-Autovektor
    cpu.step();
    assert.equal(cpu.stopped, true);
    assert.equal(cpu.pc, 0x1004);
    cpu.step();
    assert.equal(cpu.pc, 0x1004);
    assert.throws(() => cpu.call(0x1000), /gestoppt/);
    cpu.requestInterrupt(3);
    cpu.step();
    assert.equal(cpu.stopped, false);
    assert.equal(cpu.pc, 0x2000);
    assert.equal(cpu.read(cpu.a[7] + 2, 2), 0x1004);
    cpu.step();
    cpu.step();
    assert.equal(cpu.pc, 0x1004);
    assert.equal(cpu.d[1], 2);
    cpu.step();
    assert.equal(cpu.d[0], 1);
});

test('68000: STOP mit Maske 7 wird nur durch NMI-Level 7 geweckt', () => {
    const cpu = rawCpu([0x4E72, 0x2700, 0x4E71]);
    rawVector(cpu, 30, 0x2000);
    rawVector(cpu, 31, 0x2100);
    cpu.step();
    cpu.requestInterrupt(6);
    cpu.step();
    assert.equal(cpu.stopped, true);
    assert.equal(cpu.pc, 0x1004);
    cpu.requestInterrupt(7);
    cpu.step();
    assert.equal(cpu.stopped, false);
    assert.equal(cpu.pc, 0x2100);
    assert.equal(cpu.pendingInterruptLevel, 6);       // maskierter Level 6 bleibt pending
});

test('68000: TRAP nutzt Vektor 32+n oder einen ausdrücklichen Interceptor', () => {
    const cpu = rawCpu([0x4E41, 0x4E71, 0x4E75]);
    putRaw(cpu, 0x2000, [0x7007, 0x4E73]);
    rawVector(cpu, 33, 0x2000);
    const sp = cpu.a[7];
    cpu.step();
    assert.equal(cpu.pc, 0x2000);
    assert.equal(cpu.a[7], sp - 6);
    assert.equal(cpu.read(cpu.a[7] + 2, 2), 0x1002);
    cpu.step();
    cpu.step();
    assert.equal(cpu.pc, 0x1002);
    assert.equal(cpu.d[0], 7);

    const traps = [];
    cpu.onTrap = number => { traps.push(number); return true; };
    cpu.pc = 0x1000;
    cpu.step();
    assert.deepEqual(traps, [1]);
    assert.equal(cpu.pc, 0x1002);
    assert.equal(cpu.a[7], sp);
});

test('68000: TRAPV löst nur bei gesetztem Overflow aus', () => {
    const cpu = rawCpu([0x4E76, 0x4E71]);
    rawVector(cpu, 7, 0x2000);
    putRaw(cpu, 0x2000, [0x4E73]);
    cpu.v = 0;
    cpu.step();
    assert.equal(cpu.pc, 0x1002);
    cpu.pc = 0x1000;
    cpu.v = 1;
    cpu.step();
    assert.equal(cpu.pc, 0x2000);
    cpu.step();
    assert.equal(cpu.pc, 0x1002);
});

test('68000: USP-Moves und RESET über Peripherie-Callback', () => {
    const cpu = rawCpu([0x4E60, 0x4E69, 0x4E70, 0x4E75]);
    let resets = 0;
    cpu.onReset = () => resets++;
    cpu.a[0] = 0x12345678;
    cpu.d[0] = 99;
    const sp = cpu.a[7];
    cpu.step();                                       // MOVE A0,USP
    assert.equal(u(cpu.usp), 0x12345678);
    cpu.a[0] = 0;
    cpu.step();                                       // MOVE USP,A1
    assert.equal(u(cpu.a[1]), 0x12345678);
    cpu.step();                                       // RESET
    assert.equal(resets, 1);
    assert.equal(cpu.d[0], 99);                       // kein Register-Reset durch RESET
    assert.equal(cpu.a[7], sp);
    assert.equal(cpu.pc, 0x1006);
});

test('ST-Bus: 24-Bit-RAM ist big-endian; YM2149-Ports und Mirrors werden decodiert', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.write(0x100, 2, 0x12345678);
    assert.deepEqual(Array.from(bus.ram.slice(0x100, 0x104)), [0x12, 0x34, 0x56, 0x78]);
    assert.equal(bus.read(0x100, 2), 0x12345678);
    assert.equal(bus.read(0x101, 1), 0x3456);
    bus.writeByte(0x1000001, 0xAA);                  // 24-Bit-Wrap auf Adresse 1
    assert.equal(bus.ram[1], 0xAA);

    bus.writeByte(0xFF8800, 0);
    bus.writeByte(0xFF8802, 0xA5);
    assert.equal(bus.ymRegisters[0], 0xA5);
    assert.equal(bus.readByte(0xFF8800), 0xA5);
    assert.equal(bus.readByte(0xFF8802), 0xFF);      // Datenport ist schreiborientiert
    bus.writeByte(0xFF8880, 0);                      // Registerselect-Mirror
    bus.writeByte(0xFF8882, 0x5A);                   // Registerdaten-Mirror
    assert.equal(bus.ymRegisters[0], 0x5A);
    assert.equal(bus.readByte(0xFF8880), 0x5A);
    assert.equal(bus.readByte(0xFA0000), 0xFF);      // ungemappter Bus floatet high
});

test('ST-Bus: Mehrbyte-Schreibzugriffe laufen big-endian mit sichtbarer Portreihenfolge', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    const writes = [];
    const writeByte = bus.writeByte.bind(bus);
    bus.writeByte = (address, value) => {
        writes.push([address, value & 0xFF]);
        writeByte(address, value);
    };

    bus.write(0xFF8800, 2, 0x01000500);
    assert.deepEqual(writes, [
        [0xFF8800, 0x01],                         // zuerst YM-Register 1 wählen
        [0xFF8801, 0x00],
        [0xFF8802, 0x05],                         // danach dessen Datenport schreiben
        [0xFF8803, 0x00],
    ]);
    assert.equal(bus.ymSelected, 1);
    assert.equal(bus.ymRegisters[0], 0);
    assert.equal(bus.ymRegisters[1], 5);

    writes.length = 0;
    bus.write(0xFFFA16, 1, 0x0040);
    assert.deepEqual(writes, [[0xFFFA16, 0x00], [0xFFFA17, 0x40]]);
    assert.equal(bus.readByte(0xFFFA17), 0x40);
});

test('ST-Bus: MFP-Wortzugriff, Videozustand und PAL/NTSC-VBL-Periode', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.write(0xFFFA16, 1, 0x0040);                  // Highbyte auf geradem Port ignoriert
    assert.equal(bus.readByte(0xFFFA17), 0x40);
    bus.writeByte(0xFFFA16, 0xFF);
    assert.equal(bus.readByte(0xFFFA17), 0x40);

    bus.writeByte(0xFF8201, 0x12);
    bus.writeByte(0xFF8203, 0x34);
    bus.writeByte(0xFF8209, 0x56);
    assert.equal(bus.videoAddress, 0x123456);
    assert.equal(bus.readByte(0xFF8205), 0x12);
    assert.equal(bus.readByte(0xFF8207), 0x34);
    assert.equal(bus.readByte(0xFF8209), 0x56);
    bus.writeByte(0xFF8260, 2);
    assert.equal(bus.readByte(0xFF8260), 2);
    assert.equal(bus.vblPeriod, 313 * 512);
    bus.writeByte(0xFF820A, 0);
    assert.equal(bus.region, 'NTSC');
    assert.equal(bus.vblPeriod, 263 * 512);
    bus.writeByte(0xFF820A, 2);
    assert.equal(bus.region, 'PAL');
});

test('ST-Bus: 68000-Maschinencode erreicht YM2149 über die allgemeinen Bus-Hooks', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    busWords(bus, 0x1000, [
        0x13FC, 0x0000, 0x00FF, 0x8800,              // MOVE.B #0,$FF8800
        0x13FC, 0x00A5, 0x00FF, 0x8802,              // MOVE.B #$A5,$FF8802
        0x1039, 0x00FF, 0x8800,                      // MOVE.B $FF8800,D0
        0x4E75,
    ]);
    bus.cpu.a[7] = 0x8000;
    bus.cpu.call(0x1000);
    assert.equal(bus.ymRegisters[0], 0xA5);
    assert.equal(bus.cpu.d[0] & 0xFF, 0xA5);
    assert.equal(bus.cpu.a[7], 0x8000);
});

test('ST-Bus: CPU und MFP laufen mit ihren eigenen Quarzen, ohne dass sich Reste verlieren', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    const second = 8021247;
    bus.advanceCpuTime(second);
    assert.equal(bus.mfp.timeouts[MFP_TIMER_C], 200, '200 Hz genau, auch wenn der 68000 nicht mit 8 MHz läuft');
    assert.equal(bus.mfp.counter[MFP_TIMER_C], 192);
    assert.equal(bus.mfpRemainder, 0);

    const split = new AtariStBus({ ramSize: 0x10000 });
    for (let left = second, i = 0; left > 0; i++) {
        const clocks = Math.min(left, 1 + i * 7 % 300);
        split.advanceCpuTime(clocks);
        left -= clocks;
    }
    assert.equal(split.mfp.timeouts[MFP_TIMER_C], 200);
    assert.equal(split.mfp.prescaler[MFP_TIMER_C], 0);
    assert.equal(split.mfpRemainder, 0);
});

test('ST-Bus: clocksToNextEvent nennt den Takt, an dem der nächste Interrupt frühestens kommt', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    for (let event = 0; event < 20; event++) {
        const before = bus.mfp.timeouts[MFP_TIMER_C] + bus.vblCount;
        const clocks = bus.clocksToNextEvent();
        bus.advanceCpuTime(clocks - 1);
        assert.equal(bus.mfp.timeouts[MFP_TIMER_C] + bus.vblCount, before, `Ereignis ${event} kam zu früh`);
        bus.advanceCpuTime(1);
        assert.equal(bus.mfp.timeouts[MFP_TIMER_C] + bus.vblCount, before + 1);
    }
});

test('ST-Bus: Soundchip und MFP lassen den 68000 warten, der Soundchip einmal je Befehl', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    const waits = (address, size) => {
        bus.waitClocks = 0;
        bus.hasYmWait = false;
        bus.write(address, size, 0);
        return bus.waitClocks;
    };
    assert.equal(waits(0x1000, 2), 0);
    assert.equal(waits(0xFF8800, 0), 4);
    assert.equal(waits(0xFF8800, 2), 4);
    assert.equal(waits(0xFFFA1F, 0), 4);
});

test('ST-Bus: Timer B zählt im Event-Modus 200 Display-Enable-Flanken pro PAL-Bild', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.mfp.write8(0x17, 0x40);
    enable(bus.mfp, 8);
    bus.mfp.write8(0x21, 200);
    bus.mfp.write8(0x1B, 8);
    assert.equal(bus.displayEnableEdges(0), 0);
    assert.equal(bus.displayEnableEdges(bus.vblPeriod), 200);

    bus.advanceCpuTime(bus.vblPeriod);
    assert.equal(bus.vblCount, 1);
    assert.equal(bus.mfp.timeouts[MFP_TIMER_B], 1);
    assert.equal(bus.mfp.counter[MFP_TIMER_B], 200);
    bus.advanceCpuTime(bus.vblPeriod);
    assert.equal(bus.vblCount, 2);
    assert.equal(bus.mfp.timeouts[MFP_TIMER_B], 2);

    bus.mfp.write8(0x1B, 0);
    bus.advanceCpuTime(bus.vblPeriod);
    assert.equal(bus.mfp.timeouts[MFP_TIMER_B], 2, 'Delay/Stop darf keine Display-Enable-Pulse erzeugen');
});

test('ST-Bus: MFP-Registerzugriffe führen die CPU-Interruptleitung sofort nach', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.advanceCpuTime(40107);
    assert.equal(bus.cpu.pendingInterruptLevel, 6);
    bus.writeByte(0xFFFA15, bus.readByte(0xFFFA15) & ~0x20);
    assert.equal(bus.cpu.pendingInterruptLevel, 0);
    assert.equal(bus.mfp.read8(0x0D) & 0x20, 0x20); // maskiert bleibt pending
    bus.writeByte(0xFFFA15, bus.readByte(0xFFFA15) | 0x20);
    assert.equal(bus.cpu.pendingInterruptLevel, 6);
    bus.writeByte(0xFFFA0D, 0xDF);
    assert.equal(bus.cpu.pendingInterruptLevel, 0);
    assert.equal(bus.mfp.read8(0x0D) & 0x20, 0);
});

test('ST-Bus: Ein PAL-Bild dauert 313 Zeilen zu 512 CPU-Takten', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.mfp.write8(0x09, bus.mfp.read8(0x09) & ~0x20); // Timer C für diesen VBL-Einzeltest aus
    bus.advanceCpuTime(313 * 512 - 1);
    assert.equal(bus.vblCount, 0);
    assert.equal(bus.verticalBlankPending, false);
    bus.advanceCpuTime(1);
    assert.equal(bus.vblCount, 1);
    assert.equal(bus.vblPhase, 0);
    assert.equal(bus.verticalBlankPending, true);
    assert.equal(bus.cpu.pendingInterruptLevel, 4);
});

test('ST-Bus: MFP-Level 6 wird vor VBL-Level 4 bedient; beide Handler kehren per RTE zurück', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.write(0x45 * 4, 2, 0x2000);                  // Timer-C-Vektor $45 bei $114
    bus.write(28 * 4, 2, 0x2100);                    // VBL-Autovektor 28 bei $70
    busWords(bus, 0x1000, [0x4E71]);
    busWords(bus, 0x2000, [0x7001, 0x4E73]);         // MFP: MOVEQ #1,D0 ; RTE
    busWords(bus, 0x2100, [0x7202, 0x4E73]);         // VBL: MOVEQ #2,D1 ; RTE
    bus.cpu.pc = 0x1000;
    bus.cpu.a[7] = 0x8000;                           // Supervisor-Stack für die Exception-Frames
    bus.cpu.sr = 0;                                  // User-Modus: A7 wird zum USP
    bus.cpu.a[7] = 0x6000;                           // der User-Stack bleibt von den Handlern unberührt

    bus.pulseVbl();
    bus.advanceCpuTime(40107);                        // ein Timer-C-Timeout, keine zusätzliche VBL
    assert.equal(bus.mfp.getInterruptVector(), 0x45);
    bus.cpu.step();
    assert.equal(bus.cpu.pc, 0x2000);
    assert.equal(bus.cpu.sr & 0x2700, 0x2600);
    assert.equal(bus.mfp.read8(0x0D) & 0x20, 0);     // IACK löscht Timer-C-Pending
    assert.equal(bus.verticalBlankPending, true);
    bus.cpu.step();
    bus.cpu.step();
    assert.equal(bus.cpu.d[0], 1);
    assert.equal(bus.cpu.pc, 0x1000);
    assert.equal(bus.cpu.sr, 0);

    bus.cpu.step();                                  // zurückgehaltener VBL folgt jetzt
    assert.equal(bus.cpu.pc, 0x2100);
    assert.equal(bus.cpu.sr & 0x2700, 0x2400);
    assert.equal(bus.verticalBlankPending, false);
    bus.cpu.step();
    bus.cpu.step();
    assert.equal(bus.cpu.d[1], 2);
    assert.equal(bus.cpu.pc, 0x1000);
    assert.equal(bus.cpu.sr, 0);
    assert.equal(bus.cpu.a[7], 0x6000);
    assert.equal(bus.cpu.usp, 0x8000);               // Supervisor-Stack nach beiden RTE wieder auf Anfang
});

test('ST-Bus: 68000 RESET setzt Peripherie zurück, aber nicht das RAM', () => {
    const bus = new AtariStBus({ ramSize: 0x10000 });
    bus.ymRegisters[3] = 0x55;
    bus.mfp.write8(0x17, 0x48);
    busWords(bus, 0x1000, [0x4E70, 0x4E71]);
    bus.cpu.pc = 0x1000;
    bus.cpu.step();
    assert.equal(bus.ymRegisters[3], 0);
    assert.equal(bus.mfp.read8(0x17), 0);
    assert.equal(bus.cpu.pc, 0x1002);
    assert.equal(bus.read(0x1000, 1), 0x4E70);
});
