// Die Verbindung vom COSO-Player zu den Paula-Kanälen: Reihenfolge und Zeitpunkt der Zugriffe, Spulen, Klang.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createAmigaFixtureResolver } from './helpers/amiga-fixtures.mjs';
import { buildCoso, IDLE_PATTERN, SMP0, WAVE32 } from './helpers/coso-builder.mjs';
import { PaulaRig } from './helpers/paula-rig.mjs';
import { parseCoso } from '../js/parsers/hipc-parser.js';
import { CosoVirtualMachine, SAMPLES_AT } from '../js/worklets/lib/coso-vm.js';
import { HIPPEL_TICK_CLOCKS, HippelPlayer } from '../js/worklets/lib/hippel-player.js';

const FILE = 'level-1.hipc';
const { fx, has } = createAmigaFixtureResolver([FILE]);
const skip = !has(FILE);
const load = () => parseCoso(new Uint8Array(readFileSync(fx(FILE))), { name: FILE });

// Zwei Noten zu je vier Ticks auf Stimme 0
const small = () => parseCoso(buildCoso({
    instruments: [[0xE2, 0, 0, 0xE1]], timbres: [[1, 0, 0, 0, 0, 63, 0xE1]], monos: [[0xFE, 3, 24, 0, 0xFF], IDLE_PATTERN],
    divisions: [[[0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]]],
    songs: [{ start: 0, end: 1, speed: 1 }], samples: [SMP0], pcm: WAVE32
}), { name: 'small' });

class Recorder {
    constructor() { this.calls = []; }
    attachRam(ram) { this.ram = ram; }
    writeLC(address) { this.calls.push(`LC ${address}`); }
    writeLEN(words) { this.calls.push(`LEN ${words}`); }
    writePER(period) { this.calls.push(`PER ${period}`); }
    writeVOL(volume) { this.calls.push(`VOL ${volume}`); }
    startDMA() { this.calls.push('ON'); }
    stopDMA() { this.calls.push('OFF'); }
    take() { return this.calls.splice(0); }
}
const recorders = () => Array.from({ length: 4 }, () => new Recorder());
const RESTART = ['OFF', `LC ${SAMPLES_AT}`, 'LEN 16', 'PER 4', 'ON', 'PER 428', 'VOL 63', `LC ${SAMPLES_AT}`, 'LEN 16'];
const HOLD = RESTART.slice(5);

test('it refuses anything but a parsed COSO module', () => {
    for (const track of [null, { type: 'HIPC' }]) assert.throws(() => new CosoVirtualMachine(track), /not a COSO module/);
});

test('a restart stops the DMA, points to the wave, starts and then points to the loop', () => {
    const machine = new CosoVirtualMachine(small()), channels = recorders();
    machine.processTick(channels);
    assert.deepEqual(channels[0].take(), ['OFF', ...RESTART]); // das erste OFF macht den Kanal frei
    assert.deepEqual(channels[1].take(), ['OFF', 'PER 1712', 'VOL 0', `LC ${SAMPLES_AT}`, 'LEN 0']);
    machine.processTick(channels);
    assert.deepEqual(channels[0].take(), HOLD);
});

test('in a player the restart waits until all voices are calculated, like on the Amiga', () => {
    const channels = recorders(), player = new HippelPlayer(small(), channels);
    assert.ok(player.run() < 1000);
    assert.deepEqual(channels[0].take(), ['OFF', ...RESTART.slice(0, 4)]);
    let clock = player.wait;
    while (channels[0].calls.length === 0) {
        player.run();
        if (channels[0].calls.length === 0) clock += player.wait;
    }
    assert.ok(clock > 2000 && clock < 2500, `${clock} clocks`);
    assert.deepEqual(channels[0].take(), RESTART.slice(4));
    clock += player.wait;
    assert.equal(clock, HIPPEL_TICK_CLOCKS);
});

test('the position counts within a pass', () => {
    const machine = new CosoVirtualMachine(small()), channels = recorders();
    assert.deepEqual(Array.from({ length: 10 }, () => {
        machine.processTick(channels);
        return machine.position;
    }), [1, 2, 3, 4, 5, 6, 7, 8, 1, 2]);
});

test('seeking stays within the song', () => {
    const machine = new CosoVirtualMachine(small());
    for (const [target, position] of [[5, 5], [10000, 7], [-7, 0]]) {
        machine.seekToTick(target);
        assert.equal(machine.position, position);
    }
});

test('after seeking the sounding wave goes on, nothing is struck again', () => {
    const machine = new CosoVirtualMachine(small()), channels = recorders();
    for (let i = 0; i < 7; i++) machine.processTick(channels);
    for (const channel of channels) channel.take();
    machine.seekToTick(2);
    machine.processTick(channels);
    assert.deepEqual(channels[0].take(), ['OFF', ...HOLD, 'ON', ...HOLD]);
    assert.deepEqual(channels[1].take().slice(0, 2), ['OFF', 'PER 1712']);
});

test('the samples reach the channels unchanged', { skip }, () => {
    const track = load(), channels = recorders();
    new CosoVirtualMachine(track).processTick(channels);
    for (const { ram } of channels) assert.deepEqual(ram.subarray(SAMPLES_AT), track.pcm);
});

test('four seconds are audible', { skip }, () => {
    const machine = new CosoVirtualMachine(load());
    const level = new PaulaRig().render(200, channels => machine.processTick(channels));
    assert.ok(level > 0.05 && level < 2, `RMS ${level}`);
});

test('after seeking into a tune the level is that of playing through', { skip }, () => {
    const track = load(), target = 5000;
    const levelOf = (machine, rig) => rig.render(6, channels => machine.processTick(channels));
    const sought = new CosoVirtualMachine(track), played = new CosoVirtualMachine(track), rig = new PaulaRig();
    sought.seekToTick(target);
    for (let i = 0; i < target; i++) played.processTick(rig.channels);
    const level = levelOf(sought, new PaulaRig()), expected = levelOf(played, rig);
    assert.ok(Math.abs(level / expected - 1) < 0.05, `${level} instead of ${expected}`);
});

test('playing allocates nothing (needs --expose-gc)', { skip: skip || typeof globalThis.gc !== 'function' }, () => {
    const { channels } = new PaulaRig(), player = new HippelPlayer(load(), channels);
    for (let i = 0; i < 20000; i++) player.run();
    globalThis.gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 1000000; i++) player.run();
    globalThis.gc();
    assert.ok(process.memoryUsage().heapUsed - before < 256 * 1024);
});
