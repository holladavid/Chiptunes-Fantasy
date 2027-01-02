// Das Museum: Exponate vollständig und belegt, Rundgang, Seiten und Adressen
import test from 'node:test';
import assert from 'node:assert/strict';

import { getExhibitTitle, describeCost, renderHall, renderRoom } from '../js/app/museum-view.js';
import { SECONDS_PER_EXHIBIT, glideTo, sceneAt } from '../js/app/museum-tour.js';
import { exhibits, findExhibit, neighborExhibit } from '../js/content/exhibits.js';
import { histories } from '../js/content/histories.js';
import { buildMuseumHash, parseMuseumHash, parseTrackHash } from '../js/ui/track-link.js';
import { dseRegistry } from '../js/visuals/dse/registry.js';
import { trackRegistry } from '../tracks/index.js';

const reads = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every story has exactly one exhibit, in the order of its oldest trace', () => {
    assert.deepEqual(exhibits.map(({ story }) => story).sort(), Object.keys(histories).sort());
    assert.equal(new Set(exhibits.map(({ id }) => id)).size, exhibits.length);
    for (const [index, { id, story, year }] of exhibits.entries()) {
        assert.match(id, /^[a-z-]+$/);
        assert.ok(index === 0 || exhibits[index - 1].year <= year, id);
        assert.ok(histories[story].entries[0].when.includes(String(year)), `${id}: ${year} steht nicht in der Geschichte`);
    }
});

test('every exhibit shows its story on a real machine, with music from the library', () => {
    for (const { id, story, effect, system, track } of exhibits) {
        const { metadata } = dseRegistry.find((entry) => entry.metadata.name === effect);
        assert.ok(metadata.exact[system], `${id}: keine Exact-Fassung für ${system}`);
        assert.ok(story === effect || metadata.techniques.includes(story), `${id}: ${effect} zeigt ${story} nicht`);
        assert.ok(trackRegistry[system].some(({ path }) => path === track), `${id}: ${track} fehlt`);
    }
});

test('the texts are short enough to serve as subtitles', () => {
    for (const exhibit of exhibits) {
        for (const part of ['hook', 'look', 'compare', 'xray', 'origin', 'tune']) {
            assert.ok(exhibit[part]?.length > 10 && exhibit[part].length <= 190, `${exhibit.id}: ${part} hat ${exhibit[part]?.length} Zeichen`);
        }
    }
});

test('the tour tells every part once and moves the slider without jumps', () => {
    const captions = [];
    let last = null;
    for (let time = 0; time < SECONDS_PER_EXHIBIT; time += 0.02) {
        const scene = sceneAt(time);
        if (captions.at(-1) !== scene.caption) captions.push(scene.caption);
        assert.ok(scene.split >= 0 && scene.split <= 1);
        if (last?.mode === scene.mode && last.caption === scene.caption) assert.ok(Math.abs(scene.split - last.split) < 0.05, `Sprung bei ${time}`);
        last = scene;
    }
    assert.deepEqual(captions, [null, 'look', 'compare', 'xray', 'origin']);
    assert.equal(sceneAt(SECONDS_PER_EXHIBIT), null);
    assert.equal(glideTo(0.3, 2, 0), 1);
    assert.equal(glideTo(0.3, 2, 2), 0.3);
    assert.equal(glideTo(0.3, 0, 0), 0.3, 'ohne Bewegung steht er sofort richtig');
});

test('subtitles stay long enough to read', () => {
    const seconds = { look: 9, compare: 12, xray: 15, origin: 10 };
    for (const exhibit of exhibits) {
        for (const [part, time] of Object.entries(seconds)) {
            assert.ok(exhibit[part].length / time < 17, `${exhibit.id}: ${part} läuft zu schnell vorbei`);
        }
    }
});

test('the hall links to every exhibit, and the rooms form a circle', () => {
    const hall = renderHall(10);
    for (const exhibit of exhibits) {
        assert.ok(hall.includes(`href="${buildMuseumHash(exhibit.id)}"`), exhibit.id);
        assert.equal(neighborExhibit(neighborExhibit(exhibit.id, 1).id, -1), exhibit);
    }
    assert.ok(reads(hall).includes('ALL 38 EFFECTS'));
    assert.equal(neighborExhibit(exhibits.at(-1).id, 1), exhibits[0]);
});

test('a room shows the texts, the sources and where to go next', () => {
    for (const exhibit of exhibits) {
        const html = renderRoom(exhibit, { mode: 'xray', isTouring: false });
        const text = reads(html);
        for (const part of ['hook', 'look', 'compare', 'xray', 'tune']) assert.ok(text.includes(exhibit[part]), `${exhibit.id}: ${part}`);
        assert.ok(text.includes(getExhibitTitle(exhibit).toUpperCase()));
        assert.match(html, new RegExp(`data-history="${exhibit.story}"`));
        assert.match(html, /data-museum-view="xray" aria-pressed="true"/);
        assert.ok(html.includes(`class="room-next" href="${buildMuseumHash(neighborExhibit(exhibit.id, 1).id)}"`));
    }
});

test('museum addresses survive the round trip and never look like a tune', () => {
    assert.equal(buildMuseumHash(), '#/museum');
    assert.equal(buildMuseumHash('boing-ball'), '#/museum/boing-ball');
    for (const { id } of exhibits) {
        assert.equal(parseMuseumHash(buildMuseumHash(id)), id);
        assert.equal(parseTrackHash(buildMuseumHash(id)), null);
    }
    assert.equal(parseMuseumHash('#/museum'), '');
    assert.equal(parseMuseumHash('#/museum/'), '');
    assert.equal(parseMuseumHash('#museum/Boing-Ball'), 'boing-ball');
    for (const other of ['', '#/c64/games/commando.sid', '#/museums', '#/museum/a/b', '#/museum/<b>']) assert.equal(parseMuseumHash(other), null, other);
    assert.equal(findExhibit('garage-door'), null);
});

test('the meter says what a picture costs', () => {
    assert.equal(describeCost({ memory: 0, writes: 96, sprites: 0 }), 'Bildspeicher leer · 96 Registerzugriffe');
    assert.equal(describeCost({ memory: 53312, writes: 1175, sprites: 8 }), '52,1 KB Bildspeicher · 1.175 Registerzugriffe · 8 Sprites');
});
