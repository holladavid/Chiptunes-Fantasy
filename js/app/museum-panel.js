// === js/app/museum-panel.js ===
// Rechte Spalte: Ansichten SPLIT / MUSEUM / CHIP, Track Story, Hardware-Dossier, Demo-Effekte und die
// Binary Analysis, deren Felder live aus den Worklets nachgeführt werden.

import { systemDescriptions } from '../content/museum.js';
import { byId, escapeHtml, focusControl } from './dom.js';
import { describeEffect, renderEffectGuide, renderStageStrip } from './effect-guide.js';
import { state } from './state.js';

let rightPanelMode = 'split'; // 'split' | 'museum' | 'chip'
let activeMuseumTab = 'hardware'; // 'story' | 'hardware' | 'effects'
let currentTrackMuseumData = null;
let selectedEffect = null; // { name, system }
let stageLineup = null;    // Namen der Effekte auf der Bühne, null ohne laufende Demo
let stageSolo = null;      // Name des Effekts, der allein auf der Bühne bleibt
let stageEdition = 'fantasy'; // oder 'exact'
let stageActions = {};     // startDemo, showEffect, backToShow, setEdition: führt stage.js aus

const binaryLiveState = {
    timr: '',
    song: '',
    pos: '',
    filt: '',
    techMask: 0,
    staticBadges: [],
    liveBadges: []
};

// Startwerte eines Stücks (track-dossier.js) oder leer.
export function resetBinaryLive({ timr = '', song = '', pos = '', filt = '', staticBadges = [] } = {}) {
    Object.assign(binaryLiveState, { timr, song, pos, filt, staticBadges, techMask: 0, liveBadges: [] });
}

export function setBinaryLive(fields) {
    Object.assign(binaryLiveState, fields);
}

// Merkt eine einmal beobachtete Technik dauerhaft vor; true, wenn sie neu ist.
export function latchBinaryBadge(bit, label) {
    if ((binaryLiveState.techMask & bit) !== 0) return false;
    binaryLiveState.techMask |= bit;
    binaryLiveState.liveBadges.push(label);
    return true;
}

export function clearBinaryBadges() {
    binaryLiveState.techMask = 0;
    binaryLiveState.liveBadges = [];
}

function buildBinaryTechHTML() {
    const chips = [];
    for (const label of binaryLiveState.staticBadges) {
        chips.push(`<span class="binary-tech-badge">${escapeHtml(label)}</span>`);
    }
    for (const label of binaryLiveState.liveBadges) {
        chips.push(`<span class="binary-tech-badge is-live">${escapeHtml(label)}</span>`);
    }
    return chips.join('');
}

export function syncBinaryAnalysisDOM(forceBadges = false) {
    if (activeMuseumTab !== 'story' || !currentTrackMuseumData) return;
    const info = document.getElementById('info-text');
    if (!info) return;

    const setField = (key, val) => {
        if (!val) return;
        const el = info.querySelector(`[data-binary-live="${key}"]`);
        if (el && el.textContent !== val) el.textContent = val;
    };

    setField('timr', binaryLiveState.timr);
    setField('song', binaryLiveState.song);
    setField('pos', binaryLiveState.pos);
    setField('filt', binaryLiveState.filt);

    if (forceBadges) {
        const row = info.querySelector('[data-binary-live="tech"]');
        if (row) row.innerHTML = buildBinaryTechHTML();
    }
}

function updateMuseumScrollHint() {
    const info = document.getElementById('info-text');
    const hint = document.getElementById('museum-scroll-hint');
    if (!info || !hint) return;

    const hasOverflow = rightPanelMode === 'split'
        && info.scrollHeight > info.clientHeight + 28
        && (info.scrollTop + info.clientHeight) < (info.scrollHeight - 16);
    hint.classList.toggle('hidden', !hasOverflow);
}

function setRightPanelMode(nextMode = 'split') {
    const validMode = ['split', 'museum', 'chip'].includes(nextMode) ? nextMode : 'split';
    rightPanelMode = validMode;
    document.body.dataset.rightMode = validMode;
    document.body.classList.toggle('archive-expanded', validMode === 'museum');
    document.body.classList.toggle('chip-expanded', validMode === 'chip');

    document.querySelectorAll('.workspace-mode-btn').forEach(btn => {
        const isActive = btn.dataset.rightMode === validMode;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
    });

    const expandBtn = document.getElementById('btn-museum-expand');
    const expandBadge = document.getElementById('museum-expand-badge');
    if (expandBtn) {
        expandBtn.setAttribute('aria-pressed', String(validMode === 'museum'));
    }
    if (expandBadge) {
        expandBadge.textContent = validMode === 'museum' ? '[ SPLIT ]' : '[ EXPAND ]';
    }

    requestAnimationFrame(updateMuseumScrollHint);
}

