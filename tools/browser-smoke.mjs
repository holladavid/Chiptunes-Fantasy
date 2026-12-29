// Bedienung im echten Browser: Start, Abspielen, Weiter, Subsongs, Spulen, Kerne, Suche, Museum,
// Lautstärke, Links, Scene-DJ, Vollbild, Fehler und Offline.
//   npm install --no-save playwright && npx playwright install chromium
//   npm run test:browser
// Läuft in der CI (.github/workflows/test.yml). Mit CHROMIUM_PATH lässt sich ein vorhandener Browser nutzen.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

let browser;
let server;
let origin;

before(async () => {
    server = createServer((request, response) => {
        const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        const file = path.resolve(ROOT, `.${pathname === '/' ? '/index.html' : pathname}`);
        try {
            if (!file.startsWith(ROOT + path.sep)) throw new Error('außerhalb des Projekts');
            const body = readFileSync(file);
            response.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
            response.end(body);
        } catch {
            response.writeHead(pathname === '/favicon.ico' ? 204 : 404);
            response.end();
        }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://localhost:${server.address().port}`;
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
});

after(async () => {
    await browser?.close();
    server?.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
});

// Öffnet die App in einem frischen Profil und prüft am Ende: keine Fehler, keine Anfragen an Dritte.
async function withApp({ hash = '', device = DESKTOP, serviceWorkers = 'block', allowErrors = false }, run) {
    const context = await browser.newContext({ ...device, serviceWorkers });
    const problems = [];
    try {
        const page = await context.newPage();
        page.on('pageerror', (error) => problems.push(`pageerror: ${error}`));
        page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
        context.on('request', (request) => {
            if (/^https?:/.test(request.url()) && !request.url().startsWith(origin)) problems.push(`Anfrage an Dritte: ${request.url()}`);
        });
        await page.goto(`${origin}/${hash}`);
        await run(page, context);
        if (!allowErrors) assert.deepEqual(problems, []);
    } finally {
        await context.close();
    }
}

// Der Klick auf den Boot-Screen ist die einzige Nutzergeste: Autoplay bleibt wie im normalen Browser gesperrt.
async function boot(page) {
    await page.click('#boot-screen');
    await page.locator('#tracklist li').first().waitFor();
}

const waitForTrack = (page, title, subsong = '') => page.waitForFunction(([wantedTitle, wantedSubsong]) =>
    document.body.dataset.playbackState === 'playing'
    && document.getElementById('now-playing-title').textContent.toLowerCase() === wantedTitle.toLowerCase()
    && document.getElementById('subsong-display').textContent.includes(wantedSubsong), [title, subsong], { timeout: 20000 });

const hashOf = (page) => page.evaluate(() => window.location.hash);
const releaseFocus = (page) => page.evaluate(() => document.activeElement?.blur());

async function assertAudible(page) {
    await page.waitForFunction(async () => {
        const { getAnalyserNode, getAudioContext } = await import('/js/audio/audio-controller.js');
        const samples = new Float32Array(getAnalyserNode().fftSize);
        getAnalyserNode().getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
        return getAudioContext().state === 'running' && rms > 1e-4;
    }, null, { timeout: 10000 });
}

async function volumes(page) {
    return page.evaluate(async () => {
        const { getMasterGain } = await import('/js/audio/audio-controller.js');
        return { slider: Number(document.getElementById('volume-slider').value), gain: getMasterGain().gain.value };
    });
}

test('ein Stück aus der Liste spielt hörbar', () => withApp({}, async (page) => {
    await boot(page);
    await page.fill('#track-search', 'games/commando');
    await page.locator('#tracklist li[data-track-index]').first().click();
    await waitForTrack(page, 'Commando', '1/19');
    await assertAudible(page);
    assert.equal(await hashOf(page), '#/c64/games/commando.sid');
    assert.match(await page.title(), /^Commando/i);
}));

test('„Weiter“ und „Zurück“ wechseln das Stück, die Subsong-Tasten den Subsong', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando', '1/19');

    await page.click('#btn-next');
    await waitForTrack(page, 'Monty on the Run', '1/19');
    await releaseFocus(page);
    await page.keyboard.press('p');
    await waitForTrack(page, 'Commando', '1/19');

    assert.ok(await page.locator('#btn-subsong-prev').isDisabled());
    await page.click('#btn-subsong-next');
    await waitForTrack(page, 'Commando', '2/19');
    await assertAudible(page);
    assert.equal(await hashOf(page), '#/c64/games/commando.sid?sub=2');
    await releaseFocus(page);
    await page.keyboard.press(',');
    await waitForTrack(page, 'Commando', '1/19');
    assert.equal(await hashOf(page), '#/c64/games/commando.sid');
}));

