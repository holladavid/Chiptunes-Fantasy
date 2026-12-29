// === js/app/track-loader.js ===
// Wählt, lädt und wechselt Stücke und Subsongs. „Weiter“ meint immer das Stück; welcher
// Subsong nach dem Ende folgt, entscheidet audio/track-navigation.js.

import { getAudioContext, getSidNode } from '../audio/audio-controller.js';
import { createSndhTrackData, hasPlayableTrackData } from '../audio/sndh-track.js';
import { neighborSubsong, neighborTrackIndex, nextAutoplaySubsong } from '../audio/track-navigation.js';
import { resetHUD } from '../ui/hud-debugger.js';
import { resolveTrackTitle } from '../ui/now-playing-console.js';
import { syncAddressBar, syncCopyLinkButton } from './address-bar.js';
import { routeAtariCoreForTrack, uploadAmigaSamples } from './cores.js';
import { clearMediaControls, syncMediaTrack } from './media-controls.js';
import {
    clearBinaryBadges, keepMuseumTab, resetBinaryLive, setBinaryLive, setMuseumTab, setMuseumTrack, syncBinaryAnalysisDOM
} from './museum-panel.js';
import { getActiveCoreName, setPlaybackState, syncSubsongDisplay } from './playback-view.js';
import {
    getSelectedTrack, getSubsongCount, getSubsongSeconds, getTracks, isHipcTrack, isLoadedHipcTrack, isLoadedSidTrack,
    isLoadedSndhTrack, state
} from './state.js';
import { hideAmigaLedOverride, setTrackEndListener } from './telemetry.js';
import { lockSeeking, showPosition, syncSeekable } from './timeline.js';
import { buildSubsongScrollerText, describeTrack, sidTimerText } from './track-dossier.js';
import { getVisibleTrackEntries, revealTrack } from './tracklist-panel.js';
import { resumeAudio, resumePlayback, startPlayback, stopPlayback } from './transport.js';

const SID_FRAMES_PER_SECOND = 50;
const SID_FALLBACK_SECONDS = 180;
const LOADING_TEXT = {
    c64: '+++ DOWNLOADING AND PARSING BINARY C64 PSID FILE... +++',
    amiga: '+++ DOWNLOADING AND PARSING BINARY AMIGA MODULE... +++',
    atari: '+++ DOWNLOADING AND PARSING BINARY YM FILE... +++'
};

function sidLengthInFrames(subsong) {
    const seconds = state.trackData.lengths?.[subsong - 1] || state.trackData.lengths?.[0] || SID_FALLBACK_SECONDS;
    return seconds * SID_FRAMES_PER_SECOND;
}

// Der Scene-DJ liest den Subsong aus den Metadaten des Stücks.
function setSubsong(subsong) {
    state.currentSubsongIndex = subsong;
    state.trackData.metadata.currentSubsong = subsong;
}

// Übernimmt die geparste Datei als aktuelles Stück und bestimmt den Subsong.
const ADOPT = {
    c64(parsed, { song }) {
        const requested = Number(song) + 1;
        const isAvailable = requested >= 1 && requested <= (parsed.metadata.songs || 1);
        state.trackData = parsed;
        state.loadedAmigaSamples = null;
        setSubsong(isAvailable ? requested : (parsed.startSong || 1));
        parsed.length = sidLengthInFrames(state.currentSubsongIndex);
    },
    amiga(parsed) {
        state.trackData = parsed.isSequenced ? parsed : framesAsTrack(parsed);
        state.loadedAmigaSamples = parsed.samples || null;
        uploadAmigaSamples(state.loadedAmigaSamples);
        setSubsong(isHipcTrack(parsed) ? (parsed.selectedSong || 0) + 1 : 1);
    },
    atari(parsed, options) {
        if (parsed.format === 'SNDH') state.trackData = createSndhTrackData(parsed, options);
        else if (parsed.format === 'VGM' || parsed.isSequenced) state.trackData = parsed;
        else state.trackData = framesAsTrack(parsed);
        state.loadedAmigaSamples = null;
        setSubsong(state.trackData.selectedSubtune || 1);
    }
};

function framesAsTrack({ frames, digidrums, metadata, tracker }) {
    return Object.assign(frames, { digidrums: digidrums || [], metadata, tracker: tracker || null });
}

// options: song (0-basiert), fromLink, preserveMuseumTab
export async function selectAndPlayTrack(index, options = {}) {
    const track = getTracks()[index];
    if (state.isTransitioning || !track) return;
    state.lastTrackChangeTime = performance.now();
    const requestToken = ++state.playRequestToken;
    const isOutdated = () => requestToken !== state.playRequestToken;

    resumeAudio();
    hideAmigaLedOverride();
    stopPlayback();
    clearMediaControls();

    state.currentTrackIndex = index;
    state.loadedTrackIndex = -1;
    state.currentTrackTitle = resolveTrackTitle('', track);
    state.currentSubsongIndex = 1;
    state.lastKnownFrame = 0;
    state.previousFrame = 0;
    state.currentScrollerText = LOADING_TEXT[state.activeSystem];

    resetHUD();
    syncCopyLinkButton();
    lockSeeking();
    setPlaybackState('loading', `READING ${track.path}`);
    revealTrack(track);

    try {
        const parsed = await track.loadAsync(options);
        if (isOutdated()) return;
        ADOPT[state.activeSystem](parsed, options);
        if (state.activeSystem === 'atari') {
            await routeAtariCoreForTrack();
            if (isOutdated()) return;
        }
        state.loadedTrackIndex = index;
        presentLoadedTrack(track, options);
        state.playbackSessionId++;
        syncMediaTrack(track);
        syncAddressBar();
        startPlayback();
    } catch (err) {
        if (isOutdated()) return;
        if (options.fromLink && options.song !== undefined) {
            // Der Link nennt einen Subsong, den die Datei nicht hat: Stück normal starten.
            selectAndPlayTrack(index);
            return;
        }
        console.error('[TRACK LOAD]', err);
        presentLoadError(err);
    }
}

