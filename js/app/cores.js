// === js/app/cores.js ===
// Klangkerne: Auswahlliste, Laden der Worklets und die Regel, welcher Atari-Kern zu
// welchem Format passt.

import { getPaulaNode, getSidNode, getYmNode, loadEmuCore } from '../audio/audio-controller.js';
import {
    compatibleAtariCoreEntries, hasPlayableTrackData, isSndhTrack, preferredAtariCoreIndex
} from '../audio/sndh-track.js';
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
let selectedYmCoreIndex = 0; // Wahl des Nutzers für YM-Dateien; SNDH und VGM haben eigene Kerne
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

export function uploadAmigaSamples(samples) {
    const node = getPaulaNode();
    if (!node) return;
    node.port.postMessage({ type: 'CLEAR_SAMPLES' });
    for (const [name, data] of Object.entries(samples || {})) {
        node.port.postMessage({ type: 'UPLOAD_SAMPLE', name, data });
    }
}

export function renderCoreSelector() {
    const { activeSystem, trackData } = state;
    const cores = workletRegistry[activeSystem];
    const entries = activeSystem === 'atari'
        ? compatibleAtariCoreEntries(cores, trackData)
        : cores.map((core, index) => ({ core, index }));

    const select = byId('core-selector');
    select.replaceChildren(...entries.map(({ core, index }) => {
        // Anzeige vorn: lange Kernnamen würden sie sonst abschneiden.
        const option = document.createElement('option');
        option.value = index;
        option.text = `CPU:[${'#'.repeat(core.cpu).padEnd(4, '-')}] ${core.name}`;
        return option;
    }));
    select.value = String(activeSystem === 'atari'
        ? preferredAtariCoreIndex(cores, trackData, selectedYmCoreIndex)
        : loadedCoreIndex[activeSystem]);
    syncActiveCore();
}

export async function routeAtariCoreForTrack() {
    const coreIndex = preferredAtariCoreIndex(workletRegistry.atari, state.trackData, selectedYmCoreIndex);
    if (coreIndex < 0) throw new Error('Kein kompatibler Atari-Audio-Core verfügbar');
    if (loadedCoreIndex.atari !== coreIndex || !getYmNode()) await loadCore('atari', coreIndex);
    renderCoreSelector();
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
        if (system === 'atari') {
            if (!isSndhTrack(state.trackData)) selectedYmCoreIndex = coreIndex;
        } else if (system === 'amiga' && state.loadedAmigaSamples) {
            uploadAmigaSamples(state.loadedAmigaSamples);
        }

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
    return { ...loadedCoreIndex, atari: selectedYmCoreIndex };
}

export async function restoreCoreChoice(choice) {
    for (const [system, index] of Object.entries(choice)) {
        if (getCoreChoice()[system] === index) continue;
        if (system === state.activeSystem && hasPlayableTrackData(state.trackData)) await switchCore(index);
        else if (system === 'atari') selectedYmCoreIndex = index; // lädt mit dem nächsten Stück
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
