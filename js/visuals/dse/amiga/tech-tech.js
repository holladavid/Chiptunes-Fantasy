// === js/visuals/dse/amiga/tech-tech.js ===
// Tech-Tech: Ein Chrom-Logo, das in jeder Rasterzeile an einer anderen Stelle steht, wie mit $DFF102
// verschoben. Dahinter liegen Copper-Balken, je einer für Paulas vier Stimmen, und als zweites
// Playfield der Schatten des Logos.
//
// Das Logo nennt reihum die Chips des Rechners. Das Chrom ist eine gespiegelte Landschaft: Jeder
// Bildpunkt weiß, wohin seine Fläche schaut, und holt sich dort Himmel, Horizont oder Boden.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH } from '../../utils/bitmap-font.js';
import { ColorFade, OcsField, Pace, Voices, approach, copperColor, dim, lerp, ramp, smoothstep } from './amiga-kit.js';

export const WORDS = ['PAULA', 'DENISE', 'AGNUS', 'COPPER', 'BLITTER'];
const DOUBLINGS = 4;       // so oft wird die Kantenlänge der 5 × 7 Schrift verdoppelt und geglättet
const BOLD = 4;            // um so viel wird die geglättete Schrift fetter
const BEVEL = 11;          // Breite der Fase im großen Logo
const MODES = 3;           // 0 Welle, 1 Doppelwelle, 2 Walze
export const SWITCH_SECONDS = 0.7;

// Aufbau einer Farbwelt
export const MIRROR = 64;         // Spiegelbild: Himmel, Horizont, Boden
export const SKY = MIRROR;        // vier Farben für den Hintergrund
export const BARS = SKY + 4;
export const BAR_STEPS = 12;      // je Stimme ein Balken

const chrome = (above, below, sky, bars) => Uint16Array.from([
    ...ramp(above, 34), ...ramp(below, MIRROR - 34), ...sky, ...bars.flatMap((stops) => [...ramp(stops, BAR_STEPS)])
]);
const WORLDS = [
    chrome([0x026, 0x14a, 0x5af, 0xdff, 0xfff], [0x101, 0x310, 0x840, 0xe92, 0xfe8], [0x002, 0x014, 0x027, 0x003],
        [[0x013, 0x07d, 0xaff], [0x201, 0xc26, 0xfbc], [0x102, 0x73d, 0xdcf], [0x011, 0x0a8, 0xbfe]]),
    chrome([0x401, 0xa13, 0xf74, 0xfd9, 0xfff], [0x003, 0x116, 0x24b, 0x7ae, 0xdff], [0x100, 0x201, 0x413, 0x101],
        [[0x200, 0xe50, 0xfd8], [0x201, 0xc24, 0xfaa], [0x210, 0xda1, 0xffa], [0x102, 0x83b, 0xdaf]]),
    chrome([0x021, 0x064, 0x3c8, 0xbfc, 0xfff], [0x012, 0x124, 0x357, 0x9ac, 0xeff], [0x001, 0x011, 0x033, 0x011],
        [[0x011, 0x0a7, 0xafd], [0x120, 0x8b2, 0xefa], [0x013, 0x18c, 0xaef], [0x210, 0xb92, 0xfea]]),
    chrome([0x203, 0x52a, 0xb6f, 0xecf, 0xfff], [0x102, 0x412, 0x945, 0xe98, 0xfed], [0x001, 0x103, 0x216, 0x102],
        [[0x102, 0x84e, 0xecf], [0x201, 0xd38, 0xfbd], [0x013, 0x36e, 0xbdf], [0x210, 0xe83, 0xfdb]]),
    chrome([0x112, 0x246, 0x579, 0x9bd, 0xcde], [0x001, 0x112, 0x335, 0x668, 0x99b], [0x000, 0x001, 0x012, 0x001],
        [[0x001, 0x136, 0x47a], [0x001, 0x226, 0x669], [0x001, 0x136, 0x47a], [0x001, 0x226, 0x669]])
];
const NIGHT = 4;

