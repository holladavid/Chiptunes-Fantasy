// Der SID im Studio: dieselben Oszillatoren, Wandler und Stufen wie im Exact-Kern, aber jede Stimme hat
// ihren Platz im Stereobild und das Filter gibt es zweimal, für links und rechts. Der Tiefpass am Ausgang
// des Rechners entfällt, die Höhen bleiben offen.

import { NOMINAL_TEMPERATURE } from './sid-analog.js';
import { SidFastFilter } from './sid-fast-filter.js';
import { SidLight } from './sid-light.js';
import { SID_8580 } from './sid-digital.js';

// Stimme 1 etwas links, Stimme 2 etwas rechts, Stimme 3 in der Mitte; die Summe bleibt gleich laut.
const PAN_LEFT = new Float64Array([1.3, 0.7, 1]);
const PAN_RIGHT = new Float64Array([0.7, 1.3, 1]);

// Digis über die Lautstärke: eine weiche Kante statt 16 harter Stufen
const DIGI_SMOOTH_HZ = 9000;
// Der 8580 hat kaum Gleichspannung am Mischer und spielt solche Digis fast lautlos. Der bekannte Umbau
// („Digiboost“) legt über einen Widerstand an EXT IN eine Spannung an; das ist sie.
const DIGIBOOST_VOLTS = 0.32;

export class SidStudio extends SidLight {
    setRate(hz) {
        super.setRate(hz);
        this.filterRight = new SidFastFilter(this.model, hz);
        this.temperature = this._temperature;
        this.updateFilter();
        this.externalVolts = this.model === SID_8580 ? DIGIBOOST_VOLTS : 0;
        this.smoothCoef = 1 - Math.exp(-2 * Math.PI * DIGI_SMOOTH_HZ / hz);
        this.smoothVolume = 0;
        this.left = 0;
        this.right = 0;
    }

    get temperature() { return super.temperature; }
    set temperature(celsius) {
        super.temperature = celsius;
        this.filterRight?.setTemperature(celsius - NOMINAL_TEMPERATURE);
    }

    updateFilter() {
        super.updateFilter();
        if (this.filterRight) this.filterRight.set((this.regs[21] & 7) | (this.regs[22] << 3), this.regs[23] >> 4);
    }

    renderStereo(remainder = 0) {
        this.collect(remainder);
        this.smoothVolume += this.smoothCoef * (this.volume - this.smoothVolume);
        this.volume = this.smoothVolume;
        this.left = this.mix(this.filter, PAN_LEFT, this.externalVolts);
        this.right = this.mix(this.filterRight, PAN_RIGHT, this.externalVolts);
    }
}
