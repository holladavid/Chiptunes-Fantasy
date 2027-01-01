// Der COSO-Player von Jochen Hippel: 50-mal je Sekunde eine Zeile Paula-Register für vier Stimmen. Kein Ton,
// kein DOM, kein Speicherbedarf im Betrieb.
//
// Jede Stimme liest drei kleine Programme: das Pattern (Noten und Dauer), das Instrument (Tonhöhen, Wellen)
// und die Hüllkurve des Timbres (Lautstärke). Alle Regeln sind Register für Register gegen den Original-Code
// geprüft, der in UADE läuft; was in keinem Stück vorkommt, ist als ungeprüft markiert.
// Siehe doc/specs/hipc-coso-verified-spec.md.

const VOICES = 4;
const MOST_COMMANDS = 32;           // gegen Programme, die sich im Kreis drehen, ohne Zeit zu verbrauchen
const KEEP_INSTRUMENT = 0x80;       // Timbre, das das laufende Instrument in Ruhe lässt
const NO_SAMPLE = -1;

// Note → Periode: vier Oktaven, eine Oktave am Anschlag und eine tiefe. Alles darüber bleibt still.
export const COSO_PERIODS = new Uint16Array([
    1712, 1616, 1524, 1440, 1356, 1280, 1208, 1140, 1076, 1016, 960, 906,
     856,  808,  762,  720,  678,  640,  604,  570,  538,  508, 480, 453,
     428,  404,  381,  360,  339,  320,  302,  285,  269,  254, 240, 226,
     214,  202,  190,  180,  170,  160,  151,  143,  135,  127, 120, 113,
     113,  113,  113,  113,  113,  113,  113,  113,  113,  113, 113, 113,
    3424, 3232, 3048, 2880, 2712, 2560, 2416, 2280, 2152, 2032, 1920, 1812
]);

// Aufbau von regs: je Stimme STRIDE Werte. Adressen zählen Bytes ab Beginn der PCM-Bank, Längen Wörter.
export const REG = Object.freeze({
    PERIOD: 0,        // wie AUDxPER, 16 Bit
    VOLUME: 1,        // 0–64
    SAMPLE: 2,        // Nummer der Welle, -1 vor der ersten
    RESTART: 3,       // 1: DMA neu starten, zuerst START/START_LEN, danach LOOP/LOOP_LEN
    START: 4,
    START_LEN: 5,
    LOOP: 6,          // was nach dem Ende des laufenden Stücks klingt
    LOOP_LEN: 7,
    STRIDE: 8
});

const signed8 = value => (value << 24) >> 24;
const signed16 = value => (value << 16) >> 16;

class Voice {
    constructor(index) {
        this.index = index;
        this.reset();
    }

    reset() {
        // Pattern
        this.division = this.patternAt = this.patternEnd = 0;
        this.patternSpeed = 1;
        this.channelVolume = 100;
        this.timbreOffset = this.transpose = this.wait = this.note = 0;
        this.laps = 0;
        // Instrument
        this.instrument = this.instrumentStart = this.instrumentAt = this.instrumentWait = 0;
        this.isInstrumentDone = true;
        this.pitch = 0;
        this.isPitchAbsolute = false;
        // Welle und wanderndes Schleifenfenster
        this.sample = NO_SAMPLE;
        this.keptSample = NO_SAMPLE;   // Gedächtnis von Befehl $E7
        this.restarts = false;
        this.start = this.startWords = this.loop = this.loopWords = 0;
        this.isSliding = false;
        this.slideStep = this.slideSpeed = this.slideWait = 0;
        // Hüllkurve
        this.timbreStart = this.envelopeAt = this.envelopeWait = this.sustain = 0;
        this.envelopeSpeed = 1;
        this.isEnvelopeDone = true;
        this.level = 0;
        // Vibrato und Gleiten
        this.vibratoDelay = this.vibratoStep = this.vibratoDepth = this.vibratoAt = 0;
        this.isVibratoRising = false;
        this.isGliding = false;
        this.glideSlope = this.glideTicks = 0;
    }
}

