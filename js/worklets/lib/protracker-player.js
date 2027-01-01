// Spielt ein ProTracker-Modul wie der Abspieler von ProTracker 2.3: Er schreibt nur Paulas Register und
// wartet dieselben Zeiten ab. Eigenheiten des Originals gehören dazu, denn die Musiker haben sie gehört:
// 1xx, 2xx und Axx merken sich nichts, 9xx wirkt auf den Sampleanfang zweimal, ein Sample ohne Note kommt
// am Ende der laufenden Schleife, und ein neues Tempo gilt erst einen Tick später.

import { PAL_PAULA_CLOCK } from './amiga-timing.js';
import { arpeggioPeriod, noteAtPeriod, periodOf, tunedPeriod } from './protracker-periods.js';

const ROWS = 64, CELL = 6, CHANNELS = 4;
const HIGHEST_PERIOD = 856;
const TEMPO_CONSTANT = 1773447;      // CIA-Takte · BPM je Tick (PAL)
const CIA_TO_PAULA = 5;
const DMA_WAIT_CLOCKS = 8 * 227;     // Warteschleife vor und nach dem Einschalten der DMA
const SINE = Uint8Array.from({ length: 32 }, (_, i) => Math.floor(255 * Math.sin(Math.PI * i / 32)));
export const CHIP_RAM_MODULE_BASE = 0x20000;

const TICK = 0, START_DMA = 1, WRITE_LOOPS = 2;

// Welche Effekte vorkamen, für die Technik-Marken im Museum
const USED = { ARPEGGIO: 1, PORTAMENTO: 2, VIBRATO: 4, OFFSET: 8, JUMP: 16, FILTER: 32, TEMPO: 64, SPEED: 128 };

class Voice {
    constructor() { this.reset(); }

    reset() {
        this.note = 0;            // Periode aus der Zeile
        this.command = this.param = 0;
        this.start = 0;           // Adresse und Länge des Samples; 9xx verändert sie
        this.length = 1;
        this.loopStart = 0;
        this.loopLength = 1;
        this.finetune = 0;
        this.volume = 0;
        this.period = 0;
        this.targetPeriod = 0;
        this.slidesUp = false;
        this.slideSpeed = 0;
        this.isGlissando = false;
        this.vibratoSpeed = this.vibratoDepth = this.vibratoPosition = this.vibratoWave = 0;
        this.tremoloSpeed = this.tremoloDepth = this.tremoloPosition = this.tremoloWave = 0;
        this.keepsVibrato = this.keepsTremolo = false;
        this.sampleOffset = 0;
        this.loopRow = this.loopCount = 0;
        this.startsDma = false;
    }
}

export class ProTrackerPlayer {
    // module: siehe mod-parser.js, channels: vier PaulaChannel oder Attrappen mit denselben Methoden
    constructor(module, channels, startOrder = 0) {
        this.module = module;
        this.channels = channels;
        this.startOrder = startOrder;
        this.voices = Array.from({ length: CHANNELS }, () => new Voice());
        this.visited = new Uint8Array(128 * ROWS);
        this.onLedChange = () => {};
        this.reset();
    }

    reset() {
        for (const voice of this.voices) voice.reset();
        this.visited.fill(0);
        this.stage = TICK;
        this.speed = 6;
        this.bpm = 125;
        this.tickClocks = this.clocksPerTick();
        this.counter = this.speed - 1; // der erste Tick beginnt eine Zeile
        this.order = this.startOrder;
        this.row = 0;
        this.playedRow = -1;
        this.playedOrder = this.order;
        this.breakRow = 0;
        this.isBreak = false;     // Dxx innerhalb des Musters, E6x
        this.isJump = false;      // Bxx, Dxx: weiter an der nächsten Position
        this.delayNext = this.delayRows = 0;
        this.passClocks = 0;      // Zeit seit Beginn des Durchlaufs
        this.passes = 0;
        this.usedEffects = 0;
    }

    clocksPerTick() { return (Math.floor(TEMPO_CONSTANT / this.bpm) + 1) * CIA_TO_PAULA; }

    // Position im Durchlauf in Fünfzigstelsekunden
    get position() { return this.passClocks * 50 / PAL_PAULA_CLOCK; }

    // Spielt stumm bis zur Zielzeit vor; danach stehen alle Register richtig.
    seekTo(frame) {
        this.reset();
        while (this.passes === 0 && this.position < frame) {
            do this.run(); while (this.stage !== TICK);
        }
    }

