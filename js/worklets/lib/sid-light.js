// Ein sparsamer SID für schwächere Geräte. Er rechnet nicht jeden Takt, sondern jeden Zeitabschnitt:
// Zwischen zwei Registerzugriffen sind alle Wellenformen bekannt, ihr Mittelwert über den Abschnitt ist
// eine Differenz zweier Flächen. Das unterdrückt Aliasing, und die Arbeit hängt nur noch an der
// Abtastrate. Hüllkurven (mit ADSR-Fehler), Rauschen, Sync, Ringmodulation und kombinierte Wellenformen
// stimmen mit dem Exact-Kern überein. Mischer und Lautstärke sind dieselben Stufen wie in sid-analog.js,
// das Filter ist die schnelle Fassung aus sid-fast-filter.js.

import { analogModel, GATE, NOMINAL_TEMPERATURE, stageOutput } from './sid-analog.js';
import { COMBINED_WAVES_6581, COMBINED_WAVES_8580 } from './sid-combined.js';
import { noiseOutput, SID_8580, SID_MEMORY } from './sid-digital.js';
import { advanceSidEnvelope, initializeSidEnvelope, RATE_COUNTER_PERIOD, switchSidEnvelopeGate } from './sid-envelope.js';
import { SidFastFilter } from './sid-fast-filter.js';

const TURN = 0x1000000;       // ein voller Umlauf des Zählers
const HALF_TURN = TURN / 2;
const STEPS = 4096;
const UNITY = new Float64Array([1, 1, 1]);
const CTRL_SYNC = 2, CTRL_RING = 4, CTRL_TEST = 8;

// Fläche unter einer Wellenform von 0 bis zur Phase i. Die Werte sind schon Spannungen: Der krumme
// D/A-Wandler des 6581 steckt damit in der Tabelle. Gezählt wird ab der Spannung für den Code 0.
function areaTable(volts, codeAt) {
    const table = new Float64Array(STEPS + 2);
    for (let i = 0; i < STEPS; i++) table[i + 1] = table[i] + (volts[codeAt(i)] - volts[0]) / STEPS;
    table[STEPS + 1] = table[STEPS];
    return table;
}

function buildAreas(volts, combined) {
    const areas = [null,
        areaTable(volts, i => ((i < STEPS / 2 ? i : ~i) << 1) & 0xFFF),
        areaTable(volts, i => i), null, areaTable(volts, () => 0xFFF), null, null, null];
    for (const wave of [3, 5, 6, 7]) areas[wave] = areaTable(volts, i => combined[wave][i]);
    return areas;
}

const builtAreas = new Map();

const areaAt = (area, phase) => {
    const x = phase * (STEPS / TURN);
    const i = x | 0;
    return area[i] + (area[i + 1] - area[i]) * (x - i);
};

class LightVoice {
    constructor(chip) {
        this.chip = chip;
        this.freq = 0;
        this.pulseStart = 0; // ab dieser Phase ist der Puls high
        this.pw = 0;
        this.ctrl = 0;
        this.wave = 0;
        this.phase = 0;
        this.lfsr = 0x7FFFFE;
        this.testCycles = 0;
        this.noiseCode = noiseOutput(this.lfsr);
        this.held = chip.volts[0]; // letzte Spannung, wenn keine Wellenform gewählt ist
        this.turn = TURN;    // wo der Zähler von vorn beginnt
        this.crossing = -1;  // wann im Abschnitt das oberste Bit auf eins ging, 0..1
        this.sum = 0;
        this.sustain_level = this.sustain_input = 0;
        this.attack_period = this.decay_period = this.release_period = RATE_COUNTER_PERIOD[0];
        initializeSidEnvelope(this);
    }

