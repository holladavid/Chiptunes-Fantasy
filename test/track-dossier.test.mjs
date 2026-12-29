import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildSubsongScrollerText, describeTrack, sidTimerText } from '../js/app/track-dossier.js';
import { createSndhTrackData } from '../js/audio/sndh-track.js';
import { AUTOPLAY_MIN_SUBSONG_SECONDS } from '../js/audio/track-navigation.js';
import { trackRegistry } from '../tracks/index.js';


async function load(system, path) {
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => new Response(readFileSync(new URL(`../${url}`, import.meta.url)));
    try {
        return await trackRegistry[system].find((track) => track.path === path).loadAsync({});
    } finally {
        globalThis.fetch = original;
    }
}

async function describe(system, path) {
    const parsed = await load(system, path);
    let track = parsed;
    if (parsed.format === 'SNDH') track = createSndhTrackData(parsed);
    else if (parsed.frames) track = Object.assign(parsed.frames, { metadata: parsed.metadata });
    return describeTrack({ system, track, subsong: 1, title: 'Testtitel' });
}

const labels = ({ gridHTML }) => [...gridHTML.matchAll(/class="lbl">\[(.{4})\]/g)].map((match) => match[1].trim());

test('every format fills its own dossier rows', async () => {
    const cases = [
        ['c64', 'games/commando.sid', ['FRMT', 'CHIP', 'MEM', 'VECT', 'SONG', 'TIMR', 'YEAR'], /PSID v2/, /ANALOG SID FILTERS/],
        ['amiga', 'demoscene/space-debris.mod', ['FRMT', 'CHIP', 'INST', 'STRC', 'TIMR', 'FILT'], /ProTracker/, /PROTRACKER MAGIC/],
        ['amiga', 'games/wings-of-death/level-1.hipc', ['FRMT', 'CHIP', 'DATA', 'SUB', 'TIMR', 'FILT'], /Hippel-COSO/, /AMIGA MODULE/],
        ['atari', 'games/xenon/title.ym', ['FRMT', 'CLCK', 'LENG', 'P_CM', 'TIMR', 'MIX'], /YM5!/, /MELT YOUR SPEAKERS/],
        ['atari', 'games/spherical.sndh', ['FRMT', 'CRED', 'SUB', 'LENG', 'TIMR', 'MIX'], /SNDH/, /ORIGINAL 68000 REPLAY/],
        ['atari', 'games/wings-of-death/title-stfm.vgz', ['FRMT', 'CHIP', 'DATA', 'LENG', 'TIMR', 'MIX'], /VGZ/, /EVENT STREAM/]
    ];
    for (const [system, path, rows, format, scroller] of cases) {
        const dossier = await describe(system, path);
        assert.deepEqual(labels(dossier), rows, path);
        assert.match(dossier.gridHTML, format, path);
        assert.match(dossier.scrollerText, scroller, path);
        assert.match(dossier.scrollerText, /NOW PLAYING: TESTTITEL BY /, path);
        assert.ok(dossier.live.timr, `${path}: Live-Feld TIMR ohne Startwert`);
        assert.ok(dossier.live.staticBadges.every((badge) => typeof badge === 'string' && badge), path);
        assert.doesNotMatch(dossier.gridHTML + dossier.scrollerText, /undefined|NaN|\[object/, path);
    }
});

test('texts from music files cannot inject markup', () => {
    const track = Object.assign([1], { metadata: { type: '<img src=x onerror=alert(1)>', author: '', comment: '' } });
    const { gridHTML, scrollerText } = describeTrack({ system: 'atari', track, subsong: 1, title: 'x' });
    assert.doesNotMatch(gridHTML, /<img/);
    assert.match(scrollerText, /BY UNKNOWN .* NO COMMENT/);
});

test('the SID header selects the timer per subsong', () => {
    const meta = { speedMask: 0b10, clock: 'PAL', songs: 2, author: 'Rob Hubbard' };
    assert.equal(sidTimerText(meta, 1), 'HDR: VBI 50Hz');
    assert.equal(sidTimerText(meta, 2), 'HDR: CIA1');
    assert.equal(sidTimerText({ ...meta, clock: 'NTSC' }, 1), 'HDR: VBI 60Hz');
    assert.match(buildSubsongScrollerText({ meta, title: 'Commando', subsong: 2 }), /SUBSONG 2 OF 2 .* COMMANDO \(TRACK 2\) BY ROB HUBBARD/);
});

test('every SNDH suite starts with music, not with a jingle', async () => {
    for (const { path } of trackRegistry.atari.filter((track) => track.path.endsWith('.sndh'))) {
        const parsed = await load('atari', path);
        const { seconds } = parsed.subtunes[parsed.defaultSubtune - 1];
        assert.ok(!Number.isFinite(seconds) || seconds >= AUTOPLAY_MIN_SUBSONG_SECONDS, `${path}: Start mit ${seconds} s, startSubtune setzen`);
    }
});