test('Amiga- und Atari-Stücke mit Subsongs folgen derselben Regel', () => withApp({ hash: '#/amiga/games/wings-of-death/level-1.hipc' }, async (page) => {
    await boot(page);
    await page.waitForFunction(() => document.getElementById('subsong-display').textContent === '[SUB 1/2]');
    await page.click('#btn-subsong-next');
    await page.waitForFunction(() => document.getElementById('subsong-display').textContent === '[SUB 2/2]');
    const before = await page.locator('#tracklist .selected-track').getAttribute('data-track-index');
    await page.click('#btn-next');
    await page.waitForFunction((index) => document.querySelector('#tracklist .selected-track')?.dataset.trackIndex === String(Number(index) + 1), before);

    await page.evaluate(() => { window.location.hash = '#/atari/games/spherical.sndh?sub=3'; });
    await page.waitForFunction(() => document.getElementById('subsong-display').textContent === '[SUB 3/6]');
    await assertAudible(page);
}));

test('nach kurzen Effekten geht es automatisch mit dem nächsten Stück weiter', () => withApp({ hash: '#/c64/games/commando.sid?sub=3' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando', '3/19');
    await page.waitForFunction(() => !document.getElementById('subsong-display').textContent.includes('3/19'), null, { timeout: 20000 });
    await waitForTrack(page, 'Monty on the Run', '1/19');
}));

test('der Lautstärkeregler zeigt den echten Pegel und merkt ihn sich', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    const start = await volumes(page);
    assert.ok(Math.abs(start.slider - start.gain) < 0.001, JSON.stringify(start));

    await page.locator('#volume-slider').focus();
    for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(400);
    const changed = await volumes(page);
    assert.ok(Math.abs(changed.slider - (start.slider - 0.05)) < 0.001, JSON.stringify(changed));
    assert.ok(Math.abs(changed.slider - changed.gain) < 0.005, JSON.stringify(changed));

    await page.reload();
    await boot(page);
    await waitForTrack(page, 'Commando');
    const restored = await volumes(page);
    assert.ok(Math.abs(restored.slider - changed.slider) < 0.001 && Math.abs(restored.gain - changed.slider) < 0.005, JSON.stringify(restored));
}));

test('ein Link startet Maschine, Stück und Subsong; Neuladen behält sie', () => withApp({ hash: '#/c64/games/last-ninja.sid?sub=5' }, async (page) => {
    assert.equal(await page.locator('#boot-link').textContent(), 'LOAD "LAST-NINJA",8,1');
    await boot(page);
    await page.waitForFunction(() => document.getElementById('subsong-display').textContent === '[SUB 5/11]');
    await assertAudible(page);

    await page.reload();
    await boot(page);
    await page.waitForFunction(() => document.getElementById('subsong-display').textContent === '[SUB 5/11]');

    await page.click('.tab-btn[data-theme="theme-amiga"]');
    await page.waitForFunction(() => window.location.hash === '#/amiga');
    await page.evaluate(() => { window.location.hash = '#/atari/games/xenon/title.ym'; });
    await waitForTrack(page, 'Xenon (Title)');
    assert.ok(await page.evaluate(() => document.body.classList.contains('theme-atari')));
}));

test('[ COPY LINK ] legt die Adresse in die Zwischenablage', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page, context) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await boot(page);
    await waitForTrack(page, 'Commando');
    await page.click('#btn-copy-link');
    await page.waitForFunction(() => document.getElementById('btn-copy-link').textContent === '[ LINK COPIED ]');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${origin}/#/c64/games/commando.sid`);
}));

test('fehlerhafte Links enden nicht in einem Fehler', () => withApp({ hash: '#/c64/games/gibt-es-nicht.sid' }, async (page) => {
    assert.ok(await page.locator('#boot-link').isHidden());
    await boot(page);
    await page.waitForFunction(() => document.getElementById('now-playing-detail').textContent.startsWith('LINKED TRACK NOT FOUND'));
    assert.ok(await page.locator('#btn-copy-link').isDisabled());
    await page.evaluate(() => { window.location.hash = '#/c64/games/commando.sid?sub=99'; });
    await waitForTrack(page, 'Commando', '1/19');
    await page.evaluate(() => { window.location.hash = '#/atari/games/spherical.sndh?sub=99'; });
    await page.waitForFunction(() => document.getElementById('subsong-display').textContent === '[SUB 1/6]');
}));

