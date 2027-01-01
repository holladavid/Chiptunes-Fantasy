// Spielt YM2- bis YM6-Dateien: 50-mal je Sekunde ein Satz Register, dazu Effekte, die auf dem ST ein Timer des
// MFP erzeugt. Alles wird zu Schreibzugriffen auf den Chip, zu denselben Zeiten wie im Original.

import { YM_EFFECT_KIND } from '../../audio/chip-details.js';
import { actualYmClock, ymClocksPerCall } from './atari-timing.js';
import { MFP_CLOCK, MFP_PREDIVISORS } from './mfp68901.js';
import { nearestVolume } from './ym-levels.js';

const MIXER = 7, VOLUME_A = 8, SHAPE = 13;
const PREROLL_SECONDS = 1.5;
const NO_SHAPE = 0xFF; // im Registersatz: Hüllkurve nicht neu starten
const YM6_KINDS = [YM_EFFECT_KIND.SID_VOICE, YM_EFFECT_KIND.DIGIDRUM, YM_EFFECT_KIND.SINUS_SID, YM_EFFECT_KIND.SYNC_BUZZER];
const YM5_KINDS = [YM_EFFECT_KIND.SID_VOICE, YM_EFFECT_KIND.DIGIDRUM]; // YM5 kennt nur diese beiden, je einen pro Platz

// Sinus-SID: die Lautstärke durchläuft acht Stufen eines Sinus.
const SINUS = Array.from({ length: 8 }, (_, i) => (1 + Math.sin(i * Math.PI / 4)) / 2);

// Was ein Registersatz auf einem der beiden Effektplätze verlangt; null, wenn nichts.
export function readEffect(format, frame, place) {
    const descriptor = frame[place === 0 ? 1 : 3];
    const voice = (descriptor >> 4 & 3) - 1;
    const predivisor = MFP_PREDIVISORS[frame[place === 0 ? 6 : 8] >> 5];
    const count = frame[14 + place];
    if (voice < 0 || predivisor === 0 || count === 0) return null;
    const kind = format === 'YM5!' ? YM5_KINDS[place] : YM6_KINDS[descriptor >> 6];
    const value = frame[VOLUME_A + voice] & (kind === YM_EFFECT_KIND.DIGIDRUM ? 31 : 15);
    return { kind, voice, value, mfpClocks: predivisor * count };
}

// Ein Timer mit seiner Aufgabe
class TimerEffect {
    constructor() { this.stop(); }

    stop() {
        this.kind = YM_EFFECT_KIND.NONE;
        this.voice = -1;
        this.value = 0;
        this.mfpClocks = 0;
        this.period = 0;
        this.nextClock = Infinity;
        this.position = 0;
    }
}

export class YmFilePlayer {
    constructor(msg, queue) {
        this.queue = queue;
        this.frames = msg.track;
        this.format = msg.format;
        this.drums = (msg.digidrums || []).map(voltages => {
            const middle = voltages.reduce((sum, value) => sum + value, 0) / Math.max(1, voltages.length);
            return { volumes: Uint8Array.from(voltages, nearestVolume), samples: voltages.map(value => value - middle) };
        });
        this.clockHz = actualYmClock(msg.masterClock);
        this.playerRate = msg.playerRate > 0 ? msg.playerRate : 50;
        this.clocksPerFrame = ymClocksPerCall(this.playerRate, this.clockHz);
        this.loopFrame = msg.loopFrame > 0 && msg.loopFrame < this.frames.length ? Math.trunc(msg.loopFrame) : 0;
        this.timers = [new TimerEffect(), new TimerEffect()];
        this.rewind(0);
    }

    get canSeek() { return true; }

    rewind(frame) {
        this.position = frame;
        this.nextFrameClock = 0;
        for (const timer of this.timers) timer.stop();
        this.mixer = 0xFF;
        this.volumes = [0, 0, 0];
    }

    // Beginnt etwas früher, damit Hüllkurven und laufende Effekte am Ziel stimmen. Liefert die Takte dorthin.
    seekTo(frame) {
        const target = Math.min(frame, this.frames.length - 1);
        const start = Math.max(0, target - Math.round(PREROLL_SECONDS * this.playerRate));
        this.rewind(start);
        let last = start;
        while (last >= 0 && this.frames[last][SHAPE] === NO_SHAPE) last--;
        if (last >= 0 && last < start) {
            this.queue.add(0, 11, this.frames[last][11]);
            this.queue.add(0, 12, this.frames[last][12]);
            this.queue.add(0, SHAPE, this.frames[last][SHAPE]);
        }
        return (target - start) * this.clocksPerFrame;
    }