export class CosoReplayer {
    // mod: Ergebnis von parseCoso(). options: song, loop (Standard: endlos)
    constructor(mod, { song = mod.selectedSong, loop = true } = {}) {
        const { header: { counts, pos }, divisions, songs, sampleTable } = mod;
        this.data = mod.data;
        this.instruments = mod.instrumentOffsets;
        this.instrumentCount = counts.instruments;
        this.instrumentsEnd = pos.timbres;
        this.timbres = mod.timbreOffsets;
        this.timbreCount = counts.timbres;
        this.timbresEnd = pos.monopatterns;
        this.patterns = mod.monopatternOffsets;
        this.patternEnds = mod.monopatternEnds;
        this.patternCount = counts.monopatterns;
        this.divisions = divisions;

        this.sampleStart = Int32Array.from(sampleTable, sample => sample.start);
        this.sampleEnd = Int32Array.from(sampleTable, sample => sample.start + sample.length);
        this.sampleLoop = Int32Array.from(sampleTable, sample => sample.start + sample.loopStart);
        this.sampleLoopWords = Int32Array.from(sampleTable, sample => sample.looped ? sample.loopLength >> 1 : 1);

        this.song = songs[song];
        this.isLooping = loop;
        this.voices = Array.from({ length: VOICES }, (_, index) => new Voice(index));
        this.regs = new Int32Array(VOICES * REG.STRIDE);
        // Verweise auf Dinge, die es nicht gibt, und abgebrochene Endlosschleifen. Beides bleibt 0, wenn das Stück stimmt.
        this.stats = { invalid: 0, runaway: 0 };
        this.reset();
    }

    reset() {
        this.tickCount = 0;       // Ticks seit Beginn, läuft über Wiederholungen hinweg weiter
        this.passTick = 0;        // Ticks im aktuellen Durchlauf, beginnt bei jeder Wiederholung mit 1
        this.loopCount = 0;
        this.hasWrapped = false;
        this.finished = false;
        this.regs.fill(0);
        for (const voice of this.voices) {
            voice.reset();
            this.enterDivision(voice, this.song.start);
            this.writeRegisters(voice);
        }
    }

    // Stellt den Zustand nach ticks Ticks her.
    seek(ticks) {
        this.reset();
        for (let i = 0; i < ticks && !this.finished; i++) this.tick();
    }

    tick() {
        if (this.finished) {
            this.silence();
            return;
        }
        for (const voice of this.voices) {
            voice.restarts = false;
            this.stepPattern(voice);
            if (this.finished) {
                this.silence();
                break;
            }
            this.stepInstrument(voice);
            this.stepSlide(voice);
            this.stepEnvelope(voice);
            this.writeRegisters(voice);
        }
        this.tickCount++;
        this.passTick = this.hasWrapped ? 1 : this.passTick + 1;
        this.hasWrapped = false;
    }

    silence() {
        for (let i = 0; i < VOICES; i++) {
            this.regs[i * REG.STRIDE + REG.VOLUME] = 0;
            this.regs[i * REG.STRIDE + REG.RESTART] = 0;
        }
    }

    // ---- Ablauf des Songs ----

    // Der Effekt ist ein Versatz für die Timbres, $8x das Ende des Songs (ungeprüft) oder $Fx die Lautstärke der
    // Stimme. $Ex steht in zwei Stücken aus Amberstar; der Player übergeht ihn.
    enterDivision(voice, division) {
        const at = division * VOICES + voice.index, effect = this.divisions.effect[at];
        voice.division = division;
        voice.transpose = this.divisions.transpose[at];
        if (effect < 0x80) voice.timbreOffset = effect;
        else if (effect >> 4 === 0x8) this.finished = true;
        else if (effect >> 4 === 0xF) voice.channelVolume = (effect & 15) === 0 ? 100 : (16 - (effect & 15)) * 6;

        let pattern = this.divisions.pattern[at];
        if (pattern >= this.patternCount) {
            this.stats.invalid++;
            pattern = 0;
        }
        voice.patternAt = this.patterns[pattern];
        voice.patternEnd = this.patternEnds[pattern];
    }