test('der Scene-DJ ist auffindbar und über jede Bedienung derselbe Schalter', () => withApp({}, async (page) => {
    await boot(page);
    const pressed = () => page.evaluate(() => [...document.querySelectorAll('[data-scene-dj-toggle], #brand-logo')]
        .map((element) => element.getAttribute('aria-pressed')).join());

    await page.click('#btn-scene-dj'); // ohne Stück startet die Demo gleich mit Musik
    await page.waitForFunction(() => document.body.dataset.playbackState === 'playing');
    assert.equal(await pressed(), 'true,true,true');
    assert.equal(await page.locator('#btn-scene-dj').innerText(), 'STOP DEMO');

    await page.mouse.move(700, 700);
    await page.waitForFunction(() => document.getElementById('visual-zone').classList.contains('user-inactive'), null, { timeout: 8000 });
    assert.ok(await page.locator('#btn-scene-dj').isVisible(), 'der Schalter bleibt sichtbar, auch wenn das Logo ausblendet');

    await releaseFocus(page);
    await page.keyboard.press('d');
    assert.equal(await pressed(), 'false,false,false');
    await page.dispatchEvent('#brand-logo', 'click');
    assert.equal(await pressed(), 'true,true,true');

    await page.keyboard.press('m');
    await page.waitForFunction(() => document.body.classList.contains('eco-mode'));
    await page.keyboard.press('d');
    await page.waitForFunction(() => !document.body.classList.contains('eco-mode'));
    assert.equal(await pressed(), 'true,true,true', 'aus dem Pure-Audio-Modus heraus startet D die Demo');
}));

test('Pause, Fortsetzen und Spulen über Leertaste, Regler und Sperrbildschirm', () => withApp({ hash: '#/amiga/demoscene/space-debris.mod' }, async (page) => {
    await page.addInitScript(() => {
        window.mediaActions = {};
        navigator.mediaSession.setActionHandler = (action, handler) => { window.mediaActions[action] = handler; };
    });
    await page.reload();
    await boot(page);
    await page.waitForFunction(() => document.body.dataset.playbackState === 'playing');
    const seconds = () => page.evaluate(() => {
        const [minutes, rest] = document.getElementById('time-current').textContent.split(':').map(Number);
        return minutes * 60 + rest;
    });

    await releaseFocus(page);
    await page.keyboard.press(' ');
    assert.equal(await page.evaluate(() => document.body.dataset.playbackState), 'paused');
    assert.equal(await page.locator('#btn-play').innerText(), 'RESUME BUS');
    await page.keyboard.press(' ');
    assert.equal(await page.evaluate(() => document.body.dataset.playbackState), 'playing');

    await page.locator('#progress-slider').fill('50');
    await page.waitForTimeout(600);
    const middle = await seconds();
    assert.ok(middle > 140 && middle < 165, `Mitte von 5:05: ${middle} s`);
    await page.evaluate(() => window.mediaActions.seekto({ seekTime: 30 }));
    await page.waitForTimeout(600);
    assert.ok(Math.abs(await seconds() - 30) <= 3, `Sprung auf 30 s: ${await seconds()} s`);
    await page.evaluate(() => window.mediaActions.nexttrack());
    await page.waitForFunction(() => !window.location.hash.includes('space-debris') && document.body.dataset.playbackState === 'playing');
}));

test('ein gewählter Kern bleibt gewählt, und die Anzeige stimmt', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    await page.selectOption('#core-selector', { label: await page.locator('#core-selector option', { hasText: 'Fantasy Studio' }).innerText() });
    await waitForTrack(page, 'Commando');
    await assertAudible(page);

    await page.click('.tab-btn[data-theme="theme-amiga"]');
    await page.waitForFunction(() => window.location.hash === '#/amiga');
    await page.evaluate(() => { window.location.hash = '#/c64/games/commando.sid'; });
    await waitForTrack(page, 'Commando');
    assert.match(await page.locator('#core-selector option:checked').innerText(), /Fantasy Studio/);
    assert.match(await page.locator('#living-silicon-title').innerText(), /SID FANTASY STUDIO/);
}));

