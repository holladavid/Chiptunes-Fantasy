// === js/visuals/dse/demo-kit.js ===
// Werkzeug, das die Effekte aller Rechner brauchen: Zeit und Beat, Farbwelten, geordneter Dither und
// ein Feld aus Farbnummern für dichte Bilder. Die Baukästen der einzelnen Rechner reichen es mit
// ihren eigenen Farben weiter.

// Schwellen von 0 bis 1 für ein Muster aus 4 × 4 Zellen
export const BAYER = Float32Array.from([
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5
], (rank) => (rank + 0.5) / 16);

// Reihenfolge, in der die Zeilen eines Verlaufs umspringen: vier Zeilen, ohne feines Flimmern
export const LINE_ORDER = [0.125, 0.625, 0.375, 0.875];

export function clamp01(value) {
    if (!Number.isFinite(value)) return 0;
    return value < 0 ? 0 : (value > 1 ? 1 : value);
}

export const lerp = (from, to, share) => from + (to - from) * share;

export function smoothstep(from, to, value) {
    const share = clamp01((value - from) / (to - from));
    return share * share * (3 - 2 * share);
}

export const approach = (seconds, dt) => 1 - Math.exp(-dt / seconds);

// Zufallszahl von 0 bis 1, die für dieselbe ganze Zahl immer gleich ist
export function hash(value) {
    let h = Math.imul((value | 0) ^ 0x9E3779B9, 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Rechteck, auf ganze Pixel gerundet und am Bildrand abgeschnitten
export function box(ctx, x, y, width, height, bufferWidth, bufferHeight, top = 0) {
    const left = Math.max(0, Math.round(x));
    const upper = Math.max(top, Math.round(y));
    const right = Math.min(bufferWidth, Math.round(x + width));
    const lower = Math.min(bufferHeight, Math.round(y + height));
    if (right > left && lower > upper) ctx.fillRect(left, upper, right - left, lower - upper);
}

// Feld aus Farbnummern, eine je Zelle, für dichte Bilder. Zellen mit dem Wert free bleiben leer.
export class CellField {
    constructor(palette, Cells, cellWidth) {
        this.palette = palette;
        this.Cells = Cells;
        this.cellWidth = cellWidth;
        this.free = 256 ** Cells.BYTES_PER_ELEMENT - 1;
        this.columns = 0;
        this.rows = 0;
        this.top = 0;      // Bildzeile der ersten Feldzeile
        this.cells = new Cells(0);
        this.boxes = null; // belegte Ausschnitte; null: das ganze Feld
        this.registers = null; // 16 Farbnummern je Zeile, wenn die Zellen nur Registernummern halten
    }

    // true, wenn sich die Größe geändert hat
    fit(width, height, top = 0) {
        const columns = Math.max(1, Math.ceil(width / this.cellWidth));
        const rows = Math.max(1, Math.ceil(height) - top);
        this.top = top;
        if (columns === this.columns && rows === this.rows) return false;
        this.columns = columns;
        this.rows = rows;
        this.cells = new this.Cells(columns * rows).fill(this.free);
        if (this.boxes) this.boxes.length = 0;
        return true;
    }

    // Für Figuren auf leerem Feld: Nur angemeldete Ausschnitte werden gezeichnet und vor dem nächsten
    // Bild wieder geleert. Das spart auf breiten Bühnen den größten Teil der Arbeit.
    wipe() {
        const { cells, columns, free } = this;
        this.boxes ??= [];
        for (const { left, right, first, last } of this.boxes) {
            for (let row = first; row < last; row++) cells.fill(free, row * columns + left, row * columns + right);
        }
        this.boxes.length = 0;
    }

    // Ausschnitt in Zellen anmelden, bevor jemand hineinmalt; krumme Werte werden nach außen gerundet.
    use(left, first, right, last) {
        const region = {
            left: Math.max(0, Math.floor(left)),
            right: Math.min(this.columns, Math.ceil(right)),
            first: Math.max(0, Math.floor(first)),
            last: Math.min(this.rows, Math.ceil(last))
        };
        if (region.right > region.left && region.last > region.first) this.boxes.push(region);
        return region;
    }

    draw(ctx, width) {
        for (const region of this.boxes ?? [{ left: 0, right: this.columns, first: 0, last: this.rows }]) this.drawRegion(ctx, width, region);
    }

    drawRegion(ctx, width, { left, right, first, last }) {
        const { cells, columns, cellWidth, palette, registers, free, top } = this;
        if (typeof ctx.paintCells === 'function' && ctx.paintCells(this, { left, right, first, last })) return;

        let style = -1;
        for (let row = first; row < last; row++) {
            const start = row * columns;
            for (let from = left; from < right;) {
                const color = cells[start + from];
                let to = from + 1;
                while (to < right && cells[start + to] === color) to++;
                if (color !== free) {
                    const shown = registers ? registers[row * 16 + color] : color;
                    if (shown !== style) ctx.fillStyle = palette[style = shown];
                    ctx.fillRect(from * cellWidth, top + row, Math.min(width, to * cellWidth) - from * cellWidth, 1);
                }
                from = to;
            }
        }
    }
}

const FALLBACK_TENSION = Object.freeze({
    starting: 0.25, playing: 0.3, buildup: 0.65, climax: 1, afterglow: 0.2, stopping: 0.2
});

// Gemeinsame Uhr der Effekte: Zeitschritt, Zustandsalter, Ein- und Ausblenden, Spannung, Beat.
export class Pace {
    constructor() {
        this.lastT = null;
        this.state = 'idle';
        this.previousState = 'idle';
        this.age = 0;          // Sekunden im laufenden Zustand
        this.dt = 0;
        this.tension = 0.3;
        this.visibility = 1;   // 0 bis 1 in starting und stopping
        this.impulse = 0;      // abklingender Beat
        this.lastCount = -1;
        this.count = 0;
        this.level = 0;        // 1 bis 3 im Bild eines neuen Beats, sonst 0
        this.hasChanged = false;
    }

    // false: in diesem Bild gibt es nichts zu zeichnen
    step(ctx, width, height, t, state, stateTime, metrics) {
        const now = Number.isFinite(t) ? t : (this.lastT ?? 0);
        const isDrawable = Boolean(ctx) && width >= 1 && height >= 1 && Number.isFinite(width) && Number.isFinite(height);
        if (!isDrawable || state === 'idle') {
            this.lastT = now;
            if (state === 'idle') {
                this.state = 'idle';
                this.age = 0;
            }
            return false;
        }
        const dt = this.lastT === null ? 0.02 : now - this.lastT;
        this.lastT = now;
        this.dt = !Number.isFinite(dt) || dt < 0 ? 0.02 : Math.min(dt, 0.1);

        this.hasChanged = state !== this.state;
        if (this.hasChanged) {
            this.previousState = this.state;
            this.state = state;
            this.age = 0;
        } else {
            this.age += this.dt;
        }

        const age = Number.isFinite(stateTime) ? stateTime : this.age;
        this.visibility = 1;
        if (state === 'starting') this.visibility = clamp01((age + 0.06) / 1.5);
        else if (state === 'stopping') this.visibility = 1 - clamp01(age / 1.5);

        let target = clamp01(metrics?.tensionPct ?? FALLBACK_TENSION[state] ?? 0.2);
        if (state === 'afterglow') target = Math.min(target, 0.3);
        if (state === 'starting' || state === 'stopping') target = Math.min(target, 0.25);
        this.tension += (target - this.tension) * approach(target > this.tension ? 0.3 : 0.9, this.dt);

        this.readBeat(metrics);
        return this.visibility > 0.001;
    }

    readBeat(metrics) {
        const impulse = metrics?.beatImpulse?.[0];
        this.impulse = clamp01(Number.isFinite(impulse) ? impulse : metrics?.beat?.[0]);
        this.count = Number.isFinite(metrics?.beatCount) ? Math.floor(metrics.beatCount) : this.lastCount + 1;
        this.level = 0;
        if (metrics?.beatStarted !== true || this.count === this.lastCount) return;
        this.lastCount = this.count;
        const strength = Number.isFinite(metrics.beatStrength) ? metrics.beatStrength : 1;
        this.level = [1, 2, 3].includes(metrics.beatLevel) ? metrics.beatLevel : (strength < 1 / 3 ? 1 : (strength < 2 / 3 ? 2 : 3));
    }
}

export const voiceLevel = (metrics, voice) => clamp01(metrics?.smooth?.[voice]);

const WIPE_SECONDS = 0.6;

// Farbwelt eines Effekts. Ein Wechsel wandert als Kante durchs Bild statt schlagartig umzuspringen.
export class LadderWipe {
    constructor(ladders, start = 0) {
        this.ladders = ladders;
        this.current = start;
        this.next = start;
        this.share = 1; // 0 bis 1: so weit ist die neue Farbwelt schon eingezogen
        this.kept = start; // Farbwelt vor dem Afterglow
    }

    get isMoving() {
        return this.share < 1;
    }

    go(index) {
        const next = ((index % this.ladders.length) + this.ladders.length) % this.ladders.length;
        if (next === this.next) return;
        this.current = this.next;
        this.next = next;
        this.share = 0;
    }

    // calm: Farbwelt des Afterglow; danach kehrt die alte zurück
    follow(pace, calm) {
        if (pace.hasChanged && pace.state === 'afterglow') {
            this.kept = this.next;
            this.go(calm);
        } else if (pace.hasChanged && pace.previousState === 'afterglow' && pace.state !== 'stopping') {
            this.go(this.kept);
        }
        this.share = Math.min(1, this.share + pace.dt / WIPE_SECONDS);
        if (this.share >= 1) this.current = this.next;
    }

    // place: 0 bis 1 entlang der Richtung, in der die Kante wandert
    at(place) {
        return this.ladders[place < this.share ? this.next : this.current];
    }
}
