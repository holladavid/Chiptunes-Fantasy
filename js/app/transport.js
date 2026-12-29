// === js/app/transport.js ===
// Startet, hält an und spult: übersetzt den Zustand in Nachrichten an das aktive Worklet.

import {
    getPaulaNode, getSidNode, getYmNode, resumeAudioContext as resumeContext
} from '../audio/audio-controller.js';
import { framesToSeconds, getPlayerRate, secondsToFrames } from '../audio/playback-timing.js';
import { hasPlayableTrackData, isSndhTrack, isVgmTrack } from '../audio/sndh-track.js';
import { setMediaPlaybackState, syncMediaPosition } from './media-controls.js';
import { setPlaybackState, updateNowPlayingLive } from './playback-view.js';
import { canSeekActiveTrack, state, visualSnapshotQueue } from './state.js';

const NODES = { c64: getSidNode, amiga: getPaulaNode, atari: getYmNode };

function getActiveNode() {
    return NODES[state.activeSystem]();
}

export function resumeAudio() {
    resumeContext().catch(error => console.log('AudioContext resume blockiert:', error));
}

// [Nachricht, Transferliste]
function buildPlayMessage() {
    const track = state.trackData;
    if (state.activeSystem === 'amiga') return [{ type: 'PLAY_TRACK', track }];
    if (state.activeSystem === 'c64') return [{ ...track, startSong: state.currentSubsongIndex || track.startSong || 1 }];

    if (isVgmTrack(track)) {
        const { data, dataOffset, loopOffset, loopSample, totalSamples, masterClock, length } = track;
        const vgm = { data, dataOffset, loopOffset, loopSample, totalSamples, masterClock, length };
        return [{ type: 'PLAY_TRACK', track: vgm }, [data.buffer]];
    }
    if (isSndhTrack(track)) {
        return [{
            type: 'PLAY_TRACK',
            track: track.sndh,
            subtune: state.currentSubsongIndex,
            length: track.length,
            playerRate: getPlayerRate(track),
            format: 'SNDH'
        }];
    }
    return [{
        type: 'PLAY_TRACK',
        track,
        digidrums: track.digidrums,
        masterClock: track.metadata?.masterClock,
        playerRate: getPlayerRate(track),
        loopFrame: track.metadata?.loopFrame || 0,
        format: track.metadata?.type,
        tracker: track.tracker || null
    }];
}

function play(message, transfer) {
    if (state.isPlaying || !hasPlayableTrackData(state.trackData)) return;
    resumeAudio();
    state.isPlaying = true;
    getActiveNode()?.port.postMessage(message, transfer);
    setPlaybackState('playing');
    setMediaPlaybackState('playing');
    syncMediaPosition(true);
}

export function startPlayback() {
    if (state.isPlaying || !hasPlayableTrackData(state.trackData)) return;
    play(...buildPlayMessage());
}

export function resumePlayback() {
    play({ type: 'RESUME_TRACK' });
}

export function stopPlayback() {
    visualSnapshotQueue.clear();
    if (!state.isPlaying) return;
    state.isPlaying = false;

    for (const node of [getYmNode(), getPaulaNode(), getSidNode()]) node?.port.postMessage({ type: 'STOP_TRACK' });

    setPlaybackState('paused');
    state.channelVolumes.fill(0);
    state.sidRegisterWriteRate = 0;
    setMediaPlaybackState(hasPlayableTrackData(state.trackData) ? 'paused' : 'none');
    syncMediaPosition(true);
}

let onSeek = () => {};

// timeline.js zeigt die neue Position an.
export function setSeekListener(listener) {
    onSeek = listener;
}

export function seekToFrame(targetFrame) {
    if (!canSeekActiveTrack() || !Number.isFinite(targetFrame)) return false;
    const node = getActiveNode();
    if (!node) return false;

    const frame = Math.min(Math.max(Math.floor(targetFrame), 0), Math.max(0, state.trackData.length - 1));
    state.lastKnownFrame = frame;
    state.previousFrame = frame;
    node.port.postMessage({ type: 'SEEK_TRACK', frame });
    onSeek(frame);
    updateNowPlayingLive(true);
    syncMediaPosition(true);
    return true;
}

export function seekToSeconds(seconds) {
    if (!Number.isFinite(seconds)) return false;
    return seekToFrame(secondsToFrames(seconds, state.trackData));
}

export function seekBySeconds(offset) {
    if (!Number.isFinite(offset)) return false;
    return seekToSeconds(framesToSeconds(state.lastKnownFrame, state.trackData) + offset);
}
