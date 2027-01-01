// Digitalteil von 6581 und 8580: Register, Oszillatoren, Rauschen, Wellenformwahl und Hüllkurven,
// Takt für Takt. Was danach kommt, ist analog und steht in sid-analog.js.
//
// Das Verhalten ist an OSC3 und ENV3 vermessen und mit libresidfp als fertigem Programm verglichen;
// Quelltext der Referenz steckt hier nicht.

import { COMBINED_WAVES_6581, COMBINED_WAVES_8580 } from './sid-combined.js';
import { clockSidEnvelope, initializeSidEnvelope, RATE_COUNTER_PERIOD, setSidEnvelopeGate, updateSidEnvelopeRate } from './sid-envelope.js';

export const SID_6581 = 'MOS6581';
export const SID_8580 = 'MOS8580';

// Nach dem Einschalten steht in den Zählern jedes zweite Bit auf eins.
const PHASE_START = 0x555555;

const CTRL_GATE = 0x01, CTRL_SYNC = 0x02, CTRL_RING = 0x04, CTRL_TEST = 0x08;
const NOISE_MASK = 0x7FFFFF;
const NOISE_START = 0x7FFFFE;
// Diese acht Stellen des Schieberegisters liegen am Ausgang, von Bit 11 bis Bit 4.
const NOISE_TAPS = [20, 18, 14, 11, 9, 5, 2, 0];
const NOISE_TAP_MASK = NOISE_TAPS.reduce((mask, bit) => mask | (1 << bit), 0);

// Wie lange der Chip sich ohne neue Werte erinnert, in Takten
export const SID_MEMORY = {
    // Ohne Wellenform hält der D/A-Wandler den letzten Wert, dann verblasst er Bit für Bit.
    // Ein gehaltenes TEST-Bit füllt das Schieberegister nach und nach mit Einsen.
    [SID_6581]: { waveHold: 54000, waveFade: 1400, noiseHold: 50000, noiseFade: 15000 },
    [SID_8580]: { waveHold: 800000, waveFade: 50000, noiseHold: 986000, noiseFade: 314300 }
};

// Der Ausgangswert (12 Bit, die unteren vier sind null) zu einem Stand des Schieberegisters
export function noiseOutput(lfsr) {
    return ((lfsr & 0x100000) >> 9) | ((lfsr & 0x040000) >> 8) | ((lfsr & 0x004000) >> 5) | ((lfsr & 0x000800) >> 3) |
        ((lfsr & 0x000200) >> 2) | ((lfsr & 0x000020) << 1) | ((lfsr & 0x000004) << 3) | ((lfsr & 0x000001) << 4);
}

// Gegenrichtung: welche Stellen des Registers ein Ausgangswert auf null zieht
function noiseTaps(output) {
    return ((output & 0x800) << 9) | ((output & 0x400) << 8) | ((output & 0x200) << 5) | ((output & 0x100) << 3) |
        ((output & 0x080) << 2) | ((output & 0x040) >> 1) | ((output & 0x020) >> 3) | ((output & 0x010) >> 4);
}

function createVoice() {
    const voice = {
        freq: 0, pw: 0, ctrl: 0, wave: 0, test: false,
        phase: PHASE_START, msbRisingEdge: false, pulse: 0,
        lfsr: NOISE_START, noiseOut: 0, noiseDelay: 0, noiseFill: 0,
        waveOut12Bit: 0, waveOut8Bit: 0, step: 0, waveAge: 0,
        env8Bit: 0, sustain_level: 0, sustain_input: 0,
        attack_period: RATE_COUNTER_PERIOD[0], decay_period: RATE_COUNTER_PERIOD[0], release_period: RATE_COUNTER_PERIOD[0]
    };
    voice.noiseOut = noiseOutput(voice.lfsr);
    initializeSidEnvelope(voice);
    return voice;
}

export class SidDigital {
    constructor(model = SID_6581) {
        this.regs = new Uint8Array(29);
        this.voices = [createVoice(), createVoice(), createVoice()];
        this.registerWrites = 0; // nur Anzeige
        this.setModel(model);
    }

    setModel(model) {
        this.model = model === SID_8580 ? SID_8580 : SID_6581;
        this.is8580 = this.model === SID_8580;
        this.combined = this.is8580 ? COMBINED_WAVES_8580 : COMBINED_WAVES_6581;
        this.memory = SID_MEMORY[this.model];
    }

    writeVoice(index, offset, value) {
        const voice = this.voices[index];
        switch (offset) {
            case 0: voice.freq = (voice.freq & 0xFF00) | value; break;
            case 1: voice.freq = (voice.freq & 0x00FF) | (value << 8); break;
            case 2: voice.pw = (voice.pw & 0x0F00) | value; break;
            case 3: voice.pw = (voice.pw & 0x00FF) | ((value & 15) << 8); break;
            case 4: this.writeControl(voice, value); break;
            case 5:
                voice.attack_period = RATE_COUNTER_PERIOD[value >> 4];
                voice.decay_period = RATE_COUNTER_PERIOD[value & 15];
                updateSidEnvelopeRate(voice);
                break;
            case 6:
                voice.sustain_input = (value >> 4) * 17;
                voice.release_period = RATE_COUNTER_PERIOD[value & 15];
                updateSidEnvelopeRate(voice);
                break;
        }
    }

