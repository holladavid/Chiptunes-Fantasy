// === js/app/tracklist-panel.js ===
// Linke Spalte: Ordneransicht, Suche und Markierung des laufenden Stücks.

import { getTracklistEntries, searchTracks } from '../../tracks/index.js';
import { byId, setLabel } from './dom.js';
import { getTracks, state } from './state.js';

const SYSTEM_LABELS = { c64: 'C64', amiga: 'AMIGA', atari: 'ATARI ST' };

let tracklistDirectory = '';
let trackSearchQuery = '';
let selectTrack = () => {};

const parentDirectory = (path) => path.slice(0, Math.max(0, path.lastIndexOf('/')));

export function syncTracklistPlaybackState() {
    document.querySelectorAll('#tracklist li[data-track-index]').forEach(item => {
        const isCurrent = Number(item.dataset.trackIndex) === state.currentTrackIndex;
        item.classList.toggle('selected-track', isCurrent);
        item.classList.toggle('active-track', isCurrent && state.playbackState === 'playing');
        item.dataset.playbackState = isCurrent ? state.playbackState : '';
        if (isCurrent) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
    });
}

function getTrackDisplayName(song) {
    return song.listTitle || song.title;
}

export function getVisibleTrackEntries() {
    const songs = getTracks();
    if (trackSearchQuery.trim()) return searchTracks(songs, trackSearchQuery);
    return getTracklistEntries(songs, tracklistDirectory)
        .filter(entry => entry.type === 'track')
        .map(entry => ({ song: entry.song, index: entry.index }));
}

export function resetTracklist() {
    navigateTracklist('');
}

// Öffnet den Ordner des Stücks; eine laufende Suche bleibt stehen.
export function revealTrack(track) {
    tracklistDirectory = parentDirectory(track.path || '');
    renderTracklist({ revealSelected: true });
}

function navigateTracklist(directory, focusList = false) {
    tracklistDirectory = directory;
    trackSearchQuery = '';
    const input = document.getElementById('track-search');
    if (input) input.value = '';
    renderTracklist({ scrollToTop: true, focusList });
}

function renderTracklistBreadcrumb(isSearching) {
    const breadcrumb = document.getElementById('tracklist-breadcrumb');
    if (!breadcrumb) return;
    breadcrumb.innerHTML = '';

    const systemLabel = SYSTEM_LABELS[state.activeSystem];
    const rootButton = document.createElement('button');
    rootButton.type = 'button';
    rootButton.className = 'breadcrumb-button';
    rootButton.textContent = `${systemLabel}:/`;
    rootButton.setAttribute('aria-label', `${systemLabel} Bibliothekswurzel`);
    if (!tracklistDirectory && !isSearching) rootButton.setAttribute('aria-current', 'location');
    rootButton.addEventListener('click', () => navigateTracklist('', true));
    breadcrumb.appendChild(rootButton);

    if (isSearching) {
        const scope = document.createElement('span');
        scope.className = 'breadcrumb-current';
        scope.textContent = 'SEARCH ALL';
        breadcrumb.appendChild(scope);
        return;
    }

    let directory = '';
    for (const segment of tracklistDirectory.split('/').filter(Boolean)) {
        directory = directory ? `${directory}/${segment}` : segment;
        const targetDirectory = directory;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'breadcrumb-button';
        button.textContent = `${segment}/`;
        button.setAttribute('aria-label', `Ordner ${segment}`);
        if (targetDirectory === tracklistDirectory) button.setAttribute('aria-current', 'location');
        button.addEventListener('click', () => navigateTracklist(targetDirectory, true));
        breadcrumb.appendChild(button);
    }
}

