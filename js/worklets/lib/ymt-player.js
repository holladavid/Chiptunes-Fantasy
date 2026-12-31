// YMT1/YMT2 Universal Tracker sample playback.
// These files contain tracker pattern rows and unsigned 8-bit samples, not YM register frames.

import { YM_EFFECT_KIND } from '../../audio/chip-details.js';

export class YMTPlayer {
    constructor(tracker, outputRate) {
        if (!tracker || !Number.isInteger(tracker.voices) || tracker.voices < 1 || tracker.voices > 4) {
            throw new RangeError('YMT requires one to four voices');
        }
        if (!Number.isFinite(outputRate) || outputRate <= 0) throw new RangeError('Invalid YMT output rate');
        this.tracker = tracker;
        this.outputRate = outputRate;
        this.levels = new Float64Array(tracker.voices);
        this.voices = Array.from({ length: tracker.voices }, () => ({
            running: false,
            sample: null,
            position: 0,
            increment: 0,
            volume: 0,
            loop: false
        }));
    }

    reset() {
        for (const voice of this.voices) {
            voice.running = false;
            voice.sample = null;
            voice.position = 0;
            voice.increment = 0;
            voice.volume = 0;
            voice.loop = false;
        }
        this.levels.fill(0);
    }

    applyFrame(frame) {
        if (!frame) return;
        for (let index = 0; index < this.voices.length; index++) {
            const voice = this.voices[index];
            const offset = index * 4;
            const frequency = (frame[offset + 2] << 8) | frame[offset + 3];
            if (frequency === 0) {
                voice.running = false;
                continue;
            }

            voice.volume = frame[offset + 1] & 63;
            voice.loop = (frame[offset + 1] & 0x40) !== 0;
            voice.increment = frequency * 2 ** this.tracker.frequencyShift / this.outputRate;
            const sampleIndex = frame[offset];
            if (sampleIndex !== 0xFF) {
                voice.sample = this.tracker.samples[sampleIndex] || null;
                voice.position = 0;
                voice.running = !!(voice.sample && voice.sample.data.length > 0);
            }
        }
    }

    describeEffects(visualizer) {
        for (let index = 0; index < this.voices.length; index++) {
            const voice = this.voices[index];
            if (voice.running) visualizer.setEffect(index, YM_EFFECT_KIND.PCM, voice.increment * this.outputRate, 0);
        }
    }

    mixSample() {
        this.levels.fill(0);
        let mixed = 0;
        for (let index = 0; index < this.voices.length; index++) {
            const voice = this.voices[index];
            if (!voice.running || !voice.sample) continue;

            const sample = voice.sample;
            const data = sample.data;
            const size = data.length;
            const position = voice.position;
            const sampleIndex = Math.floor(position);
            if (sampleIndex >= size) {
                voice.running = false;
                continue;
            }

            const nextIndex = sampleIndex + 1 < size ? sampleIndex + 1 : sampleIndex;
            const fraction = position - sampleIndex;
            const value = data[sampleIndex] + (data[nextIndex] - data[sampleIndex]) * fraction;
            const level = value * voice.volume / (64 * this.voices.length);
            this.levels[index] = level;
            mixed += level;

            voice.position = position + voice.increment;
            if (voice.position >= size) {
                if (voice.loop && sample.repeatLength > 0) {
                    const loopStart = size - sample.repeatLength;
                    voice.position = loopStart + (voice.position - size) % sample.repeatLength;
                } else {
                    voice.running = false;
                }
            }
        }
        return mixed;
    }
}