function renderLoadError(message) {
    return `<div class="terminal-card load-error-card">
            <div class="terminal-card-header">&gt; ROM INJECTION FAULT</div>
            <p>${escapeHtml(message)}</p>
            <p>Retry with [ RETRY ROM ] or select another track from the archive.</p>
        </div>`;
}

function renderStory() {
    if (!currentTrackMuseumData) {
        return `<div class="terminal-card museum-standby-card">
                <div class="terminal-card-header">&gt; TRACK STORY · STANDBY</div>
                <p>Wähle links einen Track aus dem Archiv, um Komponisten-Anekdoten, Replay-Technik und Quellen zu öffnen.</p>
                <button type="button" class="museum-jump-btn" data-jump-museum-tab="hardware">
                    [ HARDWARE DEEP DIVE ANZEIGEN &gt; ]
                </button>
            </div>`;
    }
    const { errorMessage, composerInfo, gridHTML } = currentTrackMuseumData;
    if (errorMessage) return renderLoadError(errorMessage);

    const story = composerInfo || `<div class="terminal-card-header">&gt; ARCHIVE ENTRY</div>
        <p>Für diesen Track liegt noch kein kuratierter Museumstext vor.</p>`;
    const binaryCard = gridHTML
        ? `<details class="terminal-card museum-binary-card" open>
                <summary class="terminal-card-header">&gt; BINARY ANALYSIS</summary>
                <div class="terminal-grid">${gridHTML}</div>
                <div class="binary-tech-row" data-binary-live="tech">${buildBinaryTechHTML()}</div>
           </details>`
        : '';
    return `<div class="museum-story-dossier">
            <div class="museum-story-main">
                <div class="terminal-card museum-story-card">${story}</div>
            </div>
            <aside class="museum-story-sidebar">
                ${binaryCard}
                <div class="museum-crosslink-card">
                    <span class="museum-crosslink-hint">CHIP ARCHITECTURE &amp; PHYSICS</span>
                    <button type="button" class="museum-jump-btn" data-jump-museum-tab="hardware">
                        [ HARDWARE DEEP DIVE &gt; ]
                    </button>
                </div>
            </aside>
        </div>`;
}

function renderHardware() {
    const strip = currentTrackMuseumData
        ? `<div class="museum-standby-strip museum-standby-strip-track">
                <span>&gt; ACTIVE TRACK: ${escapeHtml(state.currentTrackTitle || 'LOADED')}</span>
                <button type="button" class="museum-jump-btn" data-jump-museum-tab="story">[ &lt; BACK TO TRACK STORY ]</button>
           </div>`
        : `<div class="museum-standby-strip">
                <span>&gt; SYSTEM READY · SELECT A TRACK FOR CURATED LINER NOTES</span>
           </div>`;
    return strip + systemDescriptions[state.activeSystem];
}

const renderEffects = () => renderEffectGuide({
    system: state.activeSystem, lineup: stageLineup, selected: selectedEffect, solo: stageSolo, edition: stageEdition
});

const TABS = { story: renderStory, hardware: renderHardware, effects: renderEffects };

function renderScrollHint() {
    const hint = document.createElement('div');
    hint.id = 'museum-scroll-hint';
    hint.className = 'museum-scroll-hint hidden';
    hint.innerHTML = '<button type="button" class="museum-scroll-hint-btn">[ ↓ FULL ARCHIVE<span class="key-hint"> (A)</span> ]</button>';
    hint.firstElementChild.addEventListener('click', () => setRightPanelMode('museum'));
    return hint;
}

function renderMuseumContent(scrollToTop = true) {
    const info = document.getElementById('info-text');
    if (!info) return;
    for (const button of document.querySelectorAll('.museum-subtab-btn')) {
        const isActive = button.dataset.museumTab === activeMuseumTab;
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-selected', String(isActive));
    }
    info.setAttribute('aria-labelledby', `btn-museum-${activeMuseumTab}`);

    // Wer mit der Tastatur durch die Exponate geht, soll auf seiner Taste bleiben.
    const actions = () => [...info.querySelectorAll('.effect-editions button, .effect-actions button')];
    const focused = actions().indexOf(document.activeElement);
    info.innerHTML = TABS[activeMuseumTab]();
    if (focused >= 0) focusControl(actions()[focused]);
    info.appendChild(renderScrollHint());
    syncBinaryAnalysisDOM(false);

    if (scrollToTop) info.scrollTop = 0;
    requestAnimationFrame(updateMuseumScrollHint);
}

export function setMuseumTab(tabName, { scrollToTop = true } = {}) {
    activeMuseumTab = Object.hasOwn(TABS, tabName) ? tabName : 'hardware';
    renderMuseumContent(scrollToTop);
}

