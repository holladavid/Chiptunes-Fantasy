// Der Ausgang des Amiga 500, berechnet aus den Bauteilen auf dem Schaltplan:
//   fester Tiefpass   360 Ω, 100 nF                      4,42 kHz, 6 dB je Oktave
//   Power-LED-Filter  2 × 10 kΩ, 6,8 nF und 3,9 nF       3,09 kHz, 12 dB je Oktave, Güte 0,66
//   Ausgangskondensator 22 µF an 1,39 kΩ                 5,2 Hz
// Ein und dieselbe Kette je Seite, ohne Übersprechen. Die digitalen Filter treffen den Frequenzgang der
// Schaltung bis 20 kHz auf wenige Hundertstel dB.

const TWO_PI = 2 * Math.PI;
export const FIXED_FILTER_HZ = 1 / (TWO_PI * 360 * 100e-9);
export const LED_FILTER_HZ = 1 / (TWO_PI * 10e3 * Math.sqrt(6.8e-9 * 3.9e-9));
export const LED_FILTER_Q = Math.sqrt(6.8e-9 / 3.9e-9) / 2;
const COUPLING_HZ = 1 / (TWO_PI * 1390 * 22e-6);
const MATCH_HZ = 15000; // hier und bei 0 Hz stimmt der feste Tiefpass genau

export class A500Output {
    constructor(rate) {
        // Fester Tiefpass: Pol wie in der Schaltung, eine Nullstelle für die richtigen Höhen
        this.pole = Math.exp(-TWO_PI * FIXED_FILTER_HZ / rate);
        const sum = 1 - this.pole, cos = Math.cos(TWO_PI * MATCH_HZ / rate);
        const wanted = (1 - 2 * this.pole * cos + this.pole ** 2) / (1 + (MATCH_HZ / FIXED_FILTER_HZ) ** 2);
        this.now = (sum + Math.sqrt(sum * sum - 2 * (sum * sum - wanted) / (1 - cos))) / 2;
        this.before = sum - this.now;

        // LED-Filter nach M. Vicanek, „Matched Second Order Digital Filters“
        const w = TWO_PI * LED_FILTER_HZ / rate, damping = 1 / (2 * LED_FILTER_Q);
        this.a1 = -2 * Math.exp(-damping * w) * Math.cos(Math.sqrt(1 - damping * damping) * w);
        this.a2 = Math.exp(-2 * damping * w);
        const low = (1 + this.a1 + this.a2) ** 2, high = (1 - this.a1 + this.a2) ** 2;
        const phi = Math.sin(w / 2) ** 2;
        const atCorner = (low * (1 - phi) + high * phi - 4 * this.a2 * 4 * phi * (1 - phi)) * LED_FILTER_Q ** 2;
        this.b0 = (Math.sqrt(low) + Math.sqrt((atCorner - low * (1 - phi)) / phi)) / 2;
        this.b1 = Math.sqrt(low) - this.b0;

        this.couplingCoef = 1 - Math.exp(-TWO_PI * COUPLING_HZ / rate);
        this.reset();
    }

    reset() {
        this.input = this.fixed = 0;
        this.led = this.ledBefore = this.offset = 0;
    }

    // Das LED-Filter läuft immer mit; die Lampe schaltet nur um, welcher Ausgang zu hören ist.
    process(value, isLedOn) {
        const fixed = this.now * value + this.before * this.input + this.pole * this.fixed;
        const led = this.b0 * fixed + this.b1 * this.fixed - this.a1 * this.led - this.a2 * this.ledBefore;
        this.input = value;
        this.fixed = fixed;
        this.ledBefore = this.led;
        this.led = led;
        const heard = isLedOn ? led : fixed;
        this.offset += this.couplingCoef * (heard - this.offset);
        return heard - this.offset;
    }
}
