// === js/app.js ===
// =========================================================================
//                  CHIPTUNES FANTASY - MAIN APP CONTROLLER
// =========================================================================
import { FullscreenUI } from './ui/fullscreen-ui.js';
import { DisplaySetupDialog } from './ui/display-setup-dialog.js';
import { displaySettings } from './visuals/display-settings.js';
import { buildNowPlayingModel, NowPlayingConsole, resolveTrackTitle } from './ui/now-playing-console.js';
import { getTracklistEntries, searchTracks, trackRegistry } from '../tracks/index.js';
import { systemDescriptions } from './content/museum.js';
import { chipCheatSheets } from './content/cheatsheets.js';
import { workletRegistry } from './worklets/registry.js';
import { initScroller } from './visuals/scroller.js';
import { initVisuals } from './visuals/visualizer.js';
import { VisualSnapshotQueue } from './visuals/scene-dj.js';
import { updateChipHUD, resetHUD } from './ui/hud-debugger.js';
import {
    initAudioEngine,
    loadEmuCore,
    resumeAudioContext,
    getAudioContext,
    getAnalyserNode,
    getYmNode,
    getPaulaNode,
    getSidNode,
    setMasterCrossfeed,
    setMasterVolume
} from './audio/audio-controller.js';
import { loadMasterVolume, saveMasterVolume } from './audio/master-volume.js';
import { neighborSubsong, neighborTrackIndex, nextAutoplaySubsong } from './audio/track-navigation.js';
import { bootFileName, buildTrackHash, findLinkedTrack, parseTrackHash } from './ui/track-link.js';
import { LivingSilicon } from './ui/living-silicon.js';
import { MediaSessionController } from './audio/media-session.js';
import {
    formatFrameTime, framesToSeconds, getPlayerRate, getVisualSnapshotDueAudioFrame,
    isStoredLoopTransition, readVisualSnapshotAudioFrame, secondsToFrames
} from './audio/playback-timing.js';
import {
    compatibleAtariCoreEntries, createSndhTrackData, hasPlayableTrackData,
    indefiniteDurationLabel, isSndhTrack, isVgmTrack, preferredAtariCoreIndex,
} from './audio/sndh-track.js';

let fsUI = null;
let displaySetupDialog = null;
let nowPlayingConsole = null;
let siliconVisualizer = null; // Living Silicon Instanz
let currentOscValue = 0;
let currentChipRegs = null;
let sidRegisterWriteRate = 0;
let activeSystem = 'c64'; // Standard-System auf 'c64' korrigiert (passend zum Boot-Screen)
let trackData = [];
let isPlaying = false;
let currentTrackIndex = -1;
let loadedTrackIndex = -1;
let playbackState = 'idle';
const defaultDocumentTitle = document.title;
const SCENE_DJ_SEEN_KEY = 'chiptunes-fantasy.scene-dj-seen.v1';
let copyLinkResetTimer = null;
let currentTrackTitle = '';
let tracklistDirectory = '';
let trackSearchQuery = '';
let currentScrollerText = "+++ INITIALIZING DEMO ENGINE... +++";
let lastKnownFrame = 0;
let previousFrame = 0;
let lastTrackChangeTime = 0;
const livingSiliconChipNames = {
    c64: 'MOS 6581 SID',
    amiga: 'MOS 8364 PAULA',
    atari: 'ATARI ST YM2149F'
};
const livingSiliconCoreTitles = {
    // C64
    'sid-exact-processor': 'MOS 6581 R3 EXACT',
    'sid-fantasy-processor': 'SID FANTASY STUDIO',
    'sid-bladerunner-processor': 'MOS 6581 · CS-80 BLADE RUNNER',
    // Amiga
    'paula-exact-processor': 'MOS 8364 PAULA EXACT',
    'paula-fantasy-processor': 'PAULA AHI STUDIO',
    // Atari ST
    'ym-exact-processor': 'YM2149F CYCLE-EXACT',
    'ym-processor': 'ATARI ST YM2149F',
    'ym-fantasy-processor': 'YM2149F FANTASY STUDIO',
    'ym-bladerunner-processor': 'YM2149F · CS-80 BLADE RUNNER',
    'sndh-exact-processor': 'ATARI ST 68000 · SNDH',
    'vgm-exact-processor': 'YM2149F · VGM EVENT STREAM'
};
let isEcoMode = false;
let isUserDragging = false;
let currentSubsongIndex = 1;
let channelVolumes = new Float32Array(4);
const visualSnapshotQueue = new VisualSnapshotQueue();
let playRequestToken = 0; // Async Race Condition Schutz
let playbackSessionId = 0; // Unidirectional State Sync für den Scene-DJ
let loadedAmigaSamples = null;
let lastSidTemperature = displaySettings.getEffectiveEmu().sidTemperature;
let hasBooted = false;
let sceneDj = null; // Schalter aus initVisuals()
let activeAtariCoreIndex = 0;
let selectedYmCoreIndex = 0;

function applySidTemperature(temp) {
    const clamped = Math.min(75, Math.max(15, Math.round(Number(temp) || 55)));
    lastSidTemperature = clamped;
    const sidNode = getSidNode();
    if (sidNode) {
        sidNode.port.postMessage({ type: 'SET_TEMPERATURE', value: clamped });
    }
}

let activeMuseumTab = 'hardware'; // 'story' | 'hardware'
let currentTrackMuseumData = null;

const binaryLiveState = {
    timr: '',
    song: '',
    pos: '',
    filt: '',
    techMask: 0,
    staticBadges: [],
    liveBadges: []
};

function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function resetBinaryLiveState() {
    binaryLiveState.timr = '';
    binaryLiveState.song = '';
    binaryLiveState.pos = '';
    binaryLiveState.filt = '';
    binaryLiveState.techMask = 0;
    binaryLiveState.staticBadges = [];
    binaryLiveState.liveBadges = [];
}

function buildBinaryTechHTML() {
    const chips = [];
    for (const label of binaryLiveState.staticBadges) {
        chips.push(`<span class="binary-tech-badge">${escapeHtml(label)}</span>`);
    }
    for (const label of binaryLiveState.liveBadges) {
        chips.push(`<span class="binary-tech-badge is-live">${escapeHtml(label)}</span>`);
    }
    return chips.join('');
}

function syncBinaryAnalysisDOM(forceBadges = false) {
    if (activeMuseumTab !== 'story' || !currentTrackMuseumData) return;
    const info = document.getElementById('info-text');
    if (!info) return;

    const setField = (key, val) => {
        if (!val) return;
        const el = info.querySelector(`[data-binary-live="${key}"]`);
        if (el && el.textContent !== val) el.textContent = val;
    };

    setField('timr', binaryLiveState.timr);
    setField('song', binaryLiveState.song);
    setField('pos', binaryLiveState.pos);
    setField('filt', binaryLiveState.filt);

    if (forceBadges) {
        const row = info.querySelector('[data-binary-live="tech"]');
        if (row) row.innerHTML = buildBinaryTechHTML();
    }
}

let rightPanelMode = 'split'; // 'split' | 'museum' | 'chip'

function updateMuseumScrollHint() {
    const info = document.getElementById('info-text');
    const hint = document.getElementById('museum-scroll-hint');
    if (!info || !hint) return;

    const hasOverflow = rightPanelMode === 'split'
        && info.scrollHeight > info.clientHeight + 28
        && (info.scrollTop + info.clientHeight) < (info.scrollHeight - 16);
    hint.classList.toggle('hidden', !hasOverflow);
}

function setRightPanelMode(nextMode = 'split') {
    const validMode = ['split', 'museum', 'chip'].includes(nextMode) ? nextMode : 'split';
    rightPanelMode = validMode;
    document.body.dataset.rightMode = validMode;
    document.body.classList.toggle('archive-expanded', validMode === 'museum');
    document.body.classList.toggle('chip-expanded', validMode === 'chip');

    document.querySelectorAll('.workspace-mode-btn').forEach(btn => {
        const isActive = btn.dataset.rightMode === validMode;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
    });

    const expandBtn = document.getElementById('btn-museum-expand');
    const expandBadge = document.getElementById('museum-expand-badge');
    if (expandBtn) {
        expandBtn.setAttribute('aria-pressed', String(validMode === 'museum'));
    }
    if (expandBadge) {
        expandBadge.textContent = validMode === 'museum' ? '[ SPLIT ]' : '[ EXPAND ]';
    }

    requestAnimationFrame(updateMuseumScrollHint);
}

function renderMuseumContent(scrollToTop = true) {
    const info = document.getElementById('info-text');
    const storyBtn = document.getElementById('btn-museum-story');
    const hardwareBtn = document.getElementById('btn-museum-hardware');
    if (!info) return;

    const isStory = activeMuseumTab === 'story';
    if (storyBtn) {
        storyBtn.classList.toggle('active', isStory);
        storyBtn.setAttribute('aria-selected', String(isStory));
    }
    if (hardwareBtn) {
        hardwareBtn.classList.toggle('active', !isStory);
        hardwareBtn.setAttribute('aria-selected', String(!isStory));
    }
    info.setAttribute('aria-labelledby', isStory ? 'btn-museum-story' : 'btn-museum-hardware');

    if (isStory) {
        if (currentTrackMuseumData?.errorMessage) {
            info.innerHTML = '';
            const card = document.createElement('div');
            card.className = 'terminal-card load-error-card';
            const header = document.createElement('div');
            header.className = 'terminal-card-header';
            header.textContent = '> ROM INJECTION FAULT';
            const message = document.createElement('p');
            message.textContent = currentTrackMuseumData.errorMessage;
            const hint = document.createElement('p');
            hint.textContent = 'Retry with [ RETRY ROM ] or select another track from the archive.';
            card.append(header, message, hint);
            info.appendChild(card);
        } else if (currentTrackMuseumData) {
            const storyCardHTML = currentTrackMuseumData.composerInfo
                ? `<div class="terminal-card museum-story-card">${currentTrackMuseumData.composerInfo}</div>`
                : `<div class="terminal-card museum-story-card">
                        <div class="terminal-card-header">&gt; ARCHIVE ENTRY</div>
                        <p>Für diesen Track liegt noch kein kuratierter Museumstext vor.</p>
                   </div>`;

            const techHTML = buildBinaryTechHTML();
            const binaryCardHTML = currentTrackMuseumData.gridHTML
                ? `<details class="terminal-card museum-binary-card" open>
                        <summary class="terminal-card-header">&gt; BINARY ANALYSIS</summary>
                        <div class="terminal-grid">${currentTrackMuseumData.gridHTML}</div>
                        ${(techHTML || currentTrackMuseumData.hasTechRow)
                            ? `<div class="binary-tech-row" data-binary-live="tech">${techHTML}</div>`
                            : ''}
                   </details>`
                : '';

            info.innerHTML = `
                <div class="museum-story-dossier">
                    <div class="museum-story-main">
                        ${storyCardHTML}
                    </div>
                    <aside class="museum-story-sidebar">
                        ${binaryCardHTML}
                        <div class="museum-crosslink-card">
                            <span class="museum-crosslink-hint">CHIP ARCHITECTURE &amp; PHYSICS</span>
                            <button type="button" class="museum-jump-btn" data-jump-museum-tab="hardware">
                                [ HARDWARE DEEP DIVE &gt; ]
                            </button>
                        </div>
                    </aside>
                </div>
            `;
        } else {
            info.innerHTML = `
                <div class="terminal-card museum-standby-card">
                    <div class="terminal-card-header">&gt; TRACK STORY · STANDBY</div>
                    <p>Wähle links einen Track aus dem Archiv, um Komponisten-Anekdoten, Replay-Technik und Quellen zu öffnen.</p>
                    <button type="button" class="museum-jump-btn" data-jump-museum-tab="hardware">
                        [ HARDWARE DEEP DIVE ANZEIGEN &gt; ]
                    </button>
                </div>
            `;
        }
    } else {
        const systemText = (typeof systemDescriptions !== 'undefined' && systemDescriptions[activeSystem])
            ? systemDescriptions[activeSystem]
            : '<p style="color: var(--text-color);">[ NO ARCHIVE DATA ]</p>';

        const standbyStrip = !currentTrackMuseumData
            ? `<div class="museum-standby-strip">
                    <span>&gt; SYSTEM READY · SELECT A TRACK FOR CURATED LINER NOTES</span>
               </div>`
            : `<div class="museum-standby-strip museum-standby-strip-track">
                    <span>&gt; ACTIVE TRACK: ${currentTrackTitle || 'LOADED'}</span>
                    <button type="button" class="museum-jump-btn" data-jump-museum-tab="story">[ &lt; BACK TO TRACK STORY ]</button>
               </div>`;

        info.innerHTML = `${standbyStrip}${systemText}`;
    }

    const scrollHint = document.createElement('div');
    scrollHint.id = 'museum-scroll-hint';
    scrollHint.className = 'museum-scroll-hint hidden';
    const scrollHintBtn = document.createElement('button');
    scrollHintBtn.type = 'button';
    scrollHintBtn.className = 'museum-scroll-hint-btn';
    scrollHintBtn.textContent = '[ ↓ FULL MUSEUM (A) ]';
    scrollHintBtn.addEventListener('click', () => setRightPanelMode('museum'));
    scrollHint.appendChild(scrollHintBtn);
    info.appendChild(scrollHint);

    if (activeMuseumTab === 'story' && currentTrackMuseumData && !currentTrackMuseumData.errorMessage) {
        syncBinaryAnalysisDOM(false);
    }

    if (scrollToTop) info.scrollTop = 0;
    requestAnimationFrame(updateMuseumScrollHint);
}

function setMuseumTab(tabName, options = {}) {
    const { scrollToTop = true } = options;
    activeMuseumTab = tabName === 'story' ? 'story' : 'hardware';
    renderMuseumContent(scrollToTop);
}

function uploadAmigaSamples(paulaNode, samples) {
    if (!paulaNode) return;
    paulaNode.port.postMessage({ type: 'CLEAR_SAMPLES' });
    if (!samples) return;
    for (const sampleName in samples) {
        if (Object.prototype.hasOwnProperty.call(samples, sampleName)) {
            paulaNode.port.postMessage({
                type: 'UPLOAD_SAMPLE',
                name: sampleName,
                data: samples[sampleName]
            });
        }
    }
}

