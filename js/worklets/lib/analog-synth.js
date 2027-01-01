// Analoge Synthesizerstimmen: schwebende Oszillatoren, ein Kaskadenfilter nach Moog (24 dB je Oktave) und
// ein Notenhalter, der aus den schnellen Arpeggien der Heimcomputer wieder Akkorde macht.

const TWO_PI = 2 * Math.PI;
const NOTES = 4;
const CONTROL_STEP = 16;            // Samples zwischen zwei Steuerschritten
const SAME_NOTE = 0.6;              // Halbtöne: näher beieinander ist es ein Gleiten, kein neuer Ton
const HOLD_SECONDS = 0.13;          // so lange klingt ein Ton weiter, der im Arpeggio schon einmal wiederkam
const FIRST_HOLD_SECONDS = 0.045;   // beim ersten Mal kürzer: Läufe und Trommeln sind keine Akkorde
const PASSING_SECONDS = 0.05;       // kürzer gespielt und nicht wiedergekommen: nur ein Durchgangston
const DRUM_MEMORY_SECONDS = 0.07;
const A4_HZ = 440;

const semitone = hz => 12 * Math.log2(hz / A4_HZ);

// Rationale Näherung von tanh, begrenzt auf ±1
export function saturate(x) {
    if (x > 3) return 1;
    if (x < -3) return -1;
    const square = x * x;
    return x * (27 + square) / (27 + 9 * square);
}

function blep(phase, step) {
    if (phase < step) {
        const t = phase / step;
        return t + t - t * t - 1;
    }
    if (phase > 1 - step) {
        const t = (phase - 1) / step;
        return t * t + t + t + 1;
    }
    return 0;
}

// Transistorkaskade ohne Verzögerung in der Rückkopplung; der Eingang begrenzt wie die Basisstufe des Originals.
export class MoogLadder {
    constructor() { this.reset(); }

    reset() {
        this.s1 = this.s2 = this.s3 = this.s4 = 0;
        this.gain = 0.1;
        this.resonance = 0;
    }

    // resonance von 0 bis 1, darüber schwingt das Filter selbst
    set(hz, resonance, rate) {
        const g = Math.tan(Math.PI * Math.min(0.45, hz / rate));
        this.gain = g / (1 + g);
        this.resonance = 4 * resonance;
    }

    process(input) {
        const { gain, resonance } = this;
        const rest = 1 - gain, square = gain * gain;
        const held = rest * (square * gain * this.s1 + square * this.s2 + gain * this.s3 + this.s4);
        // Der halbe Ausgleich erhält den Bass, den die Rückkopplung sonst wegnimmt.
        const x = saturate((input * (1 + 0.5 * resonance) - resonance * held) / (1 + resonance * square * square));
        let step = (x - this.s1) * gain;
        let y = step + this.s1;
        this.s1 = y + step;
        step = (y - this.s2) * gain;
        y = step + this.s2;
        this.s2 = y + step;
        step = (y - this.s3) * gain;
        y = step + this.s3;
        this.s3 = y + step;
        step = (y - this.s4) * gain;
        y = step + this.s4;
        this.s4 = y + step;
        return y;
    }
}

class SynthNote {
    constructor(index) {
        this.index = index;
        this.hz = 0;
        this.targetHz = 0;
        this.note = -1000;
        this.level = 0;
        this.target = 0;
        this.age = 1e9;     // Samples, seit der Ton zuletzt gespielt wurde
        this.returns = 0;   // wie oft er nach anderen Tönen wiederkam
        this.played = 0;    // Samples, die er insgesamt klang
        this.release = 0;
        this.phaseA = index * 0.23;
        this.phaseB = index * 0.37 + 0.11;
        this.phaseSub = 0;
        this.drift = index * 1.7;
        this.stepA = this.stepB = this.stepSub = 0;
        this.pan = [-0.25, 0.28, -0.55, 0.6][index];
    }
}

