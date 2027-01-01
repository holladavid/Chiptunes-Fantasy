// Rendert ein Stück der Amiga-Bibliothek durch ein echtes Worklet.
//   node tools/amiga-worklet-render.mjs --engine exact|fantasy --input demoscene/space-debris.mod \
//     --seconds 20 --out space-debris.wav [--song 1] [--from 60] [--rate 48000]
import { writeFileSync } from 'node:fs';

import { AMIGA_CORES, encodeWav, loadAmigaTrack, measure, renderCore, startCore } from './lib/amiga-harness.mjs';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const engine = args.get('engine') || 'exact', input = args.get('input'), output = args.get('out');
const seconds = Number(args.get('seconds') || 20), rate = Number(args.get('rate') || 48000);
if (!AMIGA_CORES.includes(engine)) throw new Error(`--engine ${AMIGA_CORES.join('|')} required`);
if (!input || !(seconds > 0)) throw new Error('--input and positive --seconds required');

const song = args.has('song') ? Number(args.get('song')) - 1 : undefined; // in der App ab 1 gezählt
const processor = startCore(engine, await loadAmigaTrack(input, song), rate);
if (args.has('from')) processor.port.onmessage({ data: { type: 'SEEK_TRACK', frame: Number(args.get('from')) * 50 } });
const audio = renderCore(processor, seconds, { rate });
if (output) writeFileSync(output, encodeWav([audio.left, audio.right], rate));
console.log(JSON.stringify({ engine, input, seconds, rate, ...measure(audio) }, null, 2));
