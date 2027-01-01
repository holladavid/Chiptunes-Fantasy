// Abnahmebericht der Atari-Kerne vor einem Release, und die Texte, die den Klang beschreiben.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ATARI_CORES, atariPlaylist, loadAtariTrack, measure, renderCore, sha256, sourceBytes, startCore } from '../tools/lib/atari-harness.mjs';
import { releaseOnly } from './helpers/release-gate.mjs';

const readReport = () => JSON.parse(sourceBytes('doc/verification/atari/library.json'));
const sourceHash = relative => sha256(sourceBytes(relative));

test('the library report covers every tune on every core and matches the sources', { skip: releaseOnly }, () => {
    const report = readReport();
    assert.equal(report.format, 'chiptunes-fantasy-atari-library-v1');
    assert.equal(report.passed, true);
    for (const core of ATARI_CORES) assert.equal(report.coreSha256[core], sourceHash(`js/worklets/atari/ym-${core}.js`), core);
    assert.equal(report.playlistSha256, sourceHash('tracks/atari/playlist.js'));
    assert.deepEqual(report.tracks.map(({ path }) => path), atariPlaylist.map(({ path }) => path));
    for (const track of report.tracks) {
        assert.equal(track.tuneSha256, sourceHash(`tracks/atari/${track.path}`), track.path);
        assert.deepEqual(Object.keys(track.cores), ATARI_CORES);
        assert.ok(Object.values(track.cores).every(({ passed, isAudible, errors }) => passed && isAudible && errors.length === 0), track.path);
    }
});

// Der Bericht hängt nur an den Kernen selbst. Dass auch die Dateien darunter noch dieselben sind, zeigt der Klang.
test('the cores still sound like in the library report', { skip: releaseOnly }, async () => {
    const report = readReport();
    for (const path of ['games/wings-of-death/level-1.ym', 'games/wings-of-death/title-stfm.vgz', 'demoscene/big-demo/ace-2-digital.ym', 'demoscene/dma-sc-ucm-16-intro.sndh']) {
        const message = await loadAtariTrack(path);
        for (const core of ATARI_CORES) {
            const { sha256: expected } = report.tracks.find(entry => entry.path === path).cores[core];
            assert.equal(measure(renderCore(startCore(core, message), report.seconds)).sha256, expected, `${core} ${path}`);
        }
    }
});

test('no text claims parts that the cores do not have', () => {
    const texts = ['js/ui/silicon/ym-2149.js', 'js/ui/silicon/base-chip.js', 'js/ui/silicon/core-labels.js', 'js/content/museum.js', 'js/content/cheatsheets.js', 'README.md', 'doc/PrePrompt.md'];
    for (const path of texts) {
        assert.doesNotMatch(sourceBytes(path).toString('utf8'), /15[.,]9 ?kHz|True Lockstep|2\.000\.000|Lexicon|Dimension-D|Digital Fast|(ym-standard|sndh-exact|vgm-exact)/i, path);
    }
});
