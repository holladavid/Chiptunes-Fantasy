// Spielt SNDH-Dateien mit ihrem eigenen 68000-Code auf einem kleinen Atari ST: 68000, MFP, RAM und der Port
// des YM2149. Die CPU läuft Befehl für Befehl mit den Zeiten des ST (auf Vierertakte gerundet, Wartetakte an
// den langsamen Chips). Wartet sie nur, springt die Zeit zum nächsten Interrupt.
//
// Jeder Schreibzugriff auf den Soundchip geht mit seinem Zeitpunkt an writeYm(clock, register, value, isTimer);
// clock zählt Takte des YM2149 seit dem Start.

import { AtariStBus } from './atari-st-bus.js';
import { CPU_CLOCKS_PER_YM_CLOCK } from './atari-timing.js';
import {
    MFP_CLOCK, MFP_PREDIVISORS, MFP_TIMER_A, MFP_TIMER_B, MFP_TIMER_C,
} from './mfp68901.js';

export const SNDH_LOAD_ADDRESS = 0x10000;
export const SNDH_RAM_SIZE = 4 * 1024 * 1024;
export const SNDH_MAX_FILE_SIZE = 3 * 1024 * 1024;
export const SNDH_INIT_INSTRUCTION_LIMIT = 20_000_000; // Init darf Samples entpacken/umrechnen
export const SNDH_PLAY_INSTRUCTION_LIMIT = 250_000;
export const SNDH_EXIT_INSTRUCTION_LIMIT = 2_000_000;

const HANDLER_ADDRESS = 0x800;
const EMPTY_HANDLER_ADDRESS = 0x840;
const IDLE_ADDRESS = 0x880;
const HOST_COUNTER_ADDRESS = 0x890; // zählt die Timer-Interrupts bis zum nächsten Aufruf der Musik
const LARGEST_HOST_DIVIDER = 4;
const SUPERVISOR_STACK = SNDH_RAM_SIZE - 0x1000;
const USER_STACK = SUPERVISOR_STACK - 0x1000;
const CALL_SENTINEL = 0xFFFFF0;
const TIMER_SOURCES = ['TA', 'TB', 'TC', 'TD'];
const TIMER_CHANNELS = [13, 8, 5, 4];
const CAPTAIN_BLOOD_FILE_SIZE = 186906;
const CAPTAIN_BLOOD_CRC32 = 0xBAA33DF7;
let crc32Table = null;

function crc32(bytes) {
    if (!crc32Table) {
        crc32Table = new Uint32Array(256);
        for (let value = 0; value < 256; value++) {
            let entry = value;
            for (let bit = 0; bit < 8; bit++) entry = (entry >>> 1) ^ (entry & 1 ? 0xEDB88320 : 0);
            crc32Table[value] = entry >>> 0;
        }
    }
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) crc = crc32Table[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Grazey's Captain Blood conversion declares STE, but its measured driver uses
// only the STF YM2149 and MFP. Admit exactly those audited original bytes; every
// other STE declaration keeps the controlled UNSUPPORTED_HARDWARE rejection.
function hasVerifiedStfOnlySteDeclaration(track) {
    return track.fileSize === CAPTAIN_BLOOD_FILE_SIZE
        && track.title === 'Captain Blood'
        && track.composer === 'Jean-Michel Jarre'
        && crc32(track.data) === CAPTAIN_BLOOD_CRC32;
}

export class SndhPlaybackError extends Error {
    constructor(code, message, cause = null) {
        super(message);
        this.name = 'SndhPlaybackError';
        this.code = code;
        if (cause) this.cause = cause;
    }
}

function fail(code, message) {
    throw new SndhPlaybackError(code, message);
}

function requireInteger(value, minimum, maximum, label) {
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
        fail('INVALID_OPTION', `${label} muss eine ganze Zahl zwischen ${minimum} und ${maximum} sein`);
    }
    return value;
}

