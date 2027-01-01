// Schreibt die Register des COSO-Players in die Paula-Kanäle.
//
// Der Player rechnet die vier Stimmen nacheinander. Beginnt eine Welle von vorn, schaltet er ihre DMA gleich
// ab. Erst wenn alle Stimmen fertig sind, schaltet er sie wieder ein und schreibt Perioden, Lautstärken und
// Schleifen. Die Zeiten stammen aus einem Protokoll des Original-Codes in UADE.

import { CosoReplayer, REG } from './coso-replayer.js';

const VOICES = 4;
export const SAMPLES_AT = 0x1000;   // Adresse der Samples; 0 zeigt die Anzeige als „noch nichts“
const VOICE_CLOCKS = 540;           // rund 150 µs je Stimme
const SHORTEST_PERIOD = 4;          // damit das letzte Wort der alten Welle schnell zu Ende geht

export class CosoVirtualMachine {
    // isTimed: processTick() beginnt den Tick nur, advance() führt den Rest zur richtigen Zeit aus.
    constructor(track, log = null, { isTimed = false } = {}) {
        if (!(track?.pcm instanceof Int8Array) || !track.data || !track.sampleTable) {
            throw new Error('CosoVirtualMachine: Track is not a COSO module from parseCoso().');
        }
        this.length = track.length;
        this.ram = new Int8Array(SAMPLES_AT + track.pcm.length);
        this.ram.set(track.pcm, SAMPLES_AT);
        this.isTimed = isTimed;
        this.replayer = new CosoReplayer(track);
        this.channels = null;
        this.isInStep = false;
        this.nextVoice = VOICES + 1;
        this.clock = 0;

        const { song, metadata, sampleTable, selectedSong } = track;
        log?.(`[COSO] ${metadata.name}: song ${selectedSong} (${song.divisionCount} divisions, speed ${song.speed}), ${sampleTable.length} samples`);
    }

    // Ticks im aktuellen Durchlauf, ab 1
    get position() { return this.replayer.passTick; }

    // Was nach dem Spulen klingt, klingt mit dem nächsten Tick weiter, neu angeschlagen wird nichts.
    seekToTick(tick) {
        const last = Math.max(0, this.length - 1);
        this.replayer.seek(Math.min(last, Math.max(0, Math.trunc(tick))));
        this.isInStep = false;
        this.nextVoice = VOICES + 1;
    }

    processTick(channels) {
        this.channels = channels;
        if (!this.isInStep) this.resumeChannels();
        this.replayer.tick();
        this.nextVoice = 0;
        this.clock = 0;
        this.advance(this.isTimed ? 0 : Infinity);
    }

    clocksToNextWrite() { return this.nextVoice <= VOICES ? this.nextVoice * VOICE_CLOCKS - this.clock : Infinity; }

    advance(clocks) {
        this.clock += clocks;
        while (this.nextVoice <= VOICES && this.nextVoice * VOICE_CLOCKS <= this.clock) {
            if (this.nextVoice < VOICES) this.stopRestarting(this.nextVoice);
            else this.writeChannels();
            this.nextVoice++;
        }
    }

    // Setzt die Kanäle auf den Stand des Players, am Anfang des Stücks also auf Stille.
    resumeChannels() {
        const { regs } = this.replayer;
        for (let c = 0; c < VOICES; c++) {
            const channel = this.channels[c], at = c * REG.STRIDE;
            channel.stopDMA();
            channel.attachRam(this.ram);
            if (regs[at + REG.SAMPLE] < 0) continue;
            this.writeSound(channel, at);
            channel.startDMA();
        }
        this.isInStep = true;
    }

    stopRestarting(c) {
        const { regs } = this.replayer, at = c * REG.STRIDE;
        if (regs[at + REG.RESTART] === 0) return;
        const channel = this.channels[c];
        channel.stopDMA();
        channel.writeLC(SAMPLES_AT + regs[at + REG.START]);
        channel.writeLEN(regs[at + REG.START_LEN]);
        channel.writePER(SHORTEST_PERIOD);
    }

    writeChannels() {
        const { regs } = this.replayer;
        for (let c = 0; c < VOICES; c++) if (regs[c * REG.STRIDE + REG.RESTART] === 1) this.channels[c].startDMA();
        for (let c = 0; c < VOICES; c++) this.writeSound(this.channels[c], c * REG.STRIDE);
    }

    writeSound(channel, at) {
        const { regs } = this.replayer;
        channel.writePER(regs[at + REG.PERIOD]);
        channel.writeVOL(regs[at + REG.VOLUME]);
        channel.writeLC(SAMPLES_AT + regs[at + REG.LOOP]);
        channel.writeLEN(regs[at + REG.LOOP_LEN]);
    }
}
