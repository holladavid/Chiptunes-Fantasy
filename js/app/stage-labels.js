// === js/app/stage-labels.js ===
// Schilder auf der Bühne: wie im Museum steht an jedem laufenden Effekt sein Name und ob der
// Originalrechner ihn gekonnt hätte. Ein Klick öffnet den Text dazu. Jede Ebene hat ihr eigenes Schild.

import { describeEffect } from './effect-guide.js';
import { byId } from './dom.js';
import { setStageLineup } from './museum-panel.js';
import { state } from './state.js';

const labels = [...byId('stage-labels').querySelectorAll('[data-layer]')];
let isDemoOn = false;

function write(label, name) {
    label.dataset.effect = name || '';
    const effect = name ? describeEffect(name, state.activeSystem) : null;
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
    setStageLineup(isDemoOn ? labels.map((label) => label.dataset.effect).filter(Boolean) : null);
}

export function initStageLabels({ onOpen }) {
    for (const label of labels) label.addEventListener('click', () => onOpen(label.dataset.effect));
}
