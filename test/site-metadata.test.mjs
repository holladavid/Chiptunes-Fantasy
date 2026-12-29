import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

import { trackRegistry } from '../tracks/index.js';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');

test('README library table matches the track registry', () => {
    const readme = read('README.md');
    for (const [label, system] of [['Commodore 64', 'c64'], ['Amiga', 'amiga'], ['Atari ST', 'atari']]) {
        const row = readme.match(new RegExp(`\\|\\s*\\*\\*${label}\\*\\*\\s*\\|\\s*(\\d+)\\s*\\|`));
        assert.ok(row, `README-Zeile für ${label} fehlt`);
        assert.equal(Number(row[1]), trackRegistry[system].length, label);
    }
});

test('sitemap is well-formed, and robots.txt points at it', () => {
    const sitemap = read('sitemap.xml');
    assert.ok(sitemap.startsWith('<?xml '), 'vor der XML-Deklaration darf nichts stehen');
    const canonical = read('index.html').match(/<link rel="canonical" href="([^"]+)"/)[1];
    assert.equal(sitemap.match(/<loc>([^<]+)<\/loc>/)[1], canonical);
    assert.equal(read('robots.txt').match(/^Sitemap: (.+)$/m)[1], `${canonical}sitemap.xml`);
});

test('the version is the same on the boot screen, in the metadata and in the release notes', () => {
    const html = read('index.html');
    const version = html.match(/"softwareVersion": "([^"]+)"/)[1];
    assert.ok(html.includes(`CHIPTUNES FANTASY V${version} `));
    assert.ok(existsSync(new URL(`doc/releases/v${version}-Release-Text.md`, root)), `Release-Text für ${version} fehlt`);
});

test('social card points at an existing image below the canonical URL', () => {
    const html = read('index.html');
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
    for (const tag of ['property="og:image"', 'name="twitter:image"']) {
        const url = html.match(new RegExp(`<meta ${tag} content="([^"]+)"`))?.[1];
        assert.ok(url?.startsWith(canonical), `${tag}: ${url}`);
        const file = new URL(url.slice(canonical.length), root);
        assert.ok(existsSync(file), url);
        assert.ok(statSync(file).size < 300_000, 'Messenger-Vorschauen verlangen kleine Bilder');
    }
});