    // $D41B und $D41C; nur wenn ein Stück sie liest, lohnt sich der genaue Wert
    get waveOut8Bit() {
        this.chip.flush();
        const { wave, phase } = this;
        const step = (phase * (STEPS / TURN)) | 0;
        if (wave === 0) return 0;
        if (wave & 8) return this.noiseCode >> 4;
        if ((wave & 4) && phase < this.pulseStart) return 0;
        if (wave === 4) return 255;
        if (wave === 2) return step >> 4;
        if (wave === 1) return (((step < STEPS / 2 ? step : ~step) << 1) & 0xFFF) >> 4;
        return this.chip.combined[wave][step] >> 4;
    }

    get env8Bit() {
        this.chip.flush();
        return this.envelope_counter;
    }
}

export class SidLight {
    constructor(model, clockHz) {
        this.model = model;
        this.clockHz = clockHz;
        const is8580 = model === SID_8580;
        this.memory = SID_MEMORY[model];
        this.analog = analogModel(model);
        this.volts = this.analog.wave;
        this.combined = is8580 ? COMBINED_WAVES_8580 : COMBINED_WAVES_6581;
        if (!builtAreas.has(model)) builtAreas.set(model, buildAreas(this.volts, this.combined));
        this.areas = builtAreas.get(model);

        this.regs = new Uint8Array(29);
        this.registerWrites = 0;
        this.d418Writes = 0;
        this._temperature = NOMINAL_TEMPERATURE;
        this.voices = [new LightVoice(this), new LightVoice(this), new LightVoice(this)];
        this.cycles = 0;       // seit dem letzten Abrechnen vergangene Takte
        this.total = 0;        // Takte im laufenden Sample
        this.volumeSum = 0;
        this.voiceVolts = new Float64Array(3);
        this.volume = 0;
        this.setRate(96000);
    }

    get temperature() { return this._temperature; }
    set temperature(celsius) {
        this._temperature = celsius;
        this.filter.setTemperature(celsius - NOMINAL_TEMPERATURE);
    }

    get activeCutoff() { return this.filter.hz; }

    setRate(hz) {
        this.filter = new SidFastFilter(this.model, hz);
        this.filter.setTemperature(this._temperature - NOMINAL_TEMPERATURE);
        this.updateFilter();
        this.lowPassed = 0;
        this.coupling = 0;
        this.couplingCoef = 1 - Math.exp(-2 * Math.PI * 1.2 / hz);
        this.outputCoef = 1 - Math.exp(-2 * Math.PI * 15900 / hz);
    }

    updateFilter() {
        this.filter.set((this.regs[21] & 7) | (this.regs[22] << 3), this.regs[23] >> 4);
    }

    // Ein Takt ist vergangen; gerechnet wird erst beim nächsten Zugriff oder Sample.
    clock() { this.cycles++; }

    writeReg(reg, value) {
        if (reg >= 29) return;
        this.flush();
        this.registerWrites++;
        const before = this.regs[reg];
        this.regs[reg] = value;
        if (reg < 21) {
            this.writeVoice(this.voices[(reg / 7) | 0], reg % 7, value);
        } else if (reg < 24) {
            if (before !== value) this.updateFilter();
        } else if (reg === 24) {
            this.d418Writes++;
        }
    }

    writeVoice(voice, offset, value) {
        switch (offset) {
            case 0: voice.freq = (voice.freq & 0xFF00) | value; break;
            case 1: voice.freq = (voice.freq & 0x00FF) | (value << 8); break;
            case 2: voice.pw = (voice.pw & 0x0F00) | value; voice.pulseStart = voice.pw * 4096; break;
            case 3: voice.pw = (voice.pw & 0x00FF) | ((value & 15) << 8); voice.pulseStart = voice.pw * 4096; break;
            case 4:
                if ((value ^ voice.ctrl) & 1) switchSidEnvelopeGate(voice, (value & 1) !== 0);
                // Ohne Wellenform hält der Wandler seine letzte Spannung. Manche Digis bestehen nur daraus.
                if (value < 16) voice.held = this.momentary(voice, this.voices[(this.voices.indexOf(voice) + 2) % 3]);
                this.writeTestBit(voice, (value & CTRL_TEST) !== 0);
                voice.ctrl = value;
                voice.wave = value >> 4;
                // Beim 6581 zieht eine Kombination mit Säge das oberste Bit des Zählers herunter: halber Umlauf.
                voice.turn = this.model !== SID_8580 && (voice.wave & 2) !== 0 && (voice.wave & 0xD) !== 0 ? HALF_TURN : TURN;
                if (voice.phase >= voice.turn) voice.phase -= voice.turn;
                break;
            case 5:
                voice.attack_period = RATE_COUNTER_PERIOD[value >> 4];
                voice.decay_period = RATE_COUNTER_PERIOD[value & 15];
                switchSidEnvelopeGate(voice, voice.gate, true);
                break;
            case 6:
                voice.sustain_level = (value >> 4) * 17;
                voice.release_period = RATE_COUNTER_PERIOD[value & 15];
                switchSidEnvelopeGate(voice, voice.gate, true);
                break;
        }
    }

