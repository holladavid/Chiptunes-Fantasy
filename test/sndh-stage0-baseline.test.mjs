// SNDH phase 0: pin the existing production replay paths before changing the
// shared 68000 interpreter. The PCM anchors are self-generated regression
// references, not a hardware-accuracy or UADE truth claim. Only the digital
// taps are pinned, isolating replay changes from later analog-filter work.
// Historical report paths are lookup keys; current curated paths load fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
    AMIGA_HARNESS_ROOT,
    createExactProcessor,
    digitalTapHashes,
    loadAmigaTrack,
    nonFiniteSamples,
    renderExact,
    sha256
} from '../tools/lib/amiga-exact-harness.mjs';

const reportPath = path.join(AMIGA_HARNESS_ROOT, 'doc/verification/amiga/phase5-production-corpus.json');
const referenceReport = JSON.parse(readFileSync(reportPath, 'utf8'));
const representatives = [
    {
        name: 'HIP68K / original 68000 player',
        input: 'games/wings-of-death/title.hip',
        referencePath: 'wings-of-death/Wings_Of_Death-Title.hip'
    },
    {
        name: 'COSO / HIPC production control',
        input: 'games/wings-of-death/level-1.hipc',
        referencePath: 'wings-of-death/Wings_Of_Death-Level_1.hipc'
    }
];

assert.equal(referenceReport.format, 'chiptunes-fantasy-amiga-phase5-production-v1');
assert.equal(referenceReport.passed, true);
assert.equal(referenceReport.corpus.seconds, 5);
assert.equal(referenceReport.corpus.sampleRate, 48000);
assert.equal(referenceReport.corpus.blockSize, 128);

for (const { name, input, referencePath } of representatives) {
    test(`SNDH phase 0 baseline: ${name} matches its reviewed digital PCM hashes`, async () => {
        const reference = referenceReport.corpus.tracks.find(track => track.path === referencePath);
        assert.ok(reference, `Missing reviewed reference for ${input}`);
        assert.equal(reference.passed, true);

        const { track, bytes } = await loadAmigaTrack(input);
        assert.equal(sha256(bytes), reference.tuneSha256, `${input}: source fixture changed`);

        const processor = createExactProcessor(track, referenceReport.corpus.sampleRate);
        const rendered = renderExact(processor, {
            seconds: referenceReport.corpus.seconds,
            outputRate: referenceReport.corpus.sampleRate,
            blockSize: referenceReport.corpus.blockSize
        });
        const expectedHashes = Object.fromEntries(reference.taps
            .filter(tap => tap.id === 'paula' || tap.id === 'zoh')
            .map(tap => [tap.id, tap.sha256]));

        assert.equal(nonFiniteSamples(rendered), 0, `${input}: non-finite production output`);
        assert.deepEqual(digitalTapHashes(rendered), expectedHashes, `${input}: digital replay regression`);

        const a500 = rendered.taps.find(tap => tap.id === 'a500');
        assert.ok(a500.rms > 1e-5 && a500.peak > 1e-4, `${input}: inaudible control run`);
    });
}
