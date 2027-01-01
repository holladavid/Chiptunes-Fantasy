// Motorola MC68901 MFP: interrupt controller and timers A-D.
// Delay/event counting is expressed in the independent 2.4576 MHz MFP clock.
// USART and GPIO edge detection are deliberately outside this SNDH-oriented subset.

export const MFP_CLOCK = 2457600;
export const MFP_PREDIVISORS = Object.freeze([0, 4, 10, 16, 50, 64, 100, 200]);
export const MFP_TIMER_A = 0;
export const MFP_TIMER_B = 1;
export const MFP_TIMER_C = 2;
export const MFP_TIMER_D = 3;

const CHANNELS = [13, 8, 5, 4];

function timerIndex(timer) {
    if (!Number.isInteger(timer) || timer < 0 || timer > 3) throw new RangeError('ungültiger MFP-Timer');
    return timer;
}

export class MFP68901 {
    constructor() {
        this.regs = new Uint8Array(0x30);
        this.control = new Uint8Array(4);
        this.reload = new Uint8Array(4);
        this.counter = new Uint16Array(4);
        this.prescaler = new Uint32Array(4);
        this.output = new Uint8Array(4);
        this.timeouts = new Array(4).fill(0);
        this.reset();
    }

    reset() {
        this.regs.fill(0);
        this.control.fill(0);
        this.reload.fill(0);
        this.counter.fill(256);                  // programmed data 0 means 256
        this.prescaler.fill(0);
        this.output.fill(0);
        this.timeouts.fill(0);
    }

    // Minimal TOS-like state needed by many original replay routines: Timer C
    // runs at 200 Hz (2.4576 MHz / 64 / 192), enabled and unmasked at vector $45.
    configureTosTimerC() {
        this.write8(0x17, 0x40);
        this.write8(0x23, 192);
        this.write8(0x1D, (this.read8(0x1D) & 0x0F) | 0x50);
        this.write8(0x09, this.read8(0x09) | 0x20);
        this.write8(0x15, this.read8(0x15) | 0x20);
    }

    read8(port) {
        port &= 0xFF;
        if (!(port & 1) || port > 0x25) return 0xFF;
        if (port === 0x01) return (this.regs[port] & 0x7F) | 0x80;
        if (port === 0x1F || port === 0x21 || port === 0x23 || port === 0x25) {
            return this.counter[(port - 0x1F) >> 1] & 0xFF;
        }
        return this.regs[port];
    }

    write8(port, value) {
        port &= 0xFF;
        value &= 0xFF;
        if (!(port & 1) || port > 0x25) return;
        switch (port) {
            case 0x07:                                      // IERA: disabling clears pending
                this.regs[port] = value;
                this.regs[0x0B] &= value;
                return;
            case 0x09:                                      // IERB
                this.regs[port] = value;
                this.regs[0x0D] &= value;
                return;
            case 0x0B:                                      // IPRA/IPRB: writing zero clears
            case 0x0D:
                this.regs[port] &= value;
                return;
            case 0x0F:                                      // ISR only exists in software EOI mode
            case 0x11:
                if (this.regs[0x17] & 0x08) this.regs[port] &= value;
                else this.regs[port] = 0;
                return;
            case 0x17:
                this.regs[port] = value & 0xF8;
                if (!(value & 0x08)) { this.regs[0x0F] = 0; this.regs[0x11] = 0; }
                return;
            case 0x19:
                this.regs[port] = value & 0x0F;
                this.setControl(MFP_TIMER_A, value & 0x0F);
                return;
            case 0x1B:
                this.regs[port] = value & 0x0F;
                this.setControl(MFP_TIMER_B, value & 0x0F);
                return;
            case 0x1D:
                this.regs[port] = value & 0x77;
                this.setControl(MFP_TIMER_C, (value >> 4) & 7);
                this.setControl(MFP_TIMER_D, value & 7);
                return;
            case 0x1F:
            case 0x21:
            case 0x23:
            case 0x25: {
                const timer = (port - 0x1F) >> 1;
                this.regs[port] = value;
                this.reload[timer] = value;
                if (this.control[timer] === 0) {
                    this.counter[timer] = value || 256;
                    this.prescaler[timer] = 0;
                }
                return;
            }
            default:
                this.regs[port] = value;
        }
    }

    setControl(timer, value) {
        timer = timerIndex(timer);
        if (this.control[timer] === value) return;
        this.control[timer] = value;
        this.prescaler[timer] = 0;               // stopped timers lose residual prescale state
    }

