// Taktuhr des Scene DJ: findet Tempo, Schlag und Takt.
//
// MOD und XM verraten die Zeile, die gerade spielt; daraus folgt der Takt exakt. Bei allen anderen
// Formaten sucht die Uhr in den Anschlägen der letzten zehn Sekunden den Abstand, in dem sie sich
// wiederholen (Autokorrelation). Danach zählt sie mit, auf welche der 16 Zeilen eines Takts die
// kräftigen und tiefen Schläge fallen: Dort beginnen Schlag und Takt.

const STEP = 0.01;                 // Raster der Anschlagkurve in Sekunden
const HISTORY = 1000;
const FIRST_LOOK = 250;            // so viele Schritte braucht die Uhr für ein erstes Tempo
const LOOK_EVERY = 50;
const SHORTEST = 28;               // 0,28 bis 1,1 Sekunden je Schlag
const LONGEST = 110;
const USUAL_BEAT = 48;             // 125 BPM: sechs Ticks je Zeile bei 50 Hz
const TEMPO_WIDTH = 0.55;          // in Oktaven
const HARMONICS = [[1, 1], [2, 1], [4, 1], [8, 0.7]];
const ROWS_PER_BEAT = 4;
const ROWS_PER_BAR = 16;
const HEARD_AFTER = 3;             // Schritte, nach denen der Anschlag einer Zeile sicher angekommen ist
const ROW_MEMORY = Math.exp(-1 / (ROWS_PER_BEAT * 24));
const BASS_BONUS = 1.5;
const CLEARLY_BETTER = 1.5;
const SAME_TEMPO = 0.04;
const NEW_TEMPO_LOOKS = 4;         // erst nach zwei Sekunden Widerspruch wechselt das Tempo
const SHORTEST_BEAT_SECONDS = 0.36;
const LONGEST_BEAT_SECONDS = 0.75;

export class BeatClock {
    constructor() {
        this.curve = new Float32Array(HISTORY);   // Anschläge
        this.lows = new Float32Array(HISTORY);    // Anteil des Basses
        this.ordered = new Float32Array(HISTORY); // dieselbe Kurve, ältestes zuerst
        this.correlation = new Float32Array(HISTORY);
        this.rowWeights = new Float32Array(ROWS_PER_BAR);
        this.reset();
    }

    reset() {
        this.curve.fill(0);
        this.lows.fill(0);
        this.steps = 0;      // abgeschlossene Schritte
        this.time = 0;
        this.period = 0;     // Schritte je Schlag, 0: noch kein Tempo
        this.rival = 0;
        this.rivalLooks = 0;
        this.nextRow = -1;
        this.row = 0;
        this.clearRowWeights();
        this.playedRow = -1;
        this.rowSeconds = 0;
        this.sinceRow = 0;
        this.isBeat = false; // in diesem Bild beginnt ein Schlag
        this.isBar = false;  // in diesem Bild beginnt ein Takt
    }

    clearRowWeights() {
        this.rowWeights.fill(0);
        this.beatRow = 0;
        this.barBeat = 0;
    }

    get isRunning() {
        return this.rowSeconds > 0 || this.nextRow >= 0;
    }

    get beatSeconds() {
        return this.rowSeconds > 0 ? this.rowSeconds * this.rowsPerBeat : this.period * STEP;
    }

    // rise, low: Anschlag dieses Bildes und sein Bassanteil; playedRow: Zeile im Pattern oder -1
    update(rise, low, dt, playedRow = -1) {
        this.isBeat = false;
        this.isBar = false;
        if (playedRow >= 0) this.followRows(playedRow, dt);
        else this.followOnsets(rise, low, dt);
    }

    // --- MOD und XM ---

    followRows(playedRow, dt) {
        this.sinceRow += dt;
        if (playedRow === this.playedRow) return;
        if (this.playedRow >= 0) {
            this.rowSeconds = this.rowSeconds > 0 ? this.rowSeconds + 0.1 * (this.sinceRow - this.rowSeconds) : this.sinceRow;
        }
        this.playedRow = playedRow;
        this.sinceRow = 0;
        this.isBeat = playedRow % this.rowsPerBeat === 0;
        this.isBar = playedRow % (this.rowsPerBeat * 4) === 0;
    }

