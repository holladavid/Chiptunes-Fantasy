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
    await page.selectOption('#core-selector', { label: await page.locator('#core-selector option', { hasText: 'Chiptunes Fantasy' }).innerText() });
    await waitForTrack(page, 'Commando');
    await assertAudible(page);

    await page.click('.tab-btn[data-theme="theme-amiga"]');
    await page.waitForFunction(() => window.location.hash === '#/amiga');
    await page.evaluate(() => { window.location.hash = '#/c64/games/commando.sid'; });
    await waitForTrack(page, 'Commando');
    assert.match(await page.locator('#core-selector option:checked').innerText(), /Chiptunes Fantasy/);
    assert.match(await page.locator('#living-silicon-title').textContent(), /SID 6581 FANTASY STUDIO/);
}));

test('jeder C64-Kern spielt einen 6581- und einen 8580-Titel, und der Titel nennt den Chip', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    const cores = await page.locator('#core-selector option').count();
    assert.equal(cores, 4);
    for (const [hash, name, model] of [['commando', 'Commando', '6581'], ['robocop-3', 'Robocop 3', '8580']]) {
        await page.evaluate((file) => { window.location.hash = `#/c64/games/${file}.sid`; }, hash);
        await waitForTrack(page, name);
        for (let core = 0; core < cores; core++) {
            await page.selectOption('#core-selector', String(core));
            await waitForTrack(page, name);
            await assertAudible(page);
            const isSynth = /Blade Runner/.test(await page.locator('#core-selector option:checked').innerText());
            assert.match(await page.locator('#living-silicon-title').textContent(), isSynth ? /BLADE RUNNER SYNTHS/ : new RegExp(model));
        }
    }
}));

test('Living Silicon nennt Digidrums mit Stimme und Timer und die Ausgangsstufe des gewählten Kerns', () => withApp({
    hash: '#/atari/games/wings-of-death/level-1.ym'
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Wing of Death Level');
    // Beide Zeilen im selben Augenblick lesen: Ein Schlag dauert nur wenige Bilder.
    const target = await page.waitForFunction(() => /^DIGI: SMP #0\d$/.test(document.querySelector('.ym-digi-status').textContent)
        && document.querySelector('.ym-digi-target').textContent, null, { timeout: 15000 });
    assert.equal(await target.jsonValue(), 'TIMER 6.1kHz -> DAC C');
    const board = page.locator('[data-core-label="board"]');
    assert.equal(await board.textContent(), 'ATARI ST · BOARD MODEL');

    await page.selectOption('#core-selector', { label: await page.locator('#core-selector option', { hasText: 'Chiptunes Fantasy' }).innerText() });
    await waitForTrack(page, 'Wing of Death Level');
    assert.equal(await board.textContent(), 'STUDIO MIX · NO ST BOARD');
}));

test('alle drei Atari-Kerne spielen SNDH-Programme und VGM-Mitschnitte, und der Mitschnitt lässt sich spulen', () => withApp({
    hash: '#/atari/games/jupiter-probe.sndh'
}, async (page) => {
    await boot(page);
    for (const [path, title] of [['games/jupiter-probe.sndh', 'Jupiter Probe'], ['games/wings-of-death/title-stfm.vgz', 'Title Theme']]) {
        await page.evaluate((hash) => { window.location.hash = hash; }, `#/atari/${path}`);
        await waitForTrack(page, title);
        const names = await page.locator('#core-selector option').allInnerTexts();
        assert.equal(names.length, 3);
        for (const label of names) {
            await page.selectOption('#core-selector', { label });
            await waitForTrack(page, title);
            await assertAudible(page);
        }
    }
    await page.keyboard.press('ArrowRight');
    const position = await page.evaluate(async () => {
        const { seekToSeconds } = await import('/js/app/transport.js');
        const { state } = await import('/js/app/state.js');
        seekToSeconds(120);
        await new Promise((resolve) => setTimeout(resolve, 800));
        return state.lastKnownFrame / 44100;
    });
    assert.ok(position > 119 && position < 125, `${position} s`);
    await assertAudible(page);
}));

