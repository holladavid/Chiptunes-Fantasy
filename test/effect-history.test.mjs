// Die Geschichten im Museum: keine Angabe ohne Stufe und Quelle, keine Quelle ohne Eintrag in den Docs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderEffectGuide } from '../js/app/effect-guide.js';
import { CERTAINTIES, getHistoryTitle, renderHistory } from '../js/app/effect-history.js';
import { effects } from '../js/content/effects.js';
import { histories, sources } from '../js/content/histories.js';
import { techniques } from '../js/content/techniques.js';

const notes = readFileSync(new URL('../doc/museum/effect-sources.md', import.meta.url), 'utf8');
const entries = Object.entries(histories).flatMap(([id, { entries: own }]) => own.map((entry) => ({ id, ...entry })));
const reads = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every story belongs to a technique or an effect and ends with what is still open', () => {
    for (const [id, { lead, entries: own }] of Object.entries(histories)) {
        assert.ok(techniques[id] || effects[id], id);
        assert.ok(lead && own.length >= 3, id);
        assert.equal(own.at(-1).certainty, 'open', id);
    }
});

test('every claim says how sure it is and where it comes from', () => {
    for (const { id, when, certainty, text, sources: own } of entries) {
        assert.ok(CERTAINTIES[certainty], `${id}: ${when}`);
        assert.ok(when && text, id);
        assert.ok(certainty === 'open' || own.length > 0, `${id}: ${when} ohne Quelle`);
        assert.ok(own.every((source) => sources[source]), `${id}: ${when}`);
    }
});

test('every source is used, safe to open and explained in the docs', () => {
    const used = new Set(entries.flatMap((entry) => entry.sources));
    assert.deepEqual(Object.keys(sources).filter((id) => !used.has(id)), []);
    for (const { title, url } of Object.values(sources)) {
        assert.match(url, /^https:\/\//, title);
        assert.ok(notes.includes(`](${url})`), `${url} fehlt in effect-sources.md`);
    }
    for (const id of Object.keys(histories)) {
        for (const [link] of renderHistory(id).matchAll(/<a [^>]+>/g)) assert.match(link, /target="_blank" rel="noopener noreferrer"/);
    }
});

test('every machine leads to every story, next to an effect that tells it', () => {
    for (const activeSystem of ['c64', 'amiga', 'atari']) {
        const doors = [...renderEffectGuide({ system: activeSystem, lineup: null, selected: null })
            .matchAll(/data-story="([\w-]+)" data-effect="(\w+)" data-system="(\w+)"/g)];
        assert.deepEqual(doors.map(([, id]) => id), Object.keys(histories));
        for (const [, id, name, system] of doors) {
            const html = renderEffectGuide({ system: activeSystem, lineup: null, selected: { name, system } });
            assert.ok(html.includes(`data-history="${id}"`), `${id} bei ${name}`);
            assert.ok(reads(html).includes(`HISTORY: ${getHistoryTitle(id).toUpperCase()}`));
            assert.doesNotMatch(reads(html), /undefined|null/);
        }
    }
    const [, system] = renderEffectGuide({ system: 'amiga', lineup: null, selected: null }).match(/data-story="raster-bars" data-effect="\w+" data-system="(\w+)"/);
    assert.equal(system, 'amiga', 'lieber ein Effekt vom laufenden Rechner');
});