    // Vier Zeilen sind ein Schlag, bei sehr schnellen oder langsamen Zeilen das Doppelte oder die Hälfte.
    get rowsPerBeat() {
        const beat = this.rowSeconds * ROWS_PER_BEAT;
        if (beat > 0 && beat < SHORTEST_BEAT_SECONDS) return ROWS_PER_BEAT * 2;
        return beat > LONGEST_BEAT_SECONDS ? ROWS_PER_BEAT / 2 : ROWS_PER_BEAT;
    }

    // --- alle anderen Formate ---

    followOnsets(rise, low, dt) {
        this.time += dt;
        const step = Math.floor(this.time / STEP);
        while (this.steps < step) {
            this.steps++;
            this.curve[this.steps % HISTORY] = 0;
            this.lows[this.steps % HISTORY] = 0;
            if (this.steps >= FIRST_LOOK && this.steps % LOOK_EVERY === 0) this.look();
            while (this.nextRow >= 0 && this.steps >= this.nextRow + HEARD_AFTER) this.passRow();
        }
        const index = this.steps % HISTORY;
        this.curve[index] = Math.max(this.curve[index], rise);
        this.lows[index] = Math.max(this.lows[index], low);
    }

    look() {
        const count = Math.min(this.steps, HISTORY);
        for (let i = 0; i < count; i++) this.ordered[i] = this.curve[(this.steps - count + 1 + i) % HISTORY];
        const period = this.findPeriod(count);
        if (period === 0) return;
        this.acceptPeriod(period);
        this.alignRows(count);
    }

    correlate(count) {
        const { ordered, correlation } = this;
        let mean = 0;
        for (let i = 0; i < count; i++) mean += ordered[i];
        mean /= count;
        for (let i = 0; i < count; i++) ordered[i] -= mean;
        const lags = Math.floor(count * 0.8);
        for (let lag = 0; lag < lags; lag++) {
            let sum = 0;
            for (let i = lag; i < count; i++) sum += ordered[i] * ordered[i - lag];
            correlation[lag] = sum;
        }
        for (let i = 0; i < count; i++) ordered[i] += mean;
        return lags;
    }

    smoothedCorrelation(lag) {
        const { correlation } = this;
        return 0.25 * correlation[lag - 1] + 0.5 * correlation[lag] + 0.25 * correlation[lag + 1];
    }

    findPeriod(count) {
        const { correlation } = this;
        const lags = this.correlate(count);
        if (correlation[0] <= 0) return 0;

        let best = 0;
        let bestLag = 0;
        for (let lag = SHORTEST; lag <= LONGEST; lag++) {
            let score = 0;
            let total = 0;
            for (const [multiple, weight] of HARMONICS) {
                const reach = multiple >> 1;
                if (lag * multiple + reach + 2 >= lags) break;
                let peak = -Infinity;
                for (let near = lag * multiple - reach; near <= lag * multiple + reach; near++) {
                    peak = Math.max(peak, this.smoothedCorrelation(near));
                }
                score += weight * peak;
                total += weight;
            }
            if (total === 0) continue;
            const distance = Math.log2(lag / USUAL_BEAT) / TEMPO_WIDTH;
            score = score / total * Math.exp(-0.5 * distance * distance);
            if (score > best) {
                best = score;
                bestLag = lag;
            }
        }
        return bestLag > 0 ? this.refinePeriod(bestLag, lags) : 0;
    }

    // Der Gipfel beim 16-fachen Abstand verrät den Schlag auf ein Sechzehntel Schritt genau.
    refinePeriod(lag, lags) {
        const { correlation } = this;
        let period = lag;
        for (const multiple of [2, 4, 8, 16]) {
            const middle = Math.round(period * multiple);
            if (middle + 5 >= lags) break;
            let peak = middle - 3;
            for (let near = middle - 2; near <= middle + 3; near++) if (correlation[near] > correlation[peak]) peak = near;
            const bend = correlation[peak - 1] - 2 * correlation[peak] + correlation[peak + 1];
            const shift = bend < 0 ? 0.5 * (correlation[peak - 1] - correlation[peak + 1]) / bend : 0;
            period = (peak + Math.max(-0.5, Math.min(0.5, shift))) / multiple;
        }
        return period;
    }