const mediaSessionArtwork = [{
    src: new URL('./assets/media-session-cover.png', window.location.href).href,
    sizes: '512x512',
    type: 'image/png'
}];
const mediaSessionAlbums = {
    c64: 'Chiptunes Fantasy · MOS 6581 SID',
    amiga: 'Chiptunes Fantasy · MOS 8364 Paula',
    atari: 'Chiptunes Fantasy · Yamaha YM2149F'
};
const mediaSession = new MediaSessionController({
    onPlay: () => requestPlay(),
    onPause: () => requestPause(),
    onNext: () => requestNextTrack(),
    onPrevious: () => requestPreviousTrack(),
    onSeekBackward: offset => seekBySeconds(-offset),
    onSeekForward: offset => seekBySeconds(offset),
    onSeekTo: seconds => seekToSeconds(seconds)
});

const playbackStatusLabels = {
    idle: 'STANDBY',
    loading: 'DECODING',
    playing: 'BUS ACTIVE',
    paused: 'BUS HALTED',
    error: 'FAULT'
};

function getActiveCoreName() {
    const select = document.getElementById('core-selector');
    const cores = workletRegistry[activeSystem];
    const core = cores?.[Number(select?.value) || 0];
    return core?.name || livingSiliconChipNames[activeSystem];
}

function updateNowPlayingSystem() {
    const systemNames = { c64: 'C64', amiga: 'AMIGA', atari: 'ATARI ST' };
    const element = document.getElementById('now-playing-system');
    const label = `${systemNames[activeSystem]} · ${getActiveCoreName()}`;
    if (element) {
        element.textContent = label;
        element.title = label;
    }
}

function updateNowPlayingLive(force = false) {
    if (!force && !isVisualFullscreen()) return;

    const totalFrames = trackData.length || 0;
    const hasTrack = hasPlayableTrackData(trackData);
    const currentTime = hasTrack ? formatTime(lastKnownFrame) : '00:00';
    const totalTime = hasTrack
        ? (indefiniteDurationLabel(trackData) || formatTime(totalFrames))
        : '00:00';
    const progress = totalFrames > 0 ? lastKnownFrame / totalFrames : 0;
    const seekable = canSeekActiveTrack();

    if (nowPlayingConsole) {
        nowPlayingConsole.updateLive({
            currentTime,
            totalTime,
            progress,
            levels: channelVolumes,
            playing: isPlaying,
            seekable
        }, force);
    }
    if (fsUI) {
        fsUI.updateTimeline({ currentTime, totalTime, progress, seekable });
    }
}

function syncNowPlayingConsole() {
    if (!nowPlayingConsole) return;
    const tracks = trackRegistry[activeSystem] || [];
    const selectedSong = tracks[currentTrackIndex] || null;
    const metadata = loadedTrackIndex === currentTrackIndex ? trackData.metadata || null : null;
    nowPlayingConsole.updateTrack(buildNowPlayingModel({
        system: activeSystem,
        metadata,
        selectedSong,
        trackIndex: currentTrackIndex,
        tracks,
        currentSubsong: currentSubsongIndex
    }));
    updateNowPlayingLive(true);
}

function syncTracklistPlaybackState() {
    document.querySelectorAll('#tracklist li[data-track-index]').forEach(item => {
        const isCurrent = Number(item.dataset.trackIndex) === currentTrackIndex;
        item.classList.toggle('selected-track', isCurrent);
        item.classList.toggle('active-track', isCurrent && playbackState === 'playing');
        item.dataset.playbackState = isCurrent ? playbackState : '';
        if (isCurrent) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
    });
}

function isVisualFullscreen() {
    const visualZone = document.getElementById('visual-zone');
    return !!(document.fullscreenElement || document.webkitFullscreenElement || visualZone?.classList.contains('pseudo-fullscreen'));
}

function syncStageModeUI() {
    const fullscreen = isVisualFullscreen();
    const mode = isEcoMode ? 'pure-audio' : (fullscreen ? 'fullscreen' : 'windowed');
    const labels = { windowed: 'WINDOWED', fullscreen: 'FULLSCREEN', 'pure-audio': 'PURE AUDIO' };
    document.body.dataset.stageMode = mode;

    const status = document.getElementById('stage-mode-status');
    if (status) status.dataset.mode = mode;
    const statusLabel = document.getElementById('stage-mode-label');
    if (statusLabel) statusLabel.textContent = labels[mode];

    const fullscreenButton = document.getElementById('btn-fullscreen');
    if (fullscreenButton) {
        fullscreenButton.textContent = fullscreen ? '[ EXIT ]' : '[ FULL ]';
        fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
        fullscreenButton.setAttribute('aria-label', fullscreen ? 'Vollbild beenden' : 'Vollbild aktivieren');
    }

    for (const button of [document.getElementById('btn-eco'), document.getElementById('fs-btn-eco')]) {
        if (!button) continue;
        button.textContent = button.id.startsWith('fs-')
            ? (isEcoMode ? '[ RESUME GFX ]' : '[ HALT GFX ]')
            : (isEcoMode ? 'RESUME GFX' : 'HALT GFX');
        button.setAttribute('aria-pressed', String(isEcoMode));
    }
}

function syncEcoPlaybackUI() {
    const state = document.getElementById('eco-playback-state');
    if (state) {
        state.dataset.state = playbackState;
        state.textContent = playbackStatusLabels[playbackState] || playbackStatusLabels.idle;
    }
    const title = document.getElementById('eco-track-title');
    if (title) title.textContent = currentTrackTitle || 'AWAITING INJECTION';
}

function setPlaybackState(nextState, detail = '') {
    playbackState = nextState;
    const nowPlaying = document.getElementById('now-playing');
    const status = document.getElementById('playback-status');
    const title = document.getElementById('now-playing-title');
    const detailElement = document.getElementById('now-playing-detail');
    const defaultDetails = {
        idle: 'SELECT A TRACK FROM THE ARCHIVE',
        loading: 'FETCHING + PARSING BINARY DATA',
        playing: getActiveCoreName(),
        paused: 'POSITION PRESERVED · BUS STANDBY',
        error: 'ROM INJECTION FAILED'
    };

    document.body.dataset.playbackState = nextState;
    if (nowPlaying) {
        nowPlaying.dataset.state = nextState;
        nowPlaying.setAttribute('aria-busy', String(nextState === 'loading'));
    }
    if (status) status.textContent = playbackStatusLabels[nextState] || playbackStatusLabels.idle;
    if (title) title.textContent = currentTrackTitle || 'AWAITING INJECTION';
    if (detailElement) detailElement.textContent = detail || defaultDetails[nextState] || defaultDetails.idle;

    updateNowPlayingSystem();
    syncNowPlayingConsole();
    syncTracklistPlaybackState();
    syncEcoPlaybackUI();
    syncStageModeUI();

    if (siliconVisualizer) siliconVisualizer.setPlaybackState(nextState);

    if (fsUI) {
        const isTrackLoaded = loadedTrackIndex === currentTrackIndex && hasPlayableTrackData(trackData);
        const totalSongs = isTrackLoaded ? (Number(trackData?.metadata?.songs) || 0) : 0;
        const hasSubsongs = totalSongs > 1 && ((activeSystem === 'c64' && trackData?.isSidFile) || isLoadedHipcTrack() || isLoadedSndhTrack());
        const fsTitle = currentTrackTitle
            ? (hasSubsongs ? `${currentTrackTitle} [SUB ${currentSubsongIndex}/${totalSongs}]` : currentTrackTitle)
            : '[ AWAITING INJECTION ]';
        fsUI.updateTrack(fsTitle);
        fsUI.updatePlaybackState(nextState);
    }

    if (nextState === 'loading' || nextState === 'playing' || nextState === 'error') {
        resetMouseIdleTimer();
    }
}

// Cursor-Hiding & Overlay-Ausblenden Inaktivitäts-Timer
let mouseIdleTimer = null;
let overlayWakeTimer = null;
const visualZone = document.getElementById('visual-zone');

function clearOverlayWakeGuard(delay = 80) {
    clearTimeout(overlayWakeTimer);
    if (!visualZone) return;
    overlayWakeTimer = setTimeout(() => {
        visualZone.classList.remove('overlays-waking');
    }, delay);
}

function resetMouseIdleTimer() {
    if (!visualZone) return;

    // Aktiv-Zustand: Klassen sofort entfernen
    visualZone.classList.remove('user-inactive');
    visualZone.classList.remove('no-cursor');
    clearTimeout(mouseIdleTimer);

    // Inaktivitäts-Timer starten
    mouseIdleTimer = setTimeout(() => {
        if (displaySetupDialog?.isOpen()) return;
        const isFS = Boolean(
            document.fullscreenElement ||
            document.webkitFullscreenElement ||
            visualZone.classList.contains('pseudo-fullscreen')
        );

        // Overlays faden nach Inaktivität aus (aufgeklapptes #chip-hud bleibt per CSS sichtbar)
        visualZone.classList.add('user-inactive');

        // Der Mauszeiger verschwindet NUR im echten/pseudo Vollbild
        if (isFS) {
            visualZone.classList.add('no-cursor');
        }
    }, 3000); // 3 Sekunden Inaktivität
}

function initApp() {
    nowPlayingConsole = new NowPlayingConsole();
    nowPlayingConsole.bindSeek(ratio => {
        if (trackData.length > 0) seekToFrame(Math.floor(ratio * trackData.length));
    });

    syncNowPlayingConsole();
    syncEcoPlaybackUI();
    syncStageModeUI();
    document.body.classList.toggle('scene-dj-invite', !hasSeenSceneDj());

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js')
                .then(reg => console.log('[PWA] Service Worker erfolgreich gekoppelt.', reg.scope))
                .catch(err => console.warn('[PWA] Service-Worker-Kopplung fehlgeschlagen.', err));
        });
    }

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            setTheme(e.currentTarget.getAttribute('data-theme'));
        });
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
        if (hasBooted) openTrackLink(parseTrackHash(window.location.hash));
        else syncBootLink();
    });

    const bootScreen = document.getElementById("boot-screen");
    bootScreen.addEventListener("click", async () => {
        if (hasBooted) return;
        hasBooted = true;

        const demoContainer = document.getElementById("demo-container");
        if (!demoContainer) return;

        bootScreen.classList.add("hidden");
        demoContainer.classList.remove("hidden");

        let audioInitFailed = false;
        try {
            await initAudioEngine();
            await loadEmuCore('atari', workletRegistry.atari[0], handleWorkletMessage);
            await loadEmuCore('c64', workletRegistry.c64[0], handleWorkletMessage);
            applySidTemperature(displaySettings.getEffectiveEmu().sidTemperature);
            await loadEmuCore('amiga', workletRegistry.amiga[0], handleWorkletMessage);
        } catch (err) {
            audioInitFailed = true;
            console.error("[CRITICAL] Audio/Cores konnten nicht geladen werden:", err);
        }

        sceneDj = initVisuals({
            getEcoMode: () => isEcoMode,
            getCurrentOscValue: () => currentOscValue,
            getChannelVolumes: () => channelVolumes,
            getTrackData: () => trackData,
            getAnalyserNode: getAnalyserNode,
            getIsPlaying: () => isPlaying,
            getAudioContext: getAudioContext,
            getPlaybackSessionId: () => playbackSessionId,
            getCurrentChipRegs: () => currentChipRegs,
            getSidRegisterWriteRate: () => sidRegisterWriteRate,
            drainVisualSnapshots: (target, performanceNow) => visualSnapshotQueue.drain(
                target,
                getVisualSnapshotDueAudioFrame(getAudioContext(), performanceNow),
                playbackSessionId
            ),
            clearVisualSnapshots: () => visualSnapshotQueue.clear()
        }, {
            updateTimelineUI: () => updateTimelineUI(),
            updateChipHUD: () => updateChipHUD({
                getActiveSystem: () => activeSystem,
                getIsPlaying: () => isPlaying,
                getCurrentChipRegs: () => currentChipRegs,
                getChannelVolumes: () => channelVolumes
            }),
            onSceneDjToggle: toggleSceneDj,
            onSceneDjChange: syncSceneDjUI
        }) || null;

        initScroller(() => currentScrollerText, () => isEcoMode, () => {
            const selectedSong = trackRegistry[activeSystem]?.[currentTrackIndex] || null;
            const loaded = loadedTrackIndex === currentTrackIndex && hasPlayableTrackData(trackData);
            return {
                system: activeSystem,
                song: selectedSong,
                metadata: loaded ? trackData.metadata || null : null,
                currentSubsong: currentSubsongIndex,
                core: getActiveCoreName(),
                loaded
            };
        }, {
            onOpenMuseum: () => {
                setRightPanelMode('museum');
                setMuseumTab(currentTrackMuseumData ? 'story' : 'hardware', { scrollToTop: true });
                if (window.matchMedia('(max-width: 800px), (max-width: 1024px) and (max-height: 580px) and (orientation: landscape)').matches) {
                    document.querySelector('.museum-archive-toolbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
        });

        // INTERAKTIVE SKEUOMORPHIC LED KOPPLUNG (AMIGA)
        document.getElementById('chip-hud').addEventListener('click', (e) => {
            if (e.target && e.target.id === 'amiga-led-pwr') {
                const paulaNode = getPaulaNode();
                if (paulaNode) {
                    paulaNode.port.postMessage({ type: 'CYCLE_FILTER' });
                }
            }
        });

        // MUSEUM ARCHIVE TOGGLE SCHALTER VERKABELN
        const btnToggleArchive = document.getElementById('btn-toggle-archive');
        if (btnToggleArchive) {
            btnToggleArchive.addEventListener('click', () => {
                const isExpanded = document.body.classList.toggle('archive-expanded');
                btnToggleArchive.textContent = isExpanded ? '[ SHOW CHIP ]' : '[ HIDE CHIP ]';
                btnToggleArchive.setAttribute('aria-expanded', String(!isExpanded));
            });
        }

        // WORKSPACE-MODI (SPLIT / MUSEUM / CHIP) & MUSEUM SUB-TABS VERKABELN
        document.querySelectorAll('.workspace-mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                setRightPanelMode(btn.dataset.rightMode);
            });
        });

        const btnMuseumExpand = document.getElementById('btn-museum-expand');
        if (btnMuseumExpand) {
            btnMuseumExpand.addEventListener('click', () => {
                setRightPanelMode(rightPanelMode === 'museum' ? 'split' : 'museum');
            });
        }

        document.querySelectorAll('.museum-subtab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (rightPanelMode === 'chip') setRightPanelMode('split');
                setMuseumTab(btn.dataset.museumTab, { scrollToTop: true });
            });
        });

        const infoPanel = document.getElementById('info-text');
        if (infoPanel) {
            infoPanel.addEventListener('click', (event) => {
                const jumpBtn = event.target.closest('[data-jump-museum-tab]');
                if (!jumpBtn) return;
                if (rightPanelMode === 'chip') setRightPanelMode('split');
                setMuseumTab(jumpBtn.dataset.jumpMuseumTab, { scrollToTop: true });
            });
            infoPanel.addEventListener('scroll', updateMuseumScrollHint, { passive: true });
        }

        window.addEventListener('resize', updateMuseumScrollHint);
        setRightPanelMode(rightPanelMode);

        // Event-Listener für das Cursor-Hiding und Overlay-Ausblenden binden
        if (visualZone) {
            visualZone.addEventListener('mousemove', resetMouseIdleTimer);
            visualZone.addEventListener('mousedown', resetMouseIdleTimer);
            visualZone.addEventListener('touchstart', () => {
                if (visualZone.classList.contains('user-inactive')) {
                    visualZone.classList.add('overlays-waking');
                    clearOverlayWakeGuard(450);
                }
                resetMouseIdleTimer();
            }, { passive: true });
            visualZone.addEventListener('touchend', () => {
                if (visualZone.classList.contains('overlays-waking')) {
                    clearOverlayWakeGuard(80);
                }
            }, { passive: true });
            visualZone.addEventListener('touchcancel', () => {
                if (visualZone.classList.contains('overlays-waking')) {
                    clearOverlayWakeGuard(80);
                }
            }, { passive: true });
            visualZone.addEventListener('touchmove', resetMouseIdleTimer, { passive: true });
            visualZone.addEventListener('keydown', resetMouseIdleTimer);
            visualZone.addEventListener('focusin', resetMouseIdleTimer);
            document.addEventListener('fullscreenchange', resetMouseIdleTimer);
            document.addEventListener('webkitfullscreenchange', resetMouseIdleTimer);
        }

        // Erst das Modul erstellen, dann setTheme() rufen!
        siliconVisualizer = new LivingSilicon('living-silicon-container');
        window.siliconVisualizerInstance = siliconVisualizer; // Globaler Hook für den Visualizer

        // Initialisiert das Fullscreen Overlay
        fsUI = new FullscreenUI({
            onTogglePlay: () => document.getElementById('btn-play').click(),
            onPrev: () => document.getElementById('btn-prev').click(),
            onNext: () => document.getElementById('btn-next').click(),
            onSubsong: stepSubsong,
            onToggleSceneDj: toggleSceneDj,
            onToggleEco: () => document.getElementById('btn-eco').click(),
            onSeek: ratio => {
                if (trackData.length > 0) seekToFrame(Math.floor(ratio * trackData.length));
            }
        });

        // Initialisiert das CRT & Scope Calibration Deck
        displaySetupDialog = new DisplaySetupDialog({
            triggerButton: document.getElementById('btn-display-setup'),
            visualZone: document.getElementById('visual-zone'),
            playbackBar: document.getElementById('playback-bar'),
            getSystem: () => activeSystem,
            isVisualFullscreen,
            onOpenChange: () => {
                resetMouseIdleTimer();
            }
        });

        displaySettings.subscribe((_state, meta) => {
            if (meta.reason === 'emu' || meta.reason === 'bypass' || meta.reason === 'reset') {
                applySidTemperature(displaySettings.getEffectiveEmu().sidTemperature);
            }
        });

        // setTheme triggert nun automatisch siliconVisualizer.setSystem(...)
        const link = parseTrackHash(window.location.hash);
        setTheme(`theme-${link?.system || 'c64'}`, true);
        if (audioInitFailed) {
            setPlaybackState('error', 'AUDIO ENGINE INIT FAILED');
        } else if (link) {
            openTrackLink(link);
        }
    });

    // INTERAKTIVER STEREO BLEND BUTTON
    const btnCrossfeed = document.getElementById('btn-hud-crossfeed');
    if (btnCrossfeed) {
        let crossfeedOn = false;
        btnCrossfeed.addEventListener('click', (e) => {
            crossfeedOn = !crossfeedOn;
            setMasterCrossfeed(crossfeedOn);
            e.currentTarget.innerText = crossfeedOn ? '[ STEREO BLEND: ON ]' : '[ STEREO BLEND: OFF ]';
            e.currentTarget.setAttribute('aria-pressed', String(crossfeedOn));
        });
    }
}