    nextDivision(voice) {
        if (voice.division < this.song.end) {
            this.enterDivision(voice, voice.division + 1);
            return;
        }
        if (!this.isLooping) {
            this.finished = true;
            return;
        }
        voice.laps++;
        if (voice.index === 0) {
            this.loopCount++;
            this.hasWrapped = true;
        }
        this.enterDivision(voice, this.song.start);
    }

    stepPattern(voice) {
        if (voice.wait > 0) {
            voice.wait--;
            return;
        }
        const { data } = this;
        for (let i = 0; i < MOST_COMMANDS; i++) {
            const at = voice.patternAt, code = data[at];
            if (at >= voice.patternEnd || code === 0xFF) {
                this.nextDivision(voice);
                if (this.finished) return;
                continue;
            }
            if (code >= 0xFD) {                 // $FE: Dauer der folgenden Noten, $FD: dasselbe als Pause
                voice.patternSpeed = data[at + 1] + 1;
                voice.patternAt += 2;
                if (code === 0xFE) continue;
            } else {
                const info = data[at + 1], hasExtra = (info & 0xE0) !== 0;
                voice.patternAt += hasExtra ? 3 : 2;
                this.playNote(voice, code, info, hasExtra ? data[at + 2] : 0);
            }
            voice.wait = voice.patternSpeed * this.song.speed - 1;
            return;
        }
        this.stats.runaway++;
    }

    // info: Bit 0–4 Timbre, Bit 5 Gleiten mit Steigung extra, Bit 6 Instrument extra statt dem des Timbres
    playNote(voice, code, info, extra) {
        voice.note = code & 0x7F;
        voice.isGliding = (info & 0x20) !== 0;
        voice.glideSlope = signed8(extra);
        voice.glideTicks = 0;
        if (code === 0 || code >= 0x80) return; // nur neue Tonhöhe, alles andere läuft weiter

        const timbre = (info & 0x1F) + voice.timbreOffset;
        if (timbre >= this.timbreCount) {
            this.stats.invalid++;
            return;
        }
        const { data } = this, at = this.timbres[timbre];
        if (data[at + 1] !== KEEP_INSTRUMENT) this.startInstrument(voice, (info & 0x40) !== 0 ? extra : data[at + 1]);

        voice.timbreStart = at;
        voice.envelopeSpeed = data[at] || 1;
        voice.envelopeAt = at + 5;
        voice.envelopeWait = voice.envelopeSpeed - 1;
        voice.sustain = 0;
        voice.isEnvelopeDone = false;

        // Das Dreieck beginnt oben, der Ton also tief.
        voice.vibratoStep = data[at + 2];
        voice.vibratoDepth = voice.vibratoAt = data[at + 3];
        voice.vibratoDelay = data[at + 4];
        voice.isVibratoRising = false;
    }

    // ---- Instrument ----

    startInstrument(voice, instrument) {
        if (instrument < this.instrumentCount) voice.instrument = instrument;
        else this.stats.invalid++;
        voice.instrumentStart = voice.instrumentAt = this.instruments[voice.instrument];
        voice.instrumentWait = 0;
        voice.isInstrumentDone = false;
    }

