// Minimal 24-bit Atari ST machine bus for original 68000 replay code.
// This is deliberately not a complete ST chipset: RAM, the YM2149 port, MFP and the
// timing/video state used by SNDH drivers are explicit; unmapped reads float high.
// The sound chip itself lives outside: onYmWrite passes every register write on.

import { CPU_CLOCKS_PER_LINE, LINES_PER_PICTURE, ST_CPU_CLOCK } from './atari-timing.js';
import { M68000 } from './m68k.js';
import { MFP68901, MFP_CLOCK, MFP_TIMER_B } from './mfp68901.js';

const TOP_BORDER = { PAL: 63, NTSC: 34 };
const PERIPHERAL_WAIT = 4; // the slow chips make the 68000 wait
const YM_REGISTER_MASKS = Uint8Array.of(255, 15, 255, 15, 255, 15, 31, 255, 31, 31, 31, 255, 255, 15, 255, 255);

function byteCount(size) {
    const bytes = size === 0 ? 1 : size === 1 ? 2 : size === 2 ? 4 : 0;
    if (!bytes) throw new RangeError('68000-Busgrößencode muss 0, 1 oder 2 sein');
    return bytes;
}

export class AtariStBus {
    constructor({ cpu = new M68000(), ramSize = 4 * 1024 * 1024, region = 'PAL' } = {}) {
        if (!Number.isInteger(ramSize) || ramSize < 0x10000 || ramSize > 0xFF0000) throw new RangeError('ungültige ST-RAM-Größe');
        this.ram = new Uint8Array(ramSize);
        this.cpu = cpu;
        this.ymRegisters = new Uint8Array(16);
        this.onYmWrite = null; // (register, value)
        this.onYmReset = null;
        this.waitClocks = 0;   // collected by the accesses of one instruction
        this.hasYmWait = false;
        this.mfp = new MFP68901();
        this.ymSelected = 0;
        this.videoAddress = 0;
        this.resolution = 0;
        this.vblPhase = 0;
        this.vblCount = 0;
        this.verticalBlankPending = false;
        this.mfpRemainder = 0;
        this.cpuClock = ST_CPU_CLOCK;
        this.setRegion(region);

        cpu.onBusRead = (address, size) => this.read(address, size);
        cpu.onBusWrite = (address, size, value) => this.write(address, size, value);
        cpu.onInterruptAcknowledge = level => {
            if (level === 6) return this.mfp.acknowledge();
            if (level === 4) { this.verticalBlankPending = false; return -1; }
            return -1;
        };
        cpu.onReset = () => this.resetPeripherals();
        this.mfp.configureTosTimerC();
        this.pollInterrupts();
    }

    setRegion(region) {
        if (region !== 'PAL' && region !== 'NTSC') throw new RangeError('ST-Region muss PAL oder NTSC sein');
        this.region = region;
        this.vblPeriod = CPU_CLOCKS_PER_LINE * LINES_PER_PICTURE[region];
    }

    resetPeripherals() {
        this.ymRegisters.fill(0);
        this.onYmReset?.();
        this.mfp.reset();
        this.ymSelected = 0;
        this.vblPhase = 0;
        this.verticalBlankPending = false;
        this.mfpRemainder = 0;
        this.pollInterrupts();
    }

    load(address, bytes) {
        address &= 0xFFFFFF;
        if (address < 0 || address + bytes.length > this.ram.length) throw new RangeError('ST-RAM-Bereich überschritten');
        this.ram.set(bytes, address);
    }

    currentVideoAddress() {
        const topBorder = TOP_BORDER[this.region];
        const line = Math.floor(this.vblPhase / CPU_CLOCKS_PER_LINE);
        if (line < topBorder) return this.videoAddress;
        if (line >= topBorder + 200) return (this.videoAddress + 32000) & 0xFFFFFF;
        const linePhase = this.vblPhase - line * CPU_CLOCKS_PER_LINE;
        const inLineBytes = Math.max(0, Math.min(160, Math.floor((linePhase - 56) / 2) & ~1));
        const offset = (line - topBorder) * 160 + inLineBytes;
        return (this.videoAddress + offset) & 0xFFFFFF;
    }

    readByte(address) {
        address &= 0xFFFFFF;
        if (address < this.ram.length) return this.ram[address];

        if ((address & 0xFFFF00) === 0xFF8800) {
            this.waitForYm();
            return (address & 3) === 0 ? this.ymRegisters[this.ymSelected] & YM_REGISTER_MASKS[this.ymSelected] : 0xFF;
        }
        if ((address & 0xFFFFC0) === 0xFFFA00) {
            this.waitClocks += PERIPHERAL_WAIT;
            return this.mfp.read8(address & 0x3F);
        }

        const videoCounter = this.currentVideoAddress();
        switch (address) {
            case 0xFF8201: return (this.videoAddress >>> 16) & 0xFF;
            case 0xFF8203: return (this.videoAddress >>> 8) & 0xFF;
            case 0xFF8205: return (videoCounter >>> 16) & 0xFF;
            case 0xFF8207: return (videoCounter >>> 8) & 0xFF;
            case 0xFF8209: return videoCounter & 0xFF;
            case 0xFF820A: return this.region === 'PAL' ? 0x02 : 0x00;
            case 0xFF8260: return this.resolution;
            default: return 0xFF;
        }
    }

