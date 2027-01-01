// Analogteil von 6581 und 8580: D/A-Wandler, Filter, Mischer, Lautstärke und Ausgangsstufe.
//
// Im SID gibt es keine linearen Widerstände und keine idealen Verstärker. Jeder Widerstand ist ein
// NMOS-Transistor im Triodenbereich, jeder Verstärker eine einfache invertierende NMOS-Stufe mit
// kleiner Verstärkung. Genau daher kommt der Klang: Laute Stimmen stauchen sich gegenseitig, die
// Filterfrequenz wandert mit dem Signal, und die Resonanz wird mit dem Pegel weicher.
//
// Das Modell rechnet diese Schaltung in Volt. Für einen Transistor im Triodenbereich gilt
//   I = K · ((VG − V1)² − (VG − V2)²),
// damit hängt der Ausgang jeder Stufe nur von einer Summe von Quadraten ab und lässt sich beim Start
// als Tabelle vorrechnen. Die Bauteilwerte sind an libresidfp als fertigem Programm eingemessen
// (tools/sid-analog-check.mjs rechnet den Vergleich nach); Quelltext oder Tabellen der Referenz
// stecken hier nicht. Ein einzelner echter Chip kann anders klingen, vor allem beim Filter des 6581.

import { SID_8580 } from './sid-digital.js';
import { SID_ANALOG_6581, SID_ANALOG_8580 } from './sid-analog-parameters.js';

const PAL_CLOCK = 985248;
const SETTLE_CYCLES = 20000;
export const GATE = 10;             // Volt: Gate-Spannung abzüglich Schwelle, Bezugsgröße aller Widerstände
const STEPS = 1024;          // Stützstellen je Tabelle
const AMP_STEPS = 4096;
const SOFT_STEPS = 4096;     // ln²(1 + e^x) von -40 bis 80
const SOFT_LOW = -40;
const SOFT_SCALE = SOFT_STEPS / 120;
export const NOMINAL_TEMPERATURE = 55; // °C, Betriebstemperatur unter der Tastatur
const NOMINAL_KELVIN = 273 + NOMINAL_TEMPERATURE;
const MODE_LOW = 0x10, MODE_BAND = 0x20, MODE_HIGH = 0x40, MODE_MUTE3 = 0x80;

const square = value => value > 0 ? value * value : 0;

const softTable = new Float64Array(SOFT_STEPS + 2);
for (let i = 0; i < softTable.length; i++) {
    const x = SOFT_LOW + i / SOFT_SCALE;
    const log = x > 40 ? x : Math.log1p(Math.exp(x));
    softTable[i] = log * log;
}

// Kanalladung eines Transistors vom Sperrbereich bis zur starken Inversion, und ihre Steigung
export function softValue(x) {
    const y = (x - SOFT_LOW) * SOFT_SCALE;
    if (y <= 0) return 0;
    if (y >= SOFT_STEPS) return x * x;
    const i = y | 0;
    return softTable[i] + (softTable[i + 1] - softTable[i]) * (y - i);
}

export function softSlope(x) {
    const y = (x - SOFT_LOW) * SOFT_SCALE;
    if (y <= 0) return 0;
    if (y >= SOFT_STEPS) return 2 * x;
    const i = y | 0;
    return (softTable[i + 1] - softTable[i]) * SOFT_SCALE;
}

// Widerstandsleiter R-2R. Beim 6581 fehlt der Abschlusswiderstand und das Verhältnis stimmt nicht:
// Bei jedem Übertrag springt die Spannung zurück. Beim 8580 ist die Leiter gerade.
export function ladderDac(bits, ratio) {
    const weights = [];
    for (let bit = 0; bit < bits; bit++) {
        let below = Infinity;
        for (let i = 0; i < bit; i++) below = 1 + (below === Infinity ? ratio : ratio * below / (ratio + below));
        let source = below === Infinity ? ratio : ratio * below / (ratio + below);
        let volts = below === Infinity ? 1 : below / (ratio + below);
        for (let i = bit + 1; i < bits; i++) {
            const series = source + 1;
            volts *= ratio / (ratio + series);
            source = ratio * series / (ratio + series);
        }
        weights.push(volts);
    }
    const full = weights.reduce((sum, weight) => sum + weight, 0);
    return Float64Array.from({ length: 1 << bits }, (_, code) =>
        weights.reduce((sum, weight, bit) => sum + ((code >> bit) & 1 ? weight : 0), 0) / full);
}

const linearDac = bits => Float64Array.from({ length: 1 << bits }, (_, code) => code / ((1 << bits) - 1));

