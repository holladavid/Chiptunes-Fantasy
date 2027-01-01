// === js/app/address-bar.js ===
// Hält Adresszeile und Fenstertitel beim laufenden Stück und gibt den Link weiter.
// Aufbau und Auslesen der Adressen: js/ui/track-link.js

import { bootFileName, buildTrackHash, findLinkedTrack, parseTrackHash } from '../ui/track-link.js';
import { trackRegistry } from '../../tracks/index.js';
import { byId, setLabel } from './dom.js';
import { getDefaultSubsong, getTracks, state } from './state.js';

const DEFAULT_TITLE = document.title;
let copyLinkResetTimer = null;

export function getAddressLink() {
    return parseTrackHash(window.location.hash);
}

export function syncAddressBar() {
    const song = getTracks()[state.loadedTrackIndex];
    const hash = buildTrackHash({
        system: state.activeSystem,
        path: song?.path,
        song: song && state.currentSubsongIndex !== getDefaultSubsong() ? state.currentSubsongIndex : null
    });
    try {
        if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash);
    } catch {
        // Safari begrenzt schnelle Adresswechsel. Der nächste Titel aktualisiert sie wieder.
    }
    document.title = song ? `${state.currentTrackTitle} · Chiptunes Fantasy` : DEFAULT_TITLE;
    syncCopyLinkButton();
}

// LOAD "COMMANDO",8,1 auf dem Boot-Screen, wenn die Adresse ein Stück nennt.
export function syncBootLink() {
    const link = getAddressLink();
    const tracks = trackRegistry[link?.system];
    const track = tracks?.[findLinkedTrack(tracks, link.path)];
    const element = byId('boot-link');
    element.textContent = track ? `LOAD "${bootFileName(track.path)}",8,1` : '';
    element.hidden = !track;
}

export function syncCopyLinkButton(message = '') {
    const button = byId('btn-copy-link');
    clearTimeout(copyLinkResetTimer);
    button.disabled = state.loadedTrackIndex < 0;
    if (message) button.textContent = `[ ${message} ]`;
    else setLabel(button, '[ COPY ', 'LINK', ' ]');
    if (message) copyLinkResetTimer = setTimeout(syncCopyLinkButton, 2000);
}

export async function shareTrackLink() {
    if (state.loadedTrackIndex < 0) return;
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
        syncCopyLinkButton('LINK COPIED');
    } catch {
        syncCopyLinkButton('USE ADDRESS BAR');
    }
}
