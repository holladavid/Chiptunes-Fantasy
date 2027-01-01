// Gemeinsames Gerüst aller C64-Kerne: Nachrichten, Abspielen, Ein- und Ausblenden, Telemetrie, Anzeige.
// Ein Kern liefert nur seinen Klang:
//   createChip(model, clockHz)  neuer Chip für ein Stück; braucht writeReg, clock und die Felder der Anzeige
//   startSound()                Effekte und Resampler auf Anfang, nachdem Init gelaufen ist
//   renderSample()              taktet die Maschine für ein Sample und setzt left und right
//   handleSoundMessage(msg)     eigene Nachrichten, optional

import { C64Machine } from './c64-machine.js';
import { SidView } from './chip-view.js';
import { NOMINAL_TEMPERATURE, sidModelFromFlag } from './sid-chip.js';

const FADE_SECONDS = 0.010; // gegen Knacken bei Start und Stopp
const SOFT_LIMIT = 0.95;

// Bis zum Knie unverändert, darüber weich in die Grenze ±1
export function limitSoftly(value, knee = SOFT_LIMIT) {
    const size = Math.abs(value);
    if (size <= knee) return value;
    return Math.sign(value) * (knee + (1 - knee) * Math.tanh((size - knee) / (1 - knee)));
}

export class C64Processor extends AudioWorkletProcessor {
    constructor(options) {
        super(options);
        this.temperature = NOMINAL_TEMPERATURE;
        this.sid = this.createChip(sidModelFromFlag(0), 985248);
        this.machine = new C64Machine(this.sid);
        this.sidModelFlag = 0;
        this.isPlaying = false;
        this.fade = 0;
        this.fadeStep = 1 / Math.max(1, Math.round(FADE_SECONDS * sampleRate));
        this.left = 0;
        this.right = 0;

        this.chipView = new SidView(this.port);
        this.telemetry = { samples: 0, isForced: false, last: '', counts: { play: 0, irq: 0, nmi: 0, instructions: 0, d418: 0 } };
        this.hasDiagnostics = false;
        this.port.onmessage = event => this.handleMessage(event.data);
    }

    get clock() { return this.machine.clockHz; }
    get cpu() { return this.machine.cpu; }
    get currentFrame() { return this.machine.frame; }

    createChip() { throw new Error('createChip fehlt'); }
    startSound() {}
    renderSample() {}
    handleSoundMessage() {}

    handleMessage(msg) {
        if (msg.type === 'SET_TEMPERATURE') {
            this.temperature = Math.min(75, Math.max(15, msg.value));
            this.sid.temperature = this.temperature;
        } else if (msg.type === 'SET_DIAGNOSTICS') {
            this.hasDiagnostics = !!msg.enabled;
        } else if (msg.isSidFile) {
            this.sidModelFlag = msg.sidModelFlag;
            this.machine.load(msg);
            this.startSong(msg.startSong, msg.length);
            this.isPlaying = true;
        } else if (msg.type === 'STOP_TRACK') {
            this.isPlaying = false;
        } else if (msg.type === 'RESUME_TRACK') {
            this.isPlaying = this.machine.isLoaded;
        } else if (msg.type === 'CHANGE_SUBSONG') {
            if (this.machine.isLoaded) this.startSong(msg.frame, msg.length);
        } else {
            this.handleSoundMessage(msg);
        }
    }

    // song zählt ab 1, wie im PSID-Kopf
    startSong(song, maxFrames) {
        this.sid = this.createChip(sidModelFromFlag(this.sidModelFlag), this.machine.clockHz);
        this.sid.temperature = this.temperature;
        this.machine.attachChip(this.sid);
        this.machine.start(song > 0 ? song - 1 : 0, maxFrames);
        this.startSound();
        this.fade = 0;
        this.telemetry.samples = 0;
        this.telemetry.isForced = true;
        this.telemetry.last = '';
        this.countEvents();
    }

    process(inputs, outputs) {
        const outL = outputs[0][0];
        const outR = outputs[0].length > 1 ? outputs[0][1] : null;
        let visualValue = 0;

        for (let i = 0; i < outL.length; i++) {
            this.fade = this.isPlaying ? Math.min(1, this.fade + this.fadeStep) : Math.max(0, this.fade - this.fadeStep);
            if (this.fade === 0) {
                outL[i] = 0;
                if (outR) outR[i] = 0;
                continue;
            }
            this.renderSample();
            outL[i] = (outR ? this.left : (this.left + this.right) * 0.5) * this.fade;
            if (outR) outR[i] = this.right * this.fade;
            if (i === 0) visualValue = outL[i];
        }

        if (this.chipView.isDue(outL, outR, this.isPlaying, visualValue)) {
            this.chipView.send(this.sid, this.cpu, this.clock, this.temperature, this.currentFrame);
        }
        if (this.isPlaying) {
            this.telemetry.samples += outL.length;
            if (this.telemetry.isForced || this.telemetry.samples >= sampleRate) this.reportTelemetry();
        }
        return true;
    }

