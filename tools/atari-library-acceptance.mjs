// Abnahme der ganzen Atari-Bibliothek auf allen drei Kernen: jedes Stück zweimal und nach einem Neustart
// bitgleich, mit krummen Blockgrößen bis auf Rundung gleich, hörbar, ohne ungültige Werte und ohne Fehlermeldung;
// dazu Spulen und andere Abtastraten.
//   node tools/atari-library-acceptance.mjs --seconds 5 --report doc/verification/atari/library.json
// Die Prüfsummen sind Anker für spätere Änderungen, kein Vergleich mit einem echten Atari.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
    ATARI_CORES, PROJECT_ROOT, atariPlaylist, loadAtariTrack, measure, renderCore, sha256, sourceBytes, startCore
} from './lib/atari-harness.mjs';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const seconds = Number(args.get('seconds') || 5);
const ODD_BLOCKS = [1, 17, 64, 255, 3, 128];
const REPRESENTATIVES = ['games/wings-of-death/level-1.ym', 'games/wings-of-death/title-stfm.vgz', 'demoscene/big-demo/ace-2-digital.ym', 'games/turrican/turrican-1-digital.sndh'];

// Größter Abstand zweier Läufe. Andere Blockgrenzen runden anders, mehr darf es nicht sein.
const difference = (a, b) => ['left', 'right'].reduce((most, side) => a[side].reduce((max, value, i) => Math.max(max, Math.abs(value - b[side][i])), most), 0);
const lengthOf = ({ track }) => track.totalSamples || track.length || 0;

const tracks = [];
for (const { path: trackPath } of atariPlaylist) {
    const message = await loadAtariTrack(trackPath);
    const isProgram = message.format === 'SNDH';
    const result = { path: trackPath, type: message.format || 'VGM', tuneSha256: sha256(sourceBytes(`tracks/atari/${trackPath}`)), cores: {} };
    for (const core of ATARI_CORES) {
        const audio = renderCore(startCore(core, message), seconds);
        const first = measure(audio);
        const again = measure(renderCore(startCore(core, message), seconds));
        const blockDifference = difference(audio, renderCore(startCore(core, message), seconds, { blocks: ODD_BLOCKS }));
        const restarted = startCore(core, message);
        renderCore(restarted, 1);
        restarted.port.onmessage({ data: message });
        const restart = measure(renderCore(restarted, seconds));
        // Programme lassen sich nicht spulen; sie spielen einfach weiter.
        if (!isProgram) restarted.port.onmessage({ data: { type: 'SEEK_TRACK', frame: Math.floor(lengthOf(message) / 2) } });
        const later = measure(renderCore(restarted, seconds));
        const errors = restarted.messages.filter(({ type }) => type === 'PLAYBACK_ERROR').map(({ code }) => code);
        const isAudible = Math.max(first.rms, later.rms) > 1e-4;
        result.cores[core] = {
            ...first,
            isRepeatable: first.sha256 === again.sha256,
            blockDifference,
            isRestartIdentical: first.sha256 === restart.sha256,
            isAudible,
            errors,
            passed: first.sha256 === again.sha256 && first.sha256 === restart.sha256 && blockDifference < 1e-5 && errors.length === 0 &&
                first.nonFinite + later.nonFinite === 0 && first.peak <= 1 && later.peak <= 1 && isAudible
        };
    }
    result.passed = ATARI_CORES.every(core => result.cores[core].passed);
    tracks.push(result);
    console.log(`[${tracks.length}/${atariPlaylist.length}] ${trackPath}: ${result.passed ? 'PASS' : 'FAIL'}`);
}

const rates = [];
for (const trackPath of REPRESENTATIVES) {
    const message = await loadAtariTrack(trackPath);
    for (const core of ATARI_CORES) {
        for (const rate of [44100, 96000]) {
            const run = measure(renderCore(startCore(core, message, rate), 2, { rate }));
            rates.push({ path: trackPath, core, rate, ...run, passed: run.nonFinite === 0 && run.rms > 1e-4 });
        }
    }
}

const report = {
    format: 'chiptunes-fantasy-atari-library-v1',
    referenceStatus: 'Self-generated regression anchors, no hardware comparison',
    seconds,
    sampleRate: 48000,
    coreSha256: Object.fromEntries(ATARI_CORES.map(core => [core, sha256(sourceBytes(`js/worklets/atari/ym-${core}.js`))])),
    playlistSha256: sha256(sourceBytes('tracks/atari/playlist.js')),
    tracks,
    rates,
    passed: tracks.every(({ passed }) => passed) && rates.every(({ passed }) => passed)
};
const filename = path.resolve(PROJECT_ROOT, args.get('report') || 'doc/verification/atari/library.json');
mkdirSync(path.dirname(filename), { recursive: true });
writeFileSync(filename, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, tracks: tracks.length, failed: tracks.filter(({ passed }) => !passed).map(({ path: name }) => name) }, null, 2));
if (!report.passed) process.exitCode = 1;
