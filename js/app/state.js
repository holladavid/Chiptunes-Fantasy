// === js/app/state.js ===
// Gemeinsamer Zustand der App und reine Abfragen darauf. Ändert weder DOM noch Audio.
// Einzelne Module ändern Felder direkt; wer was ändert, steht bei den Feldern.

import { CHIP_DETAIL_COUNT } from '../audio/chip-details.js';
import { hasPlayableTrackData, isSndhTrack } from '../audio/sndh-track.js';
import { VisualSnapshotQueue } from '../visuals/scene-dj.js';
import { workletRegistry } from '../worklets/registry.js';
import { trackRegistry } from '../../tracks/index.js';

export const state = {
    // Maschine und Ablauf (system-switch.js, stage.js, app.js)
    activeSystem: 'c64',
    hasBooted: false,
    isTransitioning: false, // verhindert Spam-Klicken der Tabs
    isEcoMode: false,
    museumPlace: null,      // '' in der Halle, sonst das Exponat; null außerhalb des Museums (museum.js)

    // Stück (track-loader.js)
    trackData: [],
    currentTrackIndex: -1, // ausgewählt
    loadedTrackIndex: -1,  // fertig geladen
    currentTrackTitle: '',
    currentSubsongIndex: 1,
    currentScrollerText: '+++ INITIALIZING DEMO ENGINE... +++',
    lastTrackChangeTime: 0,

    // Wiedergabe (transport.js, playback-view.js)
    isPlaying: false,
    playbackState: 'idle', // idle | loading | playing | paused | error
    playRequestToken: 0,   // entwertet überholte Ladevorgänge
    playbackSessionId: 0,  // sagt dem Scene-DJ, dass ein neues Stück beginnt
    lastKnownFrame: 0,
    previousFrame: 0,

    // Live-Daten aus den Worklets (telemetry.js)
    currentOscValue: 0,
    currentChipRegs: null,
    sidRegisterWriteRate: 0,
    channelVolumes: new Float32Array(4),
    audibleVolumes: new Float32Array(4), // dieselben Pegel, sobald man sie hört
    chipDetails: new Float32Array(CHIP_DETAIL_COUNT)
};

export const visualSnapshotQueue = new VisualSnapshotQueue();

// Oberflächenteile, die erst beim Boot entstehen (app.js).
export const ui = {
    fullscreen: null,
    displaySetup: null,
    nowPlaying: null,
    silicon: null,
    sceneDj: null
};

export function getTracks() {
    return trackRegistry[state.activeSystem] || [];
}

export function getSelectedTrack() {
    return getTracks()[state.currentTrackIndex] || null;
}

export function getActiveCore() {
    const select = document.getElementById('core-selector');
    return workletRegistry[state.activeSystem]?.[Number(select?.value) || 0];
}

export function isHipcTrack(track) {
    return Boolean(track && (track.type === 'HIPC' || track.type === 'COSO'));
}

function isLoaded(system) {
    return state.activeSystem === system && state.loadedTrackIndex === state.currentTrackIndex;
}

export function isLoadedAmigaTrack() {
    return isLoaded('amiga') && hasPlayableTrackData(state.trackData);
}

export function isLoadedSndhTrack() {
    return isLoaded('atari') && isSndhTrack(state.trackData);
}

export function isLoadedSidTrack() {
    return isLoaded('c64') && Boolean(state.trackData?.isSidFile);
}

export function canSeekActiveTrack() {
    return state.trackData.length > 0 && !isSndhTrack(state.trackData) &&
        (state.activeSystem === 'amiga' || state.activeSystem === 'atari');
}

// 0, solange kein Stück mit Subsong-Verzeichnis geladen ist.
export function getSubsongCount() {
    const songs = Number(state.trackData.metadata?.songs) || 1;
    if (isLoadedSidTrack() || isLoadedSndhTrack()) return songs;
    // XM und die meisten MOD enthalten nur ein Lied; dort hat die Auswahl nichts zu suchen.
    return isLoadedAmigaTrack() && (songs > 1 || isHipcTrack(state.trackData)) ? songs : 0;
}

export function getDefaultSubsong() {
    if (isLoadedSidTrack()) return state.trackData.startSong || 1;
    if (isLoadedSndhTrack()) return state.trackData.sndh.defaultSubtune || 1;
    return 1;
}

// HIPC-Dateien nennen keine Längen; sie fehlen dann und gelten als unbekannt.
export function getSubsongSeconds() {
    if (isLoadedSidTrack() || isLoadedAmigaTrack()) return state.trackData.lengths || [];
    if (isLoadedSndhTrack()) return state.trackData.sndh.subtunes.map(subtune => subtune.seconds);
    return [];
}