if (document.readyState === 'loading') document.addEventListener("DOMContentLoaded", initApp);
else initApp();

function formatTime(frames) {
    return formatFrameTime(frames, trackData);
}

function formatTotalTime() {
    return indefiniteDurationLabel(trackData) || formatTime(trackData.length);
}

let cachedTimeCurrentEl = null;
let cachedTimeTotalEl = null;
let cachedProgressSliderEl = null;
let lastTimelineFrame = -1;
let lastTimelineLength = -1;
let lastTimelineRate = -1;
let lastTimelineTimeText = '';
let lastTimelineTotalText = '';
let lastTimelineSliderPct = -1;
let lastMediaSecond = -1;

function updateTimelineUI() {
    updateNowPlayingLive();
    if (!isPlaying || !hasPlayableTrackData(trackData)) return;

    const totalFrames = trackData.length || 0;
    const rate = getPlayerRate(trackData);
    const frameChanged = lastTimelineFrame !== lastKnownFrame || lastTimelineLength !== totalFrames || lastTimelineRate !== rate;

    if (!isUserDragging && frameChanged) {
        lastTimelineFrame = lastKnownFrame;
        lastTimelineLength = totalFrames;
        lastTimelineRate = rate;

        if (!cachedTimeCurrentEl) cachedTimeCurrentEl = document.getElementById('time-current');
        if (!cachedTimeTotalEl) cachedTimeTotalEl = document.getElementById('time-total');
        if (!cachedProgressSliderEl) cachedProgressSliderEl = document.getElementById('progress-slider');

        const currentText = formatTime(lastKnownFrame);
        if (cachedTimeCurrentEl && lastTimelineTimeText !== currentText) {
            lastTimelineTimeText = currentText;
            cachedTimeCurrentEl.textContent = currentText;
        }

        const totalText = formatTotalTime();
        if (cachedTimeTotalEl && lastTimelineTotalText !== totalText) {
            lastTimelineTotalText = totalText;
            cachedTimeTotalEl.textContent = totalText;
        }

        const pct = totalFrames > 0 ? Math.round((lastKnownFrame / totalFrames) * 1000) / 10 : 0;
        if (cachedProgressSliderEl && lastTimelineSliderPct !== pct) {
            lastTimelineSliderPct = pct;
            cachedProgressSliderEl.value = pct;
        }
    }

    if (totalFrames > 0) {
        const posSec = framesToSeconds(lastKnownFrame, trackData);
        const wholeSec = posSec | 0;
        if (lastMediaSecond !== wholeSec) {
            lastMediaSecond = wholeSec;
            mediaSession.updatePosition(framesToSeconds(totalFrames, trackData), posSec);
        }
    }
}

const progressSlider = document.getElementById('progress-slider');
const endProgressSliderDrag = () => { isUserDragging = false; };
progressSlider.addEventListener('pointerdown', () => { isUserDragging = true; });
window.addEventListener('pointerup', endProgressSliderDrag);
window.addEventListener('pointercancel', endProgressSliderDrag);

progressSlider.addEventListener('input', (e) => {
    if (trackData.length === 0) return;
    const targetPercent = parseFloat(e.target.value);
    const targetFrame = Math.min(
        Math.max(Math.floor((targetPercent / 100) * trackData.length), 0),
        Math.max(0, trackData.length - 1)
    );
    document.getElementById('time-current').innerText = formatTime(targetFrame);
});

progressSlider.addEventListener('change', (e) => {
    isUserDragging = false;
    const targetPercent = parseFloat(e.target.value);
    seekToFrame(Math.floor((targetPercent / 100) * trackData.length));
});

function canSeekActiveTrack() {
    return trackData.length > 0 && !isSndhTrack(trackData) && !isVgmTrack(trackData) &&
        (activeSystem === 'amiga' || activeSystem === 'atari');
}

function seekToFrame(targetFrame) {
    if (!canSeekActiveTrack() || !Number.isFinite(targetFrame)) return false;

    const maxFrame = Math.max(0, trackData.length - 1);
    const clampedFrame = Math.min(Math.max(Math.floor(targetFrame), 0), maxFrame);
    const node = activeSystem === 'amiga' ? getPaulaNode() : getYmNode();
    if (!node) return false;

    lastKnownFrame = clampedFrame;
    previousFrame = clampedFrame;
    node.port.postMessage({ type: 'SEEK_TRACK', frame: clampedFrame });
    if (!isUserDragging) {
        document.getElementById('time-current').innerText = formatTime(clampedFrame);
        document.getElementById('progress-slider').value = (clampedFrame / trackData.length) * 100;
    }
    updateNowPlayingLive(true);

    mediaSession.updatePosition(framesToSeconds(trackData.length, trackData), framesToSeconds(clampedFrame, trackData), true);
    return true;
}

function seekToSeconds(seconds) {
    if (!Number.isFinite(seconds)) return false;
    return seekToFrame(secondsToFrames(seconds, trackData));
}

function seekBySeconds(offset) {
    if (!Number.isFinite(offset)) return false;
    return seekToSeconds((framesToSeconds(lastKnownFrame, trackData)) + offset);
}

let cachedAmigaPwrLed = null;
let cachedAmigaLedOverride = null;
let lastAmigaLedState = -99;
let lastAmigaOverrideState = -99;