function presentLoadedTrack(track, options) {
    state.currentTrackTitle = resolveTrackTitle(state.trackData.metadata?.name, track);
    syncSubsongDisplay();
    syncSeekable();
    setPlaybackState('loading', 'DECODING COMPLETE · ROUTING AUDIO BUS');

    const dossier = describeTrack({
        system: state.activeSystem,
        track: state.trackData,
        subsong: state.currentSubsongIndex,
        title: state.currentTrackTitle
    });
    resetBinaryLive(dossier.live);
    state.currentScrollerText = dossier.scrollerText;
    setMuseumTrack({ composerInfo: track.composerInfo || '', gridHTML: dossier.gridHTML });
    if (options.preserveMuseumTab) keepMuseumTab();
    else setMuseumTab('story');
}

// fetch() meldet eine fehlende Verbindung als TypeError, je nach Browser mit anderem Text.
function describeLoadError(err) {
    const isNetworkError = err instanceof TypeError && /fetch|network|load failed/i.test(err.message);
    if (isNetworkError) return 'NO CONNECTION · OFFLINE YOU CAN PLAY EVERY TUNE YOU HAVE HEARD BEFORE';
    return err.message || 'UNKNOWN BINARY FORMAT ERROR';
}

function presentLoadError(err) {
    const message = describeLoadError(err);
    state.trackData = [];
    state.loadedAmigaSamples = null;
    state.loadedTrackIndex = -1;
    state.currentSubsongIndex = 1;
    state.isPlaying = false;
    syncSubsongDisplay();
    lockSeeking();
    clearMediaControls();
    setPlaybackState('error', message);
    state.currentScrollerText = '+++ ERROR LOADING FILE +++ BUS HALTED +++ RETRY OR SELECT ANOTHER TRACK +++';
    resetBinaryLive();
    setMuseumTrack({ errorMessage: message });
    setMuseumTab('story');
}

// --- Subsongs ---

// Der SID wechselt im laufenden Worklet, ohne die Datei neu zu laden.
function changeSidSubsong(subsong) {
    const { trackData } = state;
    const meta = trackData.metadata;
    state.playbackSessionId++;
    setSubsong(subsong);
    state.lastKnownFrame = 0;
    state.previousFrame = 0;
    trackData.length = sidLengthInFrames(subsong);
    getSidNode().port.postMessage({ type: 'CHANGE_SUBSONG', frame: subsong, length: trackData.length });

    showPosition(0);
    syncSubsongDisplay();
    setBinaryLive({ song: `${subsong} / ${meta.songs || 1}`, timr: sidTimerText(meta, subsong) });
    clearBinaryBadges();
    syncBinaryAnalysisDOM(true);
    state.currentScrollerText = buildSubsongScrollerText({ meta, title: state.currentTrackTitle, subsong });
    if (state.isPlaying) setPlaybackState('playing', `SUB ${subsong}/${meta.songs} · ${getActiveCoreName()}`);
    else setPlaybackState('paused');
    syncMediaTrack(getSelectedTrack());
    syncAddressBar();
}

// HIPC- und SNDH-Subsongs haben eigene Längen und Abspielroutinen: über den normalen Ladeweg.
function changeSubsong(subsong) {
    if (isLoadedSidTrack()) changeSidSubsong(subsong);
    else if (isLoadedHipcTrack() || isLoadedSndhTrack()) {
        selectAndPlayTrack(state.currentTrackIndex, { song: subsong - 1, preserveMuseumTab: true });
    }
}

export function stepSubsong(step) {
    if (state.isTransitioning || !getAudioContext()) return;
    const subsong = neighborSubsong(state.currentSubsongIndex, getSubsongCount(), step);
    if (subsong === null) return;
    resumeAudio();
    changeSubsong(subsong);
    // SID schaltet ohne Neuladen um; aus der Pause heraus muss die Wiedergabe selbst anlaufen.
    if (isLoadedSidTrack() && !state.isPlaying) resumePlayback();
}

// --- Stücke ---

// Wechselt immer das Stück, auch wenn das aktuelle mehrere Subsongs hat.
export function stepTrack(step) {
    if (state.isTransitioning || !getAudioContext()) return;
    resumeAudio();
    const index = neighborTrackIndex(state.currentTrackIndex, getTracks().length, step);
    if (index >= 0) selectAndPlayTrack(index);
}

function playWhatFollows() {
    const subsong = nextAutoplaySubsong({
        current: state.currentSubsongIndex,
        total: getSubsongCount(),
        seconds: getSubsongSeconds(),
        playAll: getSelectedTrack()?.playAllSubsongs
    });
    if (subsong) changeSubsong(subsong);
    else stepTrack(1);
}

export function requestPlay() {
    if (state.isTransitioning || state.isPlaying || state.playbackState === 'loading' || !getAudioContext()) return;
    resumeAudio();
    if (hasPlayableTrackData(state.trackData)) resumePlayback();
    else if (state.playbackState === 'error' && state.currentTrackIndex >= 0) selectAndPlayTrack(state.currentTrackIndex);
    else selectAndPlayTrack(getVisibleTrackEntries()[0]?.index ?? 0);
}

export function requestPause() {
    if (state.isPlaying) stopPlayback();
}

export function requestPlayPause() {
    if (state.isPlaying) requestPause();
    else requestPlay();
}

export function initTrackLoader() {
    setTrackEndListener(playWhatFollows);
}
