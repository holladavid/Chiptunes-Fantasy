// Eine Software-Stimme für XM-Stücke: ein Sample in beliebiger Tonhöhe, Lautstärke und Lage im Stereobild.
// Jede Änderung der Lautstärke läuft über mindestens fünf Millisekunden, und ein neuer Anschlag blendet den
// alten Ton aus, statt ihn abzuschneiden. So machte es auch FastTracker II.

const SHORT_RAMP_SECONDS = 0.005;
const BEFORE = 2, AFTER = 4; // zusätzliche Werte um die Daten herum, für die Interpolation

// Sampledaten mit Rand: Am Schleifenende geht es mit dem Schleifenanfang weiter.
export function padSample(data, loopStart, loopLength) {
    const end = loopLength > 0 ? loopStart + loopLength : data.length;
    const padded = new Float32Array(BEFORE + end + AFTER);
    padded.set(data.subarray(0, end), BEFORE);
    padded.fill(data[0] || 0, 0, BEFORE);
    for (let i = 0; i < AFTER && loopLength > 0; i++) padded[BEFORE + end + i] = data[loopStart + i % loopLength];
    return padded;
}

class Playback {
    constructor() {
        this.sample = null;
        this.position = 0;
        this.left = this.right = 0;
    }
}

export class SampleVoice {
    constructor(rate, isCubic, attackSeconds = SHORT_RAMP_SECONDS) {
        this.rate = rate;
        this.isCubic = isCubic;
        this.attackSeconds = attackSeconds;
        this.fadeSteps = Math.round(SHORT_RAMP_SECONDS * rate);
        this.current = new Playback();
        this.fading = new Playback();
        this.reset();
    }

    reset() {
        this.current.sample = this.fading.sample = null;
        this.step = this.fadingStep = 0;
        this.volume = 0;
        this.hz = 0;
        this.targetLeft = this.targetRight = 0;
        this.changeLeft = this.changeRight = 0;
        this.rampLeft = this.fadeLeft = 0;
        this.isStarting = false;
    }

    get isActive() { return this.current.sample !== null; }

    start(sample, offset) {
        this.stop();
        if (offset >= sample.end) return;
        const { current } = this;
        current.sample = sample;
        current.position = offset;
        current.left = current.right = 0;
        this.isStarting = true;
    }

    stop() {
        if (this.current.sample === null) return;
        const old = this.current;
        this.current = this.fading;
        this.fading = old;
        this.fadingStep = this.step;
        this.fadeLeft = this.fadeSteps;
        this.current.sample = null;
    }

    // pan: 0 links, 1 rechts, gleiche Leistung überall. seconds: so lange gleitet die Lautstärke dorthin.
    set(hz, volume, pan, seconds = SHORT_RAMP_SECONDS) {
        this.hz = hz;
        this.volume = volume;
        this.step = hz / this.rate;
        const left = volume * Math.sqrt(1 - pan), right = volume * Math.sqrt(pan);
        if (this.isStarting) {
            this.isStarting = false;
            seconds = this.attackSeconds;
        } else if (left === this.targetLeft && right === this.targetRight && this.rampLeft > 0) {
            return;
        }
        this.targetLeft = left;
        this.targetRight = right;
        const steps = Math.max(1, Math.round(seconds * this.rate));
        this.changeLeft = (left - this.current.left) / steps;
        this.changeRight = (right - this.current.right) / steps;
        this.rampLeft = steps;
    }

    // Wert des Samples an der Stelle; danach einen Schritt weiter
    read(playback, step) {
        const { sample } = playback;
        const { data } = sample;
        const at = (playback.position | 0) + BEFORE;
        const share = playback.position - (playback.position | 0);
        const y1 = data[at], y2 = data[at + 1];
        let value;
        if (this.isCubic) {
            const y0 = data[at - 1], y3 = data[at + 2];
            const c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
            value = ((c3 * share + c2) * share + c1) * share + y1;
        } else {
            value = y1 + (y2 - y1) * share;
        }
        playback.position += step;
        if (sample.loopLength > 0) {
            // Erst einen Wert hinter dem Ende zurückspringen, dann stimmen auch die Nachbarn links davon.
            if (playback.position >= sample.end + 1) playback.position = sample.loopStart + 1 + (playback.position - sample.end - 1) % sample.loopLength;
        } else if (playback.position >= sample.end) {
            playback.sample = null;
        }
        return value;
    }

    // Addiert count Samples ab at in beide Seiten.
    mixInto(left, right, at, count) {
        for (let i = at; i < at + count; i++) {
            const { current, fading } = this;
            if (current.sample !== null) {
                if (this.rampLeft > 0) {
                    current.left += this.changeLeft;
                    current.right += this.changeRight;
                    if (--this.rampLeft === 0) {
                        current.left = this.targetLeft;
                        current.right = this.targetRight;
                    }
                }
                const value = this.read(current, this.step);
                left[i] += value * current.left;
                right[i] += value * current.right;
            }
            if (fading.sample !== null) {
                const value = this.read(fading, this.fadingStep) * this.fadeLeft / this.fadeSteps;
                left[i] += value * fading.left;
                right[i] += value * fading.right;
                if (--this.fadeLeft <= 0) fading.sample = null;
            }
        }
    }
}
