// === js/app/system-switch.js ===
// Wechselt die Maschine: Blackout-Animation, Thema, Bibliothek, Kerne und Museum. Das laufende
// Stück wird dabei vollständig verworfen.

import { resetHUD } from '../ui/hud-debugger.js';
import { syncAddressBar } from './address-bar.js';
import { renderCoreSelector } from './cores.js';
import { collapseLabPanel } from './lab-panel.js';
import { clearMediaControls } from './media-controls.js';
import { resetBinaryLive, setMuseumTab, setMuseumTrack } from './museum-panel.js';
import { resetMouseIdleTimer } from './overlays.js';
import { setPlaybackState, syncSubsongDisplay } from './playback-view.js';
import { state, ui } from './state.js';
import { lockSeeking, showPosition } from './timeline.js';
import { resetTracklist } from './tracklist-panel.js';
import { stopPlayback } from './transport.js';

const FADE_MILLISECONDS = 300; // halbe Dauer der CSS-Animation bis zum Blackout-Peak
const SYSTEMS = ['c64', 'amiga', 'atari'];

const fade = () => new Promise(resolve => setTimeout(resolve, FADE_MILLISECONDS));

function applyTheme(system) {
    document.body.classList.remove(...SYSTEMS.map(name => `theme-${name}`));
    document.body.classList.add(`theme-${system}`);
    document.querySelectorAll('.tab-btn').forEach(tab => {
        const isActive = tab.dataset.theme === `theme-${system}`;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-pressed', String(isActive));
    });
}

function discardTrack() {
    Object.assign(state, {
        trackData: [],
        loadedAmigaSamples: null,
        currentTrackIndex: -1,
        loadedTrackIndex: -1,
        currentTrackTitle: '',
        currentSubsongIndex: 1,
        currentChipRegs: null,
        lastKnownFrame: 0,
        previousFrame: 0
    });
    state.playbackSessionId++;
    clearMediaControls();
    setMuseumTrack(null);
    resetBinaryLive();
    resetHUD();
}

export async function switchSystem(system, { isBoot = false } = {}) {
    if (state.isTransitioning) return;
    const isAnimated = !isBoot && (state.activeSystem !== system || state.isPlaying);

    state.playRequestToken++; // laufende Ladevorgänge verwerfen
    stopPlayback();
    if (isAnimated) {
        state.isTransitioning = true;
        document.body.classList.add('system-transitioning');
        window.dispatchEvent(new CustomEvent('trigger-glitch'));
        await fade();
    }

    // Harter Umschaltpunkt im Blackout
    discardTrack();
    state.activeSystem = system;
    state.currentScrollerText = `+++ ${system.toUpperCase()} SYSTEM READY. AWAITING DATA INJECTION... +++`;
    applyTheme(system);
    collapseLabPanel();
    resetTracklist();
    lockSeeking();
    showPosition(0);
    syncSubsongDisplay();
    renderCoreSelector();
    setPlaybackState('idle');
    setMuseumTab('hardware');
    ui.silicon?.setSystem(system);
    ui.displaySetup?.sync();
    window.dispatchEvent(new CustomEvent('hardware-power-cycle'));
    if (!isBoot) syncAddressBar();

    if (isAnimated) {
        await fade();
        document.body.classList.remove('system-transitioning');
        state.isTransitioning = false;
    }
    resetMouseIdleTimer();
}

// Ein laufender Wechsel nimmt keinen zweiten an.
export async function whenSystemSettled() {
    while (state.isTransitioning) await new Promise(resolve => setTimeout(resolve, 50));
}
