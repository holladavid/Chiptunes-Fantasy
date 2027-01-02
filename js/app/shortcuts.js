// === js/app/shortcuts.js ===
// Alle Tastenkürzel an einer Stelle. In Textfeldern und vor dem Start bleiben sie stumm.

import { closeChipZoom, isChipZoomed, toggleChipZoom } from './chip-zoom.js';
import { byId, isTextEntryTarget } from './dom.js';
import { toggleLabPanel } from './lab-panel.js';
import { toggleFullscreen } from './fullscreen.js';
import { isMuseumOpen, stepExhibit, toggleMuseum, toggleView } from './museum.js';
import { toggleMuseumExpanded } from './museum-panel.js';
import { resetMouseIdleTimer } from './overlays.js';
import { state, ui } from './state.js';
import { toggleEdition, toggleSolo } from './stage-labels.js';
import { closeTopmostLayer, toggleEcoMode, toggleSceneDj } from './stage.js';
import { requestPlayPause, stepSubsong, stepTrack } from './track-loader.js';
import { focusTrackSearch } from './tracklist-panel.js';

// Im Museum gibt es weder Bibliothek noch Archiv und keine Show. Was sie bedient, bleibt dort stumm.
const outside = (action) => () => { if (!isMuseumOpen()) action(); };

const hasStage = () => byId('visual-zone').getClientRects().length > 0; // nicht in der Halle des Museums

const SHORTCUTS = {
    n: () => stepTrack(1),
    p: () => stepTrack(-1),
    '.': () => stepSubsong(1),
    ',': () => stepSubsong(-1),
    d: toggleSceneDj,
    e: toggleMuseum,
    s: outside(toggleSolo),
    x: () => (isMuseumOpen() ? toggleView() : toggleEdition()),
    f: toggleFullscreen,
    m: toggleEcoMode,
    l: outside(toggleLabPanel),
    a: outside(toggleMuseumExpanded),
    z: toggleChipZoom,
    c: () => { if (!state.isEcoMode && hasStage()) ui.displaySetup.toggle(); },
    '/': outside(focusTrackSearch)
};

const EXHIBIT_STEPS = { arrowleft: -1, arrowright: 1 };

// Diese Tasten bedienen auch die Großansicht des Chips. Alle anderen schließen sie zuerst,
// denn was sie öffnen, läge sonst unsichtbar dahinter.
const CHIP_ZOOM_KEYS = new Set(['n', 'p', '.', ',', 'z']);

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
    // Auf dem Schieber und den Reglern gehören die Pfeiltasten dem Regler.
    if (Object.hasOwn(EXHIBIT_STEPS, key) && event.target.type !== 'range' && stepExhibit(EXHIBIT_STEPS[key])) {
        event.preventDefault();
        return;
    }
    if (!Object.hasOwn(SHORTCUTS, key)) return;
    event.preventDefault();
    resetMouseIdleTimer();
    if (isChipZoomed() && !CHIP_ZOOM_KEYS.has(key)) closeChipZoom();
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