function renderTracklist(options = {}) {
    const { scrollToTop = false, revealSelected = false, focusList = false } = options;
    const listElement = document.getElementById('tracklist');
    const previousScrollTop = listElement.scrollTop;
    listElement.innerHTML = '';
    const songs = getTracks();

    const isSearching = trackSearchQuery.trim().length > 0;
    const bindActivation = (item, handler) => {
        item.tabIndex = 0;
        item.setAttribute('role', 'button');
        item.addEventListener('click', handler);
        item.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            handler();
        });
    };

    if (tracklistDirectory && !isSearching) {
        const upItem = document.createElement('li');
        upItem.classList.add('tracklist-navigation');
        upItem.textContent = '[UP] ..';
        bindActivation(upItem, () => {
            navigateTracklist(parentDirectory(tracklistDirectory), true);
        });
        listElement.appendChild(upItem);
    }

    const entries = isSearching
        ? searchTracks(songs, trackSearchQuery).map(entry => ({ ...entry, type: 'track', searchResult: true }))
        : getTracklistEntries(songs, tracklistDirectory);

    entries.forEach(entry => {
        const li = document.createElement('li');
        if (entry.type === 'folder') {
            li.classList.add('tracklist-folder');
            li.textContent = `[DIR] ${entry.name}/`;
            li.title = `Ordner ${entry.name}`;
            bindActivation(li, () => navigateTracklist(entry.path, true));
        } else {
            if (entry.searchResult) {
                li.classList.add('tracklist-search-result');
                const title = document.createElement('span');
                title.className = 'track-result-title';
                title.textContent = getTrackDisplayName(entry.song);
                const path = document.createElement('span');
                path.className = 'track-result-path';
                path.textContent = entry.song.path;
                li.append(title, path);
            } else {
                li.textContent = getTrackDisplayName(entry.song);
            }
            li.title = `${entry.song.title} · ${entry.song.path}`;
            li.dataset.trackIndex = entry.index;
            bindActivation(li, () => selectTrack(entry.index));
        }
        listElement.appendChild(li);
    });

    if (isSearching && entries.length === 0) {
        const emptyItem = document.createElement('li');
        emptyItem.classList.add('tracklist-empty');
        emptyItem.textContent = 'NO MATCHING TRACKS · CLEAR SEARCH TO RETURN';
        listElement.appendChild(emptyItem);
    }

    const count = document.getElementById('tracklist-count');
    if (count) {
        if (isSearching) setLabel(count, '', `${entries.length} / ${songs.length}`, ' TRACKS');
        else count.textContent = `${entries.length} ITEMS`;
    }
    const clearButton = document.getElementById('btn-clear-track-search');
    if (clearButton) clearButton.hidden = !isSearching;
    renderTracklistBreadcrumb(isSearching);
    syncTracklistPlaybackState();

    if (scrollToTop) listElement.scrollTop = 0;
    else listElement.scrollTop = previousScrollTop;

    if (revealSelected) {
        const selected = listElement.querySelector('.selected-track');
        if (selected) {
            const listRect = listElement.getBoundingClientRect();
            const selectedRect = selected.getBoundingClientRect();
            // Eine Zeile Luft, damit auch der Nachbar zu sehen ist.
            const above = listRect.top - selectedRect.top;
            const below = selectedRect.bottom - listRect.bottom;
            if (above > 0) listElement.scrollTop -= above + selectedRect.height;
            else if (below > 0) listElement.scrollTop += below + selectedRect.height;
        }
    }
    if (focusList) listElement.querySelector('[role="button"]')?.focus({ preventScroll: true });
}

export function focusTrackSearch() {
    byId('track-search').focus();
}

export function initTracklistPanel({ onSelect }) {
    selectTrack = onSelect;
    const searchInput = byId('track-search');
    const clearButton = byId('btn-clear-track-search');

    searchInput.addEventListener('input', () => {
        trackSearchQuery = searchInput.value;
        renderTracklist({ scrollToTop: true });
    });
    clearButton.addEventListener('click', () => {
        trackSearchQuery = '';
        searchInput.value = '';
        renderTracklist({ scrollToTop: true, revealSelected: true });
        searchInput.focus();
    });
    searchInput.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            if (trackSearchQuery) clearButton.click();
            else searchInput.blur();
        } else if (event.key === 'ArrowDown') {
            const firstResult = document.querySelector('#tracklist li[role="button"]');
            if (firstResult) {
                event.preventDefault();
                firstResult.focus();
            }
        }
    });
}
