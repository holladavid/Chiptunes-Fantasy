// Lässt die Abspieler von Jochen Hippel auf den Paula-Kanälen laufen: COSO als Nachbau, unkomprimierte
// HIP-Dateien mit ihrem eigenen 68000-Code. Beide hängen am selben Zeitgeber.

import { COSO_CIA_TIMER_PERIOD } from './amiga-timing.js';
import { CosoVirtualMachine } from './coso-vm.js';
import { HipVirtualMachine } from './hip-vm.js';

export const HIPPEL_TICK_CLOCKS = COSO_CIA_TIMER_PERIOD * 5;

export class HippelPlayer {
    constructor(track, channels, log) {
        this.channels = channels;
        // Nur der HIP-Player wartet zwischen seinen Registerzugriffen auf Rasterzeilen.
        this.hip = track.format === 'HIP68K' ? new HipVirtualMachine(track, null, log, { rasterTiming: true }) : null;
        this.machine = this.hip || new CosoVirtualMachine(track, null, log);
        this.reset();
    }

    reset() {
        this.clock = HIPPEL_TICK_CLOCKS;
        this.wait = 0;
    }

    get position() { return this.machine.position; }

    seekTo(frame) {
        this.machine.seekToTick(frame);
        this.reset();
    }

    // Führt aus, was jetzt fällig ist, und liefert die Takte bis zum nächsten Mal.
    run() {
        if (this.clock >= HIPPEL_TICK_CLOCKS) {
            this.clock = 0;
            this.machine.processTick(this.channels);
        } else {
            this.hip.advance(this.wait);
        }
        this.wait = HIPPEL_TICK_CLOCKS - this.clock;
        if (this.hip) this.wait = Math.min(this.wait, this.hip.clocksToNextWrite());
        this.clock += this.wait;
        return this.wait;
    }
}