    runTo(end) {
        const [first, second] = this.timers;
        for (;;) {
            const clock = Math.min(this.nextFrameClock, first.nextClock, second.nextClock);
            if (clock >= end) return;
            if (clock === this.nextFrameClock) {
                this.playFrame(clock);
                this.nextFrameClock += this.clocksPerFrame;
            } else {
                this.runTimer(clock === first.nextClock ? first : second, clock);
            }
        }
    }

    playFrame(clock) {
        const { queue } = this;
        const frame = this.frames[this.position];
        for (let register = 0; register < MIXER; register++) queue.add(clock, register, frame[register]);
        queue.add(clock, 11, frame[11]);
        queue.add(clock, 12, frame[12]);
        if (frame[SHAPE] !== NO_SHAPE) queue.add(clock, SHAPE, frame[SHAPE]);
        this.mixer = frame[MIXER];
        for (let voice = 0; voice < 3; voice++) this.volumes[voice] = frame[VOLUME_A + voice];

        this.setTimer(this.timers[0], readEffect(this.format, frame, 0), clock);
        this.setTimer(this.timers[1], readEffect(this.format, frame, 1), clock);
        this.writeMixer(clock);
        for (let voice = 0; voice < 3; voice++) {
            if (!this.timers.some(timer => timer.voice === voice && timer.kind !== YM_EFFECT_KIND.SYNC_BUZZER)) {
                queue.add(clock, VOLUME_A + voice, this.volumes[voice]);
            }
        }
        if (++this.position >= this.frames.length) this.position = this.loopFrame;
    }

    setTimer(timer, effect, clock) {
        const isDrumPlaying = timer.kind === YM_EFFECT_KIND.DIGIDRUM;
        if (!effect) {
            // Ein Digidrum steht nur im ersten Registersatz und spielt danach allein zu Ende.
            if (!isDrumPlaying) timer.stop();
            return;
        }
        const { kind, voice, value, mfpClocks } = effect;
        const period = mfpClocks * this.clockHz / MFP_CLOCK;
        if (kind === YM_EFFECT_KIND.DIGIDRUM) {
            this.volumes[voice] = 0; // an dieser Stelle stand die Nummer des Samples
            if (!(this.drums[value]?.volumes.length > 0)) {
                timer.stop();
                return;
            }
        } else if (kind === YM_EFFECT_KIND.SYNC_BUZZER) {
            this.volumes[voice] |= 16; // die Stimme folgt der Hüllkurve, deren Form hier steht
        }
        const isRunningOn = kind === timer.kind && voice === timer.voice && kind !== YM_EFFECT_KIND.DIGIDRUM;
        Object.assign(timer, { kind, voice, value, mfpClocks, period });
        if (isRunningOn) return; // der Timer läuft weiter, die neuen Werte gelten ab dem nächsten Mal
        timer.position = 0;
        timer.nextClock = clock;
    }

    runTimer(timer, clock) {
        const register = VOLUME_A + timer.voice;
        const isCovered = this.timers.some(other => other !== timer && other.voice === timer.voice && other.kind === YM_EFFECT_KIND.DIGIDRUM);
        timer.nextClock = clock + timer.period;
        if (timer.kind === YM_EFFECT_KIND.DIGIDRUM) {
            const { volumes, samples } = this.drums[timer.value];
            if (timer.position >= volumes.length) {
                timer.stop();
                this.writeMixer(clock);
                this.queue.add(clock, register, this.volumes[register - VOLUME_A]);
                return;
            }
            this.queue.add(clock, register, volumes[timer.position], samples[timer.position]);
        } else if (timer.kind === YM_EFFECT_KIND.SYNC_BUZZER) {
            this.queue.add(clock, SHAPE, timer.value);
        } else if (!isCovered) {
            const isSinus = timer.kind === YM_EFFECT_KIND.SINUS_SID;
            const volume = isSinus ? Math.round(timer.value * SINUS[timer.position & 7]) : timer.position & 1 ? 0 : timer.value;
            this.queue.add(clock, register, volume);
        }
        timer.position++;
    }

    // Solange ein Digidrum spielt, schaltet der Abspieler Ton und Rauschen der Stimme ab.
    writeMixer(clock) {
        let mixer = this.mixer;
        for (const { kind, voice } of this.timers) if (kind === YM_EFFECT_KIND.DIGIDRUM) mixer |= 9 << voice;
        this.queue.add(clock, MIXER, mixer);
    }

    // Für die Anzeige: Welche Stimme trägt gerade welchen Effekt?
    describeEffects(visualizer) {
        for (const { kind, voice, value, mfpClocks } of this.timers) {
            if (kind !== YM_EFFECT_KIND.NONE) visualizer.setEffect(voice, kind, MFP_CLOCK / mfpClocks, value);
        }
    }

    report() {
        return { isSndh: false, timerSource: 'YM', timerHz: this.playerRate, masterClock: this.clockHz };
    }
}
