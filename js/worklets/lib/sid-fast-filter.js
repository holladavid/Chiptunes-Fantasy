// Das SID-Filter für niedrige Abtastraten: dieselbe Schaltung wie in sid-analog.js, aber mit großen
// Schritten gerechnet. Die Gleichungen werden in jedem Schritt am momentanen Arbeitspunkt linearisiert und
// trapezförmig gelöst (Rosenbrock-Verfahren). Das bleibt auch dann stabil, wenn die Filterfrequenz nahe an
// der Abtastrate liegt, und alles Krumme bleibt erhalten: Laute Stimmen öffnen das Filter des 6581, die
// Verstärker begrenzen, die Resonanz wird mit dem Pegel weicher.

import { analogModel, GATE, linearFilter, mobilityAt, softSlope, softValue } from './sid-analog.js';

const PAL_CLOCK = 985248;

export class SidFastFilter {
    constructor(modelName, rate) {
        this.modelName = modelName;
        this.model = analogModel(modelName);
        this.rate = rate;
        this.setTemperature(0);
        this.set(0, 0);
        this.reset();
    }

    reset() {
        const rest = this.model.p.ampCentre;
        this.high = this.band = this.low = rest;
        this.bandCharge = this.lowCharge = 0;
        this.bandNode = this.lowNode = rest;
        this.bandNodeSlope = this.lowNodeSlope = 0;
        // Ergebnisse der letzten Nachschlage- und Stromrechnung
        this.value = 0;
        this.slope = 0;
        this.nodeSlope = 0;
    }

    set(cutoffRegister, resonance) {
        this.cutoffRegister = cutoffRegister;
        this.cutoff = this.model.cutoff[cutoffRegister];
        this.resonanceStage = this.model.resonance[resonance];
        this.resonanceWeight = this.model.resonanceWeight[resonance];
        this.resonance = resonance;
    }

    get hz() { return linearFilter(this.modelName, this.cutoffRegister, this.resonance, this.mobility).hz; }

    setTemperature(degreesAboveNominal) {
        this.mobility = mobilityAt(degreesAboveNominal);
        this.step = PAL_CLOCK / this.rate * this.mobility; // die Ströme gelten je PAL-Takt
    }

    lookup(table, x) {
        const last = table.length - 2;
        const i = x > 0 ? (x < last ? x | 0 : last) : 0;
        const slope = table[i + 1] - table[i];
        this.slope = slope;
        this.value = table[i] + slope * (x - i);
    }

    // Strom durch einen Filterwiderstand und seine Ableitungen nach Eingang (slope) und Knoten (nodeSlope)
    current(input, node) {
        const { model, cutoff } = this;
        const { p } = model;
        const a = Math.max(0, GATE + p.leakGate - input), b = Math.max(0, GATE + p.leakGate - node);
        if (model.is8580) {
            this.value = cutoff * (b * b - a * a);
            this.slope = 2 * cutoff * a;
            this.nodeSlope = -2 * cutoff * b;
            return;
        }
        const c = Math.max(0, GATE - input);
        const root = Math.sqrt(0.5 * (cutoff + c * c));
        const gate = (GATE - root - p.threshold) * p.gateSlope;
        const atNode = (gate - node) * p.thermal, atInput = (gate - input) * p.thermal;
        const nodeCharge = softSlope(atNode), inputCharge = softSlope(atInput);
        this.value = p.leak * (b * b - a * a) + p.control * (softValue(atNode) - softValue(atInput));
        this.slope = 2 * p.leak * a + p.control * p.thermal * ((nodeCharge - inputCharge) * p.gateSlope * 0.5 * c / root + inputCharge);
        this.nodeSlope = -2 * p.leak * b - p.control * p.thermal * nodeCharge;
    }

    // filtered: Summe der Quadrate (GATE − V)² aller Stimmen am Filter, count: ihre Anzahl
    process(filtered, count) {
        const { model, step } = this;
        const { p } = model;

        const bandGate = GATE - this.band, lowGate = GATE - this.low;
        this.lookup(this.resonanceStage.table, this.resonanceWeight * bandGate * bandGate * this.resonanceStage.scale);
        const damped = this.value;
        const dampedSlope = this.slope * this.resonanceStage.scale * this.resonanceWeight * -2 * bandGate;
        const dampedGate = GATE - damped;
        const summer = model.summer[count];
        this.lookup(summer.table, (p.summer * filtered + p.lowFeedback * lowGate * lowGate + p.bandFeedback * dampedGate * dampedGate) * summer.scale);
        const high = this.value;
        const highByLow = this.slope * summer.scale * p.lowFeedback * -2 * lowGate;
        const highByBand = this.slope * summer.scale * p.bandFeedback * -2 * dampedGate * dampedSlope;

        this.current(high, this.bandNode);
        const bandRate = -this.value, bandByInput = -this.slope, bandByNode = -this.nodeSlope;
        this.current(this.band, this.lowNode);
        const lowRate = -this.value, lowByInput = -this.slope, lowByNode = -this.nodeSlope;

        // (1 − h/2 · J) · Δ = h · f mit den Kondensatorspannungen als Unbekannten
        const half = 0.5 * step;
        const bandOut = 1 + this.bandNodeSlope, lowOut = 1 + this.lowNodeSlope;
        const a = 1 - half * (bandByInput * highByBand * bandOut + bandByNode * this.bandNodeSlope);
        const b = -half * bandByInput * highByLow * lowOut;
        const c = -half * lowByInput * bandOut;
        const d = 1 - half * lowByNode * this.lowNodeSlope;
        const scale = step / (a * d - b * c);
        this.bandCharge += (bandRate * d - b * lowRate) * scale;
        this.lowCharge += (a * lowRate - c * bandRate) * scale;

        const { capacitor, capacitorLow, capacitorScale } = model;
        this.lookup(capacitor, (this.bandCharge - capacitorLow) * capacitorScale);
        this.bandNode = this.value;
        this.bandNodeSlope = this.slope * capacitorScale;
        this.band = this.bandNode + this.bandCharge;
        this.lookup(capacitor, (this.lowCharge - capacitorLow) * capacitorScale);
        this.lowNode = this.value;
        this.lowNodeSlope = this.slope * capacitorScale;
        this.low = this.lowNode + this.lowCharge;

        // Der Hochpassausgang folgt den neuen Spannungen sofort.
        const newBandGate = GATE - this.band, newLowGate = GATE - this.low;
        this.lookup(this.resonanceStage.table, this.resonanceWeight * newBandGate * newBandGate * this.resonanceStage.scale);
        const newDampedGate = GATE - this.value;
        this.lookup(summer.table, (p.summer * filtered + p.lowFeedback * newLowGate * newLowGate + p.bandFeedback * newDampedGate * newDampedGate) * summer.scale);
        this.high = this.value;
    }
}
