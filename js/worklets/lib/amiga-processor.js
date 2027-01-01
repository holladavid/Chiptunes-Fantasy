// Gemeinsames Gerüst der Amiga-Kerne: Nachrichten, Abspielen, Spulen, Ein- und Ausblenden, Anzeige.
//
// MOD, COSO und HIP spielen auf vier Paula-Kanälen, XM auf Software-Stimmen; FastTracker II lief nie auf
// einem Amiga. Ein Kern liefert den Klang:
//   createPaulaOutput(channels)   nimmt entgegen, was die Kanäle ausgeben, siehe paula-channel.js
//   renderPaula(from, clocks, n)  macht daraus n Samples in left und right
//   createVoices(count), renderVoices(voices, n)   dasselbe für XM
//   resetSound()                  Filter und Effekte auf Anfang

import { PAL_PAULA_CLOCK } from './amiga-timing.js';
import { PaulaView } from './chip-view.js';
import { FastTrackerPlayer } from './fasttracker-player.js';
import { HIPPEL_TICK_CLOCKS, HippelPlayer } from './hippel-player.js';
import { PaulaChannel } from './paula-channel.js';
import { ProTrackerPlayer } from './protracker-player.js';

export const BLOCK_FRAMES = 128;
const CHANNELS = 4;
const FADE_SECONDS = 0.010;    // gegen Knacken bei Start und Stopp
const PREROLL_SECONDS = 1.5;   // nach dem Spulen stumm vorgespielt, damit ausgeklungene Töne still bleiben
const NO_FILTER = 2;           // Wert für die Anzeige
const FILTER_BY_TRACK = 0, FILTER_ON = 1, FILTER_MODES = 3;

const hasSoftwareVoices = track => track.type === 'XM';
const isHippel = track => track.type === 'HIPC' || track.type === 'COSO';

export class AmigaProcessor extends AudioWorkletProcessor {
    // hasLedFilter: Der Kern bildet den Ausgang des A500 nach.
    constructor(options, hasLedFilter) {
        super(options);
        this.hasLedFilter = hasLedFilter;
        this.left = new Float64Array(BLOCK_FRAMES);
        this.right = new Float64Array(BLOCK_FRAMES);
        this.clocksPerFrame = PAL_PAULA_CLOCK / sampleRate;

        this.track = null;
        this.player = null;
        this.channels = null;
        this.voices = null;
        this.isPlaying = false;
        this.fade = 0;
        this.fadeStep = 1 / Math.max(1, Math.round(FADE_SECONDS * sampleRate));
        this.filterMode = FILTER_BY_TRACK;
        this.isLedOn = false;

        this.chipView = new PaulaView(this.port);
        this.lastReport = '';
        this.port.onmessage = ({ data }) => this.handleMessage(data);
    }

    handleMessage(msg) {
        switch (msg.type) {
            case 'PLAY_TRACK': this.startTrack(msg.track); break;
            case 'STOP_TRACK': this.isPlaying = false; break;
            case 'RESUME_TRACK': this.isPlaying = this.player !== null; break;
            case 'SEEK_TRACK': this.seek(Number.isFinite(msg.frame) ? Math.max(0, Math.trunc(msg.frame)) : 0); break;
            case 'CYCLE_FILTER': this.filterMode = (this.filterMode + 1) % FILTER_MODES; break;
        }
    }

    // Die Power-LED: nach dem Stück, oder vom Hörer festgelegt
    get isFilterOn() { return this.filterMode === FILTER_BY_TRACK ? this.isLedOn : this.filterMode === FILTER_ON; }

    startTrack(track) {
        this.track = track;
        this.filterMode = FILTER_BY_TRACK;
        this.chipView.reset();
        this.lastReport = '';
        if (hasSoftwareVoices(track)) {
            this.channels = null;
            this.voices = this.createVoices(track.numChannels);
            this.player = new FastTrackerPlayer(track, this.voices);
        } else {
            this.voices = null;
            const output = this.createPaulaOutput();
            this.channels = Array.from({ length: CHANNELS }, (_, index) => new PaulaChannel(index, output));
            if (isHippel(track)) {
                this.player = new HippelPlayer(track, this.channels, msg => this.port.postMessage({ type: 'LAB_LOG', msg }));
            } else {
                for (const channel of this.channels) channel.attachRam(track.chipRam);
                this.player = new ProTrackerPlayer(track, this.channels, track.startOrder);
                this.player.onLedChange = isOn => { this.isLedOn = isOn; };
            }
        }
        this.rewindSound();
        this.isPlaying = true;
    }

    // Alles außer dem Stück selbst auf Anfang
    rewindSound() {
        this.isLedOn = false;
        this.frame = 0;       // Samples seit dem Start
        this.nextRun = 0;     // wann der Abspieler wieder dran ist: in Paula-Takten, bei XM in Samples ab jetzt
        this.fade = 0;
        for (const channel of this.channels || []) channel.reset();
        for (const voice of this.voices || []) voice.reset();
        this.resetSound();
    }