    // Was seit dem letzten Aufruf geschah
    countEvents() {
        const { counts } = this.telemetry;
        const totals = { ...this.machine.counters, d418: this.sid.d418Writes };
        const since = {};
        for (const key of Object.keys(totals)) since[key] = Math.max(0, totals[key] - counts[key]);
        this.telemetry.counts = totals;
        return since;
    }

    // Was das Stück antreibt, einmal je Sekunde; gesendet wird nur, wenn sich etwas geändert hat.
    reportTelemetry() {
        const { telemetry, machine, cpu, clock } = this;
        const counted = this.countEvents();
        const isFirst = telemetry.isForced;
        const seconds = isFirst ? 0 : telemetry.samples / sampleRate;
        const vbiHz = clock / (cpu.cyclesPerLine * cpu.rasterLines);
        const isCia = machine.usesCiaTimer || ((cpu.cia1CtrlA & 0x01) !== 0 && (cpu.cia1IrqMask & 0x01) !== 0);
        const isVic = (cpu.ram[0xD01A] & 0x01) !== 0;
        const ciaLatch = cpu.cia1TimerALatch;

        let source = 'VBI';
        let rateHz = vbiHz;
        if (isCia && ciaLatch > 0) {
            source = 'CIA1';
            rateHz = clock / ciaLatch;
            if (!isFirst && machine.playAddress === 0 && counted.irq > 0) {
                const measured = counted.irq / seconds;
                if (Math.abs(measured - rateHz) > Math.max(2, rateHz * 0.1)) rateHz = measured;
            }
        } else if (machine.playAddress === 0) {
            source = isVic ? 'VIC' : 'CUSTOM';
            if (!isFirst) rateHz = counted.irq / seconds;
        } else if (!isFirst && counted.irq > 10) {
            const measured = (counted.play + counted.irq) / seconds;
            if (measured > vbiHz * 1.15) {
                source = isVic ? 'VIC' : 'IRQ';
                rateHz = measured;
            }
        }

        const report = {
            type: 'TRACK_TELEMETRY',
            system: 'c64',
            timerSource: source,
            timerHz: Math.round(rateHz * 10) / 10,
            vbiHz: Math.round(vbiHz * 10) / 10,
            ciaLatch: isCia ? ciaLatch : 0,
            clockSystem: machine.system,
            d418RateHz: seconds > 0 ? Math.round(counted.d418 / seconds / 100) * 100 : 0,
            psidRateHz: cpu.psidSampleActive && cpu.psidSamplePeriod > 0 ? Math.round(clock / cpu.psidSamplePeriod) : 0
        };
        const key = `${source} ${report.timerHz} ${ciaLatch} ${report.d418RateHz} ${report.psidRateHz}`;
        if (isFirst || key !== telemetry.last) this.port.postMessage(report);
        if (this.hasDiagnostics && !isFirst) this.reportDiagnostics(seconds, counted);

        telemetry.last = key;
        telemetry.isForced = false;
        telemetry.samples = 0;
    }

    reportDiagnostics(seconds, counted) {
        const { machine, cpu, sid } = this;
        const hex = (value, digits = 2) => value.toString(16).toUpperCase().padStart(digits, '0');
        const perSecond = count => Math.round(count / seconds);
        this.port.postMessage({
            type: 'LAB_LOG',
            msg: [
                '--- [LAB-RUNTIME DIAGNOSTICS] ---',
                `[STATUS] Frame: ${machine.frame} | IsPlaying: ${this.isPlaying} | SID: ${sid.model}`,
                `[CPU] PC: $${hex(cpu.pc, 4)} | SP: $${hex(cpu.sp)} | P: $${hex(cpu.p)} | Instructions/sec: ${perSecond(counted.instructions)}`,
                `[IRQ] Pending: ${cpu.irqPending} | Accepted: ${cpu.irqAccepted} | Count/sec: ${perSecond(counted.irq)} | Play/sec: ${perSecond(counted.play)}`,
                `[NMI] Pending: ${cpu.nmiPending} | Accepted: ${cpu.nmiAccepted} | Count/sec: ${perSecond(counted.nmi)}`,
                `[DIGI] $D418 Writes/sec: ${perSecond(counted.d418)} Hz (Effective Sample Rate)`,
                `[VECTORS] $0314 (IRQ): $${hex(cpu.ram[0x0315])}${hex(cpu.ram[0x0314])}`,
                `[TIMERS] CIA1-TimerA: ${cpu.cia1TimerA} | Latch: ${cpu.cia1TimerALatch} | CtrlA: $${hex(cpu.cia1CtrlA)}`,
                `[TIMERS] VIC-Raster: ${cpu.rasterCounter} | Target: ${cpu.rasterIrqTarget} | Enabled: ${cpu.ram[0xD01A]}`,
                `[SID REGS] $D400: ${Array.from(sid.regs, value => hex(value)).join(' ')}`,
                '---------------------------------'
            ].join('\n')
        });
    }
}