function assertSupportedHardware(track) {
    const flags = track.flags || {};
    if (flags.ste && !hasVerifiedStfOnlySteDeclaration(track)) {
        fail('UNSUPPORTED_HARDWARE', 'SNDH benötigt nicht unterstützte Hardware: STE-Hardware');
    }
    // 'digital' (FLAG g) blockiert bewusst nicht: Samples über den YM2149 brauchen
    // nur YM und MFP-Timer. Andere STE-Deklarationen und DMA bleiben abgelehnt.
    const unsupported = [
        ['hbl', 'HBL-Timing'],
        ['lmc1992', 'LMC1992'],
        ['aga', 'Amiga/AGA'],
        ['dsp', 'Falcon-DSP'],
        ['blitter', 'Blitter'],
        ['cpu68020', '68020'],
        ['filters', 'Falcon-Filter'],
        ['stereo', 'DMA-Stereo'],
    ];
    for (const [key, label] of unsupported) {
        if (flags[key]) fail('UNSUPPORTED_HARDWARE', `SNDH benötigt nicht unterstützte Hardware: ${label}`);
    }
    if (flags.dmaRate) fail('UNSUPPORTED_HARDWARE', 'SNDH benötigt nicht unterstützte DMA-Wiedergabe');
}

// Der MFP teilt grob. Viele Raten trifft er nur genau, wenn er ein Vielfaches davon erzeugt und der Wirt jeden
// zweiten, dritten oder vierten Interrupt weitergibt: 50 Hz gibt es so auf die Millisekunde genau.
export function chooseMfpTimerDivider(frequencyHz) {
    if (!Number.isFinite(frequencyHz) || frequencyHz <= 0) fail('INVALID_TIMER_RATE', 'ungültige SNDH-Timerfrequenz');
    let best = null;
    for (let divider = 1; divider <= LARGEST_HOST_DIVIDER; divider++) {
        for (let control = 1; control < MFP_PREDIVISORS.length; control++) {
            const predivide = MFP_PREDIVISORS[control];
            const data = Math.max(1, Math.min(256, Math.round(MFP_CLOCK / (predivide * frequencyHz * divider))));
            const actualHz = MFP_CLOCK / (predivide * data * divider);
            const errorHz = Math.abs(actualHz - frequencyHz);
            if (!best || errorHz < best.errorHz - 1e-9) best = { control, predivide, data, dataRegister: data & 0xFF, divider, frequencyHz: actualHz, errorHz };
        }
    }
    return best;
}

