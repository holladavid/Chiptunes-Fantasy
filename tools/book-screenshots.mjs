// Erneuert die Bilder im Buch (doc/books/images/*.png), Kapitel 12c und 26.
//   npm install --no-save playwright && npx playwright install chromium
//   node tools/book-screenshots.mjs [Name …]
// Die Effektbilder zeigen einen einzelnen Demo-Effekt zu einer festen Musik, Pixel für Pixel und ohne
// Bildröhre. Dieselbe Zeile ergibt deshalb immer dasselbe Bild. Das Museumsbild zeigt die laufende App.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = path.join(ROOT, 'doc/books/images');
const SCALE = 2;

const C64 = [384, 272];                 // 320 × 200 Pixel samt Rahmen
const AMIGA = [410, 256];
const ATARI = [384, 260];

// Name: [Rechner, Fassung, Effekt, Phase der Musik, Sekunden in dieser Phase, Breite und Höhe]
const SHOTS = {
    'sternenfeld-fantasy': ['amiga', 'fantasy', 'Starfield', 'climax', 4, AMIGA],
    'sternenfeld-exact': ['amiga', 'exact', 'Starfield', 'climax', 4, AMIGA],
    'rasterbalken-c64': ['c64', 'exact', 'Copperbars', 'playing', 5, C64],
    'rasterbalken-amiga': ['amiga', 'exact', 'Copperbars', 'playing', 2, AMIGA],
    'boing-fantasy': ['amiga', 'fantasy', 'AmigaBoingBall', 'climax', 4, AMIGA],
    'boing-exact': ['amiga', 'exact', 'AmigaBoingBall', 'climax', 4, AMIGA],
    'rahmen-exact': ['c64', 'exact', 'C64BorderRasters', 'climax', 1.5, C64],
    'sine-scroller-fantasy': ['c64', 'fantasy', 'C64SineScroller', 'climax', 8, [320, 200]],
    'sine-scroller-exact': ['c64', 'exact', 'C64SineScroller', 'climax', 4, [320, 200]],
    'tech-tech-ruhig': ['amiga', 'exact', 'AmigaTechTech', 'playing', 2, AMIGA],
    'tech-tech-climax': ['amiga', 'exact', 'AmigaTechTech', 'climax', 11.5, AMIGA],
    'vektorbaelle-fantasy': ['amiga', 'fantasy', 'AmigaVectorBalls', 'playing', 5, AMIGA],
    'vektorbaelle-exact': ['amiga', 'exact', 'AmigaVectorBalls', 'playing', 5, AMIGA],
    'bobs-1': ['atari', 'exact', 'AtariBobs', 'climax', 1, ATARI],
    'bobs-4': ['atari', 'exact', 'AtariBobs', 'climax', 4, ATARI],
    'bobs-7': ['atari', 'exact', 'AtariBobs', 'climax', 7, ATARI],
    'plasma-fantasy': ['c64', 'fantasy', 'ChunkyPlasma', 'climax', 4, [320, 200]],
    'plasma-exact': ['c64', 'exact', 'ChunkyPlasma', 'climax', 4, [320, 200]],
    'kefrens-exact': ['amiga', 'exact', 'KefrensCheckerboard', 'climax', 4, AMIGA],
    'glenz-fantasy': ['amiga', 'fantasy', 'AmigaCube', 'climax', 8, AMIGA],
    'glenz-exact': ['amiga', 'exact', 'AmigaCube', 'climax', 8, AMIGA],
    'drehzoomer-fantasy': ['amiga', 'fantasy', 'AmigaRotoZoomer', 'climax', 4, AMIGA],
    'drehzoomer-exact': ['amiga', 'exact', 'AmigaRotoZoomer', 'climax', 4, AMIGA]
};
const MUSEUM = 'museum-effekte';

// Läuft im Browser: spielt den Effekt von Anfang an bis zum gewünschten Moment ab.
async function takeShot({ shot: [system, edition, name, phase, seconds, [width, height]], scale }) {
    const PHASES = [['starting', 1.5], ['playing', 6], ['buildup', 3], ['climax', 12], ['afterglow', 6]];
    const { dseRegistry } = await import('/js/visuals/dse/registry.js');
    const { musicAt } = await import('/test/helpers/music.mjs');
    let seed = 1;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

    const entry = dseRegistry.find(({ metadata }) => metadata.name === name);
    const effect = new (edition === 'exact' ? entry.metadata.exact[system].Class : entry.Class)();
    const track = { name: 'Chiptunes Fantasy', title: 'Chiptunes Fantasy', author: 'The Crew' };
    effect.announceTrack?.(track);
    effect.setTrackInfo?.(track);

    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d');
    let t = 0;
    for (const [state, length] of PHASES) {
        const until = state === phase ? seconds : length;
        for (let frame = 0; frame < until * 50; frame++, t += 0.02) {
            const smooth = [3, 2.1, 4.3, 3.3].map((speed, voice) => 0.5 + 0.4 * Math.sin(t * speed + voice));
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, width, height);
            effect.render(ctx, width, height, t, state, frame * 0.02, musicAt(t, { state, smooth, system }));
        }
        if (state === phase) break;
    }
    const picture = Object.assign(document.createElement('canvas'), { width: width * scale, height: height * scale });
    const enlarged = picture.getContext('2d');
    enlarged.imageSmoothingEnabled = false;
    enlarged.drawImage(canvas, 0, 0, picture.width, picture.height);
    return picture.toDataURL('image/png').split(',')[1];
}

// Der Reiter EFFECTS neben der laufenden Bühne, Effekt allein und in der Exact-Fassung
async function showMuseum(page, origin) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/index.html#/c64/games/commando.sid`);
    await page.click('#boot-screen');
    await page.waitForFunction(() => document.body.dataset.playbackState === 'playing');
    await page.click('[data-right-mode="museum"]');
    await page.click('#btn-museum-effects');
    await page.click('[data-story="open-border"]');
    await page.click('[data-show-effect]');
    await page.waitForFunction(() => document.querySelector('.effect-label[data-layer]:not([hidden])'));
    await page.click('[data-edition="exact"]');
    await page.evaluate(() => { document.getElementById('info-text').scrollTop = 0; });
    await page.waitForTimeout(7000);
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/stage') {
        response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Bühne</title>');
        return;
    }
    try {
        const body = readFileSync(path.join(ROOT, path.posix.normalize(decodeURIComponent(pathname))));
        response.writeHead(200, { 'Content-Type': MIME[path.extname(pathname)] || 'application/octet-stream' }).end(body);
    } catch {
        response.writeHead(404).end();
    }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
const wanted = process.argv.slice(2);
const isWanted = (name) => wanted.length === 0 || wanted.includes(name);
const save = (name, picture) => {
    writeFileSync(path.join(TARGET, `${name}.png`), picture);
    console.log(`doc/books/images/${name}.png, ${Math.round(picture.length / 1024)} KB`);
};
try {
    mkdirSync(TARGET, { recursive: true });
    for (const [name, shot] of Object.entries(SHOTS)) {
        if (!isWanted(name)) continue;
        const page = await browser.newPage();
        await page.goto(`${origin}/stage`);
        save(name, Buffer.from(await page.evaluate(takeShot, { shot, scale: SCALE }), 'base64'));
        await page.close();
    }
    if (isWanted(MUSEUM)) {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        await showMuseum(page, origin);
        save(MUSEUM, await page.screenshot());
    }
} finally {
    await browser.close();
    server.close();
}