// Eine Stimme des Rechners als Synthesizer. update() bekommt, was der Chip gerade spielt.
export class AnalogSynthVoice {
    constructor(rate, index) {
        this.rate = rate;
        this.index = index;
        this.notes = Array.from({ length: NOTES }, (_, i) => new SynthNote(i));
        this.current = this.notes[0];
        this.filterLeft = new MoogLadder();
        this.filterRight = new MoogLadder();
        this.countdown = 0;
        this.sinceDrum = 1e9;
        this.amplitude = 0;
        this.contour = 0;
        this.contourPeak = false;
        this.wasGated = false;
        this.brightness = 0;
        this.saw = this.pulse = this.soft = 0;
        this.sawTarget = this.pulseTarget = this.softTarget = 0;
        this.width = 0.5;
        this.sub = 0;
        this.left = 0;
        this.right = 0;
        const seconds = t => 1 - Math.exp(-1 / (t * rate));
        this.attack = seconds(0.018);
        this.release = seconds(0.32);
        this.noteAttack = seconds(0.014);
        this.noteRelease = seconds(0.42);
        this.passingRelease = seconds(0.05);
        this.shape = seconds(0.03);
        this.contourRise = 1 - Math.exp(-CONTROL_STEP / (0.07 * rate));
        this.contourFall = 1 - Math.exp(-CONTROL_STEP / (0.9 * rate));
        this.glide = 1 - Math.exp(-CONTROL_STEP / (0.012 * rate));
    }

    // voice: { hz, level 0..1, gate, saw, pulse, triangle, noise, width 0..1, cutoff 0..1, isFiltered }
    update(voice) {
        const elapsed = CONTROL_STEP;
        if (voice.noise) this.sinceDrum = 0; else this.sinceDrum += elapsed;
        const isDrum = this.sinceDrum < DRUM_MEMORY_SECONDS * this.rate;
        const isTonal = !voice.noise && voice.hz > 20 && voice.hz < 5000 && voice.level > 0.004 && (voice.saw || voice.pulse || voice.triangle);

        for (const note of this.notes) note.age += elapsed;
        if (isTonal) this.follow(voice.hz);

        for (const note of this.notes) {
            const holdSamples = (isDrum ? 0.02 : (note.returns > 0 ? HOLD_SECONDS : FIRST_HOLD_SECONDS)) * this.rate;
            if (note.age < CONTROL_STEP * 2) note.played += elapsed;
            note.release = note.returns === 0 && note.played < PASSING_SECONDS * this.rate ? this.passingRelease : this.noteRelease;
            note.target = note.age < CONTROL_STEP * 2 ? 1 : (note.age < holdSamples ? 0.8 : 0);
            if (note.targetHz <= 0) continue;
            note.hz += (note.targetHz - note.hz) * this.glide;
            // Zwei Oszillatoren, die nie ganz zusammen sind: ±5 Cent, langsam wandernd
            note.drift += elapsed * TWO_PI * (0.13 + 0.05 * note.index + 0.03 * this.index) / this.rate;
            const detune = 0.0029 + 0.0011 * Math.sin(note.drift);
            note.stepA = Math.min(0.45, note.hz * (1 + detune) / this.rate);
            note.stepB = Math.min(0.45, note.hz * (1 - detune) / this.rate);
            note.stepSub = Math.min(0.45, note.hz * 0.5 / this.rate);
        }

        this.sawTarget = voice.saw ? 1 : (voice.pulse ? 0.35 : 0.1);
        this.pulseTarget = voice.pulse ? 0.8 : 0;
        this.softTarget = voice.triangle ? 1 : 0.25;
        this.width += (Math.min(0.9, Math.max(0.1, voice.width)) - this.width) * 0.05;

        // Die Filterhüllkurve steigt mit dem Anschlag langsam auf und sinkt noch langsamer: der Blechbläser der CS-80.
        if (voice.gate && !this.wasGated) this.contourPeak = true;
        this.wasGated = voice.gate;
        if (this.contourPeak) {
            this.contour += (1.05 - this.contour) * this.contourRise;
            if (this.contour >= 1) this.contourPeak = false;
        } else {
            this.contour += ((voice.gate ? 0.32 : 0.05) - this.contour) * this.contourFall;
        }
        this.brightness += ((voice.isFiltered ? 0.35 + 1.1 * voice.cutoff : 0.9) - this.brightness) * 0.02;

        const pitch = Math.max(40, this.current.hz || 110);
        const hz = (180 + 1.6 * pitch + (950 + 3 * pitch) * this.contour * (0.35 + 0.65 * voice.level)) * this.brightness;
        this.filterLeft.set(Math.min(9000, hz * 0.96), 0.24, this.rate);
        this.filterRight.set(Math.min(9000, hz * 1.04), 0.24, this.rate);
        this.subTarget = pitch < 130 ? 0.34 : (pitch < 200 ? 0.14 : 0); // nur der Bass bekommt die Oktave darunter
        this.levelTarget = voice.level;
    }

