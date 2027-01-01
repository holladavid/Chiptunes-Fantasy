// Vergleicht jeden Registerzugriff unserer MOD-, COSO- und HIP-Wiedergabe mit UADE, wo ein 68000-Player auf
// einem nachgebildeten Amiga läuft. Der Bericht hält die Prüfsummen fest; test/amiga-registers.test.mjs spielt
// die Stücke danach ohne UADE nach.
//   node tools/amiga-registers.mjs --uade /pfad/uade123 [--filter dragonflight] [--report doc/verification/amiga/registers.json]
// UADE muss mit ./configure --with-text-scope gebaut sein.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { amigaPlaylist, loadAmigaTrack, PROJECT_ROOT, sha256, sourceBytes } from './lib/amiga-harness.mjs';
import { formatOf, hashRegisters, isRestart, modelTicks, normalizeAddresses, uadeRows } from './lib/amiga-registers.mjs';

const REPEAT = 1.25;            // bis in die Wiederholung hinein
const PROBE_SECONDS = 12;       // so lange hören wir hinein, um in UADE dasselbe Lied zu finden
const SHOWN = 5;
const PREFIX = { MOD: 'mod', COSO: 'hipc', HIP68K: 'hip' }; // UADE erkennt die Stücke am Wort vor dem Namen.

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const uade = args.get('uade');
if (!uade) throw new Error('--uade is required');

const folder = mkdtempSync(path.join(tmpdir(), 'uade-'));
const log = path.join(folder, 'log.txt');
const tunes = [];
try {
    copyFileSync(path.join(PROJECT_ROOT, 'tracks/amiga/games/amberstar/hipc.samp'), path.join(folder, 'hipc.samp')); // geteilte Samples
    for (const { path: tune } of amigaPlaylist.filter(entry => /\.(mod|hipc?)$/.test(entry.path) && entry.path.includes(args.get('filter') || ''))) {
        for (const { song, seconds } of songsOf(await loadAmigaTrack(tune))) tunes.push(await compare(tune, song, Math.ceil(seconds * REPEAT)));
    }
} finally {
    rmSync(folder, { recursive: true });
}

function songsOf(track) {
    const lengths = track.type === 'MOD' ? track.lengths : track.songs.map(({ ticks }) => ticks / 50);
    return lengths.map((seconds, song) => ({ song, seconds })).filter(({ seconds }) => seconds > 0);
}

function play(copy, format, song, seconds) {
    // MODs spielt UADE sonst als Noisetracker oder ProTracker 3, je nachdem, was es erkennt.
    const options = [...(format === 'MOD' ? ['-x', 'type:pt23a'] : []), '--scope', '-1', '-n', '-s', song, '-w', '-1', '-y', '-1', '-t', Math.ceil(seconds) + 3, '-f', '/dev/null', copy];
    const run = spawnSync('/bin/sh', ['-c', '"$0" "$@" > "$LOG" 2> /dev/null', uade, ...options.map(String)], { env: { ...process.env, LOG: log } });
    return run.status === 0 ? readFileSync(log, 'latin1') : '';
}

function differencesOf(original, model) {
    const differences = [];
    original.forEach((row, tick) => row.forEach((voice, c) => {
        if (voice.join() !== model[tick][c].join()) differences.push(`tick ${tick} voice ${c}: UADE ${voice}, here ${model[tick][c]}`);
    }));
    return differences;
}

// UADE zählt die Lieder eines Moduls anders als wir; es ist dasjenige, das gleich beginnt.
function findSong(copy, format, track, song, bytes) {
    if (format !== 'MOD' || track.lengths.length === 1) return song + 1;
    const last = Number(/max (\d+)/.exec(spawnSync(uade, ['-g', copy], { encoding: 'latin1' }).stdout)?.[1] ?? 1);
    const ticks = modelTicks(track, PROBE_SECONDS, bytes), model = normalizeAddresses(ticks.map(({ row }) => row));
    for (let candidate = 1; candidate <= last; candidate++) {
        const original = normalizeAddresses(uadeRows(play(copy, format, candidate, PROBE_SECONDS), ticks, format));
        if (original.length > ticks.length / 2 && differencesOf(original, model).length === 0) return candidate;
    }
    throw new Error(`UADE has no song like number ${song + 1} of ${copy}`);
}

async function compare(tune, song, seconds) {
    const track = await loadAmigaTrack(tune, song), bytes = sourceBytes(`tracks/amiga/${tune}`), format = formatOf(track);
    const copy = path.join(folder, `${PREFIX[format]}.${path.basename(tune).replace(/\.\w+$/, '')}`);
    copyFileSync(path.join(PROJECT_ROOT, 'tracks/amiga', tune), copy);

    const ticks = modelTicks(track, seconds, bytes), model = normalizeAddresses(ticks.map(({ row }) => row));
    const original = normalizeAddresses(uadeRows(play(copy, format, findSong(copy, format, track, song, bytes), seconds), ticks, format));
    if (original.length < ticks.length) throw new Error(`UADE stopped after ${original.length} of ${ticks.length} ticks: ${tune}`);

    const differences = differencesOf(original, model), restarts = original.flat().filter(isRestart).length;
    console.log(`${differences.length === 0 ? 'same' : 'FAIL'}  ${tune} song ${song + 1}: ${ticks.length} ticks, ${restarts} restarts, ${differences.length} differences`);
    for (const line of differences.slice(0, SHOWN)) console.log(`      ${line}`);
    return { path: tune, tuneSha256: sha256(bytes), song, seconds, ticks: ticks.length, restarts, differences: differences.length, registersSha256: hashRegisters(original) };
}

const passed = tunes.every(({ differences }) => differences === 0);
console.log(`${tunes.length} songs, ${tunes.reduce((sum, { ticks }) => sum + ticks, 0)} ticks, ${passed ? 'all registers equal' : 'differences found'}`);
if (args.has('report')) {
    const version = /uade123\s+([\d.]+)/i.exec(spawnSync(uade, ['--version'], { encoding: 'utf8' }).stdout)?.[1] ?? 'unknown';
    const file = path.resolve(PROJECT_ROOT, args.get('report'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify({ format: 'chiptunes-fantasy-amiga-registers-v1', reference: `UADE ${version}`, passed, tunes }, null, 2)}\n`);
}
process.exitCode = passed ? 0 : 1;
