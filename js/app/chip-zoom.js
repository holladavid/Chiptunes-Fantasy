// === js/app/chip-zoom.js ===
// Großansicht: zeigt Living Silicon in einem modalen <dialog> über dem ganzen Fenster. Der Container
// zieht dafür um, statt kopiert zu werden; so laufen Anzeige und Maschinenwechsel unverändert weiter.

import { byId, restoreFocus } from './dom.js';
import { state } from './state.js';

const dialog = byId('chip-zoom');
const container = byId('living-silicon-container');
const placeholder = document.createElement('div'); // hält den Platz frei, damit die Seite nicht verrutscht

let returnFocus = null;

export const isChipZoomed = () => dialog.open;

function openChipZoom() {
    if (state.isEcoMode) return; // ohne Grafik stünde der Chip still
    returnFocus = document.activeElement;
    placeholder.style.height = `${container.offsetHeight}px`;
    container.replaceWith(placeholder);
    dialog.append(container);
    dialog.showModal();
}

function putContainerBack() {
    if (!placeholder.isConnected) return;
    placeholder.replaceWith(container);
    restoreFocus(returnFocus, container.querySelector('.silicon-zoom-btn'));
    returnFocus = null;
}

export function closeChipZoom() {
    dialog.close();
    putContainerBack();
}

export function toggleChipZoom() {
    if (isChipZoomed()) closeChipZoom();
    else openChipZoom();
}

export function initChipZoom() {
    container.addEventListener('click', event => {
        if (event.target.closest('.silicon-chassis')) toggleChipZoom();
    });
    byId('btn-chip-zoom-close').addEventListener('click', closeChipZoom);
    dialog.addEventListener('close', putContainerBack); // die Zurück-Geste auf Android schließt selbst
}
