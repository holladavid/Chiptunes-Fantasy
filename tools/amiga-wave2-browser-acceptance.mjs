// Real Chromium/master-DSP acceptance for Wave-2 ProTracker stress cases.
//   NODE_PATH=$(npm root -g) CHROMIUM_PATH=/usr/bin/chromium \
//     node tools/amiga-wave2-browser-acceptance.mjs \
//     --report doc/verification/amiga/curation-browser.json
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { throw new Error('Playwright fehlt. Mit NODE_PATH=$(npm root -g) erneut ausführen.'); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Map();
for (let index = 2; index < process.argv.length; index += 2) {
    const key = process.argv[index];
    if (!key?.startsWith('--') || index + 1 >= process.argv.length) throw new Error(`Ungültiges Argument: ${key}`);
    args.set(key.slice(2), process.argv[index + 1]);
}
const playMilliseconds = Number(args.get('milliseconds') || 1600);
if (!Number.isFinite(playMilliseconds) || playMilliseconds < 500) throw new RangeError('--milliseconds must be at least 500');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceHash = relative => sha256(readFileSync(path.join(root, relative)));
const inputs = [
    { path: 'demoscene/condom-corruption.mod', channels: 4 },
    { path: 'demoscene/space-debris.mod', channels: 4 },
    { path: 'tracker-xm/space-debris.xm', channels: 32 }
];
const acceptanceHtml = `<!doctype html><meta charset="utf-8"><button id="boot">START AUDIO</button>
<script type="module">
import { initAudioEngine, loadEmuCore, resumeAudioContext, getAudioContext, getAnalyserNode, getPaulaNode } from '/js/audio/audio-controller.js';
import { workletRegistry } from '/js/worklets/registry.js';
import { amigaPlaylist } from '/tracks/amiga/playlist.js';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function outputState() {
    const analyser = getAnalyserNode();
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    let peak = 0, sumSquare = 0, nonFinite = 0;
    for (const sample of samples) {
        if (!Number.isFinite(sample)) nonFinite++;
        peak = Math.max(peak, Math.abs(sample));
        sumSquare += sample * sample;
    }
    return { peak, rms: Math.sqrt(sumSquare / samples.length), nonFinite };
}
window.__acceptance = {
    ready: false, error: null,
    async init(sampleRate) {
        try {
            await initAudioEngine(sampleRate);
            await loadEmuCore('amiga', workletRegistry.amiga[0]);
            await resumeAudioContext();
            this.ready = true;
        } catch (error) { this.error = String(error); throw error; }
    },
    async play(path, milliseconds) {
        const entry = amigaPlaylist.find(item => item.path === path);
        if (!entry) throw new Error('Unbekannter Titel: ' + path);
        const track = await entry.loadAsync();
        const node = getPaulaNode();
        for (const [name, data] of Object.entries(track.samples || {})) {
            node.port.postMessage({ type: 'UPLOAD_SAMPLE', name, data });
        }
        node.port.postMessage({ type: 'PLAY_TRACK', track });
        await resumeAudioContext();
        const output = { peak: 0, rms: 0, nonFinite: 0 };
        const started = performance.now();
        do {
            await sleep(120);
            const current = outputState();
            output.peak = Math.max(output.peak, current.peak);
            output.rms = Math.max(output.rms, current.rms);
            output.nonFinite += current.nonFinite;
        } while (performance.now() - started < milliseconds);
        return { path, type: track.type, channels: track.numChannels,
            contextRate: getAudioContext().sampleRate, contextState: getAudioContext().state, output };
    },
    async close() { const context = getAudioContext(); if (context) await context.close(); }
};
document.getElementById('boot').addEventListener('click', () => {
    const rate = Number(new URLSearchParams(location.search).get('rate'));
    window.__acceptance.init(rate).catch(() => {});
});
</script>`;
const mime = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mod': 'application/octet-stream',
    '.xm': 'application/octet-stream', '.hipc': 'application/octet-stream', '.hip': 'application/octet-stream'
};
const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/__wave2_acceptance__') {
        response.writeHead(200, { 'Content-Type': mime['.html'], 'Cache-Control': 'no-store' });
        response.end(acceptanceHtml); return;
    }
    if (pathname === '/favicon.ico') { response.writeHead(204); response.end(); return; }
    const filename = path.resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!filename.startsWith(root + path.sep)) { response.writeHead(403); response.end(); return; }
    try {
        const bytes = readFileSync(filename);
        response.writeHead(200, { 'Content-Type': mime[path.extname(filename).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        response.end(bytes);
    } catch { response.writeHead(404); response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']
});
const devices = [
    { name: 'desktop', viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false },
    { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
];
const engineRuns = [], uiRuns = [];
function attachErrors(page, errors) {
    page.on('pageerror', error => errors.push(`pageerror: ${error}`));
    page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
    page.on('requestfailed', request => errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
    page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`); });
}
function validateEngine(result, expected, sampleRate) {
    result.finiteOutput = result.output.nonFinite === 0;
    result.audible = result.output.rms > 1e-5;
    result.masterPeakWithinCeiling = result.output.peak <= 1.001;
    result.rateMatches = result.contextRate === sampleRate;
    result.contextRunning = result.contextState === 'running';
    result.channelCountMatches = result.channels === expected.channels;
    result.passed = result.finiteOutput && result.audible && result.masterPeakWithinCeiling &&
        result.rateMatches && result.contextRunning && result.channelCountMatches;
    return result;
}
try {
    for (const device of devices) {
        for (const sampleRate of [44100, 48000]) {
            const context = await browser.newContext({ viewport: device.viewport, isMobile: device.isMobile,
                hasTouch: device.hasTouch, serviceWorkers: 'block' });
            const page = await context.newPage(); const errors = []; attachErrors(page, errors);
            await page.goto(`${origin}/__wave2_acceptance__?rate=${sampleRate}`);
            await page.click('#boot');
            await page.waitForFunction(() => window.__acceptance.ready || window.__acceptance.error, { timeout: 30000 });
            const init = await page.evaluate(() => ({ ready: window.__acceptance.ready, error: window.__acceptance.error }));
            if (!init.ready) throw new Error(init.error);
            const tracks = [];
            for (const input of inputs) {
                const raw = await page.evaluate(async ({ input, milliseconds }) =>
                    window.__acceptance.play(input.path, milliseconds), { input, milliseconds: playMilliseconds });
                const result = validateEngine(raw, input, sampleRate); tracks.push(result);
                console.log(`BROWSER ${device.name} ${sampleRate} ${input.path}: ${result.passed ? 'PASS' : 'FAIL'} peak=${result.output.peak}`);
            }
            await page.evaluate(() => window.__acceptance.close());
            engineRuns.push({ device: device.name, sampleRate, tracks, errors,
                passed: tracks.every(track => track.passed) && errors.length === 0 });
            await context.close();
        }

        const context = await browser.newContext({ viewport: device.viewport, isMobile: device.isMobile,
            hasTouch: device.hasTouch, serviceWorkers: 'block' });
        const page = await context.newPage(); const errors = []; attachErrors(page, errors);
        await page.goto(origin); await page.click('#boot-screen');
        await page.click('.tab-btn[data-theme="theme-amiga"]');
        await page.locator('#tracklist .tracklist-folder', { hasText: 'games' }).waitFor({ timeout: 30000 });
        await page.locator('#track-search').fill('demoscene/condom-corruption.mod');
        await page.locator('#tracklist li[title$=" · demoscene/condom-corruption.mod"]').click();
        await page.locator('#info-text h3', { hasText: 'CONDOM CORRUPTION' }).waitFor({ timeout: 30000 });
        await page.waitForTimeout(playMilliseconds);
        const state = await page.evaluate(async () => {
            const { getAudioContext, getAnalyserNode } = await import('/js/audio/audio-controller.js');
            const analyser = getAnalyserNode(); const samples = new Float32Array(analyser.fftSize);
            analyser.getFloatTimeDomainData(samples);
            let peak = 0, sumSquare = 0, nonFinite = 0;
            for (const sample of samples) {
                if (!Number.isFinite(sample)) nonFinite++;
                peak = Math.max(peak, Math.abs(sample)); sumSquare += sample * sample;
            }
            return {
                contextState: getAudioContext().state,
                core: document.getElementById('core-selector').selectedOptions[0].textContent,
                activeTrack: document.querySelector('#tracklist .active-track')?.textContent || null,
                museum: document.querySelector('#info-text h3')?.textContent || null,
                output: { peak, rms: Math.sqrt(sumSquare / samples.length), nonFinite },
                viewportWidth: innerWidth, documentWidth: document.documentElement.scrollWidth
            };
        });
        state.passed = state.contextState === 'running' && state.core.includes('Exact / A500') &&
            state.activeTrack?.includes('Condom Corruption') && state.museum?.includes('CONDOM CORRUPTION') &&
            state.output.nonFinite === 0 && state.output.rms > 1e-5 && state.output.peak <= 1.001 &&
            state.documentWidth <= state.viewportWidth && errors.length === 0;
        const screenshot = `doc/verification/amiga/curation-${device.name}.png`;
        await page.screenshot({ path: path.join(root, screenshot), fullPage: true });
        uiRuns.push({ device: device.name, ...state, screenshot, errors });
        console.log(`UI ${device.name}: ${state.passed ? 'PASS' : 'FAIL'} peak=${state.output.peak}`);
        await context.close();
    }
} finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
}
const report = {
    format: 'chiptunes-fantasy-amiga-curation-browser-v1',
    referenceStatus: 'Real headless Chromium production playback and master DSP; no physical-device or underrun-proof claim.',
    browser: browser.version(), chromiumPath: process.env.CHROMIUM_PATH || 'Playwright default', playMilliseconds,
    workletSha256: sourceHash('js/worklets/amiga/paula-exact.js'),
    audioControllerSha256: sourceHash('js/audio/audio-controller.js'),
    playlistSha256: sourceHash('tracks/amiga/playlist.js'),
    museumSha256: sourceHash('tracks/amiga/museum.js'),
    engineRuns, uiRuns
};
report.passed = engineRuns.length === 4 && engineRuns.every(run => run.passed) &&
    uiRuns.length === 2 && uiRuns.every(run => run.passed);
const filename = path.resolve(root, args.get('report') || 'doc/verification/amiga/curation-browser.json');
mkdirSync(path.dirname(filename), { recursive: true });
writeFileSync(filename, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, engineRuns: engineRuns.length, uiRuns: uiRuns.length }, null, 2));
if (!report.passed) process.exitCode = 1;
