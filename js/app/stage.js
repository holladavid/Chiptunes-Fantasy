// === js/app/stage.js ===
// Die Bühne: Vollbild (echt oder als iOS-Ersatz), Pure Audio und der Scene-DJ.

import { closeChipZoom, isChipZoomed } from './chip-zoom.js';
import { byId, focusControl, isVisualFullscreen, restoreFocus } from './dom.js';
import { resetMouseIdleTimer } from './overlays.js';
import { syncStageModeUI, updateNowPlayingLive } from './playback-view.js';
import { state, ui } from './state.js';
import { switchSystem } from './system-switch.js';
import { requestPlay } from './track-loader.js';

const SCENE_DJ_SEEN_KEY = 'chiptunes-fantasy.scene-dj-seen.v1';

const visualZone = byId('visual-zone');
const fullscreenButton = byId('btn-fullscreen');

let fullscreenReturnFocus = null;
let wasNativeFullscreen = false;
let ecoReturnFocus = null;
let wakeLock = null;

const isPseudoFullscreen = () => visualZone.classList.contains('pseudo-fullscreen');
const announceResize = () => window.dispatchEvent(new Event('resize'));

function rememberFocus(fallback) {
    return document.activeElement instanceof HTMLElement ? document.activeElement : fallback;
}

function syncStageMode() {
    syncStageModeUI();
    ui.displaySetup?.handleViewportChange();
    resetMouseIdleTimer();
}

// --- Vollbild ---

function enterPseudoFullscreen() {
    if (isPseudoFullscreen()) return;
    visualZone.classList.add('pseudo-fullscreen');
    document.body.style.overflow = 'hidden';
    document.body.appendChild(visualZone);
    syncStageMode();
    focusControl(fullscreenButton);
    setTimeout(announceResize, 50);
}

function exitPseudoFullscreen() {
    visualZone.classList.remove('pseudo-fullscreen');
    document.body.style.overflow = '';
    byId('demo-container').insertBefore(visualZone, byId('playback-bar'));
    syncStageMode();
    restoreFocus(fullscreenReturnFocus, fullscreenButton);
    fullscreenReturnFocus = null;
    setTimeout(announceResize, 50);
}

export function toggleFullscreen() {
    if (isVisualFullscreen()) {
        leaveFullscreen();
        return;
    }

    fullscreenReturnFocus = rememberFocus(fullscreenButton);
    if (visualZone.requestFullscreen) {
        Promise.resolve(visualZone.requestFullscreen()).catch(err => {
            console.log('Native fullscreen rejected, triggering iOS fallback.', err);
            enterPseudoFullscreen();
        });
    } else if (visualZone.webkitRequestFullscreen) {
        visualZone.webkitRequestFullscreen();
        setTimeout(() => {
            if (!document.webkitFullscreenElement) enterPseudoFullscreen();
        }, 200);
    } else {
        enterPseudoFullscreen();
    }
}

// Auf dem Handy wird das Vollbild erst nach einem Moment verlassen; wer danach scrollen will, wartet darauf.
export async function leaveFullscreen() {
    if (isPseudoFullscreen()) exitPseudoFullscreen();
    else if (isVisualFullscreen()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
}

function handleFullscreenChange() {
    const isNative = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    syncStageMode();
    if (isNative && !wasNativeFullscreen) {
        updateNowPlayingLive(true);
        focusControl(fullscreenButton);
    } else if (!isNative && wasNativeFullscreen) {
        if (!focusControl(fullscreenReturnFocus)) focusControl(fullscreenButton);
        fullscreenReturnFocus = null;
    }
    wasNativeFullscreen = isNative;
    announceResize();
}

// --- Pure Audio: Grafik aus, Bildschirm bleibt an ---

// Der Browser gibt die Sperre frei, sobald der Tab in den Hintergrund geht. Beim Zurückkommen
// wird sie deshalb neu angefordert (visibilitychange).
async function keepScreenAwake() {
    if (!state.isEcoMode || wakeLock || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    try {
        const lock = await navigator.wakeLock.request('screen');
        if (!state.isEcoMode || wakeLock) {
            await lock.release();
            return;
        }
        wakeLock = lock;
        lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    } catch {
        console.warn('Wake Lock API blockiert. Pure Audio bleibt aktiv.');
    }
}

function enableEcoMode() {
    if (state.isEcoMode) return;
    ecoReturnFocus = rememberFocus(byId('btn-eco'));
    state.isEcoMode = true;
    ui.displaySetup?.close({ restoreFocus: false });
    document.getElementById('eco-overlay').classList.remove('hidden');
    document.body.classList.add('eco-mode');
    syncStageModeUI();
    resetMouseIdleTimer();
    if (!isVisualFullscreen()) {
        visualZone.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'auto' });
    }
    focusControl(document.getElementById('btn-eco-off'));

    keepScreenAwake();
}

