// === js/app/museum-panel.js ===
// Rechte Spalte: Ansichten SPLIT / MUSEUM / CHIP, Track Story, Hardware-Dossier und die
// Binary Analysis, deren Felder live aus den Worklets nachgeführt werden.

import { systemDescriptions } from '../content/museum.js';
import { byId, escapeHtml } from './dom.js';
import { state } from './state.js';

let rightPanelMode = 'split'; // 'split' | 'museum' | 'chip'
let activeMuseumTab = 'hardware'; // 'story' | 'hardware'
let currentTrackMuseumData = null;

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

function renderMuseumContent(scrollToTop = true) {
    const info = document.getElementById('info-text');
    const storyBtn = document.getElementById('btn-museum-story');
    const hardwareBtn = document.getElementById('btn-museum-hardware');
    if (!info) return;

    const isStory = activeMuseumTab === 'story';
    if (storyBtn) {
        storyBtn.classList.toggle('active', isStory);
        storyBtn.setAttribute('aria-selected', String(isStory));
    }
    if (hardwareBtn) {
        hardwareBtn.classList.toggle('active', !isStory);
        hardwareBtn.setAttribute('aria-selected', String(!isStory));
    }
    info.setAttribute('aria-labelledby', isStory ? 'btn-museum-story' : 'btn-museum-hardware');

    if (isStory) {
        if (currentTrackMuseumData?.errorMessage) {
            info.innerHTML = '';
            const card = document.createElement('div');
            card.className = 'terminal-card load-error-card';
            const header = document.createElement('div');
            header.className = 'terminal-card-header';
            header.textContent = '> ROM INJECTION FAULT';
            const message = document.createElement('p');
            message.textContent = currentTrackMuseumData.errorMessage;
            const hint = document.createElement('p');
            hint.textContent = 'Retry with [ RETRY ROM ] or select another track from the archive.';
            card.append(header, message, hint);
            info.appendChild(card);
        } else if (currentTrackMuseumData) {
            const storyCardHTML = currentTrackMuseumData.composerInfo
                ? `<div class="terminal-card museum-story-card">${currentTrackMuseumData.composerInfo}</div>`
                : `<div class="terminal-card museum-story-card">
                        <div class="terminal-card-header">&gt; ARCHIVE ENTRY</div>
                        <p>Für diesen Track liegt noch kein kuratierter Museumstext vor.</p>
                   </div>`;

            const techHTML = buildBinaryTechHTML();
            const binaryCardHTML = currentTrackMuseumData.gridHTML
                ? `<details class="terminal-card museum-binary-card" open>
                        <summary class="terminal-card-header">&gt; BINARY ANALYSIS</summary>
                        <div class="terminal-grid">${currentTrackMuseumData.gridHTML}</div>
                        <div class="binary-tech-row" data-binary-live="tech">${techHTML}</div>
                   </details>`
                : '';

            info.innerHTML = `
                <div class="museum-story-dossier">
                    <div class="museum-story-main">
                        ${storyCardHTML}
                    </div>
                    <aside class="museum-story-sidebar">
                        ${binaryCardHTML}
                        <div class="museum-crosslink-card">
                            <span class="museum-crosslink-hint">CHIP ARCHITECTURE &amp; PHYSICS</span>
                            <button type="button" class="museum-jump-btn" data-jump-museum-tab="hardware">
                                [ HARDWARE DEEP DIVE &gt; ]
                            </button>
                        </div>
                    </aside>
                </div>
            `;
        } else {
            info.innerHTML = `
                <div class="terminal-card museum-standby-card">
                    <div class="terminal-card-header">&gt; TRACK STORY · STANDBY</div>
                    <p>Wähle links einen Track aus dem Archiv, um Komponisten-Anekdoten, Replay-Technik und Quellen zu öffnen.</p>
                    <button type="button" class="museum-jump-btn" data-jump-museum-tab="hardware">
                        [ HARDWARE DEEP DIVE ANZEIGEN &gt; ]
                    </button>
                </div>
            `;
        }
    } else {
        const systemText = systemDescriptions[state.activeSystem];

        const standbyStrip = !currentTrackMuseumData
            ? `<div class="museum-standby-strip">
                    <span>&gt; SYSTEM READY · SELECT A TRACK FOR CURATED LINER NOTES</span>
               </div>`
            : `<div class="museum-standby-strip museum-standby-strip-track">
                    <span>&gt; ACTIVE TRACK: ${escapeHtml(state.currentTrackTitle || 'LOADED')}</span>
                    <button type="button" class="museum-jump-btn" data-jump-museum-tab="story">[ &lt; BACK TO TRACK STORY ]</button>
               </div>`;

        info.innerHTML = `${standbyStrip}${systemText}`;
    }

    const scrollHint = document.createElement('div');
    scrollHint.id = 'museum-scroll-hint';
    scrollHint.className = 'museum-scroll-hint hidden';
    const scrollHintBtn = document.createElement('button');
    scrollHintBtn.type = 'button';
    scrollHintBtn.className = 'museum-scroll-hint-btn';
    scrollHintBtn.innerHTML = '[ ↓ FULL MUSEUM<span class="key-hint"> (A)</span> ]';
    scrollHintBtn.addEventListener('click', () => setRightPanelMode('museum'));
    scrollHint.appendChild(scrollHintBtn);
    info.appendChild(scrollHint);

    if (activeMuseumTab === 'story' && currentTrackMuseumData && !currentTrackMuseumData.errorMessage) {
        syncBinaryAnalysisDOM(false);
    }

    if (scrollToTop) info.scrollTop = 0;
    requestAnimationFrame(updateMuseumScrollHint);
}

export function setMuseumTab(tabName, options = {}) {
    const { scrollToTop = true } = options;
    activeMuseumTab = tabName === 'story' ? 'story' : 'hardware';
    renderMuseumContent(scrollToTop);
}

// null = kein Stück aktiv. fields: composerInfo und gridHTML oder errorMessage.
export function setMuseumTrack(fields) {
    currentTrackMuseumData = fields;
}

export function hasMuseumTrack() {
    return Boolean(currentTrackMuseumData);
}

export function keepMuseumTab() {
    setMuseumTab(activeMuseumTab, { scrollToTop: true });
}

export function toggleMuseumExpanded() {
    setRightPanelMode(rightPanelMode === 'museum' ? 'split' : 'museum');
}

// Der Lauftext öffnet den passenden Eintrag in voller Größe.
export function openMuseumEntry() {
    setRightPanelMode('museum');
    setMuseumTab(hasMuseumTrack() ? 'story' : 'hardware', { scrollToTop: true });
    if (document.documentElement.scrollHeight > window.innerHeight + 1) { // Handy und Tablet: die Seite rollt
        document.querySelector('.museum-archive-toolbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

export function initMuseumPanel() {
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
            setMuseumTab(btn.dataset.museumTab, { scrollToTop: true });
        });
    });

    const infoPanel = byId('info-text');
    infoPanel?.addEventListener('click', (event) => {
        const jumpBtn = event.target.closest('[data-jump-museum-tab]');
        if (!jumpBtn) return;
        leaveChipView();
        setMuseumTab(jumpBtn.dataset.jumpMuseumTab, { scrollToTop: true });
    });
    infoPanel?.addEventListener('scroll', updateMuseumScrollHint, { passive: true });
    window.addEventListener('resize', updateMuseumScrollHint);
    setRightPanelMode('split');
}
