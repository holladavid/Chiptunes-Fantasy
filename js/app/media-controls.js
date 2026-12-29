// === js/app/media-controls.js ===
// Verbindet die Systemsteuerung (Sperrbildschirm, Medientasten) mit dem laufenden Stück.

import { MediaSessionController } from '../audio/media-session.js';
import { framesToSeconds } from '../audio/playback-timing.js';
import { hasPlayableTrackData } from '../audio/sndh-track.js';
import { resolveTrackTitle } from '../ui/now-playing-console.js';
import { canSeekActiveTrack, getSubsongCount, state } from './state.js';

const ARTWORK = [{
    src: new URL('./assets/media-session-cover.png', window.location.href).href,
    sizes: '512x512',
    type: 'image/png'
}];
const ALBUMS = {
    c64: 'Chiptunes Fantasy · MOS 6581 SID',
    amiga: 'Chiptunes Fantasy · MOS 8364 Paula',
    atari: 'Chiptunes Fantasy · Yamaha YM2149F'
};

let mediaSession = null;

export function initMediaControls(handlers) {
    mediaSession = new MediaSessionController(handlers);
}

export function clearMediaControls() {
    mediaSession.clear();
}

export function setMediaPlaybackState(playbackState) {
    mediaSession.setPlaybackState(playbackState);
}

export function syncMediaPosition(force = false) {
    if (!(state.trackData.length > 0)) return;
    mediaSession.updatePosition(
        framesToSeconds(state.trackData.length, state.trackData),
        framesToSeconds(state.lastKnownFrame, state.trackData),
        force
    );
}

export function syncMediaTrack(selectedSong) {
    if (!selectedSong || !hasPlayableTrackData(state.trackData)) return;

    const metadata = state.trackData.metadata;
    const subsongCount = getSubsongCount();
    const subsong = subsongCount > 0 ? ` [SUB ${state.currentSubsongIndex}/${subsongCount}]` : '';
    const title = `${resolveTrackTitle(metadata?.name, selectedSong)}${subsong}`;

    mediaSession.setMetadata(title, metadata?.author || '', ALBUMS[state.activeSystem], ARTWORK);
    mediaSession.setSeekable(canSeekActiveTrack());
    syncMediaPosition(true);
}
