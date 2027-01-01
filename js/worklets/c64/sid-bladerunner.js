// BLADE RUNNER: dieselbe Partitur, aber über Los Angeles im Regen, November 2019.
// Der 6510 spielt das Stück wie immer. Was er dem SID befiehlt, steuert hier aber analoge Synthesizer:
// drei Stimmen mit schwebenden Oszillatoren, Filterkaskade nach Moog und dem langsam aufgehenden
// Blechbläser der CS-80, die Vangelis im Film spielt. Arpeggien werden zu liegenden Akkorden.
// Darunter liegt leise der SID selbst, damit Anschlag, Schlagzeug und Digis erkennbar bleiben, und über
// allem der Raum: Ensemble-Chorus, Bandecho und ein Hall von mehreren Sekunden.

import { AnalogSynthVoice, saturate } from '../lib/analog-synth.js';
import { C64Processor } from '../lib/c64-processor.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SidLight } from '../lib/sid-light.js';
import { SpaceReverb } from '../lib/space-reverb.js';

const TWO_PI = 2 * Math.PI;
const SID_OVERSAMPLING = 2;
const VOICE_PAN = [-0.32, 0.32, 0];
const SYNTH_LEVEL = 0.34;
const SID_LEVEL = 0.5;
const SID_TONE_HZ = 5600;
const DRUM_TONE_HZ = 2300;
const HALL = { size: 1.7, seconds: 6.5, preDelayMs: 42, damping: 3400, lowCut: 95, drift: 1.1 };
const ECHO_LEFT_SECONDS = 0.383, ECHO_RIGHT_SECONDS = 0.511;
const MASTER_GAIN = 1.55;

const onePole = hz => 1 - Math.exp(-TWO_PI * hz / sampleRate);

// Verzögerung mit wandernder Länge, für Chorus und Bandecho
class DelayLine {
    constructor(seconds) {
        this.buffer = new Float32Array(2 ** Math.ceil(Math.log2(seconds * sampleRate + 8)));
        this.mask = this.buffer.length - 1;
        this.index = 0;
    }

    write(value) {
        this.buffer[this.index] = value;
        this.index = (this.index + 1) & this.mask;
    }

    read(samples) {
        const position = this.index - samples + this.buffer.length;
        const at = position | 0;
        const first = this.buffer[at & this.mask];
        return first + (this.buffer[(at + 1) & this.mask] - first) * (position - at);
    }
}

class SidBladeRunnerProcessor extends C64Processor {
    constructor(options) {
        super(options);
        this.decimator = new HalfBandDecimator();
        this.hall = new SpaceReverb(sampleRate, HALL);
        this.chorusLeft = new DelayLine(0.05);
        this.chorusRight = new DelayLine(0.05);
        this.echoLeft = new DelayLine(0.6);
        this.echoRight = new DelayLine(0.6);
        this.sidToneCoef = onePole(SID_TONE_HZ);
        this.drumToneCoef = onePole(DRUM_TONE_HZ);
        this.echoToneCoef = onePole(2100);
        this.echoLowCoef = onePole(160);
        this.lowCutCoef = onePole(18);
        this.volumeCoef = onePole(6);
        this.startSound();
    }

    createChip(model, clockHz) { return new SidLight(model, clockHz); }

    startSound() {
        const rate = sampleRate * SID_OVERSAMPLING;
        this.sid.setRate(rate);
        this.sid.settleOutput();
        this.decimator.reset();
        this.cyclesPerStep = this.machine.clockHz / rate;
        this.cyclePosition = 0;
        this.synths = [0, 1, 2].map(index => new AnalogSynthVoice(sampleRate, index));
        this.inputs = this.synths.map(() => ({
            hz: 0, level: 0, gate: false, saw: false, pulse: false, triangle: false, noise: false, width: 0.5, cutoff: 1, isFiltered: false
        }));
        this.hall.clear();
        for (const line of [this.chorusLeft, this.chorusRight, this.echoLeft, this.echoRight]) line.buffer.fill(0);
        this.lfo = this.slowLfo = 0;
        this.sidTone = this.drumTone = 0;
        this.echoLowLeft = this.echoLowRight = this.echoToneLeft = this.echoToneRight = 0;
        this.offsetLeft = this.offsetRight = 0;
        this.volume = 1;
        this.controlCount = 0;
    }

