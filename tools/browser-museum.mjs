// Das Museum im echten Browser: Links, Halle, Schieber, Röntgenblick, Rundgang und der Weg zurück zur Show.
//   npm run test:browser
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PHONE, assertAudible, boot, hashOf, releaseFocus, waitForTrack, withApp } from './lib/app-harness.mjs';
import { LAYOUT_DEVICES, auditLayout } from './lib/layout-audit.mjs';

const isVisible = (page, selector) => page.locator(selector).isVisible();
const waitForPlace = (page, place) => page.waitForFunction((wanted) => document.body.dataset.museum === wanted, place);
const waitForMusic = (page) => page.waitForFunction(() => document.body.dataset.playbackState === 'playing', null, { timeout: 20000 });
const splitOf = (page) => page.locator('#exhibit-split').inputValue().then(Number);

// Farben eines Ausschnitts der Bühne, in Anteilen ihrer Breite
const colorsBetween = (page, from, to) => page.evaluate(([start, end]) => {
    const canvas = document.getElementById('demo-canvas');
    const left = Math.round(canvas.width * start);
    const { data } = canvas.getContext('2d').getImageData(left, 0, Math.round(canvas.width * end) - left, canvas.height);
    const colors = new Set();
    for (let i = 0; i < data.length; i += 4) colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return [...colors];
}, [from, to]);

test('ein Link führt direkt vor ein Exponat, mit seinem Rechner und seiner Musik', () => withApp({ hash: '#/museum/boing-ball' }, async (page) => {
    assert.equal(await page.locator('#boot-link').textContent(), 'LOAD "MUSEUM/BOING-BALL",8,1');
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    await assertAudible(page);
    assert.ok(await page.evaluate(() => document.body.classList.contains('theme-amiga')));
    assert.equal(await hashOf(page), '#/museum/boing-ball');
    assert.match(await page.title(), /^Boing Ball · Museum/);
    await page.waitForFunction(() => document.querySelector('[data-museum-meter]').textContent.includes('Registerzugriffe'));
    await page.waitForTimeout(1500); // eingeblendet
    assert.ok((await colorsBetween(page, 0, 1)).length > 10, 'der Ball ist zu sehen');
}));

test('von der Halle ins Exponat und mit der Zurück-Taste wieder hinaus', () => withApp({ hash: '#/c64/games/commando.sid' }, async (page) => {
    await boot(page);
    await waitForTrack(page, 'Commando', '1/19');
    await page.click('#btn-museum');
    await waitForPlace(page, 'hall');
    assert.equal(await hashOf(page), '#/museum');
    assert.equal(await page.locator('.monitor').count(), 12);
    await page.waitForFunction(() => [...document.querySelectorAll('.monitor canvas')].slice(0, 6).every((canvas) => {
        const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        return new Set(new Uint32Array(data.buffer)).size > 3;
    }), null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => document.body.dataset.playbackState), 'playing', 'die Musik läuft weiter');

    await page.click('[data-exhibit="raster-bars"]');
    await waitForPlace(page, 'room');
    await waitForTrack(page, 'Commando', '1/19'); // derselbe Rechner: Wer Musik hört, behält sie
    await page.goBack();
    await waitForPlace(page, 'hall');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.exhibit), 'raster-bars', 'zurück vor demselben Monitor');
    await page.goBack();
    await page.waitForFunction(() => !document.body.dataset.museum);
    assert.equal(await hashOf(page), '#/c64/games/commando.sid');
    assert.ok(await isVisible(page, '#tracklist'));
}));

