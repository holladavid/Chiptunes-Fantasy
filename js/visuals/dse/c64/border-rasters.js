// === js/visuals/dse/c64/border-rasters.js ===
// Der Rahmen des C64 als Bühne. Rasterbalken rollen über $D020 wie auf einer Walze: vorn hell und
// dick, hinten dunkel und dünn. Davor zieht eine Kette aus acht Sprite-Kugeln um das Bild, was auf
// der echten Maschine nur mit geöffnetem Rahmen geht.
//
// Balken und Kugeln gehören reihum den drei SID-Stimmen.

import { ColorField, FREE, LADDER, Pace, approach, lerp, paintBall, rasterColor, voiceLevel } from './vic-kit.js';

const LADDERS = [LADDER.FIRE, LADDER.BLUE, LADDER.GREEN, LADDER.PURPLE];
const NIGHT = LADDER.BLUE;
const BARS = 9;
const BALLS = 8; // mehr Sprites stellt der VIC-II in einer Zeile nicht dar

export class C64BorderRasters {
    constructor() {
        this.name = 'C64 Border Rasters';
        this.pace = new Pace();
        this.field = new ColorField();

        this.voices = new Float32Array(3);
        this.roll = 0;               // Drehung der Walze
        this.sway = 0;
        this.bars = 3;               // weich gezählt: neue Balken wachsen heran
        this.rotation = 0;           // Zuordnung der Farben zu den Stimmen
        this.travel = 0;             // Ort der Kugelkette auf dem Umfang, 0 bis 1
        this.direction = 1;
        this.turnSpeed = 1;          // folgt direction, damit die Kette abbremst statt zu springen
        this.balls = 3;
        this.flash = 0;
        this.jump = 0;
        this.thickness = 0;
        this.order = Array.from({ length: BARS }, (_, i) => i);
        this.lines = new Uint8Array(0);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        field.fit(w, h);
        if (this.lines.length !== h) this.lines = new Uint8Array(h);
        if (pace.level > 0) this.hit(state);
        this.advance(state, metrics);
        this.paintBorder(w, h, state);
        this.paintBalls(w, h, state);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.flash = [0, 0.4, 0.8, 1.4][pace.level];
        if (pace.level === 3) this.jump = 1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.rotation = (this.rotation + 1) % LADDERS.length;
        if (pace.count % 8 === 0) this.direction = -this.direction;
    }

