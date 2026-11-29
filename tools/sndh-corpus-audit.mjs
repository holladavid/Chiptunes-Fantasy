// Audit an external SNDH file/directory without adding corpus data to the app.
//   node tools/sndh-corpus-audit.mjs --corpus /path/to/sndh --plays 20 --out /tmp/sndh-audit.json
//   node tools/sndh-corpus-audit.mjs --corpus /path/to/tune.sndh --plays 200 --pcm-seconds 1
// Execution success, YM activity and optional PCM output are reported separately.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSNDH } from '../js/parsers/sndh-parser.js';
import { SndhMachine, SndhRenderer } from '../js/worklets/lib/sndh-replay.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index];
    if (!key?.startsWith('--') || index + 1 >= process.argv.length) throw new Error(`Ungültiges Argument: ${key}`);
    args.set(key.slice(2), process.argv[index + 1]);
}
if (!args.get('corpus')) throw new Error('--corpus erwartet eine SNDH-Datei oder ein Verzeichnis');
const corpusRoot = path.resolve(args.get('corpus'));
const plays = Number(args.get('plays') || 20);
const pcmSeconds = Number(args.get('pcm-seconds') || 0);
const sampleRate = Number(args.get('sample-rate') || 24_000);
if (!Number.isInteger(plays) || plays < 1 || plays > 10_000) throw new RangeError('--plays muss zwischen 1 und 10000 liegen');
if (!Number.isFinite(pcmSeconds) || pcmSeconds < 0 || pcmSeconds > 10) throw new RangeError('--pcm-seconds muss zwischen 0 und 10 liegen');
if (!Number.isInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 96_000) throw new RangeError('--sample-rate muss zwischen 8000 und 96000 liegen');
const filter = (args.get('filter') || '').toLowerCase();

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const increment = (object, key) => { object[key] = (object[key] || 0) + 1; };
const sortedObject = object => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));

function collectFiles(filename) {
    const stat = statSync(filename);
    if (stat.isFile()) return filename.toLowerCase().endsWith('.sndh') ? [filename] : [];
    if (!stat.isDirectory()) return [];
    const files = [];
    for (const entry of readdirSync(filename, { withFileTypes: true })) {
        const child = path.join(filename, entry.name);
        if (entry.isDirectory()) files.push(...collectFiles(child));
        else if (entry.isFile() && entry.name.toLowerCase().endsWith('.sndh')) files.push(child);
    }
    return files;
}

const filenames = collectFiles(corpusRoot)
    .map(filename => ({
        filename,
        relative: statSync(corpusRoot).isFile() ? path.basename(filename) : path.relative(corpusRoot, filename).split(path.sep).join('/'),
    }))
    .filter(entry => entry.relative.toLowerCase().includes(filter))
    .sort((a, b) => a.relative.localeCompare(b.relative));
if (filenames.length === 0) throw new Error('Keine passenden SNDH-Dateien gefunden');

function errorInfo(error) {
    return { code: error?.code || 'UNCLASSIFIED_ERROR', message: String(error?.message || error) };
}

function constructorPhase(code) {
    if (code === 'UNSUPPORTED_HARDWARE') return 'hardware';
    return 'init';
}

function renderPcm(track) {
    const renderer = new SndhRenderer(track, { sampleRate, length: 0, autoLoop: false });
    const sampleCount = Math.max(1, Math.round(pcmSeconds * sampleRate));
    const hash = createHash('sha256');
    const encoded = Buffer.allocUnsafe(4);
    let peak = 0;
    let sumSquares = 0;
    let nonFinite = 0;
    let varying = false;
    let first = null;
    for (let index = 0; index < sampleCount; index++) {
        const value = renderer.renderSample();
        encoded.writeFloatLE(value, 0);
        hash.update(encoded);
        if (first === null) first = value;
        else if (value !== first) varying = true;
        if (!Number.isFinite(value)) nonFinite++;
        else {
            peak = Math.max(peak, Math.abs(value));
            sumSquares += value * value;
        }
    }
    const playCount = renderer.machine.playCount;
    renderer.dispose();
    return {
        samples: sampleCount,
        sampleRate,
        sha256: hash.digest('hex'),
        peak,
        rms: nonFinite ? null : Math.sqrt(sumSquares / sampleCount),
        nonFinite,
        varying,
        nonSilent: nonFinite === 0 && varying && peak > 1e-4,
        playCount,
    };
}