function handleWorkletMessage(e) {
    // LAB-LOGS AUS DEM HINTERGRUND-THREAD ABFANGEN
    if (e.data && e.data.type === 'LAB_LOG') {
        console.log(e.data.msg);
        return;
    }

    if (e.data && e.data.type === 'TRACK_TELEMETRY') {
        const msg = e.data;
        if (msg.system !== activeSystem) return;

        if (msg.system === 'c64') {
            const mult = msg.vbiHz > 0 ? Math.round((msg.timerHz / msg.vbiHz) * 10) / 10 : 1;
            const multStr = mult >= 1.4 ? ` · ${Number.isInteger(mult) ? mult : mult.toFixed(1)}×` : '';
            const latchStr = msg.ciaLatch > 0 ? ` · $${msg.ciaLatch.toString(16).toUpperCase().padStart(4, '0')}` : '';
            binaryLiveState.timr = `${msg.timerSource} ${msg.timerHz.toFixed(1)} Hz${multStr}${latchStr}`;

            let added = false;
            const addBadge = (bit, label) => {
                if ((binaryLiveState.techMask & bit) === 0) {
                    binaryLiveState.techMask |= bit;
                    binaryLiveState.liveBadges.push(label);
                    added = true;
                }
            };
            if (mult >= 1.5) addBadge(1 << 8, 'MULTI-SPEED');
            if (msg.psidRateHz > 0) addBadge(1 << 9, `PSID ${(msg.psidRateHz / 1000).toFixed(1)}kHz`);
            else if (msg.d418RateHz >= 500) addBadge(1 << 10, `$D418 ${(msg.d418RateHz / 1000).toFixed(1)}kHz`);
            syncBinaryAnalysisDOM(added);
        } else if (msg.system === 'amiga') {
            const isCoso = msg.bpm === 0;
            binaryLiveState.timr = isCoso
                ? `COSO/HIP ${msg.timerHz || msg.tickHz} Hz`
                : `${msg.bpm} BPM · ${msg.tickHz.toFixed(1)} Hz (CIA) · SPD ${msg.speed}`;
            if (!isCoso && msg.songLength > 0) {
                const metaPats = trackData?.metadata?.patternCount || '?';
                binaryLiveState.pos = `POS ${String(msg.order + 1).padStart(2, '0')}/${String(msg.songLength).padStart(2, '0')} · ${metaPats} PAT`;
            }
            const ovrTag = msg.filterModeState > 0 ? ' [OVR]' : '';
            binaryLiveState.filt = `4.42k RC · ${msg.ledFilterOn ? 'LED 3.09k ON' : 'LED OFF'}${ovrTag}`;

            let added = false;
            const mask = msg.effectsMask || 0;
            const checkEff = (effBit, flagBit, label) => {
                if ((mask & effBit) && (binaryLiveState.techMask & flagBit) === 0) {
                    binaryLiveState.techMask |= flagBit;
                    binaryLiveState.liveBadges.push(label);
                    added = true;
                }
            };
            checkEff(32, 1 << 0, 'LED E0x');
            checkEff(64, 1 << 1, 'CIA BPM');
            checkEff(128, 1 << 2, 'SPD MOD');
            checkEff(1, 1 << 3, 'ARP 0xy');
            checkEff(8, 1 << 4, '9xx OFFS');
            checkEff(2, 1 << 5, 'PORTA');
            checkEff(4, 1 << 6, 'VIB/TREM');
            syncBinaryAnalysisDOM(added);
        } else if (msg.system === 'atari') {
            if (msg.isSndh) {
                const auxStr = msg.auxActiveStr ? ` · ${msg.auxActiveStr}` : '';
                binaryLiveState.timr = `${msg.timerSource} ${msg.timerHz.toFixed(1)} Hz${auxStr}`;
                if (msg.auxActiveStr && (binaryLiveState.techMask & (1 << 8)) === 0) {
                    binaryLiveState.techMask |= (1 << 8);
                    binaryLiveState.liveBadges.push(`MFP ${msg.auxActiveStr}`);
                    syncBinaryAnalysisDOM(true);
                    return;
                }
            } else {
                binaryLiveState.timr = `${msg.timerSource} ${msg.timerHz} Hz · ${(msg.masterClock / 1_000_000).toFixed(2)} MHz`;
            }
            syncBinaryAnalysisDOM(false);
        }
        return;
    }

    if (e.data instanceof Float32Array) {
        const view = e.data;
        const systemId = view[0];

        // Cross-System Message Filtering: ignoriert veraltete Nachrichten inaktiver Cores
        const systemMapping = {
            0: 'c64',
            1: 'amiga',
            2: 'atari'
        };

        if (systemMapping[systemId] !== activeSystem) {
            return;
        }

        const frameVal = view[2];
        currentOscValue = view[3];

        if (!currentChipRegs) {
            currentChipRegs = new Uint8Array(33);
        }

        for (let i = 0; i < 32; i++) {
            currentChipRegs[i] = view[4 + i];
        }
        if (!isPlaying) {
            channelVolumes.fill(0);
        } else {
            for (let channel = 0; channel < channelVolumes.length; channel++) {
                channelVolumes[channel] = view[34 + channel];
            }
        }

        if (systemId === 0) {
            const tempVal = Math.round(view[33]);
            if (Number.isFinite(tempVal) && tempVal >= 15 && tempVal <= 75) {
                lastSidTemperature = tempVal;
            }
            currentChipRegs[29] = tempVal;
            sidRegisterWriteRate = view[37] || 0;
            for (let voice = 0; voice < 3; voice++) {
                currentChipRegs[30 + voice] = view[38 + voice] || 0;
            }
        }

         if (systemId === 1) {
            const ledState = Math.round(view[33]);
            const overrideState = Math.round(view[38]);
            currentChipRegs[29] = ledState;
            currentChipRegs[30] = overrideState;
            currentChipRegs[31] = Math.round(view[39] || 0);

            if (!cachedAmigaPwrLed || !cachedAmigaPwrLed.isConnected) {
                cachedAmigaPwrLed = document.getElementById('amiga-led-pwr');
                lastAmigaLedState = -99;
            }
            if (cachedAmigaPwrLed && lastAmigaLedState !== ledState) {
                lastAmigaLedState = ledState;
                if (ledState === 1) {
                    cachedAmigaPwrLed.classList.add('on');
                    cachedAmigaPwrLed.style.background = '#ff0000';
                    cachedAmigaPwrLed.style.boxShadow = '0 0 8px #ff0000';
                } else if (ledState === 0) {
                    cachedAmigaPwrLed.classList.remove('on');
                    cachedAmigaPwrLed.style.background = '#440000';
                    cachedAmigaPwrLed.style.boxShadow = 'none';
                } else {
                    cachedAmigaPwrLed.classList.remove('on');
                    cachedAmigaPwrLed.style.background = '';
                    cachedAmigaPwrLed.style.boxShadow = 'none';
                }
            }

            if (!cachedAmigaLedOverride || !cachedAmigaLedOverride.isConnected) {
                cachedAmigaLedOverride = document.getElementById('amiga-led-override');
                lastAmigaOverrideState = -99;
            }
            const ovrFlag = overrideState > 0 ? 1 : 0;
            if (cachedAmigaLedOverride && lastAmigaOverrideState !== ovrFlag) {
                lastAmigaOverrideState = ovrFlag;
                cachedAmigaLedOverride.style.display = ovrFlag ? 'block' : 'none';
            }
        }
        if (systemId === 2) {
            currentChipRegs[30] = Math.round(view[38]);
            currentChipRegs[31] = view[39];
        }

        if (isPlaying && currentTrackMuseumData) {
            let liveMask = 0;
            let newAdded = false;
            const latch = (bit, label) => {
                if ((binaryLiveState.techMask & bit) === 0) {
                    binaryLiveState.techMask |= bit;
                    binaryLiveState.liveBadges.push(label);
                    newAdded = true;
                }
            };
            if (systemId === 0) {
                for (let v = 0; v < 3; v++) {
                    const ctrl = currentChipRegs[v * 7 + 4];
                    const wm = ctrl & 0xF0;
                    if (wm && wm !== 0x10 && wm !== 0x20 && wm !== 0x40 && wm !== 0x80) liveMask |= 1;
                    if (ctrl & 2) liveMask |= 2;
                    if (ctrl & 4) liveMask |= 4;
                }
                if (currentChipRegs[24] & 0x80) liveMask |= 8;
                if (currentChipRegs[25] > 2) liveMask |= 16;
                if (currentChipRegs[26]) liveMask |= 32;

                if (liveMask & 1) latch(1 << 0, 'WIRE-AND');
                if (liveMask & 2) latch(1 << 1, 'HARD-SYNC');
                if (liveMask & 4) latch(1 << 2, 'RING-MOD');
                if (liveMask & 8) latch(1 << 3, '3OFF-MOD');
                if (liveMask & 16) latch(1 << 4, '$D418 DIGI');
                if (liveMask & 32) latch(1 << 5, 'PLAYSID DMA');
            } else if (systemId === 2) {
                const envPer = (currentChipRegs[12] << 8) | currentChipRegs[11];
                const envOn = ((currentChipRegs[8] | currentChipRegs[9] | currentChipRegs[10]) & 0x10) !== 0;
                const envHz = envPer > 0 ? (2000000 / (256 * envPer)) : 0;
                if (envOn && envHz >= 35) liveMask |= 1;
                if (envOn) liveMask |= 2;
                if ((currentChipRegs[7] & 0x38) !== 0x38) liveMask |= 4;

                if (liveMask & 1) latch(1 << 0, 'SYNC-BUZZER');
                if (liveMask & 2) latch(1 << 1, '5-BIT HEG');
                if (liveMask & 4) latch(1 << 2, '17B LFSR');
            }
            if (newAdded) syncBinaryAnalysisDOM(true);
        }

        if (isPlaying) {
            visualSnapshotQueue.push(
                currentChipRegs,
                channelVolumes,
                playbackSessionId,
                readVisualSnapshotAudioFrame(view),
                systemId === 0 ? sidRegisterWriteRate : 0
            );
        }

        previousFrame = lastKnownFrame;
        lastKnownFrame = frameVal;

        if (isPlaying && trackData.length > 0) {
            const reachedTrackBoundary = previousFrame > trackData.length - 20 && lastKnownFrame < 10;
            const returnedToStoredLoop = isStoredLoopTransition(previousFrame, lastKnownFrame, trackData);
            if (reachedTrackBoundary && !returnedToStoredLoop) {
                if (performance.now() - lastTrackChangeTime > 2000) {
                    lastTrackChangeTime = performance.now();

                    const nextSubsong = nextAutoplaySubsong({
                        current: currentSubsongIndex,
                        total: getSubsongCount(),
                        seconds: getSubsongSeconds(),
                        playAll: trackRegistry[activeSystem][currentTrackIndex]?.playAllSubsongs
                    });
                    if (nextSubsong) changeSubsong(nextSubsong);
                    else stepTrack(1);
                }
            }
        }
        return;
    }

    if (e.data.type === 'PLAYBACK_ERROR') {
        if (activeSystem === 'atari' && (isSndhTrack(trackData) || isVgmTrack(trackData))) {
            isPlaying = false;
            channelVolumes.fill(0);
            mediaSession.setPlaybackState('paused');
            setPlaybackState('error', `${e.data.code || 'ATARI_PLAYBACK_FAILED'} · ${e.data.message || 'Atari-Wiedergabe angehalten'}`);
        }
        return;
    }

    if (e.data.type === 'VISUAL_DATA') {
        currentOscValue = e.data.value;
        previousFrame = lastKnownFrame;
        lastKnownFrame = e.data.frame || 0;
        currentChipRegs = e.data.regs;
        if (isPlaying) {
            visualSnapshotQueue.push(currentChipRegs, channelVolumes, playbackSessionId);
        }
    }

    if (e.data.type === 'DEBUG') {
        if (isEcoMode) return;

        const match = e.data.msg.match(/Drum (\d+)/);
        const drumNo = match ? "SMP #" + match[1] : "TRIG";

        const led = document.getElementById('hud-digi-led');
        const val = document.getElementById('digi-g-val');

        if (led && val) {
            val.innerText = drumNo;
            val.style.color = '#ffffff';
            val.style.textShadow = '0 0 10px #ffffff';
            led.style.background = '#ff0000';
            led.style.boxShadow = '0 0 12px #ff0000';

            if (val.timeoutId) clearTimeout(val.timeoutId);
            val.timeoutId = setTimeout(() => {
                led.style.background = '#440000';
                led.style.boxShadow = 'none';
                val.style.color = '';
                val.style.textShadow = 'none';
                val.innerText = '--';
            }, 120);
        }
    }
}

function isHipcTrack(track = trackData) {
    return Boolean(track && (track.type === 'HIPC' || track.type === 'COSO'));
}

function isLoadedHipcTrack() {
    return activeSystem === 'amiga' && loadedTrackIndex === currentTrackIndex && isHipcTrack();
}

function isLoadedSndhTrack() {
    return activeSystem === 'atari' && loadedTrackIndex === currentTrackIndex && isSndhTrack(trackData);
}

function isLoadedSidTrack() {
    return activeSystem === 'c64' && loadedTrackIndex === currentTrackIndex && Boolean(trackData?.isSidFile);
}

// 0, solange kein Stück mit Subsong-Verzeichnis geladen ist.
function getSubsongCount() {
    if (!isLoadedSidTrack() && !isLoadedHipcTrack() && !isLoadedSndhTrack()) return 0;
    return Number(trackData.metadata?.songs) || 1;
}

function getDefaultSubsong() {
    if (isLoadedSidTrack()) return trackData.startSong || 1;
    if (isLoadedSndhTrack()) return trackData.sndh.defaultSubtune || 1;
    return 1;
}

// HIPC-Dateien nennen keine Längen; sie fehlen dann und gelten als unbekannt.
function getSubsongSeconds() {
    if (isLoadedSidTrack()) return trackData.lengths || [];
    if (isLoadedSndhTrack()) return trackData.sndh.subtunes.map(subtune => subtune.seconds);
    return [];
}

function syncSubsongDisplay() {
    const display = document.getElementById('subsong-display');
    const totalSongs = getSubsongCount();
    const visible = totalSongs > 1 || (totalSongs > 0 && isLoadedSidTrack());
    if (display) {
        display.classList.toggle('hidden', !visible);
        display.innerText = visible ? `[SUB ${currentSubsongIndex}/${totalSongs}]` : '';
    }

    const hasPrevious = neighborSubsong(currentSubsongIndex, totalSongs, -1) !== null;
    const hasNext = neighborSubsong(currentSubsongIndex, totalSongs, 1) !== null;
    document.getElementById('subsong-control')?.classList.toggle('hidden', !visible);
    for (const [id, enabled] of [['btn-subsong-prev', hasPrevious], ['btn-subsong-next', hasNext]]) {
        const button = document.getElementById(id);
        if (!button) continue;
        button.classList.toggle('hidden', totalSongs < 2);
        button.disabled = !enabled;
    }
    fsUI?.updateSubsongs({ visible: totalSongs > 1, hasPrevious, hasNext });
}

function syncMediaSessionTrack(selectedSong) {
    if (!selectedSong || !hasPlayableTrackData(trackData)) return;

    const metadata = trackData.metadata;
    let title = resolveTrackTitle(metadata?.name, selectedSong);
    const artist = metadata?.author || '';

    if ((activeSystem === 'c64' && trackData.isSidFile) || isLoadedHipcTrack() || isLoadedSndhTrack()) {
        const totalSongs = metadata?.songs || 1;
        title += ` [SUB ${currentSubsongIndex}/${totalSongs}]`;
    }

    mediaSession.setMetadata(title, artist, mediaSessionAlbums[activeSystem], mediaSessionArtwork);
    mediaSession.setSeekable(canSeekActiveTrack());
    if (trackData.length > 0) {
        mediaSession.updatePosition(framesToSeconds(trackData.length, trackData), framesToSeconds(lastKnownFrame, trackData), true);
    }
}

function changeC64Subsong(subsongId) {
    const sidNode = getSidNode();
    if (activeSystem === 'c64' && trackData && trackData.isSidFile && sidNode) {
        playbackSessionId++;
        currentSubsongIndex = subsongId;
        trackData.metadata.currentSubsong = subsongId;

        const sldbLengths = trackData.lengths || [180];
        const songLengthSeconds = sldbLengths[subsongId - 1] || sldbLengths[0] || 180;
        trackData.length = songLengthSeconds * 50;
        // STEP1(subsong-length): post the NEW subsong length (the stale one of the previous subsong was sent before)
        sidNode.port.postMessage({ type: 'CHANGE_SUBSONG', frame: subsongId, length: trackData.length });

        lastKnownFrame = 0;
        previousFrame = 0;
        document.getElementById('time-current').innerText = "00:00";
        document.getElementById('time-total').innerText = formatTime(trackData.length);
        document.getElementById('progress-slider').value = 0;

        syncSubsongDisplay();

        const meta = trackData.metadata;
        const subBit = (meta.speedMask >> Math.min(31, Math.max(0, subsongId - 1))) & 1;
        binaryLiveState.song = `${subsongId} / ${meta.songs || 1}`;
        binaryLiveState.timr = `HDR: ${subBit ? 'CIA1' : (meta.clock === 'NTSC' ? 'VBI 60Hz' : 'VBI 50Hz')}`;
        binaryLiveState.techMask = 0;
        binaryLiveState.liveBadges = [];
        syncBinaryAnalysisDOM(true);

        currentTrackTitle = resolveTrackTitle(meta.name, trackRegistry[activeSystem][currentTrackIndex]);

        currentScrollerText = `+++ BOOM! SWITCHED TO SUBSONG ${subsongId} OF ${meta.songs} +++ NOW PLAYING: ${currentTrackTitle.toUpperCase()} (TRACK ${subsongId}) BY ${meta.author.toUpperCase()} +++ `;

        if (fsUI) {
            fsUI.updateTrack(`${currentTrackTitle.toUpperCase()} [SUB ${subsongId}/${meta.songs}]`);
        }
        setPlaybackState(
            isPlaying ? 'playing' : 'paused',
            isPlaying ? `SUB ${subsongId}/${meta.songs} · ${getActiveCoreName()}` : 'POSITION PRESERVED · BUS STANDBY'
        );
        syncMediaSessionTrack(trackRegistry[activeSystem][currentTrackIndex]);
        syncAddressBar();
    }
}

function changeSubsong(subsongId) {
    if (isLoadedSidTrack()) changeC64Subsong(subsongId);
    else if (isLoadedHipcTrack()) changeHipcSubsong(subsongId);
    else if (isLoadedSndhTrack()) changeSndhSubsong(subsongId);
}