// Zustand der Großansicht: Wo ist der Chip, und wie groß ist seine kleinste Schrift?
const chipView = (page) => page.evaluate(() => {
    const svg = document.querySelector('.silicon-die-wrapper svg');
    const matrix = svg.getScreenCTM();
    const scale = Math.hypot(matrix.a, matrix.b);
    const { width, height } = svg.getBoundingClientRect();
    return {
        open: document.getElementById('chip-zoom').open,
        parent: document.getElementById('living-silicon-container').parentElement.id,
        smallestText: Math.min(...[...svg.querySelectorAll('text')].map((text) => parseFloat(getComputedStyle(text).fontSize) * scale)),
        isUpright: height > width,
        scrollY: Math.round(window.scrollY)
    };
});

test('die Großansicht zeigt den Chip lesbar im ganzen Fenster und gibt ihn unversehrt zurück', () => withApp({
    hash: '#/atari/games/wings-of-death/level-1.ym'
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Wing of Death Level');
    const successor = () => page.evaluate(() => document.getElementById('living-silicon-container').nextElementSibling.className);
    const before = await successor();

    await page.click('.silicon-die-wrapper');
    let view = await chipView(page);
    assert.equal(view.open && view.parent, 'chip-zoom');
    assert.ok(view.smallestText >= 6, `kleinste Schrift ${view.smallestText} px`);
    assert.equal(await page.textContent('#chip-zoom-title'), 'ATARI ST YM2149F EXACT');
    assert.match(await page.textContent('#chip-zoom-track'), /Wing of Death Level/i);

    await page.keyboard.press('n'); // Wechsel bei offener Großansicht: Der Chip zeigt das neue Stück.
    await page.waitForFunction(() => document.body.dataset.playbackState === 'playing' && window.location.hash.endsWith('/level-2.ym'));
    await page.waitForFunction(() => /[1-9]\d* Hz/.test(document.querySelector('.ym-visualization').textContent));

    await page.keyboard.press('Escape');
    view = await chipView(page);
    assert.equal(view.open, false);
    assert.equal(view.parent, 'museum-panel');
    await page.waitForFunction(() => document.activeElement.classList.contains('silicon-zoom-btn'));
    assert.equal(await successor(), before);

    await page.keyboard.press('a'); // Das Museum verdeckt den Chip, Z zeigt ihn trotzdem.
    await page.keyboard.press('z');
    assert.ok(await page.locator('.silicon-die-wrapper svg').isVisible());
    await page.keyboard.press('m'); // Alles andere schließt zuerst die Großansicht.
    assert.equal((await chipView(page)).open, false);
    assert.equal(await page.evaluate(() => document.body.dataset.stageMode), 'pure-audio');
    await page.keyboard.press('z');
    assert.equal((await chipView(page)).open, false, 'ohne Grafik keine Großansicht');
}));

