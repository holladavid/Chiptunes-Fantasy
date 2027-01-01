import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseOnly } from './helpers/release-gate.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SID_SLDB } from '../js/content/songlengths.js';
import { c64Playlist, c64TrackPaths } from '../tracks/c64/playlist.js';
import { c64MuseumMetadata } from '../tracks/c64/museum.js';
import { getTracklistEntries, searchTracks, trackRegistry } from '../tracks/index.js';
import { appSha256 } from '../tools/lib/app-hash.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = relative => readFileSync(path.join(root, relative));
const json = relative => JSON.parse(source(relative));
const digest = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex');
const normalizedKey = filename => filename.split('/').pop().toLowerCase()
    .replace('.sid', '').replace(/[\s_-]/g, '');

const wave2 = [
    ['games/international-karate.sid', 'International Karate', 'Rob Hubbard', '1986 System 3', 1, [645]],
    ['games/mutants.sid', 'Mutants', 'Fred Gray', '1987 Ocean', 2, [250, 140]],
    ['games/deflektor.sid', 'Deflektor', 'Ben Daglish', '1987 Gremlin Graphics', 1, [171]],
    ['games/cybernoid.sid', 'Cybernoid', 'Jeroen Tel', '1988 Hewson', 2, [400, 12]],
    ['games/r-type.sid', 'R-Type', 'Chris Hülsbeck & Ramiro Vaca', '1988 Activision', 14,
        [131, 36, 26, 54, 36, 62, 31, 20, 41, 31, 36, 19, 6, 8]],
    ['demoscene/the-alibi.sid', 'The Alibi', 'Thomas E. Petersen (Laxity)', '1990 Maniacs of Noise', 1, [196]],
    ['demoscene/second-reality-part-1.sid', '2nd Reality (part 1)', 'Tammo Hinrichs (KB)', '1997 Smash Designs', 1, [97]],
    ['demoscene/fanta-in-space.sid', 'Fanta in Space', 'Alexander Rotzsch (Fanta)', '2008 Fanta', 1, [176]],
    ['demoscene/a-mind-is-born.sid', 'A Mind Is Born', 'Linus Åkesson (lft)', '2017 lft', 1, [136.527]]
];

const wave3 = [
    ['games/forbidden-forest.sid', 18, 1],
    ['games/thing-on-a-spring.sid', 17, 1],
    ['games/yie-ar-kung-fu.sid', 19, 19],
    ['games/green-beret.sid', 21, 1],
    ['games/spellbound.sid', 13, 1],
    ['games/warhawk.sid', 18, 1],
    ['games/knucklebusters.sid', 11, 2],
    ['games/trap.sid', 2, 1],
    ['games/driller.sid', 2, 1],
    ['games/krakout.sid', 22, 1],
    ['games/auf-wiedersehen-monty.sid', 13, 1],
    ['games/barbarian.sid', 12, 1],
    ['games/skate-or-die-intro.sid', 1, 1],
    ['games/times-of-lore.sid', 11, 1],
    ['games/tetris.sid', 1, 1]
];

function header(relative) {
    const bytes = source(relative);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const text = offset => bytes.subarray(offset, offset + 32).toString('latin1')
        .replace(/\0.*$/s, '').trim();
    return {
        bytes,
        magic: bytes.toString('ascii', 0, 4),
        version: view.getUint16(4, false),
        dataOffset: view.getUint16(6, false),
        initAddress: view.getUint16(10, false),
        playAddress: view.getUint16(12, false),
        songs: view.getUint16(14, false),
        startSong: view.getUint16(16, false),
        speed: view.getUint32(18, false),
        flags: view.getUint16(118, false),
        title: text(22),
        author: text(54),
        released: text(86)
    };
}

