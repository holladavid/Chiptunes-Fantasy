import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { atariPlaylist } from '../tracks/atari/playlist.js';
import { parseYM } from '../js/parsers/ym-parser.js';

const bySource = sourcePath => atariPlaylist.find(song => song.sourcePath === sourcePath);

test('Every curated Atari track has a unique logical path, source and museum card', () => {
    assert.equal(atariPlaylist.length, 100);
    assert.equal(new Set(atariPlaylist.map(song => song.path)).size, 100);
    assert.equal(new Set(atariPlaylist.map(song => song.sourcePath)).size, 100);
    assert.equal(atariPlaylist.filter(song => song.category === 'games').length, 74);
    assert.equal(atariPlaylist.filter(song => song.category === 'demoscene').length, 26);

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
    let frameTotal = 0;
    for (const song of atariPlaylist) {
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
