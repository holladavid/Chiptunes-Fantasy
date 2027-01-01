// Gemeinsames Gerüst der Atari-Kerne: Nachrichten, Abspielen, Spulen, Ein- und Ausblenden, Anzeige.
//
// YM-Dateien, VGM-Mitschnitte und SNDH-Programme schreiben in die Register desselben Chips. Ein Kern liefert
// nur den Klang:
//   startSound(clockHz)    Filter und Effekte auf Anfang, für diesen Takt des Chips
//   hold(levels, clocks)   der Chip gibt clocks Takte lang diese drei Stufen aus
//   finishStep()           acht Takte sind um
//   renderChip(frames)     füllt left und right, mit runSteps(n)
//   renderTracker(frames)  dasselbe für YMT-Dateien; der Chip schweigt, player.next() liefert Samples
//   noteWrite(register, sample)   freiwillig: gerade wurde ein Register beschrieben

import { YmFilePlayer } from './ym-file-player.js';
import { LOUDEST_NODE, YM_CONDUCTANCES, YM_LEVELS, nodeVoltage } from './ym-levels.js';
import { YMVisualizer } from './ym-visualizer.js';
import { YmWriteQueue } from './ym-write-queue.js';
import { CLOCKS_PER_TICK, Ym2149 } from './ym2149.js';
import { YmtPlayer } from './ymt-player.js';
import { SndhPlayer } from './sndh-player.js';
import { VgmPlayer } from './vgm-player.js';

export const BLOCK_FRAMES = 128;
const FADE_SECONDS = 0.010;  // gegen Knacken bei Start und Stopp
const REPORT_SECONDS = 1;
const MIXER = 7, VOLUME_A = 8, VOLUME_C = 10;
const ALL_OFF = 0x3F;        // R7: kein Ton, kein Rauschen
const SHORTEST_TONE = 8;     // noch kürzere Perioden liegen über 15 kHz und sind kein Ton, sondern ein Trick