    writeControl(voice, value) {
        const before = voice.ctrl;
        voice.ctrl = value;
        voice.wave = value >> 4;
        if ((value ^ before) & CTRL_GATE) setSidEnvelopeGate(voice, (value & CTRL_GATE) !== 0);

        const test = (value & CTRL_TEST) !== 0;
        if (test && !voice.test) {
            voice.phase = 0;
            voice.noiseDelay = 0;
            voice.noiseFill = this.memory.noiseHold;
        } else if (!test && voice.test) {
            // Beim Loslassen schiebt das Register einmal, Bit 0 bekommt das Gegenteil von Bit 17.
            voice.noiseFill = 0;
            this.shiftNoise(voice, (~voice.lfsr >> 17) & 1);
        }
        voice.test = test;
        if (voice.wave === 0 && (before >> 4) !== 0) voice.waveAge = this.memory.waveHold;
    }

    shiftNoise(voice, bit) {
        voice.lfsr = ((voice.lfsr << 1) & NOISE_MASK) | bit;
        voice.noiseOut = noiseOutput(voice.lfsr);
    }

    clockOscillators() {
        const voices = this.voices;
        for (let v = 0; v < 3; v++) {
            const voice = voices[v];
            if (voice.test) {
                voice.msbRisingEdge = false;
                voice.pulse = 0xFFF;
                if (voice.noiseFill !== 0 && --voice.noiseFill === 0) {
                    voice.lfsr = (voice.lfsr | (voice.lfsr << 1) | 1) & NOISE_MASK;
                    voice.noiseOut = noiseOutput(voice.lfsr);
                    if (voice.lfsr !== NOISE_MASK) voice.noiseFill = this.memory.noiseFade;
                }
                continue;
            }
            // Der Pulsvergleich sieht den Zählerstand des vorigen Takts.
            voice.pulse = (voice.phase >> 12) >= voice.pw ? 0xFFF : 0;
            if (voice.noiseDelay !== 0 && --voice.noiseDelay === 0) this.shiftNoise(voice, ((voice.lfsr >> 22) ^ (voice.lfsr >> 17)) & 1);

            const phase = (voice.phase + voice.freq) & 0xFFFFFF;
            const rising = ~voice.phase & phase;
            voice.msbRisingEdge = (rising & 0x800000) !== 0;
            if (rising & 0x080000) voice.noiseDelay = 2;
            voice.phase = phase;
        }
    }

    // Hard Sync wirkt erst auf den nächsten Takt; der laufende zeigt noch den alten Zählerstand.
    synchronize() {
        const voices = this.voices;
        for (let v = 0; v < 3; v++) {
            const voice = voices[v];
            if ((voice.ctrl & CTRL_SYNC) === 0) continue;
            const source = voices[v === 0 ? 2 : v - 1];
            if (!source.msbRisingEdge) continue;
            // Wird die Quelle im selben Takt selbst zurückgesetzt, geht ihr Impuls verloren.
            if ((source.ctrl & CTRL_SYNC) !== 0 && voices[v === 2 ? 0 : v + 1].msbRisingEdge) continue;
            voice.phase = 0;
        }
    }

    waveform(v) {
        const voice = this.voices[v];
        const wave = voice.wave;
        if (wave === 0) {
            if (voice.waveAge !== 0 && --voice.waveAge === 0) {
                voice.waveOut12Bit &= voice.waveOut12Bit >> 1;
                if (voice.waveOut12Bit !== 0) voice.waveAge = this.memory.waveFade;
            }
        } else {
            let step = voice.phase >> 12;
            // Ringmodulation kippt das oberste Bit des Dreiecks, solange keine Säge mitläuft.
            if ((voice.ctrl & CTRL_RING) !== 0 && (wave & 2) === 0) step ^= ~(this.voices[v === 0 ? 2 : v - 1].phase >> 12) & 0x800;
            // Dreieck und Säge kommen beim 8580 einen Takt später heraus.
            if (this.is8580) {
                const late = voice.step;
                voice.step = step;
                step = late;
            }
            let out;
            switch (wave & 7) {
                case 0: out = 0xFFF; break;
                case 1: out = ((step & 0x800 ? ~step : step) << 1) & 0xFFF; break;
                case 2: out = step; break;
                case 4: out = voice.pulse; break;
                case 3: out = this.combined[3][step]; break;
                default: out = this.combined[wave & 7][step] & voice.pulse;
            }
            if (wave & 8) {
                out &= voice.noiseOut;
                if (wave & 7) {
                    // Der Puls zieht dabei am stärksten: Übrig bleibt nur, was lange Einserketten hat.
                    if (wave === 12) out &= (out << 1) & (out << 2);
                    // Zusammen mit anderen Wellenformen schreibt der Ausgang Nullen ins Schieberegister zurück.
                    voice.lfsr &= ~NOISE_TAP_MASK | noiseTaps(out);
                    voice.noiseOut = noiseOutput(voice.lfsr);
                }
            }
            // Beim 6581 zieht eine Kombination mit Säge auch das oberste Bit des Zählers herunter.
            if (!this.is8580 && (wave & 2) !== 0 && (wave & 0xD) !== 0 && (out & 0x800) === 0) voice.phase &= 0x7FFFFF;
            voice.waveOut12Bit = out;
        }
        voice.waveOut8Bit = voice.waveOut12Bit >> 4;
        return voice.waveOut12Bit;
    }

    clockEnvelopes() {
        for (let v = 0; v < 3; v++) {
            const voice = this.voices[v];
            clockSidEnvelope(voice);
            voice.env8Bit = voice.envelope_counter;
        }
    }

    clockDigital() {
        this.clockEnvelopes();
        this.clockOscillators();
        this.waveform(0);
        this.waveform(1);
        this.waveform(2);
        this.synchronize();
    }
}
