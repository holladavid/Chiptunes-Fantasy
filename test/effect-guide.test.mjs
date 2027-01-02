// Die Effekte und ihr Museum: Urteile, Techniken, Texte und die Bewertung in den Docs erzählen dasselbe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeEffect, getEffectsOf, renderEffectGuide, renderStageStrip, stepEffect } from '../js/app/effect-guide.js';
import { effects } from '../js/content/effects.js';
import { techniques } from '../js/content/techniques.js';
import { StageManager } from '../js/visuals/dj/stage-manager.js';
import { RegisterDSE, VERDICTS, dseRegistry } from '../js/visuals/dse/registry.js';

const SYSTEMS = ['c64', 'amiga', 'atari'];
const SYMBOLS = { '✅': 'real', '🟡': 'near', '❌': 'fantasy' };
const shown = dseRegistry.map(({ metadata }) => metadata).filter((effect) => !effect.isVoid && !effect.isDisabled);
const guide = readFileSync(new URL('../doc/concepts/dse_hardware_feasibility.md', import.meta.url), 'utf8');
const rate = ([from, to]) => (from === to ? String(from) : `${from}–${to}`);
const reads = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every effect has a verdict for each machine it runs on, a technique and a text', () => {
    for (const { name, systems, hardware, techniques: shownTechniques } of shown) {
        assert.deepEqual(Object.keys(hardware).sort(), (systems.includes('all') ? [...SYSTEMS] : [...systems]).sort(), name);
        assert.ok(shownTechniques.length > 0 && shownTechniques.every((id) => techniques[id]), name);
        assert.ok(effects[name]?.title && effects[name].text && effects[name].how, name);
    }
});

test('no text or technique is left without an effect that shows it', () => {
    assert.deepEqual(Object.keys(effects).sort(), shown.map(({ name }) => name).sort());
    const used = new Set(shown.flatMap((effect) => effect.techniques));
    assert.deepEqual(Object.keys(techniques).filter((id) => !used.has(id)), []);
});

