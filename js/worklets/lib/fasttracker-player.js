// Spielt ein FastTracker-II-Modul (XM): Muster, Effekte, Hüllkurven, Ausklang, Auto-Vibrato und Tonhöhen.
// Die Stimmen selbst mischt sample-voice.js. Auch hier zählen Eigenheiten zum Original: das Arpeggio läuft
// rückwärts, Feinstimmungen rasten auf Sechzehntel eines Halbtons ein, und ein Sample ohne Hüllkurve
// verstummt beim Loslassen sofort.

import { periodOf } from './protracker-periods.js';

const CELL = 6;
const NOTE_OFF = 97, HIGHEST_NOTE = 119;
const FADE_FULL = 32768;
const FX_KEY_OFF = 20, FX_ENVELOPE = 21, FX_PAN_SLIDE = 25, FX_RETRIGGER = 27, FX_TREMOR = 29, FX_EXTRA_FINE = 33;
const SINE = Uint8Array.from({ length: 32 }, (_, i) => Math.floor(255 * Math.sin(Math.PI * i / 32)));
const AUTO_SINE = Int8Array.from({ length: 256 }, (_, i) => Math.round(-64 * Math.sin(2 * Math.PI * i / 256)));

const USED = { ARPEGGIO: 1, PORTAMENTO: 2, VIBRATO: 4, OFFSET: 8, JUMP: 16, TEMPO: 64, SPEED: 128 };

const isVibrato = command => command === 4 || command === 6;
// Auch FastTracker II geht bei Amiga-Perioden von der gerundeten Tabelle aus: eine Oktave in Achteln eines
// Halbtons, dazwischen gemittelt, und je Oktave halbiert.
function amigaPeriod(sixteenths) {
    const octave = Math.floor(sixteenths / 192), within = sixteenths - octave * 192;
    const eighth = within >> 1;
    const low = periodOf(eighth & 7, eighth >> 3), high = periodOf((eighth + 1) & 7, (eighth + 1) >> 3);
    return Math.round((within & 1 ? (low + high) / 2 : low) * 32 / 2 ** octave);
}

const limit = (value, low, high) => value < low ? low : value > high ? high : value;

// Eine Hüllkurve mit Haltepunkt und Schleife; value läuft von 0 bis 64 in Schritten von 1/256.
class Envelope {
    constructor() { this.restart(); }

    restart() {
        this.tick = -1;
        this.point = 0;
        this.value = 0;
        this.slope = 0;
    }

    moveTo(shape, tick) {
        const { points } = shape;
        let point = 0;
        while (point < points.length - 1 && points[point + 1][0] <= tick) point++;
        this.point = Math.min(point + 1, points.length - 1);
        this.tick = tick;
        const [x0, y0] = points[point], [x1, y1] = points[this.point];
        this.slope = x1 > x0 ? (y1 - y0) / (x1 - x0) : 0;
        this.value = y0 + this.slope * (tick - x0);
    }

    release(shape) {
        if (this.tick >= shape.points[this.point][0]) this.tick = shape.points[this.point][0] - 1;
    }

    advance(shape, isReleased) {
        const { points, sustain, loopStart, loopEnd } = shape;
        if (++this.tick !== points[this.point][0]) {
            this.value = limit(this.value + this.slope, 0, 64);
            return this.value;
        }
        let at = this.point;
        this.value = points[at][1];
        if (loopEnd >= 0 && at === loopEnd && !(sustain === at && isReleased)) {
            at = loopStart;
            this.tick = points[at][0];
            this.value = points[at][1];
        }
        this.point = at;
        this.slope = 0;
        if (at < points.length - 1 && !(sustain === at && !isReleased)) {
            const [x0, y0] = points[at], [x1, y1] = points[at + 1];
            this.point = at + 1;
            if (x1 > x0) this.slope = (y1 - y0) / (x1 - x0);
        }
        return this.value;
    }
}

class Channel {
    constructor() {
        this.volumeEnvelope = new Envelope();
        this.panEnvelope = new Envelope();
        this.reset();
    }

