// Vergleich mit dem Emulator Hatari: wie lange der 68000 im ST für einzelne Befehle braucht und wann SNDH-Stücke
// in den YM2149 schreiben. Die Zahlen stammen aus tools/reference/build-atari-fixture.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseSNDH } from '../js/parsers/sndh-parser.js';
import { AtariStBus } from '../js/worklets/lib/atari-st-bus.js';
import { CPU_CLOCKS_PER_YM_CLOCK } from '../js/worklets/lib/atari-timing.js';
import { SndhMachine } from '../js/worklets/lib/sndh-machine.js';

const reference = JSON.parse(readFileSync(new URL('./fixtures/atari-reference.json', import.meta.url), 'utf8'));
const LONGEST_INSTRUCTION = 160; // um so viel verschiebt sich der Beginn eines Interrupts höchstens
const TIMER_PHASE = 1000;        // ein zweiter Timer läuft hier und dort seit einem etwas anderen Zeitpunkt

test('every instruction takes as long as on the ST', () => {
    const { names, copies, base, code, clocks } = reference.instructions;
    const bus = new AtariStBus();
    const { cpu } = bus;
    bus.load(base, Buffer.from(code, 'base64'));
    cpu.pc = base;
    cpu.sr = 0x2700;
    cpu.a[7] = 0x3FF000;

    // Marken: Ein Schreibzugriff auf $FF8800 beginnt die Messung, einer auf $FF8802 beendet sie.
    let time = 0, isMeasuring = false, started = 0, index = 0;
    const own = new Array(names.length).fill(0);
    const write = cpu.onBusWrite;
    cpu.onBusWrite = (address, size, value) => {
        const port = address & 0xFFFFFF;
        if (size === 0 && port === 0xFF8800 && value === (index & 255) && !isMeasuring) {
            isMeasuring = true;
            started = time;
        } else if (size === 0 && port === 0xFF8802 && value === (index & 255) && isMeasuring && cpu.pc > base) {
            own[index++] = time - started;
            isMeasuring = false;
        }
        write(address, size, value);
    };
    for (let i = 0; i < 20_000 && index < names.length; i++) {
        bus.waitClocks = 0;
        bus.hasYmWait = false;
        cpu.step();
        time += ((cpu.lastCycles + 3) & ~3) + bus.waitClocks;
    }
    assert.equal(index, names.length);
    const frame = own[names.indexOf('nop')] - 4 * copies;
    const wrong = names.flatMap((name, i) => {
        // Die Marken selbst liegen je nach Befehl zwei Takte früher oder später.
        return Math.abs(own[i] - frame - clocks[i]) <= 2 ? [] : [`${name}: ${(own[i] - frame) / copies} statt ${clocks[i] / copies}`];
    });
    assert.deepEqual(wrong, []);
});

for (const [path, expected] of Object.entries(reference.tunes)) {
    test(`${path}: same register writes at the same time`, () => {
        const track = parseSNDH(new Uint8Array(readFileSync(new URL(`../tracks/atari/${path}`, import.meta.url))));
        const writes = [];
        const machine = new SndhMachine(track, {
            subtune: 1, length: 0,
            writeYm: (clock, register, value) => writes.push([clock * CPU_CLOCKS_PER_YM_CLOCK, register << 8 | value])
        });
        const atInit = writes.length;
        for (let end = 0; writes.length < atInit + expected.length && end < 20_000_000; end += 100_000) machine.runTo(end);
        const own = writes.slice(atInit, atInit + expected.length);
        assert.deepEqual(own.map(([, write]) => write), expected.map(([, write]) => write));

        // Der erste Interrupt trifft einen anderen Befehl; der mittlere Abstand bleibt als fester Versatz.
        const shifts = own.map(([clock], i) => clock - own[0][0] - expected[i][0]).sort((a, b) => a - b);
        const middle = shifts[shifts.length >> 1];
        const limit = machine.auxiliaryTimers.length > 0 ? TIMER_PHASE : LONGEST_INSTRUCTION;
        assert.ok(shifts.at(-1) - middle < limit && middle - shifts[0] < limit, `${shifts[0]} … ${shifts.at(-1)}`);
    });
}
