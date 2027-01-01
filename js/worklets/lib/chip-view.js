// Registerbild eines Klangkerns für die Anzeige. Alle vier Audioblöcke (rund 11 ms) geht eines ab.
// Den Aufbau beschreibt js/audio/chip-details.js.

import {
    CHIP_DETAIL_COUNT, CHIP_DETAIL_OFFSET, CHIP_VIEW_LENGTH, MIX_DETAIL, PAULA_DETAIL, PAULA_SCOPE_POINTS, SID_DETAIL
} from '../../audio/chip-details.js';
import { writeVisualSnapshotAudioFrame } from '../../audio/playback-timing.js';

const BLOCKS_PER_VIEW = 4;
const AUDIBLE_LEVEL = 0.001;
const LOW_BAND_HZ = 140;
const HIGH_BAND_HZ = 3500;

const onePole = (hz) => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);

export class ChipView {
    constructor(port, systemId) {
        this.port = port;
        this.systemId = systemId;
        this.view = new Float32Array(CHIP_VIEW_LENGTH);
        this.details = this.view.subarray(CHIP_DETAIL_OFFSET, CHIP_DETAIL_OFFSET + CHIP_DETAIL_COUNT);
        this.seconds = 0; // Zeitraum, den das fällige Bild abdeckt
        this.lowCoef = onePole(LOW_BAND_HZ);
        this.highCoef = onePole(HIGH_BAND_HZ);
        this.reset();
    }

    reset() {
        this.view.fill(0);
        this.blocks = 0;
        this.samples = 0;
        this.audioFrame = 0;
        this.wasAudible = false;
        this.wasPlaying = false;
        this.low1 = 0;
        this.low2 = 0;
        this.high1 = 0;
        this.high2 = 0;
        this.clearMixPeaks();
    }

    clearMixPeaks() {
        this.lowPeak = 0;
        this.midPeak = 0;
        this.highPeak = 0;
    }

    // Teilt den fertigen Ton in Bass, Mitten und Höhen (zwei RC-Glieder je Grenze).
    measureMix(left, right) {
        const { lowCoef, highCoef } = this;
        for (let i = 0; i < left.length; i++) {
            const mix = right ? (left[i] + right[i]) * 0.5 : left[i];
            this.low1 += (mix - this.low1) * lowCoef;
            this.low2 += (this.low1 - this.low2) * lowCoef;
            this.high1 += (mix - this.high1) * highCoef;
            const aboveOnce = mix - this.high1;
            this.high2 += (aboveOnce - this.high2) * highCoef;
            const high = aboveOnce - this.high2;
            const low = Math.abs(this.low2);
            const mid = Math.abs(mix - this.low2 - high);
            if (low > this.lowPeak) this.lowPeak = low;
            if (mid > this.midPeak) this.midPeak = mid;
            if (Math.abs(high) > this.highPeak) this.highPeak = Math.abs(high);
        }
    }

    // Einmal je Audioblock mit dem fertigen Ton aufrufen; true heißt: Register und Messwerte eintragen
    // und post() rufen. Nach dem Anhalten folgt genau ein letztes Bild.
    isDue(left, right, isPlaying, value) {
        const blockLength = left.length;
        this.measureMix(left, right);
        this.samples += blockLength;
        this.audioFrame = globalThis.currentFrame + blockLength;
        if (++this.blocks % BLOCKS_PER_VIEW !== 0) return false;

        const isAudible = Math.abs(value) > AUDIBLE_LEVEL;
        const isDue = isPlaying || this.wasPlaying || isAudible || this.wasAudible;
        this.seconds = this.samples / sampleRate;
        this.samples = 0;
        this.wasAudible = isAudible;
        this.wasPlaying = isPlaying;
        this.view[1] = isPlaying ? 1 : 0;
        this.view[3] = value;
        return isDue;
    }

    post(position) {
        this.view[0] = this.systemId;
        this.view[2] = position;
        this.details[MIX_DETAIL.LOW] = this.lowPeak;
        this.details[MIX_DETAIL.MID] = this.midPeak;
        this.details[MIX_DETAIL.HIGH] = this.highPeak;
        this.clearMixPeaks();
        writeVisualSnapshotAudioFrame(this.view, this.audioFrame);
        this.port.postMessage(this.view);
    }
}

export class SidView extends ChipView {
    constructor(port) {
        super(port, 0);
        this.lastRegisterWrites = 0;
        this.lastD418Writes = 0;
    }

