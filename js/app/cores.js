// === js/app/cores.js ===
// Klangkerne: Auswahlliste und Laden der Worklets. Jeder Kern spielt alle Formate seiner Maschine.

import { getSidNode, loadEmuCore } from '../audio/audio-controller.js';
import { hasPlayableTrackData } from '../audio/sndh-track.js';
import { displaySettings } from '../visuals/display-settings.js';
import { workletRegistry } from '../worklets/registry.js';
import { byId } from './dom.js';
import { setPlaybackState, syncActiveCore, updateNowPlayingLive } from './playback-view.js';
import { state } from './state.js';
import { handleWorkletMessage } from './telemetry.js';
import { showPosition } from './timeline.js';
import { startPlayback, stopPlayback } from './transport.js';

// Ein gewählter Kern bleibt geladen, auch wenn man zwischendurch die Maschine wechselt.
const loadedCoreIndex = { c64: 0, amiga: 0, atari: 0 };
let reloadTrack = () => {};

async function loadCore(system, index) {
    if (!await loadEmuCore(system, workletRegistry[system][index], handleWorkletMessage)) return;
    loadedCoreIndex[system] = index;
    if (system === 'c64') applySidTemperature();
}

export async function loadDefaultCores() {
    await loadCore('atari', 0);
    await loadCore('c64', 0);
    await loadCore('amiga', 0);
}

function applySidTemperature() {
    const temperature = Number(displaySettings.getEffectiveEmu().sidTemperature) || 55;
    getSidNode()?.port.postMessage({
        type: 'SET_TEMPERATURE',
        value: Math.min(75, Math.max(15, Math.round(temperature)))
    });
}

export function renderCoreSelector() {
    const { activeSystem } = state;
    const select = byId('core-selector');
    select.replaceChildren(...workletRegistry[activeSystem].map((core, index) => {
        // Anzeige vorn: lange Kernnamen würden sie sonst abschneiden.
        const option = document.createElement('option');
        option.value = index;
        option.text = `CPU:[${'#'.repeat(core.cpu).padEnd(4, '-')}] ${core.name}`;
        return option;
    }));
    select.value = String(loadedCoreIndex[activeSystem]);
    syncActiveCore();
}

export async function switchCore(coreIndex) {
    const system = state.activeSystem;
    if (state.isTransitioning || !workletRegistry[system][coreIndex]) return;
    byId('core-selector').value = String(coreIndex);

    const requestToken = ++state.playRequestToken;
    const isOutdated = () => requestToken !== state.playRequestToken || system !== state.activeSystem;
    const wasLoading = state.playbackState === 'loading';
    stopPlayback();
    setPlaybackState(wasLoading || hasPlayableTrackData(state.trackData) ? 'loading' : 'idle', 'RE-WIRING DSP PIPELINE');

    try {
        await loadCore(system, coreIndex);
        if (isOutdated()) return;

        // Der Kernwechsel hat einen Ladevorgang verdrängt: das gewählte Stück neu laden, statt
        // mit den Daten des vorherigen weiterzuspielen.
        if (wasLoading) {
            reloadTrack();
            return;
        }
        if (!hasPlayableTrackData(state.trackData)) {
            setPlaybackState('idle');
            return;
        }
        state.lastKnownFrame = 0;
        state.previousFrame = 0;
        state.playbackSessionId++;
        showPosition(0);
        updateNowPlayingLive(true);
        startPlayback();
    } catch (err) {
        if (isOutdated()) return;
        console.error('[CORE SWITCH]', err);
        setPlaybackState('error', 'DSP CORE RE-WIRE FAILED');
    }
}

// Die vom Nutzer gewählten Kerne aller Maschinen, zum Merken und Wiederherstellen.
export function getCoreChoice() {
    return { ...loadedCoreIndex };
}

export async function restoreCoreChoice(choice) {
    for (const [system, index] of Object.entries(choice)) {
        if (loadedCoreIndex[system] === index) continue;
        if (system === state.activeSystem && hasPlayableTrackData(state.trackData)) await switchCore(index);
        else await loadCore(system, index);
    }
    renderCoreSelector();
}

export function initCores({ onReloadTrack }) {
    reloadTrack = onReloadTrack;
    byId('core-selector').addEventListener('change', event => switchCore(Number(event.target.value)));
    displaySettings.subscribe((_state, { reason }) => {
        if (['emu', 'bypass', 'reset'].includes(reason)) applySidTemperature();
    });
}
