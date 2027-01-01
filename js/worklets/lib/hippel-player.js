// Lässt die Abspieler von Jochen Hippel auf den Paula-Kanälen laufen: COSO als Nachbau, unkomprimierte
// HIP-Dateien mit ihrem eigenen 68000-Code. Beide hängen am selben Zeitgeber und schreiben innerhalb eines
// Ticks zu verschiedenen Zeiten.

import { COSO_CIA_TIMER_PERIOD } from './amiga-timing.js';
import { CosoVirtualMachine } from './coso-vm.js';
import { HipVirtualMachine } from './hip-vm.js';

export const HIPPEL_TICK_CLOCKS = COSO_CIA_TIMER_PERIOD * 5;

export class HippelPlayer {
    constructor(track, channels, log) {
        this.channels = channels;
        this.machine = track.format === 'HIP68K' ? new HipVirtualMachine(track, log, { rasterTiming: true })
            : new CosoVirtualMachine(track, log, { isTimed: true });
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
            this.machine.advance(this.wait);
        }
        this.wait = Math.min(HIPPEL_TICK_CLOCKS - this.clock, this.machine.clocksToNextWrite());
        this.clock += this.wait;
        return this.wait;
    }
}