    seek(frame) {
        if (!this.player) return;
        this.rewindSound();
        const preroll = Math.min(frame, PREROLL_SECONDS * 50);
        this.player.seekTo(frame - preroll);
        for (let left = Math.round(preroll / 50 * sampleRate); left > 0; left -= BLOCK_FRAMES) this.renderBlock(Math.min(left, BLOCK_FRAMES));
        this.chipView.reset();
    }

    renderBlock(frames) {
        if (this.voices) {
            this.renderSoftware(frames);
            return;
        }
        this.blockClock = this.frame * this.clocksPerFrame;
        this.frame += frames;
        const end = this.frame * this.clocksPerFrame;
        while (this.nextRun < end) {
            this.runChannels(this.nextRun);
            this.nextRun += this.player.run();
        }
        this.runChannels(end);
        this.renderPaula(frames);
    }

    runChannels(end) {
        for (let c = 0; c < CHANNELS; c++) this.channels[c].runTo(end);
    }

    renderSoftware(frames) {
        for (let at = 0; at < frames;) {
            if (this.nextRun < 1) this.nextRun += this.player.run() * sampleRate;
            const count = Math.min(frames - at, this.nextRun | 0);
            this.renderVoices(this.voices, at, count);
            this.nextRun -= count;
            at += count;
        }
        this.finishVoices(frames);
    }

    process(inputs, outputs) {
        const outL = outputs[0][0];
        const outR = outputs[0].length > 1 ? outputs[0][1] : null;
        for (let at = 0; at < outL.length; at += BLOCK_FRAMES) this.fill(outL, outR, at, Math.min(BLOCK_FRAMES, outL.length - at));

        const value = outR ? (outL[0] + outR[0]) * 0.5 : outL[0];
        if (this.chipView.isDue(outL, outR, this.isPlaying, value)) this.show();
        return true;
    }

    fill(outL, outR, at, frames) {
        if (!this.player || (!this.isPlaying && this.fade === 0)) {
            outL.fill(0, at, at + frames);
            outR?.fill(0, at, at + frames);
            return;
        }
        this.renderBlock(frames);
        for (let i = 0; i < frames; i++) {
            this.fade = this.isPlaying ? Math.min(1, this.fade + this.fadeStep) : Math.max(0, this.fade - this.fadeStep);
            outL[at + i] = (outR ? this.left[i] : (this.left[i] + this.right[i]) * 0.5) * this.fade;
            if (outR) outR[at + i] = this.right[i] * this.fade;
        }
    }

    // --- Anzeige ---

    show() {
        const { player, track, chipView } = this;
        if (!player) return;
        for (let c = 0; c < CHANNELS; c++) {
            if (this.voices) this.showVoice(c);
            else this.showChannel(c);
        }
        const hasFilter = this.hasLedFilter && !this.voices;
        const filterState = hasFilter ? Number(this.isFilterOn) : NO_FILTER;
        chipView.send(Math.floor(player.position), track.numChannels || CHANNELS, filterState, hasFilter ? this.filterMode : 0, player.playedRow ?? -1);
        this.reportTelemetry(hasFilter);
    }

    showChannel(c) {
        const { location, length, period, volume, isActive } = this.channels[c];
        this.chipView.setChannel(c, location, isHippel(this.track), length, period, volume, isActive, isActive ? volume / 64 : 0);
    }

    // XM kennt weder Adressen noch Perioden; die Anzeige bekommt die Periode, die Paula dafür bräuchte.
    showVoice(c) {
        const voice = this.voices[c];
        const period = voice?.hz > 0 ? Math.min(65535, Math.round(PAL_PAULA_CLOCK / voice.hz)) : 0;
        const volume = voice?.isActive ? voice.volume : 0;
        this.chipView.setChannel(c, 0, false, 0, period, Math.round(volume * 64), Boolean(voice?.isActive), volume);
    }

    // Was das Stück antreibt; gesendet wird nur, wenn sich etwas geändert hat.
    reportTelemetry(hasFilter) {
        const { player, track } = this;
        const usesTracker = !isHippel(track);
        const report = {
            type: 'TRACK_TELEMETRY',
            system: 'amiga',
            bpm: usesTracker ? player.bpm : 0,
            speed: usesTracker ? player.speed : 0,
            tickHz: usesTracker ? Math.round(player.bpm * 4) / 10 : PAL_PAULA_CLOCK / HIPPEL_TICK_CLOCKS,
            order: usesTracker ? player.playedOrder : 0,
            songLength: usesTracker ? track.songLength : 0,
            hasFilter,
            ledFilterOn: hasFilter && this.isFilterOn,
            filterModeState: hasFilter ? this.filterMode : 0,
            effectsMask: player.usedEffects || 0
        };
        const key = `${report.bpm} ${report.speed} ${report.order} ${report.ledFilterOn} ${report.filterModeState} ${report.effectsMask}`;
        if (key === this.lastReport) return;
        this.lastReport = key;
        this.port.postMessage(report);
    }
}