test('the assessment in the docs says the same as the app', () => {
    const rows = [...guide.matchAll(/^\| `(\w+)` \| (✅|🟡|❌) \| ([\d–,]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
    const universal = [...guide.matchAll(/^\| `(\w+)` \| ✅ \| ✅ \| ✅ \| ([^|]+) \|$/gm)];
    assert.deepEqual([rows.length, universal.length], [shown.length - 3, 3]);

    for (const [, name, symbol, fps, how, missing] of rows) {
        const [{ hardware }] = shown.filter((effect) => effect.name === name);
        const [verdict] = Object.values(hardware);
        assert.equal(verdict.verdict, SYMBOLS[symbol], name);
        assert.equal(rate(verdict.fps).replace('.', ','), fps, name);
        assert.deepEqual([effects[name].how, effects[name].missing], [how, missing], name);
    }
    for (const [, name, how] of universal) {
        const [{ hardware }] = shown.filter((effect) => effect.name === name);
        assert.ok(SYSTEMS.every((system) => hardware[system].verdict === 'real'), name);
        assert.equal(effects[name].how, how, name);
    }
});

test('the summary in the docs counts right', () => {
    for (const [system, label] of [['c64', 'C64'], ['amiga', 'Amiga 500'], ['atari', 'Atari ST']]) {
        const own = shown.filter(({ systems }) => systems.includes(system));
        const counts = VERDICTS.map((verdict) => own.filter(({ hardware }) => hardware[system].verdict === verdict).length);
        assert.match(guide, new RegExp(`\\| ${label} \\(${own.length} Effekte\\) \\| ${counts.join(' \\| ')} \\|`), system);
    }
});

test('the builder refuses verdicts nobody can act on', () => {
    class Probe {}
    const build = (...verdict) => () => RegisterDSE(Probe).systems('c64').onHardware(...verdict).build();
    assert.throws(build('c64', 'maybe'), /Invalid verdict/);
    assert.throws(build('amiga', 'real'), /Never runs on "amiga"/);
    assert.throws(build('c64', 'near', { fps: 60 }), /Invalid frame rate/);
    assert.deepEqual(build('c64', 'near', { fps: 17 })().metadata.hardware.c64, { verdict: 'near', fps: [17, 17], cell: null });
});

test('the stage reports who is on, not who is leaving', () => {
    const actor = (name, layer, state, extra = {}) => ({ state, metadata: { name, layer, lifecycle: 'managed', isVoid: false, ...extra } });
    const stage = new StageManager({ createCanvas: () => null });
    stage.activeDSEs = [
        actor('Old', 'background', 'stopping'), actor('New', 'background', 'starting'),
        actor('VoidFloor', 'floor', 'playing', { isVoid: true }),
        actor('Star', 'foreground', 'climax'), actor('Presenter', 'foreground', 'playing', { lifecycle: 'oneshot' })
    ];
    const lineup = { background: 'x', floor: 'x', foreground: 'x' };
    stage.readLineup(lineup);
    assert.deepEqual(lineup, { background: 'New', floor: null, foreground: 'Star' });
});

test('the guide explains an effect and points to its relatives on other machines', () => {
    const html = renderEffectGuide({ system: 'c64', lineup: ['ChunkyPlasma'], selected: { name: 'C64VectorStar', system: 'c64' } });
    const text = reads(html);
    assert.match(text, /EFFECT: VECTOR STAR \] NEAR/);
    assert.match(text, /\[RATE\] 12.5 FPS · HIER 25/);
    assert.match(text, /GEFÜLLTE VEKTOREN/);
    assert.match(html, /data-effect="AmigaCube" data-system="amiga"/);
    assert.match(html, /data-effect="C64VectorStar" data-system="c64" data-verdict="near"\s+aria-pressed="true"/);
    assert.doesNotMatch(text, /undefined|null|`/);
});

test('every effect of every machine can be opened', () => {
    for (const system of SYSTEMS) {
        for (const name of getEffectsOf(system)) {
            const text = reads(renderEffectGuide({ system, lineup: null, selected: { name, system } }));
            assert.ok(text.includes(effects[name].title.toUpperCase()), name);
            assert.doesNotMatch(text, /undefined|null|`|\.\. /, name);
        }
    }
    assert.equal(describeEffect('AmigaCube', 'c64'), null);
});

test('the strip knows an empty stage from a demo that is off', () => {
    assert.match(renderStageStrip(null, 'c64'), /data-start-demo/);
    assert.match(renderStageStrip([], 'c64'), /STAGE IS DARK/);
    assert.match(renderStageStrip(['Starfield', 'AmigaCube'], 'c64'), /STARFIELD|Starfield/);
    assert.doesNotMatch(renderStageStrip(['Starfield', 'AmigaCube'], 'c64'), /AmigaCube/);
});

test('the tour visits every effect of a machine once, the possible ones first', () => {
    for (const system of SYSTEMS) {
        const names = getEffectsOf(system);
        const verdicts = names.map((name) => VERDICTS.indexOf(describeEffect(name, system).verdict));
        assert.deepEqual(verdicts, [...verdicts].sort(), system);

        const visited = new Set();
        let name = names[0];
        do visited.add(name); while ((name = stepEffect(name, system, 1)) !== names[0]);
        assert.equal(visited.size, names.length, system);
        assert.equal(stepEffect(names[0], system, -1), names.at(-1));
    }
});

test('the article offers the stage, the way back or the other machine', () => {
    const open = (name, system, solo) => renderEffectGuide({ system: 'c64', lineup: solo ? [solo] : [], selected: { name, system }, solo });
    assert.match(reads(open('ChunkyPlasma', 'c64', null)), /\[ SHOW ALONE \]/);
    assert.match(reads(open('ChunkyPlasma', 'c64', 'ChunkyPlasma')), /ALONE ON STAGE .*BACK TO SHOW/);
    assert.match(reads(open('ChunkyPlasma', 'c64', 'C64FireWall')), /\[ SHOW ALONE \]/);
    assert.match(reads(open('AmigaCube', 'amiga', null)), /\[ SWITCH TO AMIGA 500 \]/);
});
