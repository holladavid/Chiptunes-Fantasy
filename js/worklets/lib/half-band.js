// Halbiert die Abtastrate. Jeder zweite Koeffizient eines Halbbandfilters ist null, bei 31 Stützstellen
// bleiben acht Multiplikationen je Sample. Durchlass bis 0,2 und Sperre ab 0,3 der hohen Rate.

const TAPS = 31;
const CENTRE = (TAPS - 1) / 2;

// Gefensterter Sinc (Blackman), nur die ungeraden Abstände von der Mitte
const WEIGHTS = (() => {
    const weights = new Float64Array((CENTRE + 1) / 2);
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
        const distance = 2 * i + 1;
        const x = Math.PI * distance / (CENTRE + 1);
        weights[i] = Math.sin(Math.PI * distance / 2) / (Math.PI * distance) * (0.42 + 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x));
        sum += 2 * weights[i];
    }
    return weights.map(weight => weight * 0.5 / sum);
})();

export class HalfBandDecimator {
    constructor() {
        this.history = new Float64Array(64);
        this.position = 0;
    }

    reset() {
        this.history.fill(0);
        this.position = 0;
    }

    // Zwei Eingangswerte, ein Ausgangswert
    process(first, second) {
        const { history } = this;
        history[this.position & 63] = first;
        history[(this.position + 1) & 63] = second;
        this.position = (this.position + 2) & 63;
        const centre = this.position - 1 - CENTRE;
        let sum = 0.5 * history[centre & 63];
        for (let i = 0; i < WEIGHTS.length; i++) {
            sum += WEIGHTS[i] * (history[(centre - 2 * i - 1) & 63] + history[(centre + 2 * i + 1) & 63]);
        }
        return sum;
    }
}
