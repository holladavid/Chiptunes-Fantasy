// SID EXACT: 6510, CIA und VIC-II-Takt im Gleichschritt mit dem ganzen SID, ein Takt nach dem anderen.
// Ob ein 6581 oder ein 8580 spielt, steht im Kopf der Datei. Nach dem Chip folgt nur noch die
// Ausgangsstufe des Rechners; hier wird nichts verschönert.

import { C64Processor } from '../lib/c64-processor.js';
import { SIDChip } from '../lib/sid-chip.js';
import { SidResampler } from '../lib/sid-resampler.js';
import { limitSoftly } from '../lib/soft-limit.js';

const OUTPUT_GAIN = 1.6;

class SidExactProcessor extends C64Processor {
    constructor(options) {
        super(options);
        // Ein Resampler je Taktrate, denn die Filterbank zu entwerfen dauert.
        this.resamplers = new Map();
        this.startSound();
    }

    createChip(model, clockHz) { return new SIDChip(model, clockHz); }

    startSound() {
        const clockHz = this.machine.clockHz;
        if (!this.resamplers.has(clockHz)) this.resamplers.set(clockHz, new SidResampler(clockHz / 2, sampleRate));
        this.resampler = this.resamplers.get(clockHz);
        this.resampler.reset();
        this.sid.settleOutput();
    }

    // Je zwei Takte gehen gemittelt an den Resampler. Das halbiert dessen Arbeit und ist nicht zu hören: Um
    // 492 kHz löscht der Mittelwert, und der Tiefpass des Ausgangs liegt dort schon 30 dB tiefer.
    renderSample() {
        const { machine, sid, resampler } = this;
        for (let pairs = resampler.beginSample(); pairs > 0; pairs--) {
            machine.clock();
            const first = sid.outputSample;
            machine.clock();
            resampler.write((first + sid.outputSample) * 0.5);
        }
        this.left = this.right = limitSoftly(resampler.process() * OUTPUT_GAIN);
    }
}

registerProcessor('sid-exact-processor', SidExactProcessor);