function disableEcoMode() {
    if (!state.isEcoMode) return;
    state.isEcoMode = false;
    document.getElementById('eco-overlay').classList.add('hidden');
    document.body.classList.remove('eco-mode');
    syncStageModeUI();
    resetMouseIdleTimer();
    announceResize();
    restoreFocus(ecoReturnFocus, document.getElementById('btn-eco'));
    ecoReturnFocus = null;

    wakeLock?.release().catch(() => {});
    wakeLock = null;
}

export function toggleEcoMode() {
    if (state.isEcoMode) disableEcoMode();
    else enableEcoMode();
}

// --- Scene-DJ: ein Schalter für Bedienleiste, Vollbild, Logo und Taste D ---

function hasSeenSceneDj() {
    try {
        return window.localStorage.getItem(SCENE_DJ_SEEN_KEY) === '1';
    } catch {
        return false;
    }
}

export function syncSceneDjUI(active) {
    for (const button of document.querySelectorAll('[data-scene-dj-toggle]')) {
        button.setAttribute('aria-pressed', String(active));
        const verb = button.querySelector('.btn-verb');
        if (verb) verb.textContent = active ? 'STOP ' : 'START ';
    }
    ui.displaySetup?.sync();
    if (!active) return;
    document.body.classList.remove('scene-dj-invite');
    try {
        window.localStorage.setItem(SCENE_DJ_SEEN_KEY, '1');
    } catch {
        // Ohne Speicher blinkt die Einladung beim nächsten Besuch einfach wieder.
    }
}

// Auf dem Handy kann die Bühne beim Tippen weggescrollt sein.
function revealStage() {
    if (isVisualFullscreen() || visualZone.getBoundingClientRect().bottom >= 120) return;
    visualZone.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function startSceneDj() {
    if (state.isEcoMode) disableEcoMode();
    ui.sceneDj.setSceneDjActive(true);
    revealStage();
}

export function toggleSceneDj() {
    if (!ui.sceneDj) return;
    if (!state.isEcoMode && ui.sceneDj.isSceneDjActive()) {
        ui.sceneDj.setSceneDjActive(false);
        return;
    }
    // Auch wenn im Museum gerade EXACT gewählt ist: START DEMO zeigt die Show.
    if (!ui.sceneDj.isSceneDjActive()) setEdition('fantasy');
    startSceneDj();
    if (state.playbackState === 'idle') requestPlay(); // eine Demo ohne Musik bliebe leer
}

// --- Solo: ein Effekt allein, das Exponat auf der Bühne ---

export async function showSolo(name, system = state.activeSystem) {
    if (!ui.sceneDj) return;
    if (system !== state.activeSystem) await switchSystem(system);
    if (system !== state.activeSystem) return; // ein anderer Wechsel war schneller
    startSceneDj();
    ui.sceneDj.setSolo(name);
    requestPlay(); // ohne Musik bliebe die Bühne dunkel
}

export const backToShow = () => ui.sceneDj?.setSolo(null);

// „exact“ oder „fantasy“. Gilt, bis die Demo endet; die nächste beginnt wieder mit der gewohnten Show.
export const setEdition = (edition) => ui.sceneDj?.setEdition(edition);

// Escape schließt der Reihe nach Großansicht, Pure Audio, Setup und Ersatz-Vollbild; true, wenn etwas offen war.
export function closeTopmostLayer() {
    if (isChipZoomed()) closeChipZoom();
    else if (state.isEcoMode) disableEcoMode();
    else if (ui.displaySetup?.isOpen()) ui.displaySetup.close();
    else if (isPseudoFullscreen()) exitPseudoFullscreen();
    else return false;
    return true;
}

export function initStage() {
    document.body.classList.toggle('scene-dj-invite', !hasSeenSceneDj());
    byId('btn-scene-dj').addEventListener('click', toggleSceneDj);
    byId('btn-eco').addEventListener('click', toggleEcoMode);
    byId('btn-eco-off').addEventListener('click', disableEcoMode);
    fullscreenButton.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', keepScreenAwake);
}