export class AtariProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super(options);
        this.left = new Float64Array(BLOCK_FRAMES);
        this.right = new Float64Array(BLOCK_FRAMES);
        this.chip = new Ym2149();
        this.isBare = new Uint8Array(3); // siehe findBareVoices()
        this.queue = new YmWriteQueue();
        this.player = null;
        this.isTracker = false;
        this.isPlaying = false;
        this.fade = 0;
        this.fadeStep = 1 / Math.max(1, Math.round(FADE_SECONDS * sampleRate));
        this.clock = 0; // Takte des Chips seit dem Start

        this.visualizer = new YMVisualizer(this.port);
        this.lastReport = '';
        this.reportCountdown = 0;
        this.port.onmessage = ({ data }) => this.handleMessage(data);
    }

    handleMessage(msg) {
        switch (msg.type) {
            case 'PLAY_TRACK': this.startTrack(msg); break;
            case 'STOP_TRACK': this.isPlaying = false; break;
            case 'RESUME_TRACK': this.isPlaying = this.player !== null; break;
            case 'SEEK_TRACK': this.seek(Number.isFinite(msg.frame) ? Math.max(0, Math.trunc(msg.frame)) : 0); break;
        }
    }

    createPlayer(msg) {
        if (msg.format === 'SNDH') return new SndhPlayer(msg, this.queue);
        if (msg.track?.data instanceof Uint8Array) return new VgmPlayer(msg, this.queue);
        if (!Array.isArray(msg.track) || msg.track.length === 0) return null;
        this.isTracker = msg.format === 'YMT1' || msg.format === 'YMT2';
        return this.isTracker ? new YmtPlayer(msg, sampleRate) : new YmFilePlayer(msg, this.queue);
    }

    startTrack(msg) {
        this.player = null;
        this.isPlaying = false;
        this.isTracker = false;
        this.visualizer.reset();
        this.lastReport = '';
        this.rewindChip();
        this.guard(() => {
            this.player = this.createPlayer(msg);
            if (!this.player) return;
            this.startSound(this.player.clockHz);
            this.isPlaying = true;
            this.report(0);
        });
    }

    rewindChip() {
        this.clock = 0;
        this.fade = 0;
        this.queue.clear();
        this.chip.reset();
        this.chip.write(MIXER, ALL_OFF);
        this.isBare.fill(1);
    }

    seek(position) {
        const { player } = this;
        if (!player) return;
        if (!player.canSeek) {
            this.port.postMessage({ type: 'PLAYBACK_ERROR', code: 'SEEK_UNSUPPORTED', message: 'SNDH-Stücke sind Programme und lassen sich nicht spulen.' });
            return;
        }
        this.rewindChip();
        this.guard(() => {
            const silentClocks = player.seekTo(position);
            if (silentClocks > 0) this.runSilently(silentClocks);
            this.startSound(player.clockHz);
        });
    }

    // Ein fehlerhaftes Stück darf den Kern nicht mitreißen.
    guard(action) {
        try {
            action();
        } catch (error) {
            this.player = null;
            this.isPlaying = false;
            this.port.postMessage({ type: 'PLAYBACK_ERROR', code: error?.code || 'PLAYBACK_FAILED', message: error?.message || String(error) });
        }
    }

    // --- Der Chip ---

    runSteps(count) {
        const { chip, queue } = this;
        for (; count > 0; count--) {
            const end = this.clock + CLOCKS_PER_TICK;
            if (queue.nextClock < end) this.runBusyStep(end);
            else this.hold(chip.levels, CLOCKS_PER_TICK);
            this.finishStep();
            chip.tick();
            this.clock = end;
        }
    }

    // Ein Schritt, in dem der Abspieler Register beschreibt
    runBusyStep(end) {
        const { chip, queue } = this;
        let at = this.clock;
        while (queue.nextClock < end) {
            const next = Math.max(at, queue.nextClock);
            if (next > at) this.hold(chip.levels, next - at);
            at = next;
            queue.take();
            chip.write(queue.register, queue.value);
            if (queue.register <= VOLUME_C) this.findBareVoices();
            this.noteWrite(queue.register, queue.sample);
        }
        this.hold(chip.levels, end - at);
    }

    // Eine Stimme ohne Ton, Rauschen und Hüllkurve gibt nur ihre Lautstärke aus. So spielt der ST Samples.
    findBareVoices() {
        const { regs } = this.chip;
        for (let voice = 0; voice < 3; voice++) {
            const mixer = regs[MIXER] >> voice;
            const hasTone = (mixer & 1) === 0 && (regs[voice * 2 + 1] << 8 | regs[voice * 2]) >= SHORTEST_TONE;
            this.isBare[voice] = hasTone || (mixer & 8) === 0 || (regs[VOLUME_A + voice] & 16) !== 0 ? 0 : 1;
        }
    }

    noteWrite() {}

    runSilently(clocks) {
        const { chip, queue } = this;
        this.player.runTo(clocks);
        for (; this.clock + CLOCKS_PER_TICK <= clocks; this.clock += CLOCKS_PER_TICK) {
            while (queue.nextClock < this.clock + CLOCKS_PER_TICK) {
                queue.take();
                chip.write(queue.register, queue.value);
            }
            chip.tick();
        }
        this.findBareVoices();
    }

    // --- Ausgabe ---

    process(inputs, outputs) {
        const outL = outputs[0][0];
        const outR = outputs[0].length > 1 ? outputs[0][1] : null;
        for (let at = 0; at < outL.length; at += BLOCK_FRAMES) this.fill(outL, outR, at, Math.min(BLOCK_FRAMES, outL.length - at));

        this.show(outL, outR, outR ? (outL[0] + outR[0]) * 0.5 : outL[0]);
        if (this.isPlaying && (this.reportCountdown -= outL.length) <= 0) this.report(REPORT_SECONDS);
        return true;
    }

    fill(outL, outR, at, frames) {
        if (this.player && (this.isPlaying || this.fade > 0)) this.guard(() => this.renderBlock(frames));
        if (!this.player || (!this.isPlaying && this.fade === 0)) {
            outL.fill(0, at, at + frames);
            outR?.fill(0, at, at + frames);
            return;
        }
        for (let i = 0; i < frames; i++) {
            this.fade = this.isPlaying ? Math.min(1, this.fade + this.fadeStep) : Math.max(0, this.fade - this.fadeStep);
            outL[at + i] = (outR ? this.left[i] : (this.left[i] + this.right[i]) * 0.5) * this.fade;
            if (outR) outR[at + i] = this.right[i] * this.fade;
        }
    }

    renderBlock(frames) {
        if (this.isTracker) {
            this.renderTracker(frames);
            return;
        }
        // Etwas mehr als nötig: Wie viele Schritte auf ein Sample fallen, schwankt um einen.
        this.player.runTo(this.clock + Math.ceil(frames / sampleRate * this.player.clockHz) + 4 * CLOCKS_PER_TICK);
        this.renderChip(frames);
    }

    // --- Anzeige ---

    // Einmal je Ausgabesample
    trace() {
        const { levels } = this.chip;
        const sum = YM_CONDUCTANCES[levels[0]] + YM_CONDUCTANCES[levels[1]] + YM_CONDUCTANCES[levels[2]];
        this.visualizer.trace(YM_LEVELS[levels[0]], YM_LEVELS[levels[1]], YM_LEVELS[levels[2]], nodeVoltage(sum) / LOUDEST_NODE);
    }

    traceTracker(sum) {
        const { levels } = this.player;
        const scale = levels.length; // je Stimme steht nur ihr Anteil an der Summe darin
        this.visualizer.trace(levels[0] * scale, (levels[1] || 0) * scale, (levels[2] || 0) * scale, Math.abs(sum));
    }

    show(outL, outR, value) {
        const { chip, player } = this;
        const hasPorts = player instanceof SndhPlayer || player instanceof VgmPlayer;
        const level = voice => this.isTracker ? Math.abs(player?.levels[voice] || 0) : YM_LEVELS[chip.levels[voice]];
        this.visualizer.update(outL, outR, this.isPlaying, Math.floor(player?.position || 0), value,
            chip.regs, level(0), level(1), level(2), chip.noise, chip.envelope / 31, player, hasPorts);
    }

    // Was das Stück antreibt; gesendet wird nur, wenn sich etwas geändert hat.
    report(seconds) {
        this.reportCountdown = REPORT_SECONDS * sampleRate;
        const report = { type: 'TRACK_TELEMETRY', system: 'atari', ...this.player.report(seconds) };
        const key = JSON.stringify(report);
        if (key === this.lastReport) return;
        this.lastReport = key;
        this.port.postMessage(report);
    }
}
