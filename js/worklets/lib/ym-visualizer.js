// === js/worklets/lib/ym-visualizer.js ===
// =========================================================
// YM2149 VISUALIZER I/O DISPATCHER
// Shared zero-allocation copy-mode visualizer buffer for all ST cores
// =========================================================

import { writeVisualSnapshotAudioFrame } from '../../audio/playback-timing.js';

export class YMVisualizer {
    constructor(port) {
        this.port = port;
        this.visualView = new Float32Array(42);
        this.visCounter = 0;
        this.wasAudible = false;
        this.wasPlaying = false;
    }

    update(isPlaying, currentFrame, currentVisualValue, regs, volA, volB, volC, noiseOutput = 0, envelopeLevel = 0, digiStreamMask = 0) {
        this.visCounter++;
        if (this.visCounter % 4 === 0) {
            const isAudible = Math.abs(currentVisualValue) > 0.001;
            if (isPlaying || this.wasPlaying || isAudible || this.wasAudible) {
                const view = this.visualView;
                view[0] = 2; // System Flag: 2 = Atari ST
                view[1] = isPlaying ? 1 : 0;
                view[2] = currentFrame;
                view[3] = currentVisualValue;

                // Die 16 Hardware-Register befüllen
                for (let r = 0; r < 16; r++) {
                    view[4 + r] = regs[r];
                }
                // VGM-Streams melden gehaltene CPU-DAC-Aktivität getrennt von
                // den YM5/YM6-Digidrum-Triggern in R14/R15.
                view[20] = digiStreamMask & 0x07;

                // Kanallautstärken für die Rasterbars (Index 34-36)
                view[34] = volA;
                view[35] = volB;
                view[36] = volC;
                view[37] = 0.0; // Ungenutzt für ST
                view[38] = noiseOutput > 0 ? 1 : 0;
                view[39] = Math.round(Math.max(0, Math.min(1, envelopeLevel)) * 255);
                writeVisualSnapshotAudioFrame(view, globalThis.currentFrame + 128);

                this.port.postMessage(view);
            }
            this.wasAudible = isAudible;
            this.wasPlaying = isPlaying;
        }
    }
}