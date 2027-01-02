// === js/app.js ===
// =========================================================================
//                  CHIPTUNES FANTASY - MAIN APP CONTROLLER
// =========================================================================
// Startet die App und verdrahtet die Module aus js/app/. Hier steht keine Fachlogik;
// die Karte der Module ist in CONTRIBUTING.md.

import { alignAnalyser, getAnalyserNode, getAudioContext, initAudioEngine, setMasterVolume } from './audio/audio-controller.js';
import { loadMasterVolume, saveMasterVolume } from './audio/master-volume.js';
import { getVisualSnapshotDueAudioFrame } from './audio/playback-timing.js';
import { hasPlayableTrackData } from './audio/sndh-track.js';
import { findExhibit } from './content/exhibits.js';
import { getAddressLink, getMuseumPlace, shareTrackLink, syncBootLink } from './app/address-bar.js';
import { initChipZoom, isChipZoomed } from './app/chip-zoom.js';
import { initCores, loadDefaultCores } from './app/cores.js';
import { byId, isVisualFullscreen } from './app/dom.js';
import { initLabPanel } from './app/lab-panel.js';
import { initMediaControls } from './app/media-controls.js';
import { advanceMuseum, closeMuseum, initMuseum, isMuseumOpen, leaveMuseum, visitMuseum } from './app/museum.js';
import { initMuseumPanel, openMuseumEntry } from './app/museum-panel.js';
import { initOverlays, resetMouseIdleTimer } from './app/overlays.js';
import { getActiveCoreName, initPlaybackView, setPlaybackState } from './app/playback-view.js';
import { initShortcuts } from './app/shortcuts.js';
import { initSpeedTest } from './app/speed-test.js';
import { backToShow, initStage, setEdition, showSolo, syncSceneDjUI, toggleEcoMode, toggleSceneDj } from './app/stage.js';
import { initStageLabels, showLineup, syncEditionUI, syncSoloUI } from './app/stage-labels.js';
import { getDefaultSubsong, getSelectedTrack, getTracks, state, ui, visualSnapshotQueue } from './app/state.js';
import { switchSystem, whenSystemSettled } from './app/system-switch.js';
import { initTimeline, seekToRatio, showPosition, updateTimeline } from './app/timeline.js';
import {
    initTrackLoader, requestPause, requestPlay, requestPlayPause, selectAndPlayTrack, stepSubsong, stepTrack
} from './app/track-loader.js';
import { initTracklistPanel } from './app/tracklist-panel.js';
import { resumeAudio, seekBySeconds, seekToSeconds, setSeekListener } from './app/transport.js';
import { DisplaySetupDialog } from './ui/display-setup-dialog.js';
import { FullscreenUI } from './ui/fullscreen-ui.js';
import { updateChipHUD } from './ui/hud-debugger.js';
import { LivingSilicon } from './ui/living-silicon.js';
import { findLinkedTrack } from './ui/track-link.js';
import { initScroller } from './visuals/scroller.js';
import { initVisuals } from './visuals/visualizer.js';

// --- Vor dem Start: alles, was ohne Audio auskommt ---

function initApp() {
    initPlaybackView({ onSeekRatio: seekToRatio });
    initTimeline();
    initStage();
    initLabPanel();
    initCores({ onReloadTrack: () => selectAndPlayTrack(state.currentTrackIndex) });
    initTrackLoader();
    initSpeedTest();
    initTracklistPanel({ onSelect: index => selectAndPlayTrack(index) });
    initShortcuts();
    initTransportButtons();
    initVolume();
    registerServiceWorker();
    setSeekListener(showPosition);
    initMediaControls({
        onPlay: requestPlay,
        onPause: requestPause,
        onNext: () => stepTrack(1),
        onPrevious: () => stepTrack(-1),
        onSeekBackward: offset => seekBySeconds(-offset),
        onSeekForward: offset => seekBySeconds(offset),
        onSeekTo: seekToSeconds
    });

    document.querySelectorAll('.tab-btn').forEach(tab => {
        tab.addEventListener('click', () => switchSystem(tab.dataset.theme.replace('theme-', '')));
    });
    document.querySelectorAll('[role="button"][tabindex="0"]').forEach(control => {
        control.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            control.click();
        });
    });

    syncBootLink();
    window.addEventListener('hashchange', () => {
        if (state.hasBooted) followAddress();
        else syncBootLink();
    });
    byId('boot-screen').addEventListener('click', boot);
}

function initTransportButtons() {
    byId('btn-play').addEventListener('click', requestPlayPause);
    byId('btn-next').addEventListener('click', () => stepTrack(1));
    byId('btn-prev').addEventListener('click', () => stepTrack(-1));
    byId('btn-subsong-prev').addEventListener('click', () => stepSubsong(-1));
    byId('btn-subsong-next').addEventListener('click', () => stepSubsong(1));
    byId('btn-copy-link').addEventListener('click', shareTrackLink);

    // iOS lässt den Ton teils erst nach einer Berührung zu oder unterbricht ihn (Anruf, Timer).
    document.addEventListener('pointerdown', () => {
        if (state.hasBooted) resumeAudio();
    }, true);
}

function initVolume() {
    const slider = byId('volume-slider');
    slider.value = String(setMasterVolume(loadMasterVolume()));
    slider.addEventListener('input', () => setMasterVolume(slider.value));
    slider.addEventListener('change', () => saveMasterVolume(slider.value));
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('[PWA] Service Worker erfolgreich gekoppelt.', reg.scope))
            .catch(err => console.warn('[PWA] Service-Worker-Kopplung fehlgeschlagen.', err));
    });
}

