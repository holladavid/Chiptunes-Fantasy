// === js/app/playback-view.js ===
// Zeigt den Wiedergabezustand überall an: Statusleiste, Now-Playing-Konsole, Vollbildleiste,
// Living Silicon, Pure Audio und Subsong-Anzeige. Steuert selbst nichts.

import { neighborSubsong } from '../audio/track-navigation.js';
import { hasPlayableTrackData, indefiniteDurationLabel } from '../audio/sndh-track.js';
import { formatFrameTime } from '../audio/playback-timing.js';
import { sidModelName } from '../ui/silicon/core-labels.js';
import { buildNowPlayingModel, formatOrigin, NowPlayingConsole } from '../ui/now-playing-console.js';
import { byId, isVisualFullscreen, setLabel } from './dom.js';
import { resetMouseIdleTimer } from './overlays.js';
import {
    canSeekActiveTrack, getActiveCore, getSelectedTrack, getSubsongCount, getTracks, isLoadedSidTrack, state, ui
} from './state.js';
import { syncTracklistPlaybackState } from './tracklist-panel.js';

const SYSTEM_NAMES = { c64: 'C64', amiga: 'AMIGA', atari: 'ATARI ST' };
const STATUS_LABELS = {
    idle: 'STANDBY',
    loading: 'DECODING',
    playing: 'BUS ACTIVE',
    paused: 'BUS HALTED',
    error: 'FAULT'
};
const DEFAULT_DETAILS = {
    idle: 'SELECT A TRACK FROM THE ARCHIVE',
    loading: 'FETCHING + PARSING BINARY DATA',
    paused: 'POSITION PRESERVED · BUS STANDBY',
    error: 'ROM INJECTION FAILED'
};
// Titel über dem Chip; er nennt den Klangcharakter, nicht den langen Kernnamen der Auswahl.
// {model} ist der SID, für den das Stück geschrieben ist.
const SILICON_TITLES = {
    'sid-exact': 'SID {model} EXACT',
    'sid-fantasy': 'SID {model} FANTASY STUDIO',
    'sid-bladerunner': 'SID · BLADE RUNNER SYNTHS',
    'sid-simple': 'SID {model} SIMPLE',
    'paula-exact': 'MOS 8364 PAULA EXACT',
    'paula-fantasy': 'PAULA FANTASY STUDIO',
    'ym-exact': 'YM2149F CYCLE-EXACT',
    'ym-standard': 'ATARI ST YM2149F',
    'ym-fantasy': 'YM2149F FANTASY STUDIO',
    'ym-bladerunner': 'YM2149F · CS-80 BLADE RUNNER',
    'sndh-exact': 'ATARI ST 68000 · SNDH',
    'vgm-exact': 'YM2149F · VGM EVENT STREAM'
};

export function formatTime(frames) {
    return formatFrameTime(frames, state.trackData);
}

export function formatTotalTime() {
    return indefiniteDurationLabel(state.trackData) || formatTime(state.trackData.length);
}

export function getActiveCoreName() {
    return getActiveCore()?.name || '';
}

export function syncActiveCore() {
    const label = `${SYSTEM_NAMES[state.activeSystem]} · ${getActiveCoreName()}`;
    const element = byId('now-playing-system');
    element.textContent = label;
    element.title = label;
    const siliconTitle = (SILICON_TITLES[getActiveCore()?.id] || getActiveCoreName()).replace('{model}', sidModelName(state.trackData));
    byId('living-silicon-core').textContent = ` · ${siliconTitle}`;
    byId('chip-zoom-title').textContent = siliconTitle;
    ui.silicon?.setCore(getActiveCore()?.id, state.trackData);
}

export function updateNowPlayingLive(force = false) {
    if (!force && !isVisualFullscreen()) return;

    const totalFrames = state.trackData.length || 0;
    const hasTrack = hasPlayableTrackData(state.trackData);
    const currentTime = hasTrack ? formatTime(state.lastKnownFrame) : '00:00';
    const totalTime = hasTrack
        ? (indefiniteDurationLabel(state.trackData) || formatTime(totalFrames))
        : '00:00';
    const progress = totalFrames > 0 ? state.lastKnownFrame / totalFrames : 0;
    const seekable = canSeekActiveTrack();

    if (ui.nowPlaying) {
        ui.nowPlaying.updateLive({
            currentTime,
            totalTime,
            progress,
            levels: state.isEcoMode ? state.channelVolumes : state.audibleVolumes,
            playing: state.isPlaying,
            seekable
        }, force);
    }
    if (ui.fullscreen) {
        ui.fullscreen.updateTimeline({ currentTime, totalTime, progress, seekable });
    }
}

function syncNowPlayingConsole() {
    if (!ui.nowPlaying) return;
    const metadata = state.loadedTrackIndex === state.currentTrackIndex ? state.trackData.metadata || null : null;
    ui.nowPlaying.updateTrack(buildNowPlayingModel({
        system: state.activeSystem,
        metadata,
        selectedSong: getSelectedTrack(),
        trackIndex: state.currentTrackIndex,
        tracks: getTracks(),
        currentSubsong: state.currentSubsongIndex
    }));
    updateNowPlayingLive(true);
}

