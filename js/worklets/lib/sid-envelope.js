// Hüllkurvengenerator von 6581 und 8580, Takt für Takt.
//
// Ein 15-Bit-Zähler läuft ständig durch und wird nur zurückgesetzt, wenn er die Periode der laufenden
// Phase genau trifft. Wird die Periode kürzer, während der Zähler schon darüber ist, muss er erst
// einmal ganz herum: Das ist der bekannte ADSR-Fehler, mit dem viele Player rechnen. In Decay und
// Release teilt ein zweiter Zähler die Schritte weiter auf; sein Teiler wechselt, sobald die Hüllkurve
// einen der festen Werte erreicht, gleich in welcher Richtung.
//
// Die Verzögerungen sind an ENV3 gemessen: GATE wirkt nach zwei Takten, ein Schritt erscheint zwei
// Takte nach dem Treffer, bei einem Teiler über eins einen Takt später, und neue Zeiten in AD und SR
// gelten ab dem übernächsten Takt.

export const SID_ENV_ATTACK = 0;
export const SID_ENV_DECAY = 1;
export const SID_ENV_RELEASE = 2;

// Takte je Schritt für die 16 Zeiten von Attack, Decay und Release; es sind Abgriffe desselben Zählers.
export const RATE_COUNTER_PERIOD = new Uint16Array([9, 32, 63, 95, 149, 220, 267, 313, 392, 977, 1954, 3126, 3907, 11720, 19532, 31251]);

// Im Chip ist der Zähler ein Schieberegister mit 15 Bit; der Zustand null kommt darin nicht vor.
const RATE_COUNTER_STATES = 0x7FFF;

const DIVIDER_AT = new Uint8Array(256);
for (const [level, divider] of [[255, 1], [93, 2], [54, 4], [26, 8], [14, 16], [6, 30], [0, 1]]) DIVIDER_AT[level] = divider;

export function initializeSidEnvelope(voice) {
    voice.state = SID_ENV_RELEASE;
    voice.sustain_input = voice.sustain_level;
    voice.gate = false;
    voice.gateDelay = 0;
    voice.rate_counter = 0;
    voice.rate_period = voice.release_period;
    voice.exponential_counter = 0;
    voice.exponential_period = 1;
    voice.envelope_counter = 0;
    voice.hold_zero = true;
    voice.rateMatch = false;
    voice.stepDelay = 0;
    voice.rateDelay = 0;
}

export function setSidEnvelopeGate(voice, gate) {
    voice.gate = gate;
    // Aus Decay und Sustain heraus greift das Loslassen einen Takt früher als aus dem Attack.
    voice.gateDelay = gate || voice.state === SID_ENV_ATTACK ? 3 : 2;
}

function applyRate(voice) {
    voice.rate_period = voice.state === SID_ENV_ATTACK
        ? voice.attack_period
        : (voice.state === SID_ENV_DECAY ? voice.decay_period : voice.release_period);
}

// Nach jedem Schreibzugriff auf AD oder SR
export function updateSidEnvelopeRate(voice) {
    voice.rateDelay = 3;
}

function stepEnvelope(voice) {
    if (voice.hold_zero) return;
    let level = voice.envelope_counter;
    if (voice.state === SID_ENV_ATTACK) {
        // Ein zweiter Attack bei vollem Pegel läuft über und beginnt wieder bei null.
        level = (level + 1) & 0xFF;
        if (level === 0xFF) {
            voice.state = SID_ENV_DECAY;
            applyRate(voice);
        }
    } else if (voice.state === SID_ENV_RELEASE || level !== voice.sustain_level) {
        level = (level - 1) & 0xFF;
        if (level === 0) voice.hold_zero = true;
    } else {
        return;
    }
    voice.envelope_counter = level;
    if (DIVIDER_AT[level] !== 0) voice.exponential_period = DIVIDER_AT[level];
}

export function clockSidEnvelope(voice) {
    let phase = voice.state;
    let started = false;
    if (voice.stepDelay !== 0 && --voice.stepDelay === 0) stepEnvelope(voice);
    if (voice.rateDelay !== 0) {
        if (--voice.rateDelay === 1) voice.sustain_level = voice.sustain_input; // gilt einen Takt früher als die Zeiten
        if (voice.rateDelay === 0) applyRate(voice);
    }

    if (voice.gateDelay !== 0 && --voice.gateDelay === 0) {
        voice.rateDelay = 1; // die Periode folgt der Phase einen Takt später
        if (voice.gate) {
            phase = voice.state = SID_ENV_ATTACK;
            voice.hold_zero = false;
            voice.rate_period = voice.decay_period; // im ersten Takt des Attack gilt die Decay-Periode
            started = true;
        } else {
            voice.state = SID_ENV_RELEASE;
        }
    }

    // Der Treffer wird erst im nächsten Takt ausgewertet. Ein Attack, der gerade beginnt, zählt schon,
    // ein Release, das gerade beginnt, noch nicht.
    if (voice.rateMatch) {
        voice.rateMatch = false;
        if (phase === SID_ENV_ATTACK) {
            voice.exponential_counter = 0;
            if (!started) voice.stepDelay = 1;
            else if (voice.exponential_period === 1) stepEnvelope(voice);
            else voice.stepDelay = 2;
        } else if (++voice.exponential_counter === voice.exponential_period) {
            voice.exponential_counter = 0;
            voice.stepDelay = voice.exponential_period === 1 ? 1 : 2;
        }
    }

    if (++voice.rate_counter === RATE_COUNTER_STATES) voice.rate_counter = 0;
    if (voice.rate_counter === voice.rate_period) {
        voice.rate_counter = 0;
        voice.rateMatch = true;
    }
}

// --- Dieselbe Hüllkurve in großen Schritten, für den sparsamen Kern -------------------------------
// Ohne die Verzögerungen von zwei bis drei Takten; der ADSR-Fehler bleibt erhalten.

// keepPhase: Nur die Zeiten haben sich geändert, die Phase läuft weiter.
export function switchSidEnvelopeGate(voice, gate, keepPhase = false) {
    if (!keepPhase) {
        voice.gate = gate;
        voice.state = gate ? SID_ENV_ATTACK : SID_ENV_RELEASE;
        if (gate) voice.hold_zero = false;
    }
    applyRate(voice);
}

export function advanceSidEnvelope(voice, cycles) {
    for (;;) {
        let distance = voice.rate_period - voice.rate_counter;
        if (distance <= 0) distance += RATE_COUNTER_STATES;
        if (distance > cycles) {
            voice.rate_counter += cycles;
            if (voice.rate_counter >= RATE_COUNTER_STATES) voice.rate_counter -= RATE_COUNTER_STATES;
            return;
        }
        cycles -= distance;
        voice.rate_counter = 0;
        if (voice.state === SID_ENV_ATTACK) {
            voice.exponential_counter = 0;
            stepEnvelope(voice);
        } else if (++voice.exponential_counter >= voice.exponential_period) {
            voice.exponential_counter = 0;
            stepEnvelope(voice);
        }
    }
}
