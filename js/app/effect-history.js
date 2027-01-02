// === js/app/effect-history.js ===
// Zeichnet die Geschichte einer Technik: eine Zeitleiste, in der jede Angabe sagt, wie sicher sie ist, und
// auf ihre Quellen verweist. Die Texte stehen in js/content/histories.js.

import { effects } from '../content/effects.js';
import { histories, sources } from '../content/histories.js';
import { techniques } from '../content/techniques.js';
import { escapeHtml } from './dom.js';

export const CERTAINTIES = {
    proven: { badge: 'BELEGT', legend: 'steht in einer Quelle von damals, kommt von den Beteiligten oder in mehreren Quellen gleich vor' },
    told: { badge: 'ÜBERLIEFERT', legend: 'steht nur an einer Stelle oder ist eine spätere Erinnerung' },
    open: { badge: 'UNKLAR', legend: 'nichts gefunden, oder die Quellen passen nicht zusammen' }
};

export const getHistoryTitle = (id) => techniques[id]?.name || effects[id].title;

// Was zu diesem Effekt erzählt werden kann: über ihn selbst oder über seine Techniken
export const getHistoriesOf = ({ name, techniques: shown }) => [name, ...shown].filter((id) => histories[id]);

function renderSources(ids) {
    if (ids.length === 0) return '';
    const links = ids.map((id) => `<a href="${escapeHtml(sources[id].url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(sources[id].title)}</a>`);
    return `<p class="effect-sources">${ids.length > 1 ? 'Quellen' : 'Quelle'}: ${links.join(' · ')}</p>`;
}

const renderEntry = ({ when, certainty, text, sources: ids }) => `<li>
        <p class="effect-legend" data-certainty="${certainty}"><i class="effect-led" aria-hidden="true"></i><strong>${escapeHtml(when)}</strong> ${CERTAINTIES[certainty].badge}</p>
        <p>${escapeHtml(text)}</p>
        ${renderSources(ids)}
    </li>`;

export function renderHistory(id) {
    const { lead, entries } = histories[id];
    const title = getHistoryTitle(id);
    const legend = Object.values(CERTAINTIES).map(({ badge, legend: meaning }) => `<strong>${badge}</strong> ${meaning}`);
    return `<section class="terminal-card museum-story-card effect-history" data-history="${id}" aria-label="Geschichte: ${escapeHtml(title)}">
            <h3>[ HISTORY: ${escapeHtml(title.toUpperCase())} ]</h3>
            <p>${escapeHtml(lead)}</p>
            <ol class="effect-timeline">${entries.map(renderEntry).join('')}</ol>
            <p class="effect-note">${legend.join('. ')}.</p>
        </section>`;
}
