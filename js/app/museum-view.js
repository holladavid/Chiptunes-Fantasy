// === js/app/museum-view.js ===
// Baut die Seiten des Museums: die Halle mit zwölf Monitoren und die Tafel neben einem Exponat. Reine
// Funktionen; was wann geschieht, entscheidet museum.js.

import { exhibits, neighborExhibit } from '../content/exhibits.js';
import { histories } from '../content/histories.js';
import { techniques } from '../content/techniques.js';
import { dseRegistry } from '../visuals/dse/registry.js';
import { buildMuseumHash } from '../ui/track-link.js';
import { escapeHtml } from './dom.js';
import { CERTAINTIES, getHistoryTitle, renderHistory } from './effect-history.js';

export const MACHINES = { c64: 'C64', amiga: 'AMIGA', atari: 'ATARI ST' };

// Was links und rechts vom Schieber steht
export const SIDES = {
    compare: ['CHIPTUNES FANTASY', 'EXACT'],
    xray: ['EXACT', 'X-RAY: MEMORY']
};

export const getExhibitTitle = ({ story }) => getHistoryTitle(story);
const upper = (exhibit) => escapeHtml(getExhibitTitle(exhibit).toUpperCase());
const numberOf = (exhibit) => String(exhibits.indexOf(exhibit) + 1).padStart(2, '0');
const certaintyOf = ({ story }) => histories[story].entries[0].certainty;
const linkTo = (exhibit) => buildMuseumHash(exhibit?.id);

// --- Halle ---

// Ein Link und keine Taste: So lässt sich ein Exponat auch in einem neuen Fenster öffnen.
function renderMonitor(exhibit) {
    return `<li><a class="monitor" href="${linkTo(exhibit)}" data-exhibit="${exhibit.id}" data-machine="${exhibit.system}">
            <span class="monitor-year" data-certainty="${certaintyOf(exhibit)}"><i class="effect-led" aria-hidden="true"></i>${exhibit.year}</span>
            <span class="monitor-screen"><canvas aria-hidden="true"></canvas></span>
            <span class="monitor-plate">
                <strong>${upper(exhibit)}</strong>
                <span>${escapeHtml(exhibit.hook)}</span>
                <small>${MACHINES[exhibit.system]}</small>
            </span>
        </a></li>`;
}

export function renderHall(minutes) {
    const count = dseRegistry.filter(({ metadata }) => Object.keys(metadata.hardware).length > 0 && metadata.lifecycle !== 'permanent').length;
    return `<header class="hall-head">
            <div>
                <h2 tabindex="-1">THE DEMO MUSEUM</h2>
                <p>Zwölf Tricks, mit denen Programmierer mehr aus ihren Rechnern holten, als eigentlich drin war. Jeder läuft hier wirklich, zur Musik, die gerade spielt. Und zu jedem lässt sich in den Speicher schauen.</p>
            </div>
            <div class="hall-actions">
                <button type="button" class="museum-jump-btn is-primary" data-museum-action="tour">[ GUIDED TOUR · ${minutes} MIN ]</button>
                <button type="button" class="museum-jump-btn" data-museum-action="effects">[ ALL ${count} EFFECTS ]</button>
                <button type="button" class="museum-jump-btn" data-museum-action="leave">[ EXIT ]</button>
            </div>
        </header>
        <ol class="hall-wall" aria-label="Exponate, geordnet nach ihrer ältesten Spur">${exhibits.map(renderMonitor).join('')}</ol>
        <p class="hall-note">Die Jahreszahl nennt die älteste Spur, die wir gefunden haben.
            ${Object.entries(CERTAINTIES).filter(([certainty]) => certainty !== 'open').map(([certainty, { badge }]) => `<span data-certainty="${certainty}"><i class="effect-led" aria-hidden="true"></i>${badge}</span>`).join(' ')}</p>`;
}

// --- Exponat ---

const renderStep = (exhibit, sign, label) => `<a class="museum-jump-btn" href="${linkTo(exhibit)}" aria-label="${label}: ${escapeHtml(getExhibitTitle(exhibit))}" title="${label}">[ ${sign} ]</a>`;

const renderPart = (part, heading, text, extra = '') => `<section class="room-part" data-part="${part}"><h3>${heading}</h3><p>${escapeHtml(text)}</p>${extra}</section>`;

// Dieselbe Erklärung wie im Reiter EFFECTS. Bei einer einzelnen Demo steht der Trick in ihrer Geschichte.
function renderTechnique({ story }) {
    return techniques[story] ? renderPart('technique', 'DER TRICK', techniques[story].text) : '';
}

export function renderRoom(exhibit, { mode, isTouring }) {
    const next = neighborExhibit(exhibit.id, 1);
    const view = (value, label) => `<button type="button" class="museum-jump-btn effect-edition" data-museum-view="${value}" aria-pressed="${mode === value}">[ ${label} ]</button>`;
    return `<nav class="room-nav" aria-label="Museum">
            <a class="museum-jump-btn" href="${linkTo(null)}">[ &lt; HALL ]</a>
            <span>${numberOf(exhibit)} / ${exhibits.length}</span>
            ${renderStep(neighborExhibit(exhibit.id, -1), '&lt;', 'Vorheriges Exponat')}${renderStep(next, '&gt;', 'Nächstes Exponat')}
            <button type="button" class="museum-jump-btn" data-museum-action="share" aria-live="polite">[ SHARE ]</button>
        </nav>
        <div class="room-views" role="group" aria-label="Ansicht auf der Bühne">
            ${view('compare', 'COMPARE')}${view('xray', 'X-RAY')}
            <button type="button" class="museum-jump-btn" data-museum-action="tour" aria-pressed="${isTouring}">[ ${isTouring ? 'STOP TOUR' : 'TOUR'} ]</button>
        </div>
        <article class="room-plate" data-view="${mode}">
            <h2 tabindex="-1">${upper(exhibit)}</h2>
            <p class="effect-legend" data-certainty="${certaintyOf(exhibit)}"><i class="effect-led" aria-hidden="true"></i><strong>${exhibit.year}</strong> älteste Spur · hier auf dem ${MACHINES[exhibit.system]}</p>
            <p><strong>${escapeHtml(exhibit.hook)}.</strong> ${escapeHtml(exhibit.look)}</p>
            ${renderPart('compare', 'ZWEI FASSUNGEN', exhibit.compare)}
            ${renderPart('xray', 'RÖNTGENBLICK', exhibit.xray, '<p class="room-meter" data-museum-meter></p>')}
            ${renderTechnique(exhibit)}
            ${renderPart('tune', 'DAZU LÄUFT', exhibit.tune, '<button type="button" class="museum-jump-btn" data-museum-action="tune">[ PLAY IT ]</button>')}
        </article>
        ${renderHistory(exhibit.story)}
        <a class="room-next" href="${linkTo(next)}" data-machine="${next.system}"><span>NEXT &gt;</span> <strong>${next.year} · ${upper(next)}</strong> <span>${escapeHtml(next.hook)}</span></a>`;
}

const number = (value) => value.toLocaleString('de-DE', { maximumFractionDigits: 1 });

// Was das Bild, das gerade zu sehen ist, den Rechner kostet: inspect() in js/visuals/museum/xray.js
export function describeCost({ memory, writes, sprites }) {
    const parts = [
        memory > 0 ? `${number(memory / 1024)} KB Bildspeicher` : 'Bildspeicher leer',
        `${number(writes)} Registerzugriffe`,
        sprites > 0 && `${sprites} Sprites`
    ];
    return parts.filter(Boolean).join(' · ');
}
