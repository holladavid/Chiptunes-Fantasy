// SID SIMPLE: der sparsame Kern für schwächere Geräte. Der 6510 läuft vollständig, der Klang kommt aus
// sid-light.js mit doppelter Abtastrate statt mit einer Million Takten je Sekunde.

import { C64Processor } from '../lib/c64-processor.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SidLight } from '../lib/sid-light.js';
import { limitSoftly } from '../lib/soft-limit.js';

const OVERSAMPLING = 2;
const OUTPUT_GAIN = 1.6;

class SidSimpleProcessor extends C64Processor {
    constructor(options) {
        super(options);
        this.decimator = new HalfBandDecimator();
        this.cyclePosition = 0;
        this.startSound();
    }

    createChip(model, clockHz) { return new SidLight(model, clockHz); }

    startSound() {
        this.sid.setRate(sampleRate * OVERSAMPLING);
        this.sid.settleOutput();
        this.decimator.reset();
        this.cyclePosition = 0;
        this.cyclesPerStep = this.machine.clockHz / (sampleRate * OVERSAMPLING);
    }

    renderStep() {
        this.cyclePosition += this.cyclesPerStep;
        for (; this.cyclePosition >= 1; this.cyclePosition--) this.machine.clock();
        return this.sid.render(this.cyclePosition);
    }

    renderSample() {
        const first = this.renderStep();
        this.left = this.right = limitSoftly(this.decimator.process(first, this.renderStep()) * OUTPUT_GAIN);
    }
}

registerProcessor('sid-simple-processor', SidSimpleProcessor);