export class SndhMachine {
    constructor(track, options = {}) {
        if (!track || track.format !== 'SNDH' || !(track.data instanceof Uint8Array)) {
            fail('INVALID_TRACK', 'SNDH-Maschine erwartet eine geparste SNDH-Datei');
        }
        if (track.data.length > SNDH_MAX_FILE_SIZE || SNDH_LOAD_ADDRESS + track.data.length >= USER_STACK) {
            fail('FILE_TOO_LARGE', `SNDH-Datei überschreitet das Speicherlimit von ${SNDH_MAX_FILE_SIZE} Bytes`);
        }
        assertSupportedHardware(track);

        this.track = track;
        this.subtune = requireInteger(options.subtune ?? track.defaultSubtune ?? 1, 1, track.subtuneCount, 'Subtune');
        this.initInstructionLimit = requireInteger(options.initInstructionLimit ?? SNDH_INIT_INSTRUCTION_LIMIT, 1, 20_000_000, 'Init-Instruktionslimit');
        this.playInstructionLimit = requireInteger(options.playInstructionLimit ?? SNDH_PLAY_INSTRUCTION_LIMIT, 1, 2_000_000, 'Play-Instruktionslimit');
        this.exitInstructionLimit = requireInteger(options.exitInstructionLimit ?? SNDH_EXIT_INSTRUCTION_LIMIT, 1, 20_000_000, 'Exit-Instruktionslimit');
        const declaredLength = options.length ?? track.subtunes[this.subtune - 1]?.frames ?? 0;
        this.totalFrames = declaredLength === null || declaredLength === undefined ? 0 : declaredLength;
        if (!Number.isFinite(this.totalFrames) || this.totalFrames < 0) fail('INVALID_DURATION', 'ungültige SNDH-Länge');
        this.totalFrames = Math.max(0, Math.round(this.totalFrames));

        this.writeYm = options.writeYm || (() => {});
        this.bus = new AtariStBus({ ramSize: SNDH_RAM_SIZE, region: this.vblRegion() });
        this.cpu = this.bus.cpu;
        this.cpuClock = 0; // Takte seit dem Start der Wiedergabe
        // Schreibzugriffe eines Befehls; ihr Zeitpunkt steht erst fest, wenn er fertig ist.
        this.ymWrites = [];
        this.currentFrame = 0;
        this.playCount = 0;
        this.replayActive = false;
        this.playbackInstructionStart = 0;
        this.finished = false;
        this.exited = false;
        this.timerProgramming = null;
        this.timerIrqCounts = new Int32Array(4);
        const acknowledgeInterrupt = this.cpu.onInterruptAcknowledge;
        this.cpu.onInterruptAcknowledge = level => {
            if (level === 6) {
                const vector = this.bus.mfp.getInterruptVector();
                const timer = TIMER_CHANNELS.indexOf(vector - 0x40);
                if (timer >= 0) {
                    this.timerIrqCounts[timer]++;
                    if (timer !== this.timerProgramming?.timer && this.timerRoutineStack === 0) this.timerRoutineStack = this.cpu.a[7] >>> 0;
                }
            }
            return acknowledgeInterrupt(level);
        };
        this.timerRoutineStack = 0; // Stapelzeiger beim Eintritt in eine Zusatztimer-Routine, sonst 0
        this.bus.onYmWrite = (register, value) => this.ymWrites.push(register << 8 | value);
        this.bus.onYmReset = () => { for (let register = 0; register < 16; register++) this.ymWrites.push(register << 8); };

        this.gemdosHeapNext = (SNDH_LOAD_ADDRESS + track.data.length + 3) & ~3;
        this.gemdosHeapLimit = USER_STACK;
        this.gemdosAllocatedBytes = 0;
        this.gemdosAllocations = new Map();

        this.cpu.onTrap = trapNumber => {
            if (trapNumber === 1) return this.handleGemdosTrap();
            if (trapNumber === 13) return this.handleBiosTrap();
            if (trapNumber === 14) return this.handleXbiosTrap();
            fail('UNSUPPORTED_TRAP', `SNDH ruft nicht unterstützten TRAP #${trapNumber} auf`);
        };
        this.restart(true);
    }

    restart(skipRamZero = false) {
        if (!skipRamZero) this.bus.ram.fill(0);
        this.bus.videoAddress = 0;
        this.bus.resolution = 0;
        this.bus.vblCount = 0;
        this.bus.resetPeripherals();
        this.bus.mfp.configureTosTimerC();
        this.bus.setRegion(this.vblRegion());
        this.bus.pollInterrupts();

        this.currentFrame = 0;
        this.playCount = 0;
        this.replayActive = false;
        this.playbackInstructionStart = 0;
        this.cpuClock = 0;
        this.finished = false;
        this.exited = false;
        this.timerProgramming = null;
        this.timerRoutineStack = 0;
        this.timerIrqCounts.fill(0);
        this.gemdosHeapNext = (SNDH_LOAD_ADDRESS + this.track.data.length + 3) & ~3;
        this.gemdosAllocatedBytes = 0;
        this.gemdosAllocations.clear();

        this.bus.load(SNDH_LOAD_ADDRESS, this.track.data);
        this.installHostCode();
        this.resetCpuState();
        this.cpu.d[0] = this.subtune;
        this.invoke(this.track.entryPoints.init + SNDH_LOAD_ADDRESS, this.initInstructionLimit, 'INIT');
        this.configureReplayInterrupt();
        this.flushYmWrites();
        this.resetForPlayback();
    }

