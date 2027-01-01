// Hört Anschläge: Ein Pegel, der deutlich über seinen eigenen Nachklang steigt, ist ein neuer Ton.
//
// Verglichen wird im logarithmischen Maß und immer mit dem Stück selbst. Ein leise abgemischtes
// Stück liefert deshalb genauso starke Schläge wie ein lautes.

const HOLD_SECONDS = 0.07;       // so lange klingt der Vergleichspegel nach; überbrückt Bassschwingungen
const LOUDEST_SECONDS = 12;      // Gedächtnis für den lautesten Pegel jedes Eingangs
const STRONGEST_SECONDS = 6;     // Gedächtnis für den stärksten Anschlag
const SILENCE = 0.002;
const MAX_RISE = 2.5;            // in Verdopplungen (Oktaven des Pegels)
const WEAKEST_REFERENCE = 0.35;  // darunter zählt auch der stärkste Anschlag nicht als voller Schlag
const THRESHOLD = 0.35;          // Anteil am stärksten Anschlag, ab dem ein Ton als Schlag zählt
const WEAKEST_BEAT = 0.2;        // Stärke eines Schlags, der die Schwelle gerade erreicht
const COOLDOWN = 0.11;           // lässt Sechzehntel bei 125 BPM durch (120 ms)
const ATTACK_SECONDS = 0.035;    // so lange kann ein und derselbe Anschlag noch stärker werden
const OVERRULE = 1.35;           // ein so viel stärkerer Anschlag wartet das Ende der Sperre nicht ab

// Strobe-Schutz: Viele Effekte antworten auf jeden Schlag mit einem hellen Akzent. Mehr als sieben
// davon in einer Sekunde gibt es nie, egal wie dicht das Stück ist.
const MAX_PER_SECOND = 7;

const beatStrength = (share) => WEAKEST_BEAT + (1 - WEAKEST_BEAT) * (share - THRESHOLD) / (1 - THRESHOLD);

export class OnsetDetector {
    // weights: ein Gewicht je Eingang (Frequenzband oder Stimme)
    constructor(weights) {
        this.weights = Float32Array.from(weights);
        this.held = new Float32Array(weights.length);
        this.loudest = new Float32Array(weights.length);
        this.rises = new Float32Array(weights.length); // Anteil jedes Eingangs am Anstieg
        this.recent = new Float64Array(MAX_PER_SECOND); // Zeitpunkte der letzten Schläge
        this.reset();
    }

    reset() {
        this.held.fill(SILENCE);
        this.loudest.fill(SILENCE);
        this.rises.fill(0);
        this.recent.fill(-Infinity);
        this.next = 0;        // ältester Eintrag in recent
        this.time = 0;
        this.rise = 0;
        this.strongest = 0;
        this.value = 0;       // Höhe des letzten Anschlags
        this.strength = 0;    // dasselbe im Verhältnis zum stärksten: 0,2 bis 1
        this.sinceOnset = Infinity;
        this.started = false; // in diesem Bild begann ein Anschlag
        this.grew = false;    // der laufende Anschlag wurde in diesem Bild noch stärker
    }

    update(levels, dt) {
        const holdDecay = Math.exp(-dt / HOLD_SECONDS);
        const loudestDecay = Math.exp(-dt / LOUDEST_SECONDS);
        const previousRise = this.rise;
        this.rise = 0;
        for (let i = 0; i < this.weights.length; i++) {
            const level = levels[i];
            const octaves = Math.max(0, Math.log2((level + SILENCE) / (this.held[i] + SILENCE)));
            this.held[i] = Math.max(this.held[i] * holdDecay, level);
            this.loudest[i] = Math.max(this.loudest[i] * loudestDecay, level, SILENCE);
            this.rises[i] = this.weights[i] * Math.min(octaves, MAX_RISE) * level / this.loudest[i];
            this.rise += this.rises[i];
        }

        // Ein Anschlag kann auf zwei Bilder fallen.
        const value = this.rise + previousRise * 0.8;
        const share = Math.min(1, value / Math.max(this.strongest, WEAKEST_REFERENCE));
        this.strongest = Math.max(this.strongest * Math.exp(-dt / STRONGEST_SECONDS), value);

        this.time += dt;
        this.sinceOnset += dt;
        this.started = false;
        this.grew = false;
        if (share < THRESHOLD) return;
        if (this.sinceOnset < ATTACK_SECONDS) {
            this.grew = value > this.value;
        } else if ((this.sinceOnset >= COOLDOWN || value > this.value * OVERRULE) && this.time - this.recent[this.next] >= 1) {
            this.started = true;
            this.sinceOnset = 0;
            this.recent[this.next] = this.time;
            this.next = (this.next + 1) % MAX_PER_SECOND;
        }
        if (!this.started && !this.grew) return;
        this.value = value;
        this.strength = beatStrength(share);
    }
}
