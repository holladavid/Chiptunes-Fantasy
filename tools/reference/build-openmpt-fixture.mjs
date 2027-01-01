// Baut test/fixtures/openmpt-reference.json aus den Ausgaben von openmpt-reference.cpp.
//   node tools/reference/build-openmpt-fixture.mjs ./openmpt-reference "libopenmpt 0.7.3"
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RATE, WINDOW_SECONDS, describe } from '../../test/helpers/module-rig.mjs';

const [program, version] = process.argv.slice(2);
if (!program || !version) throw new Error('Programm und Version angeben');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TRACKS = path.join(ROOT, 'tracks/amiga');
const SECONDS = 15;
// Feinstimmung, Tremolo und Notenverzögerung; Neuanschlag; Sampleversatz und Zeilenverzögerung; Sampletausch ohne
// Note; Töne über B-3; bei XM Hüllkurven, Ausklang, Neuanschlag mit Lautstärke, Portamento
const CLOSE_LOOK = [
    'demoscene/guitar-slinger.mod', 'games/superfrog-title.mod', 'demoscene/desert-dream-4.mod', 'demoscene/stardust-memories.mod',
    'games/giana-sisters/title-screen.mod', 'tracker-xm/space-debris.xm', 'tracker-xm/turrican-2-title.xm'
];
const LOUDEST_CHANNELS = 6; // bei XM genügen die lautesten

const files = readdirSync(TRACKS, { recursive: true }).filter(name => /\.(mod|xm)$/.test(name)).map(name => name.split(path.sep).join('/')).sort();
const folder = mkdtempSync(path.join(tmpdir(), 'openmpt-'));
const render = (name, seconds) => Number(execFileSync(program, [path.join(TRACKS, name), String(RATE), String(seconds), path.join(folder, 'out')]).toString());

const seconds = {}, channels = {};
for (const name of files) seconds[name] = Math.round(render(name, 0.01) * 100) / 100;
for (const name of CLOSE_LOOK) {
    for (const file of readdirSync(folder)) rmSync(path.join(folder, file));
    render(name, SECONDS);
    const all = readdirSync(folder).map(file => {
        const bytes = readFileSync(path.join(folder, file));
        return { channel: Number(file.split('.')[1]), samples: new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)) };
    });
    const loudness = ({ samples }) => samples.reduce((sum, value) => sum + value * value, 0);
    all.sort((a, b) => loudness(b) - loudness(a));
    channels[name] = Object.fromEntries(all.slice(0, LOUDEST_CHANNELS).map(({ channel, samples }) => [channel, describe(samples)]));
}
rmSync(folder, { recursive: true });
writeFileSync(path.join(ROOT, 'test/fixtures/openmpt-reference.json'), JSON.stringify({
    source: `${version}, finished program through its public API; an emulator, not a recording of an Amiga`,
    windowSeconds: WINDOW_SECONDS, values: '[RMS, mean frequency in Hz] per window', seconds, channels
}) + '\n');