function changeHipcSubsong(subsongId) {
    if (!isLoadedHipcTrack()) return;
    const totalSongs = trackData.metadata?.songs || 1;
    if (subsongId < 1 || subsongId > totalSongs || subsongId === currentSubsongIndex) return;

    // HIPC songs have independent division ranges, speed and length. Reuse the
    // normal loading path so both Paula cores construct a fresh VM for the song.
    selectAndPlayTrack(currentTrackIndex, activeSystem, { song: subsongId - 1, preserveMuseumTab: true });
}

function changeSndhSubsong(subsongId) {
    if (!isLoadedSndhTrack()) return;
    const totalSongs = trackData.metadata?.songs || 1;
    if (subsongId < 1 || subsongId > totalSongs || subsongId === currentSubsongIndex) return;
    selectAndPlayTrack(currentTrackIndex, activeSystem, { song: subsongId - 1, preserveMuseumTab: true });
}

function startPlayback() {
    if (isPlaying || !hasPlayableTrackData(trackData)) return;
    resumeAudioContext().catch(e => console.log(e));

    isPlaying = true;

    const isAmiga = (trackData[0] && trackData[0].isAmiga) || trackData.isAmigaFile;
    const isC64 = (trackData[0] && trackData[0].isC64) || trackData.isSidFile;

    const paulaNode = getPaulaNode();
    const sidNode = getSidNode();
    const ymNode = getYmNode();

    if (isAmiga) {
        if (paulaNode) paulaNode.port.postMessage({ type: 'PLAY_TRACK', track: trackData });
    } else if (isC64) {
        if (sidNode) {
            if (trackData.isSidFile) {
                sidNode.port.postMessage({
                    ...trackData,
                    startSong: currentSubsongIndex || trackData.startSong || 1
                });
            } else {
                sidNode.port.postMessage({ type: 'PLAY_TRACK', track: trackData });
            }
        }
    } else if (isVgmTrack(trackData)) {
        if (ymNode) {
            const vgm = {
                data: trackData.data,
                dataOffset: trackData.dataOffset,
                loopOffset: trackData.loopOffset,
                loopSample: trackData.loopSample,
                totalSamples: trackData.totalSamples,
                masterClock: trackData.masterClock,
                length: trackData.length
            };
            ymNode.port.postMessage({ type: 'PLAY_TRACK', track: vgm }, [vgm.data.buffer]);
        }
    } else if (isSndhTrack(trackData)) {
        if (ymNode) {
            ymNode.port.postMessage({
                type: 'PLAY_TRACK',
                track: trackData.sndh,
                subtune: currentSubsongIndex,
                length: trackData.length,
                playerRate: getPlayerRate(trackData),
                format: 'SNDH'
            });
        }
    } else {
        if (ymNode) {
            ymNode.port.postMessage({
                type: 'PLAY_TRACK',
                track: trackData,
                digidrums: trackData.digidrums,
                masterClock: trackData.metadata?.masterClock,
                playerRate: getPlayerRate(trackData),
                loopFrame: trackData.metadata?.loopFrame || 0,
                format: trackData.metadata?.type,
                tracker: trackData.tracker || null
            });
        }
    }

    setPlaybackState('playing');
    mediaSession.setPlaybackState('playing');
    mediaSession.updatePosition(framesToSeconds(trackData.length, trackData), framesToSeconds(lastKnownFrame, trackData), true);
}

function resumePlayback() {
    if (isPlaying || !hasPlayableTrackData(trackData)) return;
    resumeAudioContext().catch(e => console.log(e));
    isPlaying = true;

    const paulaNode = getPaulaNode();
    const sidNode = getSidNode();
    const ymNode = getYmNode();

    if (activeSystem === 'amiga' && paulaNode) paulaNode.port.postMessage({ type: 'RESUME_TRACK' });
    else if (activeSystem === 'c64' && sidNode) sidNode.port.postMessage({ type: 'RESUME_TRACK' });
    else if (ymNode) ymNode.port.postMessage({ type: 'RESUME_TRACK' });

    setPlaybackState('playing');
    mediaSession.setPlaybackState('playing');
    mediaSession.updatePosition(framesToSeconds(trackData.length, trackData), framesToSeconds(lastKnownFrame, trackData), true);
}

function stopPlayback() {
    visualSnapshotQueue.clear();
    if (!isPlaying) return;
    isPlaying = false;

    const paulaNode = getPaulaNode();
    const sidNode = getSidNode();
    const ymNode = getYmNode();

    if (ymNode) ymNode.port.postMessage({ type: 'STOP_TRACK' });
    if (paulaNode) paulaNode.port.postMessage({ type: 'STOP_TRACK' });
    if (sidNode) sidNode.port.postMessage({ type: 'STOP_TRACK' });

    setPlaybackState('paused');
    channelVolumes.fill(0);
    sidRegisterWriteRate = 0;
    mediaSession.setPlaybackState(hasPlayableTrackData(trackData) ? 'paused' : 'none');
    mediaSession.updatePosition(framesToSeconds(trackData.length, trackData), framesToSeconds(lastKnownFrame, trackData), true);
}

let isTransitioning = false; // Verhindert Spam-Klicken der Tabs

async function setTheme(themeName, isBootSequence = false) {
    if (isTransitioning) return;

    const newSystem = themeName === 'theme-atari' ? 'atari' : themeName === 'theme-amiga' ? 'amiga' : 'c64';
    const doAnimate = !isBootSequence && (activeSystem !== newSystem || isPlaying);

    if (doAnimate) {
        isTransitioning = true;
        playRequestToken++;
        stopPlayback();

        document.body.classList.add('system-transitioning');
        window.dispatchEvent(new CustomEvent('trigger-glitch'));

        // Warten, bis der visuelle Blackout-Peak der CSS-Animation erreicht ist (300ms)
        await new Promise(resolve => setTimeout(resolve, 300));
    } else {
        stopPlayback();
    }

    // THE HARD SWITCH (im Blackout-Peak ausgeführt)
    playRequestToken++;

    document.body.classList.remove('theme-c64', 'theme-amiga', 'theme-atari');
    document.body.classList.add(themeName);
    if (doAnimate) document.body.classList.add('system-transitioning');

    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(tab => {
        const isActive = tab.getAttribute('data-theme') === themeName;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-pressed', String(isActive));
    });

    activeSystem = newSystem;
    tracklistDirectory = '';
    trackSearchQuery = '';
    const trackSearchInput = document.getElementById('track-search');
    if (trackSearchInput) trackSearchInput.value = '';
    setRightPanelMode(rightPanelMode);

    updateLivingSiliconTitle();

    const tempContainer = document.getElementById('temp-control-container');
    if (tempContainer) {
        if (activeSystem === 'c64') tempContainer.classList.remove('hidden');
        else tempContainer.classList.add('hidden');
    }

    renderTracklist(activeSystem, { scrollToTop: true });

    currentTrackMuseumData = null;
    resetBinaryLiveState();

    currentScrollerText = `+++ ${activeSystem.toUpperCase()} SYSTEM READY. AWAITING DATA INJECTION... +++`;

    const legend = document.getElementById('hud-legend');
    if (legend) legend.classList.add('hidden');

    const hudBody = document.getElementById('hud-body');
    if (hudBody) hudBody.classList.add('hidden');
    visualZone?.classList.remove('lab-mode-expanded');

    const hudMain = document.getElementById('chip-hud');
    if (hudMain) hudMain.classList.add('collapsed');

    const hudToggleBtn = document.getElementById('btn-hud-toggle');
    if (hudToggleBtn) {
        hudToggleBtn.innerText = '[ LAB MODE: OFF ]';
        hudToggleBtn.setAttribute('aria-expanded', 'false');
    }

    const infoBtn = document.getElementById('btn-hud-info');
    if (infoBtn) {
        infoBtn.classList.add('hidden');
        infoBtn.setAttribute('aria-expanded', 'false');
    }

    // GHOST-TRACK WIPES (RAM Löschen)
    trackData = [];
    loadedAmigaSamples = null;
    currentTrackIndex = -1;
    loadedTrackIndex = -1;
    currentTrackTitle = '';
    currentChipRegs = null;
    currentSubsongIndex = 1;
    lastKnownFrame = 0;
    previousFrame = 0;
    mediaSession.clear();
    playbackSessionId++;

    resetHUD();

    if (fsUI) fsUI.updateTrack("[ AWAITING INJECTION ]");

    document.getElementById('progress-slider').value = 0;
    document.getElementById('progress-slider').disabled = true;
    document.getElementById('time-current').innerText = "00:00";
    document.getElementById('time-total').innerText = "00:00";

    syncSubsongDisplay();

    renderCoreSelector(activeSystem);
    updateLivingSiliconTitle();
    setPlaybackState('idle');

    setMuseumTab('hardware', { scrollToTop: true });

    if (typeof siliconVisualizer !== 'undefined' && siliconVisualizer) {
        siliconVisualizer.setSystem(activeSystem);
    }

    if (displaySetupDialog) {
        displaySetupDialog.sync();
    }

    window.dispatchEvent(new CustomEvent('hardware-power-cycle'));
    if (!isBootSequence) syncAddressBar();

    // POWER UP
    if (doAnimate) {
        await new Promise(resolve => setTimeout(resolve, 300));
        document.body.classList.remove('system-transitioning');
        isTransitioning = false;
    }

    resetMouseIdleTimer();
}

function updateLivingSiliconTitle() {
    const coreIndex = Number(document.getElementById('core-selector')?.value) || 0;
    const core = workletRegistry[activeSystem]?.[coreIndex];
    const chipName =
        livingSiliconCoreTitles[core?.processor] ||
        core?.name ||
        livingSiliconChipNames[activeSystem];

    const titleEl = document.getElementById('living-silicon-title');
    if (titleEl) {
        titleEl.textContent = `> LIVING SILICON · ${chipName}`;
    }
}

function renderCoreSelector(system) {
    const select = document.getElementById('core-selector');
    select.innerHTML = '';

    const cores = workletRegistry[system];
    const entries = system === 'atari'
        ? compatibleAtariCoreEntries(cores, trackData)
        : cores.map((core, index) => ({ core, index }));
    for (const { core, index } of entries) {
        const opt = document.createElement('option');
        opt.value = index;

        const cpuLoad = core.cpu || 1;
        let meter = '';
        for (let i = 1; i <= 4; i++) {
            meter += (i <= cpuLoad) ? '#' : '-';
        }

        // Anzeige vorn: lange Kernnamen würden sie sonst abschneiden.
        opt.text = `CPU:[${meter}] ${core.name}`;
        select.appendChild(opt);
    }
    if (system === 'atari') {
        select.value = String(preferredAtariCoreIndex(cores, trackData, selectedYmCoreIndex));
    }
}

async function routeAtariCoreForTrack() {
    const coreIndex = preferredAtariCoreIndex(workletRegistry.atari, trackData, selectedYmCoreIndex);
    if (coreIndex < 0) throw new Error('Kein kompatibler Atari-Audio-Core verfügbar');
    if (activeAtariCoreIndex !== coreIndex || !getYmNode()) {
        await loadEmuCore('atari', workletRegistry.atari[coreIndex], handleWorkletMessage);
        activeAtariCoreIndex = coreIndex;
    }
    renderCoreSelector('atari');
    updateLivingSiliconTitle();
    updateNowPlayingSystem();
}

function getTrackDisplayName(song) {
    return song.listTitle || song.title;
}

function getVisibleTrackEntries() {
    const songs = trackRegistry[activeSystem];
    if (trackSearchQuery.trim()) return searchTracks(songs, trackSearchQuery);
    return getTracklistEntries(songs, tracklistDirectory)
        .filter(entry => entry.type === 'track')
        .map(entry => ({ song: entry.song, index: entry.index }));
}

function navigateTracklist(directory, focusList = false) {
    tracklistDirectory = directory;
    trackSearchQuery = '';
    const input = document.getElementById('track-search');
    if (input) input.value = '';
    renderTracklist(activeSystem, { scrollToTop: true, focusList });
}

function renderTracklistBreadcrumb(system, isSearching) {
    const breadcrumb = document.getElementById('tracklist-breadcrumb');
    if (!breadcrumb) return;
    breadcrumb.innerHTML = '';

    const systemLabels = { c64: 'C64', amiga: 'AMIGA', atari: 'ATARI ST' };
    const rootButton = document.createElement('button');
    rootButton.type = 'button';
    rootButton.className = 'breadcrumb-button';
    rootButton.textContent = `${systemLabels[system]}:/`;
    rootButton.setAttribute('aria-label', `${systemLabels[system]} Bibliothekswurzel`);
    if (!tracklistDirectory && !isSearching) rootButton.setAttribute('aria-current', 'location');
    rootButton.addEventListener('click', () => navigateTracklist('', true));
    breadcrumb.appendChild(rootButton);

    if (isSearching) {
        const scope = document.createElement('span');
        scope.className = 'breadcrumb-current';
        scope.textContent = 'SEARCH / ALL PATHS';
        breadcrumb.appendChild(scope);
        return;
    }

    let directory = '';
    for (const segment of tracklistDirectory.split('/').filter(Boolean)) {
        directory = directory ? `${directory}/${segment}` : segment;
        const targetDirectory = directory;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'breadcrumb-button';
        button.textContent = `${segment}/`;
        button.setAttribute('aria-label', `Ordner ${segment}`);
        if (targetDirectory === tracklistDirectory) button.setAttribute('aria-current', 'location');
        button.addEventListener('click', () => navigateTracklist(targetDirectory, true));
        breadcrumb.appendChild(button);
    }
}

