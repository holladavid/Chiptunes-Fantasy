import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseOnly } from '../test/helpers/release-gate.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AMIGA_HARNESS_ROOT, sha256 } from '../tools/lib/amiga-exact-harness.mjs';
import { amigaPlaylist } from '../tracks/amiga/playlist.js';
import { amigaMuseumMetadata } from '../tracks/amiga/museum.js';
import { getTracklistEntries, trackRegistry } from '../tracks/index.js';

const source = relative => readFileSync(path.join(AMIGA_HARNESS_ROOT, relative));
const json = relative => JSON.parse(source(relative));
const wave2 = [
    ['games/lotus-3-breathless.mod', 66208, 'FLT4', 22, 13, 12, 'l3_cd1-breathless'],
    ['games/jaguar-xj220-moody-breeze.mod', 53044, 'M.K.', 24, 17, 12, 'moody breeze'],
    ['demoscene/enigma-a-final-hyperbase.mod', 180870, 'M.K.', 58, 41, 24, 'the_final_hyperbase'],
    ['demoscene/space-debris.mod', 347582, 'M.K.', 42, 41, 17, 'space_debris'],
    ['demoscene/global-trash-3-v2.mod', 204728, 'M.K.', 127, 64, 20, 'global trash 3 v2'],
    ['demoscene/stardust-memories.mod', 153676, 'M.K.', 31, 20, 16, 'stardust memories'],
    ['demoscene/condom-corruption.mod', 230652, 'M.K.', 45, 39, 30, 'condom_corruption'],
    ['demoscene/desert-dream-4.mod', 197038, 'M.K.', 36, 31, 22, 'desert dream-titel'],
    ['demoscene/elekfunk.mod', 224342, 'M.K.', 29, 31, 31, 'elekfunk !'],
    ['demoscene/physical-presence.mod', 285004, 'M.K.', 49, 49, 30, 'physical presence']
];

function modHeader(filename) {
    const bytes = source(`tracks/amiga/${filename}`);
    const orders = bytes[950];
    return {
        bytes,
        title: bytes.subarray(0, 20).toString('latin1').replace(/\0.*$/s, '').trim(),
        magic: bytes.toString('ascii', 1080, 1084),
        orders,
        patterns: Math.max(...bytes.subarray(952, 952 + orders)) + 1,
        usedSamples: Array.from({ length: 31 }, (_, index) => bytes.readUInt16BE(42 + index * 30))
            .filter(words => words > 1).length
    };
}

test('Kuration: 83 eindeutige Module bleiben in Games, Demoscene und Tracker-XM gruppiert', () => {
    assert.equal(amigaPlaylist.length, 83);
    assert.equal(new Set(amigaPlaylist.map(entry => entry.path)).size, 83);
    assert.equal(amigaPlaylist.filter(entry => entry.category === 'games').length, 57);
    assert.equal(amigaPlaylist.filter(entry => entry.category === 'demoscene').length, 23);
    assert.equal(amigaPlaylist.filter(entry => entry.category === 'tracker-xm').length, 3);
    for (const [filename] of wave2) assert.ok(amigaPlaylist.some(entry => entry.path === filename), filename);
    assert.ok(amigaPlaylist.some(entry => entry.path === 'tracker-xm/space-debris.xm'));
    assert.ok(amigaPlaylist.some(entry => entry.path === 'demoscene/space-debris.mod'));
    assert.ok(!amigaPlaylist.some(entry => entry.path === 'beast1.title.dw'));
});