    // Führt aus, was jetzt fällig ist, und liefert die Takte bis zum nächsten Mal.
    run() {
        if (this.stage === START_DMA) {
            for (let c = 0; c < CHANNELS; c++) if (this.voices[c].startsDma) this.channels[c].startDMA();
            this.stage = WRITE_LOOPS;
            return DMA_WAIT_CLOCKS;
        }
        if (this.stage === WRITE_LOOPS) {
            for (let c = 0; c < CHANNELS; c++) {
                this.voices[c].startsDma = false;
                this.channels[c].writeLC(this.voices[c].loopStart);
                this.channels[c].writeLEN(this.voices[c].loopLength);
            }
            this.stage = TICK;
            return this.currentTickClocks - 2 * DMA_WAIT_CLOCKS;
        }

        // Der Zeitgeber ist schon wieder geladen, wenn der Abspieler läuft: Ein neues Tempo kommt einen Tick später.
        this.currentTickClocks = this.tickClocks;
        const isRow = this.tick();
        this.tickClocks = this.clocksPerTick();
        this.passClocks += this.currentTickClocks;
        let hasStart = isRow;
        for (let c = 0; c < CHANNELS; c++) hasStart ||= this.voices[c].startsDma;
        if (!hasStart) return this.currentTickClocks;
        this.stage = START_DMA;
        return DMA_WAIT_CLOCKS;
    }

    // true: Es beginnt eine neue Zeile, deren Register danach geschrieben werden.
    tick() {
        if (++this.counter < this.speed) {
            this.continueEffects();
            return false;
        }
        this.counter = 0;
        const isNewRow = this.delayRows === 0;
        if (isNewRow) this.playRow();
        else this.continueEffects();
        this.advanceRow();
        return isNewRow;
    }

    playRow() {
        this.markVisited();
        const pattern = this.module.patterns[this.module.orderTable[this.order]];
        this.playedRow = this.row;
        this.playedOrder = this.order;
        for (let c = 0; c < CHANNELS; c++) this.playCell(this.voices[c], this.channels[c], pattern.data, (this.row * CHANNELS + c) * CELL);
    }

    // Kommt eine Zeile zum zweiten Mal, beginnt ein neuer Durchlauf. Schleifen mit E6x zählen nicht.
    markVisited() {
        const at = this.order * ROWS + this.row;
        if (this.visited[at] && !this.voices.some(voice => voice.loopCount > 0)) {
            this.visited.fill(0);
            this.passClocks = 0;
            this.passes++;
        }
        this.visited[at] = 1;
    }

    advanceRow() {
        this.row++;
        if (this.delayNext > 0) {
            this.delayRows = this.delayNext;
            this.delayNext = 0;
        }
        if (this.delayRows > 0 && --this.delayRows > 0) this.row--;
        if (this.isBreak) {
            this.isBreak = false;
            this.row = this.breakRow;
            this.breakRow = 0;
        }
        if (this.row < ROWS && !this.isJump) return;
        this.row = this.breakRow;
        this.breakRow = 0;
        this.isJump = false;
        this.order = (this.order + 1) & 127;
        if (this.order >= this.module.songLength) this.order = 0;
    }

    playCell(voice, channel, cells, at) {
        if (voice.note === 0 && voice.command === 0 && voice.param === 0) channel.writePER(voice.period);
        voice.note = cells[at] | (cells[at + 1] << 8);
        voice.command = cells[at + 4];
        voice.param = cells[at + 5];
        const { command, param } = voice;

        const sample = this.module.sampleTable[cells[at + 2]];
        if (sample) {
            voice.start = sample.start;
            voice.finetune = sample.finetune;
            voice.volume = sample.volume;
            voice.length = sample.length;
            voice.loopStart = sample.loopStart;
            voice.loopLength = sample.loopLength;
            channel.writeVOL(voice.volume);
        }

        if (voice.note > 0) {
            if (command === 0xE && (param >> 4) === 5) voice.finetune = param & 15;
            if (command === 3 || command === 5) {
                this.setSlideTarget(voice);
            } else {
                if (command === 9) this.offsetSample(voice); // und gleich noch einmal, siehe oben
                voice.period = tunedPeriod(voice.finetune, voice.note);
                if (command === 0xE && (param >> 4) === 0xD) {
                    this.startRowEffect(voice, channel);
                    return;
                }
                channel.stopDMA();
                if (!voice.keepsVibrato) voice.vibratoPosition = 0;
                if (!voice.keepsTremolo) voice.tremoloPosition = 0;
                channel.writeLC(voice.start);
                channel.writeLEN(voice.length);
                channel.writePER(voice.period);
                voice.startsDma = true;
            }
        }
        this.startRowEffect(voice, channel);
    }