    // Solange TEST steht, hält alles an. Lange gehalten läuft das Rauschregister mit Einsen voll, beim
    // Loslassen schiebt es einmal.
    writeTestBit(voice, test) {
        if (test && (voice.ctrl & CTRL_TEST) === 0) {
            voice.phase = 0;
            voice.testCycles = 0;
        } else if (!test && (voice.ctrl & CTRL_TEST) !== 0) {
            const { noiseHold, noiseFade } = this.memory;
            for (let held = voice.testCycles; held >= noiseHold && voice.lfsr !== 0x7FFFFF; held -= noiseFade) {
                voice.lfsr = (voice.lfsr | (voice.lfsr << 1) | 1) & 0x7FFFFF;
            }
            voice.lfsr = ((voice.lfsr << 1) & 0x7FFFFF) | ((~voice.lfsr >> 17) & 1);
            voice.noiseCode = noiseOutput(voice.lfsr);
        }
    }

    // Rechnet die aufgelaufenen Takte in einem Stück ab.
    flush() {
        const cycles = this.cycles;
        if (cycles === 0) return;
        this.cycles = 0;
        this.total += cycles;
        this.volumeSum += cycles * (this.regs[24] & 15);

        const voices = this.voices;
        for (let v = 0; v < 3; v++) {
            const voice = voices[v];
            advanceSidEnvelope(voice, cycles);
            voice.crossing = -1;
            if (voice.ctrl & CTRL_TEST) {
                voice.testCycles += cycles;
                continue;
            }
            const end = voice.phase + voice.freq * cycles;
            if (voice.phase < HALF_TURN ? end >= HALF_TURN : end >= TURN + HALF_TURN) {
                voice.crossing = ((voice.phase < HALF_TURN ? HALF_TURN : TURN + HALF_TURN) - voice.phase) / (end - voice.phase);
            }
        }
        for (let v = 0; v < 3; v++) {
            const voice = voices[v];
            const source = voices[v === 0 ? 2 : v - 1];
            voice.sum += cycles * this.average(voice, source, cycles) * this.analog.envelope[voice.envelope_counter];
        }
        for (let v = 0; v < 3; v++) voices[v].phase = voices[v].nextPhase;
    }

    // Mittelwert der Wellenform über den Abschnitt; merkt sich in nextPhase, wo er endet.
    average(voice, source, cycles) {
        const start = voice.phase;
        if (voice.ctrl & CTRL_TEST) {
            voice.nextPhase = 0;
            return this.valueAt(voice, source, 0, 0);
        }
        const advance = voice.freq * cycles;
        const isSynced = (voice.ctrl & CTRL_SYNC) !== 0 && source.crossing >= 0;
        if (voice.wave & 8) return this.averageNoise(voice, start, advance, isSynced ? advance * (1 - source.crossing) : -1);
        this.shiftNoise(voice, start, start + advance);
        if (!isSynced) {
            const end = start + advance;
            voice.nextPhase = end >= voice.turn ? end - voice.turn : end;
            return this.valueAt(voice, source, start, advance);
        }
        // Hard Sync: der Zähler beginnt mitten im Abschnitt von vorn.
        const first = source.crossing;
        voice.nextPhase = advance * (1 - first);
        return this.valueAt(voice, source, start, advance * first) * first + this.valueAt(voice, source, 0, advance * (1 - first)) * (1 - first);
    }

