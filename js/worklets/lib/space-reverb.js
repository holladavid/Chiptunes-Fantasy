// Hall aus acht rückgekoppelten Verzögerungen (FDN) mit Householder-Matrix. Jede Leitung verliert ihre
// Höhen schneller als ihre Tiefen, wie ein echter Raum, und einige wandern langsam in der Länge, damit
// kein metallischer Ton stehen bleibt. Eingang und Ausgang sind stereo, ausgegeben wird nur der Hall.

const TWO_PI = 2 * Math.PI;
const LINE_MS = [29.7, 37.1, 41.1, 43.7, 53.3, 61.3, 67.9, 79.1]; // teilerfremd genug, größte Länge bei size = 1
const DIFFUSER_MS = [4.7, 3.6, 12.7, 9.3];

class Diffuser {
    constructor(length) {
        this.buffer = new Float32Array(length);
        this.index = 0;
    }

    process(input) {
        const delayed = this.buffer[this.index];
        const value = input - 0.6 * delayed;
        this.buffer[this.index] = value;
        if (++this.index === this.buffer.length) this.index = 0;
        return delayed + 0.6 * value;
    }
}

export class SpaceReverb {
    // size: Länge der Leitungen, seconds: Nachhallzeit (-60 dB) der Mitten, damping: Grenze der Höhen in Hz,
    // lowCut: Tiefen unterhalb kommen nicht in den Hall, drift: Wanderung der Längen in Millisekunden
    constructor(rate, { size = 1, seconds = 2, preDelayMs = 20, damping = 6000, lowCut = 120, drift = 0.3 } = {}) {
        this.left = 0;
        this.right = 0;
        const samples = ms => Math.max(1, Math.round(ms * 0.001 * rate));
        this.pre = new Float32Array(samples(preDelayMs) * 2);
        this.preIndex = 0;
        this.diffusers = [0, 1].map(side => DIFFUSER_MS.map(ms => new Diffuser(samples(ms * (side ? 1.07 : 1) * Math.sqrt(size)))));
        this.driftSamples = drift * 0.001 * rate;
        this.lines = LINE_MS.map((ms, i) => {
            const length = ms * size * 0.001 * rate;
            return {
                buffer: new Float32Array(Math.ceil(length + this.driftSamples) + 4),
                index: 0,
                length,
                gain: 10 ** (-3 * length / (seconds * rate)),
                low: 0,
                phase: i / LINE_MS.length * TWO_PI,
                speed: TWO_PI * (0.11 + 0.043 * i) / rate
            };
        });
        this.dampingCoef = 1 - Math.exp(-TWO_PI * damping / rate);
        this.lowCutCoef = 1 - Math.exp(-TWO_PI * lowCut / rate);
        this.lowLeft = this.lowRight = 0;
    }

    clear() {
        this.pre.fill(0);
        this.preIndex = 0;
        for (const side of this.diffusers) {
            for (const diffuser of side) {
                diffuser.buffer.fill(0);
                diffuser.index = 0;
            }
        }
        this.lines.forEach((line, i) => {
            line.buffer.fill(0);
            line.index = 0;
            line.low = 0;
            line.phase = i / this.lines.length * TWO_PI;
        });
        this.lowLeft = this.lowRight = this.left = this.right = 0;
    }

    process(left, right) {
        this.lowLeft += this.lowCutCoef * (left - this.lowLeft);
        this.lowRight += this.lowCutCoef * (right - this.lowRight);
        const { pre } = this;
        let inLeft = pre[this.preIndex], inRight = pre[this.preIndex + 1];
        pre[this.preIndex] = left - this.lowLeft;
        pre[this.preIndex + 1] = right - this.lowRight;
        this.preIndex = this.preIndex + 2 === pre.length ? 0 : this.preIndex + 2;
        for (let i = 0; i < DIFFUSER_MS.length; i++) {
            inLeft = this.diffusers[0][i].process(inLeft);
            inRight = this.diffusers[1][i].process(inRight);
        }

        const { lines } = this;
        let sum = 0, outLeft = 0, outRight = 0;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            line.phase += line.speed;
            if (line.phase > TWO_PI) line.phase -= TWO_PI;
            const size = line.buffer.length;
            let position = line.index - line.length - this.driftSamples * 0.5 * (1 + Math.sin(line.phase));
            if (position < 0) position += size;
            const at = position | 0;
            const fraction = position - at;
            const value = line.buffer[at] + (line.buffer[at + 1 === size ? 0 : at + 1] - line.buffer[at]) * fraction;
            line.low += this.dampingCoef * (value - line.low);
            line.value = line.low * line.gain;
            sum += line.value;
            const sign = i & 2 ? -1 : 1;
            if (i & 1) outRight += sign * line.value; else outLeft += sign * line.value;
        }
        sum *= 2 / lines.length;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            line.buffer[line.index] = (i & 1 ? inRight : inLeft) * 0.5 + line.value - sum;
            if (++line.index === line.buffer.length) line.index = 0;
        }
        this.left = outLeft;
        this.right = outRight;
    }
}