test('der Röntgenblick zeigt leeren Speicher, wo das Bild voller Farben ist', () => withApp({ hash: '#/museum/raster-bars' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    await page.waitForFunction(() => document.getElementById('exhibit-split').value === '50');
    await releaseFocus(page);
    await page.keyboard.press('x');
    assert.equal(await page.locator('[data-museum-view="xray"]').getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(() => document.getElementById('exhibit-split').value === '30');
    assert.ok((await colorsBetween(page, 0, 0.28)).length > 5, 'links die Balken');
    assert.ok((await colorsBetween(page, 0.34, 0.8)).length <= 4, 'rechts nur Speicher ohne Inhalt');
    assert.ok((await colorsBetween(page, 0.9, 1)).length > 5, 'am Rand die Farbregister');
}));

test('der Schieber folgt Maus und Tastatur', () => withApp({ hash: '#/museum/glenz' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    const { x, y, width, height } = await page.locator('#visual-zone').boundingBox();
    await page.mouse.move(x + width * 0.5, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.8, y + height / 3, { steps: 5 });
    await page.mouse.up();
    assert.ok(Math.abs(await splitOf(page) - 80) <= 1);
    await page.mouse.move(x + width * 0.2, y + height / 3);
    assert.ok(Math.abs(await splitOf(page) - 80) <= 1, 'ohne gedrückte Taste bleibt er stehen');
    await page.focus('#exhibit-split');
    await page.keyboard.press('ArrowLeft');
    assert.ok(Math.abs(await splitOf(page) - 79) <= 1);
    assert.equal(await hashOf(page), '#/museum/glenz', 'auf dem Schieber blättern die Pfeile nicht');
    await releaseFocus(page);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.location.hash === '#/museum/rotozoomer');
}));

test('der Rundgang erzählt, geht von allein weiter und lässt sich anhalten', () => withApp({ hash: '#/museum/rotozoomer' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    await page.click('[data-museum-action="tour"]');
    await page.waitForFunction(() => !document.getElementById('exhibit-caption').hidden);
    assert.match(await page.locator('#exhibit-caption').textContent(), /1990 · Drehzoomer/);
    await page.waitForFunction(() => document.getElementById('exhibit-caption').textContent.includes('zwei Additionen'), null, { timeout: 15000 });
    await page.keyboard.press('ArrowRight'); // überspringen, der Rundgang läuft weiter
    await page.waitForFunction(() => window.location.hash === '#/museum/starfield');
    await page.waitForFunction(() => document.getElementById('exhibit-caption').textContent.includes('Sternenfeld'), null, { timeout: 20000 });
    await page.click('[data-museum-action="tour"]');
    assert.ok(await page.locator('#exhibit-caption').isHidden());
    assert.match(await page.locator('.room-views [data-museum-action="tour"]').textContent(), /\[ TOUR \]/);
}));

test('START DEMO führt aus dem Museum in die ganze Show, Escape Schritt für Schritt hinaus', () => withApp({ hash: '#/museum/plasma' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    await releaseFocus(page);
    await page.keyboard.press('Escape');
    await waitForPlace(page, 'hall');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.dataset.museum);
    await page.keyboard.press('e');
    await waitForPlace(page, 'hall');
    await page.click('#btn-scene-dj');
    await page.waitForFunction(() => !document.body.dataset.museum && document.querySelector('.effect-label[data-layer]:not([hidden])'));
    assert.equal(await page.locator('#btn-scene-dj').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#btn-edition').getAttribute('aria-pressed'), 'false', 'die Show, nicht die Exact-Fassung');

    await page.keyboard.press('e'); // noch einmal hinein, diesmal aus der laufenden Show
    await waitForPlace(page, 'hall');
    await page.keyboard.press('e');
    await page.waitForFunction(() => document.querySelector('.effect-label[data-layer]:not([hidden])'), null, { timeout: 10000 });
}));

test('steht die Musik, steht das Bild', () => withApp({ hash: '#/museum/vector-balls' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    await page.waitForFunction(() => document.getElementById('exhibit-split').value === '50');
    const takePicture = () => page.evaluate(() => document.getElementById('demo-canvas').toDataURL());
    await releaseFocus(page);
    const moving = await takePicture();
    await page.waitForTimeout(600);
    assert.notEqual(await takePicture(), moving);
    await page.keyboard.press(' ');
    await page.waitForFunction(() => document.body.dataset.playbackState === 'paused');
    await page.waitForTimeout(600);
    const frozen = await takePicture();
    await page.waitForTimeout(600);
    assert.equal(await takePicture(), frozen);
}));

test('unbekannte Exponate führen in die Halle', () => withApp({ hash: '#/museum/garage-door' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'hall');
    assert.equal(await hashOf(page), '#/museum');
}));

