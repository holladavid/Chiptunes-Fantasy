// === js/app/timeline.js ===
// Zeitanzeige und Positionsregler der Leiste. updateTimeline() läuft in jedem Bild und
// schreibt deshalb nur, was sich geändert hat.

import { framesToSeconds, getPlayerRate } from '../audio/playback-timing.js';
import { hasPlayableTrackData } from '../audio/sndh-track.js';
import { byId } from './dom.js';
import { syncMediaPosition } from './media-controls.js';
import { formatTime, formatTotalTime, updateNowPlayingLive } from './playback-view.js';
import { canSeekActiveTrack, state } from './state.js';
import { seekToFrame } from './transport.js';

const slider = byId('progress-slider');
const currentElement = byId('time-current');
const totalElement = byId('time-total');

let isUserDragging = false;
let lastFrame = -1;
let lastLength = -1;
let lastRate = -1;
let lastSliderPercent = -1;
let lastMediaSecond = -1;

function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
}

export function updateTimeline() {
    updateNowPlayingLive();
    const { trackData, lastKnownFrame } = state;
    if (!state.isPlaying || !hasPlayableTrackData(trackData)) return;

    const totalFrames = trackData.length || 0;
    const rate = getPlayerRate(trackData);
    const changed = lastFrame !== lastKnownFrame || lastLength !== totalFrames || lastRate !== rate;

    if (!isUserDragging && changed) {
        lastFrame = lastKnownFrame;
        lastLength = totalFrames;
        lastRate = rate;
        setText(currentElement, formatTime(lastKnownFrame));
        setText(totalElement, formatTotalTime());

        const percent = totalFrames > 0 ? Math.round((lastKnownFrame / totalFrames) * 1000) / 10 : 0;
        if (lastSliderPercent !== percent) {
            lastSliderPercent = percent;
            slider.value = percent;
        }
    }

    const wholeSecond = framesToSeconds(lastKnownFrame, trackData) | 0;
    if (totalFrames > 0 && lastMediaSecond !== wholeSecond) {
        lastMediaSecond = wholeSecond;
        syncMediaPosition();
    }
}

// Zeigt eine Position sofort an, ohne auf die nächste Meldung des Worklets zu warten.
export function showPosition(frame = 0) {
    if (isUserDragging) return;
    currentElement.textContent = formatTime(frame);
    totalElement.textContent = hasPlayableTrackData(state.trackData) ? formatTotalTime() : '00:00';
    lastSliderPercent = -1;
    slider.value = state.trackData.length > 0 ? (frame / state.trackData.length) * 100 : 0;
}

export function syncSeekable() {
    slider.disabled = !canSeekActiveTrack();
}

export function lockSeeking() {
    slider.disabled = true;
}

export function seekToRatio(ratio) {
    if (state.trackData.length > 0) seekToFrame(Math.floor(ratio * state.trackData.length));
}

export function initTimeline() {
    const endDrag = () => { isUserDragging = false; };
    slider.addEventListener('pointerdown', () => { isUserDragging = true; });
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    slider.addEventListener('input', () => {
        if (state.trackData.length === 0) return;
        const frame = Math.floor((parseFloat(slider.value) / 100) * state.trackData.length);
        currentElement.textContent = formatTime(Math.min(Math.max(frame, 0), state.trackData.length - 1));
    });
    slider.addEventListener('change', () => {
        endDrag();
        seekToRatio(parseFloat(slider.value) / 100);
    });
}
