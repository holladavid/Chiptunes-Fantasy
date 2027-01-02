// === js/app/effect-guide.js ===
// Baut den Reiter EFFECTS im Museumsfeld: Text, Urteil, Techniken und Geschichte eines Demo-Effekts, dazu
// die Liste aller Effekte der Maschine. Reine Funktionen; wann gezeichnet wird, entscheidet museum-panel.js.

import { effects } from '../content/effects.js';
import { exhibits as museumExhibits } from '../content/exhibits.js';
import { histories } from '../content/histories.js';
import { techniques } from '../content/techniques.js';
import { buildMuseumHash } from '../ui/track-link.js';
import { dseRegistry } from '../visuals/dse/registry.js';
import { escapeHtml } from './dom.js';
import { getHistoriesOf, getHistoryTitle, renderHistory } from './effect-history.js';

const MACHINES = { c64: 'C64', amiga: 'Amiga 500', atari: 'Atari ST' };
const VERDICTS = {
    real: { badge: 'REAL', legend: 'So könnte ihn der Rechner zeigen', answer: 'Ja, und zwar fast so, wie er hier läuft.' },
    near: { badge: 'NEAR', legend: 'Nur gröber, langsamer oder ärmer an Farben', answer: 'Mit Abstrichen. Man würde ihn sofort erkennen.' },
    fantasy: { badge: 'FANTASY', legend: 'In dieser Form nicht', answer: 'In dieser Form nicht. Was ginge, ist ein einfacherer Verwandter.' }
};

const EXACT = { verdict: 'exact', badge: 'EXACT' };
const EXACT_RULES = {
    c64: 'Sie schreibt in einen nachgebauten VIC-II: 320 × 200 Pixel, seine Farben je Feld und höchstens acht Sprites in einer Zeile. Ein C64-Programm ist sie nicht',
    amiga: 'Sie schreibt in ein Modell von Denise und Copper: 320 × 256 Pixel, 32 Farbregister und höchstens 16 Copper-Befehle je Zeile. Ein Amiga-Programm ist sie nicht',
    atari: 'Sie schreibt in ein Modell von Shifter und Timer B: 320 × 200 Pixel und 16 Farbregister, die jede Zeile andere der 512 Farben laden dürfen. Ein ST-Programm ist sie nicht'
};

const exhibits = new Map(dseRegistry
    .filter(({ metadata }) => effects[metadata.name])
    .map(({ metadata }) => [metadata.name, { ...metadata, ...effects[metadata.name] }]));

const runsOn = (exhibit, system) => Boolean(exhibit.hardware[system]);
const between = ([from, to]) => (from === to ? String(from) : `${from}–${to}`);
const size = ([width, height]) => `${width} × ${height}`;

