// Erzeugt die PNG-Symbole aus assets/icons/chiptunes-fantasy-icon.svg.
//   npm install --no-save playwright && npx playwright install chromium
//   node tools/render-icons.mjs && npm run precache
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ICONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/icons');
const GRID = 32;

// cell: Bildpunkte je Feld, immer ganzzahlig, damit alle Felder gleich groß sind. Was vom Bild übrig
// bleibt, wird Himmel: iOS rundet die Ecken, Android schneidet bis auf einen Kreis zu.
const IMAGES = [
    { file: 'icon-192.png', size: 192, cell: 6 },
    { file: 'icon-512.png', size: 512, cell: 16 },
    { file: 'icon-maskable-512.png', size: 512, cell: 12 },
    { file: 'apple-touch-icon.png', size: 180, cell: 5 }
];

const svg = readFileSync(path.join(ICONS, 'chiptunes-fantasy-icon.svg'), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
try {
    for (const { file, size, cell } of IMAGES) {
        const span = size / cell;
        const start = (GRID - span) / 2;
        const page = await browser.newPage({ viewport: { width: size, height: size } });
        await page.setContent(`<style>* { margin: 0 } svg { display: block; width: ${size}px; height: ${size}px }</style>${svg.replace(`viewBox="0 0 ${GRID} ${GRID}"`, `viewBox="${start} ${start} ${span} ${span}"`)}`);
        await page.screenshot({ path: path.join(ICONS, file) });
        await page.close();
    }
} finally {
    await browser.close();
}