test('Kuration: 82 eindeutige Einträge bleiben in ihren kuratierten Systemgruppen', () => {
    assert.equal(c64Playlist.length, 82);
    assert.equal(c64TrackPaths.length, 82);
    assert.equal(new Set(c64TrackPaths).size, 82);
    assert.deepEqual(c64Playlist.map(entry => entry.path), c64TrackPaths);
    assert.ok(c64TrackPaths.every(filename => filename.endsWith('.sid')));
    assert.equal(c64TrackPaths.filter(filename => filename.startsWith('games/')).length, 65);
    assert.equal(c64TrackPaths.filter(filename => filename.startsWith('musicdisks/')).length, 3);
    assert.equal(c64TrackPaths.filter(filename => filename.startsWith('demoscene/')).length, 13);
    assert.deepEqual(c64TrackPaths.filter(filename => filename.startsWith('tests/')), ['tests/sid-emulation-test.sid']);
    for (const [filename] of [...wave2, ...wave3]) assert.ok(c64TrackPaths.includes(filename), filename);
    assert.equal(searchTracks(trackRegistry.c64, 'SID Emulation Test Suite')[0].song.path,
        'tests/sid-emulation-test.sid');
});

test('Kuration: jeder Titel besitzt einen eigenen strukturierten Museumstext mit sicheren Quellenlinks', () => {
    assert.equal(Object.keys(c64MuseumMetadata).length, 82);
    assert.deepEqual(Object.keys(c64MuseumMetadata).sort(), [...c64TrackPaths].sort());
    assert.equal(new Set(Object.values(c64MuseumMetadata)).size, 82);
    for (const entry of c64Playlist) {
        const museumText = c64MuseumMetadata[entry.path];
        assert.equal(entry.composerInfo, museumText);
        assert.ok(entry.listTitle, entry.path);
        assert.doesNotMatch(entry.listTitle, /LOAD SID|\.sid$/i);
        assert.match(museumText, /<h3>\[ MUSEUM: .+ \]<\/h3>/);
        assert.match(museumText, /<strong>Historie:<\/strong>/);
        assert.match(museumText, /<strong>SID &amp; Replay:<\/strong>/);
        assert.match(museumText, /<strong>Quellen:<\/strong>/);
        for (const match of museumText.matchAll(/<a\s+([^>]+)>/g)) {
            assert.match(match[1], /href="https:\/\//);
            assert.match(match[1], /target="_blank"/);
            assert.match(match[1], /rel="noopener noreferrer"/);
        }
    }
});

test('Wave 2: sichtbare Titel, Autoren und Subsongzahlen folgen den gelieferten SID-Headern', () => {
    for (const [filename, title, author, released, songs, lengths] of wave2) {
        const sid = header(`tracks/c64/${filename}`);
        const entry = c64Playlist.find(item => item.path === filename);
        assert.ok(entry, filename);
        assert.equal(sid.title, title, filename);
        assert.equal(sid.author, author, filename);
        assert.equal(sid.released, released, filename);
        assert.equal(sid.songs, songs, filename);
        assert.equal(sid.startSong, 1, filename);
        assert.deepEqual(SID_SLDB[normalizedKey(filename)].lengths, lengths, filename);
        assert.ok(entry.composerInfo.includes(title === '2nd Reality (part 1)' ? 'Second Reality' : title), filename);
    }
    assert.equal(header('tracks/c64/demoscene/fanta-in-space.sid').magic, 'RSID');
    assert.equal(header('tracks/c64/demoscene/a-mind-is-born.sid').magic, 'RSID');
    assert.doesNotMatch(c64MuseumMetadata['demoscene/fanta-in-space.sid'], /Pex|Mahoney — FANTA/);
    assert.match(c64MuseumMetadata['demoscene/fanta-in-space.sid'], /Alexander Rotzsch/);
});

test('Wave 3: Header, Start-Subsongs, Songlängen und Quellen der 15 Neuzugänge stimmen überein', () => {
    const documentation = source('doc/museum/c64-track-sources.md').toString();
    for (const [filename, songs, startSong] of wave3) {
        const sid = header(`tracks/c64/${filename}`);
        assert.equal(sid.songs, songs, filename);
        assert.equal(sid.startSong, startSong, filename);
        assert.equal(SID_SLDB[normalizedKey(filename)].lengths.length, songs, filename);
        assert.ok(documentation.includes(filename), filename);
        assert.ok(c64MuseumMetadata[filename], filename);
    }
    assert.equal(header('tracks/c64/games/forbidden-forest.sid').magic, 'PSID');
    assert.equal(header('tracks/c64/games/skate-or-die-intro.sid').magic, 'RSID');
    assert.equal(header('tracks/c64/games/skate-or-die-intro.sid').playAddress, 0);
    assert.equal(header('tracks/c64/games/tetris.sid').magic, 'RSID');
    assert.equal(SID_SLDB.knucklebusters.lengths[0], 1002);
    assert.equal(SID_SLDB.tetris.lengths[0], 1542);
});

test('Shades: Wettbewerbssieg, Soundmonitor-Geschichte und filterkorrigierte HVSC-Datei sind nachvollziehbar', () => {
    const filename = 'musicdisks/shades.sid';
    const sid = header(`tracks/c64/${filename}`);
    const entry = c64Playlist.find(item => item.path === filename);
    const text = c64MuseumMetadata[filename];
    assert.ok(entry);
    assert.equal(entry.listTitle, 'Shades');
    assert.equal(searchTracks(trackRegistry.c64, 'Shades')[0].song.path, filename);
    assert.equal(sid.magic, 'PSID');
    assert.equal(sid.version, 2);
    assert.equal(sid.title, 'Shades (filter corrected)');
    assert.equal(sid.author, 'Chris Hülsbeck');
    assert.equal(sid.released, '1986 Markt & Technik');
    assert.equal(sid.songs, 1);
    assert.equal(sid.startSong, 1);
    assert.equal(sid.initAddress, 0x7000);
    assert.equal(sid.playAddress, 0x742e);
    assert.equal(sid.speed, 1);
    assert.equal(sid.flags, 0x14);
    assert.equal(sid.bytes.length, 11070);
    assert.equal(digest('sha256', sid.bytes), 'ac7c91d0c4fef41bbc9d9e50840492269151075727efa7182a68dc1a26f1d708');
    assert.equal(digest('md5', sid.bytes), 'c0420cd35bcef4cef55bb8cb80ef1add');
    assert.deepEqual(SID_SLDB.shades.lengths, [298.5]);
    for (const expected of ['64’er', 'Platz 1', 'Hexadezimalwerte', 'Maschinensprachemonitor',
        'Soundmonitor', 'Filterkorrektur', 'kein Remix', '4:58,5', '6581', 'CIA-Timing']) {
        assert.ok(text.includes(expected), expected);
    }
    const documentation = source('doc/museum/c64-track-sources.md').toString();
    assert.ok(documentation.includes('Shades_filter_corrected.sid'));
    assert.ok(documentation.includes('c0420cd35bcef4cef55bb8cb80ef1add'));
});

test('Kuration: Songlength-Schlüssel und Subsonglisten passen zu allen lokalen SID-Dateien', () => {
    assert.equal(Object.keys(SID_SLDB).length, 81);
    for (const filename of c64TrackPaths) {
        const sid = header(`tracks/c64/${filename}`);
        assert.ok(['PSID', 'RSID'].includes(sid.magic), filename);
        assert.ok(sid.songs > 0, filename);
        assert.ok(sid.startSong >= 1 && sid.startSong <= sid.songs, filename);
        const key = normalizedKey(filename);
        const lengths = SID_SLDB[key]?.lengths;
        if (filename === 'demoscene/transcend-the-game.sid') {
            assert.equal(lengths, undefined);
            continue;
        }
        assert.ok(lengths, `${filename}: fehlender normalisierter Schlüssel ${key}`);
        assert.equal(lengths.length, sid.songs, filename);
        assert.ok(lengths.every(length => Number.isFinite(length) && length > 0), filename);
    }
    assert.equal(SID_SLDB.rambofirstbloodpartii.lengths.length, 23);
    assert.deepEqual(SID_SLDB.playhorse.lengths, [118, 153]);
    assert.equal(SID_SLDB.internationalkarate.lengths[0], 645);
    assert.equal(SID_SLDB.amindisborn.lengths[0], 136.527);
});

test('Kuration: Tracklist-Navigation bildet alle vier aktuellen C64-Gruppen ab', () => {
    const rootEntries = getTracklistEntries(trackRegistry.c64);
    assert.deepEqual(rootEntries.map(entry => entry.name), ['games', 'musicdisks', 'demoscene', 'tests']);
    assert.ok(rootEntries.every(entry => entry.type === 'folder'));
    const expected = { games: 65, musicdisks: 3, demoscene: 13, tests: 1 };
    for (const folder of rootEntries) {
        const tracks = getTracklistEntries(trackRegistry.c64, folder.path);
        assert.equal(tracks.length, expected[folder.name], folder.name);
        assert.ok(tracks.every(entry => entry.type === 'track'));
        assert.ok(tracks.every(entry => entry.song.path.startsWith(`${folder.path}/`)));
        assert.ok(tracks.every(entry => entry.song.composerInfo.includes('[ MUSEUM:')));
    }
});

test('Kuration: Wave-2-/Wave-3-Quellen und Rechtehinweis sind dokumentiert', () => {
    const documentation = source('doc/museum/c64-track-sources.md').toString();
    assert.match(documentation, /82 Einträge/);
    assert.match(documentation, /HVSC #85/);
    assert.match(documentation, /weder Public Domain/i);
    assert.match(documentation, /F\/Fanta\/Fanta_in_Space\.sid/);
    for (const [filename] of wave2) assert.ok(documentation.includes(filename), filename);
});

test('Kuration: separate 82-Titel-Audioabnahme ist bestanden und an die ausgelieferten Quellen gebunden', { skip: releaseOnly }, () => {
    const result = json('doc/verification/c64/curation-library-corpus.json');
    assert.equal(result.format, 'chiptunes-fantasy-c64-curation-library-v1');
    assert.equal(result.passed, true);
    assert.equal(result.engine, 'exact');
    assert.equal(result.processor, 'sid-exact-processor');
    assert.equal(result.corpus.trackCount, 82);
    assert.equal(result.corpus.tracks.length, 82);
    assert.deepEqual(result.corpus.tracks.map(track => track.path), c64TrackPaths);
    assert.equal(Object.values(result.corpus.formatCounts).reduce((sum, count) => sum + count, 0), 82);
    assert.ok(result.corpus.tracks.every(track => track.passed && track.finite && track.audible &&
        track.deterministic && track.blockIndependent && track.restartIdentical));
    assert.ok(result.corpus.tracks.every(({ otherCores }) => ['fantasy', 'bladerunner', 'simple'].every(core => otherCores[core].passed)));
    assert.deepEqual(result.corpus.silentTracks, []);
    const shades = result.corpus.tracks.find(track => track.path === 'musicdisks/shades.sid');
    assert.equal(shades.discardSeconds, 5);
    assert.ok(shades.audible && shades.metrics.rms > 0.05);
    assert.equal(result.performance.withinOfflineRealTimeBudget, true);
    assert.equal(result.workletSha256, digest('sha256', source('js/worklets/c64/sid-exact.js')));
    assert.equal(result.playlistSha256, digest('sha256', source('tracks/c64/playlist.js')));
    assert.equal(result.museumSha256, digest('sha256', source('tracks/c64/museum.js')));
    assert.equal(result.sourceDocumentationSha256, digest('sha256', source('doc/museum/c64-track-sources.md')));
    assert.equal(result.songlengthsSha256, digest('sha256', source('js/content/songlengths.js')));
});

test('Wave 2: RSID-Stressläufe sichern NMI-/Digi-Aktivität sowie A Minds vollständiges Ende', { skip: releaseOnly }, () => {
    const result = json('doc/verification/c64/curation-wave2-stress.json');
    assert.equal(result.format, 'chiptunes-fantasy-c64-wave2-stress-v1');
    assert.equal(result.passed, true);
    assert.equal(result.workletSha256, digest('sha256', source('js/worklets/c64/sid-exact.js')));
    assert.equal(result.cpuSha256, digest('sha256', source('js/worklets/lib/cpu6502.js')));
    const fanta = result.tracks.find(track => track.path === 'demoscene/fanta-in-space.sid');
    const mind = result.tracks.find(track => track.path === 'demoscene/a-mind-is-born.sid');
    assert.ok(fanta?.passed && Object.values(fanta.checks).every(Boolean));
    assert.ok(fanta.nmiCount > 1000 && fanta.registerWrites > 10000 && fanta.d418Writes > 100);
    assert.ok(mind?.passed && Object.values(mind.checks).every(Boolean));
    assert.equal(mind.seconds, 142);
    assert.equal(mind.endJump.target, 0x0048);
    assert.equal(mind.finalGlobalBar, 0x40);
    assert.equal(mind.afterEnd.registerWrites, 0);
    assert.equal(mind.afterEnd.irqCount, 0);
});

test('Kuration: reale Desktop-/Mobil-Wiedergabe ist bestanden und quellgebunden', { skip: releaseOnly }, () => {
    const result = json('doc/verification/c64/curation-browser.json');
    assert.equal(result.format, 'chiptunes-fantasy-c64-curation-browser-v2');
    assert.equal(result.passed, true);
    assert.equal(result.appSha256, appSha256(root));
    assert.equal(result.workletSha256, digest('sha256', source('js/worklets/c64/sid-exact.js')));
    assert.equal(result.cpuSha256, digest('sha256', source('js/worklets/lib/cpu6502.js')));
    assert.equal(result.playlistSha256, digest('sha256', source('tracks/c64/playlist.js')));
    assert.equal(result.museumSha256, digest('sha256', source('tracks/c64/museum.js')));
    assert.equal(result.songlengthsSha256, digest('sha256', source('js/content/songlengths.js')));
    assert.deepEqual(result.runs.map(run => run.device), ['desktop', 'mobile']);
    const expectedTracks = [
        'games/ocean-loader-2.sid',
        'demoscene/comaland-100-facetime.sid',
        'games/commando.sid',
        'musicdisks/shades.sid',
        'demoscene/fanta-in-space.sid',
        'demoscene/a-mind-is-born.sid',
        'games/forbidden-forest.sid',
        'games/thing-on-a-spring.sid',
        'games/yie-ar-kung-fu.sid',
        'games/green-beret.sid',
        'games/spellbound.sid',
        'games/warhawk.sid',
        'games/knucklebusters.sid',
        'games/trap.sid',
        'games/driller.sid',
        'games/krakout.sid',
        'games/auf-wiedersehen-monty.sid',
        'games/barbarian.sid',
        'games/skate-or-die-intro.sid',
        'games/times-of-lore.sid',
        'games/tetris.sid'
    ];
    for (const run of result.runs) {
        assert.equal(run.passed, true);
        assert.deepEqual(run.errors, []);
        assert.equal(run.rootTracks, 0);
        assert.deepEqual(run.rootFolders, ['[DIR] games/', '[DIR] musicdisks/', '[DIR] demoscene/', '[DIR] tests/']);
        assert.equal(run.gameTracks, 65);
        assert.equal(run.musicdiskTracks, 3);
        assert.equal(run.demoTracks, 13);
        assert.equal(run.layout.documentWidth, run.layout.viewportWidth);
        assert.equal(run.layout.museumVisible, true);
        assert.deepEqual(run.tracks.map(track => track.path), expectedTracks);
        const shades = run.tracks.find(track => track.path === 'musicdisks/shades.sid');
        assert.equal(shades.auditionMilliseconds, 6500);
        assert.equal(shades.timeTotal, '04:58');
        assert.ok(shades.audible && shades.output.rms > 0.01);
        assert.ok(run.tracks.every(track => track.passed && track.contextRunning && track.workletConnected &&
            track.finiteOutput && track.audible && track.masterPeakWithinCeiling && track.safeSourceLinks &&
            track.museumMatches && track.activeTrackMatches));
        assert.ok(source(run.screenshot).length > 0);
    }
});
