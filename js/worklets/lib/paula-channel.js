// Ein Tonkanal von Paula mit dem DMA von Agnus, auf den Takt genau (3,546895 MHz bei PAL).
//
// Der Kanal holt ganze Wörter und gibt zwei Bytes daraus nacheinander aus, jedes AUDxPER Takte lang.
// AUDxLC und AUDxLEN sind Zwischenspeicher: Sie gelten erst, wenn das laufende Stück zu Ende ist. So
// entstehen Schleifen ohne Knacken. Ist die DMA aus, spielt der Kanal sein Wort noch zu Ende, dann hält
// der Wandler den letzten Wert.
//
// startDMA beginnt immer von vorn. In Paula gilt das nur, wenn das letzte Wort schon zu Ende war; alle
// Abspieler warten deshalb nach dem Abschalten lange genug.
//
// Nicht nachgebildet: Agnus holt je Rasterzeile nur ein Wort pro Kanal, unter Periode 114 wiederholt ein
// Amiga mit 15-kHz-Bild deshalb Wörter. Vier Stücke aus Giana Sisters verlangen höhere Töne; sie klingen
// hier wie auf einem Gerät mit 31-kHz-Bild.

const DMA_START_CLOCKS = 340; // bis das erste Byte erklingt, vergehen im Mittel anderthalb Rasterzeilen
const SHORTEST_PERIOD = 57;   // mehr schafft auch das schnellste Bild nicht
const NEVER = Infinity;
const IDLE = 0, STARTING = 1, HIGH_BYTE = 2, LOW_BYTE = 3;

export class PaulaChannel {
    // output: playSample(channel) bei jedem Byte, changeVolume(channel) und rest(channel), wenn der Kanal
    // verstummt; alle lesen clock, sample, volume und period am Kanal ab.
    constructor(index, output) {
        this.index = index;
        this.output = output;
        this.ram = new Int8Array(2);
        this.reset();
    }

    reset() {
        this.clock = 0;
        // Register, wie der Abspieler sie schreibt
        this.location = 0;
        this.length = 1;
        this.period = 428;
        this.volume = 0;
        this.isDmaOn = false;
        // Was gerade läuft
        this.state = IDLE;
        this.nextClock = NEVER;
        this.pointer = 0;
        this.wordsLeft = 0;
        this.currentLow = this.nextHigh = this.nextLow = 0;
        this.sample = 0;
    }

    get isActive() { return this.isDmaOn && this.state !== IDLE; }

    attachRam(ram) { this.ram = ram; }
    writeLC(address) { this.location = address & ~1; }
    writeLEN(words) { this.length = words === 0 ? 0x10000 : words; }
    writePER(period) { this.period = period === 0 ? 0x10000 : Math.max(SHORTEST_PERIOD, period); }

    writeVOL(volume) {
        const limited = volume < 0 ? 0 : volume > 64 ? 64 : volume;
        if (limited === this.volume) return;
        this.volume = limited;
        this.output.changeVolume(this);
    }

    startDMA() {
        this.isDmaOn = true;
        this.pointer = this.location;
        this.wordsLeft = this.length;
        this.state = STARTING;
        this.nextClock = this.clock + DMA_START_CLOCKS;
    }

    stopDMA() {
        this.isDmaOn = false;
        if (this.state === STARTING) this.stop();
    }

    stop() {
        this.state = IDLE;
        this.nextClock = NEVER;
        this.output.rest(this);
    }

    // Lädt das nächste Wort; am Ende des Stücks beginnt es bei AUDxLC von vorn.
    fetchWord() {
        if (this.wordsLeft === 0) {
            this.pointer = this.location;
            this.wordsLeft = this.length;
        }
        this.nextHigh = this.ram[this.pointer] | 0;
        this.nextLow = this.ram[this.pointer + 1] | 0;
        this.pointer += 2;
        this.wordsLeft--;
    }

    playNextWord() {
        const high = this.nextHigh;
        this.currentLow = this.nextLow;
        this.fetchWord();
        this.state = HIGH_BYTE;
        this.nextClock += this.period;
        this.show(high);
    }

    show(sample) {
        this.sample = sample;
        this.output.playSample(this);
    }

    // Spielt bis zum Takt end (ausschließlich).
    runTo(end) {
        while (this.nextClock < end) {
            this.clock = this.nextClock;
            if (this.state === HIGH_BYTE) {
                this.state = LOW_BYTE;
                this.nextClock += this.period;
                this.show(this.currentLow);
            } else if (this.state === STARTING) {
                this.fetchWord();
                this.playNextWord();
            } else if (this.isDmaOn) {
                this.playNextWord();
            } else {
                this.stop();
            }
        }
        this.clock = end;
    }
}