    reset() {
        this.note = this.instrumentNumber = this.volumeColumn = this.command = this.param = 0;
        this.playedNote = 0;
        this.instrument = null;
        this.sample = null;
        this.sampleVolume = 0;
        this.isSudden = false;    // die Lautstärke springt, statt zu gleiten
        this.samplePan = 128;
        this.volume = this.outVolume = 0;
        this.pan = 128;
        this.period = this.outPeriod = 0;
        this.isReleased = false;
        this.fade = FADE_FULL;
        this.fadeSpeed = 0;
        this.volumeEnvelope.restart();
        this.panEnvelope.restart();
        this.autoPosition = this.autoDepth = this.autoSweep = 0;
        this.targetPeriod = this.slideSpeed = this.slideDirection = 0;
        this.isGlissando = false;
        this.vibratoPosition = this.vibratoSpeed = this.vibratoDepth = 0;
        this.tremoloPosition = this.tremoloSpeed = this.tremoloDepth = 0;
        this.waveControl = 0;
        this.sampleOffset = 0;
        this.upMemory = this.downMemory = this.fineUpMemory = this.fineDownMemory = 0;
        this.extraUpMemory = this.extraDownMemory = this.volumeMemory = this.fineVolumeUp = this.fineVolumeDown = 0;
        this.globalMemory = this.panMemory = 0;
        this.retriggerCount = this.retriggerSpeed = this.retriggerVolume = 0;
        this.tremorParam = this.tremorPosition = 0;
        this.loopRow = this.loopCount = 0;
    }
}

export class FastTrackerPlayer {
    // voices: je Kanal eine Stimme mit start(sample, offset), stop() und set(hz, volume, pan, seconds), siehe sample-voice.js
    constructor(module, voices) {
        this.module = module;
        this.voices = voices;
        this.channels = Array.from({ length: module.numChannels }, () => new Channel());
        this.visited = new Uint8Array(256 * 256);
        this.reset();
    }

    reset() {
        for (const channel of this.channels) channel.reset();
        this.visited.fill(0);
        this.speed = this.module.speed;
        this.bpm = this.module.bpm;
        this.globalVolume = 64;
        this.counter = this.speed - 1;
        this.order = this.row = 0;
        this.playedOrder = 0;
        this.playedRow = -1;
        this.breakRow = 0;
        this.isBreak = this.isJump = false;
        this.delayNext = this.delayRows = 0;
        this.passSeconds = 0;
        this.passes = 0;
        this.usedEffects = 0;
    }

    get position() { return this.passSeconds * 50; }

    seekTo(frame) {
        this.reset();
        while (this.passes === 0 && this.position < frame) this.run();
    }

    // Ein Tick; liefert seine Dauer in Sekunden.
    run() {
        if (++this.counter >= this.speed) {
            this.counter = 0;
            if (this.delayRows === 0) this.playRow();
            else this.continueEffects();
            this.advanceRow();
        } else {
            this.continueEffects();
        }
        const seconds = 2.5 / this.bpm;
        for (let c = 0; c < this.channels.length; c++) this.updateVoice(this.channels[c], this.voices[c], seconds);
        this.passSeconds += seconds;
        return seconds;
    }

    playRow() {
        const at = this.order * 256 + this.row;
        if (this.visited[at] && !this.channels.some(channel => channel.loopCount > 0)) {
            this.visited.fill(0);
            this.passSeconds = 0;
            this.passes++;
        }
        this.visited[at] = 1;
        this.playedRow = this.row;
        this.playedOrder = this.order;

        const pattern = this.module.patterns[this.module.orderTable[this.order]];
        if (!pattern) return;
        const { length } = this.channels;
        for (let c = 0; c < length; c++) this.playCell(this.channels[c], this.voices[c], pattern.data, (this.row * length + c) * CELL);
    }