test('auf dem Handy bleibt die Bühne stehen, während der Text rollt, und nichts ragt hinaus', () => withApp({ hash: '#/museum/kefrens-bars', device: PHONE }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForFunction(() => window.scrollY > 500);
    assert.ok(Math.abs((await page.locator('#visual-zone').boundingBox()).y) <= 1);
    const bar = await page.locator('#playback-bar').boundingBox();
    assert.ok(bar.y + bar.height <= 845 && bar.y > 700, 'die Tasten stehen unten');
    await page.tap('[data-museum-view="xray"]');
    assert.equal(await page.locator('.exhibit-side[data-side="right"]').textContent(), 'X-RAY: MEMORY');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.tap('.room-nav a[href="#/museum"]');
    await waitForPlace(page, 'hall');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
}));

test('Vollbild-Ersatz des iPhones: Die Bühne füllt den Schirm, die Tasten stehen darauf', () => withApp({ hash: '#/museum/tech-tech', device: PHONE }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'room');
    await waitForMusic(page);
    await page.evaluate(() => { document.getElementById('visual-zone').requestFullscreen = () => Promise.reject(new Error('iPhone')); });
    await page.evaluate(() => document.getElementById('btn-fullscreen').click());
    await page.waitForFunction(() => document.body.dataset.stageMode === 'fullscreen');
    const { width, height } = await page.locator('#visual-zone').boundingBox();
    assert.deepEqual([width, height], [390, 844]);
    await page.click('#btn-exhibit-view');
    assert.equal(await page.locator('.exhibit-side[data-side="left"]').textContent(), 'EXACT');
    await page.click('#exhibit-next');
    await page.waitForFunction(() => window.location.hash === '#/museum/vector-balls' && document.body.dataset.stageMode === 'fullscreen');
    await releaseFocus(page);
    await page.keyboard.press('Escape'); // erst das Vollbild, dann der Raum
    await page.waitForFunction(() => document.body.dataset.stageMode === 'windowed');
    assert.equal(await page.evaluate(() => document.body.dataset.museum), 'room');
}));

test('der Lauftext führt aus der Halle ins Archiv, ALL EFFECTS zum Katalog und von dort zurück', () => withApp({ hash: '#/museum' }, async (page) => {
    await page.click('#boot-screen');
    await waitForPlace(page, 'hall');
    await waitForMusic(page);
    await page.click('#scroller-open-museum');
    await page.waitForFunction(() => !document.body.dataset.museum && document.getElementById('btn-museum-story').getAttribute('aria-selected') === 'true');
    await releaseFocus(page);
    await page.keyboard.press('e');
    await waitForPlace(page, 'hall');
    await page.click('[data-museum-action="effects"]');
    await page.waitForFunction(() => !document.body.dataset.museum && document.querySelector('.effect-catalogue'));
    await page.click('.effect-catalogue .effect-chip[data-effect="ChunkyPlasma"]:not([data-story])');
    await page.click('.effect-actions a[href="#/museum/plasma"]');
    await waitForPlace(page, 'room');
    assert.match(await page.locator('#museum-room h2').textContent(), /PLASMA/);
}));

test('Halle und Räume passen auf jedes Gerät, auf allen drei Rechnern', async () => {
    const problems = [];
    for (const [name, device] of Object.entries(LAYOUT_DEVICES)) {
        await withApp({ hash: '#/museum/open-border', device }, async (page) => {
            await page.click('#boot-screen');
            await waitForPlace(page, 'room');
            await page.evaluate(() => document.fonts.ready);
            for (const place of ['open-border', 'glenz', 'unlimited-bobs', '']) {
                await page.evaluate((next) => { window.location.hash = `#/museum/${next}`; }, place);
                await waitForPlace(page, place ? 'room' : 'hall');
                await waitForMusic(page);
                await page.waitForTimeout(700);
                problems.push(...(await page.evaluate(auditLayout)).map((problem) => `${name}, ${place || 'Halle'}: ${problem}`));
                if (!place) continue;
                const { width, height } = await page.locator('#visual-zone').boundingBox();
                if (width < 250 || height < 180 || width / height > 2.4) problems.push(`${name}, ${place}: Bühne ${Math.round(width)} × ${Math.round(height)}`);
            }
        });
    }
    assert.deepEqual(problems, []);
});
