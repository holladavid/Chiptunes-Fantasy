import test from 'node:test';
import assert from 'node:assert/strict';

import {
    formatFrameTime,
    framesToSeconds,
    getPlayerRate,
    getAudibleAudioTime,
    getMasterLimiterDelaySamples,
    getVisualSnapshotDueAudioFrame,
    isStoredLoopTransition,
    readVisualSnapshotAudioFrame,
    secondsToFrames,
    writeVisualSnapshotAudioFrame
} from '../js/audio/playback-timing.js';

test('non-50-Hz metadata drives timeline, seeking and Media Session time values', () => {
    const track = { length: 600, metadata: { playerRate: 60 } };
    assert.equal(getPlayerRate(track), 60);
    assert.equal(framesToSeconds(150, track), 2.5);
    assert.equal(secondsToFrames(2.5, track), 150);
    assert.equal(formatFrameTime(600, track), '00:10');
    assert.equal(formatFrameTime(6000, track), '01:40');
});

test('missing or invalid player rates retain the 50 Hz compatibility default', () => {
    assert.equal(getPlayerRate({}), 50);
    assert.equal(getPlayerRate({ metadata: { playerRate: 0 } }), 50);
    assert.equal(getPlayerRate({ metadata: { playerRate: Infinity } }), 50);
    assert.equal(formatFrameTime(100, {}), '00:02');
});

test('stored loop transitions are distinguished from other frame jumps', () => {
    const track = { length: 100, metadata: { loopFrame: 5 } };
    assert.equal(isStoredLoopTransition(99, 5, track), true);
    assert.equal(isStoredLoopTransition(98, 5, track), true);
    assert.equal(isStoredLoopTransition(99, 0, track), false);
    assert.equal(isStoredLoopTransition(50, 5, track), false);
    assert.equal(isStoredLoopTransition(99, 5, { length: 100 }), false);
});

test('visual snapshot audio frames survive Float32 transport exactly', () => {
    const frames = [0, 128, 16777215, 16777216, 16777216 * 313 + 1234567];
    for (const length of [42, 43]) {
        const view = new Float32Array(length);
        for (const frame of frames) {
            writeVisualSnapshotAudioFrame(view, frame);
            assert.equal(readVisualSnapshotAudioFrame(view), frame);
        }
    }
    assert.equal(readVisualSnapshotAudioFrame(new Float32Array(40)), null);
    assert.equal(readVisualSnapshotAudioFrame(new Float32Array(41)), null);
});

test('output timestamps interpolate the audible position onto the animation clock', () => {
    const context = {
        currentTime: 12.1,
        outputLatency: 0.032,
        getOutputTimestamp: () => ({ contextTime: 12, performanceTime: 1000 })
    };
    assert.ok(Math.abs(getAudibleAudioTime(context, 1016) - 12.016) < 1e-12);
});

test('audio output fallback uses outputLatency once and rejects stale timestamps', () => {
    const context = {
        currentTime: 10,
        baseLatency: 0.01,
        outputLatency: 0.032,
        getOutputTimestamp: () => ({ contextTime: 2, performanceTime: 1000 })
    };
    assert.ok(Math.abs(getAudibleAudioTime(context, 2000) - 9.968) < 1e-12);
    context.getOutputTimestamp = undefined;
    assert.ok(Math.abs(getAudibleAudioTime(context, 2000) - 9.968) < 1e-12);
    context.outputLatency = undefined;
    assert.ok(Math.abs(getAudibleAudioTime(context, 2000) - 9.99) < 1e-12);
});

test('visual due frames include the rounded master limiter delay at 44.1 and 48 kHz', () => {
    for (const sampleRate of [44100, 48000]) {
        const context = { currentTime: 1, sampleRate, outputLatency: 0 };
        const expectedDelay = sampleRate === 44100 ? 44 : 48;
        assert.equal(getMasterLimiterDelaySamples(sampleRate), expectedDelay);
        assert.equal(getVisualSnapshotDueAudioFrame(context, 0), sampleRate - expectedDelay);
    }
    assert.equal(getVisualSnapshotDueAudioFrame(null, 0), Number.POSITIVE_INFINITY);
});
