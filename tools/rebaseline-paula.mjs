#!/usr/bin/env node
// Erzeugt test/fixtures/paula-exact-baseline.json neu (Regressionsanker für Paula Exact/A500).
// Die historischen Phasenberichte in doc/verification/amiga bleiben unverändert; sie belegen den
// Stand von Phase 3/4. Seit v1.6.3 (XM-Panning cos/sin, One-Shot-Low-Byte, FIR 20 kHz) weicht die
// Ausgabe bewusst davon ab. Aufruf nach gewollten DSP-Änderungen: node tools/rebaseline-paula.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
    AMIGA_HARNESS_ROOT, loadAmigaTrack, renderExact, createExactProcessor, tapHashes, digitalTapHashes, nonFiniteSamples
} from './lib/amiga-exact-harness.mjs';

const CASES = ['mod', 'xm', 'level1', 'hip68k'];
const readReport = file => JSON.parse(readFileSync(path.join(AMIGA_HARNESS_ROOT, 'doc/verification/amiga', file), 'utf8'));

async function render(report) {
    const loaded = await loadAmigaTrack(report.input);
    const options = { seconds: report.seconds, outputRate: report.sampleRate, blockSize: report.blockSize };
    const run = renderExact(createExactProcessor(loaded.track), options);
    assert.equal(nonFiniteSamples(run), 0);
    assert.deepEqual(tapHashes(renderExact(createExactProcessor(loaded.track), options)), tapHashes(run), 'nicht deterministisch');
    return run;
}

const baseline = {
    purpose: 'Regression pins for Paula Exact digital taps (phase 3 parameters) and A500 taps (phase 4 parameters); re-pinned after v1.6.3 (XM constant-power panning, one-shot low byte, 20 kHz FIR). Regenerate with node tools/rebaseline-paula.mjs',
    phase3: {},
    phase4: {}
};
for (const name of CASES) {
    baseline.phase3[name] = digitalTapHashes(await render(readReport(`phase3-exact-${name}.json`)));
    baseline.phase4[name] = tapHashes(await render(readReport(`phase4-exact-${name}.json`)));
}
const target = path.join(AMIGA_HARNESS_ROOT, 'test/fixtures/paula-exact-baseline.json');
writeFileSync(target, `${JSON.stringify(baseline, null, 2)}\n`);
console.log(`geschrieben: ${path.relative(AMIGA_HARNESS_ROOT, target)}`);
