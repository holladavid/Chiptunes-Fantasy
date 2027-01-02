// Öffnet die App in Chromium: Server, Browser und die Handgriffe, die jeder Test braucht. Genutzt von
// tools/browser-*.mjs. Mit CHROMIUM_PATH lässt sich ein vorhandener Browser nutzen.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};
export const DESKTOP = { viewport: { width: 1440, height: 900 } };
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

export let browser;
let server;
export let origin;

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
export async function withApp({ hash = '', device = DESKTOP, serviceWorkers = 'block', allowErrors = false }, run) {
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
export async function boot(page) {
    await page.click('#boot-screen');
    await page.locator('#tracklist li').first().waitFor();
}

export const waitForTrack = (page, title, subsong = '') => page.waitForFunction(([wantedTitle, wantedSubsong]) =>
    document.body.dataset.playbackState === 'playing'
    && document.getElementById('now-playing-title').textContent.toLowerCase() === wantedTitle.toLowerCase()
    && document.getElementById('subsong-display').textContent.includes(wantedSubsong), [title, subsong], { timeout: 20000 });

export const hashOf = (page) => page.evaluate(() => window.location.hash);
export const releaseFocus = (page) => page.evaluate(() => document.activeElement?.blur());

export async function assertAudible(page) {
    await page.waitForFunction(async () => {
        const { getAnalyserNode, getAudioContext } = await import('/js/audio/audio-controller.js');
        const samples = new Float32Array(getAnalyserNode().fftSize);
        getAnalyserNode().getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
        return getAudioContext().state === 'running' && rms > 1e-4;
    }, null, { timeout: 10000 });
}
