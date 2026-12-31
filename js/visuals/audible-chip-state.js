// Chipzustand, der in diesem Browserbild zu hören ist.
//
// Die Klangkerne rechnen dem Lautsprecher voraus: am eingebauten Ausgang um etwa 50 ms, über
// Bluetooth um ein Vielfaches. Deshalb zeigt die Anzeige nie den neuesten Registerstand, sondern
// wartet, bis dessen Ton das Ausgabegerät erreicht hat. Demo-Effekte, Living Silicon und Lab Mode
// sehen dieselben Werte.

import { CHIP_DETAIL_COUNT } from '../audio/chip-details.js';

const CHANNELS = 4;
const REGISTERS = 33;

const silentVolumes = new Float32Array(CHANNELS);
const silentDetails = new Float32Array(CHIP_DETAIL_COUNT);
const idleRegs = new Uint8Array(REGISTERS);
idleRegs[7] = 0xFF; // schließt alle Mixer-Gatter des YM2149

export class AudibleChipState {
    constructor() {
        this.heardVolumes = new Float32Array(CHANNELS);
        this.heardRegs = new Uint8Array(REGISTERS);
        this.heardDetails = new Float32Array(CHIP_DETAIL_COUNT);
        this.heardBusRate = 0;
        this.sessionId = null;
        this.batch = [];
        this.clear();
    }

    clear() {
        this.isHeard = false; // true, sobald der erste Ton des Stücks draußen ist
        this.snapshots = null; // seit dem letzten Browserbild hörbar geworden, ältestes zuerst
        this.volumes = silentVolumes;
        this.regs = idleRegs;
        this.details = silentDetails;
        this.busRate = 0;
    }

    // drain(ziel) füllt ziel mit den inzwischen hörbaren Registerbildern.
    advance(isPlaying, sessionId, drain) {
        if (!isPlaying || sessionId !== this.sessionId) this.clear();
        this.sessionId = sessionId;
        if (!isPlaying) return;

        this.snapshots = drain(this.batch);
        for (const snapshot of this.snapshots) this.hear(snapshot);
    }

    hear(snapshot) {
        this.isHeard = true;
        this.heardVolumes.set(snapshot.channelVolumes);
        this.heardDetails.set(snapshot.details);
        this.heardBusRate = snapshot.sidRegisterWriteRate;
        this.volumes = this.heardVolumes;
        this.details = this.heardDetails;
        this.busRate = this.heardBusRate;
        if (snapshot.hasRegs) {
            this.heardRegs.set(snapshot.chipRegs);
            this.regs = this.heardRegs;
        }
    }
}
