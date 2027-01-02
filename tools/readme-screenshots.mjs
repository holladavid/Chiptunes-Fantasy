// Erneuert die Bilder der Oberfläche und des Museums im README (doc/screenshots/). Mit Namen nur einzelne.
//   npm install --no-save playwright && npx playwright install chromium
//   node tools/readme-screenshots.mjs [Name …]
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const DESK = { width: 1920, height: 1080 };
const ROOM = { width: 1440, height: 900 };
const xray = (page) => page.keyboard.press('x');

// Dieselben Stücke, die der README-Text beschreibt, und das Museum.
const SHOTS = {
    'ui-c64': { hash: '#/c64/games/commando.sid', viewport: DESK },
    'ui-amiga': { hash: '#/amiga/games/shadow-of-the-beast-title.mod', viewport: DESK },
    'ui-atari': { hash: '#/atari/games/captain-blood.sndh', viewport: DESK },
    'museum-hall': { hash: '#/museum', viewport: ROOM },
    'museum-boing-ball': { hash: '#/museum/boing-ball', viewport: ROOM, act: xray },
    'museum-tech-tech': { hash: '#/museum/tech-tech', viewport: ROOM, act: xray },
    'museum-unlimited-bobs': { hash: '#/museum/unlimited-bobs', viewport: ROOM, act: xray }
};
const PLAY_MILLISECONDS = 11_000;

const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    try {
        const body = readFileSync(path.join(ROOT, pathname === '/' ? 'index.html' : decodeURIComponent(path.posix.normalize(pathname))));
        response.writeHead(200, { 'Content-Type': MIME[path.extname(pathname)] || (pathname === '/' ? 'text/html' : 'application/octet-stream') });
        response.end(body);
    } catch {
        response.writeHead(404).end();
    }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
const wanted = process.argv.slice(2);
try {
    for (const [name, { hash, viewport, act }] of Object.entries(SHOTS)) {
        if (wanted.length > 0 && !wanted.includes(name)) continue;
        const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
        await page.goto(`http://localhost:${server.address().port}/${hash}`);
        await page.click('#boot-screen');
        await page.waitForFunction(() => document.body.dataset.playbackState === 'playing');
        await page.waitForTimeout(PLAY_MILLISECONDS / 2);
        await act?.(page);
        await page.waitForTimeout(PLAY_MILLISECONDS / 2);
        await page.screenshot({ path: path.join(ROOT, `doc/screenshots/${name}.png`) });
        await page.close();
        console.log(`doc/screenshots/${name}.png`);
    }
} finally {
    await browser.close();
    server.close();
}
