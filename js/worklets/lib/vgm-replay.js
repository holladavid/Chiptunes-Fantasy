// Streaming VGM YM2149 renderer. Register writes retain their 44.1 kHz
// timestamps; no 50 Hz frame quantization or STE/DMA device is involved.

import { AtariAnalogFilter, StfOutputRC } from './dsp-utils.js';
import { YM2149Core } from './ym2149-core.js';
import { TwoStagePolyphaseResampler } from './polyphase-resampler.js';

const VGM_SAMPLE_RATE = 44_100;
const DIGI_HOLD_CYCLES = 0.24;

export class VgmPlaybackError extends Error {
    constructor(code, message) {
        super(message);
        this.name = 'VgmPlaybackError';
        this.code = code;
    }
}

function requireBytes(data, offset, length) {
    if (offset < 0 || offset + length > data.length) {
        throw new VgmPlaybackError('TRUNCATED_STREAM', 'VGM-Datenstrom endet unerwartet.');
    }
}

export class VgmRenderer {
    constructor(track, options = {}) {
        if (!(track?.data instanceof Uint8Array)) throw new TypeError('VGM bytes are required');
        const sampleRate = options.sampleRate;
        if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 384000) {
            throw new RangeError('sampleRate must be an integer from 8000 through 384000');
        }
        const clock = track.masterClock || track.metadata?.masterClock;
        if (!Number.isFinite(clock) || clock <= 0) throw new RangeError('A positive YM2149 clock is required');

        this.data = track.data;
        this.offset = track.dataOffset;
        this.loopOffset = track.loopOffset;
        this.loopSample = track.loopSample;
        this.totalSamples = track.totalSamples || track.length;
        this.autoLoop = options.autoLoop !== false;
        this.clock = clock;
        this.cyclesPerVgmSample = clock / VGM_SAMPLE_RATE;
        this.core = new YM2149Core(clock);
        this.stfRc = new StfOutputRC(clock);
        this.resampler = new TwoStagePolyphaseResampler(clock, sampleRate, {
            attenuation: 96,
            passbandHz: 20000,
            maximumStopbandHz: sampleRate * 0.5,
        });
        this.analogOut = new AtariAnalogFilter(sampleRate);
        this.cyclePosition = 0;
        this.timeBase = 0;
        this.vgmTime = 0;
        this.currentFrame = 0;
        this.writeCount = 0;
        this.loopCount = 0;
        this.finished = false;
        this.lastDigiCycles = new Float64Array(3);
        this.lastDigiCycles.fill(Number.NEGATIVE_INFINITY);
    }

    get digiStreamMask() {
        let mask = 0;
        const holdCycles = this.clock * DIGI_HOLD_CYCLES;
        for (let voice = 0; voice < 3; voice++) {
            if (this.cyclePosition - this.lastDigiCycles[voice] <= holdCycles) mask |= 1 << voice;
        }
        return mask;
    }

    processCommands() {
        let commandsAtCycle = 0;
        while (!this.finished) {
            const commandTime = this.timeBase + this.vgmTime * this.cyclesPerVgmSample;
            if (commandTime > this.cyclePosition) break;
            if (++commandsAtCycle > 1_000_000) {
                throw new VgmPlaybackError('ZERO_TIME_LOOP', 'VGM-Schleife ohne Zeitfortschritt erkannt.');
            }

            requireBytes(this.data, this.offset, 1);
            const command = this.data[this.offset++];
            if (command === 0xA0) {
                requireBytes(this.data, this.offset, 2);
                const register = this.data[this.offset++];
                const value = this.data[this.offset++];
                this.core.writeRegister(register, value);
                if (register >= 8 && register <= 10) this.lastDigiCycles[register - 8] = this.cyclePosition;
                this.writeCount++;
            } else if (command === 0x61) {
                requireBytes(this.data, this.offset, 2);
                this.vgmTime += this.data[this.offset] | (this.data[this.offset + 1] << 8);
                this.offset += 2;
                this.currentFrame = this.vgmTime;
            } else if (command === 0x62) {
                this.vgmTime += 735;
                this.currentFrame = this.vgmTime;
            } else if (command === 0x63) {
                this.vgmTime += 882;
                this.currentFrame = this.vgmTime;
            } else if (command >= 0x70 && command <= 0x7F) {
                this.vgmTime += (command & 0x0F) + 1;
                this.currentFrame = this.vgmTime;
            } else if (command === 0x66) {
                if (this.autoLoop && this.loopOffset !== null && this.loopSample !== null) {
                    this.offset = this.loopOffset;
                    this.vgmTime = this.loopSample;
                    this.currentFrame = this.loopSample;
                    this.timeBase = this.cyclePosition - this.vgmTime * this.cyclesPerVgmSample;
                    this.loopCount++;
                } else {
                    this.finished = true;
                    this.currentFrame = this.totalSamples;
                }
            } else {
                throw new VgmPlaybackError(
                    'UNSUPPORTED_COMMAND',
                    `Nicht unterstützter VGM-Befehl 0x${command.toString(16).padStart(2, '0')}.`
                );
            }
        }
    }

    renderSample() {
        const cycles = this.resampler.beginSample();
        for (let index = 0; index < cycles; index++) {
            this.processCommands();
            const mixed = this.core.clockCycle();
            this.resampler.write(this.stfRc.process(mixed));
            this.cyclePosition++;
        }
        return this.analogOut.process(this.resampler.process());
    }

    renderIdleSample() {
        return this.analogOut.process(0);
    }

    dispose() {
        this.core.writeRegister(8, 0);
        this.core.writeRegister(9, 0);
        this.core.writeRegister(10, 0);
        this.finished = true;
    }
}
