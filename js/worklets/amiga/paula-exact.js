// PAULA EXACT: der Amiga 500. Jeder Sprung der vier 8-Bit-Wandler kommt auf den Takt genau und ohne Aliasing
// in den Mischer, Kanal 0 und 3 links, 1 und 2 rechts. Danach folgt der Ausgang des Rechners aus
// a500-output.js. XM-Stücke klingen wie FastTracker II auf einem PC: 16 Bit, lineare Interpolation.

import { A500Output } from '../lib/a500-output.js';
import { AmigaProcessor, BLOCK_FRAMES } from '../lib/amiga-processor.js';
import { PAL_PAULA_CLOCK } from '../lib/amiga-timing.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SampleVoice } from '../lib/sample-voice.js';
import { limitSoftly } from '../lib/soft-limit.js';
import { StepMixer } from '../lib/step-mixer.js';

const OVERSAMPLING = 2;
const PAULA_GAIN = 0.5; // zwei volle Kanäle je Seite passen damit gerade noch
const SOFTWARE_GAIN = 0.35;
const LEVEL = 1 / (128 * 64);

class Side {
    constructor() {
        this.mixer = new StepMixer(BLOCK_FRAMES * OVERSAMPLING);
        this.analog = new A500Output(sampleRate * OVERSAMPLING);
        this.decimator = new HalfBandDecimator();
    }

    reset() {
        this.mixer.reset();
        this.analog.reset();
        this.decimator.reset();
    }
}

class PaulaExactProcessor extends AmigaProcessor {
    constructor(options) {
        super(options, true);
        this.sides = [new Side(), new Side()];
        this.levels = new Float64Array(4);
        this.stepsPerClock = sampleRate * OVERSAMPLING / PAL_PAULA_CLOCK;
    }

    resetSound() {
        for (const side of this.sides) side.reset();
        this.levels.fill(0);
        this.left.fill(0);
        this.right.fill(0);
    }

    createPaulaOutput() {
        const change = channel => this.changeLevel(channel);
        return { playSample: change, changeVolume: change, rest() {} };
    }

    changeLevel({ index, clock, sample, volume }) {
        const level = sample * volume * LEVEL;
        const change = level - this.levels[index];
        if (change === 0) return;
        this.levels[index] = level;
        this.chipView.traceChannel(index, level);
        const side = index === 0 || index === 3 ? 0 : 1;
        this.sides[side].mixer.add((clock - this.blockClock) * this.stepsPerClock, change);
    }

    renderPaula(frames) {
        const isLedOn = this.isFilterOn;
        const [left, right] = this.sides;
        left.mixer.finish(frames * OVERSAMPLING);
        right.mixer.finish(frames * OVERSAMPLING);
        for (let i = 0; i < frames; i++) this.chipView.traceOutputs(left.mixer.output[i * 2], right.mixer.output[i * 2]);
        this.renderSide(left, this.left, frames, isLedOn);
        this.renderSide(right, this.right, frames, isLedOn);
    }

    renderSide({ mixer, analog, decimator }, target, frames, isLedOn) {
        const { output } = mixer;
        for (let i = 0; i < frames; i++) {
            const first = analog.process(output[i * 2], isLedOn);
            target[i] = limitSoftly(decimator.process(first, analog.process(output[i * 2 + 1], isLedOn)) * PAULA_GAIN);
        }
    }

    createVoices(count) {
        return Array.from({ length: count }, () => new SampleVoice(sampleRate, false));
    }

    renderVoices(voices, at, count) {
        this.left.fill(0, at, at + count);
        this.right.fill(0, at, at + count);
        for (const voice of voices) voice.mixInto(this.left, this.right, at, count);
    }

    finishVoices(frames) {
        for (let i = 0; i < frames; i++) {
            this.chipView.traceOutputs(this.left[i], this.right[i]);
            this.left[i] = limitSoftly(this.left[i] * SOFTWARE_GAIN);
            this.right[i] = limitSoftly(this.right[i] * SOFTWARE_GAIN);
        }
        for (let c = 0; c < 4 && c < this.voices.length; c++) this.chipView.traceChannel(c, this.voices[c].isActive ? this.voices[c].volume : 0);
    }
}

registerProcessor('paula-exact-processor', PaulaExactProcessor);
