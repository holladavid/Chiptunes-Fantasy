// CHIPTUNES FANTASY STUDIO: derselbe YM2149, aufgenommen wie im Studio.
//
// Auf dem Mainboard hängen alle drei Stimmen an einem Widerstand, der die Höhen schluckt und laute Stimmen
// gegeneinander drückt. Hier bekommt jede ihren eigenen Kanal und ihren Platz auf der Bühne, die Höhen bleiben
// offen. Digidrums klingen mit ihren vollen acht Bit statt mit 16 Lautstärken. Nur wo ein Stück Samples über
// alle Stimmen zusammensetzt, mischt es weiter wie der ST, denn darauf sind diese Samples berechnet.

import { AtariProcessor } from '../lib/atari-processor.js';
import { HalfBandDecimator } from '../lib/half-band.js';
import { PolyphaseResampler } from '../lib/polyphase-resampler.js';
import { StudioBus } from '../lib/studio-bus.js';
import { LOUDEST_NODE, YM_CONDUCTANCES, YM_LEVELS, nodeVoltage } from '../lib/ym-levels.js';
import { CLOCKS_PER_TICK } from '../lib/ym2149.js';

const OVERSAMPLING = 2;
const VOLUME_A = 8;
const OUTPUT_GAIN = 0.42;
const PAN = [-0.55, 0, 0.55];
const TRACKER_PAN = [-0.5, 0.5, 0.25, -0.25]; // YMT-Dateien haben bis zu vier Stimmen
const TRACKER_GAIN = 2;
const DRUM_LEVEL = 1.6;
const BRIGHTNESS_HZ = 9000;  // nimmt den Rechtecken die Härte, nicht den Glanz
const DRUM_TONE_HZ = 5200;   // glättet die Treppe der Samples

const onePole = (hz, rate) => 1 - Math.exp(-2 * Math.PI * hz / rate);

class YmFantasyProcessor extends AtariProcessor {
    constructor(options) {
        super(options);
        this.decimators = [new HalfBandDecimator(), new HalfBandDecimator()];
        this.bus = new StudioBus(sampleRate, 1);
        this.drums = new Float64Array(3);      // Wert des laufenden Digidrums je Stimme
        this.isDrum = new Uint8Array(3);
    }

    startSound(clockHz) {
        const stepRate = clockHz / CLOCKS_PER_TICK;
        if (clockHz !== this.soundClock) {
            this.soundClock = clockHz;
            this.resampler = new PolyphaseResampler(stepRate, sampleRate * OVERSAMPLING, { channels: 2, isPrefilter: true });
            this.brightness = onePole(BRIGHTNESS_HZ, stepRate);
            this.drumTone = onePole(DRUM_TONE_HZ, stepRate);
        }
        this.resampler.reset();
        for (const decimator of this.decimators) decimator.reset();
        this.bus.reset();
        this.drums.fill(0);
        this.isDrum.fill(0);
        this.sumLeft = this.sumRight = 0;
        this.softLeft = this.softRight = 0;
        this.drumLeft = this.drumRight = 0;
    }

    noteWrite(register, sample) {
        const voice = register - VOLUME_A;
        if (voice < 0 || voice > 2) return;
        this.isDrum[voice] = Number.isNaN(sample) ? 0 : 1;
        this.drums[voice] = this.isDrum[voice] ? sample : 0;
    }

    hold(levels, clocks) {
        let left = 0, right = 0, conductance = 0;
        for (let voice = 0; voice < 3; voice++) {
            if (this.isDrum[voice]) continue;
            if (this.isBare[voice]) {
                conductance += YM_CONDUCTANCES[levels[voice]];
                continue;
            }
            const level = YM_LEVELS[levels[voice]];
            left += level * (1 - PAN[voice]);
            right += level * (1 + PAN[voice]);
        }
        if (conductance > 0) {
            const middle = nodeVoltage(conductance) * (3 / LOUDEST_NODE);
            left += middle;
            right += middle;
        }
        this.sumLeft += left * clocks;
        this.sumRight += right * clocks;
    }

    finishStep() {
        this.softLeft += this.brightness * (this.sumLeft / CLOCKS_PER_TICK - this.softLeft);
        this.softRight += this.brightness * (this.sumRight / CLOCKS_PER_TICK - this.softRight);
        this.sumLeft = this.sumRight = 0;
        let left = 0, right = 0;
        for (let voice = 0; voice < 3; voice++) {
            left += this.drums[voice] * (1 - PAN[voice]);
            right += this.drums[voice] * (1 + PAN[voice]);
        }
        this.drumLeft += this.drumTone * (left - this.drumLeft);
        this.drumRight += this.drumTone * (right - this.drumRight);
        this.resampler.write(this.softLeft + this.drumLeft * DRUM_LEVEL, this.softRight + this.drumRight * DRUM_LEVEL);
    }

    renderHalf() {
        this.runSteps(this.resampler.beginSample());
        this.resampler.processStereo();
    }

    renderChip(frames) {
        const { resampler, decimators } = this;
        for (let i = 0; i < frames; i++) {
            this.renderHalf();
            const firstLeft = resampler.outputL, firstRight = resampler.outputR;
            this.renderHalf();
            this.emit(i, decimators[0].process(firstLeft, resampler.outputL), decimators[1].process(firstRight, resampler.outputR));
            this.trace();
        }
    }

    renderTracker(frames) {
        for (let i = 0; i < frames; i++) {
            const sum = this.player.next();
            const { levels } = this.player;
            let left = 0, right = 0;
            for (let voice = 0; voice < levels.length; voice++) {
                left += levels[voice] * (1 - TRACKER_PAN[voice]);
                right += levels[voice] * (1 + TRACKER_PAN[voice]);
            }
            this.emit(i, left * TRACKER_GAIN, right * TRACKER_GAIN);
            this.traceTracker(sum);
        }
    }

    emit(i, left, right) {
        this.bus.process(left * OUTPUT_GAIN, right * OUTPUT_GAIN);
        this.left[i] = this.bus.left;
        this.right[i] = this.bus.right;
    }
}

registerProcessor('ym-fantasy-processor', YmFantasyProcessor);
