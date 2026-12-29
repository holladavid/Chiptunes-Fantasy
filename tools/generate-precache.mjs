#!/usr/bin/env node
// Erzeugt precache-manifest.js: alles, was die App ohne Tracks zum Starten braucht.
// Aufruf: npm run precache (nötig, wenn Dateien dazukommen oder wegfallen und vor jedem Release).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walk(directory, keep = () => true) {
    return readdirSync(path.join(ROOT, directory), { withFileTypes: true }).flatMap((entry) => {
        const relative = `${directory}/${entry.name}`;
        if (entry.name.startsWith('.')) return [];
        if (entry.isDirectory()) return walk(relative, keep);
        return keep(relative) ? [relative] : [];
    });
}

export function precacheFiles() {
    return [
        'index.html',
        'manifest.json',
        ...walk('css'),
        ...walk('js'),
        ...walk('tracks', (file) => file.endsWith('.js')),
        ...walk('assets/icons'),
        ...walk('assets/fonts', (file) => file.endsWith('.woff2'))
    ].sort();
}

export function precacheRevision(files = precacheFiles()) {
    const hash = createHash('sha256');
    for (const file of files) hash.update(`${file}\0`).update(readFileSync(path.join(ROOT, file)));
    return hash.digest('hex').slice(0, 12);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const files = precacheFiles();
    const lines = ['./', ...files].map((file) => `    '${file}'`).join(',\n');
    writeFileSync(path.join(ROOT, 'precache-manifest.js'),
        '// GENERIERT von tools/generate-precache.mjs (npm run precache). Nicht von Hand ändern.\n'
        + `self.PRECACHE_REVISION = '${precacheRevision(files)}';\n`
        + `self.PRECACHE_FILES = [\n${lines}\n];\n`);
    console.log(`precache-manifest.js: ${files.length + 1} Einträge`);
}
