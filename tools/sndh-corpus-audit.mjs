// Audit an external SNDH file/directory without adding corpus data to the app.
//   node tools/sndh-corpus-audit.mjs --corpus /path/to/sndh --plays 20 --out /tmp/sndh-audit.json
//   node tools/sndh-corpus-audit.mjs --corpus /path/to/sndh --all-subtunes 1 --max-subtune-runs 500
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
const allSubtunes = args.get('all-subtunes') === '1';
const maxSubtuneRuns = Number(args.get('max-subtune-runs') || 1_000);
const maxTotalCycles = Number(args.get('max-total-cycles') || 500_000_000);
const maxPcmRuns = Number(args.get('max-pcm-runs') || 32);
if (args.has('all-subtunes') && !['0', '1'].includes(args.get('all-subtunes'))) {
    throw new RangeError('--all-subtunes muss 0 oder 1 sein');
}
if (!Number.isInteger(plays) || plays < 1 || plays > 10_000) throw new RangeError('--plays muss zwischen 1 und 10000 liegen');
if (!Number.isFinite(pcmSeconds) || pcmSeconds < 0 || pcmSeconds > 10) throw new RangeError('--pcm-seconds muss zwischen 0 und 10 liegen');
if (!Number.isInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 96_000) throw new RangeError('--sample-rate muss zwischen 8000 und 96000 liegen');
if (!Number.isInteger(maxSubtuneRuns) || maxSubtuneRuns < 1 || maxSubtuneRuns > 100_000) {
    throw new RangeError('--max-subtune-runs muss zwischen 1 und 100000 liegen');
}
if (!Number.isInteger(maxTotalCycles) || maxTotalCycles < 1 || maxTotalCycles > 2_000_000_000) {
    throw new RangeError('--max-total-cycles muss zwischen 1 und 2000000000 liegen');
}
if (!Number.isInteger(maxPcmRuns) || maxPcmRuns < 0 || maxPcmRuns > 1_000) {
    throw new RangeError('--max-pcm-runs muss zwischen 0 und 1000 liegen');
}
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
    .sort((a, b) => a.relative.localeCompare(b));
if (filenames.length === 0) throw new Error('Keine passenden SNDH-Dateien gefunden');

function errorInfo(error) {
    const info = { code: error?.code || 'UNCLASSIFIED_ERROR', message: String(error?.message || error) };
    if (Number.isInteger(error?.offset)) info.offset = error.offset;
    return info;
}

function constructorPhase(code) {
    if (code === 'UNSUPPORTED_HARDWARE') return 'hardware';
    return 'init';
}

let attemptedSubtuneRuns = 0;
let totalCycles = 0;
let pcmRuns = 0;

function skippedAudit(subtune, code, message) {
    return {
        subtune,
        initCompleted: false,
        playCompleted: false,
        exitCompleted: false,
        fullyExecuted: false,
        skipped: true,
        phase: 'skipped',
        error: { code, message },
    };
}

