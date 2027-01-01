// Der C64 ohne Ton: 6510, CIA, VIC-II-Takt und der Ablauf eines PSID- oder RSID-Stücks.
// Jeder C64-Kern hängt seinen eigenen Klangchip an diese Maschine; clock() rechnet einen Takt von beiden.

import { CPU6502 } from './cpu6502.js';

export const C64_CLOCK_HZ = { PAL: 985248, NTSC: 1022727 };
const FRAME_CYCLES = { PAL: 19656, NTSC: 17095 };
const IDLE_START = 0xFFE0, IDLE_END = 0xFFE3; // Warteschleife: CLI, JMP $FFE0
const PLAY_WRAPPER = 0xFFD0;                  // sichert A/X/Y, ruft Play auf, RTI
const INIT_CYCLE_LIMIT = 250000;
const DEFAULT_FRAMES = 7500;

export class C64Machine {
    // chip: braucht clock(), writeReg(reg, value) und voices[2].waveOut8Bit / env8Bit für $D41B und $D41C
    constructor(chip) {
        this.chip = chip;
        this.cpu = new CPU6502(chip);
        this.tune = null;
        this.system = 'PAL';
        this.clockHz = C64_CLOCK_HZ.PAL;
        this.frameCycles = FRAME_CYCLES.PAL;
        this.cyclesLeft = 0;
        this.usesCiaTimer = false;
        this.playPending = false;
        this.isPlayRunning = false;
        // Die Anzeigezeit läuft immer mit 50 Hz, unabhängig von der Play-Rate des Stücks.
        this.frame = 0;
        this.maxFrames = DEFAULT_FRAMES;
        this.frameClock = 0;
        // Nur Anzeige und Messwerkzeuge; zählt seit dem Start des Stücks.
        this.counters = { play: 0, irq: 0, nmi: 0, instructions: 0 };
    }

    get isLoaded() { return this.tune !== null; }
    get playAddress() { return this.tune ? this.tune.playAddress : 0; }

    load(message) {
        this.tune = {
            code: message.c64Code,
            loadAddress: message.loadAddress,
            initAddress: message.initAddress,
            playAddress: message.playAddress,
            speed: message.speed,
            isRsid: !!message.isRsid
        };
        this.system = message.clockSystem === 'NTSC' ? 'NTSC' : 'PAL';
        this.clockHz = C64_CLOCK_HZ[this.system];
        this.frameCycles = FRAME_CYCLES[this.system];
        this.cpu = new CPU6502(this.chip);
        this.cpu.setVideoStandard(this.system);
        this.cpu.setExtraSidAddresses(message.extraSidAddresses || []);
    }

    attachChip(chip) {
        this.chip = chip;
        this.cpu.sid = chip;
    }

    // Ruft Init auf und lässt die Maschine laufen, bis es zurückkehrt oder in eine eigene Schleife geht.
    start(songIndex, maxFrames) {
        const { cpu, tune } = this;
        const song = songIndex & 0xFF;
        cpu.reset(tune.loadAddress, tune.code, tune.initAddress, tune.playAddress, tune.isRsid);
        cpu.a = song;
        cpu.x = song;
        cpu.y = 0;
        this.returnToIdle();
        cpu.pc = tune.initAddress;
        this.cyclesLeft = 0;

        for (let left = INIT_CYCLE_LIMIT; left > 0 && !this.isIdle(); left--) {
            cpu.clockHardware(1);
            this.chip.clock();
            this.stepProcessor(false);
        }
        // Wer absichtlich in eine Vordergrundschleife gegangen ist, bleibt dort.
        if (this.isIdle() || cpu.pc === 0) {
            cpu.pc = IDLE_START;
            cpu.p &= ~0x04;
        }

        this.usesCiaTimer = ((tune.speed >> Math.min(31, song)) & 1) !== 0;
        if (this.usesCiaTimer) cpu.cia1CtrlA |= 0x01;
        cpu.frameWrapped = false; // ein Bildwechsel während Init löst kein Play aus
        this.playPending = false;
        this.isPlayRunning = false;
        this.frame = 0;
        this.frameClock = 0;
        this.maxFrames = Number.isFinite(maxFrames) && maxFrames > 0 ? maxFrames : DEFAULT_FRAMES;
        this.counters.play = this.counters.irq = this.counters.nmi = this.counters.instructions = 0;
    }

    isIdle() { return this.cpu.pc >= IDLE_START && this.cpu.pc <= IDLE_END; }

    returnToIdle() {
        this.cpu.push((IDLE_START - 1) >> 8);
        this.cpu.push((IDLE_START - 1) & 0xFF);
    }

    clock() {
        const { cpu } = this;
        cpu.clockHardware(1);
        this.chip.clock();

        this.frameClock += 50;
        if (this.frameClock >= this.clockHz) {
            this.frameClock -= this.clockHz;
            this.frame = (this.frame + 1) % this.maxFrames;
        }

        if (this.tune.playAddress !== 0) {
            if (cpu.frameWrapped) {
                cpu.frameWrapped = false;
                if (!this.usesCiaTimer) this.playPending = true;
            }
            if (this.usesCiaTimer && cpu.cia1TimerAUnderflowed) {
                cpu.cia1TimerAUnderflowed = false;
                this.playPending = true;
            }
        }
        this.stepProcessor(true);
    }

    stepProcessor(canPlay) {
        const { cpu } = this;
        if (this.cyclesLeft === 2) cpu.pollInterrupts();
        if (!cpu.canAdvanceCycle(this.cyclesLeft)) return;
        if (this.cyclesLeft > 0) {
            this.cyclesLeft = cpu.advanceCycle(this.cyclesLeft);
            return;
        }

        if (canPlay && (this.playPending || this.isPlayRunning)) {
            if (this.isIdle()) {
                if (this.isPlayRunning) {
                    // Der Aufrufer bestätigt den Interrupt erst nach Play: Was währenddessen kam, ist verloren.
                    this.isPlayRunning = false;
                    this.playPending = false;
                } else {
                    this.playPending = false;
                    this.isPlayRunning = true;
                    cpu.sp = 0xFF;
                    this.returnToIdle();
                    cpu.p |= 0x04; // Play läuft wie in einem Interrupt mit gesperrten IRQs
                    cpu.pc = this.tune.playAddress;
                    this.cyclesLeft = 6 - 1;
                    this.counters.play++;
                    this.counters.instructions++;
                    return;
                }
            } else if (this.playPending && (cpu.p & 0x04) === 0 && cpu.sp > 0x60) {
                // Play als Interrupt über einer laufenden Vordergrundschleife, etwa Galways Digis in Arkanoid
                this.playPending = false;
                cpu.push(cpu.pc >> 8);
                cpu.push(cpu.pc & 0xFF);
                cpu.push((cpu.p & 0xEF) | 0x20);
                cpu.p |= 0x04;
                cpu.pc = PLAY_WRAPPER;
                this.cyclesLeft = 7 - 1;
                this.counters.play++;
                this.counters.instructions++;
                return;
            }
        }

        if (cpu.nmiAccepted) {
            cpu.nmiAccepted = false;
            cpu.triggerHardwareNmi();
            this.cyclesLeft = 7 - 1;
            this.counters.nmi++;
        } else if (cpu.irqAccepted) {
            cpu.irqAccepted = false;
            cpu.triggerHardwareIrq();
            this.cyclesLeft = 7 - 1;
            this.counters.irq++;
        } else {
            this.cyclesLeft = cpu.beginInstruction();
            this.counters.instructions++;
        }
    }
}