// --- Der Klick auf den Boot-Screen: Audio, Kerne, Bühne ---

async function boot() {
    if (state.hasBooted) return;
    state.hasBooted = true;
    byId('boot-screen').classList.add('hidden');
    byId('demo-container').classList.remove('hidden');

    let audioInitFailed = false;
    try {
        await initAudioEngine();
        await loadDefaultCores();
    } catch (err) {
        audioInitFailed = true;
        console.error('[CRITICAL] Audio/Cores konnten nicht geladen werden:', err);
    }

    startVisuals();
    startScroller();
    initMuseumPanel({ startDemo: toggleSceneDj, showEffect: showSolo, backToShow, setEdition });
    initStageLabels();
    initChipZoom();
    initOverlays();
    createPanels();

    initMuseum();

    const system = (getAddressLink() ?? findExhibit(getMuseumPlace()))?.system;
    switchSystem(system || 'c64', { isBoot: true });
    if (audioInitFailed) setPlaybackState('error', 'AUDIO ENGINE INIT FAILED');
    else followAddress();
}

function startVisuals() {
    ui.sceneDj = initVisuals({
        getEcoMode: () => state.isEcoMode,
        getChipZoomed: isChipZoomed,
        getTrackData: () => state.trackData,
        getAnalyserNode,
        getIsPlaying: () => state.isPlaying,
        getAudioContext,
        getPlaybackSessionId: () => state.playbackSessionId,
        alignAnalyser,
        drainVisualSnapshots: (target, performanceNow) => visualSnapshotQueue.drain(
            target,
            getVisualSnapshotDueAudioFrame(getAudioContext(), performanceNow),
            state.playbackSessionId
        ),
        clearVisualSnapshots: () => visualSnapshotQueue.clear()
    }, {
        updateTimelineUI: chip => {
            if (chip) state.audibleVolumes = chip.volumes;
            updateTimeline();
        },
        updateChipHUD: chip => updateChipHUD({ system: state.activeSystem, isPlaying: state.isPlaying, chip }),
        onSceneDjToggle: toggleSceneDj,
        onSceneDjChange: syncSceneDjUI,
        onSoloChange: syncSoloUI,
        onEditionChange: syncEditionUI,
        onExhibitFrame: advanceMuseum,
        onLineup: showLineup
    });
}

function startScroller() {
    initScroller(() => state.currentScrollerText, () => state.isEcoMode || isChipZoomed(), () => {
        const loaded = state.loadedTrackIndex === state.currentTrackIndex && hasPlayableTrackData(state.trackData);
        return {
            system: state.activeSystem,
            song: getSelectedTrack(),
            metadata: loaded ? state.trackData.metadata || null : null,
            currentSubsong: state.currentSubsongIndex,
            core: getActiveCoreName(),
            loaded
        };
    }, {
        onOpenMuseum: () => {
            if (isMuseumOpen()) leaveMuseum(); // der Lauftext meint den Eintrag im Archiv
            openMuseumEntry();
        }
    });
}

function createPanels() {
    ui.silicon = new LivingSilicon('living-silicon-container');
    window.siliconVisualizerInstance = ui.silicon; // Globaler Hook für den Visualizer
    ui.fullscreen = new FullscreenUI({
        onTogglePlay: requestPlayPause,
        onPrev: () => stepTrack(-1),
        onNext: () => stepTrack(1),
        onSubsong: stepSubsong,
        onToggleSceneDj: toggleSceneDj,
        onToggleEco: toggleEcoMode,
        onSeek: seekToRatio
    });
    ui.displaySetup = new DisplaySetupDialog({
        triggerButton: byId('btn-display-setup'),
        visualZone: byId('visual-zone'),
        playbackBar: byId('playback-bar'),
        getSystem: () => state.activeSystem,
        isVisualFullscreen,
        isDemoActive: () => ui.sceneDj.isSceneDjActive(),
        onOpenChange: resetMouseIdleTimer
    });
}

// --- Links ---

// Die Adresse nennt ein Stück oder einen Ort im Museum. Auch die Zurück-Taste des Browsers landet hier.
function followAddress() {
    const place = getMuseumPlace();
    if (place !== null) {
        visitMuseum(place);
        return;
    }
    closeMuseum();
    openTrackLink(getAddressLink());
}

async function openTrackLink(link) {
    if (!link) return;
    await whenSystemSettled(); // sonst ginge ein Link während des Maschinenwechsels verloren
    if (link.system !== state.activeSystem) await switchSystem(link.system);
    if (link.system !== state.activeSystem || !link.path) return;

    const index = findLinkedTrack(getTracks(), link.path);
    if (index < 0) {
        setPlaybackState(state.playbackState, 'LINKED TRACK NOT FOUND · SELECT FROM THE ARCHIVE');
        state.currentScrollerText = '+++ LINKED TRACK NOT FOUND +++ IT MAY HAVE MOVED +++ SEARCH THE ARCHIVE OR SELECT ANOTHER TRACK +++';
        return;
    }
    if (index === state.loadedTrackIndex && (link.song || getDefaultSubsong()) === state.currentSubsongIndex) return;
    selectAndPlayTrack(index, link.song ? { song: link.song - 1, fromLink: true } : {});
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