function renderPcm(track, subtune) {
    const renderer = new SndhRenderer(track, { sampleRate, length: 0, autoLoop: false, subtune });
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

function auditSubtune(track, subtune) {
    if (attemptedSubtuneRuns >= maxSubtuneRuns) {
        return skippedAudit(subtune, 'SUBTUNE_RUN_LIMIT', `Gesamtlimit von ${maxSubtuneRuns} Subtune-Läufen erreicht`);
    }
    if (totalCycles >= maxTotalCycles) {
        return skippedAudit(subtune, 'TOTAL_CYCLE_LIMIT', `Gesamtlimit von ${maxTotalCycles} Playback-Instruktionsslots erreicht`);
    }
    attemptedSubtuneRuns++;
    const audit = {
        subtune,
        initCompleted: false,
        playCompleted: false,
        exitCompleted: false,
    };
    let machine = null;
    let ymWrites = 0;
    let cycles = 0;
    try {
        machine = new SndhMachine(track, { length: 0, subtune });
        audit.initCompleted = true;
        const originalWriteRegister = machine.core.writeRegister;
        machine.core.writeRegister = function countedWrite(register, value) {
            ymWrites++;
            return originalWriteRegister.call(this, register, value);
        };
    } catch (error) {
        audit.error = errorInfo(error);
        audit.phase = constructorPhase(audit.error.code);
    }

    if (machine) {
        const expectedCycles = plays * 2_000_000 / track.timing.frequencyHz;
        const subtuneCycleLimit = Math.min(
            50_000_000,
            Math.max(2_000_000, Math.ceil(expectedCycles * 1.5 + 200_000))
        );
        const remainingCycles = maxTotalCycles - totalCycles;
        const maximumCycles = Math.min(subtuneCycleLimit, remainingCycles);
        try {
            while (machine.playCount < plays && cycles < maximumCycles) {
                machine.clockCycle();
                cycles++;
            }
            audit.playCompleted = machine.playCount >= plays;
            if (!audit.playCompleted) {
                const limitedByTotal = remainingCycles < subtuneCycleLimit && cycles >= remainingCycles;
                audit.phase = 'play';
                audit.error = limitedByTotal
                    ? { code: 'TOTAL_CYCLE_LIMIT', message: `Gesamtlimit von ${maxTotalCycles} Playback-Instruktionsslots erreicht` }
                    : { code: 'PLAY_CYCLE_LIMIT', message: `${plays} Play-Aufrufe nicht innerhalb von ${maximumCycles} Instruktionsslots erreicht` };
            }
        } catch (error) {
            audit.phase = 'play';
            audit.error = errorInfo(error);
        } finally {
            totalCycles += cycles;
        }
        audit.playCount = machine.playCount;
        audit.cycles = cycles;
        audit.maximumCycles = maximumCycles;
        audit.subtuneCycleLimit = subtuneCycleLimit;
        audit.playYmWrites = ymWrites;
        audit.registers = Array.from(machine.core.regs);
        audit.silentInWindow = audit.playCompleted && ymWrites === 0;
        try {
            machine.exit();
            audit.exitCompleted = machine.exited;
        } catch (error) {
            audit.phase = 'exit';
            audit.error = errorInfo(error);
        }
        audit.exitYmWrites = ymWrites - audit.playYmWrites;
    }
    audit.fullyExecuted = audit.initCompleted && audit.playCompleted && audit.exitCompleted;

    if (pcmSeconds > 0 && audit.playCompleted) {
        if (pcmRuns >= maxPcmRuns) {
            audit.pcm = { skipped: 'PCM_RUN_LIMIT', maximumRuns: maxPcmRuns };
        } else {
            pcmRuns++;
            try {
                const first = renderPcm(track, subtune);
                const repeated = renderPcm(track, subtune);
                audit.pcm = {
                    ...first,
                    deterministic: first.sha256 === repeated.sha256,
                    repeatedSha256: repeated.sha256,
                };
            } catch (error) {
                audit.pcm = { error: errorInfo(error) };
            }
        }
    }
    return audit;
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
        fullyExecuted: false,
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
        console.error(`[${index + 1}/${filenames.length}] ${relative}: parse/${record.error.code}`);
        continue;
    }

    const selected = allSubtunes
        ? Array.from({ length: track.subtuneCount }, (_, subtuneIndex) => subtuneIndex + 1)
        : [track.defaultSubtune];
    record.selectedSubtunes = selected;
    record.subtuneAudits = selected.map(subtune => auditSubtune(track, subtune));
    for (const field of ['initCompleted', 'playCompleted', 'exitCompleted', 'fullyExecuted']) {
        record[field] = record.subtuneAudits.every(audit => audit[field]);
    }
    record.playYmWrites = record.subtuneAudits.reduce((sum, audit) => sum + (audit.playYmWrites || 0), 0);
    record.silentInWindow = record.subtuneAudits.some(audit => audit.silentInWindow);
    const firstIncomplete = record.subtuneAudits.find(audit => !audit.fullyExecuted);
    if (firstIncomplete) {
        record.phase = firstIncomplete.phase;
        record.error = firstIncomplete.error;
    }
    records.push(record);
    if (!record.fullyExecuted || (index + 1) % 10 === 0 || index + 1 === filenames.length) {
        console.error(`[${index + 1}/${filenames.length}] ${relative}: ${record.fullyExecuted ? 'ausgeführt' : `${record.phase}/${record.error?.code}`}`);
    }
}