test('Kuration: jeder Titel besitzt einen spezifischen, strukturierten Museumstext', () => {
    assert.equal(Object.keys(amigaMuseumMetadata).length, 83);
    assert.deepEqual(Object.keys(amigaMuseumMetadata).sort(), amigaPlaylist.map(entry => entry.path).sort());
    assert.equal(new Set(Object.values(amigaMuseumMetadata)).size, 83);
    for (const entry of amigaPlaylist) {
        const text = amigaMuseumMetadata[entry.path];
        assert.equal(entry.composerInfo, text);
        assert.match(text, /<strong>Historie:<\/strong>/);
        assert.match(text, /<strong>Technik &amp; Replay:<\/strong>/);
        assert.match(text, /<strong>Quellen:<\/strong>/);
        for (const match of text.matchAll(/<a\s+([^>]+)>/g)) {
            assert.match(match[1], /href="https:\/\//);
            assert.match(match[1], /target="_blank"/);
            assert.match(match[1], /rel="noopener noreferrer"/);
        }
    }
    assert.doesNotMatch(amigaMuseumMetadata['demoscene/enigma-a-final-hyperbase.mod'], /query=42146/);
    assert.match(amigaMuseumMetadata['demoscene/enigma-a-final-hyperbase.mod'], /the%20final%20hyperbase\.mod/);
});

test('Wave 2: alle zehn Dateien sind echte Vierkanal-MODs mit geprüften Binärstrukturen', () => {
    for (const [filename, bytes, magic, orders, patterns, usedSamples, title] of wave2) {
        const mod = modHeader(filename);
        assert.equal(mod.bytes.length, bytes, filename);
        assert.equal(mod.magic, magic, filename);
        assert.equal(mod.orders, orders, filename);
        assert.equal(mod.patterns, patterns, filename);
        assert.equal(mod.usedSamples, usedSamples, filename);
        assert.equal(mod.title, title, filename);
        assert.ok(['M.K.', 'M!K!', '4CHN', 'FLT4'].includes(mod.magic), filename);
    }
});

test('Kuration: Tracklist-Navigation enthält alle 83 Einträge in den drei aktuellen Gruppen', () => {
    const rootEntries = getTracklistEntries(trackRegistry.amiga);
    assert.deepEqual(rootEntries.map(entry => entry.name), ['games', 'demoscene', 'tracker-xm']);
    assert.ok(rootEntries.every(entry => entry.type === 'folder'));
    const expected = { games: 57, demoscene: 23, 'tracker-xm': 3 };
    const collectTracks = folderPath => getTracklistEntries(trackRegistry.amiga, folderPath).flatMap(entry =>
        entry.type === 'folder' ? collectTracks(entry.path) : [entry]);
    for (const folder of rootEntries) {
        const tracks = collectTracks(folder.path);
        assert.equal(tracks.length, expected[folder.name], folder.name);
        assert.ok(tracks.every(entry => entry.type === 'track'));
        assert.ok(tracks.every(entry => entry.song.path.startsWith(`${folder.path}/`)));
        assert.ok(tracks.every(entry => entry.song.composerInfo.includes('[ MUSEUM:')));
    }
});

test('Kuration: Wave-2-Quellen, Originalformate und Rechtehinweis sind dokumentiert', () => {
    const documentation = source('doc/museum/amiga-track-sources.md').toString();
    assert.match(documentation, /83 Titel/);
    assert.match(documentation, /weder Public Domain/i);
    assert.match(documentation, /the%20final%20hyperbase\.mod/);
    for (const [filename] of wave2) assert.ok(documentation.includes(filename), filename);
});

test('Kuration: separate 83-Titel-Abnahme ist bestanden und Phase 5 bleibt historisch unverändert', { skip: releaseOnly }, () => {
    const result = json('doc/verification/amiga/curation-library-corpus.json');
    assert.equal(result.format, 'chiptunes-fantasy-amiga-curation-library-v1');
    assert.equal(result.passed, true);
    assert.equal(result.corpus.trackCount, 83);
    assert.equal(result.corpus.tracks.length, 83);
    assert.deepEqual(result.corpus.tracks.map(track => track.path), amigaPlaylist.map(entry => entry.path));
    assert.deepEqual(result.corpus.formatCounts, { HIPC: 35, MOD: 45, XM: 3 });
    assert.ok(result.corpus.tracks.every(track => track.passed && track.finite && track.audible &&
        track.deterministic && track.blockIndependent && track.restartIdentical));
    assert.deepEqual(result.corpus.silentA500Tracks, []);
    assert.equal(result.performance.withinOfflineRealTimeBudget, true);
    assert.equal(result.workletSha256, sha256(source('js/worklets/amiga/paula-exact.js')));
    assert.equal(result.playlistSha256, sha256(source('tracks/amiga/playlist.js')));
    assert.equal(result.museumSha256, sha256(source('tracks/amiga/museum.js')));
    assert.equal(result.sourceDocumentationSha256, sha256(source('doc/museum/amiga-track-sources.md')));

    const phase5 = json('doc/verification/amiga/phase5-production-corpus.json');
    assert.equal(phase5.format, 'chiptunes-fantasy-amiga-phase5-production-v1');
    assert.equal(phase5.passed, true);
    assert.equal(phase5.corpus.trackCount, 45);
    assert.equal(phase5.corpus.tracks.length, 45);
    assert.deepEqual(phase5.corpus.formatCounts, { HIPC: 35, MOD: 7, XM: 3 });
    assert.ok(phase5.corpus.tracks.every(track => track.passed));
    assert.equal(phase5.performance.withinOfflineRealTimeBudget, true);
});

test('Wave 2: Condom Corruption und beide Space-Debris-Fassungen bestehen den Produktions-Stresslauf', { skip: releaseOnly }, () => {
    const result = json('doc/verification/amiga/curation-wave2-stress.json');
    assert.equal(result.format, 'chiptunes-fantasy-amiga-wave2-stress-v1');
    assert.equal(result.passed, true);
    assert.equal(result.workletSha256, sha256(source('js/worklets/amiga/paula-exact.js')));
    assert.equal(result.playlistSha256, sha256(source('tracks/amiga/playlist.js')));

    const condom = result.condomCorruption;
    assert.equal(condom.passed, true);
    assert.ok(Object.values(condom.checks).every(Boolean));
    assert.equal(condom.tuneSha256, sha256(source(`tracks/amiga/${condom.path}`)));
    assert.equal(condom.channels, 4);
    assert.equal(condom.seconds, 210);
    assert.equal(condom.visitedOrders, 45);
    assert.equal(condom.visitedRows, 64);
    assert.deepEqual(condom.observedSpeeds, [3, 6]);
    assert.ok(condom.observedTempos.length >= 2);
    assert.ok(condom.inventory.effects['0F'] > 0 && condom.inventory.effects['0C'] > 0);
    assert.ok(condom.taps.every(tap => tap.nonFiniteSamples === 0 && tap.rms > 0));

    assert.equal(result.spaceDebris.mod.path, 'demoscene/space-debris.mod');
    assert.equal(result.spaceDebris.mod.type, 'MOD');
    assert.equal(result.spaceDebris.mod.channels, 4);
    assert.equal(result.spaceDebris.xm.path, 'tracker-xm/space-debris.xm');
    assert.equal(result.spaceDebris.xm.type, 'XM');
    assert.equal(result.spaceDebris.xm.channels, 32);
    for (const version of Object.values(result.spaceDebris)) {
        assert.equal(version.passed, true);
        assert.equal(version.finite, true);
        assert.equal(version.audible, true);
        assert.equal(version.tuneSha256, sha256(source(`tracks/amiga/${version.path}`)));
        assert.ok(version.taps.every(tap => tap.nonFiniteSamples === 0 && tap.rms > 0));
    }
});

test('Kuration: Amiga-Browser- und Master-DSP-Abnahme ist bestanden und quellgebunden', { skip: releaseOnly }, () => {
    const result = json('doc/verification/amiga/curation-browser.json');
    assert.equal(result.format, 'chiptunes-fantasy-amiga-curation-browser-v1');
    assert.equal(result.passed, true);
    assert.equal(result.workletSha256, sha256(source('js/worklets/amiga/paula-exact.js')));
    assert.equal(result.audioControllerSha256, sha256(source('js/audio/audio-controller.js')));
    assert.equal(result.playlistSha256, sha256(source('tracks/amiga/playlist.js')));
    assert.equal(result.museumSha256, sha256(source('tracks/amiga/museum.js')));
    assert.equal(result.engineRuns.length, 4);
    assert.deepEqual(result.engineRuns.map(run => `${run.device}:${run.sampleRate}`), [
        'desktop:44100', 'desktop:48000', 'mobile:44100', 'mobile:48000'
    ]);
    const expectedTracks = [
        'demoscene/condom-corruption.mod',
        'demoscene/space-debris.mod',
        'tracker-xm/space-debris.xm'
    ];
    for (const run of result.engineRuns) {
        assert.equal(run.passed, true);
        assert.deepEqual(run.errors, []);
        assert.deepEqual(run.tracks.map(track => track.path), expectedTracks);
        assert.deepEqual(run.tracks.map(track => track.channels), [4, 4, 32]);
        assert.ok(run.tracks.every(track => track.passed && track.finiteOutput && track.audible &&
            track.masterPeakWithinCeiling && track.output.peak <= 1.001));
    }
    assert.deepEqual(result.uiRuns.map(run => run.device), ['desktop', 'mobile']);
    for (const run of result.uiRuns) {
        assert.equal(run.passed, true);
        assert.deepEqual(run.errors, []);
        assert.equal(run.contextState, 'running');
        assert.equal(run.activeTrack.includes('demoscene/condom-corruption.mod'), true);
        assert.equal(run.museum, '[ MUSEUM: TRAVOLTA / SPACEBALLS — STATE OF THE ART / CONDOM CORRUPTION (1992) ]');
        assert.equal(run.documentWidth, run.viewportWidth);
        assert.ok(run.output.peak <= 1.001 && run.output.rms > 0 && run.output.nonFinite === 0);
        assert.ok(source(run.screenshot).length > 0);
    }
});
