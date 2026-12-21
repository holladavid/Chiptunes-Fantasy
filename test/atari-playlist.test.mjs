import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

import { atariPlaylist } from '../tracks/atari/playlist.js';
import { parseYM } from '../js/parsers/ym-parser.js';
import { parseSNDH } from '../js/parsers/sndh-parser.js';

const bySource = sourcePath => atariPlaylist.find(song => song.sourcePath === sourcePath);

test('Every curated Atari track has a unique logical path, source and museum card', () => {
    assert.equal(atariPlaylist.length, 124);
    assert.equal(new Set(atariPlaylist.map(song => song.path)).size, 124);
    assert.equal(new Set(atariPlaylist.map(song => song.sourcePath)).size, 124);
    assert.equal(atariPlaylist.filter(song => song.category === 'games').length, 88);
    assert.equal(atariPlaylist.filter(song => song.category === 'demoscene').length, 36);

    for (const song of atariPlaylist) {
        assert.ok(song.title, song.path);
        assert.ok(song.listTitle, song.path);
        assert.match(song.composerInfo, /<h3>\[ MUSEUM:/);
        assert.match(song.composerInfo, /<strong>YM2149 &amp; Replay:<\/strong>/);
        assert.doesNotMatch(song.composerInfo, /CLASSIC ATARI ST YM2149F/);
        assert.doesNotMatch(song.composerInfo, /phasenstarr|aliasingfrei|physikalisch exakt|Programmier-Gott|unantastbar/i);
    }
});

test('All 100 physical YM sources parse with their documented 2 MHz clock and replay rate', () => {
    const ymSongs = atariPlaylist.filter(song => song.sourcePath.toLowerCase().endsWith('.ym'));
    assert.equal(ymSongs.length, 100);
    let frameTotal = 0;
    for (const song of ymSongs) {
        const bytes = readFileSync(new URL(`../tracks/atari/${song.sourcePath}`, import.meta.url));
        const parsed = parseYM(bytes);
        assert.ok(parsed.frames.length > 0, song.sourcePath);
        assert.equal(parsed.metadata.masterClock, 2_000_000, song.sourcePath);
        assert.equal(parsed.metadata.playerRate, song.sourcePath === 'games/future-wars.ym' ? 200 : 50, song.sourcePath);
        assert.ok(['YM2!', 'YM3!', 'YM3b', 'YM5!', 'YM6!', 'YMT1', 'YMT2'].includes(parsed.metadata.type), song.sourcePath);
        frameTotal += parsed.frames.length;
    }
    assert.equal(frameTotal, 943_026);
});

test('All 23 physical SNDH sources retain their verified bytes, metadata and timers', () => {
    const expected = new Map([
        ['games/jupiter-probe.sndh', { title: 'Jupiter Probe', composer: 'Rob Hubbard', subtunes: 1, rate: 50, timers: [], sha256: '617d7a4a67c67fc9dd92296dd73c5aceee61637b2a0b8cc35b5d223a899d382e' }],
        ['games/captain-blood.sndh', { title: 'Captain Blood', composer: 'Jean-Michel Jarre', subtunes: 1, rate: 50, timers: [], ste: true, duration: 'unknown', sha256: '2390fab34f9359f632f35cb8a057d63f1a43c729f363aa4b5c17ca5120683440' }],
        ['games/dragonflight-suite.sndh', { title: 'Dragon Flight', composer: 'Mad Max', subtunes: 23, rate: 50, timers: [], sha256: '0e0fc931c50370aa8102b3b1926c1ca07359a93f7b04316e6b2a47ccccb8039a' }],
        ['games/turrican/turrican-1-suite.sndh', {
            title: 'Turrican', composer: 'Mad Max', subtunes: 17, rate: 50, timers: ['A'], flagValues: ['a', 'y'], legacyFlagTime: true,
            frames: [5187, 4352, 960, 103, 6480, 6656, 6740, 1409, 84, 2592, 5376, 7520, 7488, 4176, 1760, 94, 7424],
            sha256: '61683033f917049a2dc510c921b3a0c7669dd65763584be0b66e527c431c8366'
        }],
        ['games/turrican/turrican-1-digital.sndh', {
            title: 'Turrican', composer: 'Mad Max', subtunes: 3, rate: 50, timers: ['A'], flagValues: ['a', 'y'],
            frames: [12051, 5121, 16898], sha256: '31f0882663d8c7317d93f1514ce8fe2a57832b92e830e7ee11be983eea76c94e'
        }],
        ['games/turrican/turrican-2-suite.sndh', {
            title: 'Turrican 2', composer: 'Mad Max', subtunes: 29, rate: 50, timers: ['A'], flagValues: ['a', 'y'], legacyFlagTime: true,
            frames: [10080, 1536, 10624, 2048, 1152, 157, 157, 9728, 2496, 9216, 1152, 2688, 178, 512, 6456, 1536, 5568, 1440, 1920, 1885, 10496, 2402, 6144, 15600, 2816, 1081, 2816, 5472, 2560],
            sha256: '6e5dd3af09050b63c544cccd458c57f0ab58a5f21b697625f688851f0c3d66c3'
        }],
        ['games/spherical.sndh', { title: 'Spherical', composer: 'Stefan Jerowski', subtunes: 6, rate: 50, timers: [], sha256: '8d04d66d7878ba1702b6ae21391bf44b4a8ff5882bcce85f0f51d9d4248561d7' }],
        ['games/seven-gates-of-jambala.sndh', { title: 'Seven Gate of Jambala - Sid', composer: 'Mad Max', subtunes: 12, rate: 50, timers: ['A', 'B', 'D'], sha256: '9ab2bd9cbaa25325c2f8dbb5ede9c4f0f863dca24f5d4a757fc5c4743aad305f' }],
        ['games/killing-game-show.sndh', { title: 'Killing Game Show', composer: 'Count Zero', subtunes: 24, rate: 50, timers: [], sha256: '4e3aef537f45ae91cb031767660e04babcf057eb98396925b33652d4c382e289' }],
        ['games/a-prehistoric-tale.sndh', { title: 'A Prehistoric Tale - Sid', composer: 'Mad Max', subtunes: 14, rate: 50, timers: ['A', 'B', 'D'], sha256: '3119b15244d0c663f576e392eb6863166ac1359ddb0d7ed81f936eca7b8d49e5' }],
        ['games/frontier-elite-2.sndh', { title: 'Elite 2 - Frontier', composer: 'Dave Lowe', subtunes: 4, rate: 50, timers: [], sha256: '434b55e2ed9ecf320ae572bd9d0607b139055aed4cdcab98a9a3e2880c7b95a4' }],
        ['demoscene/cuddly-demos/reset.sndh', { title: 'Cuddly Demos - Reset', composer: 'Mad Max', subtunes: 1, rate: 50, timers: [], sha256: '8f66bbaf2b6147d679b139fba3d0c15b9eab2a1890f838c54480f51ba3e8265c' }],
        ['demoscene/ooh-crikey/outer-mongolia.sndh', { title: 'Ooh Crikey - No Sheep', composer: 'Mad Max', subtunes: 1, rate: 50, timers: [], sha256: '4aed8bd9bc4b28d5769af1a8b34c0b86f1774a64e252310b37d6469ac47de19b' }],
        ['demoscene/overlanders/singing-green-frog.sndh', { title: 'The singing Green Frog', composer: 'Jess', subtunes: 1, rate: 50, timers: [], sha256: '8fcba3f41ba1d04fbc102af39456bc97f3b54d6a61725dc8b659f66158045ec7' }],
        ['demoscene/cream/150-mph-sid.sndh', { title: '150 MPH - STMYGM 2 version', composer: 'Tao', subtunes: 1, rate: 50, timers: ['A'], sha256: '109bb08cc3a9088717f109eb50bd122f8e60c67a7bf0322dda8687e21d8599bc' }],
        ['demoscene/ym-rockerz/spacedisko.sndh', { title: 'SPACEDISKO', composer: 'xyce & 505', subtunes: 1, rate: 200, timers: ['A', 'B', 'D'], sha256: 'ddd56bb58637a9abc4d645aef8395a8548cb9ff115731bffd6d0fb942d54a7e3' }],
        ['demoscene/ultrasyd/bouncing-banana.sndh', { title: 'Bouncing Banana', composer: 'UltraSyd', subtunes: 1, rate: 50, timers: ['A', 'B', 'D'], sha256: '6a3cf96354bb2ca1e19b182c6d0c9ce1113b18ef451f2e220cdb529c5ded6343' }],
        ['demoscene/stniccc-2015/flash-of-the-rom.sndh', { title: 'Flash of the ROM', composer: 'gwEm', subtunes: 1, rate: 59, timers: ['A', 'B', 'D'], sha256: '14dcc7f4f5a98ae5b17c1e07f8512c0636c800973db2f3efd274e4961c9cceea' }],
        ['demoscene/effect/zoomed.sndh', { title: 'Zoomed!', composer: 'Xrwwr', subtunes: 1, rate: 200, timers: [], sha256: 'da0416244b337f51206d000bdfd616dda5e596b0803f2ed82d3c67f7a4dc7aa8' }],
        ['games/gods.sndh', { title: 'Gods Theme', composer: 'Crawdaddy', subtunes: 1, rate: 50, timers: ['A'], sha256: 'a13684f44746857b3c3e1cd2895bf23ac563a0fbded017a21b76e94538286f6e' }],
        ['games/speedball-2.sndh', { title: 'Speedball 2', composer: 'Richard Joseph', subtunes: 1, rate: 200, timers: ['A'], sha256: 'dd8aa93f99441b94cff2566cffa9260a67abaf5960bb84c54c7771ca1944840f' }],
        ['demoscene/xia-gritty.sndh', { title: 'Gritty', composer: 'Excellence In Art', subtunes: 1, rate: 50, timers: [], duration: 'unknown', legacyHeader: true, sha256: '7e8e22fd141ae6fa44a83a7ed3698abf314b554512e7cabe529cc70764413c4c' }],
        ['demoscene/dma-sc-ucm-16-intro.sndh', { title: 'UCM 16 Intro', composer: 'DMA-SC', subtunes: 1, rate: 50, timers: [], duration: 'unknown', legacyHeader: true, sha256: '1f325e93bb5a5cefe9fbe80a43254759caf22d3d21c2cb5eee622367920d0f7e' }]
    ]);
    const sndhSongs = atariPlaylist.filter(song => song.sourcePath.toLowerCase().endsWith('.sndh'));
    assert.equal(sndhSongs.length, 23);
    assert.deepEqual(new Set(sndhSongs.map(song => song.sourcePath)), new Set(expected.keys()));

    for (const song of sndhSongs) {
        const wanted = expected.get(song.sourcePath);
        const bytes = readFileSync(new URL(`../tracks/atari/${song.sourcePath}`, import.meta.url));
        assert.equal(createHash('sha256').update(bytes).digest('hex'), wanted.sha256, song.sourcePath);
        assert.equal(bytes.subarray(12, 16).toString('ascii'), 'SNDH', song.sourcePath);
        const parsed = parseSNDH(bytes);
        assert.equal(parsed.format, 'SNDH', song.sourcePath);
        assert.equal(parsed.title, wanted.title, song.sourcePath);
        assert.equal(parsed.composer, wanted.composer, song.sourcePath);
        assert.equal(parsed.subtuneCount, wanted.subtunes, song.sourcePath);
        assert.equal(parsed.defaultSubtune, 1, song.sourcePath);
        assert.equal(parsed.timing.frequencyHz, wanted.rate, song.sourcePath);
        assert.deepEqual(parsed.flags.timers, wanted.timers, song.sourcePath);
        if (wanted.flagValues) assert.deepEqual(parsed.flags.values, wanted.flagValues, song.sourcePath);
        assert.equal(parsed.flags.ste, wanted.ste === true, song.sourcePath);
        assert.equal(parsed.flags.dmaRate, null, song.sourcePath);
        if (wanted.flagValues) assert.equal(parsed.flags.ym2149, wanted.flagValues.includes('y'), song.sourcePath);
        if (wanted.legacyFlagTime) {
            assert.equal(parsed.durations.timeSeconds.length, wanted.subtunes, song.sourcePath);
            assert.ok(parsed.warnings.some(warning => warning.includes('FLAG-/TIME-Mischform')), song.sourcePath);
        }
        const durationSource = wanted.duration || 'FRMS';
        assert.equal(parsed.durations.source, durationSource, song.sourcePath);
        if (durationSource === 'FRMS') {
            assert.ok(parsed.subtunes.every(subtune => Number.isFinite(subtune.seconds) && !subtune.endless), song.sourcePath);
            if (wanted.frames) assert.deepEqual(parsed.durations.frameCounts, wanted.frames, song.sourcePath);
            if (wanted.titleFrames) {
                assert.equal(parsed.subtunes[0].frames, wanted.titleFrames, song.sourcePath);
                assert.equal(parsed.subtunes[0].seconds, wanted.titleFrames / wanted.rate, song.sourcePath);
            }
        } else {
            assert.equal(parsed.header.hdnsOffset === null, wanted.legacyHeader === true, song.sourcePath);
            assert.ok(parsed.subtunes.every(subtune => subtune.seconds === null && subtune.endless === null), song.sourcePath);
            if (wanted.legacyHeader) assert.ok(parsed.warnings.some(warning => warning.includes('ohne HDNS')), song.sourcePath);
        }
        assert.doesNotMatch(song.composerInfo, /68000-Takt exakt|cycle-accurate 68000/i, song.sourcePath);
    }
});

test('Native SNDH museum cards retain corrected counts and exact replay rates', () => {
    assert.match(bySource('games/captain-blood.sndh').composerInfo, /Die Arche des Captain Blood/);
    assert.match(bySource('games/captain-blood.sndh').composerInfo, /Ethnicolor/);
    assert.match(bySource('games/captain-blood.sndh').composerInfo, /Dauer unbekannt/);
    assert.match(bySource('games/captain-blood.sndh').composerInfo, /ID=6102/);
    assert.match(bySource('games/killing-game-show.sndh').composerInfo, /24 Subtunes/);
    assert.match(bySource('games/a-prehistoric-tale.sndh').composerInfo, /14 Subtunes/);
    assert.match(bySource('games/frontier-elite-2.sndh').composerInfo, /4 Subtunes/);
    assert.match(bySource('games/dragonflight-suite.sndh').composerInfo, /23 Subtunes/);
    assert.match(bySource('games/spherical.sndh').composerInfo, /Stefan Jerowski/);
    assert.match(bySource('games/spherical.sndh').composerInfo, /6 Subtunes/);
    assert.match(bySource('games/seven-gates-of-jambala.sndh').composerInfo, /SID-Konversion aus dem Jahr 2017/);
    assert.match(bySource('games/seven-gates-of-jambala.sndh').composerInfo, /12 Subtunes/);
    assert.match(bySource('demoscene/cuddly-demos/reset.sndh').composerInfo, /ID 2125/);
    assert.match(bySource('demoscene/ultrasyd/bouncing-banana.sndh').composerInfo, /34\.000 Bytes/);
    assert.match(bySource('demoscene/cream/150-mph-sid.sndh').composerInfo, /ID 4114/);
    assert.match(bySource('demoscene/ym-rockerz/spacedisko.sndh').composerInfo, /TC200/);
    assert.match(bySource('demoscene/stniccc-2015/flash-of-the-rom.sndh').composerInfo, /TC59/);
    assert.match(bySource('demoscene/effect/zoomed.sndh').composerInfo, /TC200/);
});

test('Wings of Death museum card identifies the complete three-voice VGM title rip', () => {
    const wingsTitle = bySource('games/wings-of-death/title-stfm.vgz');
    assert.equal(wingsTitle.listTitle, 'Titel · STFM');
    assert.match(wingsTitle.composerInfo, /Title Theme/);
    assert.match(wingsTitle.composerInfo, /14\.907\.168 Samples \(338,03 s \/ 5:38,03\)/);
    assert.match(wingsTitle.composerInfo, /6\.643\.537 YM-Schreibzugriffe/);
    assert.match(wingsTitle.composerInfo, /R8 1\.171\.581×, R9 2\.681\.303× und R10 2\.790\.636×/);
    assert.match(wingsTitle.composerInfo, /keine STE-DMA-, DAC-, PCM-Block- oder Fremdchipbefehle/);
    assert.match(wingsTitle.composerInfo, /ID 2224 enthielt dieses Titelstück nicht/);
    assert.match(wingsTitle.composerInfo, /ID 5521 ist nicht enthalten/);
    assert.match(wingsTitle.composerInfo, /02%20Title%20Theme\.vgz/);
    assert.doesNotMatch(wingsTitle.composerInfo, /Subtune 1 von 9|10\.752 Frames|3:35,04/);
});

test('Corrected Xenon and Syntax Terror cards follow their embedded metadata', () => {
    assert.equal(bySource('games/xenon/ingame.ym').listTitle, 'Ingame');
    assert.match(bySource('games/xenon/ingame.ym').composerInfo, /Xenon \(Ingame\)/);
    assert.equal(bySource('games/xenon/end-of-level-battle.ym').listTitle, 'End-of-Level-Battle');
    assert.equal(bySource('games/xenon/title.ym').listTitle, 'Titel');
    assert.match(bySource('games/xenon/title.ym').composerInfo, /Xenon \(Title\)/);

    const syntax = bySource('demoscene/syntax-terror/syntax-terror.ym');
    assert.match(syntax.composerInfo, /Jochen Hippel/);
    assert.match(syntax.composerInfo, /Syntax Terror: \? screen/);
});

test('Archive-only numbering no longer invents Amberstar or level titles', () => {
    const amber = bySource('games/amberstar/amber-01.ym');
    assert.equal(amber.listTitle, 'Musik #20');
    assert.match(amber.composerInfo, /Amberstar #20/);
    assert.match(amber.composerInfo, /Amberstar<\/em> \(1992\)/);
    assert.equal(amber.title, 'Amberstar – Musik #20');
    assert.doesNotMatch(amber.title, /Twinlake|Taverne|Titelthema/);

    const wings = bySource('games/wings-of-death/level-1.ym');
    assert.equal(wings.listTitle, 'Musikdump 01');
    assert.match(wings.composerInfo, /<strong>Wings of Death<\/strong>/);
    assert.doesNotMatch(wings.composerInfo, /Over the Trees/);

    const lethal = bySource('games/lethal-xcess/music-2.ym');
    assert.equal(lethal.listTitle, 'Musik 2');
    assert.match(lethal.composerInfo, /<strong>Lethal Xcess<\/strong> \(1991\)/);
    assert.doesNotMatch(lethal.composerInfo, /Ruins of Methallycha|Dynamic-Staging|Nachhall-Verhalten der Hardware/);
});

test('Turrican cards distinguish the original composition from the ST arrangement', () => {
    const turrican = bySource('games/turrican/turrican-1-world-1-1.ym');
    assert.match(turrican.composerInfo, /schlug 1990/);
    assert.match(turrican.composerInfo, /Chris Hülsbeck<\/strong> lieferte das epochale Original/);
    assert.match(turrican.composerInfo, /Jochen Hippel<\/strong> die Musik für den Atari ST/);
    assert.doesNotMatch(turrican.composerInfo, /Fred Gray/);

    const turrican2 = bySource('games/turrican/turrican-2-desert-rocks.ym');
    assert.match(turrican2.composerInfo, /<strong>Turrican II: The Final Fight<\/strong> \(1991\)/);
    assert.match(turrican2.composerInfo, /The Desert Rocks/);

    const suite1 = bySource('games/turrican/turrican-1-suite.sndh');
    assert.equal(suite1.listTitle, 'Turrican – SNDH-Suite');
    assert.match(suite1.composerInfo, /17 Subtunes/);
    assert.match(suite1.composerInfo, /5\.187 Frames \(103,74 s\)/);
    assert.match(suite1.composerInfo, /keine Subtune-Namen/);
    assert.match(suite1.composerInfo, /FLAG-\/TIME-Mischform/);

    const digital = bySource('games/turrican/turrican-1-digital.sndh');
    assert.equal(digital.listTitle, 'Turrican – Digital');
    assert.match(digital.composerInfo, /3 Subtunes/);
    assert.match(digital.composerInfo, /12\.051 Frames \(241,02 s\)/);
    assert.match(digital.composerInfo, /16\.898 Frames \(337,96 s\)/);
    assert.match(digital.composerInfo, /keine STE-DMA-Hardware/);

    const suite2 = bySource('games/turrican/turrican-2-suite.sndh');
    assert.equal(suite2.listTitle, 'Turrican 2 – SNDH-Suite');
    assert.match(suite2.composerInfo, /29 auswählbare Subtunes/);
    assert.match(suite2.composerInfo, /10\.080 Frames \(201,6 s\)/);
    assert.match(suite2.composerInfo, /Subtune-Nummern 1 bis 29/);
});

test('The 13 new highlights are present and retain their verified credits', () => {
    const expected = new Map([
        ['games/ghouls-n-ghosts/ghouls-1.ym', /Tim Follin/],
        ['games/ghouls-n-ghosts/ghouls-2.ym', /Tim Follin/],
        ['games/ghouls-n-ghosts/ghouls-3.ym', /Tim Follin/],
        ['games/speedball/speedball-1.ym', /David Whittaker/],
        ['games/stormlord/title.ym', /Jochen Hippel/i],
        ['games/stormlord/ingame.ym', /Jochen Hippel/i],
        ['games/chambers-of-shaolin/title.ym', /Jochen Hippel/i],
        ['games/chambers-of-shaolin/loader.ym', /Jochen Hippel/i],
        ['games/xenon-2/megablast.ym', /Bomb the Bass/],
        ['games/led-storm/led-storm-1.ym', /Tim Follin/],
        ['demoscene/synergy/main-menu.ym', /Scavenger \/ Synergy/i],
        ['demoscene/synergy/credits.ym', /Scavenger \/ Synergy/i],
        ['demoscene/punish-your-machine/best-part-of-creation.ym', /Big Alec \/ Delta Force/i]
    ]);

    for (const [sourcePath, credit] of expected) {
        const song = bySource(sourcePath);
        assert.ok(song, sourcePath);
        assert.match(song.composerInfo, credit, sourcePath);
    }
    assert.match(bySource('demoscene/punish-your-machine/best-part-of-creation.ym').composerInfo, /2 Digidrum-Blöcke/);
});

test('The 14 Wave 2 highlights have accurate credits, formats and measured effect claims', () => {
    const expected = new Map([
        ['games/ik-plus.ym', /Dave Lowe/],
        ['games/out-run-magical-sound-shower.ym', /Jason C\. Brooke/],
        ['games/robocop-title.ym', /Jonathan Dunn/],
        ['games/future-wars.ym', /200 Hz · 18\.152 Frames/],
        ['games/lotus-esprit-turbo-challenge.ym', /Ben Daglish/],
        ['games/awesome.ym', /Count Zero/],
        ['games/no-second-prize.ym', /Matthias Steinwachs/],
        ['demoscene/big-demo/ace-2-digital.ym', /YMT2 · 50 Hz · 24\.000 Frames/],
        ['demoscene/sowatt/techtron.ym', /YM2! · implizit 2 MHz/],
        ['demoscene/decade-demo/reset.ym', /YM3! · implizit 2 MHz/],
        ['demoscene/cream/ace-2.ym', /keine gültige MFP-Frequenz/],
        ['demoscene/phaleon/intro.ym', /Emmanuel Lary/],
        ['demoscene/overlanders/a-sixties-slow.ym', /11\.648 Frames/],
        ['demoscene/checkpoint/sure-trip-1.ym', /keine gültigen YM5-SID- oder Digidrum-Kommandos/]
    ]);
    for (const [sourcePath, text] of expected) {
        const song = bySource(sourcePath);
        assert.ok(song, sourcePath);
        assert.match(song.composerInfo, text, sourcePath);
    }
});
