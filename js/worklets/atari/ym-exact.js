// YM2149 EXACT: der Atari 1040 STF. Der Chip läuft in seinen eigenen Schritten von acht Takten, Schreibzugriffe
// treffen ihn auf den Takt genau. Die drei Ausgänge mischen sich wie auf dem Mainboard, siehe st-output.js.

import { AtariProcessor } from '../lib/atari-processor.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { PolyphaseResampler } from '../lib/polyphase-resampler.js';
import { limitSoftly } from '../lib/soft-limit.js';
import { StOutput } from '../lib/st-output.js';
import { CLOCKS_PER_TICK } from '../lib/ym2149.js';

const OVERSAMPLING = 2;
const OUTPUT_GAIN = 1;
const COUPLING_HZ = 15.6; // die Kondensatoren bis zur Ausgangsbuchse

class YmExactProcessor extends AtariProcessor {
    constructor(options) {
        super(options);
        this.decimator = new HalfBandDecimator();
        this.couplingCoef = 1 - Math.exp(-2 * Math.PI * COUPLING_HZ / sampleRate);
    }

    startSound(clockHz) {
        if (clockHz !== this.soundClock) {
            this.soundClock = clockHz;
            this.output = new StOutput(clockHz);
            this.resampler = new PolyphaseResampler(clockHz / CLOCKS_PER_TICK, sampleRate * OVERSAMPLING, { isPrefilter: true });
        }
        this.output.reset();
        this.resampler.reset();
        this.decimator.reset();
        this.offset = 0;
    }

    hold(levels, clocks) { this.output.hold(levels, clocks); }

    finishStep() { this.resampler.write(this.output.take()); }

    renderHalf() {
        this.runSteps(this.resampler.beginSample());
        return this.resampler.process();
    }

    renderChip(frames) {
        for (let i = 0; i < frames; i++) {
            const first = this.renderHalf();
            this.emit(i, this.decimator.process(first, this.renderHalf()));
            this.trace();
        }
    }

    renderTracker(frames) {
        for (let i = 0; i < frames; i++) {
            const sum = this.player.next();
            this.emit(i, sum);
            this.traceTracker(sum);
        }
    }

    emit(i, value) {
        this.offset += this.couplingCoef * (value - this.offset);
        this.left[i] = this.right[i] = limitSoftly((value - this.offset) * OUTPUT_GAIN);
    }
}

registerProcessor('ym-exact-processor', YmExactProcessor);
