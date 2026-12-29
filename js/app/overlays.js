// === js/app/overlays.js ===
// Blendet die Bedienelemente über der Bühne nach drei Sekunden Ruhe aus und holt sie bei
// Bewegung, Berührung oder Fokus zurück. Der Mauszeiger verschwindet nur im Vollbild.

import { byId, isVisualFullscreen } from './dom.js';
import { ui } from './state.js';

const IDLE_MILLISECONDS = 3000;

let mouseIdleTimer = null;
let overlayWakeTimer = null;
const visualZone = byId('visual-zone');

function clearOverlayWakeGuard(delay = 80) {
    clearTimeout(overlayWakeTimer);
    if (!visualZone) return;
    overlayWakeTimer = setTimeout(() => {
        visualZone.classList.remove('overlays-waking');
    }, delay);
}

export function resetMouseIdleTimer() {
    if (!visualZone) return;

    // Aktiv-Zustand: Klassen sofort entfernen
    visualZone.classList.remove('user-inactive');
    visualZone.classList.remove('no-cursor');
    clearTimeout(mouseIdleTimer);

    // Inaktivitäts-Timer starten
    mouseIdleTimer = setTimeout(() => {
        if (ui.displaySetup?.isOpen()) return;
        // Overlays faden nach Inaktivität aus (aufgeklapptes #chip-hud bleibt per CSS sichtbar)
        visualZone.classList.add('user-inactive');

        // Der Mauszeiger verschwindet NUR im echten/pseudo Vollbild
        if (isVisualFullscreen()) {
            visualZone.classList.add('no-cursor');
        }
    }, IDLE_MILLISECONDS);
}

export function initOverlays() {
    if (!visualZone) return;
    const isWaking = () => visualZone.classList.contains('overlays-waking');
    const endWaking = () => {
        if (isWaking()) clearOverlayWakeGuard(80);
    };

    visualZone.addEventListener('mousemove', resetMouseIdleTimer);
    visualZone.addEventListener('mousedown', resetMouseIdleTimer);
    // Die erste Berührung weckt nur auf; sie soll nicht schon einen Schalter treffen.
    visualZone.addEventListener('touchstart', () => {
        if (visualZone.classList.contains('user-inactive')) {
            visualZone.classList.add('overlays-waking');
            clearOverlayWakeGuard(450);
        }
        resetMouseIdleTimer();
    }, { passive: true });
    visualZone.addEventListener('touchend', endWaking, { passive: true });
    visualZone.addEventListener('touchcancel', endWaking, { passive: true });
    visualZone.addEventListener('touchmove', resetMouseIdleTimer, { passive: true });
    visualZone.addEventListener('keydown', resetMouseIdleTimer);
    visualZone.addEventListener('focusin', resetMouseIdleTimer);
}
