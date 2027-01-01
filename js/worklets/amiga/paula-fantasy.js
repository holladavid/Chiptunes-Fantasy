// CHIPTUNES FANTASY STUDIO: dieselben Noten und dieselben Samples, aber aufgenommen wie im Studio.
//
// Paula hält jeden Wert, bis der nächste kommt. Das macht die Töne hell, aber auch kratzig. Hier laufen die
// Werte auf einer Kurve ineinander, und nur ein Teil der alten Treppe bleibt als Glanz übrig. Die vier Kanäle
// stehen nicht mehr ganz außen, sondern nebeneinander auf der Bühne. XM-Stücke bekommen dieselbe Kurve.

import { AmigaProcessor, BLOCK_FRAMES } from '../lib/amiga-processor.js';
import { PAL_PAULA_CLOCK } from '../lib/amiga-timing.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SampleVoice } from '../lib/sample-voice.js';
import { StepMixer } from '../lib/step-mixer.js';
import { StudioBus } from '../lib/studio-bus.js';

const OVERSAMPLING = 2;
const PAULA_GAIN = 0.42;
const SOFTWARE_GAIN = 0.38;
const LEVEL = 1 / (128 * 64);
const STEPS = 4;                     // Zwischenwerte je Sample
const SPARKLE = 0.35;                // Anteil der Treppe
const LONGEST_CURVE_CLOCKS = 1600;   // noch tiefere Töne bekommen kürzere Übergänge
const VOLUME_CLOCKS = 0.0006 * PAL_PAULA_CLOCK;
const ATTACK_SECONDS = 0.001;       // XM-Anschläge: FastTracker II nahm fünf Millisekunden, das kostet Trommeln den Biss
const PAN = [-0.7, 0.7, 0.42, -0.42]; // wie in Paula: 0 und 3 links, 1 und 2 rechts

// Gewichte der Kurve (Catmull-Rom) durch die letzten vier Samples, für jeden Zwischenwert
const CURVE = Array.from({ length: STEPS }, (_, step) => {
    const t = step / STEPS;
    const weights = [
        ((-t + 2) * t - 1) * t / 2,
        ((3 * t - 5) * t * t + 2) / 2,
        ((-3 * t + 4) * t + 1) * t / 2,
        (t - 1) * t * t / 2
    ];
    return weights.map((weight, i) => weight * (1 - SPARKLE) + (i === 1 ? SPARKLE : 0));
});

class StudioVoice {
    constructor(pan) {
        const angle = (pan + 1) * Math.PI / 4;
        this.panLeft = Math.cos(angle) * Math.SQRT2;
        this.panRight = Math.sin(angle) * Math.SQRT2;
        this.reset();
    }

    reset() {
        this.a = this.b = this.c = this.d = 0;
        this.volume = 0;
        this.level = 0;
    }
}

class PaulaFantasyProcessor extends AmigaProcessor {
    constructor(options) {
        super(options, false);
        const lead = Math.ceil(LONGEST_CURVE_CLOCKS / PAL_PAULA_CLOCK * sampleRate * OVERSAMPLING) + 1;
        this.mixLeft = new StepMixer(BLOCK_FRAMES * OVERSAMPLING, lead);
        this.mixRight = new StepMixer(BLOCK_FRAMES * OVERSAMPLING, lead);
        this.decimators = [new HalfBandDecimator(), new HalfBandDecimator()];
        this.bus = new StudioBus(sampleRate, 1);
        this.stepsPerClock = sampleRate * OVERSAMPLING / PAL_PAULA_CLOCK;
        this.studioVoices = PAN.map(pan => new StudioVoice(pan));
        this.softLeft = new Float64Array(BLOCK_FRAMES * OVERSAMPLING);
        this.softRight = new Float64Array(BLOCK_FRAMES * OVERSAMPLING);
    }

    resetSound() {
        this.mixLeft.reset();
        this.mixRight.reset();
        for (const decimator of this.decimators) decimator.reset();
        for (const voice of this.studioVoices) voice.reset();
        this.softLeft.fill(0);
        this.softRight.fill(0);
        this.bus.reset();
    }

    createPaulaOutput() {
        return {
            playSample: channel => this.drawCurve(channel, channel.sample),
            changeVolume() {},
            // Der verstummte Kanal gleitet auf null, statt auf seinem letzten Wert stehen zu bleiben.
            rest: channel => { for (let i = 0; i < 3; i++) this.drawCurve(channel, 0); }
        };
    }

    // Ein neues Sample ist da: die Strecke zwischen den beiden vorletzten zeichnen.
    drawCurve({ index, clock, period, volume }, sample) {
        const voice = this.studioVoices[index];
        voice.a = voice.b;
        voice.b = voice.c;
        voice.c = voice.d;
        voice.d = sample;
        const spacing = Math.min(period, LONGEST_CURVE_CLOCKS) / STEPS;
        const follow = spacing / (spacing + VOLUME_CLOCKS);
        for (let step = 0; step < STEPS; step++) {
            const [a, b, c, d] = CURVE[step];
            voice.volume += follow * (volume - voice.volume);
            const level = (a * voice.a + b * voice.b + c * voice.c + d * voice.d) * voice.volume * LEVEL;
            const change = level - voice.level;
            if (change === 0) continue;
            voice.level = level;
            const position = (clock + step * spacing - this.blockClock) * this.stepsPerClock;
            this.mixLeft.add(position, change * voice.panLeft);
            this.mixRight.add(position, change * voice.panRight);
        }
        this.chipView.traceChannel(index, voice.level);
    }

    renderPaula(frames) {
        this.mixLeft.finish(frames * OVERSAMPLING);
        this.mixRight.finish(frames * OVERSAMPLING);
        this.finish(this.mixLeft.output, this.mixRight.output, PAULA_GAIN, frames);
    }

    createVoices(count) {
        return Array.from({ length: count }, () => new SampleVoice(sampleRate * OVERSAMPLING, true, ATTACK_SECONDS));
    }

    renderVoices(voices, at, count) {
        for (const voice of voices) voice.mixInto(this.softLeft, this.softRight, at * OVERSAMPLING, count * OVERSAMPLING);
    }

    finishVoices(frames) {
        this.finish(this.softLeft, this.softRight, SOFTWARE_GAIN, frames);
        this.softLeft.fill(0);
        this.softRight.fill(0);
        for (let c = 0; c < 4 && c < this.voices.length; c++) this.chipView.traceChannel(c, this.voices[c].isActive ? this.voices[c].volume : 0);
    }

    finish(mixLeft, mixRight, gain, frames) {
        const [left, right] = this.decimators;
        const { bus } = this;
        for (let i = 0; i < frames; i++) {
            this.chipView.traceOutputs(mixLeft[i * 2], mixRight[i * 2]);
            bus.process(left.process(mixLeft[i * 2], mixLeft[i * 2 + 1]) * gain, right.process(mixRight[i * 2], mixRight[i * 2 + 1]) * gain);
            this.left[i] = bus.left;
            this.right[i] = bus.right;
        }
    }
}

registerProcessor('paula-fantasy-processor', PaulaFantasyProcessor);
