// Rendert ein COSO- oder HIP-Stück als WAV mit vier getrennten Paula-Kanälen, ohne A500-Ausgang.
// uade_fit.py vergleicht sie mit einer Aufnahme aus UADE.
//   node tools/coso-render-paula.mjs --in track.hipc --out out.wav [--song 0] [--seconds 200]
import { readFileSync, writeFileSync } from 'node:fs';

import { parseCoso } from '../js/parsers/hipc-parser.js';
import { HippelPlayer } from '../js/worklets/lib/hippel-player.js';
import { encodeWav } from './lib/amiga-harness.mjs';
import { renderPaulaVoices } from './lib/paula-voices.mjs';

const RATE = 44100;
const LEVEL = 0.3;

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const input = args.get('in'), output = args.get('out'), seconds = Number(args.get('seconds') || 30), song = Number(args.get('song') || 0);
if (!input || !output || !(seconds > 0)) throw new Error('--in, --out and positive --seconds required');

const track = parseCoso(new Uint8Array(readFileSync(input)), { name: input, song }); // erkennt auch HIP
const voices = renderPaulaVoices(channels => new HippelPlayer(track, channels), seconds, RATE);
writeFileSync(output, encodeWav(voices.map(voice => voice.map(value => value * LEVEL)), RATE));
console.log(`${seconds} s -> ${output}`);