    advance(state, metrics) {
        const { pace, voices } = this;
        const { dt } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        const isQuiet = state === 'starting' || state === 'stopping' || state === 'afterglow';
        for (let voice = 0; voice < 3; voice++) voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.22, dt);
        this.flash *= Math.exp(-dt / 0.14);
        this.jump *= Math.exp(-dt / 0.2);
        this.turnSpeed += (this.direction - this.turnSpeed) * approach(0.25, dt);
        this.roll += dt * calm * lerp(0.6, 0.9, pace.tension) * (1 + 0.5 * pace.impulse);
        this.sway += dt * calm * 0.7;
        this.travel += dt * calm * lerp(0.045, 0.14, pace.tension) * this.turnSpeed;
        this.travel -= Math.floor(this.travel);
        this.bars += ((isQuiet ? 3 : lerp(5, BARS, pace.tension)) - this.bars) * approach(0.8, dt);
        this.balls += ((isQuiet ? 3 : lerp(3, BALLS, Math.min(1, pace.tension * 1.2))) - this.balls) * approach(0.8, dt);
    }

    ladderOf(voice, state) {
        return state === 'afterglow' ? NIGHT : LADDERS[(voice + this.rotation) % LADDERS.length];
    }

    paintBorder(w, h, state) {
        const { field, lines, pace, voices, order, roll } = this;
        const { cells, columns, rows } = field;
        const minimum = Math.min(w, h);
        this.thickness = Math.min(Math.floor(minimum / 4),
            Math.round(minimum * (0.075 + 0.035 * pace.tension + 0.012 * pace.impulse) * pace.visibility));

        // Die Walze: Balken von hinten nach vorn in die Farbliste der Zeilen
        lines.fill(0);
        const depthOf = (bar) => Math.cos(roll + bar * (0.72 + 0.12 * Math.sin(this.sway)));
        order.sort((a, b) => depthOf(a) - depthOf(b));
        for (const bar of order) {
            const share = Math.min(1, this.bars - bar);
            if (share <= 0) continue;
            const depth = depthOf(bar);
            const voice = bar % 3;
            const center = h / 2 + (h / 2 + 2) * Math.sin(roll + bar * (0.72 + 0.12 * Math.sin(this.sway)));
            const half = Math.max(2, h * 0.056 * share * (0.75 + 0.25 * depth) * (0.7 + 0.6 * voices[voice]));
            const ladder = this.ladderOf(voice, state);
            const height = (ladder.length - 1) * (0.7 + 0.28 * depth) + 0.35 * this.flash;
            for (let y = Math.max(0, Math.floor(center - half)); y < Math.min(rows, center + half); y++) {
                const away = (y + 0.5 - center) / half;
                lines[y] = rasterColor(ladder, Math.max(0.9, 0.8 + (height - 0.8) * (1 - Math.abs(away))), y);
            }
        }

        const side = Math.round(this.thickness / 2);
        for (let y = 0; y < rows; y++) {
            const row = y * columns;
            const isFull = y < this.thickness || y >= rows - this.thickness;
            if (isFull) {
                cells.fill(lines[y], row, row + columns);
                continue;
            }
            cells.fill(FREE, row, row + columns);
            if (side <= 0) continue;
            cells.fill(lines[y], row, row + side);
            cells.fill(lines[y], row + columns - side, row + columns);
            // Schwarze Innenkante, damit sich der Rahmen von jedem Bild abhebt
            cells[row + side - 1] = 0;
            cells[row + columns - side] = 0;
        }
        for (const y of [this.thickness - 1, rows - this.thickness]) {
            if (y >= 0 && y < rows && this.thickness > 1) cells.fill(0, y * columns + side - 1, (y + 1) * columns - side + 1);
        }
    }

    paintBalls(w, h, state) {
        const { pace, voices } = this;
        const radius = Math.min(w, h) * (0.036 + 0.008 * pace.impulse);
        const inset = Math.max(2, this.thickness * 0.62);
        for (let ball = 0; ball < BALLS; ball++) {
            const share = Math.min(1, this.balls - ball);
            const size = radius * share * pace.visibility ** 0.5 * (1 - ball * 0.035);
            if (size < 2) continue;
            const voice = ball % 3;
            const place = this.travel - ball * 0.036 * Math.sign(this.turnSpeed || 1);
            const swing = 0.5 + 0.5 * Math.sin(this.roll * 1.6 - ball * 0.7);
            const inward = inset + radius * (0.4 * swing + 1.6 * voices[voice] * swing + 1.8 * this.jump);
            const [x, y] = pointOnFrame(place, w, h, inward);
            paintBall(this.field, x, y, size, this.ladderOf(voice, state), 0.8 + 0.2 * voices[voice] + 0.2 * this.flash);
        }
    }
}

// Punkt auf einem Rechteck, das um inset in das Bild gerückt ist. Die Ecken laufen in Bögen.
function pointOnFrame(place, w, h, inset) {
    const corner = Math.min(w, h) * 0.16;
    const width = Math.max(1, w - 2 * inset);
    const height = Math.max(1, h - 2 * inset);
    const bend = Math.min(corner, width / 2, height / 2);
    const straightX = width - 2 * bend;
    const straightY = height - 2 * bend;
    const arc = Math.PI / 2 * bend;
    let way = (place - Math.floor(place)) * (2 * straightX + 2 * straightY + 4 * arc);
    const left = inset;
    const top = inset;
    const right = inset + width;
    const bottom = inset + height;
    const sides = [
        [straightX, (s) => [left + bend + s, top], right - bend, top + bend, -Math.PI / 2],
        [straightY, (s) => [right, top + bend + s], right - bend, bottom - bend, 0],
        [straightX, (s) => [right - bend - s, bottom], left + bend, bottom - bend, Math.PI / 2],
        [straightY, (s) => [left, bottom - bend - s], left + bend, top + bend, Math.PI]
    ];
    for (const [length, at, centerX, centerY, from] of sides) {
        if (way < length) return at(way);
        way -= length;
        if (way < arc) {
            const angle = from + way / bend;
            return [centerX + Math.cos(angle) * bend, centerY + Math.sin(angle) * bend];
        }
        way -= arc;
    }
    return [left + bend, top];
}