    advanceRow() {
        const rows = this.module.patterns[this.module.orderTable[this.order]]?.numRows || 64;
        this.row++;
        if (this.delayNext > 0) {
            this.delayRows = this.delayNext;
            this.delayNext = 0;
        }
        if (this.delayRows > 0 && --this.delayRows > 0) this.row--;
        if (this.isBreak) {
            this.isBreak = false;
            this.row = this.breakRow;
        }
        if (this.row < rows && !this.isJump) return;
        this.row = this.breakRow;
        this.breakRow = 0;
        this.isJump = false;
        this.order++;
        if (this.order >= this.module.songLength) this.order = this.module.restart;
        const next = this.module.patterns[this.module.orderTable[this.order]];
        if (this.row >= (next?.numRows || 64)) this.row = 0;
    }

    // --- Zeile ---

    playCell(channel, voice, cells, at) {
        // Arpeggio und Vibrato verstellen nur die hörbare Tonhöhe. Ein Vibrato über mehrere Zeilen hält sie auch am
        // Zeilenanfang, erst mit dem Effekt endet die Verstellung.
        const command = cells[at + 4];
        if (!(isVibrato(channel.command) && isVibrato(command))) channel.outPeriod = channel.period;
        channel.note = cells[at];
        channel.volumeColumn = cells[at + 3];
        channel.command = command;
        channel.param = cells[at + 5];
        const instrument = cells[at + 2];
        if (instrument > 0) channel.instrumentNumber = instrument;
        channel.hasInstrument = instrument > 0;

        if (channel.command === 0xE && channel.param > 0xD0 && channel.param < 0xE0) return; // wartet
        this.startNote(channel, voice);
        this.startVolumeColumn(channel, voice);
        this.startEffect(channel, voice);
    }

    startNote(channel, voice) {
        const { note, command, param, hasInstrument, volumeColumn } = channel;
        const slidesFromColumn = (volumeColumn & 0xF0) === 0xF0;
        if (slidesFromColumn || command === 3 || command === 5) {
            if (slidesFromColumn) {
                if (volumeColumn & 15) channel.slideSpeed = (volumeColumn & 15) << 6;
            } else if (command === 3 && param) {
                channel.slideSpeed = param * 4;
            }
            this.setSlideTarget(channel);
            if (hasInstrument) {
                this.resetVolume(channel);
                if (note !== NOTE_OFF) this.restartInstrument(channel);
            }
            return;
        }
        if (command === FX_KEY_OFF && param === 0) {
            this.release(channel);
            if (hasInstrument) this.resetVolume(channel);
            return;
        }
        if (note === 0) {
            if (hasInstrument) {
                this.resetVolume(channel);
                this.restartInstrument(channel);
            }
            return;
        }
        if (note === NOTE_OFF) {
            this.release(channel);
            if (hasInstrument) this.resetVolume(channel);
            return;
        }
        this.triggerNote(channel, voice, note, command === 9);
        if (hasInstrument) {
            this.resetVolume(channel);
            this.restartInstrument(channel);
        }
    }

    // note 0 schlägt den letzten Ton noch einmal an.
    triggerNote(channel, voice, note, usesOffset) {
        const played = note || channel.playedNote;
        if (!played) return;
        channel.playedNote = played;
        const instrument = this.module.instruments[channel.instrumentNumber];
        channel.instrument = instrument || null;
        const sample = instrument?.samples[instrument.keymap[played - 1]];
        if (!sample) {
            channel.sample = null;
            voice.stop();
            return;
        }
        if (played + sample.relativeNote > HIGHEST_NOTE) return;
        channel.sample = sample;
        channel.sampleVolume = sample.volume;
        channel.samplePan = sample.pan;
        const isTuned = channel.command === 0xE && (channel.param >> 4) === 5;
        channel.finetune = isTuned ? (channel.param & 15) * 16 - 128 : sample.finetune;
        channel.period = channel.outPeriod = this.periodFor(played + sample.relativeNote, channel.finetune);
        let offset = 0;
        if (usesOffset) {
            if (channel.param) channel.sampleOffset = channel.param;
            offset = channel.sampleOffset * 256;
            this.usedEffects |= USED.OFFSET;
        }
        voice.start(sample, offset);
        channel.isSudden = true;
    }

