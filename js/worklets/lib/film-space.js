// Der Raum der Blade-Runner-Kerne: Ensemble-Chorus, Bandecho und ein Hall von mehreren Sekunden.

import { saturate } from './analog-synth.js';
import { SpaceReverb } from './space-reverb.js';

const TWO_PI = 2 * Math.PI;
const HALL = { size: 1.7, seconds: 6.5, preDelayMs: 42, damping: 3400, lowCut: 95, drift: 1.1 };
const ECHO_LEFT_SECONDS = 0.383, ECHO_RIGHT_SECONDS = 0.511;
const MASTER_GAIN = 1.55;

// Verzögerung mit wandernder Länge, für Chorus und Bandecho
class DelayLine {
    constructor(samples) {
        this.buffer = new Float32Array(2 ** Math.ceil(Math.log2(samples + 8)));
        this.mask = this.buffer.length - 1;
        this.index = 0;
    }

    clear() {
        this.buffer.fill(0);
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

export class FilmSpace {
    constructor(rate) {
        const onePole = hz => 1 - Math.exp(-TWO_PI * hz / rate);
        this.rate = rate;
        this.hall = new SpaceReverb(rate, HALL);
        this.chorusLeft = new DelayLine(0.05 * rate);
        this.chorusRight = new DelayLine(0.05 * rate);
        this.echoLeft = new DelayLine(0.6 * rate);
        this.echoRight = new DelayLine(0.6 * rate);
        this.echoToneCoef = onePole(2100);
        this.echoLowCoef = onePole(160);
        this.lowCutCoef = onePole(18);
        this.reset();
    }

    reset() {
        this.hall.clear();
        for (const line of [this.chorusLeft, this.chorusRight, this.echoLeft, this.echoRight]) line.clear();
        this.lfo = this.slowLfo = 0;
        this.echoLowLeft = this.echoLowRight = this.echoToneLeft = this.echoToneRight = 0;
        this.offsetLeft = this.offsetRight = 0;
        this.left = this.right = 0;
    }

    // left, right: die Synthesizer; chip: der Klang des Rechners, der leise darunter liegt
    process(left, right, chip) {
        const { rate } = this;
        // Ensemble: zwei gegenläufig wandernde Abgriffe
        this.lfo += 0.57 / rate;
        if (this.lfo >= 1) this.lfo -= 1;
        this.slowLfo += 0.083 / rate;
        if (this.slowLfo >= 1) this.slowLfo -= 1;
        const sweep = Math.sin(TWO_PI * this.lfo), slow = Math.sin(TWO_PI * this.slowLfo);
        this.chorusLeft.write(left + chip * 0.5);
        this.chorusRight.write(right + chip * 0.5);
        const wetLeft = this.chorusRight.read((0.0094 + 0.0021 * sweep) * rate);
        const wetRight = this.chorusLeft.read((0.0113 - 0.0023 * sweep) * rate);
        left = left * 0.8 + wetLeft * 0.55 + chip;
        right = right * 0.8 + wetRight * 0.55 + chip;

        // Bandecho: über Kreuz, mit Gleichlaufschwankung, jede Wiederholung dumpfer
        const wow = 1 + 0.0011 * slow + 0.0003 * sweep;
        const echoLeft = this.echoLeft.read(ECHO_LEFT_SECONDS * wow * rate);
        const echoRight = this.echoRight.read(ECHO_RIGHT_SECONDS * wow * rate);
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