    stepInstrument(voice) {
        if (voice.isInstrumentDone) return;
        if (voice.instrumentWait > 0) {
            voice.instrumentWait--;
            return;
        }
        const { data } = this;
        // Ein Programm ohne Ende läuft in das nächste weiter.
        for (let i = 0; i < MOST_COMMANDS && voice.instrumentAt < this.instrumentsEnd; i++) {
            const at = voice.instrumentAt, code = data[at];
            if (code < 0xE0) {                  // Tonhöhe für diesen Tick; Bit 7: unabhängig von der Note
                voice.pitch = code & 0x7F;
                voice.isPitchAbsolute = code >= 0x80;
                voice.instrumentAt++;
                return;
            }
            switch (code) {
                case 0xE0:                      // weiter bei
                    voice.instrumentAt = voice.instrumentStart + data[at + 1];
                    break;
                case 0xE1:                      // Ende
                    voice.isInstrumentDone = true;
                    return;
                case 0xE2:                      // Welle und Hüllkurve von vorn
                    this.restartSample(voice, data[at + 1]);
                    this.restartEnvelope(voice);
                    voice.keptSample = NO_SAMPLE;
                    voice.instrumentAt += 2;
                    break;
                case 0xE3:                      // Vibrato: Schritt, Tiefe; es läuft von seinem Stand aus weiter
                    voice.vibratoStep = data[at + 1];
                    voice.vibratoDepth = data[at + 2];
                    voice.instrumentAt += 3;
                    break;
                case 0xE4:                      // Welle wechseln, ohne den Ton zu unterbrechen
                    this.changeSample(voice, data[at + 1]);
                    voice.instrumentAt += 2;
                    break;
                case 0xE5: {                    // wanderndes Fenster in der Welle: Beginn, Länge, Schritt, Tempo
                    this.restartSample(voice, data[at + 1]);
                    const start = this.word(at + 2);
                    if (start !== 0xFFFF && voice.sample !== NO_SAMPLE) voice.loop = this.sampleStart[voice.sample] + start * 2;
                    this.startSlide(voice, at + 4);
                    voice.start = voice.loop;
                    voice.startWords = voice.loopWords;
                    this.restartEnvelope(voice);
                    voice.instrumentAt += 9;
                    break;
                }
                case 0xE6:                      // das Fenster der laufenden Welle wandern lassen (ungeprüft)
                    this.startSlide(voice, at + 1);
                    voice.instrumentAt += 6;
                    break;
                case 0xE7:                      // wie $E2, aber dieselbe Welle läuft weiter
                    if (data[at + 1] !== voice.keptSample) {
                        this.restartSample(voice, data[at + 1]);
                        voice.keptSample = data[at + 1];
                    }
                    voice.isSliding = false;
                    this.restartEnvelope(voice);
                    voice.instrumentAt += 2;
                    break;
                case 0xE8:                      // Ticks lang nichts tun
                    voice.instrumentWait = data[at + 1];
                    voice.instrumentAt += 2;
                    if (voice.instrumentWait > 0) {
                        voice.instrumentWait--;
                        return;
                    }
                    break;
                case 0xE9:                      // wie $E2, zweiter Wert unbekannt (ungeprüft)
                    this.restartSample(voice, data[at + 1]);
                    voice.instrumentAt += 3;
                    break;
                default:
                    this.stats.invalid++;
                    voice.instrumentAt++;
            }
        }
        voice.isInstrumentDone = true;
        this.stats.runaway++;
    }

    changeSample(voice, sample) {
        if (sample >= this.sampleStart.length) {
            this.stats.invalid++;
            return false;
        }
        voice.sample = sample;
        voice.loop = this.sampleLoop[sample];
        voice.loopWords = this.sampleLoopWords[sample];
        voice.isSliding = false;
        return true;
    }

    restartSample(voice, sample) {
        if (!this.changeSample(voice, sample)) return;
        voice.restarts = true;
        voice.start = this.sampleStart[sample];
        voice.startWords = (this.sampleEnd[sample] - voice.start) >> 1;
    }

    word(at) { return (this.data[at] << 8) | this.data[at + 1]; }

    startSlide(voice, at) {
        voice.isSliding = true;
        voice.loopWords = this.word(at);
        voice.slideStep = signed16(this.word(at + 2)) * 2;
        voice.slideSpeed = this.data[at + 4];
        voice.slideWait = voice.slideSpeed + 1;  // im Tick des Befehls steht es noch
    }

    // Das Fenster wandert, solange es ganz in der Welle liegt, dann bleibt es stehen.
    stepSlide(voice) {
        if (!voice.isSliding) return;
        if (voice.slideWait > 0) {
            voice.slideWait--;
            return;
        }
        voice.slideWait = voice.slideSpeed;
        const next = voice.loop + voice.slideStep;
        if (next + voice.loopWords * 2 <= this.sampleEnd[voice.sample]) voice.loop = next;
    }

    // ---- Hüllkurve ----