    handleBiosTrap() {
        const stack = this.cpu.a[7] >>> 0;
        const functionNumber = this.bus.read(stack, 1);
        if (functionNumber !== 5) {
            fail('UNSUPPORTED_BIOS', `SNDH ruft nicht unterstützte BIOS-Funktion ${functionNumber} auf`);
        }
        // Setexc(Nummer, Vektor): liefert den alten Vektor, -1 heißt nur lesen.
        const address = (this.bus.read(stack + 2, 1) & 0xFF) * 4;
        const vector = this.bus.read(stack + 4, 2) >>> 0;
        this.cpu.d[0] = this.bus.read(address, 2);
        if (vector !== 0xFFFFFFFF) this.bus.write(address, 2, vector);
        return true;
    }

    handleXbiosTrap() {
        const stack = this.cpu.a[7] >>> 0;
        const word = offset => this.bus.read(stack + offset, 1);
        const long = offset => this.bus.read(stack + offset, 2) >>> 0;
        const functionNumber = word(0);
        switch (functionNumber) {
            case 26: this.setMfpInterrupt(word(2) & 15, false); break; // Jdisint
            case 27: this.setMfpInterrupt(word(2) & 15, true); break;  // Jenabint
            case 28: { // Giaccess(Daten, Register): Bit 7 im Register heißt schreiben
                const data = word(2), register = word(4);
                this.bus.writeByte(0xFF8800, register & 0x0F);
                if (register & 0x80) this.bus.writeByte(0xFF8802, data & 0xFF);
                this.cpu.d[0] = this.bus.readByte(0xFF8800);
                break;
            }
            case 29: this.updatePortA(word(2), 0); break;    // Offgibit: UND-Maske
            case 30: this.updatePortA(0xFF, word(2)); break; // Ongibit: ODER-Maske
            case 31: this.xbtimer(word(2) & 3, word(4) & 0xFF, word(6) & 0xFF, long(8)); break;
            case 38: // Supexec: das RTS der Routine kehrt hinter den TRAP zurück
                this.cpu.push(2, this.cpu.pc);
                this.cpu.pc = long(2);
                break;
            default:
                fail('UNSUPPORTED_XBIOS', `SNDH ruft nicht unterstützte XBIOS-Funktion ${functionNumber} auf`);
        }
        return true;
    }

    updatePortA(andMask, orMask) {
        this.bus.writeByte(0xFF8800, 14);
        this.bus.writeByte(0xFF8802, (this.bus.readByte(0xFF8800) & andMask) | orMask);
    }

    setMfpInterrupt(channel, enabled) {
        const bit = 1 << (channel & 7);
        for (const port of channel >= 8 ? [0x07, 0x13] : [0x09, 0x15]) {
            const value = this.bus.readByte(0xFFFA00 | port);
            this.bus.writeByte(0xFFFA00 | port, enabled ? value | bit : value & ~bit);
        }
    }

    setTimerControl(timer, control) {
        if (timer === MFP_TIMER_A) this.bus.writeByte(0xFFFA19, control);
        else if (timer === MFP_TIMER_B) this.bus.writeByte(0xFFFA1B, control);
        else {
            const current = this.bus.readByte(0xFFFA1D);
            this.bus.writeByte(0xFFFA1D, timer === MFP_TIMER_C
                ? (current & 0x0F) | ((control & 7) << 4)
                : (current & 0xF0) | (control & 7));
        }
    }

    xbtimer(timer, control, data, vector) {
        const channel = TIMER_CHANNELS[timer];
        this.setTimerControl(timer, 0);
        this.bus.writeByte(0xFFFA00 | [0x1F, 0x21, 0x23, 0x25][timer], data);
        this.bus.write((0x40 + channel) * 4, 2, vector);
        this.setMfpInterrupt(channel, true);
        this.setTimerControl(timer, control);
    }