test('ein Kernwechsel während des Ladens spielt das neue Stück, nicht das alte', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/wizball.sid', async (route) => { await held; await route.continue(); });
    await page.fill('#track-search', 'games/wizball');
    await page.locator('#tracklist li[data-track-index]').first().click();
    await page.waitForFunction(() => document.body.dataset.playbackState === 'loading');
    await page.selectOption('#core-selector', '1');
    release();
    await waitForTrack(page, 'Wizball');
    assert.equal(await hashOf(page), '#/c64/games/wizball.sid');
    await assertAudible(page);
}));

test('Ordner, Suche und Museum', () => withApp({}, async (page) => {
    await boot(page);
    await page.locator('#tracklist .tracklist-folder', { hasText: 'demoscene' }).click();
    assert.equal(await page.locator('#tracklist-breadcrumb').innerText().then((text) => text.replace(/\s+/g, '')), 'C64:/demoscene/');
    await page.locator('#tracklist .tracklist-navigation').click();

    await releaseFocus(page);
    await page.keyboard.press('/');
    await page.keyboard.type('hubbard commando');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForTrack(page, 'Commando');
    assert.match(await page.locator('#info-text').innerText(), /ROB HUBBARD — COMMANDO/);
    assert.match(await page.locator('#info-text .terminal-grid').innerText(), /\$5000 · 3\.9 KB/);

    await page.click('#btn-museum-hardware');
    assert.match(await page.locator('#info-text').innerText(), /ACTIVE TRACK: COMMANDO/i);
    await page.click('#info-text [data-jump-museum-tab="story"]');
    await releaseFocus(page);
    await page.keyboard.press('a');
    assert.equal(await page.evaluate(() => document.body.dataset.rightMode), 'museum');
    await page.keyboard.press('a');
    assert.equal(await page.evaluate(() => document.body.dataset.rightMode), 'split');
}));

test('Vollbild samt iOS-Ersatz, Setup und Pure Audio schließen mit Escape', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    await releaseFocus(page);
    await page.evaluate(() => { document.getElementById('visual-zone').requestFullscreen = () => Promise.reject(new Error('iPhone')); });
    const mode = () => page.evaluate(() => document.body.dataset.stageMode);

    await page.keyboard.press('f');
    await page.waitForFunction(() => document.body.dataset.stageMode === 'fullscreen');
    await page.keyboard.press('Escape');
    assert.equal(await mode(), 'windowed');
    assert.equal(await page.evaluate(() => document.getElementById('visual-zone').parentElement.id), 'demo-container');

    await releaseFocus(page);
    await page.keyboard.press('c');
    assert.ok(await page.locator('#display-setup-dialog').isVisible());
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#display-setup-dialog').isHidden());

    await releaseFocus(page);
    await page.keyboard.press('m');
    assert.equal(await mode(), 'pure-audio');
    await page.keyboard.press('Escape');
    assert.equal(await mode(), 'windowed');
}));

test('Pure Audio hält den Bildschirm auch nach einem Tab-Wechsel an', () => withApp({}, async (page) => {
    await page.addInitScript(() => {
        window.screenLocks = [];
        const request = async () => {
            const lock = Object.assign(new EventTarget(), { released: false });
            lock.release = async () => { lock.released = true; lock.dispatchEvent(new Event('release')); };
            window.screenLocks.push(lock);
            return lock;
        };
        Object.defineProperty(navigator, 'wakeLock', { value: { request } });
    });
    await page.reload();
    await boot(page);
    const locks = () => page.evaluate(() => window.screenLocks.map((lock) => lock.released));
    await page.click('#btn-eco');
    assert.deepEqual(await locks(), [false]);

    await page.evaluate(() => window.screenLocks[0].release()); // so verhält sich der Browser im Hintergrund
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.deepEqual(await locks(), [true, false]);

    await page.click('#btn-eco-off');
    assert.deepEqual(await locks(), [true, true]);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.equal((await locks()).length, 2, 'außerhalb von Pure Audio keine Sperre');
}));

