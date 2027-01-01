// Rendert ein Stück der Atari-Bibliothek durch ein echtes Worklet.
//   node tools/atari-worklet-render.mjs --engine exact|fantasy|bladerunner --input games/xenon/title.ym \
//     --seconds 20 --out xenon.wav [--song 1] [--from 60] [--rate 48000]
import { writeFileSync } from 'node:fs';

import { ATARI_CORES, encodeWav, loadAtariTrack, measure, renderCore, startCore } from './lib/atari-harness.mjs';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const engine = args.get('engine') || 'exact', input = args.get('input'), output = args.get('out');
const seconds = Number(args.get('seconds') || 20), rate = Number(args.get('rate') || 48000);
if (!ATARI_CORES.includes(engine)) throw new Error(`--engine ${ATARI_CORES.join('|')} required`);
if (!input || !(seconds > 0)) throw new Error('--input and positive --seconds required');

const message = await loadAtariTrack(input, args.has('song') ? { song: Number(args.get('song')) - 1 } : {}); // in der App ab 1 gezählt
const processor = startCore(engine, message, rate);
if (args.has('from')) processor.port.onmessage({ data: { type: 'SEEK_TRACK', frame: Number(args.get('from')) * (message.playerRate || 44_100) } });
const audio = renderCore(processor, seconds, { rate });
if (output) writeFileSync(output, encodeWav([audio.left, audio.right], rate));
console.log(JSON.stringify({ engine, input, seconds, rate, ...measure(audio) }, null, 2));