    handleGemdosTrap() {
        const stack = this.cpu.a[7] >>> 0;
        const functionNumber = this.bus.read(stack, 1);
        // Super: der Host läuft durchgehend im Supervisor-Modus, der Stack bleibt.
        if (functionNumber === 0x20) {
            const mode = this.bus.read(stack + 2, 2);
            this.cpu.d[0] = mode === 1 ? -1 : mode === 0 ? this.cpu.a[7] : 0;
            return true;
        }
        if (functionNumber === 0x49) {
            const address = this.bus.read(stack + 2, 2);
            if (!this.gemdosAllocations.has(address)) {
                fail('INVALID_GEMDOS_FREE', `GEMDOS Mfree für unbekannten oder bereits freigegebenen Block $${address.toString(16)}`);
            }
            this.gemdosAllocations.delete(address);
            this.cpu.d[0] = 0;
            return true;
        }
        if (functionNumber !== 0x48) {
            fail('UNSUPPORTED_GEMDOS', `SNDH ruft nicht unterstützte GEMDOS-Funktion $${functionNumber.toString(16)} auf`);
        }
        const size = this.bus.read(stack + 2, 2);
        if (size === 0) fail('UNSUPPORTED_GEMDOS', 'GEMDOS Malloc(0) wird nicht unterstützt');
        const address = this.gemdosHeapNext;
        const end = address + size;
        const alignedEnd = (end + 3) & ~3;
        if (!Number.isSafeInteger(end) || alignedEnd > this.gemdosHeapLimit) {
            fail('GEMDOS_MEMORY_LIMIT', `GEMDOS Malloc für ${size} Bytes überschreitet den geschützten SNDH-RAM-Bereich`);
        }
        this.gemdosHeapNext = alignedEnd;
        this.gemdosAllocatedBytes += alignedEnd - address;
        this.gemdosAllocations.set(address, alignedEnd - address);
        this.cpu.d[0] = address;
        // Like a TOS service return, leave arguments for the original caller's
        // ADDQ/LEA cleanup. The invoke() stack-balance check still applies.
        return true;
    }

    vblRegion() {
        if (this.track.timing.source !== '!V') return 'PAL';
        if (this.track.timing.frequencyHz === 50) return 'PAL';
        if (this.track.timing.frequencyHz === 60) return 'NTSC';
        fail('UNSUPPORTED_VBL_RATE', 'VBL-SNDH unterstützt ausschließlich 50 oder 60 Hz');
        return 'PAL';
    }

    installHostCode() {
        // Ohne Betriebssystem führt jeder Vektor zuerst in eine leere Routine. Init trägt dann seine eigenen ein.
        this.bus.load(EMPTY_HANDLER_ADDRESS, Uint8Array.of(0x4E, 0x73));
        for (let vector = 2; vector < 0x50; vector++) this.bus.write(vector * 4, 2, EMPTY_HANDLER_ADDRESS);
        this.bus.load(IDLE_ADDRESS, Uint8Array.of(0x60, 0xFE)); // idle: BRA.S *; STOP and interrupts remain usable
    }

    // Interruptroutine des Wirts: ruft die Musik bei jedem divider-ten Interrupt. Ein Treiber kann den MFP auf
    // quittierte Interrupts umstellen; die Quittung kommt darum vor dem Aufruf, sonst stünden die Zusatztimer still.
    installReplayHandler(divider, channel = -1) {
        const playAddress = (SNDH_LOAD_ADDRESS + this.track.entryPoints.play) >>> 0;
        const counting = divider === 1 ? [] : [
            0x53, 0x78, HOST_COUNTER_ADDRESS >> 8, HOST_COUNTER_ADDRESS & 0xFF,             // SUBQ.W #1,Zähler
            0x66, 0x0C,                                                                     // BNE.S zum RTE
            0x31, 0xFC, 0, divider, HOST_COUNTER_ADDRESS >> 8, HOST_COUNTER_ADDRESS & 0xFF, // MOVE.W #divider,Zähler
        ];
        const acknowledging = channel < 0 ? [] : [
            0x11, 0xFC, 0, ~(1 << (channel & 7)) & 0xFF, 0xFA, channel >= 8 ? 0x0F : 0x11,  // MOVE.B #~bit,ISR
        ];
        const code = [
            ...acknowledging, ...counting,
            0x4E, 0xB9, playAddress >>> 24, playAddress >>> 16, playAddress >>> 8, playAddress, // JSR
            0x4E, 0x73,                                                                         // RTE
        ];
        this.bus.load(HANDLER_ADDRESS, Uint8Array.from(code, byte => byte & 0xFF));
        this.playCallAddress = HANDLER_ADDRESS + code.length - 8;
        this.bus.write(HOST_COUNTER_ADDRESS, 1, divider);
    }

