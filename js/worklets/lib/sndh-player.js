// Verbindet die SNDH-Maschine mit dem Chip, beginnt endliche Stücke von vorn und misst, wie oft die Timer feuern.

import { ST_YM_CLOCK, CPU_CLOCKS_PER_YM_CLOCK } from './atari-timing.js';
import { SndhMachine } from './sndh-machine.js';
import { YmWriteMeter } from './ym-write-meter.js';

const TIMER_NAMES = ['TA', 'TB', 'TC', 'TD'];
const AUDIBLE_TIMER_HZ = 2;

const formatHz = hz => hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${hz}Hz`;

export class SndhPlayer {
    constructor(msg, queue) {
        this.writeMeter = new YmWriteMeter();
        this.startClock = 0; // Takt des Chips, an dem die Maschine zuletzt anlief
        this.machine = new SndhMachine(msg.track, {
            subtune: msg.subtune,
            length: msg.length,
            writeYm: (clock, register, value, isTimer) => {
                queue.add(this.startClock + clock, register, value);
                this.writeMeter.note(register, value, isTimer);
            }
        });
        this.clockHz = ST_YM_CLOCK;
        this.lastPlayCount = 0;
        this.lastTimerCounts = new Int32Array(4);
    }

    get canSeek() { return false; } // der Zustand steckt im laufenden 68000-Programm
    get position() { return this.machine.currentFrame; }

    runTo(end) {
        const { machine } = this;
        machine.runTo(end - this.startClock);
        while (machine.finished) {
            machine.exit();
            this.startClock += machine.cpuClock / CPU_CLOCKS_PER_YM_CLOCK;
            machine.restart();
            this.lastPlayCount = 0;
            this.lastTimerCounts.fill(0);
            machine.runTo(end - this.startClock);
        }
    }

    describeEffects(visualizer) { this.writeMeter.describeEffects(visualizer); }

    // seconds: Zeit seit dem letzten Aufruf
    report(seconds = 0) {
        const { machine } = this;
        const { source, frequencyHz } = machine.track.timing;
        const report = { isSndh: true, timerSource: source, timerHz: frequencyHz, auxTimers: machine.auxiliaryTimers.join('·'), auxActiveStr: '' };
        if (seconds === 0) return report;

        const playHz = (machine.playCount - this.lastPlayCount) / seconds;
        if (Math.abs(playHz - frequencyHz) > Math.max(1.2, frequencyHz * 0.02)) report.timerHz = Math.round(playHz * 10) / 10;
        this.lastPlayCount = machine.playCount;
        const active = [];
        for (let timer = 0; timer < 4; timer++) {
            const count = machine.timerIrqCounts[timer];
            const hz = Math.round((count - this.lastTimerCounts[timer]) / seconds);
            this.lastTimerCounts[timer] = count;
            if (hz >= AUDIBLE_TIMER_HZ && TIMER_NAMES[timer] !== source) active.push(`${TIMER_NAMES[timer]} ${formatHz(hz)}`);
        }
        report.auxActiveStr = active.join(' · ');
        return report;
    }
}
