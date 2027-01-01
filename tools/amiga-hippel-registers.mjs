// Vergleicht jeden Registerzugriff unserer COSO- und HIP-Wiedergabe mit UADE, wo der Original-Code von Jochen
// Hippel auf einem nachgebildeten Amiga läuft. Der Bericht hält die Prüfsummen fest; test/amiga-hippel-registers
// spielt die Stücke danach ohne UADE nach.
//   node tools/amiga-hippel-registers.mjs --uade /pfad/uade123 [--filter dragonflight] [--report doc/verification/amiga/hippel-registers.json]
// UADE muss mit ./configure --with-text-scope gebaut sein.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { amigaPlaylist, loadAmigaTrack, PROJECT_ROOT, sha256, sourceBytes } from './lib/amiga-harness.mjs';
import { alignAddresses, hashRegisters, modelRegisters, readUadeLog } from './lib/hippel-registers.mjs';

const TICKS_PER_SECOND = 50;
const REPEAT = 1.25;            // bis in die Wiederholung hinein
const SHOWN = 5;

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const uade = args.get('uade');
if (!uade) throw new Error('--uade is required');

const folder = mkdtempSync(path.join(tmpdir(), 'hippel-'));
const tunes = [];
try {
    for (const { path: tune } of amigaPlaylist.filter(entry => /\.hipc?$/.test(entry.path) && entry.path.includes(args.get('filter') || ''))) {
        const { songs, format } = await loadAmigaTrack(tune);
        for (let song = 0; song < songs.length; song++) if (songs[song].ticks > 0) tunes.push(await compare(tune, format, song, Math.ceil(songs[song].ticks * REPEAT)));
    }
} finally {
    rmSync(folder, { recursive: true });
}

async function compare(tune, format, song, ticks) {
    // UADE erkennt die Stücke an der Endung vor dem Namen und sucht geteilte Samples unter hipc.samp.
    const copy = path.join(folder, `${format === 'HIP68K' ? 'hip' : 'hipc'}.${path.basename(tune).replace(/\.\w+$/, '')}`);
    copyFileSync(path.join(PROJECT_ROOT, 'tracks/amiga', tune), copy);
    if (tune.includes('amberstar')) copyFileSync(path.join(PROJECT_ROOT, 'tracks/amiga/games/amberstar/hipc.samp'), path.join(folder, 'hipc.samp'));
    const log = path.join(folder, 'log.txt'), seconds = Math.ceil(ticks / TICKS_PER_SECOND) + 1;
    const options = ['--scope', '-1', '-n', '-s', song + 1, '-w', '-1', '-y', '-1', '-t', seconds, '-f', '/dev/null', copy];
    const run = spawnSync('/bin/sh', ['-c', '"$0" "$@" > "$LOG" 2> /dev/null', uade, ...options.map(String)], { env: { ...process.env, LOG: log } });
    if (run.status !== 0) throw new Error(`UADE failed on ${tune}`);

    const model = modelRegisters(await loadAmigaTrack(tune, song), ticks);
    const original = alignAddresses(readUadeLog(readFileSync(log, 'latin1'), format).slice(0, ticks), model);
    if (original.length < ticks) throw new Error(`UADE stopped after ${original.length} of ${ticks} ticks: ${tune}`);

    const differences = [];
    let restarts = 0;
    for (let tick = 0; tick < ticks; tick++) for (let c = 0; c < model[tick].length; c++) {
        if (original[tick][c][2] >= 0) restarts++;
        if (original[tick][c].join() !== model[tick][c].join()) differences.push(`tick ${tick} voice ${c}: UADE ${original[tick][c]}, here ${model[tick][c]}`);
    }
    console.log(`${differences.length === 0 ? 'same' : 'FAIL'}  ${tune} song ${song + 1}: ${ticks} ticks, ${restarts} restarts, ${differences.length} differences`);
    for (const line of differences.slice(0, SHOWN)) console.log(`      ${line}`);
    return { path: tune, tuneSha256: sha256(sourceBytes(`tracks/amiga/${tune}`)), song, ticks, restarts, differences: differences.length, registersSha256: hashRegisters(original) };
}

const passed = tunes.every(({ differences }) => differences === 0);
console.log(`${tunes.length} songs, ${tunes.reduce((sum, { ticks }) => sum + ticks, 0)} ticks, ${passed ? 'all registers equal' : 'differences found'}`);
if (args.has('report')) {
    const version = /uade123\s+([\d.]+)/i.exec(spawnSync(uade, ['--version'], { encoding: 'utf8' }).stdout)?.[1] ?? 'unknown';
    const file = path.resolve(PROJECT_ROOT, args.get('report'));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify({ format: 'chiptunes-fantasy-hippel-registers-v1', reference: `UADE ${version} running the original replay code`, passed, tunes }, null, 2)}\n`);
}
process.exitCode = passed ? 0 : 1;
