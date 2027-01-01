// Unser ProTracker-Player mit den Eigenheiten des Players, den UADE für MODs mitbringt. Nur für den Vergleich
// der Register: Stimmen beide damit überein, gibt es außer diesen Unterschieden keinen.
import { ProTrackerPlayer } from '../../js/worklets/lib/protracker-player.js';
import { NOTES_PER_FINETUNE, noteAtPeriod, periodOf } from '../../js/worklets/lib/protracker-periods.js';

const HEADER = 20, HEADER_BYTES = 30;
const HIGHEST_NOTE = 113;
const NOTE_TOO_HIGH = 802;      // Dort landet die Suche nach einem Ton über B-3, den es in der Tabelle nicht gibt.

// Die Tabelle hat in UADE keine Null am Ende einer Reihe; ein zu hohes Arpeggio landet einen Ton weiter.
function periodWithoutGap(finetune, index) {
    const at = finetune * NOTES_PER_FINETUNE + index, row = Math.floor(at / NOTES_PER_FINETUNE);
    return row < 16 ? periodOf(row, at % NOTES_PER_FINETUNE) : 0;
}

function readHeader(bytes, sample) {
    const at = HEADER + (sample - 1) * HEADER_BYTES, word = offset => bytes[at + offset] << 8 | bytes[at + offset + 1];
    return { words: word(22), loopWords: word(28) };
}

// Samples ohne Schleifenlänge bekommen zwei Wörter statt einem; leere Samples behalten ihre Adresse und
// Länge 0.
function adapt(module, bytes) {
    let next = 0;
    const sampleTable = module.sampleTable.map((sample, number) => {
        if (!sample) return sample;
        const { words, loopWords } = readHeader(bytes, number);
        if (words === 0) return { ...sample, start: next, length: 0, loopStart: next };
        next = sample.start + words * 2;
        return loopWords > 0 ? sample : { ...sample, loopLength: 2 };
    });
    return { ...module, sampleTable, lowestPeriod: HIGHEST_NOTE };
}

export class UadeProTracker extends ProTrackerPlayer {
    constructor(module, channels, bytes) {
        super(adapt(module, bytes), channels, module.startOrder);
    }

    reset() {
        super.reset();
        this.hasSlid = false;
    }

    playCell(voice, channel, cells, at) {
        super.playCell(voice, channel, cells, at);
        if (voice.note === 0 || voice.note >= HIGHEST_NOTE || voice.command === 3 || voice.command === 5) return;
        voice.period = NOTE_TOO_HIGH;
        channel.writePER(voice.period);
    }

    // Das erste 1xx oder 2xx eines Stücks bleibt in UADE einen Tick lang ohne Wirkung.
    continueEffect(voice, channel) {
        if (!this.hasSlid && (voice.command === 1 || voice.command === 2)) {
            this.hasSlid = true;
            channel.writePER(voice.period);
            return;
        }
        super.continueEffect(voice, channel);
    }

    slidePeriod(voice, channel, change) {
        this.hasSlid = true;
        super.slidePeriod(voice, channel, change);
    }

    arpeggio(voice, channel) {
        const step = this.counter % 3, halftones = step === 1 ? voice.param >> 4 : voice.param & 15;
        const note = noteAtPeriod(voice.finetune, voice.period);
        if (step === 0 || note + halftones < NOTES_PER_FINETUNE) super.arpeggio(voice, channel);
        else if (note < NOTES_PER_FINETUNE) channel.writePER(periodWithoutGap(voice.finetune, note + halftones));
    }
}
