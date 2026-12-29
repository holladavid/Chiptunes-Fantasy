import test from 'node:test';
import assert from 'node:assert/strict';

import {
    AUTOPLAY_MIN_SUBSONG_SECONDS, neighborSubsong, neighborTrackIndex, nextAutoplaySubsong
} from '../js/audio/track-navigation.js';
import { SID_SLDB } from '../js/content/songlengths.js';
import { trackRegistry } from '../tracks/index.js';

test('next and previous walk through the library and wrap at both ends', () => {
    assert.equal(neighborTrackIndex(4, 10, 1), 5);
    assert.equal(neighborTrackIndex(9, 10, 1), 0);
    assert.equal(neighborTrackIndex(0, 10, -1), 9);
    assert.equal(neighborTrackIndex(-1, 10, 1), 0, 'ohne aktives Stück beginnt „Weiter“ vorne');
    assert.equal(neighborTrackIndex(-1, 10, -1), 9, 'und „Zurück“ hinten');
    assert.equal(neighborTrackIndex(-1, 0, 1), -1);
});

test('subsong keys stop at the first and last subsong', () => {
    assert.equal(neighborSubsong(1, 3, 1), 2);
    assert.equal(neighborSubsong(3, 3, 1), null);
    assert.equal(neighborSubsong(1, 3, -1), null);
    assert.equal(neighborSubsong(1, 0, 1), null, 'kein Stück geladen');
});

test('autoplay skips short sound effects but keeps music and unknown lengths', () => {
    const seconds = [200, 3, 9.9, 10, 1, NaN, 2];
    const walk = (options) => {
        const visited = [];
        for (let current = 1; current !== null;) {
            current = nextAutoplaySubsong({ current, total: seconds.length, seconds, ...options });
            if (current !== null) visited.push(current);
        }
        return visited;
    };
    assert.deepEqual(walk(), [4, 6]);
    assert.deepEqual(walk({ playAll: true }), [2, 3, 4, 5, 6, 7]);
    assert.equal(nextAutoplaySubsong({ current: 1, total: 3 }), 2, 'ohne Längenangaben gilt alles als Musik');
    assert.equal(nextAutoplaySubsong({ current: 1, total: 0 }), null);
});

test('Commando plays its two tunes and then hands over to the next track', () => {
    const seconds = SID_SLDB.commando.lengths;
    assert.equal(seconds.length, 19);
    assert.equal(nextAutoplaySubsong({ current: 1, total: 19, seconds }), 2);
    assert.equal(nextAutoplaySubsong({ current: 2, total: 19, seconds }), null);
});

test('tracks that consist only of short tunes are marked for complete autoplay', () => {
    const lazyJones = trackRegistry.c64.find((track) => track.path === 'games/lazy-jones.sid');
    assert.equal(lazyJones.playAllSubsongs, true);
    for (const [name, { lengths }] of Object.entries(SID_SLDB)) {
        const shortOnly = lengths.length > 1 && lengths.slice(1).every((length) => length < AUTOPLAY_MIN_SUBSONG_SECONDS)
            && lengths[0] < 30;
        if (shortOnly) assert.equal(name, 'lazyjones', `${name}: kurze Musik oder Effekte? playAllSubsongs prüfen`);
    }
});
