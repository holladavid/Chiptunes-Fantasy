// Vier echte Paula-Kanäle ohne Mischer. render() spielt eine Zeit lang und misst die Summe.
import { PaulaChannel } from '../../js/worklets/lib/paula-channel.js';

const CLOCKS_PER_SAMPLE = 80;
export const TICK_CLOCKS = 70940;
const SILENT_OUTPUT = { playSample() {}, changeVolume() {}, rest() {} };

export class PaulaRig {
    constructor(output = SILENT_OUTPUT) {
        this.channels = [0, 1, 2, 3].map(index => new PaulaChannel(index, output));
        this.clock = 0;
    }

    runTo(clock) {
        for (const channel of this.channels) channel.runTo(clock);
        this.clock = clock;
    }

    // onTick wird vor jedem Tick gerufen; zurück kommt der Effektivwert der Summe aller Kanäle.
    render(ticks, onTick) {
        let sum = 0, count = 0;
        for (let tick = 0; tick < ticks; tick++) {
            onTick(this.channels);
            const end = this.clock + TICK_CLOCKS;
            while (this.clock < end) {
                this.runTo(Math.min(end, this.clock + CLOCKS_PER_SAMPLE));
                const value = this.channels.reduce((total, { sample, volume }) => total + sample * volume, 0) / 8192;
                sum += value * value;
                count++;
            }
        }
        return Math.sqrt(sum / count);
    }
}
