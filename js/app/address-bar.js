// === js/app/address-bar.js ===
// Hält Adresszeile und Fenstertitel beim laufenden Stück und gibt den Link weiter.
// Aufbau und Auslesen der Adressen: js/ui/track-link.js

import { findExhibit } from '../content/exhibits.js';
import { bootFileName, buildMuseumHash, buildTrackHash, findLinkedTrack, parseMuseumHash, parseTrackHash } from '../ui/track-link.js';
import { getHistoryTitle } from './effect-history.js';
import { trackRegistry } from '../../tracks/index.js';
import { byId, setLabel } from './dom.js';
import { getDefaultSubsong, getTracks, state } from './state.js';

const DEFAULT_TITLE = document.title;
let copyLinkResetTimer = null;

export function getAddressLink() {
    return parseTrackHash(window.location.hash);
}

// Die Adresse im Museum oder null. Ein unbekanntes Exponat führt in die Halle.
export function getMuseumPlace() {
    const place = parseMuseumHash(window.location.hash);
    return place && !findExhibit(place) ? '' : place;
}

// Die Adresse des laufenden Stücks, auch wenn gerade das Museum in der Adresszeile steht
export function getTrackHash() {
    const song = getTracks()[state.loadedTrackIndex];
    return buildTrackHash({
        system: state.activeSystem,
        path: song?.path,
        song: song && state.currentSubsongIndex !== getDefaultSubsong() ? state.currentSubsongIndex : null
    });
}

function getTitle() {
    if (state.museumPlace === null) return state.loadedTrackIndex >= 0 ? `${state.currentTrackTitle} · Chiptunes Fantasy` : DEFAULT_TITLE;
    const exhibit = findExhibit(state.museumPlace);
    return `${exhibit ? `${getHistoryTitle(exhibit.story)} · ` : ''}Museum der Demo-Effekte · Chiptunes Fantasy`;
}

export function syncAddressBar() {
    const hash = state.museumPlace === null ? getTrackHash() : buildMuseumHash(state.museumPlace);
    try {
        if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash);
    } catch {
        // Safari begrenzt schnelle Adresswechsel. Der nächste Titel aktualisiert sie wieder.
    }
    document.title = getTitle();
    syncCopyLinkButton();
}

// LOAD "COMMANDO",8,1 auf dem Boot-Screen, wenn die Adresse ein Stück oder ein Exponat nennt.
export function syncBootLink() {
    const link = getAddressLink();
    const tracks = trackRegistry[link?.system];
    const track = tracks?.[findLinkedTrack(tracks, link.path)];
    const place = getMuseumPlace();
    const file = place === null ? track && bootFileName(track.path) : ['MUSEUM', place.toUpperCase()].filter(Boolean).join('/');
    const element = byId('boot-link');
    element.textContent = file ? `LOAD "${file}",8,1` : '';
    element.hidden = !file;
}

export function syncCopyLinkButton(message = '') {
    const button = byId('btn-copy-link');
    clearTimeout(copyLinkResetTimer);
    button.disabled = state.loadedTrackIndex < 0;
    if (message) button.textContent = `[ ${message} ]`;
    else setLabel(button, '[ COPY ', 'LINK', ' ]');
    if (message) copyLinkResetTimer = setTimeout(syncCopyLinkButton, 2000);
}

// Gibt die Adresse in der Adresszeile weiter; report bekommt, was auf der Taste stehen soll.
export async function shareAddress(report) {
    const url = window.location.href;
    // Handys: Teilen-Menü des Systems. Desktop: Zwischenablage.
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
        try {
            await navigator.share({ title: document.title, url });
            return;
        } catch (err) {
            if (err?.name === 'AbortError') return;
        }
    }
    try {
        await navigator.clipboard.writeText(url);
        report('LINK COPIED');
    } catch {
        report('USE ADDRESS BAR');
    }
}

export function shareTrackLink() {
    if (state.loadedTrackIndex >= 0) shareAddress(syncCopyLinkButton);
}
