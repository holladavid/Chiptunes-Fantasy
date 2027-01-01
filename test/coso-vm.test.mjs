// === test/coso-vm.test.mjs ===
// Der COSO-Adapter: Registerfolge, Spulen und Wiedergabe auf echten Paula-Kanälen.
// HIPC_FIXTURES=/pfad   (Standard: <repo>/tracks/amiga)

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

import { createAmigaFixtureResolver } from './helpers/amiga-fixtures.mjs';
import { parseCoso } from '../js/parsers/hipc-parser.js';
import { CosoVirtualMachine, CHIP_BASE, SILENCE_LC } from '../js/worklets/lib/coso-vm.js';
import { CosoReplayer, REG } from '../js/worklets/lib/coso-replayer.js';
import { PaulaRig } from './helpers/paula-rig.mjs';
import { buildCoso, WAVE32, SMP0, IDLE_PATTERN } from './helpers/coso-builder.mjs';

const L1Name = 'level-1.hipc';
const L2Name = 'level-2.hipc';
const { fx } = createAmigaFixtureResolver([L1Name, L2Name]);
const L1 = fx(L1Name);
const haveL1 = existsSync(L1);

const loadMod = () => parseCoso(new Uint8Array(readFileSync(L1)), { name: 'L1' });
const skip = !haveL1;

test('Adapter lehnt Tracks im alten Parser-Format ab', () => {
    assert.throws(() => new CosoVirtualMachine({ type: 'HIPC', header: {}, samples: {} }, {}), /v1\.5-COSO-Modul/);
    assert.throws(() => new CosoVirtualMachine(null, {}), /v1\.5-COSO-Modul/);
});

test('tickCounter: Lesen liefert Fortschritt, Schreiben von 0 startet neu (SEEK)', { skip }, () => {
    const vm = new CosoVirtualMachine(loadMod(), {});
    const a = [new FakeChannel(), new FakeChannel(), new FakeChannel(), new FakeChannel()];
    vm.processTick(a);
    const first = JSON.stringify(a.map(c => c.calls));
    for (let i = 0; i < 50; i++) vm.processTick([new FakeChannel(), new FakeChannel(), new FakeChannel(), new FakeChannel()]);
    assert.equal(vm.tickCounter, 51);
    vm.tickCounter = 0;
    assert.equal(vm.tickCounter, 0);
    const b = [new FakeChannel(), new FakeChannel(), new FakeChannel(), new FakeChannel()];
    vm.processTick(b);
    assert.equal(JSON.stringify(b.map(c => c.calls)), first);                 // identisch zum allerersten Tick
});

// =========================================================
// Phase 5: Hardware-Pfad (Chip-RAM, LC/LEN-Latch)
// =========================================================
class FakeChannel {
    constructor() { this.calls = []; this.ram = null; }
    attachRam(ram) { this.ram = ram; this.calls.push(['ATTACH']); }
    writeLC(a) { this.calls.push(['LC', a]); }
    writeLEN(w) { this.calls.push(['LEN', w]); }
    startDMA() { this.calls.push(['START']); }
    writePER(p) { this.calls.push(['PER', p]); }
    writeVOL(v) { this.calls.push(['VOL', v]); }
}
const hwChans = () => [new FakeChannel(), new FakeChannel(), new FakeChannel(), new FakeChannel()];

test('Chip-RAM: Bank liegt ab CHIP_BASE, Stille-Wort bei 0, wortweise gepolstert', { skip }, () => {
    const mod = loadMod();
    const vm = new CosoVirtualMachine(mod, {});
    assert.equal(vm.chipRam.length % 2, 0);
    assert.equal(vm.chipRam[0], 0); assert.equal(vm.chipRam[1], 0);
    assert.equal(SILENCE_LC, 0);
    for (let i = 0; i < mod.pcm.length; i += 97) assert.equal(vm.chipRam[CHIP_BASE + i], mod.pcm[i]);
});