function renderTracklist(system, options = {}) {
    const { scrollToTop = false, revealSelected = false, focusList = false } = options;
    const listElement = document.getElementById('tracklist');
    const previousScrollTop = listElement.scrollTop;
    listElement.innerHTML = '';
    const songs = trackRegistry[system];
    if (!songs) return;

    const isSearching = trackSearchQuery.trim().length > 0;
    const supportsFolderNavigation = system === 'amiga' || system === 'atari' || system === 'c64';
    const bindActivation = (item, handler) => {
        item.tabIndex = 0;
        item.setAttribute('role', 'button');
        item.addEventListener('click', handler);
        item.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            handler();
        });
    };

    if (supportsFolderNavigation && tracklistDirectory && !isSearching) {
        const upItem = document.createElement('li');
        upItem.classList.add('tracklist-navigation');
        upItem.textContent = '[UP] ..';
        bindActivation(upItem, () => {
            const separatorIndex = tracklistDirectory.lastIndexOf('/');
            navigateTracklist(separatorIndex === -1 ? '' : tracklistDirectory.slice(0, separatorIndex), true);
        });
        listElement.appendChild(upItem);
    }

    const entries = isSearching
        ? searchTracks(songs, trackSearchQuery).map(entry => ({ ...entry, type: 'track', searchResult: true }))
        : supportsFolderNavigation
            ? getTracklistEntries(songs, tracklistDirectory)
            : songs.map((song, index) => ({ type: 'track', index, song }));

    entries.forEach(entry => {
        const li = document.createElement('li');
        if (entry.type === 'folder') {
            li.classList.add('tracklist-folder');
            li.textContent = `[DIR] ${entry.name}/`;
            li.title = `Ordner ${entry.name}`;
            bindActivation(li, () => navigateTracklist(entry.path, true));
        } else {
            if (entry.searchResult) {
                li.classList.add('tracklist-search-result');
                const title = document.createElement('span');
                title.className = 'track-result-title';
                title.textContent = getTrackDisplayName(entry.song);
                const path = document.createElement('span');
                path.className = 'track-result-path';
                path.textContent = entry.song.path;
                li.append(title, path);
            } else {
                li.textContent = getTrackDisplayName(entry.song);
            }
            li.title = `${entry.song.title} · ${entry.song.path}`;
            li.dataset.trackIndex = entry.index;
            bindActivation(li, () => selectAndPlayTrack(entry.index, system));
        }
        listElement.appendChild(li);
    });

    if (isSearching && entries.length === 0) {
        const emptyItem = document.createElement('li');
        emptyItem.classList.add('tracklist-empty');
        emptyItem.textContent = 'NO MATCHING TRACKS · CLEAR SEARCH TO RETURN';
        listElement.appendChild(emptyItem);
    }

    const count = document.getElementById('tracklist-count');
    if (count) {
        count.textContent = isSearching
            ? `${entries.length} / ${songs.length} TRACKS`
            : `${entries.length} ITEMS`;
    }
    const clearButton = document.getElementById('btn-clear-track-search');
    if (clearButton) clearButton.hidden = !isSearching;
    renderTracklistBreadcrumb(system, isSearching);
    syncTracklistPlaybackState();

    if (scrollToTop) listElement.scrollTop = 0;
    else listElement.scrollTop = previousScrollTop;

    if (revealSelected) {
        const selected = listElement.querySelector('.selected-track');
        if (selected) {
            const listRect = listElement.getBoundingClientRect();
            const selectedRect = selected.getBoundingClientRect();
            if (selectedRect.top < listRect.top) listElement.scrollTop -= listRect.top - selectedRect.top;
            else if (selectedRect.bottom > listRect.bottom) listElement.scrollTop += selectedRect.bottom - listRect.bottom;
        }
    }
    if (focusList) listElement.querySelector('[role="button"]')?.focus({ preventScroll: true });
}

async function selectAndPlayTrack(index, system, options = {}) {
    if (isTransitioning) return;
    lastTrackChangeTime = performance.now();

    playRequestToken++;
    const myToken = playRequestToken;

    resumeAudioContext().catch(e => console.log("AudioContext resume blockiert:", e));

    const songs = trackRegistry[system];
    if (!songs || !songs[index]) return;

    const pwrLedOverride = document.getElementById('amiga-led-override');
    if (pwrLedOverride) pwrLedOverride.style.display = 'none';

    stopPlayback();
    mediaSession.clear();
    currentTrackIndex = index;
    loadedTrackIndex = -1;
    const selectedSong = songs[index];
    currentTrackTitle = resolveTrackTitle('', selectedSong);
    const selectedPath = selectedSong.path || '';
    const directorySeparator = selectedPath.lastIndexOf('/');
    tracklistDirectory = directorySeparator === -1 ? '' : selectedPath.slice(0, directorySeparator);

    lastKnownFrame = 0;
    currentSubsongIndex = 1;
    previousFrame = 0;

    resetHUD();
    syncCopyLinkButton();

    document.getElementById('progress-slider').disabled = true;
    setPlaybackState('loading', selectedSong.path ? `READING ${selectedSong.path}` : 'PREPARING SYNTHETIC TRACK DATA');
    renderTracklist(system, { revealSelected: true });

    if (selectedSong.loadAsync) {
        const isAmigaSystem = (system === 'amiga');
        const isC64System = (system === 'c64');

        document.getElementById('progress-slider').disabled = true;

        currentScrollerText = isAmigaSystem
            ? "+++ DOWNLOADING AND PARSING BINARY AMIGA MODULE... +++"
            : (isC64System ? "+++ DOWNLOADING AND PARSING BINARY C64 PSID FILE... +++" : "+++ DOWNLOADING AND PARSING BINARY YM FILE... +++");

        try {
            const parsedFile = await selectedSong.loadAsync(options);

            if (myToken !== playRequestToken) {
                console.warn("[SYSTEM] Veralteter Async-Ladevorgang durch User-Interaktion abgebrochen.");
                return;
            }

            const isSndhFile = !isC64System && !isAmigaSystem && parsedFile.format === 'SNDH';
            const isVgmFile = !isC64System && !isAmigaSystem && parsedFile.format === 'VGM';

            if (isC64System) {
                loadedAmigaSamples = null;
                trackData = parsedFile;

                const requestedSong = Number(options.song) + 1;
                currentSubsongIndex = requestedSong >= 1 && requestedSong <= (trackData.metadata.songs || 1)
                    ? requestedSong
                    : (parsedFile.startSong || 1);
                trackData.metadata.currentSubsong = currentSubsongIndex;

                const sldbLengths = trackData.lengths || [180];
                const songLengthSeconds = sldbLengths[currentSubsongIndex - 1] || sldbLengths[0] || 180;
                trackData.length = songLengthSeconds * 50;
            } else {
                if (isSndhFile) {
                    trackData = createSndhTrackData(parsedFile, options);
                } else if (isVgmFile) {
                    trackData = parsedFile;
                } else if (parsedFile.isSequenced) {
                    trackData = parsedFile;
                } else {
                    trackData = parsedFile.frames;
                    trackData.digidrums = parsedFile.digidrums || [];
                    trackData.metadata = parsedFile.metadata;
                    trackData.tracker = parsedFile.tracker || null;
                }

                if (isAmigaSystem) {
                    trackData.isAmigaFile = true;
                    loadedAmigaSamples = parsedFile.samples || null;
                    uploadAmigaSamples(getPaulaNode(), loadedAmigaSamples);
                    currentSubsongIndex = isHipcTrack(parsedFile)
                        ? (parsedFile.selectedSong || 0) + 1
                        : 1;
                } else {
                    loadedAmigaSamples = null;
                    currentSubsongIndex = isSndhFile ? trackData.selectedSubtune : 1;
                    trackData.isYmFile = !isSndhFile && !isVgmFile;
                }
            }

            if (!isAmigaSystem && !isC64System) {
                await routeAtariCoreForTrack();
                if (myToken !== playRequestToken) return;
            }

            loadedTrackIndex = index;
            if (isLoadedHipcTrack() || isLoadedSndhTrack()) trackData.metadata.currentSubsong = currentSubsongIndex;
            syncSubsongDisplay();
            const meta = trackData.metadata || parsedFile.metadata || {};
            currentTrackTitle = resolveTrackTitle(meta?.name || parsedFile.title, selectedSong);
            document.getElementById('progress-slider').disabled = !canSeekActiveTrack();
            setPlaybackState('loading', 'DECODING COMPLETE · ROUTING AUDIO BUS');
            resetBinaryLiveState();
            let gridHTML = "";

            if (isAmigaSystem) {
                if (isHipcTrack(trackData)) {
                    const pcmKb = meta.pcmBytes ? `${(meta.pcmBytes / 1024).toFixed(1)} KB PCM` : `${Math.floor(meta.fileSize / 1024)} KB`;
                    binaryLiveState.timr = `50.0 Hz · SPD ${meta.defaultSpeed > 0 ? meta.defaultSpeed : '?'}`;
                    binaryLiveState.filt = '4.42k RC · LED';
                    binaryLiveState.staticBadges.push(meta.magic || 'HIPC', '68K REPLAY');
                    gridHTML = `
                        <span class="lbl">[FRMT]</span> <span class="val">${escapeHtml(meta.type)}</span>
                        <span class="lbl">[CHIP]</span> <span class="val">4 DMA · ${pcmKb}</span>
                        <span class="lbl">[DATA]</span> <span class="val">${meta.patternCount} PAT · ${meta.timbreCount || 0} TMB · ${meta.divisionCount || 0} DIV</span>
                        <span class="lbl">[SUB ]</span> <span class="val">${currentSubsongIndex} / ${meta.songs || 1}</span>
                        <span class="lbl">[TIMR]</span> <span class="val" data-binary-live="timr">${escapeHtml(binaryLiveState.timr)}</span>
                        <span class="lbl">[FILT]</span> <span class="val" data-binary-live="filt">${escapeHtml(binaryLiveState.filt)}</span>
                    `;
                } else {
                    const chCount = meta.numChannels || 4;
                    const pcmKb = meta.totalSampleBytes ? `${(meta.totalSampleBytes / 1024).toFixed(1)} KB PCM` : `${Math.floor(meta.fileSize / 1024)} KB`;
                    const bpm = meta.bpm || 125;
                    const spd = meta.speed || 6;
                    binaryLiveState.timr = `${bpm} BPM · ${(bpm * 0.4).toFixed(1)} Hz · SPD ${spd}`;
                    binaryLiveState.pos = `POS 01/${String(meta.songLength || '?').padStart(2, '0')} · ${meta.patternCount} PAT`;
                    binaryLiveState.filt = '4.42k RC · LED';
                    if (meta.magic) binaryLiveState.staticBadges.push(meta.magic);
                    if (meta.usesFinetune) binaryLiveState.staticBadges.push('FINETUNE');
                    if (meta.linearFreq) binaryLiveState.staticBadges.push('LINEAR XM');
                    gridHTML = `
                        <span class="lbl">[FRMT]</span> <span class="val">${escapeHtml(meta.type)}</span>
                        <span class="lbl">[CHIP]</span> <span class="val">${chCount} DMA · ${pcmKb}</span>
                        <span class="lbl">[INST]</span> <span class="val">${meta.instrumentCount} SMPL · ${meta.loopedSampleCount || 0} LOOP</span>
                        <span class="lbl">[STRC]</span> <span class="val" data-binary-live="pos">${escapeHtml(binaryLiveState.pos)}</span>
                        <span class="lbl">[TIMR]</span> <span class="val" data-binary-live="timr">${escapeHtml(binaryLiveState.timr)}</span>
                        <span class="lbl">[FILT]</span> <span class="val" data-binary-live="filt">${escapeHtml(binaryLiveState.filt)}</span>
                    `;
                }
            } else if (isC64System) {
                const subBit = (meta.speedMask >> Math.min(31, Math.max(0, currentSubsongIndex - 1))) & 1;
                const hdrRate = subBit ? 'CIA1' : (meta.clock === 'NTSC' ? 'VBI 60Hz' : 'VBI 50Hz');
                const extraSids = meta.extraSidAddresses?.length
                    ? ` · ${meta.sidCount}SID (@$${meta.extraSidAddresses.map(a => a.toString(16).toUpperCase()).join('/$')})`
                    : '';
                binaryLiveState.song = `${currentSubsongIndex} / ${meta.songs}`;
                binaryLiveState.timr = `HDR: ${hdrRate}`;
                binaryLiveState.staticBadges.push(meta.clock || 'PAL', meta.sidModel || '6581');
                if (meta.isRsid) binaryLiveState.staticBadges.push('RSID');
                if (meta.sidCount > 1) binaryLiveState.staticBadges.push(`${meta.sidCount}SID`);
                gridHTML = `
                    <span class="lbl">[FRMT]</span> <span class="val">${escapeHtml(meta.type)} · ${escapeHtml(meta.clock || 'PAL')}</span>
                    <span class="lbl">[CHIP]</span> <span class="val">${escapeHtml(meta.sidModel || 'UNKNOWN')}${escapeHtml(extraSids)}</span>
                    <span class="lbl">[MEM ]</span> <span class="val">${escapeHtml(meta.loadAddress.replace('0x', '$'))} · ${meta.codeSize ? `${(meta.codeSize / 1024).toFixed(1)} KB` : `${Math.floor(meta.fileSize / 1024)} KB`}</span>
                    <span class="lbl">[VECT]</span> <span class="val">I:${escapeHtml(meta.initAddress.replace('0x', '$'))} P:${escapeHtml(meta.playAddress.replace('0x', '$'))}</span>
                    <span class="lbl">[SONG]</span> <span class="val" data-binary-live="song">${escapeHtml(binaryLiveState.song)}</span>
                    <span class="lbl">[TIMR]</span> <span class="val" data-binary-live="timr">${escapeHtml(binaryLiveState.timr)}</span>
                    <span class="lbl">[YEAR]</span> <span class="val">${escapeHtml(meta.released || 'UNKNOWN')}</span>
                `;
            } else if (isVgmFile) {
                const packedText = meta.packedFileSize
                    ? `${(meta.packedFileSize / 1024 / 1024).toFixed(2)}→${(meta.fileSize / 1024 / 1024).toFixed(2)} MiB`
                    : `${(meta.fileSize / 1024 / 1024).toFixed(2)} MiB`;
                binaryLiveState.timr = 'VGM 44.1kHz · YM CLOCK';
                binaryLiveState.staticBadges.push('YM2149', `${meta.digitalVoices}CH DIGI`, 'NO DMA');
                gridHTML = `
                    <span class="lbl">[FRMT]</span> <span class="val">${escapeHtml(meta.container)} → VGM · ${escapeHtml(packedText)}</span>
                    <span class="lbl">[CHIP]</span> <span class="val">YM2149 · ${(meta.masterClock / 1_000_000).toFixed(6)} MHz · ${meta.digitalVoices}CH DAC</span>
                    <span class="lbl">[DATA]</span> <span class="val">${meta.writeCount.toLocaleString('de-DE')} WRITES · NO STE DMA</span>
                    <span class="lbl">[LENG]</span> <span class="val">${trackData.length.toLocaleString('de-DE')} S · LOOP ${meta.loopFrame ?? 'NONE'}</span>
                    <span class="lbl">[TIMR]</span> <span class="val" data-binary-live="timr">${escapeHtml(binaryLiveState.timr)}</span>
                    <span class="lbl">[MIX ]</span> <span class="val">STFM YM · 44.1k EVENTS</span>
                `;
            } else if (isSndhFile) {
                const lengthText = indefiniteDurationLabel(trackData) || `${trackData.length} F`;
                const frmtInfo = meta.icePacked && meta.packedFileSize
                    ? `SNDH · ICE! (${(meta.packedFileSize / 1024).toFixed(1)}→${(meta.fileSize / 1024).toFixed(1)} KB)`
                    : `SNDH · ${meta.driverSize ? `${(meta.driverSize / 1024).toFixed(1)} KB DRV` : `${Math.floor(meta.fileSize / 1024)} KB`}`;
                const credParts = [meta.year, meta.ripper && `RIP:${meta.ripper}`, meta.converter && `CONV:${meta.converter}`].filter(Boolean);
                binaryLiveState.timr = `HDR ${meta.timingSource} ${meta.playerRate} Hz`;
                if (meta.icePacked) binaryLiveState.staticBadges.push('ICE! 2.4');
                if (meta.flags?.timers?.length) binaryLiveState.staticBadges.push(`TIMERS ${meta.flags.timers.join('·')}`);
                if (meta.flags?.ym2149) binaryLiveState.staticBadges.push('YM2149');
                if (meta.flags?.sfx) binaryLiveState.staticBadges.push('SFX');
                gridHTML = `
                    <span class="lbl">[FRMT]</span> <span class="val">${escapeHtml(frmtInfo)}</span>
                    <span class="lbl">[CRED]</span> <span class="val">${escapeHtml(credParts.join(' · ') || '68000 NATIVE')}</span>
                    <span class="lbl">[SUB ]</span> <span class="val">${currentSubsongIndex}/${meta.songs}${meta.subtuneName ? ` · ${escapeHtml(meta.subtuneName)}` : ''}</span>
                    <span class="lbl">[LENG]</span> <span class="val">${escapeHtml(lengthText)} (${escapeHtml(meta.durationSource || 'UNK')})</span>
                    <span class="lbl">[TIMR]</span> <span class="val" data-binary-live="timr">${escapeHtml(binaryLiveState.timr)}</span>
                    <span class="lbl">[MIX ]</span> <span class="val">2.00 MHz · LOG-5</span>
                `;
            } else {
                const rate = getPlayerRate(trackData);
                const mhz = meta.masterClock ? (meta.masterClock / 1_000_000).toFixed(2) : '2.00';
                const digiBytes = Array.isArray(meta.digidrumSizes) ? meta.digidrumSizes.reduce((a, b) => a + b, 0) : 0;
                const pcmText = meta.digidrumCount > 0
                    ? `${meta.digidrumCount} SMP (${(digiBytes / 1024).toFixed(1)} KB${meta.sampleAttributes?.already4Bit ? ' · 4B' : ''})`
                    : (meta.sampleCount > 0 ? `${meta.sampleCount} YMT SMP` : 'NONE');
                binaryLiveState.timr = `${rate} Hz · ${mhz} MHz`;
                if (meta.interleaved) binaryLiveState.staticBadges.push('INTERLEAVED');
                if (meta.digidrumCount > 0) binaryLiveState.staticBadges.push('DIGIDRUMS');
                gridHTML = `
                    <span class="lbl">[FRMT]</span> <span class="val">${escapeHtml(meta.type)}${meta.interleaved ? ' · INTLV' : ''}</span>
                    <span class="lbl">[CLCK]</span> <span class="val">${mhz} MHz · ${meta.voices || 3}CH</span>
                    <span class="lbl">[LENG]</span> <span class="val">${trackData.length} F · LOOP ${meta.loopFrame || 0}</span>
                    <span class="lbl">[P_CM]</span> <span class="val">${escapeHtml(pcmText)}</span>
                    <span class="lbl">[TIMR]</span> <span class="val" data-binary-live="timr">${escapeHtml(binaryLiveState.timr)}</span>
                    <span class="lbl">[MIX ]</span> <span class="val">LOG-32 (-1.5dB)</span>
                `;
            }

            currentScrollerText = isAmigaSystem
                ? `+++ BOOM! SUCCESSFULLY DECODED AMIGA MODULE +++ NOW PLAYING: ${currentTrackTitle.toUpperCase()} BY ${meta.author.toUpperCase()} +++ FORMAT: ${meta.type} +++ THIS IS PURE PROTRACKER MAGIC +++ `
                : (isC64System
                    ? `+++ BOOM! SUCCESSFULLY CRACKED OPEN BINARY PSID FILE +++ NOW PLAYING: ${currentTrackTitle.toUpperCase()} BY ${meta.author.toUpperCase()} +++ FORMAT: ${meta.type} +++ CRANK UP THE VOLUME AND LET THE ANALOG SID FILTERS SHINE +++ `
                    : (isVgmFile
                        ? `+++ TIMESTAMPED YM2149 EVENT STREAM ACTIVE +++ NOW PLAYING: ${currentTrackTitle.toUpperCase()} BY ${meta.author.toUpperCase()} +++ FORMAT: ${meta.container} / VGM +++ ${meta.digitalVoices} DIGITAL VOICES · NO STE DMA +++ `
                        : (isSndhFile
                            ? `+++ ORIGINAL 68000 REPLAY ACTIVE +++ NOW PLAYING: ${currentTrackTitle.toUpperCase()} BY ${meta.author.toUpperCase()} +++ SUBTUNE ${currentSubsongIndex}/${meta.songs} +++ ${meta.timingSource} ${meta.playerRate} HZ +++ `
                            : `+++ BOOM! SUCCESSFULLY CRACKED OPEN BINARY FILE +++ NOW PLAYING: ${currentTrackTitle.toUpperCase()} BY ${meta.author.toUpperCase()} +++ COMMENT ALONG THE RIDE: ${meta.comment.toUpperCase() || "NO COMMENT"} +++ CRANK UP THE GAIN AND LET THE YM2149 MELT YOUR SPEAKERS +++ `)));

            currentTrackMuseumData = {
                title: selectedSong.title,
                composerInfo: selectedSong.composerInfo || '',
                gridHTML,
                hasTechRow: true
            };
            setMuseumTab(options.preserveMuseumTab ? activeMuseumTab : 'story', { scrollToTop: true });

            playbackSessionId++;
            syncMediaSessionTrack(selectedSong);
            syncAddressBar();
            startPlayback();
        } catch (err) {
            if (myToken !== playRequestToken) return;
            if (options.fromLink && options.song !== undefined) {
                // Der Link nennt einen Subsong, den die Datei nicht hat: Stück normal starten.
                selectAndPlayTrack(index, system);
                return;
            }
            console.error('[TRACK LOAD]', err);
            trackData = [];
            loadedAmigaSamples = null;
            loadedTrackIndex = -1;
            currentSubsongIndex = 1;
            syncSubsongDisplay();
            isPlaying = false;
            document.getElementById('progress-slider').disabled = true;
            mediaSession.clear();
            setPlaybackState('error', err.message || 'UNKNOWN BINARY FORMAT ERROR');
            currentScrollerText = "+++ ERROR LOADING FILE +++ BUS HALTED +++ RETRY OR SELECT ANOTHER TRACK +++";

            resetBinaryLiveState();
            currentTrackMuseumData = {
                title: selectedSong.title,
                errorMessage: err.message || 'Unknown binary format error.'
            };
            setMuseumTab('story', { scrollToTop: true });
        }
    } else {
        resetBinaryLiveState();
        currentTrackMuseumData = {
            title: selectedSong.title,
            composerInfo: selectedSong.composerInfo || '',
            gridHTML: ''
        };
        setMuseumTab(options.preserveMuseumTab ? activeMuseumTab : 'story', { scrollToTop: true });

        currentScrollerText = "+++ NOW PLAYING: " + selectedSong.title + " +++";
        loadedAmigaSamples = null;
        trackData = selectedSong.generator();
        loadedTrackIndex = index;
        document.getElementById('progress-slider').disabled = !canSeekActiveTrack();
        playbackSessionId++;
        syncMediaSessionTrack(selectedSong);
        startPlayback();
    }
}