    // Effekte, die mit der Zeile beginnen
    startRowEffect(voice, channel) {
        const { command, param } = voice;
        switch (command) {
            case 0x9: this.offsetSample(voice); break;
            case 0xB:
                this.order = (param - 1) & 127;
                this.breakRow = 0;
                this.isJump = true;
                this.usedEffects |= USED.JUMP;
                break;
            case 0xC: this.setVolume(voice, channel, param); break;
            case 0xD: {
                const row = (param >> 4) * 10 + (param & 15);
                this.breakRow = row < ROWS ? row : 0;
                this.isJump = true;
                this.usedEffects |= USED.JUMP;
                break;
            }
            case 0xE: this.extendedEffect(voice, channel); break;
            case 0xF:
                if (param >= 32) {
                    this.bpm = param;
                    if (param !== 125) this.usedEffects |= USED.TEMPO;
                } else if (param > 0) {
                    this.speed = param;
                    if (param !== 6) this.usedEffects |= USED.SPEED;
                }
                break;
            default: channel.writePER(voice.period);
        }
    }

    // Die Ticks zwischen den Zeilen
    continueEffects() {
        for (let c = 0; c < CHANNELS; c++) this.continueEffect(this.voices[c], this.channels[c]);
    }

    continueEffect(voice, channel) {
        const { command, param } = voice;
        switch (command) {
            case 0x0:
                if (param) this.arpeggio(voice, channel);
                else channel.writePER(voice.period);
                break;
            case 0x1: this.slidePeriod(voice, channel, -param); break;
            case 0x2: this.slidePeriod(voice, channel, param); break;
            case 0x3:
                if (param) voice.slideSpeed = param;
                this.slideToTarget(voice, channel);
                break;
            case 0x4:
                if (param & 0x0F) voice.vibratoDepth = param & 0x0F;
                if (param & 0xF0) voice.vibratoSpeed = param >> 4;
                this.vibrato(voice, channel);
                break;
            case 0x5:
                this.slideToTarget(voice, channel);
                this.slideVolume(voice, channel, param);
                break;
            case 0x6:
                this.vibrato(voice, channel);
                this.slideVolume(voice, channel, param);
                break;
            case 0xE: this.extendedEffect(voice, channel); break;
            default:
                channel.writePER(voice.period);
                if (command === 0x7) this.tremolo(voice, channel);
                else if (command === 0xA) this.slideVolume(voice, channel, param);
        }
    }

    extendedEffect(voice, channel) {
        const value = voice.param & 15;
        const isRowStart = this.counter === 0;
        switch (voice.param >> 4) {
            case 0x0:
                this.onLedChange((value & 1) === 0);
                this.usedEffects |= USED.FILTER;
                break;
            case 0x1: if (isRowStart) this.slidePeriod(voice, channel, -value); break;
            case 0x2: if (isRowStart) this.slidePeriod(voice, channel, value); break;
            case 0x3: voice.isGlissando = value !== 0; break;
            case 0x4:
                voice.vibratoWave = value & 3;
                voice.keepsVibrato = (value & 4) !== 0;
                break;
            case 0x5: voice.finetune = value; break;
            case 0x6: if (isRowStart) this.loopPattern(voice, value); break;
            case 0x7:
                voice.tremoloWave = value & 3;
                voice.keepsTremolo = (value & 4) !== 0;
                break;
            case 0x9:
                if (value && !(isRowStart && voice.note) && this.counter % value === 0) this.retrigger(voice, channel);
                break;
            case 0xA: if (isRowStart) this.setVolume(voice, channel, voice.volume + value); break;
            case 0xB: if (isRowStart) this.setVolume(voice, channel, voice.volume - value); break;
            case 0xC: if (this.counter === value) this.setVolume(voice, channel, 0); break;
            case 0xD: if (this.counter === value && voice.note) this.retrigger(voice, channel); break;
            case 0xE: if (isRowStart && this.delayRows === 0) this.delayNext = value + 1; break;
        }
    }