test('ein fehlendes Stück zeigt einen Fehler, und der zweite Versuch gelingt', () => withApp({ allowErrors: true }, async (page) => {
    await boot(page);
    await page.route('**/commando.sid', (route) => route.fulfill({ status: 404 }));
    await page.fill('#track-search', 'games/commando');
    await page.locator('#tracklist li[data-track-index]').first().click();
    await page.waitForFunction(() => document.body.dataset.playbackState === 'error');
    assert.match(await page.locator('#info-text').innerText(), /ROM INJECTION FAULT/);
    await page.unroute('**/commando.sid');
    await page.click('#btn-play');
    await waitForTrack(page, 'Commando');
}));

test('auf dem Handy passt die Leiste, und die Demo läuft', () => withApp({ hash: '#/c64/games/commando.sid', device: PHONE }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando', '1/19');
    const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        clipped: [...document.querySelectorAll('#playback-bar button')]
            .filter((button) => button.offsetParent && button.scrollWidth > button.clientWidth + 1).map((button) => button.id)
    }));
    assert.deepEqual(layout, { overflow: 0, clipped: [] });
    await page.tap('#btn-scene-dj');
    assert.equal(await page.locator('#btn-scene-dj').getAttribute('aria-pressed'), 'true');
}));

test('ohne Netz startet die App samt Schriften, und Gehörtes spielt weiter', () => withApp(
    { hash: '#/c64/games/commando.sid', serviceWorkers: 'allow', allowErrors: true },
    async (page, context) => {
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload(); // ab jetzt läuft jede Anfrage über den Service Worker
        await boot(page);
        await waitForTrack(page, 'Commando');

        await context.setOffline(true);
        await page.reload();
        await boot(page);
        await waitForTrack(page, 'Commando');
        await assertAudible(page);
        const fonts = await page.evaluate(async () => Promise.all(['Press Start 2P', 'VT323']
            .map(async (family) => (await document.fonts.load(`16px "${family}"`)).length)));
        assert.deepEqual(fonts, [1, 1]);

        await page.fill('#track-search', 'games/wizball');
        await page.locator('#tracklist li[data-track-index]').first().click();
        await page.waitForFunction(() => document.body.dataset.playbackState === 'error');
        assert.match(await page.locator('#now-playing-detail').textContent(), /^NO CONNECTION/);
    }
));

const stageState = (page) => page.evaluate(() => ({
    hash: window.location.hash,
    core: document.getElementById('core-selector').selectedIndex,
    demo: document.getElementById('btn-scene-dj').getAttribute('aria-pressed'),
    isLibraryVisible: document.getElementById('tracklist').getClientRects().length > 0
}));

test('Leistungstest: misst, lässt sich abbrechen und stellt danach alles wieder her', () => withApp({ hash: '#/amiga/demoscene/space-debris.mod' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'space_debris');
    await page.selectOption('#core-selector', { index: 1 });
    await waitForTrack(page, 'space_debris');
    const before = await stageState(page);

    await page.click('#btn-speed-test');
    assert.equal((await stageState(page)).isLibraryVisible, false);
    await page.click('#btn-speed-test-start');
    await waitForTrack(page, 'Commando');
    assert.equal((await stageState(page)).demo, 'true');
    await page.locator('#speed-test-results li').first().waitFor({ timeout: 30000 });
    assert.match(await page.textContent('#speed-test-results li'), /^C64 EXACT\d+ %(OK|TIGHT|\d+ MS LOST)$/);

    await page.click('#btn-speed-test-close');
    await waitForTrack(page, 'space_debris');
    assert.deepEqual(await stageState(page), before);
    await page.click('#btn-speed-test');
    assert.match(await page.textContent('#speed-test-message'), /^CAN THIS DEVICE/);
}));

test('Leistungstest: startet auch aus der Pause, und wer dabei ein anderes Stück wählt, behält es', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    await page.selectOption('#core-selector', { index: 2 });
    await waitForTrack(page, 'Commando');
    await page.click('#btn-play');
    await page.waitForFunction(() => document.body.dataset.playbackState === 'paused');
    await page.click('#btn-speed-test');
    await page.click('#btn-speed-test-start');
    await waitForTrack(page, 'Commando');
    await page.keyboard.press('n');
    await page.waitForFunction(() => /PLAYBACK CHANGED/.test(document.getElementById('speed-test-message').textContent));
    await page.waitForFunction(() => document.body.dataset.playbackState === 'playing' && document.getElementById('core-selector').selectedIndex === 2);
    assert.notEqual(await hashOf(page), '#/c64/games/commando.sid');
    assert.equal(await page.isVisible('#btn-speed-test-copy'), false);
    await assertAudible(page);
}));