export function syncStageModeUI() {
    const fullscreen = isVisualFullscreen();
    const mode = state.isEcoMode ? 'pure-audio' : (fullscreen ? 'fullscreen' : 'windowed');
    const labels = { windowed: 'WINDOWED', fullscreen: 'FULLSCREEN', 'pure-audio': 'PURE AUDIO' };
    document.body.dataset.stageMode = mode;

    const status = document.getElementById('stage-mode-status');
    if (status) status.dataset.mode = mode;
    const statusLabel = document.getElementById('stage-mode-label');
    if (statusLabel) statusLabel.textContent = labels[mode];

    const fullscreenButton = document.getElementById('btn-fullscreen');
    if (fullscreenButton) {
        setLabel(fullscreenButton, '[ ', fullscreen ? 'EXIT' : 'FULL', ' ]');
        fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
        fullscreenButton.setAttribute('aria-label', fullscreen ? 'Vollbild beenden' : 'Vollbild aktivieren');
    }

    for (const button of [document.getElementById('btn-eco'), document.getElementById('fs-btn-eco')]) {
        if (!button) continue;
        button.textContent = button.id.startsWith('fs-')
            ? (state.isEcoMode ? '[ RESUME GFX ]' : '[ HALT GFX ]')
            : (state.isEcoMode ? 'RESUME GFX' : 'HALT GFX');
        button.setAttribute('aria-pressed', String(state.isEcoMode));
    }
}

function syncEcoPlaybackUI() {
    const status = byId('eco-playback-state');
    status.dataset.state = state.playbackState;
    status.textContent = STATUS_LABELS[state.playbackState];
    byId('eco-track-title').textContent = state.currentTrackTitle || 'AWAITING INJECTION';
}

export function syncSubsongDisplay() {
    const display = document.getElementById('subsong-display');
    const totalSongs = getSubsongCount();
    const visible = totalSongs > 1 || (totalSongs > 0 && isLoadedSidTrack());
    if (display) {
        display.classList.toggle('hidden', !visible);
        if (visible) setLabel(display, '[SUB ', `${state.currentSubsongIndex}/${totalSongs}`, ']');
        else display.textContent = '';
    }

    const hasPrevious = neighborSubsong(state.currentSubsongIndex, totalSongs, -1) !== null;
    const hasNext = neighborSubsong(state.currentSubsongIndex, totalSongs, 1) !== null;
    document.getElementById('subsong-control')?.classList.toggle('hidden', !visible);
    for (const [id, enabled] of [['btn-subsong-prev', hasPrevious], ['btn-subsong-next', hasNext]]) {
        const button = document.getElementById(id);
        if (!button) continue;
        button.classList.toggle('hidden', totalSongs < 2);
        button.disabled = !enabled;
    }
    ui.fullscreen?.updateSubsongs({ visible: totalSongs > 1, hasPrevious, hasNext });
}

function getTitleWithSubsong() {
    if (!state.currentTrackTitle) return '[ AWAITING INJECTION ]';
    const totalSongs = getSubsongCount();
    return totalSongs > 1
        ? `${state.currentTrackTitle} [SUB ${state.currentSubsongIndex}/${totalSongs}]`
        : state.currentTrackTitle;
}

// Dritte Zeile bei laufendem Stück. Der Klangkern steht schon in der ersten.
export function describeOrigin() {
    const metadata = state.loadedTrackIndex === state.currentTrackIndex ? state.trackData.metadata : null;
    return formatOrigin(state.currentTrackTitle, metadata, getSelectedTrack()) || getActiveCoreName();
}

export function setPlaybackState(nextState, detail = '') {
    state.playbackState = nextState;
    const nowPlaying = document.getElementById('now-playing');
    const status = byId('playback-status');
    const title = document.getElementById('now-playing-title');
    const detailElement = document.getElementById('now-playing-detail');

    document.body.dataset.playbackState = nextState;
    if (nowPlaying) {
        nowPlaying.dataset.state = nextState;
        nowPlaying.setAttribute('aria-busy', String(nextState === 'loading'));
    }
    if (status) status.textContent = STATUS_LABELS[nextState];
    if (title) title.textContent = state.currentTrackTitle || 'AWAITING INJECTION';
    if (detailElement) detailElement.textContent = detail || DEFAULT_DETAILS[nextState] || describeOrigin();

    syncActiveCore();
    syncNowPlayingConsole();
    syncTracklistPlaybackState();
    syncEcoPlaybackUI();
    syncStageModeUI();

    byId('chip-zoom-track').textContent = getTitleWithSubsong();
    if (ui.silicon) ui.silicon.setPlaybackState(nextState);

    if (ui.fullscreen) {
        ui.fullscreen.updateTrack(getTitleWithSubsong());
        ui.fullscreen.updatePlaybackState(nextState);
    }

    if (nextState === 'loading' || nextState === 'playing' || nextState === 'error') {
        resetMouseIdleTimer();
    }
}

export function initPlaybackView({ onSeekRatio }) {
    ui.nowPlaying = new NowPlayingConsole();
    ui.nowPlaying.bindSeek(onSeekRatio);
    syncNowPlayingConsole();
    syncEcoPlaybackUI();
    syncStageModeUI();
}