export class AmigaTechTech {
    constructor() {
        this.name = 'Amiga Tech-Tech';
        this.pace = new Pace();
        this.voices = new Voices();
        this.colors = new ColorFade(WORLDS);
        this.field = new OcsField();

        this.word = 0;
        this.switchAge = Infinity; // läuft, solange ein Logo das andere ablöst
        this.logo = null;
        this.mode = 0;
        this.double = 0;           // Anteil der zweiten Welle
        this.roll = 0;             // Anteil der Walze
        this.phase = 0;
        this.rolling = 0;
        this.barPhase = 0;
        this.kick = 0;
        this.direction = 1;
        this.shine = 0;
        this.barLevels = new Int8Array(0); // je Zeile: Stufe des Balkens, -1 ohne
        this.barVoices = new Uint8Array(0);
        this.shaded = new Uint16Array(MIRROR);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (this.field.fit(w, h)) {
            this.barLevels = new Int8Array(h);
            this.barVoices = new Uint8Array(h);
        }
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        this.chooseLogo(w, h);
        this.paintBars(h);
        this.paint(w, h);
        this.field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.direction = pace.count & 1 ? 1 : -1;
        this.kick = this.direction * pace.level / 3;
        this.shine = pace.level / 3;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.mode = (this.mode + 1) % (state === 'playing' ? 2 : MODES);
        if (pace.count % 8 === 0) {
            this.switchAge = 0;
            this.colors.go((this.colors.next + 1) % NIGHT);
        }
    }

    move(state, metrics) {
        const { pace } = this;
        const { dt, tension } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.voices.follow(metrics, dt);
        this.colors.follow(pace, NIGHT, pace.visibility);
        this.phase += dt * calm * lerp(1.1, 2.6, tension);
        this.barPhase += dt * calm * lerp(0.6, 1.5, tension);
        this.kick *= Math.exp(-dt / 0.22);
        this.shine *= Math.exp(-dt / 0.3);
        this.double += ((this.mode === 1 ? 1 : 0) - this.double) * approach(0.4, dt);
        this.roll += ((this.mode === 2 ? 1 : 0) - this.roll) * approach(0.4, dt);
        this.rolling += dt * calm * this.roll * 0.45;
        const before = this.switchAge;
        this.switchAge += dt;
        if (before < SWITCH_SECONDS / 2 && this.switchAge >= SWITCH_SECONDS / 2) this.word = (this.word + 1) % WORDS.length;
    }

    chooseLogo(w, h) {
        const isTall = h > w * 1.25;
        const word = WORDS[this.word];
        if (this.logo?.word === word && this.logo.isTall === isTall) return;
        this.logo = LOGOS.get(word, isTall);
    }

    // Balken von hinten nach vorn; sie kreisen um die Bildmitte.
    paintBars(h) {
        const { barLevels, barVoices, barPhase, voices, pace } = this;
        barLevels.fill(-1);
        const turns = [0, 1, 2, 3].map((voice) => ({ voice, angle: barPhase + voice * Math.PI / 2 }));
        turns.sort((a, b) => Math.cos(a.angle) - Math.cos(b.angle));
        for (const { voice, angle } of turns) {
            const near = 0.75 + 0.25 * Math.cos(angle);
            const half = h * (0.035 + 0.045 * voices.levels[voice]) * near;
            const middle = h * (0.5 + (0.3 + 0.1 * pace.tension) * Math.sin(angle));
            for (let y = Math.max(0, Math.ceil(middle - half)); y < Math.min(h, middle + half); y++) {
                const round = Math.sqrt(1 - ((y - middle) / half) ** 2 * 0.98);
                barLevels[y] = Math.min(BAR_STEPS - 1, round * near * (BAR_STEPS - 0.5));
                barVoices[y] = voice;
            }
        }
    }

    // Quellzeile des Logos für eine Bildzeile, -1 außerhalb. Auf der Walze wandert die Schrift über
    // eine Rundung, sonst steht sie flach.
    sourceRow(place) {
        const flat = place + 0.5;
        if (this.roll < 0.02) return flat;
        const bent = Math.asin(Math.max(-1, Math.min(1, place * 2))) / Math.PI * 1.45 + 0.5 - this.rolling;
        const wrapped = (bent % 1.12 + 1.12) % 1.12;
        return this.roll > 0.98 ? wrapped : lerp(flat, wrapped, smoothstep(0, 1, this.roll));
    }