    valueAt(voice, source, start, length) {
        const wave = voice.wave & 7;
        if (voice.wave === 0) return voice.held;
        if (wave === 0) return this.volts[voice.noiseCode]; // Rauschen, das ein gesetztes Testbit anhält
        if ((voice.ctrl & CTRL_RING) !== 0 && (wave & 3) === 1) {
            // Ist das oberste Bit der Nachbarstimme null, steht das Dreieck auf dem Kopf.
            const { crossing } = source;
            const flipped = source.phase < HALF_TURN ? (crossing >= 0 ? crossing : 1) : (crossing >= 0 ? 1 - crossing : 0);
            const turned = start >= HALF_TURN ? start - HALF_TURN : start + HALF_TURN;
            return (flipped < 1 ? this.areaMean(voice, wave, start, length) * (1 - flipped) : 0) +
                (flipped > 0 ? this.areaMean(voice, wave, turned, length) * flipped : 0);
        }
        return this.areaMean(voice, wave, start, length);
    }

    // Mittlere Spannung zwischen start und start + length
    areaMean(voice, wave, start, length) {
        const area = this.areas[wave];
        // Bei sehr kurzen Abschnitten zählt eine ganze Stufe des Zählers.
        const span = length > TURN / STEPS ? length : TURN / STEPS;
        const from = (wave & 4) !== 0 ? voice.pulseStart : 0;
        const end = start + span;
        const { turn } = voice;
        let sum = this.areaBetween(area, from, start, end < turn ? end : turn);
        if (end > turn) sum += this.areaBetween(area, from, 0, end - turn);
        return this.volts[0] + sum * TURN / span;
    }

    areaBetween(area, from, start, end) {
        if (end <= from) return 0;
        return areaAt(area, end) - areaAt(area, start > from ? start : from);
    }

    averageNoise(voice, start, advance, restart) {
        const end = start + advance;
        voice.nextPhase = restart >= 0 ? restart : (end >= TURN ? end - TURN : end);
        const before = this.volts[voice.noiseCode];
        if (!this.shiftNoise(voice, start, end)) return before;
        if (voice.wave !== 8) voice.noiseCode = 0; // zusammen mit anderen Wellenformen läuft das Register leer
        const share = ((end + 0x80000) % 0x100000) / advance;
        return before + (this.volts[voice.noiseCode] - before) * share;
    }

    // Das Register schiebt, sobald Bit 19 des Zählers auf eins geht, auch wenn gerade niemand zuhört.
    shiftNoise(voice, start, end) {
        const from = Math.floor((start + 0x80000) / 0x100000), to = Math.floor((end + 0x80000) / 0x100000);
        if (from === to) return false;
        for (let i = from; i < to; i++) voice.lfsr = ((voice.lfsr << 1) & 0x7FFFFF) | (((voice.lfsr >> 22) ^ (voice.lfsr >> 17)) & 1);
        voice.noiseCode = noiseOutput(voice.lfsr);
        return true;
    }

    // Spannung der drei Stimmen und die Lautstärke, gemittelt über die Zeit seit dem letzten Aufruf. Ein
    // Sample endet meist mitten in einem Takt. remainder ist der Teil des nächsten Takts, der noch dazugehört;
    // ohne ihn wackelt die Abtastzeit um einen Takt, und hohe Töne bekommen schiefe Nebentöne.
    collect(remainder = 0) {
        this.flush();
        const { voices, analog } = this;
        const scale = 1 / Math.max(1e-9, this.total + remainder);
        for (let v = 0; v < 3; v++) {
            const voice = voices[v];
            const ahead = remainder * this.momentary(voice, voices[v === 0 ? 2 : v - 1]) * analog.envelope[voice.envelope_counter];
            this.voiceVolts[v] = (voice.sum + ahead) * scale;
            voice.sum = -ahead;
        }
        const volumeAhead = remainder * (this.regs[24] & 15);
        this.volume = (this.volumeSum + volumeAhead) * scale;
        this.volumeSum = -volumeAhead;
        this.total = -remainder;
    }

