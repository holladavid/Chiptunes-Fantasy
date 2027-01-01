// === js/visuals/dj/track-monitor.js ===
// Ohren des Scene DJ: Pegel, Anschläge und Takt des laufenden Stücks.
//
// Alles beruht auf Werten, die der Klangkern gemessen hat (js/audio/chip-details.js). Register sagen
// nur, was der Player verlangt; ob und wie stark man es hört, sagt erst der Ton.

import { MIX_DETAIL, PAULA_DETAIL, SID_DETAIL, YM_DETAIL } from '../../audio/chip-details.js';
import { BeatClock } from './beat-clock.js';
import { OnsetDetector } from './onset-detector.js';

export const BEAT_LEVEL = Object.freeze({
    NONE: 0,
    SOFT: 1,
    MEDIUM: 2,
    HARD: 3
});

const MEDIUM_BEAT_STRENGTH = 1.0 / 3.0;
const HARD_BEAT_STRENGTH = 2.0 / 3.0;
const BEAT_DECAY = 15.0; // je Sekunde

const CHANNELS = 4;
const ATTACK = 20.0;     // je Sekunde
const RELEASE = 6.0;

// Bass, Mitten, Höhen: Bassdrum und Snare zählen mehr als Melodietöne.
const MIX_WEIGHTS = [1.0, 0.6, 0.8];

// Kanalpegel vergleicht der DJ mit dem lautesten Kanal des Stücks: Ein leise abgemischtes Stück
// soll die Bühne genauso bewegen wie ein lautes.
const LOUDEST_SECONDS = 20.0;
const QUIETEST_REFERENCE = 0.15;
const LOUDNESS_EXPONENT = 0.6; // halber Pegel klingt nicht halb so laut

const BARLINE_TOLERANCE = 0.07; // so früh darf ein Schlag vor dem Taktstrich liegen
const OFFBEAT_STEPS = [1, 2, 3, 2];

function clamp01(value) {
    return Number.isFinite(value) ? Math.max(0.0, Math.min(1.0, value)) : 0.0;
}

export function getBeatLevel(strength) {
    if (strength <= 0.0) return BEAT_LEVEL.NONE;
    if (strength >= HARD_BEAT_STRENGTH) return BEAT_LEVEL.HARD;
    if (strength >= MEDIUM_BEAT_STRENGTH) return BEAT_LEVEL.MEDIUM;
    return BEAT_LEVEL.SOFT;
}

export class TrackInfo {
    constructor() {
        this.system = 'c64';
        this.sessionId = -1;
        this.isPlaying = false;
    }
}

export class TrackDynamics {
    constructor() {
        this.masterEnergy = new Float32Array(1);   // Mittel der Kanalpegel
        this.channelSmooth = new Float32Array(CHANNELS);

        // Anschläge im fertigen Ton
        this.beatStarted = false;                  // Einmalereignis
        this.beatCount = 0;                        // siehe countBeat()
        this.beatStrength = 0.0;
        this.beatLevel = BEAT_LEVEL.NONE;
        this.beatEnvelope = new Float32Array(1);   // springt auf 1 und klingt ab
        this.beatImpulse = new Float32Array(1);    // Hüllkurve mal Stärke
        this.transientPulse = new Float32Array(1); // Anstieg des Tons in diesem Moment
        this.barStarted = false;                   // Taktstrich, auch ohne Anschlag; ohne Takt: jeder Anschlag

        // Anschläge je Stimme
        this.channelBeatStarted = new Uint8Array(CHANNELS);
        this.channelBeatStrength = new Float32Array(CHANNELS);
        this.channelBeatLevel = new Uint8Array(CHANNELS);
        this.channelBeatEnvelope = new Float32Array(CHANNELS);
        this.channelBeatImpulse = new Float32Array(CHANNELS);

        this.rawEnergyState = 'playing';
    }

    clearBeats() {
        this.beatStarted = false;
        this.barStarted = false;
        this.beatStrength = 0.0;
        this.beatLevel = BEAT_LEVEL.NONE;
        this.beatEnvelope[0] = 0.0;
        this.beatImpulse[0] = 0.0;
        this.transientPulse[0] = 0.0;
        this.channelBeatStarted.fill(0);
        this.channelBeatStrength.fill(0);
        this.channelBeatLevel.fill(BEAT_LEVEL.NONE);
        this.channelBeatEnvelope.fill(0);
        this.channelBeatImpulse.fill(0);
        this.rawEnergyState = 'playing';
    }
}

