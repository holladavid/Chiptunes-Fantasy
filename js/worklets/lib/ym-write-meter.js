// Erkennt Timer-Effekte an den Schreibzugriffen auf den YM2149. SNDH-Treiber und VGM-Mitschnitte
// sagen nicht, dass gerade eine SID-Voice oder ein Digidrum läuft; man sieht es nur daran, dass
// ein Lautstärkeregister viel öfter beschrieben wird, als die Musikroutine läuft.

import { YM_EFFECT_KIND } from '../../audio/chip-details.js';

const VIEWS = 4; // Beobachtungsfenster: rund 43 ms, damit auch tiefe SID-Voices sicher erkannt werden
const SHAPE_SLOT = 3;
const PLAYER_RATE_LIMIT = 500; // so oft schreibt keine Musikroutine von sich aus
const SID_VOICE_LEVELS = 4;    // zwei Pegel und ein Wechsel im Fenster; Samples nutzen mehr

function countBits(mask) {
    let count = 0;
    for (; mask; mask &= mask - 1) count++;
    return count;
}

function sum(values) {
    return values.reduce((total, value) => total + value, 0);
}

export class YmWriteMeter {
    constructor() {
        this.writes = Array.from({ length: 4 }, () => new Uint16Array(VIEWS));
        this.timerWrites = Array.from({ length: 4 }, () => new Uint16Array(VIEWS));
        this.levels = Array.from({ length: 4 }, () => new Uint16Array(VIEWS));
        this.seconds = new Float64Array(VIEWS);
        this.index = 0;
    }

    note(register, value, isTimer = false) {
        const slot = register === 13 ? SHAPE_SLOT : register - 8;
        if (slot < 0 || slot > SHAPE_SLOT) return;
        this.writes[slot][this.index]++;
        if (isTimer) this.timerWrites[slot][this.index]++;
        this.levels[slot][this.index] |= 1 << (value & 0x0F);
    }

    describeEffects(visualizer) {
        this.seconds[this.index] = visualizer.seconds;
        const { view } = visualizer;

        let playsSample = false;
        for (let voice = 0; voice < 3; voice++) {
            if (this.effectRate(voice) > 0 && countBits(this.levelMask(voice)) > SID_VOICE_LEVELS) playsSample = true;
        }
        for (let voice = 0; voice < 3; voice++) {
            const hz = this.effectRate(voice);
            const levels = this.levelMask(voice);
            if (hz === 0 || levels <= 1) continue; // ein Timer, der nur Stille schreibt, ist nicht zu hören
            // Ein Sample über alle drei Stimmen bewegt die lauteste kaum; ohne Timer-Beleg zählt sie mit.
            const isSample = countBits(levels) > SID_VOICE_LEVELS || (playsSample && !this.hasTimerWrites(voice));
            const loudest = 31 - Math.clz32(levels);
            visualizer.setEffect(voice, isSample ? YM_EFFECT_KIND.PCM : YM_EFFECT_KIND.SID_VOICE, hz, loudest);
        }

        const shapeHz = this.effectRate(SHAPE_SLOT);
        for (let voice = 0; voice < 3 && shapeHz > 0; voice++) {
            const usesEnvelope = (view[12 + voice] & 0x10) !== 0;
            if (usesEnvelope) visualizer.setEffect(voice, YM_EFFECT_KIND.SYNC_BUZZER, shapeHz, view[17]);
        }

        this.index = (this.index + 1) % VIEWS;
        for (let slot = 0; slot < 4; slot++) {
            this.writes[slot][this.index] = 0;
            this.timerWrites[slot][this.index] = 0;
            this.levels[slot][this.index] = 0;
        }
    }

    hasTimerWrites(slot) {
        return sum(this.timerWrites[slot]) >= 2;
    }

    levelMask(slot) {
        return this.levels[slot].reduce((mask, value) => mask | value, 0);
    }

    effectRate(slot) {
        const seconds = sum(this.seconds);
        if (this.hasTimerWrites(slot)) return sum(this.timerWrites[slot]) / seconds;
        const rate = sum(this.writes[slot]) / seconds;
        return rate >= PLAYER_RATE_LIMIT ? rate : 0;
    }
}