    // Spannung in diesem Augenblick
    momentary(voice, source) {
        const { wave, phase } = voice;
        if (wave === 0) return voice.held;
        if (wave & 8) return this.volts[voice.noiseCode];
        if ((wave & 4) !== 0 && phase < voice.pulseStart) return this.volts[0];
        const isTurned = wave === 1 && (voice.ctrl & CTRL_RING) !== 0 && source.phase < HALF_TURN;
        const area = this.areas[wave & 7];
        const step = ((isTurned ? phase ^ HALF_TURN : phase) * (STEPS / TURN)) | 0;
        return this.volts[0] + (area[step + 1] - area[step]) * STEPS;
    }

    // Filter, Mischer und Lautstärke. gains: Anteil jeder Stimme, externalVolts: Gleichspannung an EXT IN.
    // Liegt nur eine Stimme am Filter, bekommt sie ihren Anteil erst dahinter: Der Klang des Filters hängt
    // am Pegel und soll auf beiden Seiten derselbe sein.
    mix(filter, gains, externalVolts) {
        const { analog } = this;
        const { p } = analog;
        const routing = this.regs[23], mode = this.regs[24];
        const rest = GATE - p.voiceRest;
        const voicesAtFilter = routing & 7;
        const isSingle = voicesAtFilter === 1 || voicesAtFilter === 2 || voicesAtFilter === 4;
        const centre = p.ampCentre;
        let filterGain = 1;
        let direct = (rest - externalVolts) * (rest - externalVolts), count = 1, filtered = 0, filteredCount = 0;
        for (let v = 0; v < 3; v++) {
            if (routing & (1 << v)) {
                const gate = rest - this.voiceVolts[v] * (isSingle ? 1 : gains[v]);
                filtered += gate * gate;
                filteredCount++;
                if (isSingle) filterGain = gains[v];
            } else if (v < 2 || (mode & 0x80) === 0) {
                const gate = rest - this.voiceVolts[v] * gains[v];
                direct += gate * gate;
                count++;
            }
        }

        filter.process(filtered, filteredCount);
        if (mode & 0x10) { direct += (GATE - p.lowOffset - centre - (filter.low - centre) * filterGain) ** 2; count++; }
        if (mode & 0x20) { direct += (GATE - p.bandOffset - centre - (filter.band - centre) * filterGain) ** 2; count++; }
        if (mode & 0x40) { direct += (GATE - p.highOffset - centre - (filter.high - centre) * filterGain) ** 2; count++; }

        const mixed = GATE - stageOutput(analog.mixer[count], p.mixer * direct);
        // Ändert sich die Lautstärke mitten im Abschnitt (Digis), liegt der Mittelwert zwischen zwei Stufen.
        const step = Math.min(14, this.volume | 0);
        const lower = stageOutput(analog.volume[step], (p.volume * step + p.volumeRest) * mixed * mixed);
        const upper = stageOutput(analog.volume[step + 1], (p.volume * (step + 1) + p.volumeRest) * mixed * mixed);
        return (lower + (upper - lower) * (this.volume - step) - p.outputRest) * p.outputGain;
    }

    render(remainder = 0) {
        this.collect(remainder);
        this.lowPassed += this.outputCoef * (this.mix(this.filter, UNITY, 0) - this.lowPassed);
        this.coupling += this.couplingCoef * (this.lowPassed - this.coupling);
        return this.lowPassed - this.coupling;
    }

    // Der Koppelkondensator ist schon geladen, sonst begänne jedes Stück mit einem Schlag.
    settleOutput() {
        for (let i = 0; i < 400; i++) {
            this.cycles = 10;
            this.render();
        }
        this.coupling = this.lowPassed;
    }
}