    // Auf der Walze wird das Chrom zu den Rändern hin dunkler. place: -0,5 bis 0,5
    roundOff(colors, place) {
        const light = 1 - this.roll * (1 - Math.sqrt(Math.max(0, 1 - 4 * place * place)));
        if (light > 0.97) return colors;
        for (let i = 0; i < MIRROR; i++) this.shaded[i] = dim(colors[i], 0.1 + 0.9 * light);
        return this.shaded;
    }

    paint(w, h) {
        const { field, logo, phase, pace, voices, barLevels, barVoices, colors: { colors } } = this;
        const { cells } = field;
        const stops = [colors[SKY], colors[SKY + 1], colors[SKY + 2], colors[SKY + 3]];
        // Beim Wechsel klappt das Logo zu einer Zeile zusammen.
        const closing = this.switchAge < SWITCH_SECONDS ? Math.abs(this.switchAge / SWITCH_SECONDS * 2 - 1) : 1;
        const share = Math.min(w * 0.8 / logo.width, h * 0.62 / logo.height * (logo.isTall ? 1.45 : 1.25));
        const wide = logo.width * share;
        const tall = Math.max(2, Math.min(h * 0.94, logo.height * share * (logo.isTall ? 1 : 1.2 + 0.3 * this.roll)) * smoothstep(0, 1, closing));
        const step = logo.width / wide;
        const free = (w - wide) / 2;
        const swing = Math.min(w * 0.13, h * 0.27, free + wide * 0.08) * (0.5 + 0.5 * pace.tension);
        const reach = free * 1.1;
        const shadowDown = Math.max(3, Math.round(h * 0.035));
        const shadowSide = Math.max(3, Math.round(h * 0.03));
        const offsets = (y) => {
            const place = y / h;
            const shift = swing * (Math.sin(place * 5.2 + phase) * (1 - 0.4 * this.double)
                + this.double * 0.55 * Math.sin(place * 13 - phase * 1.4)
                + 0.5 * (voices.at(place) - 0.4) + 0.8 * this.kick * Math.sin(place * 9));
            return reach * Math.tanh(shift / reach); // bleibt im Bild
        };
        const rowOf = (y) => {
            const row = this.sourceRow((y + 0.5 - h / 2) / tall);
            return row < 0 || row >= 1 ? -1 : Math.floor(row * logo.height) * logo.width;
        };

        for (let y = 0; y < h; y++) {
            const out = y * w;
            const back = barLevels[y] >= 0
                ? colors[BARS + barVoices[y] * BAR_STEPS + barLevels[y]]
                : copperColor(stops, y / h, y);
            cells.fill(back, out, out + w);

            const shadowRow = Math.abs(y - shadowDown + 0.5 - h / 2) < tall / 2 ? rowOf(y - shadowDown) : -1;
            if (shadowRow >= 0) {
                const left = Math.round(free + offsets(y - shadowDown)) + shadowSide;
                const dark = dim(back, 0.38);
                const last = Math.min(w, left + Math.floor(wide));
                for (let x = Math.max(0, left); x < last; x++) {
                    if (logo.cells[shadowRow + ((x - left) * step | 0)] > 0) cells[out + x] = dark;
                }
            }
            const row = Math.abs(y + 0.5 - h / 2) < tall / 2 ? rowOf(y) : -1;
            if (row < 0) continue;
            const left = Math.round(free + offsets(y));
            const last = Math.min(w, left + Math.floor(wide));
            // Die gespiegelte Landschaft wandert, der Beat schickt sie einmal quer über die Schrift.
            const metal = this.roundOff(colors, (y + 0.5 - h / 2) / tall);
            const glide = 5 * Math.sin(y * 0.045 + phase * 1.3) + 9 * this.shine * Math.sin(y * 0.09 - phase * 3);
            for (let x = Math.max(0, left); x < last; x++) {
                const mirror = logo.cells[row + ((x - left) * step | 0)];
                if (mirror === 0) continue;
                const place = (mirror + glide) | 0;
                cells[out + x] = metal[place < 0 ? 0 : (place >= MIRROR ? MIRROR - 1 : place)];
            }
        }
    }
}

// Logos entstehen beim ersten Gebrauch und bleiben danach stehen.
const LOGOS = {
    made: new Map(),
    get(word, isTall) {
        const key = `${word}${isTall ? ' hoch' : ''}`;
        if (!this.made.has(key)) this.made.set(key, { word, isTall, ...castLogo(word, isTall) });
        return this.made.get(key);
    }
};

