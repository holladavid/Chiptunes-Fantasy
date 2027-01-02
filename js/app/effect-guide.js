// === js/app/effect-guide.js ===
// Baut den Reiter EFFECTS im Museumsfeld: Text, Urteil und Techniken eines Demo-Effekts, dazu die Liste
// aller Effekte der Maschine. Reine Funktionen; wann gezeichnet wird, entscheidet museum-panel.js.

import { effects } from '../content/effects.js';
import { techniques } from '../content/techniques.js';
import { dseRegistry } from '../visuals/dse/registry.js';
import { escapeHtml } from './dom.js';

const MACHINES = { c64: 'C64', amiga: 'Amiga 500', atari: 'Atari ST' };
const VERDICTS = {
    real: { badge: 'REAL', legend: 'So könnte ihn der Rechner zeigen', answer: 'Ja, und zwar fast so, wie er hier läuft.' },
    near: { badge: 'NEAR', legend: 'Nur gröber, langsamer oder ärmer an Farben', answer: 'Mit Abstrichen. Man würde ihn sofort erkennen.' },
    fantasy: { badge: 'FANTASY', legend: 'In dieser Form nicht', answer: 'In dieser Form nicht. Was ginge, ist ein einfacherer Verwandter.' }
};

const exhibits = new Map(dseRegistry
    .filter(({ metadata }) => effects[metadata.name])
    .map(({ metadata }) => [metadata.name, { ...metadata, ...effects[metadata.name] }]));

const runsOn = (exhibit, system) => Boolean(exhibit.hardware[system]);
const between = ([from, to]) => (from === to ? String(from) : `${from}–${to}`);
const size = ([width, height]) => `${width} × ${height}`;

// Texte stehen ohne Schlusspunkt in Tabellenform; `Backticks` werden zu Code.
const sentence = (text) => `${escapeHtml(text).replace(/`([^`]+)`/g, '<code>$1</code>')}.`;

export function describeEffect(name, system) {
    const exhibit = exhibits.get(name);
    if (!exhibit || !runsOn(exhibit, system)) return null;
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

function renderChip(name, system, { selected = null, withMachine = false } = {}) {
    const { title, verdict, badge } = describeEffect(name, system);
    const isSelected = selected?.name === name && selected.system === system;
    const machine = withMachine ? ` · ${MACHINES[system]}` : '';
    return `<button type="button" class="effect-chip" data-effect="${name}" data-system="${system}" data-verdict="${verdict}"
        aria-pressed="${isSelected}"><i class="effect-led" aria-hidden="true"></i>${escapeHtml(title + machine)}<span class="sr-only">, ${badge}</span></button>`;
}

// lineup: Namen der Effekte auf der Bühne, null ohne laufende Demo. solo: Name des Effekts, der allein bleibt
export function renderStageStrip(lineup, system, solo = null) {
    if (!lineup) {
        return `<span>&gt; DEMO IS OFF</span>
            <button type="button" class="museum-jump-btn" data-start-demo>[ START DEMO ]</button>`;
    }
    const chips = lineup.filter((name) => describeEffect(name, system)).map((name) => renderChip(name, system));
    if (solo) {
        return `<span>&gt; ALONE ON STAGE</span><span class="effect-chips">${chips.join('')}</span>
            <button type="button" class="museum-jump-btn" data-back-to-show>[ BACK TO SHOW ]</button>`;
    }
    return `<span>&gt; ${chips.length ? 'ON STAGE NOW' : 'STAGE IS DARK'}</span><span class="effect-chips">${chips.join('')}</span>`;
}

function renderFacts({ detail, hardware }, system) {
    const { fps, cell } = hardware[system];
    const rows = [['RATE', `${between(fps)} FPS`, between(detail.fps)]];
    if (cell) rows.push(['CELL', `${size(cell)} PIXEL`, size(detail.cell || [1, 1])]);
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

// Die Bühne zeigt nur Effekte der laufenden Maschine; für andere wird vorher umgeschaltet.
function renderActions({ name, system }, { activeSystem, solo }) {
    const bracket = (text) => `<span class="label-wide">[ </span>${text}<span class="label-wide"> ]</span>`;
    const show = system === activeSystem ? 'SHOW ALONE' : `SWITCH TO ${MACHINES[system].toUpperCase()}`;
    const stage = solo === name && system === activeSystem
        ? `<button type="button" class="museum-jump-btn" data-back-to-show>${bracket('BACK TO SHOW')}</button>`
        : `<button type="button" class="museum-jump-btn" data-show-effect="${name}" data-system="${system}">${bracket(show)}</button>`;
    const step = (direction, sign, label) => `<button type="button" class="museum-jump-btn" data-effect="${stepEffect(name, system, direction)}"
        data-system="${system}" aria-label="${label}" title="${label}">${bracket(sign)}</button>`;
    return `<div class="effect-actions">${stage}${step(-1, '&lt;', 'Vorheriger Effekt')}${step(1, '&gt;', 'Nächster Effekt')}</div>`;
}

function renderArticle({ name, system }, stage) {
    const exhibit = exhibits.get(name);
    const { verdict } = exhibit.hardware[system];
    const machine = MACHINES[system];
    return `<div class="museum-story-dossier">
            <div class="museum-story-main">
                <article class="terminal-card museum-story-card">
                    <h3>[ EFFECT: ${escapeHtml(exhibit.title.toUpperCase())} ]
                        <span class="effect-badge" data-verdict="${verdict}"><i class="effect-led" aria-hidden="true"></i>${VERDICTS[verdict].badge}</span></h3>
                    ${renderActions({ name, system }, stage)}
                    <p>${escapeHtml(exhibit.text)}</p>
                    <p><strong>Ginge das auf dem ${machine}?</strong> ${VERDICTS[verdict].answer}</p>
                    <p><strong>So ginge es:</strong> ${sentence(exhibit.how)}</p>
                    ${exhibit.missing ? `<p><strong>Was fehlt oder wegfällt:</strong> ${sentence(exhibit.missing)}</p>` : ''}
                    <p class="effect-note">Das Urteil ist gerechnet: für einen serienmäßigen ${machine}, auf dem die Musik mitläuft und dieser Effekt allein auf der Bühne steht. Auf echter Hardware ist es nicht ausprobiert.</p>
                </article>
            </div>
            <aside class="museum-story-sidebar">
                ${renderFacts(exhibit, system)}
                ${exhibit.techniques.map((id) => renderTechnique(id, name)).join('')}
            </aside>
        </div>`;
}

const INTRODUCTION = `<div class="terminal-card museum-standby-card">
        <div class="terminal-card-header">&gt; WHAT AM I LOOKING AT?</div>
        <p>Der Scene DJ stapelt bis zu drei Effekte zu einer Demo, die es so nie gab. Hier steht zu jedem, was er zeigt, welche Technik dahintersteckt und ob der Originalrechner ihn gekonnt hätte. Jeder lässt sich auch allein auf die Bühne holen.</p>
    </div>`;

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
        </section>`;
}

// selected: { name, system } oder null
export function renderEffectGuide({ system, lineup, selected, solo = null }) {
    return `<div class="museum-standby-strip effect-stage-strip" data-effect-strip>${renderStageStrip(lineup, system, solo)}</div>
        ${selected ? renderArticle(selected, { activeSystem: system, solo }) : INTRODUCTION}
        ${renderCatalogue(system, selected)}`;
}