    retrigger(voice, channel) {
        channel.stopDMA();
        channel.writeLC(voice.start);
        channel.writeLEN(voice.length);
        channel.writePER(voice.period);
        voice.startsDma = true;
    }

    setVolume(voice, channel, volume) {
        voice.volume = volume < 0 ? 0 : volume > 64 ? 64 : volume;
        channel.writeVOL(voice.volume);
    }

    slideVolume(voice, channel, param) {
        this.setVolume(voice, channel, voice.volume + ((param >> 4) || -(param & 15)));
    }

    slidePeriod(voice, channel, change) {
        if (voice.period === 0) return;
        const period = voice.period + change;
        const { lowestPeriod } = this.module;
        voice.period = period < lowestPeriod ? lowestPeriod : period > HIGHEST_PERIOD ? HIGHEST_PERIOD : period;
        channel.writePER(voice.period);
        this.usedEffects |= USED.PORTAMENTO;
    }

    setSlideTarget(voice) {
        let note = noteAtPeriod(voice.finetune, voice.note);
        if (voice.finetune > 7 && note > 0) note--;
        const target = periodOf(voice.finetune, Math.min(note, 35));
        voice.targetPeriod = target === voice.period ? 0 : target;
        voice.slidesUp = target < voice.period;
        this.usedEffects |= USED.PORTAMENTO;
    }

    slideToTarget(voice, channel) {
        const { targetPeriod, slideSpeed } = voice;
        if (targetPeriod === 0) return;
        voice.period += voice.slidesUp ? -slideSpeed : slideSpeed;
        if (voice.slidesUp ? voice.period <= targetPeriod : voice.period >= targetPeriod) {
            voice.period = targetPeriod;
            voice.targetPeriod = 0;
        }
        channel.writePER(voice.isGlissando
            ? periodOf(voice.finetune, Math.min(35, noteAtPeriod(voice.finetune, voice.period)))
            : voice.period);
    }

    arpeggio(voice, channel) {
        const step = this.counter % 3;
        this.usedEffects |= USED.ARPEGGIO;
        // Auch null Halbtöne schlägt ProTracker nach: Liegt die Periode zwischen zwei Tönen, rückt sie auf den höheren.
        channel.writePER(step === 0 ? voice.period
            : arpeggioPeriod(voice.finetune, voice.period, step === 1 ? voice.param >> 4 : voice.param & 15));
    }

    // Ausschlag einer Schwingung; die zweite Hälfte der 256 Schritte zählt negativ.
    wave(shape, position) {
        const step = (position >> 2) & 31;
        if (shape === 0) return SINE[step];
        if (shape === 1) return position & 128 ? 255 - step * 8 : step * 8;
        return 255;
    }

    vibrato(voice, channel) {
        const { vibratoPosition: position } = voice;
        const swing = (this.wave(voice.vibratoWave, position) * voice.vibratoDepth) >> 7;
        channel.writePER(voice.period + (position & 128 ? -swing : swing));
        voice.vibratoPosition = (position + voice.vibratoSpeed * 4) & 255;
        this.usedEffects |= USED.VIBRATO;
    }

    tremolo(voice, channel) {
        const { param, tremoloPosition: position } = voice;
        if (param & 0x0F) voice.tremoloDepth = param & 0x0F;
        if (param & 0xF0) voice.tremoloSpeed = param >> 4;
        const swing = (this.wave(voice.tremoloWave, position) * voice.tremoloDepth) >> 6;
        channel.writeVOL(voice.volume + (position & 128 ? -swing : swing));
        voice.tremoloPosition = (position + voice.tremoloSpeed * 4) & 255;
        this.usedEffects |= USED.VIBRATO;
    }

    offsetSample(voice) {
        if (voice.param) voice.sampleOffset = voice.param;
        const words = voice.sampleOffset << 7;
        this.usedEffects |= USED.OFFSET;
        if (words >= voice.length) {
            voice.length = 1;
            return;
        }
        voice.length -= words;
        voice.start += words * 2;
    }

    loopPattern(voice, count) {
        if (count === 0) {
            voice.loopRow = this.row;
            return;
        }
        if (voice.loopCount === 0) voice.loopCount = count;
        else if (--voice.loopCount === 0) return;
        this.breakRow = voice.loopRow;
        this.isBreak = true;
    }
}