    resetCpuState() {
        const cpu = this.cpu;
        cpu.d.fill(0);
        cpu.a.fill(0);
        cpu.sr_sys = 0x2700;
        cpu.ccr = 0;
        cpu.a[7] = SUPERVISOR_STACK;
        cpu.usp = USER_STACK;
        cpu.pc = IDLE_ADDRESS;
        cpu.stopped = false;
        cpu.instructions = 0;
        cpu.lastCycles = 4;
        for (let level = 1; level <= 7; level++) cpu.clearInterrupt(level);
    }

    invoke(address, limit, phase) {
        const cpu = this.cpu;
        const startSp = cpu.a[7];
        this.bus.waitClocks = 0;
        cpu.push(2, CALL_SENTINEL);
        cpu.pc = address;
        const end = cpu.instructions + limit;
        try {
            while (cpu.pc !== CALL_SENTINEL) {
                if (cpu.stopped) fail(`${phase}_STOPPED`, `${phase}-Routine hält die CPU an, ohne zurückzukehren`);
                this.bus.advanceCpuTime(this.executeInstruction());
                if (cpu.instructions > end) fail(`${phase}_INSTRUCTION_LIMIT`, `${phase}-Routine überschreitet ${limit} Befehle`);
            }
            if (cpu.a[7] !== startSp) fail(`${phase}_STACK_UNBALANCED`, `${phase}-Routine lässt den Stack unausgeglichen`);
        } catch (error) {
            if (error instanceof SndhPlaybackError) throw error;
            throw new SndhPlaybackError(`${phase}_FAILED`, `${phase}-Routine konnte nicht ausgeführt werden: ${error.message}`, error);
        }
    }

    // Timer, die neben dem Takt der Musik eigene Routinen aufrufen: SID-Stimmen, Sync-Buzzer, Samples.
    get auxiliaryTimers() {
        const { mfp } = this.bus;
        return TIMER_SOURCES.filter((name, timer) => {
            const channel = TIMER_CHANNELS[timer];
            const bit = 1 << (channel & 7);
            const isEnabled = (mfp.regs[channel >= 8 ? 0x07 : 0x09] & mfp.regs[channel >= 8 ? 0x13 : 0x15] & bit) !== 0;
            return isEnabled && timer !== this.timerProgramming?.timer && this.bus.read((0x40 + channel) * 4, 2) !== EMPTY_HANDLER_ADDRESS;
        });
    }

    configureReplayInterrupt() {
        const source = this.track.timing.source;
        if (source === '!V') {
            this.installReplayHandler(1);
            this.bus.write(28 * 4, 2, HANDLER_ADDRESS);
            this.bus.verticalBlankPending = false;
            this.bus.vblPhase = 0;
            this.bus.vblCount = 0;
            this.bus.pollInterrupts();
            return;
        }

        const timer = TIMER_SOURCES.indexOf(source);
        if (timer < 0) fail('UNSUPPORTED_TIMER', `nicht unterstützte SNDH-Taktquelle ${source}`);
        const channel = TIMER_CHANNELS[timer];
        const vector = 0x40 + channel;
        const program = chooseMfpTimerDivider(this.track.timing.frequencyHz);
        this.timerProgramming = { timer, channel, vector, ...program };
        this.installReplayHandler(program.divider, channel);
        this.bus.write(vector * 4, 2, HANDLER_ADDRESS);

        // Den Takt der Musik stellt der Wirt ein. Alle anderen Timer laufen so weiter, wie Init sie hinterlassen hat.
        this.bus.writeByte(0xFFFA17, 0x40 | (this.bus.readByte(0xFFFA17) & 0x08));
        this.setTimerControl(timer, 0);
        this.bus.writeByte(0xFFFA1F + timer * 2, program.dataRegister);
        this.setMfpInterrupt(channel, true);
        this.setTimerControl(timer, program.control);
        this.bus.pollInterrupts();
    }