    restartEnvelope(voice) {
        voice.envelopeAt = voice.timbreStart + 5;
        voice.envelopeWait = voice.sustain = 0;
        voice.isEnvelopeDone = false;
    }

    stepEnvelope(voice) {
        if (voice.isEnvelopeDone) return;
        if (voice.sustain > 0) {
            voice.sustain--;
            return;
        }
        if (voice.envelopeWait > 0) {
            voice.envelopeWait--;
            return;
        }
        voice.envelopeWait = voice.envelopeSpeed - 1;
        const { data } = this;
        for (let i = 0; i < MOST_COMMANDS && voice.envelopeAt < this.timbresEnd; i++) {
            const code = data[voice.envelopeAt];
            if (code === 0xE8) {                // Ticks lang halten; danach zählt die Dauer des letzten Werts weiter
                voice.sustain = data[voice.envelopeAt + 1];
                voice.envelopeAt += 2;
                if (voice.sustain > 0) {
                    voice.sustain--;
                    return;
                }
            } else if (code === 0xE0) {         // weiter bei
                voice.envelopeAt = voice.timbreStart + data[voice.envelopeAt + 1];
            } else if (code > 0xE0 && code < 0xE8) {
                voice.isEnvelopeDone = true;
                return;
            } else {
                voice.level = code;
                voice.envelopeAt++;
                return;
            }
        }
        voice.isEnvelopeDone = true;
        this.stats.runaway++;
    }

    // ---- Tonhöhe ----

    // Ein Dreieck zwischen 0 und Tiefe; in der Mitte ist die Note rein. An beiden Enden bleibt es einen Tick
    // stehen: Es dreht erst um, wenn es darüber hinaus wollte.
    stepVibrato(voice) {
        if (voice.isVibratoRising) {
            voice.vibratoAt += voice.vibratoStep;
            if (voice.vibratoAt > voice.vibratoDepth) {
                voice.vibratoAt = voice.vibratoDepth;
                voice.isVibratoRising = false;
            }
        } else {
            voice.vibratoAt -= voice.vibratoStep;
            if (voice.vibratoAt < 0) {
                voice.vibratoAt = 0;
                voice.isVibratoRising = true;
            }
        }
        return voice.vibratoAt - (voice.vibratoDepth >> 1);
    }

    nextPeriod(voice) {
        const note = (voice.isPitchAbsolute ? voice.pitch : voice.pitch + voice.note + voice.transpose) & 0x7F;
        let period = COSO_PERIODS[note] ?? 0;
        if (voice.vibratoDelay > 0) voice.vibratoDelay--;
        else period += (period * this.stepVibrato(voice)) >> 10;
        if (voice.isGliding) {
            const distance = ++voice.glideTicks * voice.glideSlope;
            const change = (period * Math.abs(distance)) >> 10;
            period += distance > 0 ? -change : change;
        }
        return period & 0xFFFF;                 // weites Gleiten läuft über 0 hinaus, wie im Register
    }

    writeRegisters(voice) {
        const { regs } = this, at = voice.index * REG.STRIDE;
        regs[at + REG.PERIOD] = this.nextPeriod(voice);
        regs[at + REG.VOLUME] = Math.min(64, (voice.level * voice.channelVolume / 100) | 0);
        regs[at + REG.SAMPLE] = voice.sample;
        regs[at + REG.RESTART] = voice.restarts ? 1 : 0;
        regs[at + REG.START] = voice.start;
        regs[at + REG.START_LEN] = voice.startWords;
        regs[at + REG.LOOP] = voice.loop;
        regs[at + REG.LOOP_LEN] = voice.loopWords;
    }
}

// Spielt einen Song ohne Ton bis zum Ende. complete ist false, wenn er nach maxTicks noch läuft.
export function cosoSongTicks(mod, song, maxTicks = 360000) {
    const replayer = new CosoReplayer(mod, { song, loop: false });
    while (!replayer.finished && replayer.tickCount < maxTicks) replayer.tick();
    return { ticks: replayer.finished ? replayer.tickCount - 1 : replayer.tickCount, complete: replayer.finished };
}