test('Hardware-Pfad, erster Tick: Registerfolge LC/LEN -> START -> Loop-LC/LEN', { skip }, () => {
    const mod = loadMod();
    const vm = new CosoVirtualMachine(mod, {});
    const ch = hwChans();
    vm.processTick(ch);
    const lc = CHIP_BASE + mod.sampleTable[8].start;                  // Welle 8: 32 Byte, ganzer Loop
    const prime = [['ATTACH'], ['LC', SILENCE_LC], ['LEN', 1], ['START']];   // wie der Original-Player: DMA läuft auf dem Stille-Wort
    assert.deepEqual(ch[0].calls, [...prime, ['PER', 428], ['VOL', 38], ['LC', lc], ['LEN', 16], ['START'], ['LC', lc], ['LEN', 16]]);
    assert.deepEqual(ch[3].calls, [...prime, ['VOL', 0]]);            // Stimme 3 stumm, nur das Stille-Wort
});

function oneShotMod() {
    const bytes = buildCoso({
        instruments: [[0xE2, 0x00, 0x00, 0xE2, 0x02, 0x00, 0xE1], [0xE2, 0x01, 0x00, 0xE1]],
        timbres: [[1, 0, 0, 0, 0, 0x3F, 0xE1], [1, 1, 0, 0, 0, 0x3F, 0xE1]],
        monos: [[0xFE, 7, 24, 0, 0xFF], IDLE_PATTERN], divisions: [[[0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]]],
        songs: [{ start: 0, end: 0, speed: 1 }],
        samples: [SMP0, { ...SMP0, pos: 32 }, { pos: 64, len: 16, loop: 0, rep: 2 }],     // Sample 2 = One-Shot
        pcm: [...WAVE32, ...WAVE32, ...new Array(16).fill(5)]
    });
    return parseCoso(bytes, { name: 'oneshot' });
}

test('latch: One-Shot mitten in der Note -> nur LC/LEN, danach Folge-Latch auf Stille', () => {
    const mod = oneShotMod();
    const vm = new CosoVirtualMachine(mod, {}, null, { waveChange: 'latch' });
    const ch = hwChans();
    vm.processTick(ch);                                               // Tick 0: Trigger
    ch[0].calls.length = 0;
    vm.processTick(ch);                                               // Tick 1: Wechsel auf One-Shot (Sample 2)
    assert.deepEqual(ch[0].calls.filter(c => c[0] === 'START'), []);   // KEIN Neustart
    assert.deepEqual(ch[0].calls.filter(c => c[0] === 'LC' || c[0] === 'LEN'), [['LC', CHIP_BASE + 64], ['LEN', 8]]);
    ch[0].calls.length = 0;
    vm.processTick(ch);                                               // Tick 2: Folge-Latch
    assert.deepEqual(ch[0].calls.slice(0, 2), [['LC', SILENCE_LC], ['LEN', 1]]);
});

test('restart: derselbe Wechsel startet die DMA neu', () => {
    const vm = new CosoVirtualMachine(oneShotMod(), {}, null, { waveChange: 'restart' });
    const ch = hwChans();
    vm.processTick(ch); ch[0].calls.length = 0;
    vm.processTick(ch);
    assert.equal(ch[0].calls.filter(c => c[0] === 'START').length, 1);
});

test('SLIDE (E5, UNVERIFIED-Semantik): Loop-Fenster wandert per LC/LEN-Latch ohne Neustart', () => {
    const bytes = buildCoso({
        instruments: [[0xE5, 0x01, 0x00, 0x00, 0x00, 0x04, 0x00, 0x04, 0x01, 0x00, 0xE1], [0xE2, 0x00, 0x00, 0xE1]],
        timbres: [[1, 0, 0, 0, 0, 0x3F, 0xE1], [1, 1, 0, 0, 0, 0x3F, 0xE1]],
        monos: [[0xFE, 15, 24, 0, 0xFF], IDLE_PATTERN], divisions: [[[0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]]],
        songs: [{ start: 0, end: 0, speed: 1 }],
        samples: [SMP0, { pos: 32, len: 64, loop: 0, rep: 64 }],
        pcm: [...WAVE32, ...WAVE32, ...WAVE32]
    });
    const vm = new CosoVirtualMachine(parseCoso(bytes, { name: 'slide' }), {});
    const ch = hwChans();
    vm.processTick(ch);
    const lcs = [];
    for (let i = 0; i < 4; i++) {
        ch[0].calls.length = 0;
        vm.processTick(ch);
        assert.equal(ch[0].calls.some(c => c[0] === 'START'), false);
        lcs.push(ch[0].calls.find(c => c[0] === 'LC')[1]);
    }
    assert.deepEqual(lcs.map((v, i) => i ? v - lcs[i - 1] : 8), [8, 8, 8, 8]);   // 4 Words = 8 Byte pro Tick
});