    restartInstrument(channel) {
        const { instrument } = channel;
        if (!instrument) return;
        if ((channel.waveControl & 0x04) === 0) channel.vibratoPosition = 0;
        if ((channel.waveControl & 0x40) === 0) channel.tremoloPosition = 0;
        channel.retriggerCount = 0;
        channel.tremorPosition = 0;
        channel.isReleased = false;
        channel.volumeEnvelope.restart();
        channel.panEnvelope.restart();
        channel.fade = FADE_FULL;
        channel.fadeSpeed = instrument.fadeout;
        channel.autoPosition = 0;
        channel.autoSweep = instrument.vibratoSweep > 0 ? instrument.vibratoDepth / instrument.vibratoSweep : 0;
        channel.autoDepth = instrument.vibratoSweep > 0 ? 0 : instrument.vibratoDepth;
    }

    resetVolume(channel) {
        this.setVolume(channel, channel.sampleVolume);
        channel.pan = channel.samplePan;
    }

    release(channel) {
        channel.isReleased = true;
        const { instrument } = channel;
        if (!instrument?.volumeEnvelope) {
            this.setVolume(channel, 0);
            return;
        }
        channel.volumeEnvelope.release(instrument.volumeEnvelope);
        if (instrument.panEnvelope) channel.panEnvelope.release(instrument.panEnvelope);
    }

    setSlideTarget(channel) {
        const { note, sample } = channel;
        if (note === NOTE_OFF) {
            this.release(channel);
            return;
        }
        if (note === 0 || !sample) return;
        channel.targetPeriod = this.periodFor(note + sample.relativeNote, channel.finetune);
        channel.slideDirection = Math.sign(channel.targetPeriod - channel.period);
        this.usedEffects |= USED.PORTAMENTO;
    }

    startVolumeColumn(channel, voice) {
        const { volumeColumn: column } = channel;
        const value = column & 15;
        if (column >= 0x10 && column <= 0x50) {
            this.setVolume(channel, column - 0x10);
            return;
        }
        switch (column >> 4) {
            case 0x8: this.slideVolumeTo(channel, channel.volume - value); break;
            case 0x9: this.slideVolumeTo(channel, channel.volume + value); break;
            case 0xA: if (value) channel.vibratoSpeed = value * 4; break;
            case 0xC: channel.pan = value * 16; break;
        }
    }

    startEffect(channel, voice) {
        const { command, param } = channel;
        switch (command) {
            case 0x8: channel.pan = param; break;
            case 0xB:
                this.order = param - 1;
                this.breakRow = 0;
                this.isJump = true;
                this.usedEffects |= USED.JUMP;
                break;
            case 0xC: this.setVolume(channel, param); break;
            case 0xD: {
                const row = (param >> 4) * 10 + (param & 15);
                this.breakRow = row < 64 ? row : 0;
                this.isJump = true;
                this.usedEffects |= USED.JUMP;
                break;
            }
            case 0xE: this.startExtended(channel); break;
            case 0xF:
                if (param >= 32) {
                    this.bpm = param;
                    this.usedEffects |= USED.TEMPO;
                } else if (param > 0) {
                    this.speed = param;
                    this.usedEffects |= USED.SPEED;
                }
                break;
            case 0x10: this.globalVolume = Math.min(64, param); break;
            case FX_ENVELOPE: {
                const { instrument } = channel;
                if (instrument?.volumeEnvelope) channel.volumeEnvelope.moveTo(instrument.volumeEnvelope, param);
                if (instrument?.panEnvelope) channel.panEnvelope.moveTo(instrument.panEnvelope, param);
                break;
            }
            case FX_RETRIGGER:
                if (param & 0x0F) channel.retriggerSpeed = param & 0x0F;
                if (param & 0xF0) channel.retriggerVolume = param >> 4;
                if (channel.volumeColumn === 0) this.retriggerWithVolume(channel, voice);
                break;
            case FX_EXTRA_FINE:
                if ((param >> 4) === 1) {
                    if (param & 15) channel.extraUpMemory = param & 15;
                    this.slidePeriod(channel, -channel.extraUpMemory);
                } else if ((param >> 4) === 2) {
                    if (param & 15) channel.extraDownMemory = param & 15;
                    this.slidePeriod(channel, channel.extraDownMemory);
                }
                break;
        }
    }