    acceptPeriod(period) {
        if (this.period === 0) {
            this.period = period;
        } else if (Math.abs(period / this.period - 1) < SAME_TEMPO) {
            this.period += 0.3 * (period - this.period);
            this.rivalLooks = 0;
        } else {
            const isSameRival = this.rivalLooks > 0 && Math.abs(period / this.rival - 1) < SAME_TEMPO;
            this.rivalLooks = isSameRival ? this.rivalLooks + 1 : 1;
            this.rival = period;
            if (this.rivalLooks < NEW_TEMPO_LOOKS) return;
            this.period = period;
            this.rivalLooks = 0;
            this.nextRow = -1;
            this.clearRowWeights();
        }
    }

    // Legt das Zeilenraster auf die Anschläge der letzten acht Schläge.
    alignRows(count) {
        const { ordered } = this;
        const rowSteps = this.period / ROWS_PER_BEAT;
        let best = -1;
        let bestOffset = 0;
        for (let offset = 0; offset < rowSteps; offset += 0.5) {
            let sum = 0;
            for (let row = 0; row < 32; row++) {
                const at = Math.round(count - 1 - offset - row * rowSteps);
                if (at < 1) break;
                sum += ordered[at] + 0.5 * (ordered[at - 1] + (at + 1 < count ? ordered[at + 1] : 0));
            }
            if (sum > best) {
                best = sum;
                bestOffset = offset;
            }
        }
        const next = this.steps - bestOffset + rowSteps;
        if (this.nextRow < 0) {
            this.nextRow = next;
            this.row = 0;
        } else {
            const error = next - this.nextRow;
            this.nextRow += 0.4 * (error - rowSteps * Math.round(error / rowSteps));
        }
    }

    // Eine Zeile ist vorbei: ihr Gewicht merken und melden, ob sie Schlag oder Takt war.
    passRow() {
        const middle = Math.round(this.nextRow);
        let hit = 0;
        let low = 0;
        for (let step = middle - HEARD_AFTER; step <= middle + HEARD_AFTER; step++) {
            if (step < 0 || step > this.steps) continue;
            hit = Math.max(hit, this.curve[step % HISTORY]);
            low = Math.max(low, this.lows[step % HISTORY]);
        }

        const { rowWeights } = this;
        for (let i = 0; i < ROWS_PER_BAR; i++) rowWeights[i] *= ROW_MEMORY;
        rowWeights[this.row] += hit + BASS_BONUS * low;
        this.beatRow = this.pickHeaviest(ROWS_PER_BEAT, this.beatRow, (row) =>
            rowWeights[row] + rowWeights[row + 4] + rowWeights[row + 8] + rowWeights[row + 12]);
        this.barBeat = this.pickHeaviest(ROWS_PER_BAR / ROWS_PER_BEAT, this.barBeat, (beat) =>
            rowWeights[this.beatRow + beat * ROWS_PER_BEAT]);

        this.isBeat ||= this.row % ROWS_PER_BEAT === this.beatRow;
        this.isBar ||= this.row === this.beatRow + this.barBeat * ROWS_PER_BEAT;
        this.row = (this.row + 1) % ROWS_PER_BAR;
        this.nextRow += this.period / ROWS_PER_BEAT;
    }

    // Bleibt bei der bisherigen Wahl, bis eine andere deutlich schwerer wiegt.
    pickHeaviest(choices, current, weigh) {
        let best = current;
        let bestWeight = weigh(current) * CLEARLY_BETTER;
        for (let choice = 0; choice < choices; choice++) {
            const weight = weigh(choice);
            if (weight > bestWeight) {
                best = choice;
                bestWeight = weight;
            }
        }
        return best;
    }
}
