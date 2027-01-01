// Unsere MOD-, COSO- und HIP-Wiedergabe gegen 68000-Player auf einem nachgebildeten Amiga: Jedes Stück muss
// dieselben Registerwerte ergeben, die tools/amiga-registers.mjs mit UADE aufgezeichnet hat.
import test from 'node:test';
import assert from 'node:assert/strict';

import { amigaPlaylist, loadAmigaTrack, sha256, sourceBytes } from '../tools/lib/amiga-harness.mjs';
import { hashRegisters, modelRows, normalizeAddresses, uadeRows } from '../tools/lib/amiga-registers.mjs';

const report = JSON.parse(sourceBytes('doc/verification/amiga/registers.json'));
const pathsOf = tunes => [...new Set(tunes.map(({ path }) => path))];

test('the report covers every MOD, COSO and HIP tune of the library', () => {
    assert.equal(report.format, 'chiptunes-fantasy-amiga-registers-v1');
    assert.equal(report.passed, true);
    assert.deepEqual(pathsOf(report.tunes), pathsOf(amigaPlaylist.filter(({ path }) => !path.endsWith('.xm'))));
});

for (const path of pathsOf(report.tunes)) {
    test(`${path}: every register as in UADE`, async () => {
        const bytes = sourceBytes(`tracks/amiga/${path}`);
        for (const { tuneSha256, song, seconds, registersSha256 } of report.tunes.filter(tune => tune.path === path)) {
            assert.equal(sha256(bytes), tuneSha256);
            assert.equal(hashRegisters(modelRows(await loadAmigaTrack(path, song), seconds, bytes)), registersSha256, `song ${song + 1}`);
        }
    });
}

// Ein Protokoll wie von `uade123 --scope`: [Sekunde, Register, Wert], alles auf Stimme 1
const logOf = writes => writes.map(([time, register, value]) => `     ${time.toFixed(6).replace('.', ':')}                     ${register} ${String(value).padStart(5)} 1`).join('\n');
const quiet = [0, 0, 0, -1, 0, 0];
const model = starts => starts.map((startLength, i) => ({ time: i * 0.02, row: [quiet, [0, 0, 0, startLength, 0, 0], quiet, quiet] }));

test('a log of a COSO tune becomes ticks, restarts and addresses', () => {
    const log = logOf([[0, 'Vol', 0], [1, 'Vol', 0],
        ...[['LCL', 1], ['LCH', 1000], ['Len', 20], ['Per', 4], ['Per', 428], ['Vol', 63], ['LCL', 1], ['LCH', 1010], ['Len', 15]].map(([register, value], i) => [1.02 + i / 1e5, register, value]),
        [1.04, 'Per', 400]]);
    assert.deepEqual(normalizeAddresses(uadeRows(log, model([20, -1]), 'COSO')).map(row => row[1]), [[428, 63, 0, 20, 10, 15], [400, 63, 0, -1, 10, 15]]);
});

test('in a log of a MOD the length comes first, and a tick without writes counts', () => {
    const log = logOf([[0, 'Vol', 0],
        ...[['Len', 20], ['LCL', 0], ['LCH', 1000], ['Per', 428], ['Vol', 70], ['LCL', 0], ['LCH', 1010], ['Len', 15]].map(([register, value], i) => [1 + i / 1e5, register, value]),
        [1.0405, 'Per', 400]]);
    assert.deepEqual(normalizeAddresses(uadeRows(log, model([20, -1, -1]), 'MOD')).map(row => row[1]),
        [[428, 64, 0, 20, 10, 15], [428, 64, 0, -1, 10, 15], [400, 64, 0, -1, 10, 15]]);
});