// Kennlinie der Verstärkerstufe: Eingangsspannung für jede Ausgangsspannung
function amplifierCurve(p) {
    const width = (p.ampHigh - p.ampLow) / AMP_STEPS;
    const slope = index => {
        const volts = p.ampLow + (index + 0.5) * width;
        const x = Math.min(8.9999, Math.max(0, (volts - p.ampSlopeStart) / p.ampSlopeStep));
        const i = x | 0;
        const log = p.ampSlopes[i] + (p.ampSlopes[i + 1] - p.ampSlopes[i]) * (x - i);
        return (Math.exp(log) + 0.003 / (volts - p.ampLow) + 0.003 / (p.ampHigh - volts)) * width;
    };
    const input = new Float64Array(AMP_STEPS + 1);
    const centre = Math.floor((p.ampCentre - p.ampLow) / width);
    input[centre] = p.ampCentre;
    for (let i = centre + 1; i <= AMP_STEPS; i++) input[i] = input[i - 1] - slope(i - 1);
    for (let i = centre - 1; i >= 0; i--) input[i] = input[i + 1] + slope(i);
    return output => {
        const x = Math.min(AMP_STEPS - 1e-6, Math.max(0, (output - p.ampLow) / width));
        const i = x | 0;
        return input[i] + (input[i + 1] - input[i]) * (x - i);
    };
}

// Nullstelle in low..high; die Funktion ist darunter positiv
function solve(low, high, fn) {
    for (let i = 0; i < 40; i++) {
        const middle = 0.5 * (low + high);
        if (fn(middle) > 0) low = middle; else high = middle;
    }
    return 0.5 * (low + high);
}

// Ausgang einer invertierenden Stufe über der Summe der Eingangsquadrate; W ist der Leitwert der Eingänge
function stageTable(p, amplifier, weight) {
    const table = new Float64Array(STEPS + 3);
    const step = weight * GATE * GATE / STEPS;
    let low = p.ampLow;
    for (let i = 0; i < table.length; i++) {
        const sum = i * step;
        // Die Kurve steigt, der vorige Wert ist also die Untergrenze.
        low = solve(low, p.ampHigh, output => sum + square(GATE - output) - (1 + weight) * square(GATE - amplifier(output)));
        table[i] = low;
    }
    return { table, scale: step > 0 ? 1 / step : 0 };
}

const builtModels = new Map();

export function analogModel(name) {
    if (builtModels.has(name)) return builtModels.get(name);
    const is8580 = name === SID_8580;
    const p = is8580 ? SID_ANALOG_8580 : SID_ANALOG_6581;
    const amplifier = amplifierCurve(p);

    const waveLadder = is8580 ? linearDac(12) : ladderDac(12, p.ladder);
    const wave = waveLadder.map(w => p.voiceRange * (w * (1 + p.waveBend1 * w + p.waveBend2 * w * w) - p.waveZero) + p.voiceStep);
    const envelope = is8580 ? linearDac(8) : ladderDac(8, p.ladder);

    const resonanceWeight = Float64Array.from({ length: 16 }, (_, res) => is8580
        ? p.resonance * 2 ** ((4 - res) * 0.125 * p.resonanceCurve) + p.resonanceRest
        : p.resonance * (15 - res) + p.resonanceRest);

    // Strom je Takt durch die Filterwiderstände. 6581: ein Transistor, dessen Gate der Cutoff-Wandler
    // steuert, und ein schmaler, der immer leitet. 8580: eine umschaltbare Reihe fester Widerstände.
    const cutoff = new Float64Array(2048);
    if (is8580) for (let i = 0; i < 2048; i++) cutoff[i] = Math.max(0, p.leak * (i / 2048 + p.cutoffZero));
    else ladderDac(11, p.cutoffLadder).forEach((w, i) => { cutoff[i] = square(GATE - (p.cutoffZero + p.cutoffRange * w)); });

    const capacitorLow = -GATE, capacitorScale = STEPS * 2 / (2 * GATE);
    const capacitor = new Float64Array(STEPS * 2 + 3);
    for (let i = 0; i < capacitor.length; i++) {
        const volts = capacitorLow + i / capacitorScale;
        capacitor[i] = amplifier(solve(p.ampLow, p.ampHigh, output => volts - (output - amplifier(output))));
    }

    const stages = (count, weight) => Array.from({ length: count }, (_, i) => stageTable(p, amplifier, weight(i)));
    const model = {
        p, is8580, amplifier, wave, envelope, resonanceWeight, cutoff, capacitor, capacitorLow, capacitorScale,
        mixer: stages(8, i => p.mixer * i),
        volume: stages(16, i => p.volume * i + p.volumeRest),
        resonance: stages(16, i => resonanceWeight[i]),
        summer: stages(5, i => p.lowFeedback + p.bandFeedback + p.summer * i)
    };
    builtModels.set(name, model);
    return model;
}