test('4 s auf echten Kanälen: hörbar, gültige Register', { skip }, () => {
    const vm = new CosoVirtualMachine(structuredClone(loadMod()), {});
    const rig = new PaulaRig();
    const level = rig.render(200, channels => {
        vm.processTick(channels);
        for (const channel of channels) assert.ok(channel.period >= 113 && channel.volume >= 0 && channel.volume <= 64);
    });
    assert.ok(level > 0.05 && level < 2, `RMS ${level}`);
});

test('ZERO-ALLOCATION: processTick() allokiert nichts (braucht --expose-gc)', { skip: skip || typeof globalThis.gc !== 'function' }, () => {
    const vm = new CosoVirtualMachine(structuredClone(loadMod()), {});
    const { channels } = new PaulaRig();
    for (let i = 0; i < 3000; i++) vm.processTick(channels);
    globalThis.gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 200000; i++) vm.processTick(channels);
    globalThis.gc();
    const delta = process.memoryUsage().heapUsed - before;
    assert.ok(delta < 256 * 1024, `Heap-Zuwachs ${delta} Byte`);
});

// =========================================================
// Spulen und Position (UI: Zeitanzeige, Slider, Titelwechsel)
// =========================================================
function eightTickMod() {
    const bytes = buildCoso({
        instruments: [[0xE2, 0, 0, 0xE1]], timbres: [[1, 0, 0, 0, 0, 0x3F, 0xE1]], monos: [[0xFE, 3, 24, 0, 0xFF], IDLE_PATTERN],
        divisions: [[[0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]]],
        songs: [{ start: 0, end: 1, speed: 1 }], samples: [SMP0], pcm: WAVE32
    });
    return parseCoso(bytes, { name: 'eight' });
}