    writeByte(address, value) {
        address &= 0xFFFFFF;
        value &= 0xFF;
        if (address < this.ram.length) { this.ram[address] = value; return; }

        if ((address & 0xFFFF00) === 0xFF8800) {
            this.waitForYm();
            if ((address & 3) === 0) this.ymSelected = value & 0x0F;
            else if ((address & 3) === 2) {
                this.ymRegisters[this.ymSelected] = value;
                this.onYmWrite?.(this.ymSelected, value);
            }
            return;
        }

        if ((address & 0xFFFFC0) === 0xFFFA00) {
            this.waitClocks += PERIPHERAL_WAIT;
            this.mfp.write8(address & 0x3F, value);
            this.pollInterrupts();
            return;
        }

        switch (address) {
            case 0xFF8201:
                this.videoAddress = (this.videoAddress & 0x00FFFF) | (value << 16);
                return;
            case 0xFF8203:
                this.videoAddress = (this.videoAddress & 0xFF00FF) | (value << 8);
                return;
            case 0xFF8209:
                this.videoAddress = (this.videoAddress & 0xFFFF00) | value;
                return;
            case 0xFF820A:
                this.setRegion(value & 0x02 ? 'PAL' : 'NTSC');
                return;
            case 0xFF8260:
                this.resolution = value & 3;
                return;
        }
    }

    // One wait per instruction, however many bytes it moves.
    waitForYm() {
        if (this.hasYmWait) return;
        this.hasYmWait = true;
        this.waitClocks += PERIPHERAL_WAIT;
    }

    read(address, size) {
        if (address + 3 < this.ram.length) {
            const { ram } = this;
            if (size === 1) return ram[address] << 8 | ram[address + 1];
            if (size === 0) return ram[address];
            return (ram[address] << 24 | ram[address + 1] << 16 | ram[address + 2] << 8 | ram[address + 3]) >>> 0;
        }
        let value = 0;
        for (let index = 0, count = byteCount(size); index < count; index++) {
            value = value * 256 + this.readByte((address + index) & 0xFFFFFF);
        }
        return value >>> 0;
    }

    write(address, size, value) {
        const count = byteCount(size);
        // External buses transfer the most-significant byte first. This order
        // is observable on write-oriented ports: YM long writes select their
        // register at offset 0 before sending data at offset 2.
        for (let index = 0; index < count; index++) {
            const shift = (count - 1 - index) * 8;
            this.writeByte((address + index) & 0xFFFFFF, value >>> shift);
        }
    }

    // Convert the 8 MHz CPU timebase to exact integer MFP ticks. The residual
    // accumulator avoids drift when CPU work is supplied in small increments.
    // Timer B zählt im Event-Count-Modus Display Enable: eine Flanke je sichtbarer
    // Zeile. Liefert die Zahl der Flanken, die im Bild bis `phase` vergangen sind.
    displayEnableEdges(phase) {
        // AER Bit 3: 0 = Ende der sichtbaren Zeile, 1 = ihr Anfang.
        const offset = this.mfp.read8(0x03) & 0x08 ? 56 : 376;
        const lines = Math.floor((phase - offset) / CPU_CLOCKS_PER_LINE) + 1 - TOP_BORDER[this.region];
        return Math.max(0, Math.min(200, lines));
    }

    // CPU clocks until a timer runs out or the next picture begins. Nothing can wake the CPU before.
    clocksToNextEvent() {
        const mfpCycles = this.mfp.cyclesToNextTimeout();
        const untilTimer = Math.ceil((mfpCycles * this.cpuClock - this.mfpRemainder) / MFP_CLOCK);
        const countsLines = (this.mfp.regs[0x1B] & 0x0F) === 8;
        const untilVideo = countsLines ? CPU_CLOCKS_PER_LINE - this.vblPhase % CPU_CLOCKS_PER_LINE : this.vblPeriod - this.vblPhase;
        return Math.max(1, Math.min(untilTimer, untilVideo));
    }

    advanceCpuTime(cycles) {
        if (!Number.isSafeInteger(cycles) || cycles < 0) throw new RangeError('CPU-Taktzahl muss eine nichtnegative ganze Zahl sein');
        const mfpTime = this.mfpRemainder + cycles * MFP_CLOCK;
        const mfpCycles = Math.floor(mfpTime / this.cpuClock);
        this.mfpRemainder = mfpTime % this.cpuClock;
        this.mfp.advance(mfpCycles);

        const countsLines = (this.mfp.regs[0x1B] & 0x0F) === 8;
        const edgesBefore = countsLines ? this.displayEnableEdges(this.vblPhase) : 0;
        let frames = 0;
        const vblTime = this.vblPhase + cycles;
        if (vblTime >= this.vblPeriod) {
            frames = Math.floor(vblTime / this.vblPeriod);
            this.vblCount += frames;
            this.verticalBlankPending = true;
            this.vblPhase = vblTime % this.vblPeriod;
        } else this.vblPhase = vblTime;
        if (countsLines) {
            let edges = frames * 200 + this.displayEnableEdges(this.vblPhase) - edgesBefore;
            while (edges-- > 0) this.mfp.pulse(MFP_TIMER_B);
        }
        this.pollInterrupts();
    }

    pulseVbl() {
        this.vblCount++;
        this.verticalBlankPending = true;
        this.pollInterrupts();
    }

    pollInterrupts() {
        const mfpVector = this.mfp.getInterruptVector();
        if (mfpVector >= 0) this.cpu.requestInterrupt(6, mfpVector);
        else this.cpu.clearInterrupt(6);
        if (this.verticalBlankPending) this.cpu.requestInterrupt(4);
        else this.cpu.clearInterrupt(4);
    }
}