// Warmes Silizium leitet schlechter, die Filterfrequenz sinkt: mit der Potenz -3/2 der Temperatur, so das
// Lehrbuch. An einem Chip gemessen ist das hier nicht.
export const mobilityAt = degreesAboveNominal => ((NOMINAL_KELVIN + degreesAboveNominal) / NOMINAL_KELVIN) ** -1.5;

// Steigung einer Funktion am Arbeitspunkt
const slopeAt = (fn, x, delta = 0.01) => (fn(x + delta) - fn(x - delta)) / (2 * delta);

export function stageOutput(stage, sum) {
    const x = Math.min(STEPS, sum * stage.scale);
    const i = x | 0;
    return stage.table[i] + (stage.table[i + 1] - stage.table[i]) * (x - i);
}

// Das Filter für kleine Signale: Frequenz und Dämpfung (1/Q) für jede Einstellung, dazu die Pegel der drei
// Abgriffe gegenüber einer ungefilterten Stimme. Für die Anzeige und für die Kerne, die das Filter nur
// nachzeichnen.
export function linearFilter(modelName, cutoffRegister, resonance, mobility = 1) {
    const model = analogModel(modelName);
    const { p, amplifier } = model;
    const rest = p.ampCentre;
    const cutoff = model.cutoff[cutoffRegister];
    const amplifierSlope = -slopeAt(amplifier, rest);
    const charge = slopeAt(volts => integratorCurrent(model, cutoff, volts, rest), rest) / (1 + amplifierSlope);
    const leak = -slopeAt(volts => integratorCurrent(model, cutoff, rest, volts), rest) * amplifierSlope / (1 + amplifierSlope);

    const others = (p.summer + p.bandFeedback) * square(GATE - rest);
    const summerSlope = -slopeAt(volts => stageOutput(model.summer[1], others + p.lowFeedback * square(GATE - volts)), rest) / p.lowFeedback;
    const weight = model.resonanceWeight[resonance];
    const damping = -slopeAt(volts => stageOutput(model.resonance[resonance], weight * square(GATE - volts)), rest);

    const lowGain = summerSlope * p.lowFeedback, bandGain = summerSlope * p.bandFeedback * damping, inputGain = summerSlope * p.summer;
    const omega = Math.sqrt(1e-12 + charge * charge * lowGain + leak * leak + leak * charge * bandGain);
    return {
        hz: omega * mobility * PAL_CLOCK / (2 * Math.PI),
        damping: (2 * leak + charge * bandGain) / omega,
        low: -inputGain / lowGain,
        band: inputGain / Math.sqrt(lowGain),
        high: -inputGain
    };
}

// Strom vom Eingang zum Knoten eines Integrators, je PAL-Takt
export function integratorCurrent(model, cutoff, input, node) {
    const p = model.p;
    const a = GATE + p.leakGate - input, b = GATE + p.leakGate - node;
    if (model.is8580) return cutoff * (square(b) - square(a));
    const gate = (GATE - Math.sqrt(0.5 * (cutoff + square(GATE - input))) - p.threshold) * p.gateSlope;
    return p.leak * (square(b) - square(a)) + p.control * (softValue((gate - node) * p.thermal) - softValue((gate - input) * p.thermal));
}

export class SidAnalog {
    constructor(modelName, clockRate = PAL_CLOCK) {
        this.rate = 1;
        this.setModel(modelName);
        this.setClockRate(clockRate);
        this.reset();
    }

    setModel(modelName) {
        this.modelName = modelName;
        this.model = analogModel(modelName);
        this.p = this.model.p;
        this.setTemperature(0);
    }

    setClockRate(hz) {
        this.rate = PAL_CLOCK / hz;
        this.speed = this.rate * this.mobility;
        this.outputLow = 1 - (1 - this.p.outputLow) ** this.rate;
        this.outputHigh = this.p.outputHigh * this.rate;
    }

    reset() {
        const rest = this.p.ampCentre;
        this.low = this.band = this.high = rest;
        this.lowNode = this.bandNode = rest;
        this.lowCharge = this.bandCharge = 0;
        this.lowPassed = 0;
        this.coupling = 0;
        this.output = 0;
    }

