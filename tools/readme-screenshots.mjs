// Erneuert die Oberflächenbilder im README (doc/screenshots/ui-*.png).
//   npm install --no-save playwright && npx playwright install chromium
//   node tools/readme-screenshots.mjs
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// Dieselben Stücke, die der README-Text beschreibt.
const SHOTS = {
    c64: '#/c64/games/commando.sid',
    amiga: '#/amiga/games/shadow-of-the-beast-title.mod',
    atari: '#/atari/games/captain-blood.sndh'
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
try {
    for (const [system, hash] of Object.entries(SHOTS)) {
        const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
        await page.goto(`http://localhost:${server.address().port}/${hash}`);
        await page.click('#boot-screen');
        await page.waitForFunction(() => document.body.dataset.playbackState === 'playing');
        await page.waitForTimeout(PLAY_MILLISECONDS);
        await page.screenshot({ path: path.join(ROOT, `doc/screenshots/ui-${system}.png`) });
        await page.close();
        console.log(`doc/screenshots/ui-${system}.png`);
    }
} finally {
    await browser.close();
    server.close();
}