// Gießt ein Wort in Chrom: Schrift glätten, Abstand zum Rand messen, daraus die Neigung der Fase
// und die Stelle im Spiegelbild (1 bis 63; 0 = neben der Schrift).
export function castLogo(word, isTall = false) {
    const letters = [...word];
    let width = isTall ? GLYPH_WIDTH + 2 : letters.length * (GLYPH_WIDTH + 1) + 1;
    let height = isTall ? letters.length * (GLYPH_HEIGHT + 1) + 1 : GLYPH_HEIGHT + 2;
    let mask = new Uint8Array(width * height);
    letters.forEach((letter, i) => GLYPHS[letter].forEach((bits, y) => {
        for (let x = 0; x < GLYPH_WIDTH; x++) {
            const column = 1 + x + (isTall ? 0 : i * (GLYPH_WIDTH + 1));
            if (bits & (16 >> x)) mask[(1 + y + (isTall ? i * (GLYPH_HEIGHT + 1) : 0)) * width + column] = 1;
        }
    }));
    for (let i = 0; i < DOUBLINGS; i++) {
        mask = smoothDouble(mask, width, height);
        width *= 2;
        height *= 2;
    }
    mask = edgeDistance(mask.map((cell) => 1 - cell), width, height).map((distance) => (distance <= BOLD ? 1 : 0));
    const depth = edgeDistance(mask, width, height);
    const letterRows = isTall ? height / letters.length : height;
    // Höhe der Fase über dem Abstand zum Rand: rund ansteigend, innen flach
    const relief = depth.map((distance) => Math.sin(Math.min(1, distance / BEVEL) * Math.PI / 2) * BEVEL);
    const cells = new Uint8Array(width * height);
    for (let y = 1; y < height - 1; y++) {
        const place = (y % letterRows) / letterRows;
        for (let x = 1; x < width - 1; x++) {
            const at = y * width + x;
            if (mask[at] === 0) continue;
            const slopeX = (relief[at + 1] - relief[at - 1]) / 2;
            const slopeY = (relief[at + width] - relief[at - width]) / 2;
            // Flächen, die nach oben schauen, spiegeln den Himmel, die anderen den Boden.
            const mirror = 33 + (place - 0.52) * 34 - 21 * slopeY - 9 * slopeX;
            cells[at] = Math.max(1, Math.min(MIRROR - 1, Math.round(mirror)));
        }
    }
    return { cells, width, height };
}

// Verdoppelt eine Maske und glättet dabei die Treppen (Scale2x). Der äußerste Rand ist immer leer.
export function smoothDouble(mask, width, height) {
    const out = new Uint8Array(width * height * 4);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const at = y * width + x;
            const here = mask[at];
            const above = mask[at - width];
            const left = mask[at - 1];
            const right = mask[at + 1];
            const below = mask[at + width];
            const isEdge = above !== below && left !== right;
            const row = (y * width * 2 + x) * 2;
            out[row] = isEdge && left === above ? left : here;
            out[row + 1] = isEdge && above === right ? right : here;
            out[row + width * 2] = isEdge && left === below ? left : here;
            out[row + width * 2 + 1] = isEdge && below === right ? right : here;
        }
    }
    return out;
}

// Abstand jeder gesetzten Zelle zum nächsten Rand, in zwei Durchgängen angenähert
function edgeDistance(mask, width, height) {
    const distance = Float32Array.from(mask, (cell) => (cell ? 1e3 : 0));
    for (let y = 1; y < height - 1; y++) {
        for (let at = y * width + 1; at < y * width + width - 1; at++) {
            const straight = Math.min(distance[at - 1], distance[at - width]) + 1;
            const slanted = Math.min(distance[at - width - 1], distance[at - width + 1]) + Math.SQRT2;
            distance[at] = Math.min(distance[at], straight, slanted);
        }
    }
    for (let y = height - 2; y > 0; y--) {
        for (let at = y * width + width - 2; at > y * width; at--) {
            const straight = Math.min(distance[at + 1], distance[at + width]) + 1;
            const slanted = Math.min(distance[at + width + 1], distance[at + width - 1]) + Math.SQRT2;
            distance[at] = Math.min(distance[at], straight, slanted);
        }
    }
    return distance;
}
