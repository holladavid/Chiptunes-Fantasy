// Zwei Fassungen: die Show von Chiptunes Fantasy und die Exact-Parts, die nacheinander laufen
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeEffect, renderEffectGuide } from '../js/app/effect-guide.js';
import { SetlistManager } from '../js/visuals/dj/setlist-manager.js';
import { StageManager } from '../js/visuals/dj/stage-manager.js';
import { createCast } from '../js/visuals/dse/casts.js';
import { SceneDJ } from '../js/visuals/scene-dj.js';

const actor = (name, layer = 'background', extra = {}) => ({
    metadata: { name, layer, systems: ['c64'], lifecycle: 'managed', maxInstances: 1, weight: 10, duration: 5, suppressedLayers: [], ...extra }
});
const SHOW = () => [
    actor('Sunset'), actor('Road', 'floor'), actor('Star', 'foreground'),
    actor('Limit', 'overlay', { lifecycle: 'permanent' }), actor('Presenter', 'overlay', { lifecycle: 'oneshot', duration: 2 })
];
const PARTS = () => [actor('Sunset'), actor('Road'), actor('Star'), actor('Presenter', 'background', { lifecycle: 'oneshot', duration: 2 })];

function createStage() {
    const setlist = new SetlistManager();
    const stage = new StageManager({ createCanvas: () => null });
    const info = { system: 'c64' };
    const casts = { show: SHOW(), parts: PARTS() };
    for (const dse of casts.show) setlist.registerDSE(dse);
    setlist.fillEmptyLayers(stage, info);
    return {
        setlist, stage, info,
        change: (name, macroState = 'playing') => setlist.changeCast(casts[name], stage, info, macroState, { isSequence: name === 'parts' }),
        run(seconds) {
            const seen = [];
            for (let step = 0; step < Math.round(seconds / 0.1); step++) {
                setlist.manageSwaps(stage, info, 'playing', 0.1, step % 20 === 0);
                stage.updateCrossfades('playing', 0.1);
                const names = this.names();
                if (names.join() !== seen.at(-1)?.join()) seen.push(names);
            }
            return seen;
        },
        names: () => stage.activeDSEs.filter((dse) => dse.state !== 'idle' && dse.metadata.name !== 'Limit').map((dse) => dse.metadata.name).sort()
    };
}

test('the switch keeps the front effect on stage, and the way back fills the layers around it', () => {
    const show = createStage();
    show.run(3);
    show.change('parts');
    assert.deepEqual(show.names(), ['Star']);
    assert.ok(show.stage.activeDSEs.some((dse) => dse.metadata.name === 'Limit'), 'die Limitleiste bleibt');

    show.change('show');
    assert.deepEqual(show.names(), ['Road', 'Star', 'Sunset']);
    assert.equal(new Set(show.stage.activeDSEs).size, show.stage.activeDSEs.length);
});

test('exact parts come one after the other, each once before any returns', () => {
    const show = createStage();
    show.change('parts');
    const seen = show.run(60);
    assert.ok(seen.every((names) => names.length <= 1), 'nie zwei zugleich');
    const order = seen.flat();
    assert.ok(order.length >= 6, order.join());
    for (let first = 0; first + 1 < order.length; first++) assert.notEqual(order[first], order[first + 1]);
    assert.deepEqual(order.slice(0, 3).sort(), ['Road', 'Star', 'Sunset']);
});

test('a new tune opens with its announcement as a part of its own', () => {
    const show = createStage();
    show.change('parts');
    show.run(2);
    show.setlist.triggerPresenter(show.stage, show.info, { name: 'Commando' });
    const [leaving, ...order] = show.run(12).flat();
    assert.equal(leaving, 'Star');
    assert.equal(order[0], 'Presenter');
    assert.ok(['Road', 'Sunset', 'Star'].includes(order[1]), order.join());
});

test('a solo shows the same effect in the other version, also before the music starts', () => {
    const show = createStage();
    show.setlist.setSolo('Road', show.stage, show.info, 'playing');
    show.run(3);
    show.change('parts');
    assert.equal(show.setlist.solo.metadata.name, 'Road');
    assert.deepEqual(show.run(20).flat(), ['Road']);

    show.stage.clearNonPermanentDSEs();
    show.change('show', 'idle');
    assert.deepEqual(show.names(), []);
    show.setlist.fillEmptyLayers(show.stage, show.info);
    assert.deepEqual(show.names(), ['Road']);
});

test('every machine has an exact cast, and the show never contains one of its parts', () => {
    for (const [system, parts] of [['c64', 14], ['amiga', 15], ['atari', 15]]) {
        const cast = createCast('exact', system);
        assert.equal(cast.length, parts, system);
        assert.ok(cast.every(({ metadata }) => metadata.layer === 'background' && metadata.systems.join() === system));
    }
    assert.ok(createCast('fantasy').every((dse) => !dse.constructor.name.startsWith('Exact')));
});

test('the exact stage is as small as its picture allows, the show keeps its 200 lines', () => {
    const dj = new SceneDJ({ createCanvas: () => ({ getContext: () => ({}) }) });
    assert.deepEqual(dj.resolutionFor(1280, 800), [320, 200]);
    dj.setEdition('exact', createCast('exact', 'c64'));
    assert.deepEqual(dj.resolutionFor(1280, 800), [320, 200]);
    assert.deepEqual(dj.resolutionFor(1440, 300), [960, 200]);
    assert.deepEqual(dj.resolutionFor(390, 844), [320, 693]);
    const border = createCast('exact', 'c64').filter(({ metadata }) => metadata.name === 'C64BorderRasters');
    dj.stage.activeDSEs = border;
    assert.deepEqual(dj.resolutionFor(1280, 800), [435, 272]);
    dj.stage.activeDSEs = createCast('exact', 'amiga').slice(0, 1);
    assert.deepEqual(dj.resolutionFor(1280, 800), [410, 256]);
    dj.stage.activeDSEs = createCast('exact', 'atari').slice(0, 1);
    assert.deepEqual(dj.resolutionFor(1280, 800), [320, 200]);
});

test('sign and article change with the version', () => {
    assert.equal(describeEffect('ChunkyPlasma', 'c64').badge, 'FANTASY');
    assert.equal(describeEffect('ChunkyPlasma', 'c64', 'exact').badge, 'EXACT');
    assert.equal(describeEffect('AmigaCube', 'amiga', 'exact').badge, 'EXACT');
    assert.equal(describeEffect('AtariJuliaCycler', 'atari', 'exact').badge, 'EXACT');

    const selected = { name: 'C64RasterTunnel', system: 'c64' };
    const read = (options) => renderEffectGuide({ system: 'c64', lineup: ['C64RasterTunnel'], selected, ...options }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.match(read({ edition: 'exact' }), /VERSION.*TUNNEL \] EXACT.*17 Bildern je Sekunde.*17 FPS · HIER 17/);
    assert.match(read({}), /VERSION.*TUNNEL \] FANTASY/);
});