    startExtended(channel) {
        const value = channel.param & 15;
        switch (channel.param >> 4) {
            case 0x1:
                if (value) channel.fineUpMemory = value;
                this.slidePeriod(channel, -channel.fineUpMemory * 4);
                break;
            case 0x2:
                if (value) channel.fineDownMemory = value;
                this.slidePeriod(channel, channel.fineDownMemory * 4);
                break;
            case 0x3: channel.isGlissando = value !== 0; break;
            case 0x4: channel.waveControl = (channel.waveControl & 0xF0) | value; break;
            case 0x6:
                if (value === 0) {
                    channel.loopRow = this.row;
                } else {
                    if (channel.loopCount === 0) channel.loopCount = value;
                    else if (--channel.loopCount === 0) break;
                    this.breakRow = channel.loopRow;
                    this.isBreak = true;
                }
                break;
            case 0x7: channel.waveControl = (channel.waveControl & 0x0F) | (value << 4); break;
            case 0xA:
                if (value) channel.fineVolumeUp = value;
                this.slideVolumeTo(channel, channel.volume + channel.fineVolumeUp);
                break;
            case 0xB:
                if (value) channel.fineVolumeDown = value;
                this.slideVolumeTo(channel, channel.volume - channel.fineVolumeDown);
                break;
            case 0xC: if (value === 0) this.setVolume(channel, 0); break;
            case 0xE: if (this.delayRows === 0) this.delayNext = value + 1; break;
        }
    }

    // --- Ticks zwischen den Zeilen ---

    continueEffects() {
        for (let c = 0; c < this.channels.length; c++) {
            const channel = this.channels[c], voice = this.voices[c];
            this.continueVolumeColumn(channel);
            this.continueEffect(channel, voice);
        }
    }

    continueVolumeColumn(channel) {
        const value = channel.volumeColumn & 15;
        switch (channel.volumeColumn >> 4) {
            case 0x6: this.slideVolumeTo(channel, channel.volume - value); break;
            case 0x7: this.slideVolumeTo(channel, channel.volume + value); break;
            case 0xB:
                if (value) channel.vibratoDepth = value;
                this.vibrato(channel);
                break;
            case 0xD: channel.pan = Math.max(0, channel.pan - value); break;
            case 0xE: channel.pan = Math.min(255, channel.pan + value); break;
            case 0xF: this.slideToTarget(channel); break;
        }
    }

    continueEffect(channel, voice) {
        const { command, param } = channel;
        switch (command) {
            case 0x0: if (param) this.arpeggio(channel); break;
            case 0x1:
                if (param) channel.upMemory = param;
                this.slidePeriod(channel, -channel.upMemory * 4);
                break;
            case 0x2:
                if (param) channel.downMemory = param;
                this.slidePeriod(channel, channel.downMemory * 4);
                break;
            case 0x3: this.slideToTarget(channel); break;
            case 0x4:
                if (param & 0x0F) channel.vibratoDepth = param & 0x0F;
                if (param & 0xF0) channel.vibratoSpeed = (param >> 4) * 4;
                this.vibrato(channel);
                break;
            case 0x5:
                this.slideToTarget(channel);
                this.slideVolume(channel);
                break;
            case 0x6:
                this.vibrato(channel);
                this.slideVolume(channel);
                break;
            case 0x7: this.tremolo(channel); break;
            case 0xA: this.slideVolume(channel); break;
            case 0xE: this.continueExtended(channel, voice); break;
            case 0x11:
                if (param) channel.globalMemory = param;
                this.globalVolume = limit(this.globalVolume + ((channel.globalMemory >> 4) || -(channel.globalMemory & 15)), 0, 64);
                break;
            case FX_KEY_OFF: if (this.counter === param) this.release(channel); break;
            case FX_PAN_SLIDE:
                if (param) channel.panMemory = param;
                channel.pan = limit(channel.pan + ((channel.panMemory >> 4) || -(channel.panMemory & 15)), 0, 255);
                break;
            case FX_RETRIGGER: this.retriggerWithVolume(channel, voice); break;
            case FX_TREMOR: this.tremor(channel); break;
        }
    }

