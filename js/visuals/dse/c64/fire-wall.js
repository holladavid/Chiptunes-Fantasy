// === js/visuals/dse/c64/fire-wall.js ===
// Feuer nach der klassischen Demo-Rechnung: Jede Zelle nimmt die Hitze von unten auf und gibt ein
// wenig ab. Wie viel, steht in einer Karte aus weichem Rauschen, die mit den Flammen aufsteigt; erst
// sie formt Zungen statt eines glatten Vorhangs.
//
// Drei Brandherde gehören den drei SID-Stimmen. Unter der Glut spiegelt sich alles auf nassem Boden.

import { createXorshift32 } from '../../utils/hardware-constraints.js';
import { BAYER, ColorField, HEX, LADDER, LadderWipe, Pace, approach, box, clamp01, hash, lerp, voiceLevel } from './vic-kit.js';

const LADDERS = [LADDER.BLUE, LADDER.PURPLE, LADDER.GREEN, LADDER.FIRE];
const FIRE = 3;
const COLD = 0;
const STEP = 0.02;                  // Rechenschritt, ein Halbbild
const CELL_LINES = 2;               // eine Hitzezelle ist 2 × 2 Bildpunkte groß
const HEARTH = 0.84;                // Höhe der Glut im Bild
const FLOW = 512;                   // Kühlkarte: FLOW Zeilen hoch, NOISE_WIDTH breit
const NOISE_WIDTH = 256;
const FLOW_SPEED = 1.35;            // Zellen je Schritt, etwas langsamer als die Hitze
const SPARKS = 24;
const FLARE_STEPS = [0, 5, 9, 14];  // so lange brennt der Stoß eines Beats, nach Stärke
const FLARE_SPARKS = [0, 0, 4, 10];

export class C64FireWall {
    constructor() {
        this.name = 'C64 Fire Wall';
        this.pace = new Pace();
        this.colors = new LadderWipe(LADDERS, FIRE);
        this.field = new ColorField();
        this.random = createXorshift32(0x46495245).float; // 'FIRE'
        this.cooling = createCoolingMap(this.random);

        this.columns = 0;
        this.rows = 0;                       // Zeilen über der Glut
        this.heat = new Float32Array(0);
        this.next = new Float32Array(0);
        this.fuel = new Float32Array(0);     // Brennstoff je Spalte
        this.voices = new Float32Array(3);
        this.pending = 0;
        this.steps = 0;
        this.wind = 0;
        this.windTarget = 0;
        this.power = 0;
        this.flareSteps = 0;
        this.flarePlace = 0.5;
        this.flareStrength = 0;
        this.sparks = Array.from({ length: SPARKS }, () => ({ life: 0, x: 0, y: 0, speed: 0, sway: 0 }));
    }

    resize(width, height) {
        if (width >= 1 && height >= 1) this.fit(Math.floor(width), Math.floor(height));
    }

    // Ein Größenwechsel nimmt das brennende Bild mit.
    fit(w, h) {
        const columns = Math.max(4, Math.ceil(w / 2));
        const rows = Math.max(4, Math.ceil(h * HEARTH / CELL_LINES));
        if (columns === this.columns && rows === this.rows) return;
        const heat = new Float32Array(columns * (rows + 2));
        for (let y = 0; this.rows > 0 && y < rows + 2; y++) {
            const oldRow = Math.min(this.rows + 1, Math.floor(y * (this.rows + 2) / (rows + 2))) * this.columns;
            for (let x = 0; x < columns; x++) heat[y * columns + x] = this.heat[oldRow + Math.floor(x * this.columns / columns)];
        }
        for (const spark of this.sparks) {
            if (spark.life <= 0) continue;
            spark.x *= columns / this.columns;
            spark.y *= rows / this.rows;
        }
        this.heat = heat;
        this.next = new Float32Array(heat.length);
        this.fuel = new Float32Array(columns);
        this.columns = columns;
        this.rows = rows;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        this.fit(w, h);
        this.colors.follow(pace, COLD);
        if (pace.level > 0) this.hit(state);
        for (let voice = 0; voice < 3; voice++) {
            this.voices[voice] += (voiceLevel(metrics, voice) - this.voices[voice]) * approach(0.12, pace.dt);
        }

        this.pending += pace.dt;
        while (this.pending >= STEP - 1e-9) {
            this.pending -= STEP;
            this.burn(state);
        }
        this.paint(w, h);
        this.field.draw(ctx, w);
        this.drawSparks(ctx, w, h);
    }

    hit(state) {
        const { pace } = this;
        const isAfterglow = state === 'afterglow';
        const level = isAfterglow ? 1 : pace.level;
        this.flareSteps = FLARE_STEPS[level];
        this.flareStrength = level / 3;
        this.flarePlace = 0.1 + 0.8 * this.random();
        this.windTarget = (pace.count & 1 ? 1 : -1) * (0.15 + 0.2 * level);
        if (state === 'stopping' || isAfterglow || this.power < 0.3) return;
        this.throwSparks(FLARE_SPARKS[level]);
        if (pace.count > 0 && pace.count % 4 === 0) this.colors.go(this.colors.next + 1);
    }

