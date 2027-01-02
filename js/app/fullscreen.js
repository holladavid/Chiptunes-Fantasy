// === js/app/fullscreen.js ===
// Vollbild der Bühne, echt oder als Ersatz für das iPhone. Dort füllt die Bühne dann das Fenster.

import { byId, focusControl, isVisualFullscreen, restoreFocus } from './dom.js';
import { resetMouseIdleTimer } from './overlays.js';
import { syncStageModeUI, updateNowPlayingLive } from './playback-view.js';
import { ui } from './state.js';

const visualZone = byId('visual-zone');
const fullscreenButton = byId('btn-fullscreen');

let fullscreenReturnFocus = null;
let wasNativeFullscreen = false;

const isPseudoFullscreen = () => visualZone.classList.contains('pseudo-fullscreen');
const announceResize = () => window.dispatchEvent(new Event('resize'));

function syncStageMode() {
    syncStageModeUI();
    ui.displaySetup?.handleViewportChange();
    resetMouseIdleTimer();
}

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
    if (visualZone.getClientRects().length === 0) return; // in der Halle des Museums gibt es keine Bühne

    fullscreenReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : fullscreenButton;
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

// true, wenn es offen war
export function closePseudoFullscreen() {
    if (!isPseudoFullscreen()) return false;
    exitPseudoFullscreen();
    return true;
}

export function initFullscreen() {
    fullscreenButton.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
}
