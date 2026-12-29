// Bindet Browser-Abnahmen an die ganze Ablaufsteuerung: js/app.js und alle Module in js/app/.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function appSha256(root) {
    const modules = readdirSync(path.join(root, 'js/app')).filter(name => name.endsWith('.js')).sort();
    const hash = createHash('sha256');
    for (const file of ['js/app.js', ...modules.map(name => `js/app/${name}`)]) {
        hash.update(`${file}\0`).update(readFileSync(path.join(root, file)));
    }
    return hash.digest('hex');
}