const records = [];
for (let index = 0; index < filenames.length; index++) {
    const { filename, relative } = filenames[index];
    const bytes = readFileSync(filename);
    const record = {
        path: relative,
        bytes: bytes.length,
        sha256: sha256(bytes),
        parsed: false,
        initCompleted: false,
        playCompleted: false,
        exitCompleted: false,
    };
    let track = null;
    try {
        track = parseSNDH(bytes);
        record.parsed = true;
        Object.assign(record, {
            title: track.title || null,
            composer: track.composer || null,
            subtunes: track.subtuneCount,
            defaultSubtune: track.defaultSubtune,
            timing: `${track.timing.source}:${track.timing.frequencyHz}`,
            flags: [...track.flags.values],
            warnings: [...track.warnings],
        });
    } catch (error) {
        record.phase = 'parse';
        record.error = errorInfo(error);
        records.push(record);
        continue;
    }

    let machine = null;
    let ymWrites = 0;
    let cycles = 0;
    try {
        machine = new SndhMachine(track, { length: 0 });
        record.initCompleted = true;
        const originalWriteRegister = machine.core.writeRegister;
        machine.core.writeRegister = function countedWrite(register, value) {
            ymWrites++;
            return originalWriteRegister.call(this, register, value);
        };
    } catch (error) {
        record.error = errorInfo(error);
        record.phase = constructorPhase(record.error.code);
    }

    if (machine) {
        const expectedCycles = plays * 2_000_000 / track.timing.frequencyHz;
        const maximumCycles = Math.min(50_000_000, Math.max(2_000_000, Math.ceil(expectedCycles * 1.5 + 200_000)));
        try {
            while (machine.playCount < plays && cycles < maximumCycles) {
                machine.clockCycle();
                cycles++;
            }
            record.playCompleted = machine.playCount >= plays;
            if (!record.playCompleted) {
                record.phase = 'play';
                record.error = { code: 'PLAY_CYCLE_LIMIT', message: `${plays} Play-Aufrufe nicht innerhalb von ${maximumCycles} Instruktionsslots erreicht` };
            }
        } catch (error) {
            record.phase = 'play';
            record.error = errorInfo(error);
        }
        record.playCount = machine.playCount;
        record.cycles = cycles;
        record.maximumCycles = maximumCycles;
        record.playYmWrites = ymWrites;
        record.registers = Array.from(machine.core.regs);
        record.silentInWindow = record.playCompleted && ymWrites === 0;
        try {
            machine.exit();
            record.exitCompleted = machine.exited;
        } catch (error) {
            record.phase = 'exit';
            record.error = errorInfo(error);
        }
        record.exitYmWrites = ymWrites - record.playYmWrites;
    }
    record.fullyExecuted = record.initCompleted && record.playCompleted && record.exitCompleted;

    if (pcmSeconds > 0 && record.playCompleted) {
        try {
            const first = renderPcm(track);
            const repeated = renderPcm(track);
            record.pcm = {
                ...first,
                deterministic: first.sha256 === repeated.sha256,
                repeatedSha256: repeated.sha256,
            };
        } catch (error) {
            record.pcm = { error: errorInfo(error) };
        }
    }
    records.push(record);
    if (!record.fullyExecuted || (index + 1) % 10 === 0 || index + 1 === filenames.length) {
        console.error(`[${index + 1}/${filenames.length}] ${relative}: ${record.fullyExecuted ? 'ausgeführt' : `${record.phase}/${record.error?.code}`}`);
    }
}

const errors = {};
const phases = {};
for (const record of records) {
    if (record.phase) increment(phases, record.phase);
    if (record.error?.code) increment(errors, record.error.code);
}
const pcmRecords = records.filter(record => record.pcm && !record.pcm.error);
const sourceFiles = [
    'js/parsers/sndh-parser.js',
    'js/worklets/lib/sndh-replay.js',
    'js/worklets/lib/m68k.js',
    'js/worklets/lib/atari-st-bus.js',
    'js/worklets/lib/mfp68901.js',
    'js/worklets/lib/ym2149-core.js',
];
const report = {
    format: 'chiptunes-fantasy-sndh-corpus-audit-v1',
    scope: 'External SNDH corpus; default subtune only; original 68000 init/play/exit with production instruction limits.',
    options: { plays, pcmSeconds, sampleRate, filter: filter || null },
    summary: {
        files: records.length,
        parsed: records.filter(record => record.parsed).length,
        parseRejected: records.filter(record => !record.parsed).length,
        hardwareRejected: phases.hardware || 0,
        initCompleted: records.filter(record => record.initCompleted).length,
        playCompleted: records.filter(record => record.playCompleted).length,
        exitCompleted: records.filter(record => record.exitCompleted).length,
        fullyExecuted: records.filter(record => record.fullyExecuted).length,
        ymActive: records.filter(record => record.playCompleted && record.playYmWrites > 0).length,
        silentInWindow: records.filter(record => record.silentInWindow).length,
        pcmChecked: pcmRecords.length,
        pcmNonSilent: pcmRecords.filter(record => record.pcm.nonSilent).length,
        pcmDeterministic: pcmRecords.filter(record => record.pcm.deterministic).length,
        phases: sortedObject(phases),
        errors: sortedObject(errors),
    },
    silentInWindowPaths: records.filter(record => record.silentInWindow).map(record => record.path),
    controlledRejections: records.filter(record => !record.fullyExecuted).map(record => ({
        path: record.path,
        phase: record.phase,
        error: record.error,
    })),
    limitations: [
        'No claim of compatibility with the complete SNDH archive.',
        'No STE/DMA/Falcon emulation, ICE unpacking or cycle-accuracy claim.',
        'Zero YM writes in a bounded window is not proof of a defective file.',
        'Optional PCM checks cover only successfully executed selected files and are not hardware references.',
    ],
    sourceSha256: Object.fromEntries(sourceFiles.map(filename => [filename, sha256(readFileSync(path.join(projectRoot, filename)))])),
    files: records,
};
const json = JSON.stringify(report, null, 2) + '\n';
if (args.get('out')) {
    const output = path.resolve(args.get('out'));
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, json);
    console.log(JSON.stringify({ output, ...report.summary }, null, 2));
} else console.log(json);
