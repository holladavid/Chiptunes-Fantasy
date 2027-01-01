// Baut test/fixtures/sid-chip-reference.json neu:
//   node tools/reference/build-sid-fixture.mjs <pfad/zu/sid-reference> <libresidfp-revision>
// Das Messprogramm steht in sid-reference.cpp, die Registerfolgen in sid-cases.mjs.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AUDIO_CASES, DIGITAL_CASES } from './sid-cases.mjs';

const [, , program, revision] = process.argv;
if (!program || !revision) throw new Error('Aufruf: build-sid-fixture.mjs <sid-reference> <libresidfp-revision>');
const folder = mkdtempSync(path.join(tmpdir(), 'sid-'));

function measure(model, kind, cycles, events) {
    const input = Buffer.alloc(events.length * 6);
    events.forEach(([cycle, register, value], i) => {
        input.writeUInt32LE(cycle, i * 6);
        input[i * 6 + 4] = register;
        input[i * 6 + 5] = value;
    });
    const files = [path.join(folder, 'events.bin'), path.join(folder, 'out.bin')];
    writeFileSync(files[0], input);
    execFileSync(program, [model, kind, String(cycles), ...files]);
    return readFileSync(files[1]);
}

// Läufe gleicher Werte als "wert*anzahl"
function runs(bytes, offset) {
    const list = [];
    for (let i = offset; i < bytes.length; i += 2) {
        const last = list.at(-1);
        if (last && last[0] === bytes[i]) last[1]++; else list.push([bytes[i], 1]);
    }
    return list.map(([value, count]) => `${value}*${count}`).join(' ');
}

// Mittel über 20 Takte (49 kHz) genügt für den Klang.
const STRIDE = 20;
function audio(bytes) {
    const out = Buffer.alloc(Math.floor(bytes.length / 2 / STRIDE) * 2);
    for (let i = 0; i < out.length / 2; i++) {
        let sum = 0;
        for (let k = 0; k < STRIDE; k++) sum += bytes.readInt16LE((i * STRIDE + k) * 2);
        out.writeInt16LE(Math.round(sum / STRIDE), i * 2);
    }
    return out.toString('base64');
}

const fixture = {
    source: { project: 'libresidfp', revision, usage: 'black box: public API only, see tools/reference/sid-reference.cpp' },
    stride: STRIDE,
    digital: DIGITAL_CASES.map(({ name, model, cycles, events }) => {
        const bytes = measure(model, 'digital', cycles, events);
        // Nur das, worum es im Fall geht
        return name.startsWith('envelope') ? { name, model, env3: runs(bytes, 1) } : { name, model, osc3: runs(bytes, 0) };
    }),
    audio: AUDIO_CASES.map(({ name, model, cycles, events }) => ({ name, model, samples: audio(measure(model, 'audio', cycles, events)) }))
};
rmSync(folder, { recursive: true });
const target = fileURLToPath(new URL('../../test/fixtures/sid-chip-reference.json', import.meta.url));
writeFileSync(target, JSON.stringify(fixture, null, 1) + '\n');
console.log(target);
