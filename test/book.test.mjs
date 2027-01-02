// Das Buch „Der SID singt zweimal“: Bilder, Verweise ins Projekt und Quellennummern müssen stimmen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sources } from '../js/content/histories.js';

const BOOKS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../doc/books');
const ROOT = path.resolve(BOOKS, '../..');
const book = readFileSync(path.join(BOOKS, 'Der-SID-singt-zweimal.md'), 'utf8');
const [text, bibliography] = book.split('\n# Quellen\n');
const all = (pattern, source = book) => [...source.matchAll(pattern)].map((match) => match[1]);

test('every picture exists, has an alt text and is used', () => {
    const pictures = [...book.matchAll(/!\[([^\]]*)\]\(images\/([^)]+)\)/g)];
    for (const [, alt, file] of pictures) {
        assert.ok(alt.length > 10, `${file} needs an alt text`);
        assert.ok(existsSync(path.join(BOOKS, 'images', file)), `${file} is missing`);
    }
    const used = new Set(pictures.map(([, , file]) => file));
    assert.deepEqual(readdirSync(path.join(BOOKS, 'images')).filter((file) => !used.has(file)), []);
});

test('links and commands point to files that exist', () => {
    const links = all(/\]\((\.\.\/[^)#]+)/g) // auch Bilder aus doc/screenshots/
       .map((link) => path.resolve(BOOKS, link));
    const commands = all(/\b((?:test|tools)\/[\w./-]+\.(?:mjs|py))\b/g).map((file) => path.join(ROOT, file));
    for (const file of [...links, ...commands]) assert.ok(existsSync(file), `${path.relative(ROOT, file)} is missing`);
});

test('the bibliography is numbered without gaps and covers every citation', () => {
    const numbers = all(/^(\d+)\. /gm, bibliography).map(Number);
    assert.deepEqual(numbers, numbers.map((_, index) => index + 1));
    for (const cited of all(/\[\[(\d+)\]\]\(#quellen\)/g, text)) assert.ok(numbers.includes(Number(cited)), `source ${cited} is missing`);
    assert.ok(book.includes(`sowie ${numbers.length} Quellen`), 'the last line counts the sources');
});

test('chapter 12c and the museum use the same sources', () => {
    const listed = all(/\]\((https:[^)\s]+)\)/g, bibliography.slice(bibliography.indexOf('\n74. ')));
    const known = Object.values(sources).map(({ url }) => url);
    for (const url of listed) {
        assert.ok(known.includes(url), `${url} is unknown to the museum`);
    }
});