// null = kein Stück aktiv. fields: composerInfo und gridHTML oder errorMessage.
export function setMuseumTrack(fields) {
    currentTrackMuseumData = fields;
}

export function hasMuseumTrack() {
    return Boolean(currentTrackMuseumData);
}

// Der Text über die Effekte hängt nicht am Stück; wer ihn liest, soll beim nächsten Stück weiterlesen können.
export const isReadingEffects = () => activeMuseumTab === 'effects';

export function keepMuseumTab() {
    if (!isReadingEffects()) setMuseumTab(activeMuseumTab);
}

// Die Maschine hat gewechselt: Nur ein Effekt, der auch dort läuft, bleibt aufgeschlagen.
export function resetMuseum() {
    const { name } = selectedEffect || {};
    selectedEffect = describeEffect(name, state.activeSystem) ? { name, system: state.activeSystem } : null;
    if (stageLineup) stageLineup = [];
    setMuseumTab(isReadingEffects() ? 'effects' : 'hardware');
}

// Nur die Zeile mit den laufenden Effekten wird neu geschrieben, der Text darunter bleibt stehen.
export function setStageLineup(lineup) {
    stageLineup = lineup;
    const strip = document.querySelector('[data-effect-strip]');
    if (strip) strip.innerHTML = renderStageStrip(stageLineup, state.activeSystem, stageSolo, stageEdition);
}

// Wer vor dem Exponat steht, geht im Rundgang mit: Der Text folgt der Bühne.
export function setStageSolo(name) {
    const isFollowing = Boolean(name && stageSolo && selectedEffect?.name === stageSolo);
    stageSolo = name;
    if (isFollowing) selectedEffect = { name, system: state.activeSystem };
    if (isReadingEffects()) renderMuseumContent(isFollowing);
}

export function toggleMuseumExpanded() {
    setRightPanelMode(rightPanelMode === 'museum' ? 'split' : 'museum');
}

// Auf Handy und Tablet rollt die ganze Seite; dort muss der Text erst in Sicht kommen.
function revealMuseum() {
    if (document.documentElement.scrollHeight <= window.innerHeight + 1) return;
    document.querySelector('.museum-archive-toolbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Der Lauftext öffnet den passenden Eintrag in voller Größe.
export function openMuseumEntry() {
    setRightPanelMode('museum');
    setMuseumTab(hasMuseumTrack() ? 'story' : 'hardware');
    revealMuseum();
}

// Die Geschichte steht unter dem Text zum Effekt.
const revealStory = (id) => document.querySelector(`[data-history="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

// Und umgekehrt: Steht schon ein Exponat allein, wechselt es mit dem Text.
function selectEffect(name, system) {
    selectedEffect = { name, system };
    if (stageSolo && stageSolo !== name && system === state.activeSystem) stageActions.showEffect(name);
    setMuseumTab('effects');
    revealMuseum();
}

// Ebenso ein Schild auf der Bühne.
export function openMuseumEffect(name) {
    setRightPanelMode('museum');
    selectEffect(name, state.activeSystem);
}

// Der Reiter mit allen Effekten, aus dem Museum heraus
export function openEffects() {
    setRightPanelMode('museum');
    setMuseumTab('effects');
    revealMuseum();
}

export function setStageEdition(edition) {
    stageEdition = edition;
    if (isReadingEffects()) renderMuseumContent(false);
}

export function initMuseumPanel(actions) {
    stageActions = actions;
    const leaveChipView = () => {
        if (rightPanelMode === 'chip') setRightPanelMode('split');
    };
    document.querySelectorAll('.workspace-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => setRightPanelMode(btn.dataset.rightMode));
    });
    byId('btn-museum-expand')?.addEventListener('click', toggleMuseumExpanded);
    document.querySelectorAll('.museum-subtab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            leaveChipView();
            setMuseumTab(btn.dataset.museumTab);
        });
    });

    const infoPanel = byId('info-text');
    infoPanel?.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        const { jumpMuseumTab, effect, story, showEffect, system, edition } = button.dataset;
        if (jumpMuseumTab) {
            leaveChipView();
            setMuseumTab(jumpMuseumTab);
        } else if (effect) {
            selectEffect(effect, system);
            if (story) revealStory(story);
        } else if (showEffect) stageActions.showEffect(showEffect, system);
        else if (edition) stageActions.setEdition(edition);
        else if ('startDemo' in button.dataset) stageActions.startDemo();
        else if ('backToShow' in button.dataset) stageActions.backToShow();
    });
    infoPanel?.addEventListener('scroll', updateMuseumScrollHint, { passive: true });
    window.addEventListener('resize', updateMuseumScrollHint);
    setRightPanelMode('split');
}
