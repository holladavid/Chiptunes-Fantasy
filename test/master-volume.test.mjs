import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    clampVolume, DEFAULT_MASTER_VOLUME, loadMasterVolume, saveMasterVolume, VOLUME_STORAGE_KEY
} from '../js/audio/master-volume.js';

function memoryStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('the slider in index.html starts at the volume the engine really uses', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const slider = html.match(/<input[^>]*id="volume-slider"[^>]*>/)[0];
    assert.equal(Number(slider.match(/\bvalue="([^"]+)"/)[1]), DEFAULT_MASTER_VOLUME);
});

test('volume is stored and restored, including silence', () => {
    const storage = memoryStorage();
    assert.equal(loadMasterVolume(storage), DEFAULT_MASTER_VOLUME);
    for (const value of [0, 0.3, 1]) {
        assert.equal(saveMasterVolume(value, storage), true);
        assert.equal(loadMasterVolume(storage), value);
    }
});

test('damaged or blocked storage falls back to the default volume', () => {
    for (const damaged of ['', 'laut', 'NaN']) {
        assert.equal(loadMasterVolume(memoryStorage({ [VOLUME_STORAGE_KEY]: damaged })), DEFAULT_MASTER_VOLUME, damaged);
    }
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    assert.equal(loadMasterVolume(blocked), DEFAULT_MASTER_VOLUME);
    assert.equal(saveMasterVolume(0.5, blocked), false);
    assert.equal(loadMasterVolume(null), DEFAULT_MASTER_VOLUME);
});

test('volume stays between silence and full scale', () => {
    assert.equal(clampVolume(-1), 0);
    assert.equal(clampVolume('7'), 1);
    assert.equal(clampVolume('0.51'), 0.51);
    assert.equal(clampVolume(undefined, 0.4), 0.4);
    assert.equal(clampVolume(null, 0.4), 0.4);
});
