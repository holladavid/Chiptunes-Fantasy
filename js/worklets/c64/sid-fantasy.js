// CHIPTUNES FANTASY STUDIO: der SID, wie er auf einer guten Aufnahme klingt.
// Oszillatoren, Hüllkurven, kombinierte Wellenformen und Filter sind dieselben wie im Exact-Kern, 6581 oder
// 8580 nach dem Kopf der Datei. Dazu kommt das Studio: vierfache Abtastrate, Stimmen mit einem Platz im
// Stereobild, ein Bass, der in der Mitte bleibt, offene Höhen, ein kleiner Raum und ein sanfter Begrenzer.

import { C64Processor } from '../lib/c64-processor.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SidStudio } from '../lib/sid-studio.js';
import { StudioBus } from '../lib/studio-bus.js';

const OVERSAMPLING = 4;
const OUTPUT_GAIN = 1.5;

class SidFantasyProcessor extends C64Processor {
    constructor(options) {
        super(options);
        // Je Kanal zwei Halbierungen: 192 → 96 → 48 kHz
        this.decimators = Array.from({ length: 4 }, () => new HalfBandDecimator());
        this.bus = new StudioBus(sampleRate, OUTPUT_GAIN);
        this.startSound();
    }

    createChip(model, clockHz) { return new SidStudio(model, clockHz); }

    startSound() {
        const rate = sampleRate * OVERSAMPLING;
        this.sid.setRate(rate);
        this.cyclesPerStep = this.machine.clockHz / rate;
        this.cyclePosition = 0;
        for (const decimator of this.decimators) decimator.reset();
        this.bus.reset();
        // Die Koppelkondensatoren sind schon geladen: Ruhepegel des Chips übernehmen.
        for (let i = 0; i < 400; i++) {
            this.sid.cycles = 5;
            this.sid.renderStereo();
        }
        this.restLeft = this.sid.left;
        this.restRight = this.sid.right;
    }

    renderStep() {
        this.cyclePosition += this.cyclesPerStep;
        for (; this.cyclePosition >= 1; this.cyclePosition--) this.machine.clock();
        this.sid.renderStereo(this.cyclePosition);
    }

    renderSample() {
        const { sid, decimators } = this;
        let left = 0, right = 0, earlyLeft = 0, earlyRight = 0;
        for (let pair = 0; pair < OVERSAMPLING / 2; pair++) {
            this.renderStep();
            const firstLeft = sid.left - this.restLeft, firstRight = sid.right - this.restRight;
            this.renderStep();
            left = decimators[0].process(firstLeft, sid.left - this.restLeft);
            right = decimators[1].process(firstRight, sid.right - this.restRight);
            if (pair === 0) {
                earlyLeft = left;
                earlyRight = right;
            }
        }
        left = decimators[2].process(earlyLeft, left);
        right = decimators[3].process(earlyRight, right);

        this.bus.process(left, right);
        this.left = this.bus.left;
        this.right = this.bus.right;
    }
}

registerProcessor('sid-fantasy-processor', SidFantasyProcessor);
