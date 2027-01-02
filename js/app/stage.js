// === js/app/stage.js ===
// Die Bühne: Pure Audio, der Scene-DJ und was Escape der Reihe nach schließt.

import { closeChipZoom, isChipZoomed } from './chip-zoom.js';
import { byId, focusControl, isVisualFullscreen, restoreFocus } from './dom.js';
import { closePseudoFullscreen, initFullscreen } from './fullscreen.js';
import { isMuseumOpen, leaveMuseum } from './museum.js';
import { resetMouseIdleTimer } from './overlays.js';
import { syncStageModeUI } from './playback-view.js';
import { state, ui } from './state.js';
import { switchSystem } from './system-switch.js';
import { requestPlay } from './track-loader.js';
import { keepAwake, letSleep } from './wake-lock.js';

const SCENE_DJ_SEEN_KEY = 'chiptunes-fantasy.scene-dj-seen.v1';

const visualZone = byId('visual-zone');

let ecoReturnFocus = null;

// --- Pure Audio: Grafik aus, Bildschirm bleibt an ---

function enableEcoMode() {
    if (state.isEcoMode) return;
    if (isMuseumOpen()) leaveMuseum();
    ecoReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : byId('btn-eco');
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

    keepAwake('pure-audio');
}

function disableEcoMode() {
    if (!state.isEcoMode) return;
    state.isEcoMode = false;
    document.getElementById('eco-overlay').classList.add('hidden');
    document.body.classList.remove('eco-mode');
    syncStageModeUI();
    resetMouseIdleTimer();
    window.dispatchEvent(new Event('resize'));
    restoreFocus(ecoReturnFocus, document.getElementById('btn-eco'));
    ecoReturnFocus = null;

    letSleep('pure-audio');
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
    const wasInMuseum = isMuseumOpen();
    if (wasInMuseum) leaveMuseum(); // aus dem Museum führt START DEMO immer in die Show
    if (!wasInMuseum && !state.isEcoMode && ui.sceneDj.isSceneDjActive()) {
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
    else if (closePseudoFullscreen()) return true;
    else if (isMuseumOpen()) leaveMuseum({ isStepwise: true });
    else return false;
    return true;
}

export function initStage() {
    document.body.classList.toggle('scene-dj-invite', !hasSeenSceneDj());
    byId('btn-scene-dj').addEventListener('click', toggleSceneDj);
    byId('btn-eco').addEventListener('click', toggleEcoMode);
    byId('btn-eco-off').addEventListener('click', disableEcoMode);
    initFullscreen();
}
