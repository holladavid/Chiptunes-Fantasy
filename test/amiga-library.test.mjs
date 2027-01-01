// Abnahmeberichte der Amiga-Kerne vor einem Release, und die Texte, die den Klang beschreiben.
import test from 'node:test';
import assert from 'node:assert/strict';

import { AMIGA_CORES, amigaPlaylist, loadAmigaTrack, measure, renderCore, sha256, sourceBytes, startCore } from '../tools/lib/amiga-harness.mjs';
import { releaseOnly } from './helpers/release-gate.mjs';

const json = relative => JSON.parse(sourceBytes(relative));
const sourceHash = relative => sha256(sourceBytes(relative));
const sourceText = relative => sourceBytes(relative).toString('utf8');

test('the library report covers every tune on both cores and matches the sources', { skip: releaseOnly }, () => {
    const report = json('doc/verification/amiga/library.json');
    assert.equal(report.format, 'chiptunes-fantasy-amiga-library-v2');
    assert.equal(report.passed, true);
    assert.equal(report.exactSha256, sourceHash('js/worklets/amiga/paula-exact.js'));
    assert.equal(report.fantasySha256, sourceHash('js/worklets/amiga/paula-fantasy.js'));
    assert.equal(report.playlistSha256, sourceHash('tracks/amiga/playlist.js'));
    assert.deepEqual(report.tracks.map(({ path }) => path), amigaPlaylist.map(({ path }) => path));
    for (const track of report.tracks) {
        assert.equal(track.tuneSha256, sourceHash(`tracks/amiga/${track.path}`), track.path);
        assert.deepEqual(Object.keys(track.cores), AMIGA_CORES);
        assert.ok(Object.values(track.cores).every(({ passed, isRepeatable, isRestartIdentical, isAudible, nonFinite, peak }) =>
            passed && isRepeatable && isRestartIdentical && isAudible && nonFinite === 0 && peak <= 1), track.path);
    }
});

// Die Berichte hängen nur an den Kernen selbst. Dass auch die Dateien darunter noch dieselben sind, zeigt der Klang.
test('the cores still sound like in the library report', { skip: releaseOnly }, async () => {
    const report = json('doc/verification/amiga/library.json');
    for (const path of ['games/wings-of-death/level-1.hipc', 'games/wings-of-death/title.hip', 'demoscene/guitar-slinger.mod', 'tracker-xm/turrican-2-title.xm']) {
        const track = await loadAmigaTrack(path);
        for (const core of AMIGA_CORES) {
            const { sha256: expected } = report.tracks.find(entry => entry.path === path).cores[core];
            assert.equal(measure(renderCore(startCore(core, track), report.seconds)).sha256, expected, `${core} ${path}`);
        }
    }
});

test('the browser report shows both cores behind the master stage and the LED in the UI', { skip: releaseOnly }, () => {
    const report = json('doc/verification/amiga/browser.json');
    assert.equal(report.format, 'chiptunes-fantasy-amiga-browser-v2');
    assert.equal(report.passed, true);
    assert.equal(report.exactSha256, sourceHash('js/worklets/amiga/paula-exact.js'));
    assert.equal(report.fantasySha256, sourceHash('js/worklets/amiga/paula-fantasy.js'));
    assert.equal(report.audioControllerSha256, sourceHash('js/audio/audio-controller.js'));
    assert.equal(report.registrySha256, sourceHash('js/worklets/registry.js'));
    assert.deepEqual(report.engineRuns.map(({ device, core, sampleRate }) => `${device} ${core} ${sampleRate}`), [
        'desktop paula-exact 44100', 'desktop paula-exact 48000', 'desktop paula-fantasy 48000',
        'mobile paula-exact 44100', 'mobile paula-exact 48000', 'mobile paula-fantasy 48000'
    ]);
    assert.ok(report.engineRuns.every(({ passed, errors, tracks }) => passed && errors.length === 0 && tracks.length === 4));
    assert.ok(report.engineRuns.flatMap(({ tracks }) => tracks).every(track => track.passed && track.finiteOutput && track.audible &&
        track.masterPeakWithinCeiling && track.rateMatches && track.contextRunning && track.filterCycleMatches));
    assert.equal(report.uiRuns.length, 2);
    assert.ok(report.uiRuns.every(({ passed, errors, filterCycleMatches }) => passed && errors.length === 0 && filterCycleMatches));
});

test('no text claims parts that the cores do not have', () => {
    const texts = ['js/ui/silicon/paula-8364.js', 'js/ui/silicon/base-chip.js', 'js/ui/silicon/core-labels.js', 'js/content/museum.js', 'js/content/cheatsheets.js', 'README.md', 'doc/PrePrompt.md'];
    for (const path of texts) assert.doesNotMatch(sourceText(path), /LF347|3[.,]5 ?% (bleed|crosstalk|stereo)|Hermite|Airband|Butterworth LED/i, path);
});
