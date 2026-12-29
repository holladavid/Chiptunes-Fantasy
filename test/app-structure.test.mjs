// Hält die Aufteilung der Ablaufsteuerung zusammen: keine Kreise, klare Richtung, kein neuer Klotz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const JS = fileURLToPath(new URL('../js/', import.meta.url));
const MAX_LINES = 400;

const files = readdirSync(JS, { recursive: true }).map((file) => file.split(path.sep).join('/')).filter((file) => file.endsWith('.js'));
const sources = new Map(files.map((file) => [file, readFileSync(path.join(JS, file), 'utf8')]));
const isApp = (file) => file === 'app.js' || file.startsWith('app/');

function importsOf(file) {
    return [...sources.get(file).matchAll(/^(?:import|export)\s[^;]*?from\s+'(\.[^']+)'/gm)]
        .map((match) => path.posix.join(path.posix.dirname(file), match[1]))
        .filter((target) => sources.has(target));
}

test('no module of the app imports itself through a detour', () => {
    const finished = new Set();
    const visit = (file, trail) => {
        assert.ok(!trail.includes(file), `Importkreis: ${[...trail.slice(trail.indexOf(file)), file].join(' → ')}`);
        if (finished.has(file)) return;
        for (const target of importsOf(file)) visit(target, [...trail, file]);
        finished.add(file);
    };
    visit('app.js', []);
    assert.ok(finished.size > 80, `nur ${finished.size} Module gefunden`);
});

test('only the app layer knows the app layer', () => {
    for (const file of files.filter((name) => !isApp(name))) {
        assert.deepEqual(importsOf(file).filter(isApp), [], `${file} darf js/app/ nicht importieren`);
    }
});

test(`app modules stay below ${MAX_LINES} lines and introduce themselves`, () => {
    for (const file of files.filter(isApp)) {
        const source = sources.get(file);
        const lines = source.split('\n').length;
        assert.ok(lines <= MAX_LINES, `${file} hat ${lines} Zeilen: nach Zuständigkeit teilen`);
        assert.match(source, new RegExp(`^// === js/${file.replace(/[.]/g, '\\.')} ===\\n// `), `${file}: Kopfkommentar mit Aufgabe fehlt`);
    }
});

test('the module map in CONTRIBUTING.md is complete, and imports follow its order', () => {
    const guide = readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8');
    const map = [...guide.slice(guide.indexOf('### Inside `js/app/`')).matchAll(/^\| `([\w-]+\.js)` \|/gm)].map((match) => `app/${match[1]}`);
    assert.deepEqual([...map].sort(), files.filter((name) => name.startsWith('app/')).sort());
    for (const file of map) {
        for (const target of importsOf(file).filter(isApp)) {
            assert.ok(map.indexOf(target) > map.indexOf(file), `${file} importiert ${target}, das in der Karte darüber steht`);
        }
    }
});