    throwSparks(count) {
        for (const spark of this.sparks) {
            if (count <= 0) return;
            if (spark.life > 0) continue;
            count--;
            spark.life = 45 + Math.floor(this.random() * 50);
            spark.x = clamp01(this.flarePlace + (this.random() - 0.5) * 0.16) * (this.columns - 1);
            spark.y = this.rows * (0.55 + this.random() * 0.35);
            spark.speed = 0.45 + this.random() * 0.75;
            spark.sway = this.random() * 6.28;
        }
    }

    burn(state) {
        const { pace, columns, rows, heat, next, fuel, voices, cooling } = this;
        this.steps++;
        this.wind += (this.windTarget - this.wind) * 0.04;
        this.windTarget *= 0.97;
        const calm = state === 'afterglow' ? 0.45 : 1;
        this.power += (lerp(0.68, 1, pace.tension) * calm * pace.visibility - this.power) * 0.08;
        const flare = this.flareSteps > 0 ? this.flareStrength : 0;
        this.flareSteps = Math.max(0, this.flareSteps - 1);

        // Brennstoff: ein breiter Herd je Stimme, dazwischen kleine Flammen, dazu der Stoß des Beats
        const drift = this.steps * 0.045;
        for (let x = 0; x < columns; x++) {
            const place = x / columns;
            const position = place * 3 - 0.5;
            const voice = Math.max(0, Math.min(1, Math.floor(position)));
            const share = clamp01(position - voice);
            const level = lerp(voices[voice], voices[voice + 1], share * share * (3 - 2 * share));
            const flicker = 0.5 + 0.28 * Math.sin(place * 23 + drift * 1.7) + 0.22 * Math.sin(place * 41 - drift * 2.9);
            const burst = Math.max(0, 1 - Math.abs(place - this.flarePlace) / 0.13) * flare;
            fuel[x] = clamp01((0.42 + 0.58 * level) * (0.45 + 0.55 * flicker) + burst);
        }
        for (let row = rows; row < rows + 2; row++) {
            for (let x = 0; x < columns; x++) heat[row * columns + x] = fuel[x] * this.power * (0.8 + 0.2 * this.random());
        }

        const tall = (0.32 + 0.68 * this.power) * (1 + 0.35 * flare);
        const loss = 1.7 / (rows * tall);
        const taper = 0.55 * loss; // läuft jede Flamme nach oben aus
        const flow = Math.floor(this.steps * FLOW_SPEED);
        for (let y = 0; y < rows; y++) {
            const here = y * columns;
            const below = here + columns;
            const deeper = below + columns;
            const mapRow = ((y + flow) % FLOW) * NOISE_WIDTH;
            // Der Wind verschiebt die Flammen oben stärker als am Boden.
            const drain = taper * (1.6 - 1.4 * y / rows);
            const lean = Math.round(this.wind * (1 - y / rows) * 2.4 + (cooling[mapRow + (this.steps & 255)] - 0.5));
            for (let x = 0; x < columns; x++) {
                const from = Math.max(0, Math.min(columns - 1, x + lean));
                const left = from > 0 ? from - 1 : 0;
                const right = from < columns - 1 ? from + 1 : from;
                const rising = (heat[below + left] + heat[below + right] + 2 * heat[deeper + from]) * 0.25;
                const cooled = rising - cooling[mapRow + (x & 255)] * loss - drain;
                next[here + x] = cooled > 0 ? cooled : 0;
            }
        }
        next.copyWithin(rows * columns, (rows - 1) * columns, rows * columns);
        next.set(heat.subarray(rows * columns), rows * columns);
        this.heat = next;
        this.next = heat;

        for (const spark of this.sparks) {
            if (spark.life <= 0) continue;
            spark.life--;
            spark.y -= spark.speed;
            spark.x += Math.sin(spark.sway + spark.y * 0.18) * 0.5 + this.wind;
            if (spark.y < 0 || spark.x < 0 || spark.x >= columns) spark.life = 0;
        }
    }

    paint(w, h) {
        const { field, heat, columns, rows, colors, pace } = this;
        field.fit(w, h);
        const { cells } = field;
        const hearthLine = rows * CELL_LINES;
        const dim = (1 - pace.visibility) * 1.2;
        for (let y = 0; y < field.rows; y++) {
            const out = y * columns;
            const pattern = (y & 3) * 4;
            const deep = y - hearthLine;
            if (deep >= 0) {
                this.paintReflection(cells, out, y, deep, field.rows - hearthLine, dim);
                continue;
            }
            const row = (y >> 1) * columns;
            // Eine neue Farbe steigt mit den Flammen auf, mit ausgefranster Kante.
            const place = 1 - y / hearthLine;
            const isEdge = colors.isMoving && Math.abs(place - colors.share) < 0.15;
            const mapRow = ((y >> 1) + this.steps) % FLOW * NOISE_WIDTH;
            let ladder = colors.at(place);
            const steps = ladder.length - 1;
            for (let x = 0; x < columns; x++) {
                if (isEdge) ladder = colors.at(place + (this.cooling[mapRow + (x & 255)] - 0.5) * 0.15);
                const value = (heat[row + x] - dim) * steps * 1.12;
                const step = value > 0 ? Math.floor(value) : 0;
                cells[out + x] = ladder[Math.min(ladder.length - 1, value - step > BAYER[pattern + (x & 3)] ? step + 1 : step)];
            }
        }
        this.paintCoals(cells, hearthLine, dim);
    }

