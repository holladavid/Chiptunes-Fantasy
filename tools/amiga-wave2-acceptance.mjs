// Long-form ProTracker timing and Space Debris A/B regression acceptance.
//   node tools/amiga-wave2-acceptance.mjs \
//     --report doc/verification/amiga/curation-wave2-stress.json
// Offline production-worklet measurements before the separate browser master DSP.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
    AMIGA_HARNESS_ROOT, loadAmigaTrack, createExactProcessor, renderExact,
    nonFiniteSamples, sha256
} from './lib/amiga-exact-harness.mjs';

const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index];
    if (!key?.startsWith('--') || index + 1 >= process.argv.length) throw new Error(`Ungültiges Argument: ${key}`);
    args.set(key.slice(2), process.argv[index + 1]);
}
const sourceHash = relative => sha256(readFileSync(path.join(AMIGA_HARNESS_ROOT, relative)));
const compactTaps = run => run.taps.map(tap => ({
    id: tap.id, sha256: tap.sha256, rms: tap.rms, peak: tap.peak,
    nonFiniteSamples: tap.nonFiniteSamples
}));
const effectInventory = track => {
    const effects = {};
    const speeds = {};
    const tempos = {};
    for (const pattern of track.patterns) {
        for (let offset = 0; offset < pattern.data.length; offset += 6) {
            const effect = pattern.data[offset + 4];
            const param = pattern.data[offset + 5];
            if (effect === 0 && param === 0) continue;
            const key = effect.toString(16).toUpperCase().padStart(2, '0');
            effects[key] = (effects[key] || 0) + 1;
            if (effect === 0x0F && param > 0) {
                const target = param < 32 ? speeds : tempos;
                target[param] = (target[param] || 0) + 1;
            }
        }
    }
    return { effects, speeds, tempos };
};

async function renderAb(pathname, seconds) {
    const loaded = await loadAmigaTrack(pathname);
    const run = renderExact(createExactProcessor(loaded.track, 48000), {
        seconds, outputRate: 48000, blockSize: 128
    });
    const a500 = run.taps.find(tap => tap.id === 'a500');
    const result = {
        path: pathname,
        tuneSha256: sha256(loaded.bytes),
        type: loaded.track.type,
        channels: loaded.track.numChannels,
        seconds,
        finite: nonFiniteSamples(run) === 0,
        audible: a500.rms > 1e-5 && a500.peak > 1e-4,
        taps: compactTaps(run)
    };
    result.passed = result.finite && result.audible;
    return result;
}

const condomLoaded = await loadAmigaTrack('demoscene/condom-corruption.mod');
const condomProcessor = createExactProcessor(condomLoaded.track, 48000);
const originalTick = condomProcessor.processTrackerTick;
const visitedOrders = new Set();
const visitedRows = new Set();
const observedSpeeds = new Set();
const observedTempos = new Set();
let trackerTicks = 0;
condomProcessor.processTrackerTick = function (...tickArgs) {
    const order = this.currentOrder;
    const row = this.currentRow;
    if (order < this.songLength) {
        visitedOrders.add(order);
        visitedRows.add(row);
    }
    const result = originalTick.apply(this, tickArgs);
    trackerTicks++;
    observedSpeeds.add(this.speed);
    observedTempos.add(this.bpm);
    return result;
};
const condomRun = renderExact(condomProcessor, {
    seconds: 210, outputRate: 48000, blockSize: 128
});
const condomA500 = condomRun.taps.find(tap => tap.id === 'a500');
const condom = {
    path: 'demoscene/condom-corruption.mod',
    tuneSha256: sha256(condomLoaded.bytes),
    channels: condomLoaded.track.numChannels,
    seconds: 210,
    trackerTicks,
    visitedOrders: visitedOrders.size,
    visitedRows: visitedRows.size,
    observedSpeeds: [...observedSpeeds].sort((a, b) => a - b),
    observedTempos: [...observedTempos].sort((a, b) => a - b),
    finalTransport: {
        order: condomProcessor.currentOrder,
        row: condomProcessor.currentRow,
        tick: condomProcessor.currentTick,
        speed: condomProcessor.speed,
        bpm: condomProcessor.bpm
    },
    inventory: effectInventory(condomLoaded.track),
    finite: nonFiniteSamples(condomRun) === 0,
    audible: condomA500.rms > 1e-5,
    taps: compactTaps(condomRun)
};
condom.checks = {
    fourChannels: condom.channels === 4,
    finite: condom.finite,
    audible: condom.audible,
    completeOrderPass: condom.visitedOrders === 45,
    allPatternRows: condom.visitedRows === 64,
    proTrackerSpeeds: JSON.stringify(condom.observedSpeeds) === JSON.stringify([3, 6]),
    tempoRamp: condom.observedTempos.length === 11 && condom.observedTempos[0] === 133 &&
        condom.observedTempos.at(-1) === 184,
    loopContinues: condom.finalTransport.order > 0 && condom.finalTransport.order < 45,
    effectCoverage: condom.inventory.effects['0F'] === 90 && condom.inventory.effects['0E'] === 543 &&
        condom.inventory.effects['09'] === 286 && condom.inventory.effects['0D'] === 10
};
condom.passed = Object.values(condom.checks).every(Boolean);
console.log(`Condom Corruption: ${condom.passed ? 'PASS' : 'FAIL'} ticks=${trackerTicks} orders=${visitedOrders.size}`);

const spaceMod = await renderAb('demoscene/space-debris.mod', 8);
const spaceXm = await renderAb('tracker-xm/space-debris.xm', 8);
spaceMod.passed = spaceMod.passed && spaceMod.channels === 4;
spaceXm.passed = spaceXm.passed && spaceXm.channels === 32;
console.log(`Space Debris MOD/XM: ${spaceMod.passed && spaceXm.passed ? 'PASS' : 'FAIL'} channels=${spaceMod.channels}/${spaceXm.channels}`);

const report = {
    format: 'chiptunes-fantasy-amiga-wave2-stress-v1',
    referenceStatus: 'Offline production-worklet regression before master DSP; no hardware/UADE or browser-clipping claim.',
    sampleRate: 48000,
    workletSha256: sourceHash('js/worklets/amiga/paula-exact.js'),
    playlistSha256: sourceHash('tracks/amiga/playlist.js'),
    condomCorruption: condom,
    spaceDebris: { mod: spaceMod, xm: spaceXm }
};
report.passed = condom.passed && spaceMod.passed && spaceXm.passed;
const filename = path.resolve(AMIGA_HARNESS_ROOT, args.get('report') || 'doc/verification/amiga/curation-wave2-stress.json');
mkdirSync(path.dirname(filename), { recursive: true });
writeFileSync(filename, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, condom: condom.checks, spaceDebris: {
    mod: { channels: spaceMod.channels, passed: spaceMod.passed },
    xm: { channels: spaceXm.channels, passed: spaceXm.passed }
} }, null, 2));
if (!report.passed) process.exitCode = 1;