    // Was der SID gerade spielen soll, in der Sprache der Synthesizer
    readVoices() {
        const { sid, inputs } = this;
        const toHz = this.machine.clockHz / 0x1000000;
        const routing = sid.regs[23], mode = sid.regs[24];
        const cutoff = Math.min(1, Math.max(0, Math.log2(Math.max(200, this.filterHz) / 200) / 6));
        for (let v = 0; v < 3; v++) {
            const voice = sid.voices[v], input = inputs[v];
            const isFiltered = (routing & (1 << v)) !== 0;
            const isMuted = v === 2 && (mode & 0x80) !== 0 && !isFiltered;
            input.hz = voice.freq * toHz;
            input.level = isMuted || (voice.ctrl & 8) ? 0 : voice.envelope_counter / 255;
            input.gate = voice.gate;
            input.triangle = (voice.wave & 1) !== 0;
            input.saw = (voice.wave & 2) !== 0;
            input.pulse = (voice.wave & 4) !== 0;
            input.noise = (voice.wave & 8) !== 0;
            input.width = voice.pw / 4095;
            input.cutoff = cutoff;
            input.isFiltered = isFiltered;
        }
    }

    renderStep() {
        this.cyclePosition += this.cyclesPerStep;
        for (; this.cyclePosition >= 1; this.cyclePosition--) this.machine.clock();
        return this.sid.render(this.cyclePosition);
    }

    renderSample() {
        const first = this.renderStep();
        const chip = this.decimator.process(first, this.renderStep());
        if (this.controlCount-- <= 0) {
            this.controlCount = 15;
            this.filterHz = this.sid.activeCutoff;
            this.readVoices();
        }
        this.volume += this.volumeCoef * ((this.sid.regs[24] & 15) / 15 - this.volume);

        let left = 0, right = 0, drums = 0;
        for (let v = 0; v < 3; v++) {
            const synth = this.synths[v];
            synth.process(this.inputs[v]);
            left += synth.left * (1 - VOICE_PAN[v]);
            right += synth.right * (1 + VOICE_PAN[v]);
            if (this.inputs[v].noise) drums = 1;
        }
        const level = SYNTH_LEVEL * this.volume;
        left *= level;
        right *= level;

        // Der SID dahinter, weich wie durch eine Wand
        this.sidTone += this.sidToneCoef * (chip - this.sidTone);
        this.drumTone += this.drumToneCoef * (this.sidTone - this.drumTone);
        const ghost = (this.sidTone * (1 - 0.4 * drums) + this.drumTone * 0.4 * drums) * SID_LEVEL;

        // Ensemble: zwei gegenläufig wandernde Abgriffe
        this.lfo += 0.57 / sampleRate;
        if (this.lfo >= 1) this.lfo -= 1;
        this.slowLfo += 0.083 / sampleRate;
        if (this.slowLfo >= 1) this.slowLfo -= 1;
        const sweep = Math.sin(TWO_PI * this.lfo), slow = Math.sin(TWO_PI * this.slowLfo);
        this.chorusLeft.write(left + ghost * 0.5);
        this.chorusRight.write(right + ghost * 0.5);
        const wetLeft = this.chorusRight.read((0.0094 + 0.0021 * sweep) * sampleRate);
        const wetRight = this.chorusLeft.read((0.0113 - 0.0023 * sweep) * sampleRate);
        left = left * 0.8 + wetLeft * 0.55 + ghost;
        right = right * 0.8 + wetRight * 0.55 + ghost;

        // Bandecho: über Kreuz, mit Gleichlaufschwankung, jede Wiederholung dumpfer
        const wow = 1 + 0.0011 * slow + 0.0003 * sweep;
        const echoLeft = this.echoLeft.read(ECHO_LEFT_SECONDS * wow * sampleRate);
        const echoRight = this.echoRight.read(ECHO_RIGHT_SECONDS * wow * sampleRate);
        this.echoToneLeft += this.echoToneCoef * (echoLeft - this.echoToneLeft);
        this.echoToneRight += this.echoToneCoef * (echoRight - this.echoToneRight);
        this.echoLowLeft += this.echoLowCoef * (this.echoToneLeft - this.echoLowLeft);
        this.echoLowRight += this.echoLowCoef * (this.echoToneRight - this.echoLowRight);
        const repeatLeft = this.echoToneLeft - this.echoLowLeft, repeatRight = this.echoToneRight - this.echoLowRight;
        this.echoLeft.write(saturate(left + repeatRight * 0.46));
        this.echoRight.write(saturate(right * 0.6 + repeatLeft * 0.46));

        this.hall.process(left + repeatLeft * 0.7, right + repeatRight * 0.7);
        left += repeatLeft * 0.3 + this.hall.left * 0.52;
        right += repeatRight * 0.3 + this.hall.right * 0.52;

        this.offsetLeft += this.lowCutCoef * (left - this.offsetLeft);
        this.offsetRight += this.lowCutCoef * (right - this.offsetRight);
        // Die Summe läuft durch eine Bandmaschine: leise unverändert, laut rund.
        this.left = saturate((left - this.offsetLeft) * MASTER_GAIN);
        this.right = saturate((right - this.offsetRight) * MASTER_GAIN);
    }
}

registerProcessor('sid-bladerunner-processor', SidBladeRunnerProcessor);
