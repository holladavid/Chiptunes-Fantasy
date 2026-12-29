// === js/app/shortcuts.js ===
// Alle Tastenkürzel an einer Stelle. In Textfeldern und vor dem Start bleiben sie stumm.

import { byId, isTextEntryTarget } from './dom.js';
import { toggleLabPanel } from './lab-panel.js';
import { toggleMuseumExpanded } from './museum-panel.js';
import { resetMouseIdleTimer } from './overlays.js';
import { state, ui } from './state.js';
import { closeTopmostLayer, toggleEcoMode, toggleFullscreen, toggleSceneDj } from './stage.js';
import { requestPlayPause, stepSubsong, stepTrack } from './track-loader.js';
import { focusTrackSearch } from './tracklist-panel.js';

const SHORTCUTS = {
    n: () => stepTrack(1),
    p: () => stepTrack(-1),
    '.': () => stepSubsong(1),
    ',': () => stepSubsong(-1),
    d: toggleSceneDj,
    f: toggleFullscreen,
    m: toggleEcoMode,
    l: toggleLabPanel,
    a: toggleMuseumExpanded,
    c: () => { if (!state.isEcoMode) ui.displaySetup.toggle(); },
    '/': focusTrackSearch
};

const isIgnored = event => event.ctrlKey || event.metaKey || event.altKey
    || isTextEntryTarget(event.target) || !byId('boot-screen').classList.contains('hidden');

function handleShortcut(event) {
    if (event.repeat || isIgnored(event)) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
        if (closeTopmostLayer()) event.preventDefault();
        return;
    }
    if (key === 'b' && ui.displaySetup?.isOpen()) {
        event.preventDefault();
        ui.displaySetup.toggleBypass();
        return;
    }
    if (!Object.hasOwn(SHORTCUTS, key)) return;
    event.preventDefault();
    resetMouseIdleTimer();
    SHORTCUTS[key]();
}

// Leertaste = Play/Pause. Per Tastatur (Tab / Pfeil runter) angesteuerte Elemente
// behalten ihr natives Leertasten-Verhalten, per Maus fokussierte nicht.
let isKeyboardNavigating = false;
let isSpaceClaimed = false;

function claimSpace(event) {
    if (event.key === 'Tab' || event.key === 'ArrowDown') isKeyboardNavigating = true;
    if (event.key !== ' ' || isIgnored(event)) return;
    if (isKeyboardNavigating && event.target.closest?.('button, [role="button"], input, a[href], summary')) return;

    event.preventDefault();
    event.stopPropagation();
    isSpaceClaimed = true;
    if (event.repeat) return;
    resetMouseIdleTimer();
    requestPlayPause();
}

export function initShortcuts() {
    document.addEventListener('keydown', handleShortcut);
    document.addEventListener('pointerdown', () => { isKeyboardNavigating = false; }, true);
    document.addEventListener('keydown', claimSpace, true);
    document.addEventListener('keyup', event => {
        if (event.key !== ' ' || !isSpaceClaimed) return;
        event.preventDefault(); // verhindert den nativen Button-Klick beim Loslassen
        isSpaceClaimed = false;
    }, true);
}
