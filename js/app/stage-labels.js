// === js/app/stage-labels.js ===
// Schilder auf der Bühne: wie im Museum steht an jedem laufenden Effekt sein Name und ob der
// Originalrechner ihn gekonnt hätte. Ein Klick öffnet den Text dazu. Jede Ebene hat ihr eigenes Schild.
// Steht ein Effekt allein, hängen daneben die Tasten für den Rundgang und der Weg zurück zur Show. Der
// Schalter EXACT tauscht die Fassung, solange es für die Maschine eine zweite gibt.

import { describeEffect, stepEffect } from './effect-guide.js';
import { byId, focusControl } from './dom.js';
import { openMuseumEffect, setStageEdition, setStageLineup, setStageSolo } from './museum-panel.js';
import { backToShow, leaveFullscreen, setEdition, showSolo } from './stage.js';
import { state } from './state.js';

const labels = [...byId('stage-labels').querySelectorAll('[data-layer]')]; // von hinten nach vorn
const soloControls = [...byId('stage-labels').querySelectorAll('[data-solo-control]')];
const editionButton = byId('btn-edition');
let isDemoOn = false;
let solo = null;
let edition = 'fantasy';
let hasExact = false;

function write(label, name) {
    label.dataset.effect = name || '';
    const effect = name ? describeEffect(name, state.activeSystem, edition) : null;
    label.hidden = !effect;
    if (!effect) return;
    label.dataset.verdict = effect.verdict;
    label.querySelector('.effect-verdict').textContent = effect.badge;
    label.querySelector('.effect-title').textContent = effect.title;
}

// Kommt mehrmals je Sekunde aus der Bildschleife und fasst das DOM nur an, wenn sich etwas ändert.
// lineup: { background, floor, foreground } mit Namen oder null; ohne Demo ganz null
export function showLineup(lineup) {
    let hasChanged = isDemoOn !== Boolean(lineup);
    for (const label of labels) {
        const name = lineup?.[label.dataset.layer] || '';
        if (label.dataset.effect === name) continue;
        write(label, name);
        hasChanged = true;
    }
    if (!hasChanged) return;
    isDemoOn = Boolean(lineup);
    editionButton.hidden = !(isDemoOn && hasExact);
    setStageLineup(isDemoOn ? labels.map((label) => label.dataset.effect).filter(Boolean) : null);
}

export function syncSoloUI(name) {
    solo = name;
    const hadFocus = soloControls.includes(document.activeElement);
    for (const control of soloControls) control.hidden = !solo;
    if (!solo && hadFocus) focusControl(labels.find((label) => !label.hidden));
    setStageSolo(solo);
}

export function syncEditionUI(nextEdition, isAvailable) {
    edition = nextEdition;
    hasExact = isAvailable;
    const isExact = edition === 'exact';
    editionButton.hidden = !(isDemoOn && hasExact);
    editionButton.setAttribute('aria-pressed', String(isExact));
    editionButton.querySelector('.edition-state').textContent = isExact ? 'ON' : 'OFF';
    for (const label of labels) write(label, label.dataset.effect);
    setStageEdition(edition, hasExact);
}

// Taste X: derselbe Effekt in der anderen Fassung
export function toggleEdition() {
    if (hasExact) setEdition(edition === 'exact' ? 'fantasy' : 'exact');
}

// Taste S: hält den vordersten Effekt fest oder kehrt zur Show zurück.
export function toggleSolo() {
    const front = labels.filter((label) => label.dataset.effect).pop();
    if (solo) backToShow();
    else if (front) showSolo(front.dataset.effect);
}

async function openText(event) {
    const { effect } = event.currentTarget.dataset;
    await leaveFullscreen();
    openMuseumEffect(effect);
}

const walk = (step) => showSolo(stepEffect(solo, state.activeSystem, step));

export function initStageLabels() {
    for (const label of labels) label.addEventListener('click', openText);
    byId('btn-solo-prev').addEventListener('click', () => walk(-1));
    byId('btn-solo-next').addEventListener('click', () => walk(1));
    byId('btn-solo-end').addEventListener('click', backToShow);
    editionButton.addEventListener('click', toggleEdition);
}
