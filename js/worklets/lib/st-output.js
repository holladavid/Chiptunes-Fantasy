// Der Tonausgang eines Atari 1040 STF, berechnet aus den Bauteilen:
// Die drei Ausgänge des YM2149 treffen sich an R8 (1 kΩ), C10 (0,1 µF) und der Basis von Q1 (R9 10 kΩ,
// R10 5,1 kΩ, R12 470 Ω mal Stromverstärkung 100). Steigt die Spannung, laden die Stimmen den Kondensator über
// ihren eigenen Widerstand mit; fällt sie, entlädt ihn nur die Last. Deshalb sind Anstiege schneller als Abfälle:
// 2,9 kHz mit einer lauten Stimme, 4,5 kHz mit dreien, 2,1 kHz ohne.

import { LOUDEST_NODE, YM_CONDUCTANCES, nodeVoltage } from './ym-levels.js';
import { CLOCKS_PER_TICK } from './ym2149.js';

const LOAD_OHMS = 1 / (1 / 1000 + 1 / 10000 + 1 / 5100 + 1 / 47000);
const LOAD_SECONDS = LOAD_OHMS * 0.1e-6;
// Spannung am Knoten für jede Summe der Leitwerte; die Tabelle spart die Division.
const SUMS = 4096;
const LARGEST_SUM = 3 * YM_CONDUCTANCES[31];
const VOLTAGES = Float64Array.from({ length: SUMS + 2 }, (_, i) => nodeVoltage(i / SUMS * LARGEST_SUM) / LOUDEST_NODE);

export class StOutput {
    constructor(clockHz) {
        this.decayPerClock = 1 / (clockHz * LOAD_SECONDS);
        this.reset();
    }

    reset() {
        this.voltage = 0;
        this.area = 0;
    }

    // Der Chip gibt clocks Takte lang dieselben Stufen aus.
    hold(levels, clocks) {
        const sum = YM_CONDUCTANCES[levels[0]] + YM_CONDUCTANCES[levels[1]] + YM_CONDUCTANCES[levels[2]];
        const at = sum * (SUMS / LARGEST_SUM), index = at | 0;
        const target = VOLTAGES[index] + (VOLTAGES[index + 1] - VOLTAGES[index]) * (at - index);
        const x = (1 + sum) * clocks * this.decayPerClock; // höchstens 0,12
        const distance = this.voltage - target;
        // e^-x und sein Mittel über den Abschnitt als Reihe
        this.area += clocks * (target + distance * (1 - x * (1 / 2 - x * (1 / 6 - x * (1 / 24 - x / 120)))));
        this.voltage = target + distance * (1 - x * (1 - x * (1 / 2 - x * (1 / 6 - x / 24))));
    }

    // Mittlere Spannung des abgeschlossenen Schritts, drei lauteste Stimmen ergeben 1
    take() {
        const mean = this.area / CLOCKS_PER_TICK;
        this.area = 0;
        return mean;
    }
}
