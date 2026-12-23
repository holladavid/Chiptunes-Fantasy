import test from 'node:test';
import assert from 'node:assert/strict';

import { getTracklistEntries, searchTracks, trackRegistry } from '../tracks/index.js';

const walk = (songs, directory = '') => getTracklistEntries(songs, directory)
    .flatMap(entry => (entry.type === 'folder' ? walk(songs, entry.path) : [entry]));
const folderNames = (songs, directory = '') => getTracklistEntries(songs, directory)
    .filter(entry => entry.type === 'folder').map(entry => entry.name);

test('Each system opens with its category folders and every track is reachable exactly once', () => {
    const expectedRoots = {
        c64: ['games', 'musicdisks', 'demoscene', 'tests'],
        amiga: ['games', 'demoscene', 'tracker-xm'],
        atari: ['games', 'demoscene']
    };
    for (const [system, songs] of Object.entries(trackRegistry)) {
        const root = getTracklistEntries(songs);
        assert.ok(root.every(entry => entry.type === 'folder'), `${system}: lose Tracks im Wurzelverzeichnis`);
        assert.deepEqual(folderNames(songs), expectedRoots[system], system);

        const reachable = walk(songs);
        assert.equal(reachable.length, songs.length, `${system}: nicht jeder Track ist über die Ordner erreichbar`);
        assert.equal(new Set(reachable.map(entry => entry.song.path)).size, songs.length, `${system}: doppelte Pfade`);
    }
});

test('Amiga tracklist shows game folders and navigates their tracks', () => {
    assert.deepEqual(
        folderNames(trackRegistry.amiga, 'games').sort(),
        ['amberstar', 'dragonflight', 'giana-sisters', 'wings-of-death']
    );

    for (const [folder, composer] of [['amberstar', /Jochen Hippel/i], ['dragonflight', /Jochen Hippel/i],
        ['wings-of-death', /Jochen Hippel/i], ['giana-sisters', /Thomas Lopatic/i]]) {
        const directory = `games/${folder}`;
        const entries = getTracklistEntries(trackRegistry.amiga, directory);
        assert.ok(entries.length > 0, directory);
        assert.ok(entries.every(entry => entry.type === 'track'), directory);
        assert.ok(entries.every(entry => entry.song.path.startsWith(`${directory}/`)), directory);
        assert.ok(entries.every(entry => composer.test(entry.song.composerInfo)), directory);
    }

    const giana = getTracklistEntries(trackRegistry.amiga, 'games/giana-sisters');
    assert.deepEqual(giana.map(entry => entry.song.listTitle), [
        'Title Screen', 'Get Ready!', 'In-Game 1 – Ground', 'In-Game 2 – Cave'
    ]);
    const wings = getTracklistEntries(trackRegistry.amiga, 'games/wings-of-death');
    assert.ok(wings.some(entry => entry.song.path === 'games/wings-of-death/title.hip'));
    assert.ok(wings.some(entry => entry.song.path === 'games/wings-of-death/level-1.hipc'));
});

test('Atari game and demo folders keep their tracks below their own directory', () => {
    for (const root of ['games', 'demoscene']) {
        const folders = folderNames(trackRegistry.atari, root);
        assert.ok(folders.length > 0, root);
        for (const folder of folders) {
            const directory = `${root}/${folder}`;
            const entries = walk(trackRegistry.atari, directory);
            assert.ok(entries.length > 0, directory);
            assert.ok(entries.every(entry => entry.song.path.startsWith(`${directory}/`)), directory);
        }
    }
    const xenon = getTracklistEntries(trackRegistry.atari, 'games/xenon');
    assert.deepEqual(xenon.map(entry => entry.song.listTitle), ['Titel', 'Ingame', 'End-of-Level-Battle']);
});

test('Logical Atari paths equal their physical source paths', () => {
    for (const song of trackRegistry.atari) {
        assert.equal(song.sourcePath, song.path, song.path);
    }
    assert.ok(trackRegistry.atari.some(song => song.path === 'games/wings-of-death/title-stfm.vgz'));
});

test('All systems expose curated song titles instead of loader or filename labels', () => {
    for (const [system, songs] of Object.entries(trackRegistry)) {
        for (const song of songs) {
            assert.ok(song.listTitle, `${system}: ${song.path}`);
            assert.doesNotMatch(song.listTitle, /LOAD (?:SID|PROTRACKER|FASTTRACKER|HIPPEL|WHITTAKER)/i, song.path);
        }
    }

    assert.equal(trackRegistry.c64.find(song => song.path === 'musicdisks/compilation-iii.sid').listTitle, 'Compilation III');
    assert.equal(trackRegistry.amiga.find(song => song.path === 'demoscene/guitar-slinger.mod').listTitle, 'Guitar Slinger');
    assert.equal(
        trackRegistry.amiga.find(song => song.path === 'games/wings-of-death/level-1.hipc').listTitle,
        'Level 1 – Over the Trees'
    );
});

test('Archive search finds nested tracks with normalized title and path terms', () => {
    const wingsTracks = searchTracks(trackRegistry.atari, 'wings of death');
    const directWings = wingsTracks.filter(entry => entry.song.path.startsWith('games/wings-of-death/'));
    assert.ok(directWings.length >= 10);
    // Treffer im Pfad stehen vor Treffern, die nur in der Museumskarte erwähnt werden.
    assert.deepEqual(wingsTracks.slice(0, directWings.length).map(entry => entry.song.path), directWings.map(entry => entry.song.path));

    const gwensLament = searchTracks(trackRegistry.amiga, 'Gwens Lament');
    assert.ok(gwensLament.length >= 1);
    assert.equal(gwensLament[0].song.path, 'games/amberstar/gwens-lament.hipc');
    assert.equal(gwensLament[0].song.listTitle, 'Gwen’s Lament');

    const compilation = searchTracks(trackRegistry.c64, 'Compilation III');
    assert.equal(compilation[0].song.path, 'musicdisks/compilation-iii.sid');
    assert.equal(compilation[0].song.listTitle, 'Compilation III');
    const guitarSlinger = searchTracks(trackRegistry.amiga, 'Guitar Slinger');
    assert.equal(guitarSlinger[0].song.path, 'demoscene/guitar-slinger.mod');
    const giana = searchTracks(trackRegistry.amiga, 'Giana Sisters');
    assert.equal(giana.length, 4);
    assert.ok(giana.every(entry => entry.song.path.startsWith('games/giana-sisters/')));

    assert.deepEqual(searchTracks(trackRegistry.c64, ''), []);
    assert.deepEqual(searchTracks(trackRegistry.c64, 'definitely-not-a-track'), []);
});

test('Archive search includes curated composer metadata and preserves registry indices', () => {
    const results = searchTracks(trackRegistry.atari, 'Jochen Hippel');
    assert.ok(results.length > 0);
    // composerInfo ist die Museumskarte (HTML) und schreibt Namen groß; die Suche ist case-insensitiv.
    assert.ok(results.every(entry => /jochen hippel/i.test(entry.song.composerInfo)));
    assert.ok(results.every(entry => trackRegistry.atari[entry.index] === entry.song));

    const xenonResults = searchTracks(trackRegistry.atari, 'xenon');
    const directXenonResults = xenonResults.filter(entry => entry.song.path.includes('xenon'));
    assert.ok(directXenonResults.length >= 3);
    assert.deepEqual(
        xenonResults.slice(0, directXenonResults.length).map(entry => entry.song.path),
        directXenonResults.map(entry => entry.song.path)
    );
    assert.ok(xenonResults.slice(directXenonResults.length).every(entry => !entry.song.path.includes('xenon')));
});
