// === js/worklets/atari/ym-exact.js ===
// =========================================================
// YM2149F CORE (CYCLE-EXACT 2MHz, LOG-DAC, TRUE 5-BIT ENV)
// Interpolated 256-phase Kaiser polyphase resampling, linear channel summing,
// 64-step envelope state machine, format-correct YM5/YM6 effects and YMT sampling.
// =========================================================

import { AtariAnalogFilter, StfOutputRC } from '../lib/dsp-utils.js';
import { YM2149Core, YM2149_FULL_SCALE } from '../lib/ym2149-core.js';
import { YM6Effects } from '../lib/ym6-effects.js';
import { TwoStagePolyphaseResampler } from '../lib/polyphase-resampler.js';
import { YMVisualizer } from '../lib/ym-visualizer.js';
import { YMTPlayer } from '../lib/ymt-player.js';

class YMExactProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.clock = 2000000; // 2.0 MHz Atari ST Master Clock
        this.core = new YM2149Core(this.clock);
        this.regs = this.core.regs;

        this.digidrums = [];
        this.effects = new YM6Effects(this.clock);
        this.format = 'YM6!';
        this.isTracker = false;
        this.trackerPlayer = null;

        this.trackData = null;
        this.currentFrame = 0;
        this.playerRate = 50;
        this.loopFrame = 0;
        this.sampleCounter = 0;
        this.isPlaying = false;

        this.volA = 0.0; this.volB = 0.0; this.volC = 0.0;
        this.visualizer = new YMVisualizer(this.port);

        this.stfRc = new StfOutputRC(this.clock);
        this.resampler = new TwoStagePolyphaseResampler(this.clock, sampleRate, {
            attenuation: 96,
            passbandHz: 20000,
            maximumStopbandHz: sampleRate * 0.5
        });
        this.analogOut = new AtariAnalogFilter(sampleRate);
        this.fadeVol = 0.0;
        this.fadeStep = 1.0 / Math.max(1, Math.round(0.010 * sampleRate)); // 10ms Anti-Click Ramp

        this.port.onmessage = (event) => {
            const msg = event.data;
            if (msg.type === 'PLAY_TRACK') {
                const nextClock = Number.isFinite(msg.masterClock) && msg.masterClock >= 250000 && msg.masterClock <= 8000000
                    ? msg.masterClock
                    : 2000000;
                if (nextClock !== this.clock) {
                    this.clock = nextClock;
                    this.core = new YM2149Core(this.clock);
                    this.regs = this.core.regs;
                    this.effects = new YM6Effects(this.clock);
                    this.stfRc = new StfOutputRC(this.clock);
                    this.resampler = new TwoStagePolyphaseResampler(this.clock, sampleRate, {
                        attenuation: 96,
                        passbandHz: 20000,
                        maximumStopbandHz: sampleRate * 0.5
                    });
                } else {
                    this.core.reset();
                    this.effects.reset();
                    this.stfRc.reset();
                    this.resampler.reset();
                }

                this.trackData = Array.isArray(msg.track) ? msg.track : null;
                const trackLen = this.trackData ? this.trackData.length : 0;
                this.digidrums = msg.digidrums || [];
                this.format = typeof msg.format === 'string' ? msg.format : 'YM6!';
                this.isTracker = this.format === 'YMT1' || this.format === 'YMT2';
                this.trackerPlayer = this.isTracker && msg.tracker ? new YMTPlayer(msg.tracker, sampleRate) : null;
                // Samples laufen über die Lautstärkeregister; Ton und Rauschen sind dabei abgeschaltet.
                if (this.trackerPlayer) this.core.writeRegister(7, 0x3F);
                this.currentFrame = 0;
                this.playerRate = Number.isFinite(msg.playerRate) && msg.playerRate > 0 ? msg.playerRate : 50;
                this.loopFrame = Number.isInteger(msg.loopFrame) && msg.loopFrame >= 0 && msg.loopFrame < trackLen
                    ? msg.loopFrame
                    : 0;
                this.sampleCounter = 0;
                this.isPlaying = trackLen > 0 && (!this.isTracker || !!this.trackerPlayer);
                
                this.fadeVol = 0.0;
                this.volA = 0;
                this.volB = 0;
                this.volC = 0;
                this.analogOut.reset();

                if (this.isPlaying) {
                    this.port.postMessage({
                        type: 'TRACK_TELEMETRY',
                        system: 'atari',
                        isSndh: false,
                        timerSource: this.isTracker ? 'YMT' : 'YM',
                        timerHz: this.playerRate,
                        masterClock: this.clock
                    });
                }
            } else if (msg.type === 'STOP_TRACK') {
                this.isPlaying = false;
            } else if (msg.type === 'RESUME_TRACK') {
                this.isPlaying = !!(this.trackData && this.trackData.length > 0 && (!this.isTracker || this.trackerPlayer));
            } else if (msg.type === 'SEEK_TRACK') {
                if (this.trackData && this.trackData.length > 0) {
                    const len = this.trackData.length;
                    const target = Number.isFinite(msg.frame) ? Math.trunc(msg.frame) : 0;
                    this.currentFrame = ((target % len) + len) % len;
                    this.sampleCounter = 0;
                    this.effects.reset();
                    this.stfRc.reset();
                    this.resampler.reset();
                    if (this.trackerPlayer) this.trackerPlayer.reset();
                }
            }
        };
    }

    process(inputs, outputs) {
        const outL = outputs[0][0];
        const outR = outputs[0].length > 1 ? outputs[0][1] : null;
        let currentVisualValue = 0;

        for (let i = 0; i < outL.length; i++) {
            if (this.isPlaying) this.fadeVol = Math.min(1.0, this.fadeVol + this.fadeStep);
            else this.fadeVol = Math.max(0.0, this.fadeVol - this.fadeStep);

            if (this.fadeVol === 0.0) {
                const idleSample = this.analogOut.process(0);
                outL[i] = idleSample;
                if (outR) outR[i] = idleSample;
                continue;
            }

            let decimationSum = 0;

            if (this.isPlaying && this.trackData && this.trackData.length > 0) {
                this.sampleCounter--;
                if (this.sampleCounter <= 0) {
                    this.sampleCounter += sampleRate / this.playerRate;

                    const frame = this.trackData[this.currentFrame];
                    if (this.trackerPlayer) {
                        this.trackerPlayer.applyFrame(frame);
                    } else if (frame) {
                        for (let r = 0; r < 16; r++) {
                            if (r === 13 && frame[13] === 0xFF) continue;
                            this.core.writeRegister(r, frame[r]);
                        }

                        this.effects.applyFrame(frame, this.digidrums, this.format);
                    }

                    this.currentFrame++;
                    if (this.currentFrame >= this.trackData.length) this.currentFrame = this.loopFrame;
                }

                if (this.trackerPlayer) {
                    decimationSum = this.trackerPlayer.mixSample();
                    this.volA = Math.abs(this.trackerPlayer.levels[0] || 0);
                    this.volB = Math.abs(this.trackerPlayer.levels[1] || 0);
                    this.volC = Math.abs(this.trackerPlayer.levels[2] || 0);
                    const { levels } = this.trackerPlayer;
                    const scale = levels.length; // je Stimme steht nur ihr Anteil am Mix darin
                    this.visualizer.trace(levels[0] * scale, (levels[1] || 0) * scale, (levels[2] || 0) * scale, Math.abs(decimationSum));
                } else {
                    // =====================================================
                    // 2.0 MHz CYCLE-EXACT LOCKSTEP LOOP
                    // =====================================================
                    const cyclesToRun = this.resampler.beginSample();
                    for (let c = 0; c < cyclesToRun; c++) {
                        const effectLevels = this.effects.clockCycle(this.core);
                        const mixedSample = this.core.clockCycle(-1, 0, effectLevels, this.effects.voiceForceGate);
                        this.volA = this.core.volA;
                        this.volB = this.core.volB;
                        this.volC = this.core.volC;
                        this.resampler.write(this.stfRc.process(mixedSample));
                    }
                    decimationSum = this.resampler.process();
                    this.visualizer.trace(this.volA, this.volB, this.volC, this.core.outputSample / YM2149_FULL_SCALE);
                }
            }

            const finalSample = this.analogOut.process(decimationSum) * this.fadeVol;

            outL[i] = finalSample;
            if (outR) outR[i] = finalSample;
            if (i === 0) currentVisualValue = finalSample;
        }

        this.visualizer.update(
            outL, outR, this.isPlaying, this.currentFrame, currentVisualValue, this.regs, this.volA, this.volB, this.volC,
            this.core.noiseOut, this.core.envVol5Bit / 31, this.trackerPlayer || this.effects
        );
        return true;
    }
}

registerProcessor('ym-exact-processor', YMExactProcessor);