    resetForPlayback() {
        this.cpu.clearInterrupt(4);
        this.cpu.clearInterrupt(6);
        this.cpu.sr = 0x2000;
        this.cpu.pc = IDLE_ADDRESS;
        this.cpu.stopped = false;
        this.replayActive = false;
        this.timerIrqCounts.fill(0);
        this.bus.pollInterrupts();
    }

    // Spielt, bis der YM2149 endClock erreicht hat oder das Stück zu Ende ist.
    runTo(endClock) {
        const { cpu, bus } = this;
        const end = endClock * CPU_CLOCKS_PER_YM_CLOCK;
        while (this.cpuClock < end && !this.finished) {
            const isWaiting = cpu.stopped || cpu.pc === IDLE_ADDRESS;
            if (isWaiting && cpu.pendingInterruptLevel === 0) {
                const clocks = Math.min(bus.clocksToNextEvent(), Math.ceil(end - this.cpuClock));
                bus.advanceCpuTime(clocks);
                this.cpuClock += clocks;
                continue;
            }
            this.step();
        }
    }

    // Dauer in CPU-Takten: Der ST teilt sich den Speicher mit dem Bild, jeder Befehl endet auf einem Vielfachen von 4.
    executeInstruction() {
        const { cpu, bus } = this;
        cpu.step();
        const clocks = ((cpu.lastCycles + 3) & ~3) + bus.waitClocks;
        bus.waitClocks = 0;
        bus.hasYmWait = false;
        return clocks;
    }

    // Führt einen Befehl aus oder nimmt einen Interrupt an.
    step() {
        const { cpu, bus } = this;
        // Every original interrupt routine is bounded, not only the host's
        // declared replay handler. Reset the budget only while idle.
        if (cpu.pc === IDLE_ADDRESS) this.playbackInstructionStart = cpu.instructions;
        if (cpu.pc === this.playCallAddress) this.replayActive = true;
        let clocks;
        try {
            clocks = this.executeInstruction();
        } catch (error) {
            if (error instanceof SndhPlaybackError) throw error;
            throw new SndhPlaybackError('PLAY_FAILED', `68000-Wiedergabe bei PC=$${cpu.pc.toString(16)} fehlgeschlagen: ${error.message}`, error);
        }
        this.cpuClock += clocks;
        if (this.ymWrites.length > 0) this.flushYmWrites();
        bus.advanceCpuTime(clocks);
        // Mit dem RTE der Zusatztimer-Routine liegt der Stapelzeiger wieder am alten Ort.
        if (this.timerRoutineStack !== 0 && (cpu.a[7] >>> 0) >= this.timerRoutineStack) this.timerRoutineStack = 0;

        if (cpu.pc !== IDLE_ADDRESS) {
            if (cpu.instructions - this.playbackInstructionStart > this.playInstructionLimit) {
                fail('PLAY_INSTRUCTION_LIMIT', `Replay-/Interrupt-Routine überschreitet ${this.playInstructionLimit} Befehle`);
            }
        } else if (this.replayActive && !cpu.stopped) {
            this.replayActive = false;
            this.currentFrame++;
            this.playCount++;
            if (this.totalFrames > 0 && this.currentFrame >= this.totalFrames) this.finished = true;
        }
    }

    // Die Daten stehen mit dem letzten Buszugriff am Chip, vier Takte vor dem Ende des Befehls.
    flushYmWrites() {
        const clock = Math.max(0, this.cpuClock - 4) / CPU_CLOCKS_PER_YM_CLOCK;
        for (const write of this.ymWrites) this.writeYm(clock, write >> 8, write & 0xFF, this.timerRoutineStack !== 0);
        this.ymWrites.length = 0;
    }

    exit() {
        if (this.exited) return;
        this.cpu.stopped = false;
        this.cpu.clearInterrupt(4);
        this.cpu.clearInterrupt(6);
        this.cpu.sr = 0x2700;
        this.cpu.a[7] = SUPERVISOR_STACK;
        this.invoke(this.track.entryPoints.exit + SNDH_LOAD_ADDRESS, this.exitInstructionLimit, 'EXIT');
        this.flushYmWrites();
        this.exited = true;
        this.finished = true;
    }
}
