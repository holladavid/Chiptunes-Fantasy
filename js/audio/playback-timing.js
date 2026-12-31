import { CHIP_VIEW_LENGTH } from './chip-details.js';

export const DEFAULT_PLAYER_RATE = 50;
export const MASTER_LIMITER_LOOKAHEAD_SECONDS = 0.001;

const VISUAL_AUDIO_FRAME_LOW_BASE = 0x1000000;
const OUTPUT_TIMESTAMP_MAX_AGE_SECONDS = 0.25;
const OUTPUT_TIMESTAMP_MAX_FUTURE_SECONDS = 0.05;

// Float32 kann alle 24-Bit-Integer exakt speichern. High/Low bleibt der
// Sampleframe dadurch auch bei langen Sessions exakt dekodierbar.
export function writeVisualSnapshotAudioFrame(view, audioFrame) {
    const frame = Number.isFinite(audioFrame) ? Math.max(0, Math.floor(audioFrame)) : 0;
    const high = Math.floor(frame / VISUAL_AUDIO_FRAME_LOW_BASE);
    view[view.length - 2] = high;
    view[view.length - 1] = frame - high * VISUAL_AUDIO_FRAME_LOW_BASE;
}

export function readVisualSnapshotAudioFrame(view) {
    if (view?.length !== CHIP_VIEW_LENGTH) return null;
    const high = view[view.length - 2];
    const low = view[view.length - 1];
    if (!Number.isInteger(high) || high < 0 ||
        !Number.isInteger(low) || low < 0 || low >= VISUAL_AUDIO_FRAME_LOW_BASE) {
        return null;
    }
    return high * VISUAL_AUDIO_FRAME_LOW_BASE + low;
}

export function getMasterLimiterDelaySamples(sampleRate) {
    return Math.max(16, Math.round(MASTER_LIMITER_LOOKAHEAD_SECONDS * sampleRate));
}

// Liefert den gerade am Ausgabegeraet hoerbaren AudioContext-Zeitpunkt.
// outputLatency ist der Fallback; baseLatency wird nicht zusaetzlich addiert.
export function getAudibleAudioTime(audioContext, performanceNow) {
    if (!audioContext || !Number.isFinite(audioContext.currentTime)) return null;

    if (typeof audioContext.getOutputTimestamp === 'function') {
        try {
            const timestamp = audioContext.getOutputTimestamp();
            const elapsed = (performanceNow - timestamp.performanceTime) / 1000;
            if (Number.isFinite(timestamp.contextTime) &&
                Number.isFinite(elapsed) && timestamp.performanceTime > 0 &&
                elapsed >= -OUTPUT_TIMESTAMP_MAX_FUTURE_SECONDS &&
                elapsed <= OUTPUT_TIMESTAMP_MAX_AGE_SECONDS) {
                return Math.max(0, timestamp.contextTime + elapsed);
            }
        } catch {
            // Ein unbrauchbarer Browser-Zeitstempel darf die Darstellung nicht stoppen.
        }
    }

    const outputLatency = Number.isFinite(audioContext.outputLatency) && audioContext.outputLatency >= 0
        ? audioContext.outputLatency
        : (Number.isFinite(audioContext.baseLatency) && audioContext.baseLatency >= 0
            ? audioContext.baseLatency
            : 0);
    return Math.max(0, audioContext.currentTime - outputLatency);
}

export function getVisualSnapshotDueAudioFrame(audioContext, performanceNow) {
    if (!audioContext || !Number.isFinite(audioContext.sampleRate) || audioContext.sampleRate <= 0) {
        return Number.POSITIVE_INFINITY;
    }
    const audibleTime = getAudibleAudioTime(audioContext, performanceNow);
    if (!Number.isFinite(audibleTime)) return Number.POSITIVE_INFINITY;
    return audibleTime * audioContext.sampleRate - getMasterLimiterDelaySamples(audioContext.sampleRate);
}

export function getPlayerRate(track) {
    const rate = track?.metadata?.playerRate;
    return Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_PLAYER_RATE;
}

export function framesToSeconds(frames, track) {
    return frames / getPlayerRate(track);
}

export function secondsToFrames(seconds, track) {
    return Math.floor(seconds * getPlayerRate(track));
}

export function formatFrameTime(frames, track) {
    if (!Number.isFinite(frames) || frames <= 0) return '00:00';
    const totalSeconds = Math.floor(framesToSeconds(frames, track));
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

export function isStoredLoopTransition(previousFrame, currentFrame, track) {
    const loopFrame = track?.metadata?.loopFrame;
    return Number.isInteger(loopFrame) && loopFrame >= 0 && loopFrame < track.length &&
        currentFrame === loopFrame && previousFrame >= currentFrame && previousFrame >= track.length - 2;
}
