// Spielt YMT1- und YMT2-Dateien. Sie enthalten keine Register, sondern die Zeilen eines Trackers mit bis zu
// vier Stimmen und 8-Bit-Samples. Der Chip selbst ruht dabei.

import { YM_EFFECT_KIND } from '../../audio/chip-details.js';
import { ST_YM_CLOCK } from './atari-timing.js';

export class YmtPlayer {
    constructor(msg, outputRate) {
        const { tracker } = msg;
        if (!tracker || !Number.isInteger(tracker.voices) || tracker.voices < 1 || tracker.voices > 4) {
            throw new RangeError('YMT requires one to four voices');
        }
        if (!Number.isFinite(outputRate) || outputRate <= 0) throw new RangeError('Invalid YMT output rate');
        this.tracker = tracker;
        this.frames = msg.track;
        this.loopFrame = msg.loopFrame > 0 && msg.loopFrame < this.frames.length ? Math.trunc(msg.loopFrame) : 0;
        this.playerRate = msg.playerRate > 0 ? msg.playerRate : 50;
        this.outputRate = outputRate;
        this.clockHz = ST_YM_CLOCK;
        this.levels = new Float64Array(tracker.voices); // der Anteil jeder Stimme am letzten Sample
        this.voices = Array.from({ length: tracker.voices }, () => ({
            running: false, sample: null, position: 0, increment: 0, volume: 0, loop: false
        }));
        this.rewind(0);
    }

    get canSeek() { return true; }

    rewind(frame) {
        this.position = frame;
        this.samplesLeft = 0;
        for (const voice of this.voices) voice.running = false;
        this.levels.fill(0);
    }

    seekTo(frame) {
        this.rewind(Math.min(frame, this.frames.length - 1));
        return 0;
    }

    playFrame(frame) {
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

    report() {
        return { isSndh: false, timerSource: 'YMT', timerHz: this.playerRate, masterClock: this.clockHz };
    }

    // Das nächste Sample der Ausgabe als Summe aller Stimmen
    next() {
        if (--this.samplesLeft < 0) {
            this.samplesLeft += this.outputRate / this.playerRate;
            this.playFrame(this.frames[this.position]);
            if (++this.position >= this.frames.length) this.position = this.loopFrame;
        }

        this.levels.fill(0);
        let mixed = 0;
        for (let index = 0; index < this.voices.length; index++) {
            const voice = this.voices[index];
            if (!voice.running) continue;
            const { data, repeatLength } = voice.sample;
            const at = Math.floor(voice.position);
            if (at >= data.length) {
                voice.running = false;
                continue;
            }

            const following = data[Math.min(at + 1, data.length - 1)];
            const value = data[at] + (following - data[at]) * (voice.position - at);
            const level = value * voice.volume / (64 * this.voices.length);
            this.levels[index] = level;
            mixed += level;

            voice.position += voice.increment;
            if (voice.position >= data.length) {
                if (voice.loop && repeatLength > 0) voice.position = data.length - repeatLength + (voice.position - data.length) % repeatLength;
                else voice.running = false;
            }
        }
        return mixed;
    }
}
