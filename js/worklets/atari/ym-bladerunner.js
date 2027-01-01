// BLADE RUNNER: dieselbe Partitur, aber über Los Angeles im Regen, November 2019.
// Was das Stück dem YM2149 befiehlt, steuert hier analoge Synthesizer: drei Stimmen mit schwebenden
// Oszillatoren, Filterkaskade nach Moog und dem langsam aufgehenden Blechbläser der CS-80. Arpeggien werden zu
// liegenden Akkorden, der Buzzer der Hüllkurve zum Sägezahn. Darunter liegt leise der Chip selbst, damit
// Anschlag, Schlagzeug und Samples erkennbar bleiben, und über allem der Raum aus film-space.js.

import { AnalogSynthVoice } from '../lib/analog-synth.js';
import { AtariProcessor } from '../lib/atari-processor.js';
import { FilmSpace } from '../lib/film-space.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { PolyphaseResampler } from '../lib/polyphase-resampler.js';
import { StOutput } from '../lib/st-output.js';
import { YM_LEVELS } from '../lib/ym-levels.js';
import { CLOCKS_PER_TICK } from '../lib/ym2149.js';

const OVERSAMPLING = 2;
const CONTROL_STEP = 16;
const VOICE_PAN = [-0.32, 0, 0.32];
const SYNTH_LEVEL = 0.27;
const CHIP_LEVEL = 0.45, SAMPLE_LEVEL = 0.8; // Samples kann kein Synthesizer ersetzen, sie treten vor
const CHIP_TONE_HZ = 5600;
const DRUM_TONE_HZ = 2300;
const LOW_CUT_HZ = 30;
const BUZZER_LEVEL = 0.75;
const LOWEST_HZ = 20, HIGHEST_HZ = 5000;    // außerhalb ist es kein Ton, sondern ein Trick
const LEVEL_HOLD_SECONDS = 0.03;            // überbrückt die Pausen einer SID-Stimme
const SETTLED_SECONDS = 0.07;               // so lange lag ein Ton, bevor der nächste als neuer Anschlag zählt

const onePole = hz => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);

// Übersetzt die Register einer Stimme in das, was ein Musiker am Synthesizer täte.
class VoiceReader {
    constructor(index) {
        this.index = index;
        this.input = { hz: 0, level: 0, gate: false, saw: false, pulse: false, triangle: false, noise: false, width: 0.5, cutoff: 1, isFiltered: false };
        this.level = 0;
        this.settled = 0;
        this.sweep = index * 2.1;
        this.holdCoef = Math.exp(-CONTROL_STEP / (LEVEL_HOLD_SECONDS * sampleRate));
    }

    read(chip, clockHz, isBare) {
        const { index, input } = this;
        const { regs } = chip;
        const seconds = CONTROL_STEP / sampleRate;
        const volume = regs[8 + index], shape = regs[13], mixer = regs[7] >> index;
        const hasNoise = (mixer & 8) === 0;
        const toneHz = clockHz / (16 * ((regs[index * 2 + 1] << 8 | regs[index * 2]) || 1));
        const envelopeHz = clockHz / (256 * ((regs[12] << 8 | regs[11]) || 1)) * (shape & 2 ? 0.5 : 1);
        const hasTone = (mixer & 1) === 0 && toneHz < HIGHEST_HZ;
        const isBuzzer = (volume & 16) !== 0 && shape >= 8 && (shape & 1) === 0 && envelopeHz > LOWEST_HZ && envelopeHz < HIGHEST_HZ;

        // Spielt beides zusammen, trägt der tiefere Ton die Note.
        const hz = isBuzzer && (!hasTone || envelopeHz < toneHz) ? envelopeHz : toneHz;
        const loudness = isBare ? 0 : isBuzzer ? BUZZER_LEVEL : YM_LEVELS[volume & 16 ? chip.envelope : 2 * volume + 1] ** 0.7;
        const isStruck = loudness > this.level * 1.35 + 0.01;
        this.level = Math.max(loudness, this.level * this.holdCoef);

        const isNewNote = input.hz > 0 && Math.abs(Math.log2(hz / input.hz)) > 0.05;
        const isBound = isNewNote && this.settled > SETTLED_SECONDS;
        this.settled = isNewNote ? 0 : this.settled + seconds;

        this.sweep += seconds * (1.9 + 0.4 * index);
        input.hz = hz;
        input.level = this.level;
        input.gate = this.level > 0.01 && !isStruck && !isBound;
        input.noise = hasNoise && !hasTone && !isBuzzer && this.level > 0.01;
        input.saw = isBuzzer && (shape & 2) === 0;
        input.triangle = isBuzzer && (shape & 2) !== 0;
        input.pulse = hasTone;
        input.width = 0.5 + 0.22 * Math.sin(this.sweep); // der YM2149 kennt nur gleiche Hälften; hier atmet der Puls
    }
}

