// BLADE RUNNER: dieselbe Partitur, aber über Los Angeles im Regen, November 2019.
// Der 6510 spielt das Stück wie immer. Was er dem SID befiehlt, steuert hier aber analoge Synthesizer:
// drei Stimmen mit schwebenden Oszillatoren, Filterkaskade nach Moog und dem langsam aufgehenden
// Blechbläser der CS-80, die Vangelis im Film spielt. Arpeggien werden zu liegenden Akkorden.
// Darunter liegt leise der SID selbst, damit Anschlag, Schlagzeug und Digis erkennbar bleiben, und über
// allem der Raum: Ensemble-Chorus, Bandecho und ein Hall von mehreren Sekunden.

import { AnalogSynthVoice } from '../lib/analog-synth.js';
import { C64Processor } from '../lib/c64-processor.js';
import { FilmSpace } from '../lib/film-space.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SidLight } from '../lib/sid-light.js';

const TWO_PI = 2 * Math.PI;
const SID_OVERSAMPLING = 2;
const VOICE_PAN = [-0.32, 0.32, 0];
const SYNTH_LEVEL = 0.34;
const SID_LEVEL = 0.5;
const SID_TONE_HZ = 5600;
const DRUM_TONE_HZ = 2300;

const onePole = hz => 1 - Math.exp(-TWO_PI * hz / sampleRate);

class SidBladeRunnerProcessor extends C64Processor {
    constructor(options) {
        super(options);
        this.decimator = new HalfBandDecimator();
        this.space = new FilmSpace(sampleRate);
        this.sidToneCoef = onePole(SID_TONE_HZ);
        this.drumToneCoef = onePole(DRUM_TONE_HZ);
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
        this.space.reset();
        this.sidTone = this.drumTone = 0;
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

        this.space.process(left, right, ghost);
        this.left = this.space.left;
        this.right = this.space.right;
    }
}

registerProcessor('sid-bladerunner-processor', SidBladeRunnerProcessor);