    // Glühende Brocken unterschiedlicher Größe, jeder atmet für sich.
    paintCoals(cells, hearthLine, dim) {
        const { columns, colors, fuel, steps: now } = this;
        const ladder = colors.at(0);
        for (let lump = 0, x = 0; x < columns; lump++) {
            const width = 3 + Math.floor(hash(lump) * 5);
            const tall = 2 + Math.floor(hash(lump + 500) * 4);
            const breath = 0.5 + 0.5 * Math.sin(now * (0.03 + 0.05 * hash(lump + 900)) + lump * 2.4);
            for (let column = 0; column < width && x < columns; column++, x++) {
                const round = column === 0 || column === width - 1 ? 1 : 0;
                for (let line = round; line < tall; line++) {
                    const glow = 1.1 + 1.5 * breath + 1.4 * fuel[x] - (line === round ? 0 : 0.9) - round - dim * 4;
                    const step = Math.max(0, Math.min(ladder.length - 2, Math.round(glow)));
                    cells[(hearthLine - tall + line + 1) * columns + x] = ladder[step];
                }
            }
        }
    }

    // Nasser Boden: gespiegelt und gestaucht, jede zweite Zeile dunkel, in Wellen verschoben
    paintReflection(cells, out, y, deep, depth, dim) {
        const { heat, columns, rows, colors } = this;
        const ladder = colors.at(0);
        const steps = ladder.length - 1;
        const source = Math.max(0, rows - 2 - Math.floor(deep * rows * 0.7 / Math.max(1, depth)));
        const wobble = Math.round(Math.sin(deep * 0.9 - this.steps * 0.11) * (1 + deep * 0.12));
        const light = 0.95 - 0.5 * deep / Math.max(1, depth) - (y & 1) * 0.3;
        const pattern = (y & 3) * 4;
        for (let x = 0; x < columns; x++) {
            const from = Math.max(0, Math.min(columns - 1, x + wobble));
            const value = (heat[source * columns + from] * light - dim) * steps;
            const step = value > 0 ? Math.floor(value) : 0;
            cells[out + x] = ladder[Math.min(steps, value - step > BAYER[pattern + (x & 3)] ? step + 1 : step)];
        }
    }

    drawSparks(ctx, w, h) {
        const ladder = this.colors.at(0);
        for (const spark of this.sparks) {
            if (spark.life <= 0) continue;
            const step = spark.life > 45 ? ladder.length - 1 : (spark.life > 20 ? ladder.length - 2 : ladder.length - 3);
            ctx.fillStyle = HEX[ladder[step]];
            box(ctx, Math.floor(spark.x) * 2, spark.y * CELL_LINES, 2, spark.life > 45 ? 2 : 1, w, h);
        }
    }
}

// Weiches, in beide Richtungen nahtloses Rauschen mit Mittelwert um 0,5, nach unten gestreckt
function createCoolingMap(random) {
    const map = new Float32Array(FLOW * NOISE_WIDTH);
    for (const [cellX, cellY, weight] of [[16, 64, 0.4], [8, 32, 0.36], [4, 16, 0.24]]) {
        const columns = NOISE_WIDTH / cellX;
        const rows = FLOW / cellY;
        const knots = Float32Array.from({ length: columns * rows }, () => random());
        for (let y = 0; y < FLOW; y++) {
            const v = y / cellY;
            const row = Math.floor(v);
            const shareY = ease(v - row);
            for (let x = 0; x < NOISE_WIDTH; x++) {
                const u = x / cellX;
                const column = Math.floor(u);
                const shareX = ease(u - column);
                const upper = lerp(knots[row * columns + column], knots[row * columns + (column + 1) % columns], shareX);
                const lowerRow = ((row + 1) % rows) * columns;
                const lower = lerp(knots[lowerRow + column], knots[lowerRow + (column + 1) % columns], shareX);
                map[y * NOISE_WIDTH + x] += weight * lerp(upper, lower, shareY);
            }
        }
    }
    // Mehr Kontrast: kühle Adern zwischen heißen Zungen
    for (let i = 0; i < map.length; i++) map[i] = Math.max(0, (map[i] - 0.36) * 3.4);
    return map;
}

const ease = (share) => share * share * (3 - 2 * share);
