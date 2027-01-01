// Abnahme der ganzen Amiga-Bibliothek auf beiden Kernen: jedes Stück zweimal und nach einem Neustart
// bitgleich, mit krummen Blockgrößen bis auf Rundung gleich, hörbar, ohne ungültige Werte; dazu Spulen und andere Abtastraten.
//   node tools/amiga-library-acceptance.mjs --seconds 5 --report doc/verification/amiga/library.json
// Die Prüfsummen sind Anker für spätere Änderungen, kein Vergleich mit einem echten Amiga.
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import {
    AMIGA_CORES, PROJECT_ROOT, amigaPlaylist, loadAmigaTrack, measure, renderCore, sha256, sourceBytes, startCore
} from './lib/amiga-harness.mjs';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const seconds = Number(args.get('seconds') || 5);
const ODD_BLOCKS = [1, 17, 64, 255, 3, 128];
const REPRESENTATIVES = [
    'games/wings-of-death/level-1.hipc', 'games/wings-of-death/title.hip', 'demoscene/guitar-slinger.mod', 'tracker-xm/space-debris.xm'
];
console.log = ((log) => (...text) => /^\[(COSO|HIP)\]/.test(text[0]) || log(...text))(console.log); // Parserhinweise

// Größter Abstand zweier Läufe. Andere Blockgrenzen runden anders, mehr darf es nicht sein.
const difference = (a, b) => ['left', 'right'].reduce((most, side) => a[side].reduce((max, value, i) => Math.max(max, Math.abs(value - b[side][i])), most), 0);

const tracks = [];
for (const { path: trackPath } of amigaPlaylist) {
    const track = await loadAmigaTrack(trackPath);
    const result = { path: trackPath, type: track.type, tuneSha256: sha256(sourceBytes(`tracks/amiga/${trackPath}`)), songs: track.metadata.songs || 1, seconds: track.length / 50, cores: {} };
    for (const core of AMIGA_CORES) {
        const audio = renderCore(startCore(core, track), seconds);
        const first = measure(audio);
        const again = measure(renderCore(startCore(core, track), seconds));
        const oddBlocks = renderCore(startCore(core, track), seconds, { blocks: ODD_BLOCKS });
        const restarted = startCore(core, track);
        renderCore(restarted, 1);
        restarted.port.onmessage({ data: { type: 'PLAY_TRACK', track } });
        const restart = measure(renderCore(restarted, seconds));
        restarted.port.onmessage({ data: { type: 'SEEK_TRACK', frame: Math.floor(track.length / 2) } });
        const seek = measure(renderCore(restarted, seconds));
        result.cores[core] = {
            ...first,
            isRepeatable: first.sha256 === again.sha256,
            blockDifference: difference(audio, oddBlocks),
            isRestartIdentical: first.sha256 === restart.sha256,
            isAudible: Math.max(first.rms, seek.rms) > 1e-4,
            passed: [again, restart].every(run => run.sha256 === first.sha256) && difference(audio, oddBlocks) < 1e-5 && first.nonFinite + seek.nonFinite === 0 &&
                first.peak <= 1 && seek.peak <= 1 && Math.max(first.rms, seek.rms) > 1e-4
        };
    }
    result.passed = AMIGA_CORES.every(core => result.cores[core].passed);
    tracks.push(result);
    console.log(`[${tracks.length}/${amigaPlaylist.length}] ${trackPath}: ${result.passed ? 'PASS' : 'FAIL'}`);
}

const rates = [];
for (const trackPath of REPRESENTATIVES) {
    const track = await loadAmigaTrack(trackPath);
    for (const core of AMIGA_CORES) {
        for (const rate of [44100, 96000]) {
            const run = measure(renderCore(startCore(core, track, rate), 2, { rate }));
            rates.push({ path: trackPath, core, rate, ...run, passed: run.nonFinite === 0 && run.rms > 1e-4 });
        }
    }
}

const report = {
    format: 'chiptunes-fantasy-amiga-library-v2',
    referenceStatus: 'Self-generated regression anchors, no hardware comparison',
    seconds,
    sampleRate: 48000,
    exactSha256: sha256(sourceBytes('js/worklets/amiga/paula-exact.js')),
    fantasySha256: sha256(sourceBytes('js/worklets/amiga/paula-fantasy.js')),
    playlistSha256: sha256(sourceBytes('tracks/amiga/playlist.js')),
    tracks,
    rates,
    passed: tracks.every(({ passed }) => passed) && rates.every(({ passed }) => passed)
};
writeFileSync(path.resolve(PROJECT_ROOT, args.get('report') || 'doc/verification/amiga/library.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, tracks: tracks.length, failed: tracks.filter(({ passed }) => !passed).map(({ path: name }) => name) }, null, 2));
if (!report.passed) process.exitCode = 1;