// Texte stehen ohne Schlusspunkt in Tabellenform; `Backticks` werden zu Code.
const sentence = (text) => `${escapeHtml(text).replace(/`([^`]+)`/g, '<code>$1</code>')}.`;

// Das Urteil gilt der Show. Die Exact-Fassung braucht keines, sie ist nach den Regeln des Rechners gebaut.
export function describeEffect(name, system, edition = 'fantasy') {
    const exhibit = exhibits.get(name);
    if (!exhibit || !runsOn(exhibit, system)) return null;
    if (edition === 'exact') return { title: exhibit.title, ...EXACT };
    return { title: exhibit.title, verdict: exhibit.hardware[system].verdict, badge: VERDICTS[exhibit.hardware[system].verdict].badge };
}

// In der Reihenfolge des Katalogs: erst was der Rechner konnte, zuletzt die Fantasie
export function getEffectsOf(system) {
    const names = [...exhibits.values()].filter((exhibit) => runsOn(exhibit, system)).map((exhibit) => exhibit.name);
    return Object.keys(VERDICTS).flatMap((verdict) => names.filter((name) => describeEffect(name, system).verdict === verdict));
}

// Ein Schritt im Rundgang; nach dem letzten Exponat kommt wieder das erste.
export function stepEffect(name, system, step) {
    const names = getEffectsOf(system);
    return names[(names.indexOf(name) + step + names.length) % names.length];
}

function renderChip(name, system, { selected = null, withMachine = false, edition = 'fantasy' } = {}) {
    const { title, verdict, badge } = describeEffect(name, system, edition);
    const isSelected = selected?.name === name && selected.system === system;
    const machine = withMachine ? ` · ${MACHINES[system]}` : '';
    return `<button type="button" class="effect-chip" data-effect="${name}" data-system="${system}" data-verdict="${verdict}"
        aria-pressed="${isSelected}"><i class="effect-led" aria-hidden="true"></i>${escapeHtml(title + machine)}<span class="sr-only">, ${badge}</span></button>`;
}

// lineup: Namen der Effekte auf der Bühne, null ohne laufende Demo. solo: Name des Effekts, der allein bleibt
export function renderStageStrip(lineup, system, solo = null, edition = 'fantasy') {
    if (!lineup) {
        return `<span>&gt; DEMO IS OFF</span>
            <button type="button" class="museum-jump-btn" data-start-demo>[ START DEMO ]</button>`;
    }
    const chips = lineup.filter((name) => describeEffect(name, system)).map((name) => renderChip(name, system, { edition }));
    if (solo) {
        return `<span>&gt; ALONE ON STAGE</span><span class="effect-chips">${chips.join('')}</span>
            <button type="button" class="museum-jump-btn" data-back-to-show>[ BACK TO SHOW ]</button>`;
    }
    return `<span>&gt; ${chips.length ? 'ON STAGE NOW' : 'STAGE IS DARK'}</span><span class="effect-chips">${chips.join('')}</span>`;
}

function renderFacts({ detail, hardware }, system, edition) {
    const { fps, cell } = hardware[system];
    const shown = edition === 'exact' ? { fps, cell } : detail;
    const rows = [['RATE', `${between(fps)} FPS`, between(shown.fps)]];
    if (cell) rows.push(['CELL', `${size(cell)} PIXEL`, size(shown.cell || [1, 1])]);
    const lines = rows.map(([label, there, here]) => `<span class="lbl">[${label}]</span> <span class="val">${there} · HIER ${here}</span>`);
    return `<div class="terminal-card effect-facts-card">
            <div class="terminal-card-header">&gt; ${MACHINES[system].toUpperCase()}</div>
            <div class="terminal-grid">${lines.join('\n')}</div>
        </div>`;
}

// Dieselbe Technik in anderen Effekten, auch auf den anderen Rechnern
function findRelatives(technique, name) {
    return [...exhibits.values()]
        .filter((exhibit) => exhibit.name !== name && exhibit.techniques.includes(technique))
        .flatMap((exhibit) => Object.keys(exhibit.hardware).map((system) => ({ name: exhibit.name, system })));
}

function renderTechnique(id, name) {
    const { name: title, text } = techniques[id];
    const relatives = findRelatives(id, name).map((other) => renderChip(other.name, other.system, { withMachine: true }));
    return `<details class="terminal-card effect-technique-card" open>
            <summary class="terminal-card-header">&gt; ${escapeHtml(title.toUpperCase())}</summary>
            <p>${escapeHtml(text)}</p>
            ${relatives.length ? `<div class="effect-relatives"><span>Auch in</span>${relatives.join('')}</div>` : ''}
        </details>`;
}

// Zwölf Effekte stehen auch im Museum, dort mit Röntgenblick und Vergleich.
function renderMuseumLink(name) {
    const exhibit = museumExhibits.find(({ effect }) => effect === name);
    return exhibit ? `<a class="museum-jump-btn" href="${buildMuseumHash(exhibit.id)}">[ IN THE MUSEUM ]</a>` : '';
}

// Die Bühne zeigt nur Effekte der laufenden Maschine; für andere wird vorher umgeschaltet.
function renderActions({ name, system }, { activeSystem, solo }) {
    const bracket = (text) => `<span class="label-wide">[ </span>${text}<span class="label-wide"> ]</span>`;
    const show = system === activeSystem ? 'SHOW ALONE' : `SWITCH TO ${MACHINES[system].toUpperCase()}`;
    const stage = solo === name && system === activeSystem
        ? `<button type="button" class="museum-jump-btn" data-back-to-show>${bracket('BACK TO SHOW')}</button>`
        : `<button type="button" class="museum-jump-btn" data-show-effect="${name}" data-system="${system}">${bracket(show)}</button>`;
    const step = (direction, sign, label) => `<button type="button" class="museum-jump-btn" data-effect="${stepEffect(name, system, direction)}"
        data-system="${system}" aria-label="${label}" title="${label}">${bracket(sign)}</button>`;
    return `<div class="effect-actions">${stage}${renderMuseumLink(name)}${step(-1, '&lt;', 'Vorheriger Effekt')}${step(1, '&gt;', 'Nächster Effekt')}</div>`;
}

function renderEditions(edition) {
    const button = (value, label) => `<button type="button" class="museum-jump-btn effect-edition" data-edition="${value}" aria-pressed="${edition === value}">[ ${label} ]</button>`;
    return `<div class="effect-editions" role="group" aria-label="Fassung der Effekte">
            <span>&gt; VERSION</span>${button('fantasy', 'CHIPTUNES FANTASY')}${button('exact', 'EXACT')}
        </div>`;
}

function renderVerdict({ hardware, how, missing }, system, verdict) {
    const question = `Ginge das auf dem ${MACHINES[system]}?`;
    const { answer } = VERDICTS[hardware[system].verdict];
    const paragraphs = verdict === EXACT.verdict
        ? [
            ['In dieser Fassung:', sentence(how)],
            ['Was dabei wegfällt:', missing && sentence(missing)],
            [question, `Ja, mit ${String(hardware[system].fps[1]).replace('.', ',')} Bildern je Sekunde. ${EXACT_RULES[system]}.`],
            ['Und die Fassung von Chiptunes Fantasy?', answer]
        ]
        : [[question, answer], ['So ginge es:', sentence(how)], ['Was fehlt oder wegfällt:', missing && sentence(missing)]];
    return paragraphs.filter(([, text]) => text).map(([lead, text]) => `<p><strong>${lead}</strong> ${text}</p>`).join('');
}

function renderArticle({ name, system }, stage) {
    const exhibit = exhibits.get(name);
    const edition = system === stage.activeSystem ? stage.edition : 'fantasy';
    const { verdict, badge } = describeEffect(name, system, edition);
    const machine = MACHINES[system];
    return `<div class="museum-story-dossier">
            <div class="museum-story-main">
                <article class="terminal-card museum-story-card">
                    <h3>[ EFFECT: ${escapeHtml(exhibit.title.toUpperCase())} ]
                        <span class="effect-badge" data-verdict="${verdict}"><i class="effect-led" aria-hidden="true"></i>${badge}</span></h3>
                    ${renderActions({ name, system }, stage)}
                    <p>${escapeHtml(exhibit.text)}</p>
                    ${renderVerdict(exhibit, system, verdict)}
                    <p class="effect-note">Das Urteil ist gerechnet: für einen serienmäßigen ${machine}, auf dem die Musik mitläuft und dieser Effekt allein auf der Bühne steht. Auf echter Hardware ist es nicht ausprobiert.</p>
                </article>
                ${getHistoriesOf(exhibit).map(renderHistory).join('')}
            </div>
            <aside class="museum-story-sidebar">
                ${renderFacts(exhibit, system, edition)}
                ${exhibit.techniques.map((id) => renderTechnique(id, name)).join('')}
            </aside>
        </div>`;
}

const INTRODUCTION = `<div class="terminal-card museum-standby-card">
        <div class="terminal-card-header">&gt; WHAT AM I LOOKING AT?</div>
        <p>Der Scene DJ stapelt bis zu drei Effekte zu einer Demo, die es so nie gab. Hier steht zu jedem, was er zeigt, welche Technik dahintersteckt und ob der Originalrechner ihn gekonnt hätte. Jeder lässt sich auch allein auf die Bühne holen.</p>
        <p>Jeden gibt es in zwei Fassungen. <strong>Chiptunes Fantasy</strong> zeigt ihn so, wie wir uns erinnern. <strong>Exact</strong> zeigt, was der Rechner wirklich konnte: gröber, langsamer und ein Effekt nach dem anderen.</p>
        <p>Unter <strong>STORIES</strong> steht, wer mit einer Technik angefangen hat und woher wir das wissen.</p>
        <p>Zwölf davon haben einen Ehrenplatz: Im <a href="${buildMuseumHash()}">Museum</a> sieht man beide Fassungen nebeneinander und kann dem Rechner in den Speicher schauen.</p>
    </div>`;

// Der Effekt, neben dem eine Geschichte steht: möglichst einer vom laufenden Rechner, der vor allem diese Technik zeigt
function findNarrator(id, system) {
    const tellers = [...exhibits.values()].filter((exhibit) => getHistoriesOf(exhibit).includes(id));
    const rank = (exhibit) => (runsOn(exhibit, system) ? 0 : 10) + exhibit.techniques.indexOf(id);
    const [exhibit] = tellers.sort((a, b) => rank(a) - rank(b));
    return { name: exhibit.name, system: runsOn(exhibit, system) ? system : Object.keys(exhibit.hardware)[0] };
}

function renderStories(activeSystem) {
    const buttons = Object.keys(histories).map((id) => {
        const { name, system } = findNarrator(id, activeSystem);
        return `<button type="button" class="effect-chip" data-story="${id}" data-effect="${name}" data-system="${system}">${escapeHtml(getHistoryTitle(id))}</button>`;
    });
    return `<p class="effect-legend"><strong>STORIES</strong> Wer damit anfing, von der ältesten Spur an</p>
            <div class="effect-chips">${buttons.join('')}</div>`;
}

function renderCatalogue(system, selected) {
    const names = getEffectsOf(system);
    const groups = Object.entries(VERDICTS).map(([verdict, { badge, legend }]) => {
        const chips = names.filter((name) => describeEffect(name, system).verdict === verdict)
            .map((name) => renderChip(name, system, { selected }));
        return chips.length ? `<p class="effect-legend" data-verdict="${verdict}"><i class="effect-led" aria-hidden="true"></i><strong>${badge}</strong> ${legend}</p>
            <div class="effect-chips">${chips.join('')}</div>` : '';
    });
    return `<section class="terminal-card effect-catalogue" aria-label="Alle Effekte ${MACHINES[system]}">
            <div class="terminal-card-header">&gt; ALL EFFECTS · ${MACHINES[system].toUpperCase()}</div>
            ${groups.join('')}
            ${renderStories(system)}
        </section>`;
}

// selected: { name, system } oder null
export function renderEffectGuide({ system, lineup, selected, solo = null, edition = 'fantasy' }) {
    return `${renderEditions(edition)}
        <div class="museum-standby-strip effect-stage-strip" data-effect-strip>${renderStageStrip(lineup, system, solo, edition)}</div>
        ${selected ? renderArticle(selected, { activeSystem: system, solo, edition }) : INTRODUCTION}
        ${renderCatalogue(system, selected)}`;
}
