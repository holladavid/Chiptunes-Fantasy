// AudioWorklet adapter for original 68000 SNDH replay.
// The shared YM2149 core, polyphase resampler, analog filter and Atari master
// channel are reused; YM register-dump processors remain separate.

import { SndhRenderer } from '../lib/sndh-replay.js';
import { YMVisualizer } from '../lib/ym-visualizer.js';

class SndhExactProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.renderer = null;
        this.track = null;
        this.subtune = 1;
        this.length = 0;
        this.isPlaying = false;
        this.failed = false;
        this.fadeVol = 0;
        this.fadeStep = 1 / Math.max(1, Math.round(0.010 * sampleRate));
        this.visualizer = new YMVisualizer(this.port);
        this.emptyRegs = new Uint8Array(16);

        this.port.onmessage = event => {
            const msg = event.data;
            if (msg.type === 'PLAY_TRACK') this.play(msg);
            else if (msg.type === 'STOP_TRACK') this.isPlaying = false;
            else if (msg.type === 'RESUME_TRACK') {
                if (this.renderer && !this.failed) this.isPlaying = true;
            } else if (msg.type === 'SEEK_TRACK') {
                this.port.postMessage({ type: 'PLAYBACK_ERROR', code: 'SEEK_UNSUPPORTED', message: 'SNDH-Maschinencode ist in diesem Vertikalschnitt nicht seekbar.' });
            }
        };
    }

    play(msg) {
        this.isPlaying = false;
        this.failed = false;
        try {
            if (this.renderer) this.renderer.dispose();
            this.track = msg.track;
            this.subtune = msg.subtune;
            this.length = msg.length;
            this.renderer = new SndhRenderer(this.track, {
                sampleRate,
                subtune: this.subtune,
                length: this.length,
                autoLoop: true,
            });
            this.fadeVol = 0;
            this.isPlaying = true;
        } catch (error) {
            this.renderer = null;
            this.reportError(error);
        }
    }

    reportError(error) {
        this.failed = true;
        this.isPlaying = false;
        this.port.postMessage({
            type: 'PLAYBACK_ERROR',
            code: error?.code || 'SNDH_PLAYBACK_FAILED',
            message: error?.message || String(error),
        });
    }

    process(inputs, outputs) {
        const outL = outputs[0][0];
        const outR = outputs[0].length > 1 ? outputs[0][1] : null;
        let currentVisualValue = 0;
        const machine = this.renderer?.machine || null;
        const core = this.renderer?.core || null;

        for (let index = 0; index < outL.length; index++) {
            if (this.isPlaying) this.fadeVol = Math.min(1, this.fadeVol + this.fadeStep);
            else this.fadeVol = Math.max(0, this.fadeVol - this.fadeStep);

            let sample = 0;
            if (this.fadeVol > 0 && this.renderer) {
                if (this.isPlaying && !this.failed) {
                    try {
                        sample = this.renderer.renderSample();
                    } catch (error) {
                        this.reportError(error);
                        sample = 0;
                    }
                } else {
                    sample = this.renderer.renderIdleSample();
                }
                sample *= this.fadeVol;
            }
            outL[index] = sample;
            if (outR) outR[index] = sample;
            if (index === 0) currentVisualValue = sample;
        }

        this.visualizer.update(
            this.isPlaying,
            machine?.currentFrame || 0,
            currentVisualValue,
            core?.regs || this.emptyRegs,
            core?.volA || 0,
            core?.volB || 0,
            core?.volC || 0,
            core?.noiseOut || 0,
            (core?.envVol5Bit || 0) / 31
        );
        return true;
    }
}

registerProcessor('sndh-exact-processor', SndhExactProcessor);