const subtuneAudits = records.flatMap(record => (record.subtuneAudits || []).map(audit => ({ path: record.path, ...audit })));
const errors = {};
const phases = {};
for (const record of records) {
    if (record.phase === 'parse') {
        increment(phases, record.phase);
        increment(errors, record.error.code);
    }
}
for (const audit of subtuneAudits) {
    if (audit.phase) increment(phases, audit.phase);
    if (audit.error?.code && !audit.skipped) increment(errors, audit.error.code);
}
const pcmRecords = subtuneAudits.filter(audit => audit.pcm && !audit.pcm.error && !audit.pcm.skipped);
const sourceFiles = [
    'tools/sndh-corpus-audit.mjs',
    'js/parsers/sndh-parser.js',
    'js/worklets/lib/sndh-replay.js',
    'js/worklets/lib/m68k.js',
    'js/worklets/lib/atari-st-bus.js',
    'js/worklets/lib/mfp68901.js',
    'js/worklets/lib/ym2149-core.js',
];

const report = {
    format: 'chiptunes-fantasy-sndh-corpus-audit-v2',
    scope: allSubtunes
        ? 'External SNDH corpus; all subtunes; original 68000 init/play/exit with production instruction limits and global audit budgets.'
        : 'External SNDH corpus; default subtune only; original 68000 init/play/exit with production instruction limits and global audit budgets.',
    options: {
        plays,
        pcmSeconds,
        sampleRate,
        filter: filter || null,
        allSubtunes,
        maxSubtuneRuns,
        maxTotalCycles,
        maxPcmRuns,
    },
    summary: {
        files: records.length,
        parsed: records.filter(record => record.parsed).length,
        parseRejected: records.filter(record => !record.parsed).length,
        subtuneRunsSelected: subtuneAudits.length,
        subtuneRunsAttempted: attemptedSubtuneRuns,
        subtuneRunsSkipped: subtuneAudits.filter(audit => audit.skipped).length,
        hardwareRejected: phases.hardware || 0,
        initCompleted: subtuneAudits.filter(audit => audit.initCompleted).length,
        playCompleted: subtuneAudits.filter(audit => audit.playCompleted).length,
        exitCompleted: subtuneAudits.filter(audit => audit.exitCompleted).length,
        fullyExecuted: subtuneAudits.filter(audit => audit.fullyExecuted).length,
        filesFullyExecuted: records.filter(record => record.fullyExecuted).length,
        ymActive: subtuneAudits.filter(audit => audit.playCompleted && audit.playYmWrites > 0).length,
        silentInWindow: subtuneAudits.filter(audit => audit.silentInWindow).length,
        totalCycles,
        pcmChecked: pcmRecords.length,
        pcmSkipped: subtuneAudits.filter(audit => audit.pcm?.skipped).length,
        pcmNonSilent: pcmRecords.filter(audit => audit.pcm.nonSilent).length,
        pcmDeterministic: pcmRecords.filter(audit => audit.pcm.deterministic).length,
        phases: sortedObject(phases),
        errors: sortedObject(errors),
    },
    silentInWindowPaths: records.filter(record => record.silentInWindow).map(record => record.path),
    silentSubtunes: subtuneAudits.filter(audit => audit.silentInWindow).map(audit => ({ path: audit.path, subtune: audit.subtune })),
    controlledRejections: [
        ...records.filter(record => !record.parsed).map(record => ({ path: record.path, phase: record.phase, error: record.error })),
        ...subtuneAudits.filter(audit => !audit.fullyExecuted && !audit.skipped).map(audit => ({
            path: audit.path,
            subtune: audit.subtune,
            phase: audit.phase,
            error: audit.error,
        })),
    ],
    skippedSubtunes: subtuneAudits.filter(audit => audit.skipped).map(audit => ({
        path: audit.path,
        subtune: audit.subtune,
        error: audit.error,
    })),
    limitations: [
        'No claim of compatibility with the complete SNDH archive.',
        'No STE/DMA/Falcon emulation, ICE unpacking or cycle-accuracy claim.',
        'Zero YM writes in a bounded window is not proof of a defective file.',
        'Optional PCM checks cover only successfully executed selected subtunes and are not hardware references.',
        'The global cycle budget bounds playback slots; each init/play/exit invocation retains its production instruction limit.',
        'Run, cycle and PCM limits produce explicit skipped results instead of unbounded work.',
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