class YmBladeRunnerProcessor extends AtariProcessor {
    constructor(options) {
        super(options);
        this.decimator = new HalfBandDecimator();
        this.space = new FilmSpace(sampleRate);
        this.chipToneCoef = onePole(CHIP_TONE_HZ);
        this.drumToneCoef = onePole(DRUM_TONE_HZ);
        this.lowCutCoef = onePole(LOW_CUT_HZ);
        this.toneLevels = new Uint8Array(3);
        this.sampleLevels = new Uint8Array(3);
    }

    startSound(clockHz) {
        if (clockHz !== this.soundClock) {
            this.soundClock = clockHz;
            this.toneOutput = new StOutput(clockHz);
            this.sampleOutput = new StOutput(clockHz);
            this.resampler = new PolyphaseResampler(clockHz / CLOCKS_PER_TICK, sampleRate * OVERSAMPLING, { isPrefilter: true });
        }
        this.toneOutput.reset();
        this.sampleOutput.reset();
        this.resampler.reset();
        this.decimator.reset();
        this.space.reset();
        this.synths = [0, 1, 2].map(index => new AnalogSynthVoice(sampleRate, index));
        this.readers = [0, 1, 2].map(index => new VoiceReader(index));
        this.chipTone = this.drumTone = this.offset = 0;
        this.hasDrums = false;
        this.controlCount = 0;
    }

    hold(levels, clocks) {
        const { isBare, toneLevels, sampleLevels } = this;
        for (let voice = 0; voice < 3; voice++) {
            toneLevels[voice] = isBare[voice] ? 0 : levels[voice];
            sampleLevels[voice] = isBare[voice] ? levels[voice] : 0;
        }
        this.toneOutput.hold(toneLevels, clocks);
        this.sampleOutput.hold(sampleLevels, clocks);
    }

    finishStep() { this.resampler.write(this.toneOutput.take() * CHIP_LEVEL + this.sampleOutput.take() * SAMPLE_LEVEL); }

    renderHalf() {
        this.runSteps(this.resampler.beginSample());
        return this.resampler.process();
    }

    readVoices() {
        this.hasDrums = false;
        for (let voice = 0; voice < 3; voice++) {
            const reader = this.readers[voice];
            reader.read(this.chip, this.soundClock, this.isBare[voice] === 1);
            if (reader.input.noise) this.hasDrums = true;
        }
    }

    renderChip(frames) {
        for (let i = 0; i < frames; i++) {
            const first = this.renderHalf();
            const chip = this.decimator.process(first, this.renderHalf());
            this.trace();
            if (this.controlCount-- <= 0) {
                this.controlCount = CONTROL_STEP - 1;
                this.readVoices();
            }
            let left = 0, right = 0;
            for (let v = 0; v < 3; v++) {
                const synth = this.synths[v];
                synth.process(this.readers[v].input);
                left += synth.left * (1 - VOICE_PAN[v]);
                right += synth.right * (1 + VOICE_PAN[v]);
            }
            this.emit(i, left * SYNTH_LEVEL, right * SYNTH_LEVEL, chip);
        }
    }

    // YMT-Dateien bestehen nur aus Samples. Davon bleibt der Raum.
    renderTracker(frames) {
        for (let i = 0; i < frames; i++) {
            const sum = this.player.next();
            this.traceTracker(sum);
            this.emit(i, 0, 0, sum * SAMPLE_LEVEL);
        }
    }

    // Der Chip klingt weich wie durch eine Wand, Trommeln noch etwas dumpfer.
    emit(i, left, right, chip) {
        this.offset += this.lowCutCoef * (chip - this.offset);
        this.chipTone += this.chipToneCoef * (chip - this.offset - this.chipTone);
        this.drumTone += this.drumToneCoef * (this.chipTone - this.drumTone);
        const ghost = this.hasDrums ? this.chipTone * 0.6 + this.drumTone * 0.4 : this.chipTone;
        this.space.process(left, right, ghost);
        this.left[i] = this.space.left;
        this.right[i] = this.space.right;
    }
}

registerProcessor('ym-bladerunner-processor', YmBladeRunnerProcessor);
