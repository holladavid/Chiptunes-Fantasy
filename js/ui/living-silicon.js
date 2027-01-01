// === js/ui/living-silicon.js ===
// =========================================================
// LIVING SILICON ORCHESTRATOR
// Delegates visualization to highly modular, system-specific
// chip implementations (Strategy Pattern).
// =========================================================

import { CHIP_DETAIL_COUNT } from '../audio/chip-details.js';
import { coreLabels } from './silicon/core-labels.js';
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
        this.peakLevels = new Float32Array(4);
        this.details = new Float32Array(CHIP_DETAIL_COUNT);
        this.coreId = null;
        this.trackData = null;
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
            this.activeChip.setCoreLabels(coreLabels(this.coreId, this.trackData));
        }
    }

    // Register und Pins gehören zum Chip; was dahinter rechnet, hängt vom gewählten Klangkern ab.
    setCore(coreId, trackData = null) {
        this.coreId = coreId;
        this.trackData = trackData;
        this.activeChip?.setCoreLabels(coreLabels(coreId, trackData));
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

    // chip: AudibleChipState mit allen seit dem letzten Aufruf hörbar gewordenen Registerbildern
    update(chip, t) {
        if (!this.activeChip) return;
        this.keepPeaks(chip.volumes, chip.details);
        for (const snapshot of chip.snapshots || []) this.keepPeaks(snapshot.channelVolumes, snapshot.details);

        const elapsed = t - this.lastRedraw;
        if (elapsed >= 0 && elapsed < REDRAW_INTERVAL - FRAME_JITTER) return;
        this.lastRedraw = t;

        if (this.playbackState === 'playing' && chip.isHeard) {
            this.details.set(chip.details);
            for (let i = 0; i < this.activeChip.measuredLevels; i++) this.details[i] = this.peakLevels[i];
            this.activeChip.update(this.peakVolumes, chip.regs, t, chip.busRate, this.details);
            this.activeChip.moveBusPackets(t);
        }
        this.activeChip.syncReadout();
        this.peakVolumes.fill(0);
        this.peakLevels.fill(0);
    }

    // Short notes between two redraws still have to light up.
    keepPeaks(volumes, details) {
        for (let i = 0; i < this.peakVolumes.length; i++) {
            this.peakVolumes[i] = Math.max(this.peakVolumes[i], volumes[i] || 0);
            this.peakLevels[i] = Math.max(this.peakLevels[i], details[i] || 0);
        }
    }
}