// Unterhalb dieser Werte spielt das Stück ruhig, darüber baut es auf oder ist auf dem Höhepunkt.
const BUILDUP_ENERGY = 0.38;
const CLIMAX_ENERGY = 0.6;

export class TrackMonitor {
    constructor() {
        this.info = new TrackInfo();
        this.dynamics = new TrackDynamics();
        this.clock = new BeatClock();
        this.mixOnsets = new OnsetDetector(MIX_WEIGHTS);
        this.channelOnsets = Array.from({ length: CHANNELS }, () => new OnsetDetector([1.0]));
        this.mix = new Float32Array(MIX_WEIGHTS.length);
        this.levels = new Float32Array(CHANNELS);
        this.channelLevel = new Float32Array(1);
        this.reset();
    }

    // Ein Stück- oder Systemwechsel nimmt nichts vom vorherigen Stück mit.
    reset() {
        this.clock.reset();
        this.mixOnsets.reset();
        for (const onsets of this.channelOnsets) onsets.reset();
        this.levels.fill(0);
        this.loudestChannel = QUIETEST_REFERENCE;
        this.sinceBar = Infinity;
        this.bars = 0;
        this.isBarCounted = true;
        this.offbeat = 0;
        this.dynamics.channelSmooth.fill(0);
        this.dynamics.masterEnergy[0] = 0.0;
        this.dynamics.beatCount = 0;
        this.dynamics.clearBeats();
    }

    // details: Messwerte des Klangkerns. Fehlen sie, hört der DJ auf die Kanalpegel.
    update(channelVolumes, dt, chipRegs, details = null) {
        const safeDt = Number.isFinite(dt) && dt > 0.0 ? Math.min(dt, 0.1) : 0.0;
        const channelCount = this.info.system === 'amiga' ? 4 : 3;

        this.readLevels(channelCount, channelVolumes, chipRegs, details);
        this.followEnergy(channelCount, safeDt);
        if (!this.info.isPlaying) {
            this.dynamics.clearBeats();
            return;
        }

        this.hearMix(channelCount, safeDt, details);
        this.hearChannels(channelCount, safeDt);

        const energy = this.dynamics.masterEnergy[0];
        if (energy > CLIMAX_ENERGY && this.dynamics.beatImpulse[0] > MEDIUM_BEAT_STRENGTH) this.dynamics.rawEnergyState = 'climax';
        else this.dynamics.rawEnergyState = energy > BUILDUP_ENERGY ? 'buildup' : 'playing';
    }

    // Hörbarer Pegel jeder Stimme, linear von 0 bis 1.
    readLevels(channelCount, channelVolumes, chipRegs, details) {
        const { levels } = this;
        const { system } = this.info;
        levels.fill(0);
        for (let i = 0; i < channelCount; i++) {
            if (details && system === 'amiga') levels[i] = clamp01(details[PAULA_DETAIL.LEVEL + i]);
            else if (details && system === 'atari') levels[i] = clamp01(details[YM_DETAIL.LEVEL + i]);
            else levels[i] = clamp01(channelVolumes ? channelVolumes[i] : 0.0);
        }
        // Beim SID kennt das Bild nur die Hüllkurven. Ohne Wellenform bleibt eine Stimme trotzdem stumm,
        // und die Gesamtlautstärke wirkt auf alle, solange sie nicht selbst Samples abspielt.
        if (details && system === 'c64' && chipRegs) {
            const master = details[SID_DETAIL.DIGI_HZ] > 0 ? 1.0 : (chipRegs[24] & 0x0F) / 15.0;
            for (let i = 0; i < channelCount; i++) {
                if ((chipRegs[i * 7 + 4] & 0xF0) === 0) levels[i] = 0.0;
                levels[i] *= master;
            }
        }
    }

