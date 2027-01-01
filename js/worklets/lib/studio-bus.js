// Der Ausgang der Studio-Kerne: Bass mit etwas Fülle in der Mitte, ein kleiner Raum und ein sanfter Begrenzer.

import { limitSoftly } from './soft-limit.js';
import { SpaceReverb } from './space-reverb.js';

const TWO_PI = 2 * Math.PI;
const LIMIT_KNEE = 0.8;       // früher Beginn, dafür runde Kuppen statt harter Kanten bei lauten Trommeln
const LOW_CUT_HZ = 16;        // hält Gleichspannung und Rumpeln von den Lautsprechern fern
const MONO_BELOW_HZ = 170;    // darunter laufen beide Kanäle zusammen
const BASS_HZ = 95;
const BASS_GAIN = 0.26;       // gut +2 dB
const ROOM = { size: 0.42, seconds: 0.9, preDelayMs: 11, damping: 5200, lowCut: 260, drift: 0.12 };
const ROOM_LEVEL = 0.17;

export class StudioBus {
    constructor(rate, gain) {
        const onePole = hz => 1 - Math.exp(-TWO_PI * hz / rate);
        this.gain = gain;
        this.room = new SpaceReverb(rate, ROOM);
        this.lowCutCoef = onePole(LOW_CUT_HZ);
        this.monoCoef = onePole(MONO_BELOW_HZ);
        this.bassCoef = onePole(BASS_HZ);
        this.reset();
    }

    reset() {
        this.room.clear();
        this.offsetLeft = this.offsetRight = 0;
        this.sideLow = this.bass = 0;
        this.left = this.right = 0;
    }

    process(left, right) {
        this.offsetLeft += this.lowCutCoef * (left - this.offsetLeft);
        this.offsetRight += this.lowCutCoef * (right - this.offsetRight);
        left -= this.offsetLeft;
        right -= this.offsetRight;

        const middle = (left + right) * 0.5, side = (left - right) * 0.5;
        this.bass += this.bassCoef * (middle - this.bass);
        this.sideLow += this.monoCoef * (side - this.sideLow);
        const warm = middle + this.bass * BASS_GAIN, wide = side - this.sideLow;
        left = warm + wide;
        right = warm - wide;

        this.room.process(left, right);
        this.left = limitSoftly((left + this.room.left * ROOM_LEVEL) * this.gain, LIMIT_KNEE);
        this.right = limitSoftly((right + this.room.right * ROOM_LEVEL) * this.gain, LIMIT_KNEE);
    }
}