let fullscreenReturnFocus = null;
let wasNativeFullscreen = false;
let ecoReturnFocus = null;
let wakeLock = null;

function focusControl(element) {
    if (!element?.isConnected || element.getClientRects().length === 0) return false;
    element.focus({ preventScroll: true });
    return document.activeElement === element;
}

function restoreFocus(primary, fallback) {
    if (!focusControl(primary)) focusControl(fallback);
    requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!active?.isConnected || active === document.body || active === document.documentElement) {
            focusControl(fallback);
        }
    });
}

function enterPseudoFullscreen(zone) {
    if (!zone || zone.classList.contains('pseudo-fullscreen')) return;
    zone.classList.add('pseudo-fullscreen');
    document.body.style.overflow = 'hidden';
    document.body.appendChild(zone);
    syncStageModeUI();
    displaySetupDialog?.handleViewportChange();
    resetMouseIdleTimer();
    focusControl(document.getElementById('btn-fullscreen'));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
}

function exitPseudoFullscreen(zone) {
    if (!zone?.classList.contains('pseudo-fullscreen')) return;
    zone.classList.remove('pseudo-fullscreen');
    document.body.style.overflow = '';
    const demoContainer = document.getElementById('demo-container');
    const playbackBar = document.getElementById('playback-bar');
    if (demoContainer && playbackBar) demoContainer.insertBefore(zone, playbackBar);
    syncStageModeUI();
    displaySetupDialog?.handleViewportChange();
    resetMouseIdleTimer();
    restoreFocus(fullscreenReturnFocus, document.getElementById('btn-fullscreen'));
    fullscreenReturnFocus = null;
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
}

function toggleFullscreen() {
    const zone = document.getElementById('visual-zone');
    if (!zone) return;
    if (zone.classList.contains('pseudo-fullscreen')) {
        exitPseudoFullscreen(zone);
        return;
    }

    if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        return;
    }

    fullscreenReturnFocus = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : document.getElementById('btn-fullscreen');

    try {
        if (zone.requestFullscreen) {
            const promise = zone.requestFullscreen();
            if (promise && typeof promise.catch === 'function') {
                promise.catch((err) => {
                    console.log('Native fullscreen rejected, triggering iOS fallback.', err);
                    enterPseudoFullscreen(zone);
                });
            }
        } else if (zone.webkitRequestFullscreen) {
            zone.webkitRequestFullscreen();
            setTimeout(() => {
                if (!document.webkitFullscreenElement && !zone.classList.contains('pseudo-fullscreen')) {
                    enterPseudoFullscreen(zone);
                }
            }, 200);
        } else {
            enterPseudoFullscreen(zone);
        }
    } catch (err) {
        enterPseudoFullscreen(zone);
    }
}

function handleFullscreenChange() {
    const isNativeFS = !!(document.fullscreenElement || document.webkitFullscreenElement);
    syncStageModeUI();
    displaySetupDialog?.handleViewportChange();
    resetMouseIdleTimer();
    if (isNativeFS && !wasNativeFullscreen) {
        updateNowPlayingLive(true);
        focusControl(document.getElementById('btn-fullscreen'));
    } else if (!isNativeFS && wasNativeFullscreen) {
        if (!focusControl(fullscreenReturnFocus)) focusControl(document.getElementById('btn-fullscreen'));
        fullscreenReturnFocus = null;
    }
    wasNativeFullscreen = isNativeFS;
    window.dispatchEvent(new Event('resize'));
}

async function enableEcoMode() {
    if (isEcoMode) return;
    ecoReturnFocus = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : document.getElementById('btn-eco');
    isEcoMode = true;
    displaySetupDialog?.close({ restoreFocus: false });
    document.getElementById('eco-overlay').classList.remove('hidden');
    document.body.classList.add('eco-mode');
    syncEcoPlaybackUI();
    syncStageModeUI();
    resetMouseIdleTimer();
    if (!isVisualFullscreen()) {
        document.getElementById('visual-zone')?.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'auto' });
    }
    focusControl(document.getElementById('btn-eco-off'));

    try {
        if ('wakeLock' in navigator) {
            wakeLock = await navigator.wakeLock.request('screen');
            if (!isEcoMode) {
                await wakeLock.release();
                wakeLock = null;
                return;
            }
            console.log('[SYSTEM] Wake Lock aktiv. Bildschirm bleibt an.');
        }
    } catch (err) {
        wakeLock = null;
        console.warn('Wake Lock API blockiert. Pure Audio bleibt aktiv.');
    }
}

async function disableEcoMode() {
    if (!isEcoMode) return;
    isEcoMode = false;
    document.getElementById('eco-overlay').classList.add('hidden');
    document.body.classList.remove('eco-mode');
    syncStageModeUI();
    resetMouseIdleTimer();
    window.dispatchEvent(new Event('resize'));
    restoreFocus(ecoReturnFocus, document.getElementById('btn-eco'));
    ecoReturnFocus = null;

    const activeWakeLock = wakeLock;
    wakeLock = null;
    if (activeWakeLock) {
        try {
            await activeWakeLock.release();
        } catch (err) {
            console.warn('Wake Lock wurde bereits freigegeben.');
        }
    }
}

function requestPlay() {
    if (isTransitioning || isPlaying || playbackState === 'loading' || !getAudioContext()) return;
    resumeAudioContext().catch(e => console.log(e));
    if (!hasPlayableTrackData(trackData)) {
        if (playbackState === 'error' && currentTrackIndex >= 0) {
            selectAndPlayTrack(currentTrackIndex, activeSystem);
            return;
        }
        const tracks = trackRegistry[activeSystem] || [];
        const [firstVisibleTrack] = getVisibleTrackEntries();
        const targetIndex = firstVisibleTrack ? firstVisibleTrack.index : (tracks.length > 0 ? 0 : -1);
        if (targetIndex >= 0) selectAndPlayTrack(targetIndex, activeSystem);
    } else {
        resumePlayback();
    }
}

function requestPause() {
    if (isPlaying) stopPlayback();
}

function requestPlayPause() {
    if (isPlaying) requestPause();
    else requestPlay();
}

