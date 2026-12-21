// === js/worklets/c64/sid-exact.js ===
// =========================================================
// MOS 6581 SOUND INTERFACE DEVICE (SID) & 6502 CPU LOCKSTEP
// True Analog Master Edition (v1.5.0):
// - Re-Entrant 50Hz Play-IRQ Dispatching (Arkanoid Foreground Digi Fix)
// - 6510 Penultimate-Cycle RMW Dummy-Write Commit
// - 256-Phase Kaiser-Sinc Resampler (20kHz Passband, 96dB Design)
// - 2MHz Zero-Delay Feedback (ZDF) State-Space OTA Filter
// - Motherboard 16Hz C13 AC-Coupling & 16kHz Lowpass
// =========================================================

import { CPU6502 } from '../lib/cpu6502.js';
import { installTuneEnvironment } from '../lib/tune-environment.js';
import { SIDChip } from '../lib/sid-chip.js';
import { C64AnalogFilter } from '../lib/dsp-utils.js';
import { SidResampler } from '../lib/sid-resampler.js';
import { writeVisualSnapshotAudioFrame } from '../../audio/playback-timing.js';

class SIDProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.clock = 985248; // PAL Master Clock (Hz)
        this.sid = new SIDChip();

        this.sid.useJfetSaturation = true;
        this.cpu = new CPU6502(this.sid);
        this.c64Output = new C64AnalogFilter(sampleRate, 0.0);

        this.prgCode = null;
        this.loadAddr = 0;
        this.initAddress = 0;
        this.playAddress = 0;
        this.playSpeedCycles = 19656;
        this.songSpeedFlags = 0;

        this.isPlaying = false;
        this.wasPlaying = false;
        this.fadeVol = 0.0;
        this.fadeStep = 1.0 / Math.max(1, Math.round(0.010 * sampleRate)); // 10ms Anti-Click Ramp

        this.vblankTimer = 19656;
        this.currentFrame = 0;
        this.maxFrames = 7500;
        this.displayClockAccumulator = 0;
        this.hostPlayPending = false;

        this.temperature = 55.0;
        this.cpuCyclesRemaining = 0;

        this.visualView = new Float32Array(43);
        this.visCounter = 0;
        this.visSamplesAccum = 0;
        this.wasAudible = false;

        this.resampler = new SidResampler(this.clock, sampleRate);
        // STEP2(clock): PAL/NTSC from the PSID header flags; one resampler per clock (the polyphase bank is expensive to design)
        this.clockSystem = 'PAL';
        this.resamplerCache = new Map([[this.clock, this.resampler]]);

        this.diagEnabled = false;
        this.diagCycles = 0;
        this.diagInstructions = 0;
        this.diagTimer = 0.0;
        this.diagIrqCount = 0;
        this.diagNmiCount = 0;

        this.teleSamples = 0;
        this.telePlayCalls = 0;
        this.teleIrqCount = 0;
        this.teleNmiCount = 0;
        this.teleLastD418Writes = 0;
        this.teleForceEmit = false;
        this.teleLastSrc = '';
        this.teleLastHzQ = -1;
        this.teleLastLatch = -1;
        this.teleLastD418Q = -1;
        this.teleLastPsidHz = -1;

        this.port.onmessage = (e) => {
            const msg = e.data;

            if (msg.type === 'SET_TEMPERATURE') {
                this.temperature = Math.min(75, Math.max(15, msg.value));
                this.sid.temperature = this.temperature;
                return;
            }

            if (msg.type === 'SET_DIAGNOSTICS') {
                this.diagEnabled = !!msg.enabled;
                return;
            }

            if (msg.isSidFile) {
                this.c64Output = new C64AnalogFilter(sampleRate, 0.0);

                this.prgCode = msg.c64Code;
                this.loadAddr = msg.loadAddress;
                this.initAddress = msg.initAddress;
                this.playAddress = msg.playAddress;
                this.songSpeedFlags = msg.speed;
                this.isRsid = !!msg.isRsid;

                this.sid = new SIDChip();
                this.sid.useJfetSaturation = true;
                this.sid.temperature = this.temperature;
                this.cpu = new CPU6502(this.sid);

                this.applyClockSystem(msg.clockSystem, msg.extraSidAddresses); // STEP2(clock)

                this.runSubsongInit(msg.startSong > 0 ? msg.startSong - 1 : 0, msg.length || 7500);
                this.fadeVol = 0.0;
                this.isPlaying = true;
            } else if (msg.type === 'STOP_TRACK') {
                this.isPlaying = false;
            } else if (msg.type === 'RESUME_TRACK') {
                this.isPlaying = !!this.prgCode;
            } else if (msg.type === 'CHANGE_SUBSONG') {
                if (!this.prgCode) return;
                this.c64Output = new C64AnalogFilter(sampleRate, 0.0);

                this.sid = new SIDChip();
                this.sid.useJfetSaturation = true;
                this.sid.temperature = this.temperature;
                this.cpu.sid = this.sid;
                this.sid.setClockRate(this.clock); // STEP2(clock)

                this.runSubsongInit(msg.frame > 0 ? msg.frame - 1 : 0, msg.length || 7500);
                this.fadeVol = 0.0;
            }
        };
    }

    // STEP2(clock): selects PAL or NTSC timing for CPU/VIC/CIA, SID filter and resampler (unknown/both = PAL)
    applyClockSystem(system, extraSidAddresses = []) {
        const ntsc = system === 'NTSC';
        this.clockSystem = ntsc ? 'NTSC' : 'PAL';
        this.clock = ntsc ? 1022727 : 985248;
        this.playSpeedCycles = ntsc ? 17095 : 19656;
        this.sid.setClockRate(this.clock);
        this.cpu.setVideoStandard(this.clockSystem);
        this.cpu.setExtraSidAddresses(extraSidAddresses || []);
        let resampler = this.resamplerCache.get(this.clock);
        if (!resampler) {
            resampler = new SidResampler(this.clock, sampleRate);
            this.resamplerCache.set(this.clock, resampler);
        }
        this.resampler = resampler;
    }

    runSubsongInit(songIndex, maxFrames) {
        songIndex &= 0xFF;
        this.cpu.reset(this.loadAddr, this.prgCode, this.initAddress, this.playAddress, this.isRsid);
        installTuneEnvironment(this.cpu, { loadAddress: this.loadAddr, initAddress: this.initAddress, playAddress: this.playAddress, songIndex });

        this.cpu.a = songIndex;
        this.cpu.x = songIndex;
        this.cpu.y = 0;

        this.cpu.push(0xFF);
        this.cpu.push(0xDF);
        this.cpu.pc = this.initAddress;
        this.cpuCyclesRemaining = 0;

        // Run init until RTS to $FFE0, or until a continuous CLI foreground loop is established
        let initSafety = 250000;
        while ((this.cpu.pc < 0xFFE0 || this.cpu.pc > 0xFFE3) && initSafety > 0) {
            initSafety--;
            this.cpu.clockHardware(1);
            this.sid.clock();

            if (this.cpuCyclesRemaining === 2) this.cpu.pollInterrupts();

            if (this.cpu.rdy && this.cpuCyclesRemaining <= 0) {
                if (this.cpu.nmiAccepted) {
                    this.cpu.nmiAccepted = false;
                    this.cpu.triggerHardwareNmi();
                    this.cpuCyclesRemaining = 7 - 1;
                } else if (this.cpu.irqAccepted) {
                    this.cpu.irqAccepted = false;
                    this.cpu.triggerHardwareIrq();
                    this.cpuCyclesRemaining = 7 - 1;
                } else {
                    this.cpuCyclesRemaining = this.cpu.beginInstruction();
                }
            } else if (this.cpu.canAdvanceCycle(this.cpuCyclesRemaining)) {
                this.cpuCyclesRemaining = this.cpu.advanceCycle(this.cpuCyclesRemaining);
            }
        }

        // Only force PC to $FFE0 if init returned normally or hit $0000;
        // preserve PC if init deliberately entered an active foreground sample loop!
        if ((this.cpu.pc >= 0xFFE0 && this.cpu.pc <= 0xFFE3) || this.cpu.pc === 0x0000) {
            this.cpu.pc = 0xFFE0;
            this.cpu.p &= ~0x04;
        }

        this.useCiaTimer = ((this.songSpeedFlags >> Math.min(31, songIndex)) & 1) !== 0;
        if (this.useCiaTimer) {
            this.cpu.cia1CtrlA |= 0x01;
        }

        this.playSpeedCycles = this.clockSystem === 'NTSC' ? 17095 : 19656;
        this.vblankTimer = this.playSpeedCycles;

        this.resampler.reset();
        this.currentFrame = 0;
        this.displayClockAccumulator = 0;
        this.maxFrames = (Number.isFinite(maxFrames) && maxFrames > 0) ? maxFrames : 7500;
        this.hostPlayPending = false;
        this.cpu.frameWrapped = false; // STEP2(vbi): a frame that wrapped during init must not trigger an immediate play call

        this.teleSamples = 0;
        this.telePlayCalls = 0;
        this.teleIrqCount = 0;
        this.teleNmiCount = 0;
        this.teleLastD418Writes = this.sid ? this.sid.d418Writes : 0;
        this.teleForceEmit = true;
        this.teleLastSrc = '';
        this.teleLastHzQ = -1;
        this.teleLastLatch = -1;
        this.teleLastD418Q = -1;
        this.teleLastPsidHz = -1;
    }

    process(inputs, outputs) {
        const outL = outputs[0][0];
        const outR = outputs[0].length > 1 ? outputs[0][1] : null;
        let visualValue = 0;

        for (let i = 0; i < outL.length; i++) {
            if (this.isPlaying) {
                this.fadeVol = Math.min(1.0, this.fadeVol + this.fadeStep);
            } else {
                this.fadeVol = Math.max(0.0, this.fadeVol - this.fadeStep);
            }

            if (this.fadeVol === 0.0) {
                outL[i] = 0;
                if (outR) outR[i] = 0;
                continue;
            }

            const cyclesToRun = this.resampler.beginSample();

            // 1MHz PAL Lockstep Cycling
            for (let c = 0; c < cyclesToRun; c++) {
                this.diagCycles++;

                this.cpu.clockHardware(1);
                this.sid.clock();

                // UI time is always 50Hz, independently of the PSID play-call rate.
                this.displayClockAccumulator += 50;
                if (this.displayClockAccumulator >= this.clock) {
                    this.displayClockAccumulator -= this.clock;
                    this.currentFrame = (this.currentFrame + 1) % this.maxFrames;
                }

                this.resampler.write(this.sid.outputSample);

                // STEP2(vbi): the VBI play call is derived from the VIC raster wrap (PAL line 311 -> 0, NTSC line 262 -> 0), so phase and
                // rate equal the machine's (50.125 / 59.826 Hz) instead of a free-running timer that starts when init returns.
                if (this.cpu.frameWrapped) {
                    this.cpu.frameWrapped = false;
                    if (this.playAddress !== 0 && !this.useCiaTimer) this.hostPlayPending = true;
                }
                if (this.playAddress !== 0 && this.useCiaTimer && this.cpu.cia1TimerAUnderflowed) {
                    this.cpu.cia1TimerAUnderflowed = false;
                    this.hostPlayPending = true;
                }

                if (this.cpu.irqAccepted && this.cpuCyclesRemaining === 0) this.diagIrqCount++;
                if (this.cpu.nmiAccepted && this.cpuCyclesRemaining === 0) this.diagNmiCount++;

                if (this.cpuCyclesRemaining === 2) this.cpu.pollInterrupts();

                if (this.cpu.canAdvanceCycle(this.cpuCyclesRemaining)) {
                    if (this.cpuCyclesRemaining <= 0) {
                        const inIdleStub = (this.cpu.pc >= 0xFFE0 && this.cpu.pc <= 0xFFE3);
                        const canInterruptForeground = !inIdleStub && ((this.cpu.p & 0x04) === 0) && (this.cpu.sp > 0x60);

                        if (this.hostPlayPending && inIdleStub) {
                            // Standard 50Hz Play Call from Idle Stub ($FFE0)
                            this.hostPlayPending = false;
                            this.cpu.sp = 0xFF;
                            this.cpu.push(0xFF);
                            this.cpu.push(0xDF); // RTS returns to $FFE0 (CLI + JMP $FFE0)
                            this.cpu.p |= 0x04;  // Enter Play with SEI (I=1), matching real C64 IRQ entry!
                            this.cpu.pc = this.playAddress;
                            this.cpuCyclesRemaining = 6 - 1;
                            this.diagInstructions++;
                            this.telePlayCalls++;
                        } else if (this.hostPlayPending && canInterruptForeground) {
                            // Re-Entrant 50Hz Play Interrupt over active Foreground Digi Loop (Martin Galway's Arkanoid!)
                            this.hostPlayPending = false;
                            this.cpu.push(this.cpu.pc >> 8);
                            this.cpu.push(this.cpu.pc & 0xFF);
                            this.cpu.push((this.cpu.p & 0xEF) | 0x20);
                            this.cpu.p |= 0x04;  // SEI during 50Hz voice update
                            this.cpu.pc = 0xFFD0; // KERNAL Re-Entrant Play Wrapper (saves A/X/Y, JSR playAddr, restores A/X/Y, RTI)
                            this.cpuCyclesRemaining = 7 - 1;
                            this.diagInstructions++;
                            this.telePlayCalls++;
                        } else if (this.cpu.nmiAccepted) {
                            this.cpu.nmiAccepted = false;
                            this.cpu.triggerHardwareNmi();
                            this.cpuCyclesRemaining = 7 - 1;
                            this.teleNmiCount++;
                        } else if (this.cpu.irqAccepted) {
                            this.cpu.irqAccepted = false;
                            this.cpu.triggerHardwareIrq();
                            this.cpuCyclesRemaining = 7 - 1;
                            this.teleIrqCount++;
                        } else {
                            this.cpuCyclesRemaining = this.cpu.beginInstruction();
                            this.diagInstructions++;
                        }
                    } else {
                        this.cpuCyclesRemaining = this.cpu.advanceCycle(this.cpuCyclesRemaining);
                    }
                }
            }

            const decimatedSample = this.resampler.process();

            // Motherboard 16kHz LP + 16Hz C13 AC-Coupling
            const analogSample = this.c64Output.process(decimatedSample);

            // Master Gain Staging (C1-stetiges Soft-Clipping ab ±0.95)
            let normalized = analogSample * 0.42;
            if (normalized > 0.95) {
                normalized = 0.95 + 0.05 * Math.tanh((normalized - 0.95) / 0.05);
            } else if (normalized < -0.95) {
                normalized = -0.95 + 0.05 * Math.tanh((normalized + 0.95) / 0.05);
            }

            const finalSample = normalized * this.fadeVol;

            outL[i] = finalSample;
            if (outR) outR[i] = finalSample;
            if (i === 0) visualValue = finalSample;
        }

        // Diagnostik (1x pro Sekunde, nur wenn explizit aktiviert)
        if (this.diagEnabled && this.isPlaying) {
            this.diagTimer += outL.length / sampleRate;
            if (this.diagTimer >= 1.0) {
                this.diagTimer -= 1.0;

                const digiRate = this.sid.d418Writes;
                this.sid.d418Writes = 0;

                const activeRegs = Array.from(this.sid.regs).map(r => r.toString(16).toUpperCase().padStart(2, '0')).join(' ');

                const runtimeMsg = `--- [LAB-RUNTIME DIAGNOSTICS] ---\n` +
                                   `[STATUS] Frame: ${this.currentFrame} | IsPlaying: ${this.isPlaying}\n` +
                                   `[CPU] PC: $${this.cpu.pc.toString(16).toUpperCase().padStart(4, '0')} | SP: $${this.cpu.sp.toString(16).toUpperCase().padStart(2, '0')} | P: $${this.cpu.p.toString(16).toUpperCase().padStart(2, '0')}\n` +
                                   `[CPU] Instructions/sec: ${this.diagInstructions} | Cycles/sec: ${this.diagCycles}\n` +
                                   `[IRQ] Pending: ${this.cpu.irqPending} | Accepted: ${this.cpu.irqAccepted} | Count/sec: ${this.diagIrqCount}\n` +
                                   `[NMI] Pending: ${this.cpu.nmiPending} | Accepted: ${this.cpu.nmiAccepted} | Count/sec: ${this.diagNmiCount}\n` +
                                   `[DIGI] $D418 Writes/sec: ${digiRate} Hz (Effective Sample Rate)\n` +
                                   `[VECTORS] $0314 (IRQ): $${this.cpu.ram[0x0314].toString(16).toUpperCase().padStart(2, '0')}${this.cpu.ram[0x0315].toString(16).toUpperCase().padStart(2, '0')}\n` +
                                   `[TIMERS] CIA1-TimerA: ${this.cpu.cia1TimerA} | Latch: ${this.cpu.cia1TimerALatch} | CtrlA: $${this.cpu.cia1CtrlA.toString(16).toUpperCase().padStart(2, '0')}\n` +
                                   `[TIMERS] VIC-Raster: ${this.cpu.rasterCounter} | Target: ${this.cpu.rasterIrqTarget} | Enabled: ${this.cpu.ram[0xD01A]}\n` +
                                   `[SID REGS] $D400: ${activeRegs}\n` +
                                   `---------------------------------`;
                this.port.postMessage({ type: 'LAB_LOG', msg: runtimeMsg });

                this.diagCycles = 0;
                this.diagInstructions = 0;
                this.diagIrqCount = 0;
                this.diagNmiCount = 0;
            }
        }

        this.visSamplesAccum += outL.length;
        this.visCounter++;
        if (this.visCounter % 4 === 0) {
            const isAudible = Math.abs(visualValue) > 0.001;
            if (this.isPlaying || this.wasPlaying || isAudible || this.wasAudible) {
                const view = this.visualView;
                view[0] = 0;
                view[1] = this.isPlaying ? 1 : 0;
                view[2] = this.currentFrame;
                view[3] = visualValue;

                for (let r = 0; r < 29; r++) view[4 + r] = this.sid.regs[r];
                // Sub-Frame $D418 Digi & PlaySID DMA Telemetry for Living Silicon
                const deltaDigi = Math.max(0, this.sid.d418Writes - (this.lastVisD418Writes || 0));
                this.lastVisD418Writes = this.sid.d418Writes;
                view[4 + 25] = Math.min(255, deltaDigi);
                view[4 + 26] = this.cpu.psidSampleActive ? 1 : 0;
                view[4 + 27] = Math.floor(this.sid.voices[2].waveOut8Bit) & 0xFF;
                view[4 + 28] = Math.floor(this.sid.voices[2].env8Bit) & 0xFF;
                view[33] = this.temperature;
                for (let v = 0; v < 3; v++) view[34 + v] = this.sid.voices[v].envelope_counter / 255.0;
                const writeTotal = this.sid.registerWrites;
                const previousWriteTotal = this.lastVisRegisterWrites || 0;
                const deltaWrites = writeTotal >= previousWriteTotal ? writeTotal - previousWriteTotal : writeTotal;
                this.lastVisRegisterWrites = writeTotal;
                const packetDurationSec = this.visSamplesAccum / sampleRate;
                view[37] = packetDurationSec > 0 ? (deltaWrites / packetDurationSec) : 0;
                for (let v = 0; v < 3; v++) view[38 + v] = this.sid.voices[v].state;
                writeVisualSnapshotAudioFrame(view, globalThis.currentFrame + outL.length);

                this.port.postMessage(view);
            }
            this.visSamplesAccum = 0;
            this.wasAudible = isAudible;
            this.wasPlaying = this.isPlaying;
        }

        if (this.isPlaying) {
            this.teleSamples += outL.length;
            if (this.teleForceEmit || this.teleSamples >= sampleRate) {
                const elapsed = this.teleForceEmit ? 0 : (this.teleSamples / sampleRate);
                const ciaCtrlActive = (this.cpu.cia1CtrlA & 0x01) !== 0 && (this.cpu.cia1IrqMask & 0x01) !== 0;
                const ciaActive = this.useCiaTimer || ciaCtrlActive;
                const vicActive = (this.cpu.ram[0xD01A] & 0x01) !== 0;
                const ciaLatch = this.cpu.cia1TimerALatch;
                const vbiHz = this.clock / (this.cpu.cyclesPerLine * this.cpu.rasterLines);

                let source = 'VBI';
                let rateHz = vbiHz;

                if (ciaActive && ciaLatch > 0) {
                    source = 'CIA1';
                    const ciaHz = this.clock / ciaLatch;
                    if (!this.teleForceEmit && this.playAddress === 0 && this.teleIrqCount > 0) {
                        const measIrq = this.teleIrqCount / elapsed;
                        rateHz = Math.abs(measIrq - ciaHz) > Math.max(2, ciaHz * 0.1) ? measIrq : ciaHz;
                    } else {
                        rateHz = ciaHz;
                    }
                } else if (this.playAddress === 0) {
                    source = vicActive ? 'VIC' : 'CUSTOM';
                    rateHz = this.teleForceEmit ? vbiHz : (this.teleIrqCount / Math.max(0.01, elapsed));
                } else if (!this.teleForceEmit && this.teleIrqCount > 10) {
                    const measTotal = (this.telePlayCalls + this.teleIrqCount) / elapsed;
                    if (measTotal > vbiHz * 1.15) {
                        source = vicActive ? 'VIC' : 'IRQ';
                        rateHz = measTotal;
                    }
                }

                const hzQ = Math.round(rateHz * 10);
                const deltaD418 = Math.max(0, this.sid.d418Writes - this.teleLastD418Writes);
                this.teleLastD418Writes = this.sid.d418Writes;
                const d418HzQ = elapsed > 0 ? Math.round((deltaD418 / elapsed) / 100) * 100 : 0;
                const psidHz = this.cpu.psidSampleActive && this.cpu.psidSamplePeriod > 0
                    ? Math.round(this.clock / this.cpu.psidSamplePeriod)
                    : 0;

                if (this.teleForceEmit || this.teleLastSrc !== source || this.teleLastHzQ !== hzQ ||
                    this.teleLastLatch !== ciaLatch || this.teleLastD418Q !== d418HzQ || this.teleLastPsidHz !== psidHz) {
                    this.teleForceEmit = false;
                    this.teleLastSrc = source;
                    this.teleLastHzQ = hzQ;
                    this.teleLastLatch = ciaLatch;
                    this.teleLastD418Q = d418HzQ;
                    this.teleLastPsidHz = psidHz;
                    this.port.postMessage({
                        type: 'TRACK_TELEMETRY',
                        system: 'c64',
                        timerSource: source,
                        timerHz: hzQ / 10,
                        vbiHz: Math.round(vbiHz * 10) / 10,
                        ciaLatch: ciaActive ? ciaLatch : 0,
                        clockSystem: this.clockSystem,
                        d418RateHz: d418HzQ,
                        psidRateHz: psidHz
                    });
                }

                this.teleSamples = 0;
                this.telePlayCalls = 0;
                this.teleIrqCount = 0;
                this.teleNmiCount = 0;
            }
        }
        return true;
    }
}

registerProcessor('sid-exact-processor', SIDProcessor);