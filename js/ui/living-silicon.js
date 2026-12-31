// === js/ui/living-silicon.js ===
// =========================================================
// LIVING SILICON ORCHESTRATOR
// Delegates visualization to highly modular, system-specific
// chip implementations (Strategy Pattern).
// =========================================================

import { Sid6581 } from './silicon/sid-6581.js';
import { Paula8364 } from './silicon/paula-8364.js';
import { Ym2149 } from './silicon/ym-2149.js';

// The die is one large SVG with glow filters. Redrawing it in every browser frame
// cost more than the whole demo stage, so it runs at 30 Hz on every display.
const REDRAW_INTERVAL = 1 / 30;
const FRAME_JITTER = 0.004;

const PLAYBACK_LABELS = {
    idle: 'STANDBY',
    loading: 'DECODING',
    playing: 'LIVE BUS',
    paused: 'BUS HALTED',
    error: 'FAULT'
};

export class LivingSilicon {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.statusEl = document.getElementById('silicon-playback-status');
        this.activeSystem = null;
        this.activeChip = null;
        this.playbackState = 'idle';
        this.lastRedraw = -Infinity;
        this.peakVolumes = new Float32Array(4);
    }

    setSystem(system) {
        if (this.activeSystem === system) return;
        this.activeSystem = system;

        // Strategy/Factory Routing
        if (system === 'c64') {
            this.activeChip = new Sid6581(this.container);
        } else if (system === 'amiga') {
            this.activeChip = new Paula8364(this.container);
        } else if (system === 'atari') {
            this.activeChip = new Ym2149(this.container);
        }

        if (this.activeChip) {
            this.activeChip.mount();
        }
    }

    setPlaybackState(state = 'idle') {
        this.playbackState = state;
        if (this.container) this.container.dataset.playbackState = state;
        if (!this.statusEl || !this.statusEl.isConnected) {
            this.statusEl = document.getElementById('silicon-playback-status');
        }
        if (this.statusEl) {
            this.statusEl.dataset.state = state;
            this.statusEl.textContent = PLAYBACK_LABELS[state] || PLAYBACK_LABELS.idle;
        }
    }

    update(channelVolumes, currentRegs, t, sidRegisterWriteRate = 0) {
        if (!this.activeChip) return;
        // Short notes between two redraws still have to light up.
        for (let i = 0; i < this.peakVolumes.length; i++) {
            this.peakVolumes[i] = Math.max(this.peakVolumes[i], channelVolumes[i] || 0);
        }
        const elapsed = t - this.lastRedraw;
        if (elapsed >= 0 && elapsed < REDRAW_INTERVAL - FRAME_JITTER) return;
        this.lastRedraw = t;

        if (this.playbackState === 'playing') {
            this.activeChip.update(this.peakVolumes, currentRegs, t, sidRegisterWriteRate);
            this.activeChip.moveBusPackets(t);
        }
        this.activeChip.syncReadout();
        this.peakVolumes.fill(0);
    }
}