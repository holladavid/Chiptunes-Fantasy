// CHIPTUNES FANTASY STUDIO: der SID, wie er auf einer guten Aufnahme klingt.
// Oszillatoren, Hüllkurven, kombinierte Wellenformen und Filter sind dieselben wie im Exact-Kern, 6581 oder
// 8580 nach dem Kopf der Datei. Dazu kommt das Studio: vierfache Abtastrate, Stimmen mit einem Platz im
// Stereobild, ein Bass, der in der Mitte bleibt, offene Höhen, ein kleiner Raum und ein sanfter Begrenzer.

import { C64Processor, limitSoftly } from '../lib/c64-processor.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { SidStudio } from '../lib/sid-studio.js';
import { SpaceReverb } from '../lib/space-reverb.js';

const TWO_PI = 2 * Math.PI;
const OVERSAMPLING = 4;
const OUTPUT_GAIN = 1.5;
const LIMIT_KNEE = 0.8; // früher Beginn, dafür runde Kuppen statt harter Kanten bei lauten Trommeln
const LOW_CUT_HZ = 16;        // hält Gleichspannung und Rumpeln von den Lautsprechern fern
const MONO_BELOW_HZ = 170;    // darunter laufen beide Kanäle zusammen
const BASS_HZ = 95;
const BASS_GAIN = 0.26;       // gut +2 dB
const ROOM = { size: 0.42, seconds: 0.9, preDelayMs: 11, damping: 5200, lowCut: 260, drift: 0.12 };
const ROOM_LEVEL = 0.17;

const onePole = hz => 1 - Math.exp(-TWO_PI * hz / sampleRate);

class SidFantasyProcessor extends C64Processor {
    constructor(options) {
        super(options);
        // Je Kanal zwei Halbierungen: 192 → 96 → 48 kHz
        this.decimators = Array.from({ length: 4 }, () => new HalfBandDecimator());
        this.room = new SpaceReverb(sampleRate, ROOM);
        this.lowCutCoef = onePole(LOW_CUT_HZ);
        this.monoCoef = onePole(MONO_BELOW_HZ);
        this.bassCoef = onePole(BASS_HZ);
        this.startSound();
    }

    createChip(model, clockHz) { return new SidStudio(model, clockHz); }

    startSound() {
        const rate = sampleRate * OVERSAMPLING;
        this.sid.setRate(rate);
        this.cyclesPerStep = this.machine.clockHz / rate;
        this.cyclePosition = 0;
        for (const decimator of this.decimators) decimator.reset();
        this.room.clear();
        this.sideLow = this.bass = 0;
        // Die Koppelkondensatoren sind schon geladen: Ruhepegel des Chips übernehmen.
        for (let i = 0; i < 400; i++) {
            this.sid.cycles = 5;
            this.sid.renderStereo();
        }
        this.restLeft = this.sid.left;
        this.restRight = this.sid.right;
        this.offsetLeft = this.offsetRight = 0;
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

        this.offsetLeft += this.lowCutCoef * (left - this.offsetLeft);
        this.offsetRight += this.lowCutCoef * (right - this.offsetRight);
        left -= this.offsetLeft;
        right -= this.offsetRight;

        // Mitte und Seite: Der Bass bekommt etwas Fülle und bleibt in der Mitte.
        const middle = (left + right) * 0.5, side = (left - right) * 0.5;
        this.bass += this.bassCoef * (middle - this.bass);
        this.sideLow += this.monoCoef * (side - this.sideLow);
        const warm = middle + this.bass * BASS_GAIN, wide = side - this.sideLow;
        left = warm + wide;
        right = warm - wide;

        this.room.process(left, right);
        this.left = limitSoftly((left + this.room.left * ROOM_LEVEL) * OUTPUT_GAIN, LIMIT_KNEE);
        this.right = limitSoftly((right + this.room.right * ROOM_LEVEL) * OUTPUT_GAIN, LIMIT_KNEE);
    }
}

registerProcessor('sid-fantasy-processor', SidFantasyProcessor);