    followEnergy(channelCount, dt) {
        const { levels, dynamics } = this;
        this.loudestChannel = Math.max(QUIETEST_REFERENCE, this.loudestChannel * Math.exp(-dt / LOUDEST_SECONDS));
        for (let i = 0; i < channelCount; i++) this.loudestChannel = Math.max(this.loudestChannel, levels[i]);

        const attack = 1.0 - Math.exp(-ATTACK * dt);
        const release = 1.0 - Math.exp(-RELEASE * dt);
        const smooth = dynamics.channelSmooth;
        let sum = 0.0;
        for (let i = 0; i < CHANNELS; i++) {
            if (i >= channelCount) {
                smooth[i] = 0.0;
                continue;
            }
            const loudness = (levels[i] / this.loudestChannel) ** LOUDNESS_EXPONENT;
            smooth[i] = clamp01(smooth[i] + (loudness - smooth[i]) * (loudness > smooth[i] ? attack : release));
            sum += smooth[i];
        }
        dynamics.masterEnergy[0] = sum / channelCount;
    }

    hearMix(channelCount, dt, details) {
        const { mix, mixOnsets, clock, dynamics } = this;
        if (details) {
            mix[0] = details[MIX_DETAIL.LOW];
            mix[1] = details[MIX_DETAIL.MID];
            mix[2] = details[MIX_DETAIL.HIGH];
        } else {
            mix.fill(0);
            for (let i = 0; i < channelCount; i++) mix[1] = Math.max(mix[1], this.levels[i]);
        }

        mixOnsets.update(mix, dt);
        const playedRow = details && this.info.system === 'amiga' ? details[PAULA_DETAIL.ROW] : -1;
        clock.update(mixOnsets.rise, mixOnsets.rises[0], dt, playedRow);
        this.sinceBar += dt;
        if (clock.isBar) {
            const wasEarlyHit = this.isBarCounted && this.sinceBar < clock.beatSeconds;
            if (!wasEarlyHit) this.isBarCounted = false;
            this.sinceBar = 0.0;
        }

        dynamics.beatStarted = mixOnsets.started;
        dynamics.barStarted = clock.isRunning ? clock.isBar : mixOnsets.started;
        if (mixOnsets.started) {
            dynamics.beatEnvelope[0] = 1.0;
            this.countBeat();
        } else {
            dynamics.beatEnvelope[0] *= Math.exp(-dt * BEAT_DECAY);
        }
        if (mixOnsets.started || mixOnsets.grew) {
            dynamics.beatStrength = mixOnsets.strength;
            dynamics.beatLevel = getBeatLevel(mixOnsets.strength);
        }
        dynamics.beatImpulse[0] = dynamics.beatEnvelope[0] * dynamics.beatStrength;
        dynamics.transientPulse[0] = mixOnsets.started ? 1.0 : clamp01(mixOnsets.rise);
    }

    // beatCount ist genau beim ersten Anschlag eines Takts durch vier teilbar, bei jedem zweiten Takt
    // durch acht und so weiter. „Jeder vierte Beat" heißt für einen Effekt also: einmal je Takt.
    // Solange die Uhr noch kein Tempo hat, zählt jeder Anschlag.
    countBeat() {
        const { clock, dynamics } = this;
        if (!clock.isRunning) {
            dynamics.beatCount++;
            this.bars = Math.floor(dynamics.beatCount / 4);
            return;
        }
        const isEarly = this.isBarCounted && this.sinceBar > clock.beatSeconds * 4 - BARLINE_TOLERANCE;
        if (!this.isBarCounted || isEarly) {
            this.isBarCounted = true;
            if (isEarly) this.sinceBar = 0.0;
            this.bars++;
            this.offbeat = 0;
            dynamics.beatCount = this.bars * 4;
            return;
        }
        dynamics.beatCount = this.bars * 4 + OFFBEAT_STEPS[this.offbeat];
        this.offbeat = (this.offbeat + 1) % OFFBEAT_STEPS.length;
    }

    hearChannels(channelCount, dt) {
        const { dynamics, channelLevel } = this;
        for (let i = 0; i < channelCount; i++) {
            const onsets = this.channelOnsets[i];
            channelLevel[0] = this.levels[i];
            onsets.update(channelLevel, dt);
            dynamics.channelBeatStarted[i] = onsets.started ? 1 : 0;
            if (onsets.started) dynamics.channelBeatEnvelope[i] = 1.0;
            else dynamics.channelBeatEnvelope[i] *= Math.exp(-dt * BEAT_DECAY);
            if (onsets.started || onsets.grew) {
                dynamics.channelBeatStrength[i] = onsets.strength;
                dynamics.channelBeatLevel[i] = getBeatLevel(onsets.strength);
            }
            dynamics.channelBeatImpulse[i] = dynamics.channelBeatEnvelope[i] * dynamics.channelBeatStrength[i];
        }
    }
}
