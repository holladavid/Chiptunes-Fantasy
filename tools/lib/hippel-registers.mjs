// Was die Abspieler von Jochen Hippel in die Paula-Register schreiben, Tick für Tick und Stimme für Stimme:
//   [Periode, Lautstärke, Beginn und Länge eines Neustarts oder -1, Adresse, Länge]
// Ein Neustart schreibt Adresse und Länge zweimal: zuerst die der ganzen Welle, nach dem Start die der Schleife.
// Im COSO-Player steht auch die Periode zweimal da; daran ist er sicher zu erkennen.
// Adressen zählen ab dem Anfang der Samples (COSO) oder der Datei (HIP). Vor dem ersten Ton einer Stimme gelten
// Adresse und Länge nicht; sie stehen dann auf 0.
import { createHash } from 'node:crypto';

import { CosoVirtualMachine, SAMPLES_AT } from '../../js/worklets/lib/coso-vm.js';
import { HipVirtualMachine } from '../../js/worklets/lib/hip-vm.js';

const VOICES = 4;
const TICK_GAP_SECONDS = 0.005;
const INIT_TICKS = { COSO: 3, HIP68K: 2 };      // UADE und der Player legen die Register erst still

class Registers {
    constructor(base, format) {
        this.base = base;
        this.isCoso = format === 'COSO';
        this.period = this.volume = this.location = this.length = 0;
        this.isKnown = false;
        this.periodWrites = 0;
        this.written = [];
    }
    attachRam() {}
    startDMA() {}
    stopDMA() {}
    writePER(period) {
        this.period = period;
        this.periodWrites++;
    }
    writeVOL(volume) { this.volume = volume; }
    writeLC(address) { this.location = address; }
    writeLEN(words) {
        this.length = words;
        this.written.push([this.location - this.base, words]);
    }
    endTick() {
        const isRestart = (this.isCoso ? this.periodWrites : this.written.length) === 2;
        const [start, startLength] = isRestart ? this.written[0] : [-1, -1];
        this.isKnown ||= isRestart;
        this.periodWrites = 0;
        this.written = [];
        return [this.period, this.volume, start, startLength, ...(this.isKnown ? [this.location - this.base, this.length] : [0, 0])];
    }
}

const createVoices = (base, format) => Array.from({ length: VOICES }, () => new Registers(base, format));

export function modelRegisters(track, ticks) {
    const isHip = track.format === 'HIP68K';
    const machine = isHip ? new HipVirtualMachine(track) : new CosoVirtualMachine(track);
    const voices = createVoices(isHip ? machine.base : SAMPLES_AT, track.format);
    if (isHip) {                                // sonst stünde der Anfangszustand mit im ersten Tick
        machine.syncChannels(voices);
        machine.needResync = false;
        for (const voice of voices) voice.endTick();
    }
    return Array.from({ length: ticks }, () => {
        machine.processTick(voices);
        return voices.map(voice => voice.endTick());
    });
}

// Liest das Protokoll von `uade123 --scope`. UADE nennt die obere Hälfte der Adresse LCL und die untere LCH.
export function readUadeLog(text, format) {
    const ticks = [];
    let writes = null, last = -Infinity;
    for (const [, seconds, micros, register, value, voice] of text.matchAll(/^\s*(\d+):(\d+)\s+(Vol|Per|Len|LCL|LCH)\s+(\d+) (\d)$/gm)) {
        const time = Number(seconds) + Number(micros) / 1e6;
        if (time - last > TICK_GAP_SECONDS) ticks.push(writes = []);
        last = time;
        writes.push([register, Number(value), Number(voice)]);
    }
    const voices = createVoices(0, format);
    return ticks.slice(INIT_TICKS[format]).map(tick => {
        for (const [register, value, c] of tick) {
            const voice = voices[c];
            if (register === 'Vol') voice.writeVOL(value);
            else if (register === 'Per') voice.writePER(value);
            else if (register === 'LCL') voice.writeLC((voice.location & 0xFFFF) | value << 16);
            else if (register === 'LCH') voice.writeLC((voice.location & ~0xFFFF) | value);
            else voice.writeLEN(value);
        }
        return voices.map(voice => voice.endTick());
    });
}

// UADE lädt das Stück an eine andere Stelle. Der erste Neustart zeigt, wohin.
export function alignAddresses(rows, reference) {
    for (let tick = 0; tick < rows.length; tick++) for (let c = 0; c < VOICES; c++) {
        const start = rows[tick][c][2], expected = reference[tick]?.[c][2] ?? -1;
        if (start < 0 || expected < 0) continue;
        const shift = expected - start;
        return rows.map(row => row.map(([period, volume, startAt, startLength, location, length]) =>
            [period, volume, startAt < 0 ? -1 : startAt + shift, startLength, length === 0 && location === 0 ? 0 : location + shift, length]));
    }
    return rows;
}

export const hashRegisters = rows => createHash('sha256').update(rows.map(row => row.join(';')).join('\n')).digest('hex');