    continueExtended(channel, voice) {
        const value = channel.param & 15;
        switch (channel.param >> 4) {
            case 0x9:
                if (value && this.counter % value === 0) {
                    this.triggerNote(channel, voice, 0, false);
                    this.restartInstrument(channel);
                }
                break;
            case 0xC: if (this.counter === value) this.setVolume(channel, 0); break;
            case 0xD:
                if (this.counter !== value) break;
                if (channel.note === NOTE_OFF) {
                    this.release(channel);
                } else {
                    this.triggerNote(channel, voice, channel.note, false);
                    if (channel.hasInstrument) this.resetVolume(channel);
                    this.restartInstrument(channel);
                }
                this.startVolumeColumn(channel, voice);
                break;
        }
    }

    slideVolumeTo(channel, volume) { channel.volume = channel.outVolume = limit(volume, 0, 64); }

    setVolume(channel, volume) {
        this.slideVolumeTo(channel, volume);
        channel.isSudden = true;
    }

    slideVolume(channel) {
        if (channel.param) channel.volumeMemory = channel.param;
        this.slideVolumeTo(channel, channel.volume + ((channel.volumeMemory >> 4) || -(channel.volumeMemory & 15)));
    }

    slidePeriod(channel, change) {
        if (channel.period === 0) return;
        channel.period = channel.outPeriod = limit(channel.period + change, 1, 31999);
        this.usedEffects |= USED.PORTAMENTO;
    }

    slideToTarget(channel) {
        if (channel.slideDirection !== 0) {
            channel.period += channel.slideDirection * channel.slideSpeed;
            if ((channel.targetPeriod - channel.period) * channel.slideDirection <= 0) {
                channel.period = channel.targetPeriod;
                channel.slideDirection = 0;
            }
        }
        channel.outPeriod = channel.isGlissando ? this.nearestNotePeriod(channel) : channel.period;
    }

    arpeggio(channel) {
        const step = (this.speed - this.counter) % 3;
        const halftones = step === 1 ? channel.param >> 4 : step === 2 ? channel.param & 15 : 0;
        channel.outPeriod = this.transpose(channel.period, halftones);
        this.usedEffects |= USED.ARPEGGIO;
    }

    wave(shape, position) {
        const step = (position >> 2) & 31;
        if (shape === 0) return SINE[step];
        if (shape === 1) return position & 128 ? 255 - step * 8 : step * 8;
        return 255;
    }

    vibrato(channel) {
        const { vibratoPosition: position } = channel;
        const swing = (this.wave(channel.waveControl & 3, position) * channel.vibratoDepth) >> 5;
        channel.outPeriod = channel.period + (position & 128 ? -swing : swing);
        channel.vibratoPosition = (position + channel.vibratoSpeed) & 255;
        this.usedEffects |= USED.VIBRATO;
    }

    tremolo(channel) {
        const { param, tremoloPosition: position } = channel;
        if (param & 0x0F) channel.tremoloDepth = param & 0x0F;
        if (param & 0xF0) channel.tremoloSpeed = (param >> 4) * 4;
        const swing = (this.wave((channel.waveControl >> 4) & 3, position) * channel.tremoloDepth) >> 6;
        channel.outVolume = limit(channel.volume + (position & 128 ? -swing : swing), 0, 64);
        channel.tremoloPosition = (position + channel.tremoloSpeed) & 255;
        this.usedEffects |= USED.VIBRATO;
    }

    tremor(channel) {
        if (channel.param) channel.tremorParam = channel.param;
        const on = (channel.tremorParam >> 4) + 1, off = (channel.tremorParam & 15) + 1;
        channel.outVolume = channel.tremorPosition % (on + off) < on ? channel.volume : 0;
        channel.tremorPosition++;
        channel.isSudden = true;
    }