test('auf dem Handy liegt der große Chip quer, und die Zurück-Geste schließt ihn', () => withApp({
    hash: '#/amiga/demoscene/space-debris.mod', device: PHONE
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'space_debris');
    await page.locator('.silicon-die-wrapper').scrollIntoViewIfNeeded();
    const before = await chipView(page);
    await page.tap('.silicon-die-wrapper');
    const view = await chipView(page);
    assert.ok(view.open && view.isUpright && view.smallestText > before.smallestText * 2, JSON.stringify({ before, view }));

    await page.evaluate(() => document.getElementById('chip-zoom').close());
    await page.waitForFunction(() => document.getElementById('living-silicon-container').parentElement.id === 'museum-panel');
    assert.equal((await chipView(page)).scrollY, before.scrollY);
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

test('ein Schild auf der Bühne öffnet den Text zum Effekt, auch aus dem Vollbild', () => withApp({
    hash: '#/amiga/demoscene/space-debris.mod'
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'space_debris');
    const label = page.locator('.effect-label:visible').first();
    assert.equal(await label.count(), 0, 'ohne Demo kein Schild');

    await page.click('#btn-museum-effects');
    await page.click('[data-start-demo]');
    await label.waitFor();
    assert.match(await page.locator('[data-effect-strip]').innerText(), /ON STAGE NOW/);

    await page.evaluate(() => { document.getElementById('visual-zone').requestFullscreen = () => Promise.reject(new Error('iPhone')); });
    await page.click('#btn-fullscreen');
    await page.waitForFunction(() => document.body.dataset.stageMode === 'fullscreen');
    const title = await page.evaluate(() => {
        const button = document.querySelector('.effect-label:not([hidden])');
        button.click();
        return button.querySelector('.effect-title').textContent;
    });
    await page.waitForFunction(() => document.body.dataset.stageMode === 'windowed' && document.body.dataset.rightMode === 'museum');
    const article = page.locator('#info-text h3').first();
    assert.ok((await article.innerText()).includes(`EFFECT: ${title.toUpperCase()}`), title);

    // Wer liest, liest weiter: Das nächste Stück ändert am Text nichts, ein anderer Rechner nur die Liste.
    await page.locator('.effect-catalogue [data-effect="AmigaCube"]:not([data-story])').click();
    await page.click('#btn-next');
    await page.waitForFunction(() => document.body.dataset.playbackState === 'playing'
        && document.getElementById('now-playing-title').textContent.toLowerCase() !== 'space_debris');
    assert.match(await article.innerText(), /EFFECT: GLENZ CUBE/);
    await page.click('.effect-relatives [data-effect="C64VectorStar"]');
    assert.match(await article.innerText(), /EFFECT: VECTOR STAR/);
    await page.click('.tab-btn[data-theme="theme-c64"]');
    await page.waitForFunction(() => document.body.classList.contains('theme-c64') && !document.body.classList.contains('system-transitioning'));
    assert.match(await article.innerText(), /EFFECT: VECTOR STAR/);
    assert.match(await page.locator('.effect-catalogue').innerText(), /ALL EFFECTS · C64/);
}));

test('STORIES führt zur Geschichte einer Technik, sichtbar unter der Leiste und mit ihren Quellen', async () => {
    for (const device of [DESKTOP, PHONE, { viewport: { width: 1180, height: 820 } }]) {
        await withApp({ hash: '#/c64/games/commando.sid', device }, async (page) => {
            await boot(page);
            await waitForTrack(page, 'Commando', '1/19');
            await page.click('#btn-museum-effects');
            await page.click('[data-story="open-border"]');
            assert.match(await page.locator('#info-text h3').first().innerText(), /EFFECT: BORDER RASTERS/);
            // Dieser Effekt hat zwei Geschichten; gesucht ist die zweite.
            await page.waitForFunction(() => {
                const box = document.querySelector('[data-history="open-border"] h3').getBoundingClientRect();
                return document.elementFromPoint(box.left + 20, box.top + box.height / 2)?.closest('[data-history="open-border"]');
            });
            assert.match(await page.locator('[data-history="open-border"] h3').innerText(), /HISTORY: OFFENER RAHMEN/);
            assert.ok(await page.locator('[data-history="open-border"] .effect-sources a').count() > 3);
        });
    }
});

test('ein Effekt bleibt allein auf der Bühne, bis man zur Show zurückkehrt', () => withApp({
    hash: '#/c64/games/commando.sid'
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando', '1/19');
    const onStage = () => page.evaluate(() => [...document.querySelectorAll('[data-layer]')].map((label) => label.dataset.effect).filter(Boolean));
    const article = page.locator('#info-text h3').first();

    await page.click('#btn-museum-effects');
    await page.click('.effect-catalogue [data-effect="ChunkyPlasma"]');
    await page.click('[data-show-effect="ChunkyPlasma"]'); // startet auch die Demo
    await page.waitForFunction(() => document.querySelector('[data-layer="foreground"]').dataset.effect === 'ChunkyPlasma');
    assert.deepEqual(await onStage(), ['ChunkyPlasma']);

    // Der Rundgang führt Bühne und Text gemeinsam weiter, auch über ein neues Stück hinweg.
    await page.evaluate(() => document.getElementById('btn-solo-next').click());
    await page.waitForFunction(() => document.querySelector('[data-layer="foreground"]').dataset.effect === 'C64RasterTunnel');
    assert.match(await article.innerText(), /EFFECT: TUNNEL/);
    await page.click('#btn-next');
    await waitForTrack(page, 'Monty on the Run');
    assert.deepEqual(await onStage(), ['C64RasterTunnel']);

    await releaseFocus(page);
    await page.keyboard.press('s');
    await page.waitForFunction(() => document.getElementById('btn-solo-end').hidden);
    await page.keyboard.press('s');
    await page.waitForFunction(() => !document.getElementById('btn-solo-end').hidden
        && document.querySelectorAll('[data-layer]:not([hidden])').length === 1); // die Schilder folgen erst mit dem nächsten Bild

    // Stoppen und neu starten bringt immer die ganze Show.
    await page.keyboard.press('d');
    await page.keyboard.press('d');
    await page.waitForFunction(() => document.querySelector('.effect-label[data-layer]:not([hidden])'));
    assert.ok(await page.evaluate(() => document.getElementById('btn-solo-end').hidden));

    // Ein Exponat von einer anderen Maschine schaltet erst um und spielt dort ein Stück.
    await page.click('.effect-catalogue [data-effect="C64VectorStar"]');
    await page.click('.effect-relatives [data-system="amiga"]');
    const wanted = await page.locator('[data-show-effect]').getAttribute('data-show-effect');
    await page.click('[data-show-effect]');
    await page.waitForFunction((name) => document.body.classList.contains('theme-amiga') && document.body.dataset.playbackState === 'playing'
        && document.querySelector('[data-layer="foreground"]').dataset.effect === name, wanted, { timeout: 20000 });
    await page.click('.tab-btn[data-theme="theme-atari"]');
    await page.waitForFunction(() => document.body.classList.contains('theme-atari') && !document.body.classList.contains('system-transitioning'));
    assert.ok(await page.evaluate(() => document.getElementById('btn-solo-end').hidden), 'auf dem Atari läuft dieser Effekt nicht');
}));

test('der Umschalter zeigt denselben Effekt als Exact-Fassung, die Voreinstellung bleibt die Show', () => withApp({
    hash: '#/c64/games/commando.sid'
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando', '1/19');
    const badges = () => page.evaluate(() => [...document.querySelectorAll('[data-layer]:not([hidden]) .effect-verdict')].map((badge) => badge.textContent));
    const isExact = () => page.evaluate(() => document.getElementById('btn-edition').getAttribute('aria-pressed') === 'true');
    const waitForDemo = () => page.waitForFunction(() => document.querySelector('.effect-label[data-layer]:not([hidden])'));

    assert.ok(await page.locator('#btn-edition').isHidden(), 'ohne Demo gibt es nichts umzuschalten');
    await releaseFocus(page);
    await page.keyboard.press('d');
    await waitForDemo();
    assert.ok(!(await badges()).includes('EXACT'));

    await page.evaluate(async () => (await import('/js/app/stage.js')).showSolo('ChunkyPlasma'));
    await page.waitForFunction(() => document.querySelector('[data-layer="foreground"]').dataset.effect === 'ChunkyPlasma');
    await releaseFocus(page);
    await page.keyboard.press('x');
    assert.deepEqual(await badges(), ['EXACT']);
    await page.click('#btn-museum-effects');
    await page.click('.effect-catalogue [data-effect="ChunkyPlasma"]');
    assert.match(await page.locator('#info-text').innerText(), /EFFECT: PLASMA \]\s+EXACT/);
    await page.click('[data-edition="fantasy"]');
    assert.deepEqual(await badges(), ['FANTASY']);
    await page.click('[data-edition="exact"]');

    // Die Wahl gilt auf jedem Rechner weiter.
    for (const system of ['atari', 'amiga']) {
        await page.click(`.tab-btn[data-theme="theme-${system}"]`);
        await page.waitForFunction((next) => document.body.classList.contains(`theme-${next}`) && !document.body.classList.contains('system-transitioning'), system);
        assert.ok(await page.locator('#btn-edition').isVisible() && await isExact(), system);
    }

    // Eine neue Demo beginnt immer als Show, auch wenn vorher jemand EXACT gewählt hat.
    await releaseFocus(page);
    await page.keyboard.press('d');
    await page.keyboard.press('x');
    assert.ok(await isExact());
    await page.keyboard.press('d');
    await waitForDemo();
    assert.ok(!await isExact());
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

test('Setup: Partikelzahl des Strahls einstellen, einzeln und bereichsweise zurücksetzen', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    await releaseFocus(page);
    await page.keyboard.press('c');
    const slider = page.locator('#setup-osc-sparkCount');
    const field = page.locator('.setup-slider-field', { has: slider });
    const readout = field.locator('.setup-slider-value');
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('chiptunes-fantasy.display-settings.v1')).osc.sparkCount);

    await slider.fill('256');
    assert.equal(await readout.textContent(), '256');
    assert.equal(await stored(), 256);
    await page.locator('#setup-section-osc').getByRole('button', { name: 'SPOT' }).click();
    assert.ok(await slider.isDisabled(), 'ohne Funken gibt es nichts zu zählen');
    await page.locator('#setup-section-osc').getByRole('button', { name: 'SPARKS' }).first().click();

    await readout.click();
    assert.equal(await stored(), 128);
    await slider.fill('512');
    await page.locator('#setup-section-osc .setup-section-reset').click();
    assert.equal(await stored(), 128);
    assert.equal(await page.locator('#setup-section-osc .setup-section-reset').textContent(), 'FACTORY');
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

// Der Pixelspeicher (js/visuals/utils/pixel-surface.js) muss dieselben Bilder liefern wie die Leinwand.
test('Demo-Effekte: Pixelspeicher und Leinwand zeichnen Pixel für Pixel dasselbe', () => withApp({}, async (page) => {
    const result = await page.evaluate(async () => {
        const { dseRegistry } = await import('/js/visuals/dse/registry.js');
        const { createPixelSurface } = await import('/js/visuals/utils/pixel-surface.js');
        const [WIDTH, HEIGHT] = [480, 200];
        const STATES = ['starting', 'playing', 'buildup', 'climax', 'afterglow', 'stopping'];
        const FRAMES_PER_STATE = 16;
        const nativeRandom = Math.random;
        const seedRandom = () => {
            let seed = 1;
            Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        };
        const createContext = () => {
            const canvas = document.createElement('canvas');
            canvas.width = WIDTH;
            canvas.height = HEIGHT;
            return canvas.getContext('2d', { willReadFrequently: true });
        };

        function drawFrames({ Class, metadata }, usePixelSurface) {
            seedRandom();
            const context = createContext();
            const surface = usePixelSurface ? createPixelSurface(context) : null;
            const effect = new Class();
            effect.metadata = metadata;
            effect.resize?.(WIDTH, HEIGHT);
            const metrics = {
                energy: 0.5, system: metadata.systems[0] === 'all' ? 'c64' : metadata.systems[0], rawEnergyState: 'medium',
                pulse: new Float32Array(1), beat: new Float32Array(1), beatImpulse: new Float32Array(1),
                smooth: new Float32Array([0.6, 0.4, 0.5, 0.3]), regs: new Uint8Array(33).map((_, i) => i * 37),
                climaxHoldTime: 10, climaxTimer: 0, isClimaxLocked: false, beatCount: 0
            };
            const pictures = [];
            let directFrames = 0;
            for (let frame = 0; frame < STATES.length * FRAMES_PER_STATE; frame++) {
                const step = Math.floor(frame / FRAMES_PER_STATE);
                const isBeat = frame % 6 === 0;
                if (isBeat) metrics.beatCount++;
                metrics.beatStarted = isBeat;
                metrics.beatLevel = 1 + metrics.beatCount % 3;
                metrics.beatStrength = metrics.beatLevel / 3;
                metrics.tensionPct = [0.2, 0.4, 0.7, 1, 0.2, 0.1][step];
                for (const envelope of [metrics.beat, metrics.beatImpulse, metrics.pulse]) envelope[0] = isBeat ? 1 : envelope[0] * 0.85;
                const drawing = [WIDTH, HEIGHT, 10 + frame * 0.02, STATES[step], (frame % FRAMES_PER_STATE) * 0.09, metrics];
                if (surface) {
                    surface.begin();
                    effect.render(surface, ...drawing);
                    if (surface.isDirect) directFrames++;
                    surface.end();
                } else {
                    context.clearRect(0, 0, WIDTH, HEIGHT);
                    context.globalAlpha = 1;
                    context.imageSmoothingEnabled = false;
                    effect.render(context, ...drawing);
                }
                if (frame % 4 === 3) pictures.push(new Uint32Array(context.getImageData(0, 0, WIDTH, HEIGHT).data.buffer));
            }
            return { pictures, directFrames };
        }

        const report = dseRegistry.map((entry) => {
            const canvas = drawFrames(entry, false);
            const pixels = drawFrames(entry, true);
            return {
                name: entry.metadata.name,
                isBlank: canvas.pictures.every((picture) => picture.every((pixel) => pixel === 0)),
                directFrames: pixels.directFrames,
                differentPictures: canvas.pictures.filter((picture, i) => picture.some((pixel, k) => pixel !== pixels.pictures[i][k])).length
            };
        });
        Math.random = nativeRandom;

        // Ränder, Löschen, Transparenz und Wechsel auf die echte Leinwand mitten im Bild
        const draw = (target) => {
            target.fillStyle = '#336699';
            target.fillRect(-5, -5, 20, 20);
            target.fillRect(WIDTH - 3, HEIGHT - 3, 50, 50);
            target.fillRect(20, 20, 0, 5);
            target.clearRect(4, 4, 3, 3);
            target.fillStyle = 'rgba(255, 0, 0, 0.5)';
            target.fillRect(10, 10, 40, 40);
            target.globalAlpha = 0.25;
            target.fillStyle = '#ffffff';
            target.fillRect(12, 12, 9, 9);
            target.clearRect(14, 14, 2, 2);
        };
        const plain = createContext();
        draw(plain);
        const surface = createPixelSurface(createContext());
        surface.begin();
        draw(surface);
        surface.end();
        const read = (context) => Array.from(context.getImageData(0, 0, WIDTH, HEIGHT).data).join();
        return { report, isMixedDrawingEqual: read(plain) === read(surface.context), mixedPixels: read(plain).length };
    });

    assert.deepEqual(result.report.filter(({ differentPictures }) => differentPictures > 0), []);
    assert.equal(result.isMixedDrawingEqual, true);
    const drawn = result.report.filter(({ isBlank }) => !isBlank);
    assert.ok(drawn.length >= 36, `nur ${drawn.length} Effekte haben etwas gezeichnet`);
    assert.equal(result.report.find(({ name }) => name === 'AtariEnchantedCastle').directFrames, 0);
}));

// Läuft im Browser: liefert jeden Verstoß gegen die Regeln der Oberfläche als lesbare Zeile.
function auditLayout() {
    const problems = [];
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const isShown = (element) => element.checkVisibility() && element.getBoundingClientRect().width > 1;
    const describe = (element) => `${element.id || element.className} „${element.textContent.trim().slice(0, 30)}“`;
    const isScrolledAway = (element, y) => {
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
            const { overflowY } = getComputedStyle(parent);
            const rect = parent.getBoundingClientRect();
            if (/auto|scroll/.test(overflowY) && (y < rect.top || y > rect.bottom)) return true;
        }
        return false;
    };
    if (document.documentElement.scrollWidth > window.innerWidth + 1) problems.push(`Seite ist ${document.documentElement.scrollWidth}px breit`);

    for (const control of document.querySelectorAll('#demo-container :is(button, select, input)')) {
        if (!isShown(control) || control.closest('#info-text, #brand-logo')) continue;
        const rect = control.getBoundingClientRect();
        // Text darf die Taste ausfüllen, aber nicht über ihren Rand laufen
        if (control.matches('button') && control.scrollWidth > control.clientWidth + 1) problems.push(`abgeschnitten: ${describe(control)}`);
        if (rect.right > window.innerWidth + 1) problems.push(`ragt hinaus: ${describe(control)}`);
        if (isTouch && (rect.height < 40 || rect.width < 40)) problems.push(`zu klein zum Tippen: ${describe(control)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        if (y < 0 || y > window.innerHeight || isScrolledAway(control, y)) continue;
        const top = document.elementFromPoint(x, y);
        const isUnderSticky = ['#scroller-zone', '#playback-bar'].some((bar) => top?.closest(bar) && getComputedStyle(top.closest(bar)).position === 'sticky' && !control.closest(bar));
        if (top && !control.contains(top) && !isUnderSticky && !control.closest('#visual-zone')) problems.push(`verdeckt: ${describe(control)}`);
    }
    for (const line of document.querySelectorAll('#living-silicon-title, #time-current, #time-total, #subsong-display, .silicon-toolbar-status, .museum-archive-trigger')) {
        if (isShown(line) && line.getBoundingClientRect().height > 2.9 * parseFloat(getComputedStyle(line).fontSize) && !line.matches('button')) problems.push(`umgebrochen: ${describe(line)}`);
    }
    return problems;
}

const LAYOUT_DEVICES = {
    'Handy klein': { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Handy hoch': PHONE,
    'Handy quer': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Tablet hoch': { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Tablet quer': { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Laptop': { viewport: { width: 1280, height: 720 } },
    'Full HD': { viewport: { width: 1920, height: 970 } },
    'WQHD': { viewport: { width: 2560, height: 1300 } },
    'Ultrawide': { viewport: { width: 3440, height: 1300 } }
};

for (const [name, device] of Object.entries(LAYOUT_DEVICES)) {
    test(`Oberfläche auf ${name}: nichts abgeschnitten, verdeckt oder zu klein, auf allen drei Rechnern`, () => withApp({
        hash: '#/c64/games/commando.sid', device
    }, async (page) => {
        await boot(page);
        await waitForTrack(page, 'Commando', '1/19');
        await page.evaluate(() => document.fonts.ready);
        for (const hash of [null, '#/amiga/games/lotus-2-title.mod', '#/atari/games/captain-blood.sndh']) {
            if (hash) {
                await page.evaluate((next) => { window.location.hash = next; }, hash);
                await page.waitForFunction((next) => document.body.classList.contains(`theme-${next.split('/')[1]}`) && document.body.dataset.playbackState === 'playing', hash);
            }
            await page.waitForTimeout(700); // die Umschaltung flackert
            assert.deepEqual(await page.evaluate(auditLayout), [], `${name} ${hash || 'C64'}`);
        }
    }));
}

// Läuft im Browser: hängt die längsten Schilder auf und nennt, was sie überdecken.
async function auditLabels() {
    const { showLineup, syncSoloUI } = await import('/js/app/stage-labels.js');
    const [system, ...names] = [
        ['c64', 'C64CastleFireworks', 'C64RasterRoad', 'C64BorderRasters'],
        ['amiga', 'AmigaCastleFireworks', 'AmigaParallaxGround', 'AmigaVectorBalls'],
        ['atari', 'AtariEnchantedCastle', 'AtariPondRipples', 'AtariFlatShadedTrio']
    ].find(([machine]) => document.body.classList.contains(`theme-${machine}`));
    const box = (element) => element.getBoundingClientRect();
    const stage = box(document.getElementById('visual-zone'));
    const neighbours = [...document.querySelectorAll('#brand-logo, #chip-hud, .now-playing, #stage-mode-status, .fs-stage-actions button, .fs-controls button, .fs-track-copy')]
        .filter((element) => element.checkVisibility() && box(element).width > 1);
    const findProblems = () => [...document.querySelectorAll('.effect-label:not([hidden])')].flatMap((label) => {
        const own = box(label);
        const isInside = own.width > 20 && own.left >= stage.left && own.right <= stage.right && own.top >= stage.top && own.bottom <= stage.bottom;
        const covered = neighbours.filter((element) => {
            const other = box(element);
            return own.left < other.right && own.right > other.left && own.top < other.bottom && own.bottom > other.top;
        }).map((element) => element.id || element.className);
        return isInside && !covered.length ? [] : [`${system} ${label.textContent.trim()} ${isInside ? '' : 'außerhalb '}${covered}`];
    });
    showLineup({ background: names[0], floor: names[1], foreground: names[2] });
    const show = findProblems();
    syncSoloUI(names[0]);
    showLineup({ background: null, floor: null, foreground: names[0] });
    const solo = findProblems().map((problem) => `im Rundgang ${problem}`);
    syncSoloUI(null);
    return [...show, ...solo];
}

test('die Schilder der Effekte überdecken auf keinem Gerät Logo, Anzeige oder Tasten', async () => {
    const problems = [];
    for (const [name, device] of Object.entries(LAYOUT_DEVICES)) {
        await withApp({ hash: '#/c64/games/commando.sid', device }, async (page) => {
            await boot(page);
            await waitForTrack(page, 'Commando', '1/19');
            await page.evaluate(() => document.fonts.ready);
            await page.evaluate(() => { document.getElementById('visual-zone').requestFullscreen = () => Promise.reject(new Error('iPhone')); });
            for (const system of ['c64', 'amiga', 'atari']) {
                if (system !== 'c64') await page.click(`.tab-btn[data-theme="theme-${system}"]`);
                await page.waitForFunction((next) => document.body.classList.contains(`theme-${next}`) && !document.body.classList.contains('system-transitioning'), system);
                for (const mode of ['windowed', 'fullscreen']) {
                    await page.waitForFunction((wanted) => document.body.dataset.stageMode === wanted, mode);
                    problems.push(...(await page.evaluate(auditLabels)).map((problem) => `${name}, ${mode}: ${problem}`));
                    await page.evaluate(() => document.getElementById('btn-fullscreen').click());
                }
                await page.waitForFunction(() => document.body.dataset.stageMode === 'windowed');
            }
        });
    }
    assert.deepEqual(problems, []);
});

test('Lab Mode und Pure Audio passen auch auf die flache Bühne eines Laptops', () => withApp({
    hash: '#/c64/games/commando.sid', device: { viewport: { width: 1366, height: 768 } }
}, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando');
    const isInsideStage = (selector) => page.evaluate((query) => {
        const stage = document.getElementById('visual-zone').getBoundingClientRect();
        return [...document.querySelectorAll(query)].every((element) => {
            const rect = element.getBoundingClientRect();
            return rect.height > 0 && rect.top >= stage.top && rect.bottom <= stage.bottom;
        });
    }, selector);
    await page.click('#btn-hud-toggle');
    await page.waitForTimeout(400);
    assert.ok(await isInsideStage('#hud-matrix .hud-channel'), 'alle fünf Registerfelder sind ganz zu sehen');
    await page.click('#btn-hud-toggle');
    await page.click('#btn-eco');
    assert.ok(await isInsideStage('#btn-eco-off, #eco-track-title'), 'Titel und [ WAKE UP ] sind ganz zu sehen');
}));