test('position: 1..N im Durchlauf, springt beim Loop auf 1; tickCounter bleibt monoton', () => {
    const vm = new CosoVirtualMachine(eightTickMod(), {});
    const ch = hwChans(), pos = [], tc = [];
    for (let i = 0; i < 10; i++) { vm.processTick(ch); pos.push(vm.position); tc.push(vm.tickCounter); }
    assert.deepEqual(pos, [1, 2, 3, 4, 5, 6, 7, 8, 1, 2]);
    assert.deepEqual(tc, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('Titelwechsel-Bedingung aus app.js (previousFrame > length-20 und Frame < 10) löst pro Durchlauf genau einmal aus', { skip }, () => {
    const mod = parseCoso(new Uint8Array(readFileSync(fx(L2Name))), { name: 'L2' });
    assert.equal(mod.length, 8000);
    const vm = new CosoVirtualMachine(mod, {}), ch = hwChans();
    let prev = 0, fired = 0, maxPos = 0;
    for (let i = 0; i < 8000 * 2 + 50; i++) {
        vm.processTick(ch);
        const frame = vm.position;
        maxPos = Math.max(maxPos, frame);
        if (prev > mod.length - 20 && frame < 10) fired++;
        prev = frame;
    }
    assert.equal(fired, 2);                                              // zwei Loop-Wraps in zwei Durchläufen
    assert.equal(maxPos, 8000);                                          // Position läuft nie über die Laufzeit hinaus
});

test('seekToTick: Position, Klemmung und Neustart-Verhalten', () => {
    const vm = new CosoVirtualMachine(eightTickMod(), {});
    const ch = hwChans();
    vm.seekToTick(5);
    assert.equal(vm.position, 5);
    vm.seekToTick(10_000);                                               // hinter das Ende -> letzter Tick
    assert.equal(vm.position, vm.songTicks - 1);
    vm.seekToTick(-7);
    assert.equal(vm.position, 0);
    vm.processTick(ch);
    assert.equal(vm.position, 1);
});

test('Nach dem Spulen: Kanäle werden neu geprimt, dann latcht das Loop-Fenster der klingenden Welle ein, ohne Neustart', { skip }, () => {
    const mod = loadMod();
    const vm = new CosoVirtualMachine(mod, {});
    const ref = new CosoReplayer(mod, { song: mod.selectedSong });
    ref.seek(4993); ref.tick();                                          // erwarteter Zustand im ersten Tick nach dem Spulen
    vm.seekToTick(4993);
    const ch = hwChans();
    vm.processTick(ch);
    let looped = 0, oneShot = 0;
    for (let v = 0; v < 4; v++) {
        const o = v * REG.STRIDE, calls = ch[v].calls, starts = calls.filter(c => c[0] === 'START').length;
        const retriggered = (ref.regs[o + REG.FLAGS] & 1) !== 0;
        assert.deepEqual(calls.slice(0, 4), [['ATTACH'], ['LC', SILENCE_LC], ['LEN', 1], ['START']], `Stimme ${v}: Priming fehlt`);
        if (!retriggered && ref.regs[o + REG.SAMPLE] >= 0 && ref.regs[o + REG.LOOP_LEN] <= 2 && ref.regs[o + REG.VOLUME] > 0) oneShot++;
        if (!retriggered) assert.equal(starts, 1, `Stimme ${v}: unerwarteter DMA-Neustart (spurious hit nach dem Spulen)`);
        if (ref.regs[o + REG.SAMPLE] >= 0 && ref.regs[o + REG.LOOP_LEN] > 2 && !retriggered) {
            looped++;
            assert.ok(calls.some(c => c[0] === 'LC' && c[1] === CHIP_BASE + ref.regs[o + REG.LOOP_START]), `Stimme ${v}: Loop-Fenster nicht gelatcht`);
        }
    }
    assert.ok(looped >= 1, 'an Position 4993 sollte mindestens eine Stimme eine Loop-Welle halten');
    assert.ok(oneShot >= 1, 'an Position 4993 sollte ein One-Shot laufen: er darf nicht neu angeschlagen werden');
});

test('Spulen MITTEN im laufenden Stück: alle Kanäle werden zuerst gestoppt (kein Weiterklingen von Tönen vor dem Sprung)', { skip }, () => {
    const vm = new CosoVirtualMachine(loadMod(), {});
    const ch = hwChans();
    for (let i = 0; i < 400; i++) vm.processTick(ch);                    // laufende Wiedergabe: alle Kanäle sind bereits geprimt
    for (const c of ch) c.calls.length = 0;
    vm.seekToTick(100);
    vm.processTick(ch);
    for (let v = 0; v < 4; v++) {
        assert.deepEqual(ch[v].calls.slice(0, 3), [['LC', SILENCE_LC], ['LEN', 1], ['START']], `Stimme ${v}: alter Ton läuft nach dem Spulen weiter`);
    }
});

test('tickCounter = 0 (alter SEEK-Aufruf) setzt Position und Zustand zurück', () => {
    const vm = new CosoVirtualMachine(eightTickMod(), {});
    const ch = hwChans();
    for (let i = 0; i < 5; i++) vm.processTick(ch);
    vm.tickCounter = 0;
    assert.equal(vm.position, 0);
    assert.equal(vm.tickCounter, 0);
});

test('Spulen mitten ins Stück: Ton ist sofort da, Pegel entspricht einem durchgehenden Lauf', { skip }, () => {
    const mod = structuredClone(loadMod());
    const target = 5000;
    const levelOf = (vm, rig = new PaulaRig()) => rig.render(6, channels => vm.processTick(channels)); // 120 ms

    const seeked = new CosoVirtualMachine(mod, {});
    seeked.seekToTick(target);
    const early = levelOf(seeked);
    assert.ok(early > 0.05, `nach dem Spulen fast stumm (RMS ${early})`);

    const through = new CosoVirtualMachine(mod, {}), rig = new PaulaRig();
    for (let i = 0; i < target; i++) through.processTick(rig.channels);
    const expected = levelOf(through, rig);
    assert.ok(Math.abs(early / expected - 1) < 0.05, `Pegel nach Spulen ${early}, durchgehend ${expected}`);

    // Gegenprobe: ohne das Priming der Kanäle bliebe die haltende Welle stumm.
    const broken = new CosoVirtualMachine(mod, {});
    broken.seekToTick(target);
    broken.dmaPrimed.fill(1);
    assert.ok(levelOf(broken) / expected < 0.9, 'Gegenprobe zeigt keinen Unterschied: Test wäre wirkungslos');
});
