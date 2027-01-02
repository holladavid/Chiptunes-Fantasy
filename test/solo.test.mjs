// Solo: Ein Effekt steht allein auf der Bühne, bis jemand die Show zurückholt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SetlistManager } from '../js/visuals/dj/setlist-manager.js';
import { StageManager } from '../js/visuals/dj/stage-manager.js';

const effect = (name, layer, extra = {}) => ({
    metadata: {
        name, layer, systems: ['all'], lifecycle: 'managed', maxInstances: 1, weight: 10, duration: 5,
        climaxHold: 10, isVoid: false, isDisabled: false, suppressedLayers: [], ...extra
    }
});

function createShow() {
    const setlist = new SetlistManager();
    const stage = new StageManager({ createCanvas: () => null });
    const info = { system: 'c64' };
    for (const dse of [
        effect('Sunset', 'background'), effect('Plasma', 'background', { suppressedLayers: ['floor'] }),
        effect('Road', 'floor', { systems: ['c64'] }), effect('Star', 'foreground'), effect('Scroller', 'foreground'),
        effect('Presenter', 'overlay', { lifecycle: 'oneshot', duration: 2 })
    ]) setlist.registerDSE(dse);

    return {
        setlist, stage, info,
        solo: (name, macroState = 'playing') => setlist.setSolo(name, stage, info, macroState),
        run(seconds, macroState = 'playing') {
            for (let step = 0; step < Math.round(seconds / 0.1); step++) {
                setlist.manageSwaps(stage, info, macroState, 0.1, step % 20 === 0);
                stage.updateCrossfades(macroState, 0.1);
            }
        },
        names: () => stage.activeDSEs.filter((dse) => dse.state !== 'idle').map((dse) => dse.metadata.name).sort()
    };
}

test('a solo clears the stage and stays far beyond its usual time', () => {
    const show = createShow();
    show.setlist.fillEmptyLayers(show.stage, show.info);
    show.run(2);
    assert.ok(show.names().length >= 2);

    assert.equal(show.solo('Road'), 'Road');
    show.run(4);
    assert.deepEqual(show.names(), ['Road']);
    show.run(60);
    assert.deepEqual(show.names(), ['Road']);
});

test('an opaque layer is handed over one after the other', () => {
    const show = createShow();
    show.solo('Sunset');
    show.run(3);
    show.solo('Plasma');
    show.run(1);
    assert.deepEqual(show.names(), ['Sunset']);
    show.run(2);
    assert.deepEqual(show.names(), ['Plasma']);
});

test('a solo comes back after silence and from the middle of its fade-out', () => {
    const show = createShow();
    show.solo('Star');
    show.run(3);
    show.stage.clearNonPermanentDSEs();
    show.setlist.fillEmptyLayers(show.stage, show.info);
    assert.deepEqual(show.names(), ['Star']);

    show.run(3);
    show.solo('Scroller');
    show.run(1);
    show.solo('Star');
    show.stage.updateCrossfades('playing', 0.1);
    const star = show.stage.activeDSEs.find((dse) => dse.metadata.name === 'Star');
    assert.equal(star.state, 'starting');
    assert.ok(star.stateTime > 0.3 && star.stateTime < 0.8, `blendet bei ${star.stateTime} s wieder auf`);
});

test('the way back fills the other layers around the exhibit', () => {
    const show = createShow();
    show.solo('Star');
    show.run(30);
    assert.equal(show.solo(null), null);
    show.run(4);
    assert.ok(show.names().includes('Star'), 'der Effekt bleibt noch eine Runde');
    assert.ok(show.names().some((name) => ['Sunset', 'Plasma'].includes(name)), show.names().join());
});

test('a new tune is announced only in the show, or as the exhibit itself', () => {
    const show = createShow();
    show.solo('Star');
    show.run(3);
    show.setlist.triggerPresenter(show.stage, show.info, { name: 'Commando' });
    show.run(1);
    assert.deepEqual(show.names(), ['Star']);

    show.solo('Presenter');
    show.run(3);
    const seen = new Set();
    for (let step = 0; step < 100; step++) {
        show.run(0.1);
        seen.add(show.names().join());
    }
    assert.deepEqual([...seen].sort(), ['', 'Presenter']);
});

test('a solo ends where the effect cannot run', () => {
    const show = createShow();
    show.solo('Road');
    show.run(3);
    show.info.system = 'amiga';
    show.setlist.forceSystemChange(show.stage, show.info);
    assert.equal(show.setlist.solo, null);
    assert.equal(show.solo('Road'), null);
    assert.equal(show.solo('Star'), 'Star');
});
