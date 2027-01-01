// Unsere COSO- und HIP-Wiedergabe gegen den Original-Code von Jochen Hippel: Jedes Stück muss dieselben
// Registerwerte ergeben, die tools/amiga-hippel-registers.mjs mit UADE aufgezeichnet hat.
import test from 'node:test';
import assert from 'node:assert/strict';

import { amigaPlaylist, loadAmigaTrack, sha256, sourceBytes } from '../tools/lib/amiga-harness.mjs';
import { alignAddresses, hashRegisters, modelRegisters, readUadeLog } from '../tools/lib/hippel-registers.mjs';

const report = JSON.parse(sourceBytes('doc/verification/amiga/hippel-registers.json'));
const pathsOf = tunes => [...new Set(tunes.map(({ path }) => path))];

test('the report covers every COSO and HIP tune of the library', () => {
    assert.equal(report.format, 'chiptunes-fantasy-hippel-registers-v1');
    assert.equal(report.passed, true);
    assert.deepEqual(pathsOf(report.tunes), pathsOf(amigaPlaylist.filter(({ path }) => /\.hipc?$/.test(path))));
});

for (const path of pathsOf(report.tunes)) {
    test(`${path}: every register as in the original`, async () => {
        for (const tune of report.tunes.filter(entry => entry.path === path)) {
            assert.equal(sha256(sourceBytes(`tracks/amiga/${path}`)), tune.tuneSha256);
            const track = await loadAmigaTrack(path, tune.song);
            assert.ok(tune.ticks >= track.songs[tune.song].ticks * 1.25);
            assert.equal(hashRegisters(modelRegisters(track, tune.ticks)), tune.registersSha256, `song ${tune.song + 1}`);
        }
    });
}

test('a log of UADE becomes ticks, restarts and addresses', () => {
    const line = (time, register, value, voice) => `     0:${time} ${' '.repeat(voice * 20)}${register} ${String(value).padStart(5)} ${voice}`;
    const silence = ['000100', '020100', '040100'].map(time => line(time, 'Vol', 0, 0));
    const restart = [['LCL', 1], ['LCH', 1000], ['Len', 20], ['Per', 4], ['Per', 428], ['Vol', 63], ['LCL', 1], ['LCH', 1010], ['Len', 15]]
        .map(([register, value], i) => line(`0601${String(i).padStart(2, '0')}`, register, value, 1));
    const rows = readUadeLog([...silence, ...restart, line('080100', 'Per', 400, 1)].join('\n'), 'COSO');
    assert.deepEqual(rows.map(row => row[1]), [[428, 63, 66536, 20, 66546, 15], [400, 63, -1, -1, 66546, 15]]);
    const reference = [[[], [428, 63, 0, 20, 10, 15], [], []].map(row => row.length ? row : [0, 0, -1, -1, 0, 0])];
    assert.deepEqual(alignAddresses(rows, reference).map(row => row[1]), [[428, 63, 0, 20, 10, 15], [400, 63, -1, -1, 10, 15]]);
});