    assertInterrupt(channel) {
        if (!Number.isInteger(channel) || channel < 0 || channel > 15) throw new RangeError('ungültiger MFP-Kanal');
        const enablePort = channel >= 8 ? 0x07 : 0x09;
        const pendingPort = channel >= 8 ? 0x0B : 0x0D;
        const bit = 1 << (channel & 7);
        if (this.regs[enablePort] & bit) this.regs[pendingPort] |= bit;
    }

    findInterruptChannel() {
        // Runs two million times per second, and almost always nothing is pending.
        const regs = this.regs;
        if (((regs[0x07] & regs[0x0B] & regs[0x13]) | (regs[0x09] & regs[0x0D] & regs[0x15])) === 0) return -1;

        let inServiceBelow = -1;
        if (this.regs[0x17] & 0x08) {
            for (let channel = 15; channel >= 0; channel--) {
                const isrPort = channel >= 8 ? 0x0F : 0x11;
                if (this.regs[isrPort] & (1 << (channel & 7))) { inServiceBelow = channel; break; }
            }
        }
        for (let channel = 15; channel > inServiceBelow; channel--) {
            const bit = 1 << (channel & 7);
            const enablePort = channel >= 8 ? 0x07 : 0x09;
            const pendingPort = channel >= 8 ? 0x0B : 0x0D;
            const maskPort = channel >= 8 ? 0x13 : 0x15;
            if ((this.regs[enablePort] & bit) && (this.regs[pendingPort] & bit) && (this.regs[maskPort] & bit)) return channel;
        }
        return -1;
    }

    getInterruptVector() {
        const channel = this.findInterruptChannel();
        return channel < 0 ? -1 : (this.regs[0x17] & 0xF0) | channel;
    }

    acknowledge() {
        const channel = this.findInterruptChannel();
        if (channel < 0) return -1;
        const bit = 1 << (channel & 7);
        const pendingPort = channel >= 8 ? 0x0B : 0x0D;
        const isrPort = channel >= 8 ? 0x0F : 0x11;
        this.regs[pendingPort] &= ~bit;
        if (this.regs[0x17] & 0x08) this.regs[isrPort] |= bit;
        else { this.regs[0x0F] = 0; this.regs[0x11] = 0; }
        return (this.regs[0x17] & 0xF0) | channel;
    }

    timeout(timer) {
        this.output[timer] ^= 1;
        this.timeouts[timer]++;
        this.assertInterrupt(CHANNELS[timer]);
    }

    advance(cycles) {
        if (!Number.isSafeInteger(cycles) || cycles < 0) throw new RangeError('MFP-Taktzahl muss eine nichtnegative ganze Zahl sein');
        for (let timer = 0; timer < 4; timer++) {
            const control = this.control[timer];
            const predivide = MFP_PREDIVISORS[control & 7];
            if ((control & 8) || predivide === 0 || cycles === 0) continue;

            const total = this.prescaler[timer] + cycles;
            const ticks = Math.floor(total / predivide);
            this.prescaler[timer] = total % predivide;
            if (ticks === 0) continue;

            if (ticks < this.counter[timer]) {
                this.counter[timer] -= ticks;
                continue;
            }

            const reload = this.reload[timer] || 256;
            const afterFirst = ticks - this.counter[timer];
            const timeoutCount = 1 + Math.floor(afterFirst / reload);
            const remainder = afterFirst % reload;
            this.counter[timer] = reload - remainder;
            this.timeouts[timer] += timeoutCount;
            if (timeoutCount & 1) this.output[timer] ^= 1;
            this.assertInterrupt(CHANNELS[timer]);
        }
    }

    // MFP clocks until the first running timer reaches zero, Infinity if none counts time
    cyclesToNextTimeout() {
        let cycles = Infinity;
        for (let timer = 0; timer < 4; timer++) {
            const control = this.control[timer];
            const predivide = MFP_PREDIVISORS[control & 7];
            if (!(control & 8) && predivide > 0) cycles = Math.min(cycles, this.counter[timer] * predivide - this.prescaler[timer]);
        }
        return cycles;
    }

    pulse(timer) {
        timer = timerIndex(timer);
        if (!(this.control[timer] & 8)) return;
        if (this.counter[timer] > 1) {
            this.counter[timer]--;
            return;
        }
        this.counter[timer] = this.reload[timer] || 256;
        this.timeout(timer);
    }
}