// Wechselt immer das Stück, auch wenn das aktuelle mehrere Subsongs hat.
function stepTrack(step) {
    if (isTransitioning || !getAudioContext()) return;
    resumeAudioContext().catch(e => console.log(e));
    const index = neighborTrackIndex(currentTrackIndex, trackRegistry[activeSystem]?.length || 0, step);
    if (index >= 0) selectAndPlayTrack(index, activeSystem);
}

function requestNextTrack() {
    stepTrack(1);
}

function requestPreviousTrack() {
    stepTrack(-1);
}

function stepSubsong(step) {
    if (isTransitioning || !getAudioContext()) return;
    const subsong = neighborSubsong(currentSubsongIndex, getSubsongCount(), step);
    if (subsong === null) return;
    resumeAudioContext().catch(e => console.log(e));
    changeSubsong(subsong);
    // SID schaltet ohne Neuladen um; aus der Pause heraus muss die Wiedergabe selbst anlaufen.
    if (isLoadedSidTrack() && !isPlaying) resumePlayback();
}

// =========================================================================
// SCENE-DJ: ein Schalter für Bedienleiste, Vollbild, Logo und Taste D
// =========================================================================
function hasSeenSceneDj() {
    try {
        return window.localStorage.getItem(SCENE_DJ_SEEN_KEY) === '1';
    } catch {
        return false;
    }
}

function syncSceneDjUI(active) {
    for (const button of document.querySelectorAll('[data-scene-dj-toggle]')) {
        button.setAttribute('aria-pressed', String(active));
        const verb = button.querySelector('.btn-verb');
        if (verb) verb.textContent = active ? 'STOP ' : 'START ';
    }
    if (!active) return;
    document.body.classList.remove('scene-dj-invite');
    try {
        window.localStorage.setItem(SCENE_DJ_SEEN_KEY, '1');
    } catch {
        // Ohne Speicher blinkt die Einladung beim nächsten Besuch einfach wieder.
    }
}

function toggleSceneDj() {
    if (!sceneDj) return;
    const activate = isEcoMode || !sceneDj.isSceneDjActive();
    if (isEcoMode) disableEcoMode();
    sceneDj.setSceneDjActive(activate);
    if (!activate) return;

    // Auf dem Handy kann die Bühne beim Tippen auf die Leiste weggescrollt sein.
    if (visualZone && !isVisualFullscreen() && visualZone.getBoundingClientRect().bottom < 120) {
        visualZone.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    if (playbackState === 'idle') requestPlay(); // eine Demo ohne Musik bliebe leer
}

// =========================================================================
// TEILBARE LINKS: Adresszeile, Boot-Screen und [ COPY LINK ]
// =========================================================================
function syncAddressBar() {
    const song = trackRegistry[activeSystem]?.[loadedTrackIndex];
    const hash = buildTrackHash({
        system: activeSystem,
        path: song?.path,
        song: song && currentSubsongIndex !== getDefaultSubsong() ? currentSubsongIndex : null
    });
    try {
        if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash);
    } catch {
        // Safari begrenzt schnelle Adresswechsel. Der nächste Titel aktualisiert sie wieder.
    }
    document.title = song ? `${currentTrackTitle} · Chiptunes Fantasy` : defaultDocumentTitle;
    syncCopyLinkButton();
}

function syncBootLink() {
    const element = document.getElementById('boot-link');
    if (!element) return;
    const link = parseTrackHash(window.location.hash);
    const track = trackRegistry[link?.system]?.[findLinkedTrack(trackRegistry[link?.system], link?.path)];
    element.textContent = track ? `LOAD "${bootFileName(track.path)}",8,1` : '';
    element.hidden = !track;
}

async function openTrackLink(link) {
    if (!link) return;
    // Ein laufender Maschinenwechsel nimmt keinen zweiten an: abwarten, statt den Link zu verlieren.
    while (isTransitioning) await new Promise(resolve => setTimeout(resolve, 50));
    if (link.system !== activeSystem) await setTheme(`theme-${link.system}`);
    if (link.system !== activeSystem || !link.path) return;

    const index = findLinkedTrack(trackRegistry[link.system], link.path);
    if (index < 0) {
        setPlaybackState(playbackState, 'LINKED TRACK NOT FOUND · SELECT FROM THE ARCHIVE');
        currentScrollerText = '+++ LINKED TRACK NOT FOUND +++ IT MAY HAVE MOVED +++ SEARCH THE ARCHIVE OR SELECT ANOTHER TRACK +++';
        return;
    }
    if (index === loadedTrackIndex && (link.song || getDefaultSubsong()) === currentSubsongIndex) return;
    selectAndPlayTrack(index, link.system, link.song ? { song: link.song - 1, fromLink: true } : {});
}

function syncCopyLinkButton(message = '') {
    const button = document.getElementById('btn-copy-link');
    if (!button) return;
    clearTimeout(copyLinkResetTimer);
    button.disabled = loadedTrackIndex < 0;
    button.textContent = `[ ${message || 'COPY LINK'} ]`;
    if (message) copyLinkResetTimer = setTimeout(syncCopyLinkButton, 2000);
}

async function shareTrackLink() {
    if (loadedTrackIndex < 0) return;
    const url = window.location.href;
    // Handys: Teilen-Menü des Systems. Desktop: Zwischenablage.
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
        try {
            await navigator.share({ title: document.title, url });
            return;
        } catch (err) {
            if (err?.name === 'AbortError') return;
        }
    }
    try {
        await navigator.clipboard.writeText(url);
        syncCopyLinkButton('LINK COPIED');
    } catch {
        syncCopyLinkButton('USE ADDRESS BAR');
    }
}

document.getElementById('btn-play').addEventListener('click', requestPlayPause);
document.getElementById('btn-next').addEventListener('click', requestNextTrack);
document.getElementById('btn-prev').addEventListener('click', requestPreviousTrack);
document.getElementById('btn-subsong-prev').addEventListener('click', () => stepSubsong(-1));
document.getElementById('btn-subsong-next').addEventListener('click', () => stepSubsong(1));
document.getElementById('btn-scene-dj').addEventListener('click', toggleSceneDj);
document.getElementById('btn-copy-link').addEventListener('click', shareTrackLink);

// iOS lässt den Ton teils erst nach einer Berührung zu oder unterbricht ihn (Anruf, Timer).
document.addEventListener('pointerdown', () => {
    if (hasBooted) resumeAudioContext().catch(() => {});
}, true);

const trackSearchInput = document.getElementById('track-search');
const clearTrackSearchButton = document.getElementById('btn-clear-track-search');

trackSearchInput.addEventListener('input', event => {
    trackSearchQuery = event.target.value;
    renderTracklist(activeSystem, { scrollToTop: true });
});

clearTrackSearchButton.addEventListener('click', () => {
    trackSearchQuery = '';
    trackSearchInput.value = '';
    renderTracklist(activeSystem, { scrollToTop: true, revealSelected: true });
    trackSearchInput.focus();
});

trackSearchInput.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        event.preventDefault();
        if (trackSearchQuery) clearTrackSearchButton.click();
        else trackSearchInput.blur();
    } else if (event.key === 'ArrowDown') {
        const firstResult = document.querySelector('#tracklist li[role="button"]');
        if (firstResult) {
            event.preventDefault();
            firstResult.focus();
        }
    }
});

document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (!document.getElementById('boot-screen').classList.contains('hidden')) return;
    event.preventDefault();
    trackSearchInput.focus();
});

function isTextEntryTarget(target) {
    return target instanceof HTMLElement && (
        target.isContentEditable ||
        /^(TEXTAREA|SELECT)$/.test(target.tagName) ||
        (target.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/i.test(target.type))
    );
}

// Leertaste = Play/Pause. Per Tastatur (Tab / Pfeil runter) angesteuerte Elemente
// behalten ihr natives Leertasten-Verhalten, per Maus fokussierte nicht.
let isKeyboardNavigating = false;
let isSpaceClaimed = false;
document.addEventListener('pointerdown', () => { isKeyboardNavigating = false; }, true);
document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'ArrowDown') isKeyboardNavigating = true;
    if (event.key !== ' ' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTextEntryTarget(event.target)) return;
    if (!document.getElementById('boot-screen').classList.contains('hidden')) return;
    if (isKeyboardNavigating && event.target.closest?.('button, [role="button"], input, a[href], summary')) return;

    event.preventDefault();
    event.stopPropagation();
    isSpaceClaimed = true;
    if (event.repeat) return;
    resetMouseIdleTimer();
    requestPlayPause();
}, true);
document.addEventListener('keyup', event => {
    if (event.key !== ' ' || !isSpaceClaimed) return;
    event.preventDefault(); // verhindert den nativen Button-Klick beim Loslassen
    isSpaceClaimed = false;
}, true);

document.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTextEntryTarget(event.target)) return;
    if (!document.getElementById('boot-screen').classList.contains('hidden')) return;

    const key = event.key.toLowerCase();
    if (key === 'escape' && isEcoMode) {
        event.preventDefault();
        disableEcoMode();
        return;
    }
    if (key === 'escape' && displaySetupDialog?.isOpen()) {
        event.preventDefault();
        displaySetupDialog.close();
        return;
    }
    if (key === 'escape' && visualZone?.classList.contains('pseudo-fullscreen')) {
        event.preventDefault();
        exitPseudoFullscreen(visualZone);
        return;
    }
    if (key === 'b' && displaySetupDialog?.isOpen()) {
        event.preventDefault();
        displaySetupDialog.toggleBypass();
        return;
    }
    if (!['f', 'm', 'l', 'a', 'c', 'n', 'p', 'd', ',', '.'].includes(key)) return;

    event.preventDefault();
    resetMouseIdleTimer();
    if (key === 'f') toggleFullscreen();
    else if (key === 'm') document.getElementById('btn-eco').click();
    else if (key === 'a') setRightPanelMode(rightPanelMode === 'museum' ? 'split' : 'museum');
    else if (key === 'n') requestNextTrack();
    else if (key === 'p') requestPreviousTrack();
    else if (key === ',') stepSubsong(-1);
    else if (key === '.') stepSubsong(1);
    else if (key === 'd') toggleSceneDj();
    else if (key === 'c') {
        if (!isEcoMode) displaySetupDialog?.toggle();
    } else {
        document.getElementById('btn-hud-toggle').click();
    }
});

const volumeSlider = document.getElementById('volume-slider');
volumeSlider.value = String(setMasterVolume(loadMasterVolume()));
volumeSlider.addEventListener('input', () => setMasterVolume(volumeSlider.value));
volumeSlider.addEventListener('change', () => saveMasterVolume(volumeSlider.value));

document.getElementById('btn-hud-info').addEventListener('click', (event) => {
    const legend = document.getElementById('hud-legend');
    legend.innerHTML = chipCheatSheets[activeSystem];
    const isHidden = legend.classList.toggle('hidden');
    event.currentTarget.setAttribute('aria-expanded', String(!isHidden));
});

document.getElementById('btn-hud-toggle').addEventListener('click', (event) => {
    const hud = document.getElementById('chip-hud');
    const body = document.getElementById('hud-body');
    const infoBtn = document.getElementById('btn-hud-info');
    const legend = document.getElementById('hud-legend');
    const willExpand = body.classList.contains('hidden');

    body.classList.toggle('hidden', !willExpand);
    infoBtn.classList.toggle('hidden', !willExpand);
    hud.classList.toggle('collapsed', !willExpand);
    visualZone?.classList.toggle('lab-mode-expanded', willExpand);
    event.currentTarget.innerText = willExpand ? '[ LAB MODE: ON ]' : '[ LAB MODE: OFF ]';
    event.currentTarget.setAttribute('aria-expanded', String(willExpand));

    if (!willExpand) {
        legend.classList.add('hidden');
        infoBtn.setAttribute('aria-expanded', 'false');
    }
});

document.getElementById('core-selector').addEventListener('change', async (e) => {
    if (isTransitioning) return;

    const targetSystem = activeSystem;
    const coreIndex = e.target.value;
    const coreConfig = workletRegistry[targetSystem]?.[coreIndex];
    if (!coreConfig) return;
    if (targetSystem === 'atari' && !compatibleAtariCoreEntries(workletRegistry.atari, trackData)
        .some(entry => entry.index === Number(coreIndex))) {
        renderCoreSelector('atari');
        updateLivingSiliconTitle();
        updateNowPlayingSystem();
        return;
    }

    const myToken = ++playRequestToken;
    stopPlayback();
    updateLivingSiliconTitle();
    updateNowPlayingSystem();
    setPlaybackState(hasPlayableTrackData(trackData) ? 'loading' : 'idle', 'RE-WIRING DSP PIPELINE');
    const hudContent = document.getElementById('hud-content');
    if (hudContent) hudContent.innerText = "RE-WIRING DSP...";

    try {
        await loadEmuCore(targetSystem, coreConfig, handleWorkletMessage);
        if (myToken !== playRequestToken || targetSystem !== activeSystem) return;
        if (targetSystem === 'atari') {
            activeAtariCoreIndex = Number(coreIndex);
            if (!isSndhTrack(trackData)) selectedYmCoreIndex = activeAtariCoreIndex;
        }

        if (targetSystem === 'amiga' && loadedAmigaSamples) {
            uploadAmigaSamples(getPaulaNode(), loadedAmigaSamples);
        } else if (targetSystem === 'c64') {
            applySidTemperature(displaySettings.getEffectiveEmu().sidTemperature);
        }

        if (hasPlayableTrackData(trackData)) {
            lastKnownFrame = 0;
            previousFrame = 0;
            playbackSessionId++;
            document.getElementById('time-current').innerText = '00:00';
            document.getElementById('progress-slider').value = 0;
            updateNowPlayingLive(true);
            startPlayback();
        } else {
            setPlaybackState('idle');
        }
    } catch (err) {
        if (myToken !== playRequestToken || targetSystem !== activeSystem) return;
        console.error('[CORE SWITCH]', err);
        setPlaybackState('error', 'DSP CORE RE-WIRE FAILED');
    }
});

document.getElementById('btn-eco').addEventListener('click', async () => {
    await resumeAudioContext();
    if (isEcoMode) {
        await disableEcoMode();
    } else {
        await enableEcoMode();
    }
});

document.getElementById('btn-eco-off').addEventListener('click', async () => {
    await disableEcoMode();
});

document.getElementById('btn-fullscreen').addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);