    // Vor dem ersten Ton ist der Rechner längst eingeschaltet: Filter und Koppelkondensator sind geladen.
    // Ohne das begänne jedes Stück mit einem Schlag.
    settle(...inputs) {
        for (let i = 0; i < SETTLE_CYCLES; i++) this.clock(...inputs);
        this.coupling = this.lowPassed;
        this.output = 0;
    }

    cutoffHz(register) { return linearFilter(this.modelName, register, 0, this.mobility).hz; }

    setTemperature(degreesAboveNominal) {
        this.mobility = mobilityAt(degreesAboveNominal);
        this.speed = this.rate * this.mobility;
    }

    lookup(stage, sum) {
        const x = sum * stage.scale;
        const i = x < STEPS ? x | 0 : STEPS;
        const table = stage.table;
        return table[i] + (table[i + 1] - table[i]) * (x - i);
    }

    node(charge) {
        const model = this.model;
        const x = (charge - model.capacitorLow) * model.capacitorScale;
        const limit = STEPS * 2;
        const i = x > 0 ? (x < limit ? x | 0 : limit) : 0;
        const table = model.capacitor;
        return table[i] + (table[i + 1] - table[i]) * (x - i);
    }

    // Ein Takt. wave* und env* sind die Codes des Digitalteils, routing und mode die Register $D417 und $D418.
    clock(wave0, env0, wave1, env1, wave2, env2, cutoffRegister, routing, mode) {
        const model = this.model, p = this.p;
        const wave = model.wave, envelope = model.envelope;
        const rest = GATE - p.voiceRest;
        const v0 = rest - wave[wave0] * envelope[env0];
        const v1 = rest - wave[wave1] * envelope[env1];
        const v2 = rest - wave[wave2] * envelope[env2];
        const external = rest * rest;

        let filtered = 0, direct = 0, filteredCount = 0, directCount = 0;
        if (routing & 1) { filtered += v0 * v0; filteredCount++; } else { direct += v0 * v0; directCount++; }
        if (routing & 2) { filtered += v1 * v1; filteredCount++; } else { direct += v1 * v1; directCount++; }
        if (routing & 4) { filtered += v2 * v2; filteredCount++; } else if ((mode & MODE_MUTE3) === 0) { direct += v2 * v2; directCount++; }
        if (routing & 8) { filtered += external; filteredCount++; } else { direct += external; directCount++; }

        // Zwei Integratoren: Der Strom lädt den Kondensator zwischen Ein- und Ausgang der Stufe.
        const cutoff = model.cutoff[cutoffRegister], speed = this.speed;
        const lowCharge = this.lowCharge - speed * integratorCurrent(model, cutoff, this.band, this.lowNode);
        const bandCharge = this.bandCharge - speed * integratorCurrent(model, cutoff, this.high, this.bandNode);
        const lowNode = this.node(lowCharge), bandNode = this.node(bandCharge);
        const low = lowNode + lowCharge, band = bandNode + bandCharge;
        this.lowCharge = lowCharge;
        this.lowNode = lowNode;
        this.low = low;
        this.bandCharge = bandCharge;
        this.bandNode = bandNode;
        this.band = band;

        const resonance = routing >> 4;
        const damped = this.lookup(model.resonance[resonance], model.resonanceWeight[resonance] * square(GATE - band));
        const high = this.lookup(model.summer[filteredCount], p.summer * filtered +
            p.lowFeedback * square(GATE - low) + p.bandFeedback * square(GATE - damped));
        this.high = high;

        if (mode & MODE_LOW) { direct += square(GATE - low - p.lowOffset); directCount++; }
        if (mode & MODE_BAND) { direct += square(GATE - band - p.bandOffset); directCount++; }
        if (mode & MODE_HIGH) { direct += square(GATE - high - p.highOffset); directCount++; }

        const volume = mode & 15;
        const mixed = this.lookup(model.mixer[directCount], p.mixer * direct);
        const amplified = this.lookup(model.volume[volume], (p.volume * volume + p.volumeRest) * square(GATE - mixed));

        // Ausgangstransistor mit Kondensator (rund 16 kHz) und Koppelkondensator (rund 1 Hz)
        this.lowPassed += this.outputLow * ((amplified - p.outputRest) * p.outputGain - this.lowPassed);
        this.coupling += this.outputHigh * (this.lowPassed - this.coupling);
        this.output = this.lowPassed - this.coupling;
        return this.output;
    }
}