    retriggerWithVolume(channel, voice) {
        if (++channel.retriggerCount < channel.retriggerSpeed) return;
        channel.retriggerCount = 0;
        const { volume, retriggerVolume: mode } = channel;
        let next = volume;
        if (mode >= 1 && mode <= 5) next = volume - (1 << (mode - 1));
        else if (mode === 6) next = (volume >> 1) + (volume >> 3) + (volume >> 4);
        else if (mode === 7) next = volume >> 1;
        else if (mode >= 9 && mode <= 13) next = volume + (1 << (mode - 9));
        else if (mode === 14) next = volume + (volume >> 1);
        else if (mode === 15) next = volume * 2;
        this.setVolume(channel, next);
        const column = channel.volumeColumn;
        if (column >= 0x10 && column <= 0x50) this.setVolume(channel, column - 0x10);
        else if ((column & 0xF0) === 0xC0) channel.pan = (column & 15) * 16;
        this.triggerNote(channel, voice, 0, false);
    }

    // --- Tonhöhen. 64 Periodeneinheiten sind ein Halbton (linear), sonst gelten die Perioden des Amiga. ---

    periodFor(note, finetune) {
        const sixteenths = (note - 1) * 16 + (finetune >> 3);
        return this.module.linearFreq ? 7680 - sixteenths * 4 : amigaPeriod(sixteenths);
    }

    frequencyOf(period) {
        if (period <= 0) return 0;
        return this.module.linearFreq ? 8363 * 2 ** ((4608 - period) / 768) : 8363 * 1712 / period;
    }

    transpose(period, halftones) {
        return this.module.linearFreq ? period - halftones * 64 : Math.round(period * 2 ** (-halftones / 12));
    }

    nearestNotePeriod(channel) {
        const { period, finetune } = channel;
        const sixteenths = this.module.linearFreq ? (7680 - period) / 4 : 192 * Math.log2(27392 / period);
        return this.periodFor(Math.round((sixteenths - (finetune >> 3)) / 16) + 1, finetune);
    }

    // Hüllkurven, Ausklang und Auto-Vibrato, in jedem Tick
    updateVoice(channel, voice, tickSeconds) {
        const { instrument, sample } = channel;
        if (!instrument || !sample) return;
        if (channel.isReleased && channel.fade > 0) channel.fade = Math.max(0, channel.fade - channel.fadeSpeed);

        let volume = channel.outVolume / 64 * (channel.fade / FADE_FULL) * (this.globalVolume / 64);
        if (instrument.volumeEnvelope) volume *= channel.volumeEnvelope.advance(instrument.volumeEnvelope, channel.isReleased) / 64;
        let { pan } = channel;
        if (instrument.panEnvelope) {
            const swing = channel.panEnvelope.advance(instrument.panEnvelope, channel.isReleased) - 32;
            pan += swing * (128 - Math.abs(pan - 128)) / 32;
        }

        let period = channel.outPeriod;
        if (instrument.vibratoDepth > 0) {
            if (channel.autoSweep > 0 && !channel.isReleased) {
                channel.autoDepth += channel.autoSweep;
                if (channel.autoDepth >= instrument.vibratoDepth) {
                    channel.autoDepth = instrument.vibratoDepth;
                    channel.autoSweep = 0;
                }
            }
            channel.autoPosition = (channel.autoPosition + instrument.vibratoRate) & 255;
            const position = channel.autoPosition;
            const swing = instrument.vibratoType === 0 ? AUTO_SINE[position]
                : instrument.vibratoType === 1 ? (position > 127 ? 64 : -64)
                : instrument.vibratoType === 2 ? (((position >> 1) + 64) & 127) - 64
                : ((-(position >> 1) + 64) & 127) - 64;
            period += swing * channel.autoDepth / 64;
        }
        // Anschläge und gesetzte Lautstärken springen, alles andere gleitet über den ganzen Tick.
        voice.set(this.frequencyOf(period), volume, limit(pan, 0, 255) / 255, channel.isSudden ? undefined : tickSeconds);
        channel.isSudden = false;
    }
}
