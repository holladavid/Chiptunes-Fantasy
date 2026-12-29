import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, precacheFiles, precacheRevision } from '../tools/generate-precache.mjs';
import { releaseOnly } from './helpers/release-gate.mjs';

const BASE = 'https://example.test/Chiptunes-Fantasy/';
const url = (file) => new URL(file, BASE).href;
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

function manifest() {
    const sandbox = {};
    sandbox.self = sandbox;
    vm.runInNewContext(read('precache-manifest.js'), sandbox);
    return { revision: sandbox.PRECACHE_REVISION, files: [...sandbox.PRECACHE_FILES] };
}

// Minimale Nachbildung von Service-Worker-Umgebung und Cache Storage.
function loadWorker() {
    const listeners = {};
    const stores = new Map();
    const network = { online: true, status: 200, requests: [] };
    const fetch = async (request) => {
        network.requests.push(request);
        if (!network.online) throw new TypeError('offline');
        return new Response(`body of ${request.url}`, { status: network.status });
    };
    const key = (request, ignoreSearch) => {
        const target = new URL(typeof request === 'string' ? request : request.url);
        if (ignoreSearch) target.search = '';
        return target.href;
    };
    const open = async (name) => {
        if (!stores.has(name)) {
            const entries = new Map();
            stores.set(name, {
                entries,
                match: async (request, options = {}) => entries.get(key(request, options.ignoreSearch))?.clone(),
                put: async (request, response) => { entries.set(key(request), response); },
                addAll: async (requests) => {
                    for (const request of requests) entries.set(key(request), await fetch(request));
                }
            });
        }
        return stores.get(name);
    };
    const sandbox = {
        URL, Request, Response, Headers, fetch,
        caches: { open, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) },
        location: new URL('sw.js', BASE),
        clients: { claim: async () => {} },
        skipWaiting: async () => {},
        addEventListener: (type, handler) => { listeners[type] = handler; }
    };
    sandbox.self = sandbox;
    const context = vm.createContext(sandbox);
    sandbox.importScripts = (file) => vm.runInContext(read(file), context);
    vm.runInContext(read('sw.js'), context);

    const lifecycle = async (type) => {
        const pending = [];
        listeners[type]({ waitUntil: (promise) => pending.push(promise) });
        await Promise.all(pending);
    };
    // null = der Worker greift nicht ein, der Browser lädt selbst.
    const request = async (file, { method = 'GET', mode = 'cors', headers } = {}) => {
        const pending = [];
        let response = null;
        listeners.fetch({
            request: { url: url(file), method, mode, headers: new Headers(headers) },
            respondWith: (promise) => { response = promise; },
            waitUntil: (promise) => pending.push(promise)
        });
        const result = response && await response;
        await Promise.all(pending);
        return result;
    };
    const cache = () => stores.get(`chiptunes-fantasy-${manifest().revision}`);
    return { stores, network, open, lifecycle, request, cache };
}

test('install precaches the whole app shell and bypasses the HTTP cache', async () => {
    const worker = loadWorker();
    await worker.lifecycle('install');
    const { files } = manifest();
    assert.equal(worker.cache().entries.size, files.length);
    assert.ok(worker.cache().entries.has(url('./')));
    assert.ok(worker.cache().entries.has(url('js/app.js')));
    assert.ok(worker.network.requests.every((request) => request.cache === 'reload'));
});

test('activate removes older Chiptunes caches and leaves foreign caches alone', async () => {
    const worker = loadWorker();
    await worker.open('chiptunes-fantasy-v1');
    await worker.open('another-app');
    await worker.lifecycle('install');
    await worker.lifecycle('activate');
    assert.deepEqual([...worker.stores.keys()].sort(), ['another-app', `chiptunes-fantasy-${manifest().revision}`]);
});

test('offline serves the app shell, including navigations with a query string', async () => {
    const worker = loadWorker();
    await worker.lifecycle('install');
    worker.network.online = false;
    assert.equal(await (await worker.request('js/app.js')).text(), `body of ${url('js/app.js')}`);
    assert.equal(await (await worker.request('./?from=pwa', { mode: 'navigate' })).text(), `body of ${url('./')}`);
    await assert.rejects(worker.request('tracks/c64/games/never-played.sid'), /offline/);
});

test('a track is cached on demand and then available offline', async () => {
    const worker = loadWorker();
    await worker.request('tracks/amiga/demoscene/elysium.mod');
    worker.network.online = false;
    const cached = await worker.request('tracks/amiga/demoscene/elysium.mod');
    assert.equal(cached.status, 200);
});

test('errors, partial requests, writes and foreign origins are never cached', async () => {
    const worker = loadWorker();
    worker.network.status = 404;
    await worker.request('tracks/missing.sid');
    worker.network.status = 200;
    assert.equal(await worker.request('tracks/a.sid', { headers: { range: 'bytes=0-9' } }), null);
    assert.equal(await worker.request('tracks/a.sid', { method: 'POST' }), null);
    assert.equal(await worker.request('https://elsewhere.test/script.js'), null);
    worker.network.online = false;
    await assert.rejects(worker.request('tracks/missing.sid'), /offline/);
});

test('the app shell brings its own fonts and loads nothing from third parties', () => {
    const { files } = manifest();
    assert.ok(files.filter((file) => file.endsWith('.woff2')).length >= 2);
    const loaded = [...read('index.html').matchAll(/<(link|script|img)\b[^>]*>/g)]
        .map((match) => match[0]).filter((tag) => !/rel="canonical"/.test(tag));
    for (const tag of loaded) assert.doesNotMatch(tag, /(?:src|href)="(?:https?:)?\/\//, tag);
    for (const file of files.filter((name) => name.endsWith('.css'))) {
        assert.doesNotMatch(read(file), /@import|url\(\s*['"]?(?:https?:)?\/\//, file);
    }
});

test('precache manifest lists exactly the app files on disk (npm run precache)', () => {
    assert.deepEqual(manifest().files, ['./', ...precacheFiles()]);
});

test('every local file referenced by index.html, the manifest and the CSS is precached', () => {
    const listed = new Set(manifest().files);
    const local = (reference) => reference && !/^([a-z]+:|#|\/\/)/i.test(reference);
    const references = [...read('index.html').matchAll(/<(?:link|script|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)]
        .map((match) => match[1]).filter(local);
    references.push(...JSON.parse(read('manifest.json')).icons.map((icon) => icon.src));
    for (const file of listed) {
        if (!file.endsWith('.css')) continue;
        for (const match of read(file).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
            if (local(match[1])) references.push(path.posix.join(path.posix.dirname(file), match[1]));
        }
    }
    assert.ok(references.length > 3);
    for (const reference of references) {
        const file = reference.split(/[?#]/)[0].replace(/^\.\//, '');
        assert.ok(existsSync(path.join(ROOT, file)), `fehlt auf der Platte: ${reference}`);
        assert.ok(listed.has(file), `nicht im Precache: ${reference}`);
    }
});

test('precache revision matches the shipped files', { skip: releaseOnly }, () => {
    assert.equal(manifest().revision, precacheRevision(), 'vor dem Release: npm run precache');
});
