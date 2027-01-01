// Real Chromium acceptance of the current 82-track C64 UI and production playback.
//   NODE_PATH=$(npm root -g) CHROMIUM_PATH=/usr/bin/chromium \
//     node tools/c64-browser-acceptance.mjs --report doc/verification/c64/curation-browser.json
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appSha256 } from './lib/app-hash.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
    ({ chromium } = require('playwright'));
} catch {
    throw new Error('Playwright fehlt. Mit NODE_PATH=$(npm root -g) oder einer lokalen Installation erneut ausführen.');
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index];
    if (!key?.startsWith('--') || index + 1 >= process.argv.length) throw new Error(`Ungültiges Argument: ${key}`);
    args.set(key.slice(2), process.argv[index + 1]);
}
const playMilliseconds = Number(args.get('milliseconds') || 1800);
if (!Number.isFinite(playMilliseconds) || playMilliseconds < 500) throw new RangeError('--milliseconds must be at least 500');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceHash = relative => sha256(readFileSync(path.join(root, relative)));
const mime = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.sid': 'application/octet-stream'
};
const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/favicon.ico') { response.writeHead(204); response.end(); return; }
    const filename = path.resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!filename.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
    try {
        const bytes = readFileSync(filename);
        response.writeHead(200, {
            'Content-Type': mime[path.extname(filename).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        response.end(bytes);
    } catch {
        response.writeHead(404); response.end();
    }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']
});

const devices = [
    { name: 'desktop', viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false },
    { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
];
const representatives = [
    { path: 'games/ocean-loader-2.sid', query: 'Ocean Loader 2', text: 'Ocean Loader 2', museum: 'OCEAN LOADER 2' },
    { path: 'demoscene/comaland-100-facetime.sid', query: 'Comaland 100% – FaceTime', text: 'Comaland 100% – FaceTime', museum: 'COMALAND 100%' },
    { path: 'games/commando.sid', query: 'games/commando.sid', text: 'Commando', museum: 'ROB HUBBARD — COMMANDO' },
    { path: 'musicdisks/shades.sid', query: 'Shades', text: 'Shades', museum: 'CHRIS HÜLSBECK — SHADES', auditionMilliseconds: 6500 },
    { path: 'demoscene/fanta-in-space.sid', query: 'Fanta in Space', text: 'Fanta in Space', museum: 'FANTA — FANTA IN SPACE' },
    { path: 'demoscene/a-mind-is-born.sid', query: 'A Mind Is Born', text: 'A Mind Is Born', museum: 'LINUS ÅKESSON' },
    { path: 'games/forbidden-forest.sid', query: 'games/forbidden-forest.sid', text: 'Forbidden Forest', museum: 'PAUL NORMAN — FORBIDDEN FOREST' },
    { path: 'games/thing-on-a-spring.sid', query: 'games/thing-on-a-spring.sid', text: 'Thing on a Spring', museum: 'ROB HUBBARD — THING ON A SPRING' },
    { path: 'games/yie-ar-kung-fu.sid', query: 'games/yie-ar-kung-fu.sid', text: 'Yie Ar Kung-Fu', museum: 'MARTIN GALWAY — YIE AR KUNG-FU' },
    { path: 'games/green-beret.sid', query: 'games/green-beret.sid', text: 'Green Beret', museum: 'MARTIN GALWAY — GREEN BERET' },
    { path: 'games/spellbound.sid', query: 'games/spellbound.sid', text: 'Spellbound', museum: 'ROB HUBBARD — SPELLBOUND' },
    { path: 'games/warhawk.sid', query: 'games/warhawk.sid', text: 'Warhawk', museum: 'ROB HUBBARD — WARHAWK' },
    { path: 'games/knucklebusters.sid', query: 'games/knucklebusters.sid', text: 'Knucklebusters', museum: 'ROB HUBBARD — KNUCKLEBUSTERS' },
    { path: 'games/trap.sid', query: 'games/trap.sid', text: 'Trap', museum: 'BEN DAGLISH — TRAP' },
    { path: 'games/driller.sid', query: 'games/driller.sid', text: 'Driller', museum: 'MATT GRAY — DRILLER' },
    { path: 'games/krakout.sid', query: 'games/krakout.sid', text: 'Krakout', museum: 'BEN DAGLISH — KRAKOUT' },
    { path: 'games/auf-wiedersehen-monty.sid', query: 'games/auf-wiedersehen-monty.sid', text: 'Auf Wiedersehen Monty', museum: 'ROB HUBBARD & BEN DAGLISH — AUF WIEDERSEHEN MONTY' },
    { path: 'games/barbarian.sid', query: 'games/barbarian.sid', text: 'Barbarian', museum: 'RICHARD JOSEPH — BARBARIAN' },
    { path: 'games/skate-or-die-intro.sid', query: 'games/skate-or-die-intro.sid', text: 'Skate or Die – Intro', museum: 'ROB HUBBARD — SKATE OR DIE, INTRO', auditionMilliseconds: 6500 },
    { path: 'games/times-of-lore.sid', query: 'games/times-of-lore.sid', text: 'Times of Lore', museum: 'MARTIN GALWAY — TIMES OF LORE' },
    { path: 'games/tetris.sid', query: 'games/tetris.sid', text: 'Tetris', museum: 'WALLY BEBEN — TETRIS', auditionMilliseconds: 6500 }
];
const runs = [];

async function selectTrack(page, representative) {
    await page.locator('#track-search').fill(representative.query);
    const item = page.locator(`#tracklist li[title$=" · ${representative.path}"]`);
    await item.waitFor({ state: 'visible', timeout: 30000 });
    await item.click();
}

async function readPlayback(page, representative) {
    await page.locator('#info-text h3', { hasText: representative.museum }).waitFor({ state: 'attached', timeout: 30000 });
    await page.waitForTimeout(representative.auditionMilliseconds || playMilliseconds);
    return page.evaluate(async expected => {
        const { getAudioContext, getAnalyserNode, getSidNode } = await import('/js/audio/audio-controller.js');
        const analyser = getAnalyserNode();
        const samples = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(samples);
        let peak = 0, sumSquare = 0, nonFinite = 0;
        for (const sample of samples) {
            if (!Number.isFinite(sample)) nonFinite++;
            peak = Math.max(peak, Math.abs(sample));
            sumSquare += sample * sample;
        }
        const links = [...document.querySelectorAll('#info-text .museum-sources a')];
        return {
            path: expected.path,
            auditionMilliseconds: expected.auditionMilliseconds,
            contextState: getAudioContext().state,
            sampleRate: getAudioContext().sampleRate,
            workletConnected: Boolean(getSidNode()),
            core: document.getElementById('core-selector').selectedOptions[0].textContent,
            activeTrack: document.querySelector('#tracklist .active-track')?.textContent || null,
            museum: document.querySelector('#info-text h3')?.textContent || null,
            binaryAnalysis: document.querySelector('#info-text details .terminal-grid')?.textContent || null,
            subsong: document.getElementById('subsong-display')?.textContent || null,
            timeTotal: document.getElementById('time-total')?.textContent || null,
            safeSourceLinks: links.length > 0 && links.every(link => link.target === '_blank' &&
                link.rel === 'noopener noreferrer' && link.protocol === 'https:'),
            output: { peak, rms: Math.sqrt(sumSquare / samples.length), nonFinite }
        };
    }, { ...representative, auditionMilliseconds: representative.auditionMilliseconds || playMilliseconds });
}

function validatePlayback(result, representative) {
    result.finiteOutput = result.output.nonFinite === 0;
    result.audible = result.output.rms > 1e-5;
    result.masterPeakWithinCeiling = result.output.peak <= 1.001;
    result.contextRunning = result.contextState === 'running';
    result.museumMatches = result.museum?.includes(representative.museum) || false;
    result.activeTrackMatches = result.activeTrack?.includes(representative.text) || false;
    result.passed = result.finiteOutput && result.audible && result.masterPeakWithinCeiling &&
        result.contextRunning && result.museumMatches && result.activeTrackMatches && result.safeSourceLinks &&
        result.workletConnected && result.core.includes('SID Exact');
    return result;
}

try {
    for (const device of devices) {
        const context = await browser.newContext({
            viewport: device.viewport, isMobile: device.isMobile, hasTouch: device.hasTouch,
            serviceWorkers: 'block'
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(`pageerror: ${error}`));
        page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
        page.on('requestfailed', request => errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
        page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`); });
        page.on('dialog', dialog => { errors.push(`dialog: ${dialog.message()}`); dialog.dismiss().catch(() => {}); });

        await page.goto(origin);
        await page.click('#boot-screen');
        await page.locator('#tracklist .tracklist-folder').first().waitFor({ timeout: 30000 });
        const rootTracks = await page.locator('#tracklist li:not(.tracklist-folder):not(.tracklist-navigation)').count();
        const rootFolders = await page.locator('#tracklist .tracklist-folder').allTextContents();
        const expectedFolders = ['[DIR] games/', '[DIR] musicdisks/', '[DIR] demoscene/', '[DIR] tests/'];
        if (rootTracks !== 0 || JSON.stringify(rootFolders) !== JSON.stringify(expectedFolders)) {
            throw new Error(`${device.name}: unerwartete C64-Wurzelansicht ${JSON.stringify(rootFolders)}`);
        }

        await page.locator('#tracklist .tracklist-folder', { hasText: 'games' }).click();
        const gameTracks = await page.locator('#tracklist li:not(.tracklist-folder):not(.tracklist-navigation)').count();
        if (gameTracks !== 65) throw new Error(`${device.name}: ${gameTracks} statt 65 Spieletitel`);
        await page.locator('#tracklist .tracklist-navigation').click();
        await page.locator('#tracklist .tracklist-folder', { hasText: 'musicdisks' }).click();
        const musicdiskTracks = await page.locator('#tracklist li:not(.tracklist-folder):not(.tracklist-navigation)').count();
        if (musicdiskTracks !== 3) throw new Error(`${device.name}: ${musicdiskTracks} statt 3 Musik-Titel`);
        await page.locator('#tracklist .tracklist-navigation').click();
        await page.locator('#tracklist .tracklist-folder', { hasText: 'demoscene' }).click();
        const demoTracks = await page.locator('#tracklist li:not(.tracklist-folder):not(.tracklist-navigation)').count();
        if (demoTracks !== 13) throw new Error(`${device.name}: ${demoTracks} statt 13 Demoszene-Titel`);
        await page.locator('#tracklist .tracklist-navigation').click();

        const tracks = [];
        for (const representative of representatives) {
            await selectTrack(page, representative);
            const result = validatePlayback(await readPlayback(page, representative), representative);
            tracks.push(result);
            console.log(`UI ${device.name} ${representative.path}: ${result.passed ? 'PASS' : 'FAIL'} RMS=${result.output.rms}`);
            if (representative.path === 'musicdisks/shades.sid') {
                const screenshot = `doc/verification/c64/curation-${device.name}.png`;
                await page.evaluate(() => {
                    const panel = document.getElementById('info-text');
                    const heading = panel.querySelector('h3');
                    panel.scrollTop += heading.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
                });
                await page.screenshot({ path: path.join(root, screenshot), fullPage: true });
            }
        }

        const layout = await page.evaluate(() => ({
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            museumVisible: Boolean(document.getElementById('info-text')?.offsetParent)
        }));
        runs.push({
            device: device.name, rootTracks, rootFolders, gameTracks, musicdiskTracks, demoTracks,
            screenshot: `doc/verification/c64/curation-${device.name}.png`, layout, tracks, errors,
            passed: tracks.every(track => track.passed) && errors.length === 0 && layout.museumVisible &&
                layout.documentWidth <= layout.viewportWidth
        });
        await context.close();
    }
} finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
}

const report = {
    format: 'chiptunes-fantasy-c64-curation-browser-v2',
    referenceStatus: 'Real headless Chromium production UI and playback; no physical-device or underrun-proof claim.',
    browser: browser.version(),
    chromiumPath: process.env.CHROMIUM_PATH || 'Playwright default',
    playMilliseconds,
    appSha256: appSha256(root),
    workletSha256: sourceHash('js/worklets/c64/sid-exact.js'),
    cpuSha256: sourceHash('js/worklets/lib/cpu6502.js'),
    playlistSha256: sourceHash('tracks/c64/playlist.js'),
    museumSha256: sourceHash('tracks/c64/museum.js'),
    songlengthsSha256: sourceHash('js/content/songlengths.js'),
    runs
};
report.passed = runs.length === 2 && runs.every(run => run.passed);
const filename = path.resolve(root, args.get('report') || 'doc/verification/c64/curation-browser.json');
mkdirSync(path.dirname(filename), { recursive: true });
writeFileSync(filename, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, runs: runs.length, errors: runs.map(run => run.errors) }, null, 2));
if (!report.passed) process.exitCode = 1;
