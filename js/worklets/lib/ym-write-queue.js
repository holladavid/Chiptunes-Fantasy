// Schreibzugriffe auf den YM2149 auf dem Weg vom Abspieler zum Chip. Der Abspieler ist immer ein Stück voraus
// und stempelt jeden Zugriff mit dem Takt, an dem er den Chip erreicht.

const START_SIZE = 1024;

export class YmWriteQueue {
    constructor() {
        this.clocks = new Float64Array(START_SIZE);
        this.writes = new Uint16Array(START_SIZE);
        this.samples = new Float32Array(START_SIZE);
        this.clear();
    }

    clear() {
        this.first = 0;
        this.end = 0;
        this.nextClock = Infinity;
    }

    // sample: Gehört der Zugriff zu einem Sample, hier sein genauer Wert von -1 bis 1, sonst NaN. Der Chip
    // kennt nur 16 Lautstärken; der Studio-Kern nimmt das Original.
    add(clock, register, value, sample = NaN) {
        if (this.end === this.clocks.length) this.makeRoom();
        this.clocks[this.end] = clock;
        this.writes[this.end] = register << 8 | value & 0xFF;
        this.samples[this.end] = sample;
        if (this.end++ === this.first) this.nextClock = clock;
    }

    // Der nächste Zugriff steht danach in register, value und sample.
    take() {
        const write = this.writes[this.first];
        this.register = write >> 8;
        this.value = write & 0xFF;
        this.sample = this.samples[this.first];
        if (++this.first === this.end) this.clear();
        else this.nextClock = this.clocks[this.first];
    }

    makeRoom() {
        const waiting = this.end - this.first;
        const size = waiting > this.clocks.length / 2 ? this.clocks.length * 2 : this.clocks.length;
        for (const name of ['clocks', 'writes', 'samples']) {
            const old = this[name];
            this[name] = new old.constructor(size);
            this[name].set(old.subarray(this.first, this.end));
        }
        this.first = 0;
        this.end = waiting;
    }
}
