// Ein D/A-Wandler springt von Wert zu Wert, zu beliebigen Zeitpunkten. Dieser Mischer trägt jeden Sprung
// bandbegrenzt in ein festes Raster ein: kein Aliasing, und gerechnet wird nur, wenn sich etwas ändert.

const TAPS = 16;
const PHASES = 256;
const KAISER_BETA = 10.06; // -100 dB ab 0,7 der Abtastrate

function besselI0(x) {
    let sum = 1, term = 1;
    for (let k = 1; k < 40; k++) {
        term *= (x / (2 * k)) ** 2;
        sum += term;
    }
    return sum;
}

// Gefensterter Sinc für jede Lage zwischen zwei Rasterpunkten. Die Summe jeder Zeile ist eins, damit der
// Pegel nach dem Sprung auf den Punkt stimmt.
const KERNEL = (() => {
    const kernel = new Float64Array((PHASES + 1) * TAPS);
    for (let phase = 0; phase <= PHASES; phase++) {
        let sum = 0;
        for (let tap = 0; tap < TAPS; tap++) {
            const distance = tap - (TAPS / 2 - 1) - phase / PHASES;
            const edge = distance / (TAPS / 2);
            const window = Math.abs(edge) < 1 ? besselI0(KAISER_BETA * Math.sqrt(1 - edge * edge)) : 0;
            const sinc = distance === 0 ? 1 : Math.sin(Math.PI * distance) / (Math.PI * distance);
            sum += kernel[phase * TAPS + tap] = sinc * window;
        }
        for (let tap = 0; tap < TAPS; tap++) kernel[phase * TAPS + tap] /= sum;
    }
    return kernel;
})();

export const STEP_MIXER_DELAY = TAPS / 2 - 1; // in Rasterpunkten

export class StepMixer {
    // length: Rasterpunkte je Block, lead: so weit dürfen Sprünge über den Block hinaus vorgemerkt werden
    constructor(length, lead = 0) {
        this.length = length;
        this.steps = new Float64Array(length + lead + TAPS + 1);
        this.output = new Float64Array(length);
        this.level = 0;
    }

    reset() {
        this.steps.fill(0);
        this.output.fill(0);
        this.level = 0;
    }

    // position: Zeitpunkt des Sprungs in Rasterpunkten seit Blockbeginn, 0 bis length + lead
    add(position, height) {
        const at = position | 0;
        const fine = (position - at) * PHASES;
        const phase = fine | 0;
        const share = fine - phase;
        const { steps } = this;
        for (let tap = 0, row = phase * TAPS; tap < TAPS; tap++, row++) {
            steps[at + tap] += height * (KERNEL[row] + (KERNEL[row + TAPS] - KERNEL[row]) * share);
        }
    }

    // Schließt den Block ab; das Ergebnis liegt in output. count darf kleiner sein als length.
    finish(count = this.length) {
        const { steps, output } = this;
        let { level } = this;
        for (let i = 0; i < count; i++) output[i] = level += steps[i];
        this.level = level;
        steps.copyWithin(0, count);
        steps.fill(0, steps.length - count);
    }
}
