import test from 'node:test';
import assert from 'node:assert/strict';

import { bootFileName, buildTrackHash, findLinkedTrack, parseTrackHash } from '../js/ui/track-link.js';
import { trackRegistry } from '../tracks/index.js';

test('every track of the library has its own link that leads back to it', () => {
    const seen = new Set();
    for (const [system, tracks] of Object.entries(trackRegistry)) {
        tracks.forEach((track, index) => {
            const hash = buildTrackHash({ system, path: track.path });
            assert.ok(!seen.has(hash.toLowerCase()), hash);
            seen.add(hash.toLowerCase());
            const link = parseTrackHash(hash);
            assert.deepEqual(link, { system, path: track.path, song: null });
            assert.equal(findLinkedTrack(tracks, link.path), index);
        });
    }
});

test('links carry a subsong and survive unusual characters', () => {
    const hash = buildTrackHash({ system: 'c64', path: 'games/a b?#ü.sid', song: 3 });
    assert.equal(hash, '#/c64/games/a%20b%3F%23%C3%BC.sid?sub=3');
    assert.deepEqual(parseTrackHash(hash), { system: 'c64', path: 'games/a b?#ü.sid', song: 3 });
});

test('a link without a path opens only the machine', () => {
    assert.equal(buildTrackHash({ system: 'amiga' }), '#/amiga');
    assert.deepEqual(parseTrackHash('#/amiga'), { system: 'amiga', path: '', song: null });
});

test('typed links are forgiving, broken ones are ignored', () => {
    const { path } = trackRegistry.c64[1];
    assert.equal(findLinkedTrack(trackRegistry.c64, parseTrackHash(`#C64/${path.toUpperCase()}`).path), 1);
    for (const hash of ['', '#', '#info-text', '#/spectrum/games/x.sid', '#/c64/%E0%A4%A', null]) {
        assert.equal(parseTrackHash(hash), null, String(hash));
    }
    for (const sub of ['0', '-1', '1.5', 'abc', '']) assert.equal(parseTrackHash(`#/c64/games/x.sid?sub=${sub}`).song, null, sub);
    assert.equal(findLinkedTrack(trackRegistry.c64, 'games/gibt-es-nicht.sid'), -1);
    assert.equal(findLinkedTrack(undefined, 'x'), -1);
});

test('the boot screen names the linked file like a disk directory', () => {
    assert.equal(bootFileName('games/commando.sid'), 'COMMANDO');
    assert.equal(bootFileName('games/xenon/title.ym'), 'XENON/TITLE');
});
