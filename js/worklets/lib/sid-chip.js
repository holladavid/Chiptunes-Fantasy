// Der ganze SID, Takt für Takt: Digitalteil (sid-digital.js) und Analogteil (sid-analog.js).
// outputSample ist die Spannung am Audio-Ausgang des Rechners, 1,0 entspricht Vollausschlag.

import { NOMINAL_TEMPERATURE, SidAnalog } from './sid-analog.js';
import { SID_6581, SID_8580, SidDigital } from './sid-digital.js';

export { NOMINAL_TEMPERATURE, SID_6581, SID_8580 };

const REG_CUTOFF_LOW = 21, REG_CUTOFF_HIGH = 22, REG_ROUTING = 23, REG_MODE_VOLUME = 24;

// Modellwahl nach dem PSID-Kopf: 0 unbekannt, 1 = 6581, 2 = 8580, 3 = beide
export const sidModelFromFlag = flag => flag === 2 ? SID_8580 : SID_6581;

export class SIDChip extends SidDigital {
    constructor(model = SID_6581, clockRate = 985248) {
        super(model);
        this.analog = new SidAnalog(this.model, clockRate);
        this.cutoff = 0;
        this.outputSample = 0;
        this.d418Writes = 0;
        this._temperature = NOMINAL_TEMPERATURE;
        this.activeCutoff = this.analog.cutoffHz(0);
    }

    setClockRate(hz) { this.analog.setClockRate(hz); }

    get temperature() { return this._temperature; }
    set temperature(celsius) {
        this._temperature = celsius;
        this.analog.setTemperature(celsius - NOMINAL_TEMPERATURE);
        this.activeCutoff = this.analog.cutoffHz(this.cutoff);
    }

    writeReg(reg, value) {
        if (reg >= 29) return;
        this.registerWrites++;
        this.regs[reg] = value;
        if (reg < 21) {
            this.writeVoice((reg / 7) | 0, reg % 7, value);
        } else if (reg === REG_CUTOFF_LOW || reg === REG_CUTOFF_HIGH) {
            this.cutoff = (this.regs[REG_CUTOFF_LOW] & 7) | (this.regs[REG_CUTOFF_HIGH] << 3);
            this.activeCutoff = this.analog.cutoffHz(this.cutoff);
        } else if (reg === REG_MODE_VOLUME) {
            this.d418Writes++;
        }
    }

    analogInputs() {
        const [a, b, c] = this.voices;
        return [a.waveOut12Bit, a.env8Bit, b.waveOut12Bit, b.env8Bit, c.waveOut12Bit, c.env8Bit,
            this.cutoff, this.regs[REG_ROUTING], this.regs[REG_MODE_VOLUME]];
    }

    // Lädt die Kondensatoren für den jetzigen Zustand auf, ohne dass Zeit vergeht.
    settleOutput() { this.analog.settle(...this.analogInputs()); }

    clock() {
        this.clockDigital();
        const voices = this.voices;
        const a = voices[0], b = voices[1], c = voices[2];
        this.outputSample = this.analog.clock(
            a.waveOut12Bit, a.env8Bit, b.waveOut12Bit, b.env8Bit, c.waveOut12Bit, c.env8Bit,
            this.cutoff, this.regs[REG_ROUTING], this.regs[REG_MODE_VOLUME]
        );
    }
}