    follow(hz) {
        const note = semitone(hz);
        if (Math.abs(note - this.current.note) < SAME_NOTE && this.current.age < 1e8) {
            this.current.note = note;
            this.current.targetHz = hz;
            this.current.age = 0;
            return;
        }
        let next = null;
        for (const candidate of this.notes) if (candidate.level > 0.02 && Math.abs(note - candidate.note) < SAME_NOTE) next = candidate;
        if (next) {
            next.returns++;
        } else {
            next = this.notes[0];
            for (const candidate of this.notes) if (candidate.level < next.level) next = candidate;
            next.hz = hz;
            next.returns = 0;
            next.played = 0;
        }
        next.note = note;
        next.targetHz = hz;
        next.age = 0;
        this.current = next;
    }

    process(voice) {
        if (--this.countdown < 0) {
            this.countdown = CONTROL_STEP - 1;
            this.update(voice);
        }
        this.amplitude += (this.levelTarget - this.amplitude) * (this.levelTarget > this.amplitude ? this.attack : this.release);
        this.saw += (this.sawTarget - this.saw) * this.shape;
        this.pulse += (this.pulseTarget - this.pulse) * this.shape;
        this.soft += (this.softTarget - this.soft) * this.shape;
        this.sub += (this.subTarget - this.sub) * this.shape;
        if (this.amplitude < 1e-4) {
            this.left = this.right = 0;
            return;
        }

        let left = 0, right = 0, sub = 0;
        for (let i = 0; i < NOTES; i++) {
            const note = this.notes[i];
            note.level += (note.target - note.level) * (note.target > note.level ? this.noteAttack : note.release);
            if (note.level < 1e-4 || note.stepA === 0) continue;
            const { stepA, stepB } = note;
            let a = note.phaseA + stepA;
            if (a >= 1) a -= 1;
            note.phaseA = a;
            let b = note.phaseB + stepB;
            if (b >= 1) b -= 1;
            note.phaseB = b;
            note.phaseSub += note.stepSub;
            if (note.phaseSub >= 1) note.phaseSub -= 1;

            const sawA = 2 * a - 1 - blep(a, stepA), sawB = 2 * b - 1 - blep(b, stepB);
            let other = b + this.width;
            if (other >= 1) other -= 1;
            const pulse = sawB - (2 * other - 1 - blep(other, stepB));
            const triangle = 4 * Math.abs(a - 0.5) - 1;
            const first = sawA * this.saw + triangle * this.soft * 0.8;
            const second = sawB * this.saw + pulse * this.pulse;
            left += (first * (1 - note.pan) + second * (1 + note.pan)) * note.level;
            right += (first * (1 + note.pan) + second * (1 - note.pan)) * note.level;
            if (i === this.current.index) sub += Math.sin(TWO_PI * note.phaseSub) * note.level;
        }
        const bass = sub * this.sub;
        this.left = (this.filterLeft.process(left * 0.28) + bass * 0.5) * this.amplitude;
        this.right = (this.filterRight.process(right * 0.28) + bass * 0.5) * this.amplitude;
    }
}