    send(sid, cpu, clockHz, temperature, position) {
        const { view, details } = this;
        for (let r = 0; r < 29; r++) view[4 + r] = sid.regs[r];

        const d418Writes = this.countSince(sid.d418Writes, this.lastD418Writes);
        const registerWrites = this.countSince(sid.registerWrites, this.lastRegisterWrites);
        this.lastD418Writes = sid.d418Writes;
        this.lastRegisterWrites = sid.registerWrites;

        view[29] = Math.min(255, d418Writes);
        view[30] = cpu.psidSampleActive ? 1 : 0;
        view[31] = Math.floor(sid.voices[2].waveOut8Bit) & 0xFF;
        view[32] = Math.floor(sid.voices[2].env8Bit) & 0xFF;
        view[33] = temperature;
        for (let v = 0; v < 3; v++) {
            view[34 + v] = sid.voices[v].envelope_counter / 255.0;
            view[38 + v] = sid.voices[v].state;
        }
        view[37] = registerWrites / this.seconds;

        details[SID_DETAIL.CUTOFF_HZ] = sid.activeCutoff;
        details[SID_DETAIL.CLOCK_HZ] = clockHz;
        details[SID_DETAIL.DIGI_HZ] = cpu.psidSampleActive
            ? clockHz / cpu.psidSamplePeriod
            : (d418Writes > 2 ? d418Writes / this.seconds : 0);
        this.post(position);
    }

    // Ein neues Stück beginnt wieder bei null.
    countSince(total, previous) {
        return total >= previous ? total - previous : total;
    }
}

const PAULA_SCOPE_RING = 128;
const MODULE_LOAD_ADDRESS = 0x00020000;

// AUDxLC für MOD-Stücke, als läge die Datei ab $020000 im Chip-RAM. XM-Samples haben keine solche
// Adresse, denn Paula könnte sie gar nicht direkt abspielen.
export function moduleSampleAddress(sample) {
    return sample.moduleOffset ? MODULE_LOAD_ADDRESS + sample.moduleOffset : 0;
}

export class PaulaView extends ChipView {
    constructor(port) {
        super(port, 1);
        this.dmaMask = 0;
        this.peaks = new Float32Array(4);
        this.scopeLeft = new Float32Array(PAULA_SCOPE_RING);
        this.scopeRight = new Float32Array(PAULA_SCOPE_RING);
        this.scopeIndex = 0;
    }

    // Summe der beiden Ausgänge vor dem Analogteil; nur die letzten Werte vor dem Bild werden gezeigt.
    traceOutputs(left, right) {
        this.scopeLeft[this.scopeIndex] = left;
        this.scopeRight[this.scopeIndex] = right;
        this.scopeIndex = (this.scopeIndex + 1) % PAULA_SCOPE_RING;
    }

    traceChannel(channel, value) {
        const level = value < 0 ? -value : value;
        if (channel < 4 && level > this.peaks[channel]) this.peaks[channel] = level;
    }

    // isHardwareDma: Der Player schreibt AUDxLC selbst (HIP/COSO). Bei MOD und XM bleibt das Register
    // im Bild 0, denn die Demo wertet Sprünge der DMA-Adresse als neue Note.
    setChannel(channel, address, isHardwareDma, words, period, volume, isActive, stageLevel) {
        const { view, details } = this;
        const offset = 4 + channel * 7;
        const registerAddress = isHardwareDma ? address : 0;
        view[offset] = (registerAddress >> 8) & 0xFF;
        view[offset + 1] = registerAddress & 0xFF;
        view[offset + 2] = (words >> 8) & 0xFF;
        view[offset + 3] = words & 0xFF;
        view[offset + 4] = (period >> 8) & 0xFF;
        view[offset + 5] = period & 0xFF;
        view[offset + 6] = volume & 0xFF;
        view[34 + channel] = stageLevel;
        details[PAULA_DETAIL.ADDRESS + channel] = address;
        this.dmaMask = isActive ? this.dmaMask | (1 << channel) : this.dmaMask & ~(1 << channel);
    }

    // row: Zeile im Pattern oder -1, wenn der Player keine kennt (HIP/COSO).
    send(position, channelCount, filterState, filterOverride, row = -1) {
        const { view, details } = this;
        view[33] = filterState;
        view[38] = filterOverride;
        view[39] = this.dmaMask;
        details[PAULA_DETAIL.CHANNEL_COUNT] = channelCount;
        details[PAULA_DETAIL.ROW] = row;
        for (let c = 0; c < 4; c++) details[PAULA_DETAIL.LEVEL + c] = Math.min(1, this.peaks[c]);
        this.peaks.fill(0);

        const first = this.scopeIndex + PAULA_SCOPE_RING - PAULA_SCOPE_POINTS;
        for (let i = 0; i < PAULA_SCOPE_POINTS; i++) {
            const index = (first + i) % PAULA_SCOPE_RING;
            details[PAULA_DETAIL.SCOPE_LEFT + i] = this.scopeLeft[index];
            details[PAULA_DETAIL.SCOPE_RIGHT + i] = this.scopeRight[index];
        }
        this.post(position);
    }
}
