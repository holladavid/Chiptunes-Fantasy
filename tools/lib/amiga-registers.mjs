// Was ein Abspieler in die Paula-Register schreibt, Tick für Tick und Stimme für Stimme:
//   [Periode, Lautstärke, Beginn und Länge eines Neustarts, Adresse, Länge]
// Ein Neustart schreibt Adresse und Länge zweimal: zuerst die der ganzen Welle, nach dem Start die der Schleife.
// Ohne Neustart ist seine Länge -1.
// Adressen zählen so, dass der erste Neustart bei 0 beginnt. Vor dem ersten Ton einer Stimme gelten Adresse und
// Länge nicht; sie stehen dann auf 0.
import { createHash } from 'node:crypto';

import { PAL_PAULA_CLOCK } from '../../js/worklets/lib/amiga-timing.js';
import { CosoVirtualMachine } from '../../js/worklets/lib/coso-vm.js';
import { HipVirtualMachine } from '../../js/worklets/lib/hip-vm.js';
import { HIPPEL_TICK_CLOCKS } from '../../js/worklets/lib/hippel-player.js';
import { UadeProTracker } from './uade-protracker.mjs';

const VOICES = 4;
const SAME_TICK_SECONDS = 0.003;
const EARLY_SECONDS = 0.002;    // so viel früher als bei uns darf ein Tick in UADE beginnen

class Registers {
    constructor(format) {
        this.format = format;
        this.period = this.volume = this.location = this.length = 0;
        this.isKnown = false;
        this.beginTick();
    }
    beginTick() {
        this.periodWrites = 0;
        this.locations = [];
        this.lengths = [];
    }
    attachRam() {}
    startDMA() {}
    stopDMA() {}
    writePER(period) {
        this.period = period;
        this.periodWrites++;
    }
    writeVOL(volume) { this.volume = Math.max(0, Math.min(64, volume)); }
    writeLC(address) {
        this.location = address;
        this.locations.push(address);
    }
    // ProTracker schreibt die Länge vor der Adresse, Hippel danach.
    writeLEN(words) {
        this.length = words;
        this.lengths.push([this.location, words]);
    }
    // Der COSO-Player schreibt auch ohne Neustart manchmal zwei Längen, die Periode aber nur dann zweimal.
    get isRestart() { return this.format === 'COSO' ? this.periodWrites >= 2 : this.lengths.length >= 2; }
    endTick() {
        const { isRestart } = this;
        this.isKnown ||= isRestart;
        const start = !isRestart ? 0 : this.format === 'MOD' ? this.locations[0] : this.lengths[0][0];
        const row = [this.period, this.volume, start, isRestart ? this.lengths[0][1] : -1, ...(this.isKnown ? [this.location, this.length] : [0, 0])];
        this.beginTick();
        return row;
    }
}

const createVoices = format => Array.from({ length: VOICES }, () => new Registers(format));
export const formatOf = track => track.type === 'MOD' ? 'MOD' : track.format;

// Spielt seconds Sekunden. bytes: die Datei, nur für MOD. Ergebnis: je Tick { time, row }
export function modelTicks(track, seconds, bytes) {
    const format = formatOf(track), voices = createVoices(format), ticks = [];
    const end = () => voices.map(voice => voice.endTick());
    if (format === 'MOD') {
        const player = new UadeProTracker(track, voices, bytes);
        for (let clock = 0; clock < seconds * PAL_PAULA_CLOCK;) {
            const time = clock / PAL_PAULA_CLOCK;
            do clock += player.run(); while (player.stage !== 0);
            ticks.push({ time, row: end() });
        }
        return ticks;
    }
    const machine = format === 'COSO' ? new CosoVirtualMachine(track) : new HipVirtualMachine(track);
    if (format === 'HIP68K') {                  // sonst stünde der Anfangszustand mit im ersten Tick
        machine.syncChannels(voices);
        machine.needResync = false;
        end();
    }
    for (let i = 0; i * HIPPEL_TICK_CLOCKS < seconds * PAL_PAULA_CLOCK; i++) {
        machine.processTick(voices);
        ticks.push({ time: i * HIPPEL_TICK_CLOCKS / PAL_PAULA_CLOCK, row: end() });
    }
    return ticks;
}

// Liest das Protokoll von `uade123 --scope`. UADE nennt die obere Hälfte der Adresse LCL und die untere LCH.
function readWrites(text) {
    const writes = [], high = [0, 0, 0, 0];
    for (const [, seconds, micros, register, value, voice] of text.matchAll(/^\s*(\d+):(\d+)\s+(Vol|Per|Len|LCL|LCH)\s+(\d+) (\d)$/gm)) {
        if (register === 'LCL') high[voice] = Number(value) << 16;
        else writes.push({ time: Number(seconds) + Number(micros) / 1e6, register, value: register === 'LCH' ? high[voice] | Number(value) : Number(value), voice: Number(voice) });
    }
    return writes;
}

function apply(voices, { register, value, voice }) {
    if (register === 'Vol') voices[voice].writeVOL(value);
    else if (register === 'Per') voices[voice].writePER(value);
    else if (register === 'Len') voices[voice].writeLEN(value);
    else voices[voice].writeLC(value);
}

// Wann in UADE der Tick mit dem ersten Neustart beginnt
function findFirstRestart(writes, format) {
    const voices = createVoices(format);
    let begin = -Infinity, last = -Infinity;
    for (const write of writes) {
        if (write.time - last > SAME_TICK_SECONDS) {
            for (const voice of voices) voice.beginTick();
            begin = write.time;
        }
        last = write.time;
        apply(voices, write);
        if (voices[write.voice].isRestart) return begin;
    }
    return NaN;
}

export const isRestart = ([, , , length]) => length >= 0;
const firstRestart = ticks => ticks.find(({ row }) => row.some(isRestart));

// Ordnet das Protokoll unseren Ticks zu. ProTracker schreibt in manchen Ticks gar nichts, deshalb nach der Zeit.
export function uadeRows(text, model, format) {
    const writes = readWrites(text), voices = createVoices(format), rows = [];
    const offset = findFirstRestart(writes, format) - firstRestart(model).time;
    let next = writes.findIndex(({ time }) => time >= offset - EARLY_SECONDS);
    if (next < 0) return rows;
    const finish = 2 * model.at(-1).time - model.at(-2).time;
    for (let i = 0; i < model.length && next < writes.length; i++) {
        const end = offset + (model[i + 1]?.time ?? finish) - EARLY_SECONDS;
        while (next < writes.length && writes[next].time < end) apply(voices, writes[next++]);
        rows.push(voices.map(voice => voice.endTick()));
    }
    return rows;
}

export function normalizeAddresses(rows) {
    const origin = rows.flat().find(isRestart)?.[2] ?? 0;
    return rows.map(row => row.map(([period, volume, start, startLength, location, length]) =>
        [period, volume, startLength < 0 ? 0 : start - origin, startLength, location === 0 && length === 0 ? 0 : location - origin, length]));
}

export const modelRows = (track, seconds, bytes) => normalizeAddresses(modelTicks(track, seconds, bytes).map(({ row }) => row));
export const hashRegisters = rows => createHash('sha256').update(rows.map(row => row.join(';')).join('\n')).digest('hex');
