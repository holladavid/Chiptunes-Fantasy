// Registerbild des YM2149 für alle Atari-Kerne: Register, Stimmenpegel, Mini-Oszilloskope und
// Timer-Effekte. Den Aufbau beschreibt js/audio/chip-details.js.

import { YM_DETAIL, YM_EFFECT_KIND, YM_SCOPE_POINTS } from '../../audio/chip-details.js';
import { ChipView } from './chip-view.js';

const VOICES = 3;
const SCOPE_RING = 256;
const SCOPE_POINTS_PER_SECOND = 8000; // das Fenster zeigt damit rund 9 ms
const REGISTERS = 16;

export class YMVisualizer extends ChipView {
    constructor(port) {
        super(port, 2);
        this.peaks = new Float32Array(VOICES);
        this.nodePeak = 0;
        this.traces = Array.from({ length: VOICES }, () => new Float32Array(SCOPE_RING));
        this.traceIndex = 0;
        this.traceStep = Math.max(1, Math.round(sampleRate / SCOPE_POINTS_PER_SECOND));
        this.traceCounter = 0;
    }

    // Einmal je Ausgabesample. Der Pegel einer Rechteckwelle ist in jedem zweiten Moment null;
    // für die Anzeige zählt deshalb der Spitzenwert zwischen zwei Bildern.
    // YMT-Samples können ganz unter der Nulllinie liegen, deshalb zählt der Betrag.
    trace(volA, volB, volC, node) {
        const { peaks } = this;
        if (Math.abs(volA) > peaks[0]) peaks[0] = Math.abs(volA);
        if (Math.abs(volB) > peaks[1]) peaks[1] = Math.abs(volB);
        if (Math.abs(volC) > peaks[2]) peaks[2] = Math.abs(volC);
        if (node > this.nodePeak) this.nodePeak = node;

        if (++this.traceCounter < this.traceStep) return;
        this.traceCounter = 0;
        this.traces[0][this.traceIndex] = volA;
        this.traces[1][this.traceIndex] = volB;
        this.traces[2][this.traceIndex] = volC;
        this.traceIndex = (this.traceIndex + 1) % SCOPE_RING;
    }

    // Eine Stimme trägt höchstens einen Effekt; ein Digidrum verdeckt die SID-Voice darunter.
    setEffect(voice, kind, hz, value) {
        const { details } = this;
        if (voice < 0 || voice >= VOICES || details[YM_DETAIL.EFFECT + voice] === YM_EFFECT_KIND.DIGIDRUM) return;
        details[YM_DETAIL.EFFECT + voice] = kind;
        details[YM_DETAIL.EFFECT_HZ + voice] = hz;
        details[YM_DETAIL.EFFECT_VALUE + voice] = value;
    }

    // left, right: der fertige Ton dieses Audioblocks.
    // effects: Quelle mit describeEffects(visualizer), die für jede Stimme setEffect() ruft.
    // hasPorts: true, wenn R14/R15 aus echten Portzugriffen stammen und nicht aus einer YM-Datei.
    update(left, right, isPlaying, position, value, regs, volA, volB, volC, noiseOutput = 0, envelopeLevel = 0, effects = null, hasPorts = false) {
        if (!this.isDue(left, right, isPlaying, value)) return;

        const { view, details } = this;
        for (let r = 0; r < REGISTERS; r++) view[4 + r] = regs[r];
        view[34] = volA;
        view[35] = volB;
        view[36] = volC;
        view[38] = noiseOutput > 0 ? 1 : 0;
        view[39] = Math.round(Math.max(0, Math.min(1, envelopeLevel)) * 255);

        for (let voice = 0; voice < VOICES; voice++) {
            details[YM_DETAIL.LEVEL + voice] = Math.min(1, this.peaks[voice]);
            details[YM_DETAIL.EFFECT + voice] = YM_EFFECT_KIND.NONE;
            this.copyTrace(voice);
        }
        effects?.describeEffects(this);
        details[YM_DETAIL.NODE_LEVEL] = Math.min(1, this.nodePeak);
        details[YM_DETAIL.HAS_PORTS] = hasPorts ? 1 : 0;
        this.peaks.fill(0);
        this.nodePeak = 0;
        this.post(position);
    }

    // Wie am Oszilloskop: Das Bild beginnt an einer steigenden Flanke und steht dadurch still.
    copyTrace(voice) {
        const trace = this.traces[voice];
        let low = Infinity;
        let high = -Infinity;
        for (const point of trace) {
            if (point < low) low = point;
            if (point > high) high = point;
        }
        const threshold = (low + high) / 2;
        let start = SCOPE_RING - YM_SCOPE_POINTS;
        for (let i = 1; i <= SCOPE_RING - YM_SCOPE_POINTS; i++) {
            const previous = trace[(this.traceIndex + i - 1) % SCOPE_RING];
            if (previous < threshold && trace[(this.traceIndex + i) % SCOPE_RING] >= threshold) {
                start = i;
                break;
            }
        }
        const target = YM_DETAIL.SCOPE + voice * YM_SCOPE_POINTS;
        for (let i = 0; i < YM_SCOPE_POINTS; i++) {
            this.details[target + i] = trace[(this.traceIndex + start + i) % SCOPE_RING];
        }
    }
}
