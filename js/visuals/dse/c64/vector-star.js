// === js/visuals/dse/c64/vector-star.js ===
// Gefüllter Vektorstern mit Lichtquelle, die Königsklasse der 6510-Rechner: 24 Flächen, nach Tiefe
// sortiert, in Multicolor schattiert und schwarz umrandet, damit er vor jedem Hintergrund steht.
//
// Die sechs Zacken gehören paarweise den drei SID-Stimmen und strecken sich mit deren Pegel. Gedreht
// wird mit 25 Bildern je Sekunde, bewegt mit 50, so wie es ein Demo mit Doppelpuffer schafft.

import { BAYER, ColorField, FREE, LADDER, LadderWipe, Pace, approach, clamp01, lerp, voiceLevel } from './vic-kit.js';

const LADDERS = [
    [0, 6, 14, 3, 1],
    [0, 9, 2, 8, 7, 1],
    [0, 11, 5, 13, 1],
    [0, 6, 4, 10, 7, 1],
    LADDER.GREY
];
const NIGHT = 4;
const TURN_STEP = 0.04;
const TRAILS = 2;
const TRAIL_STEP = 0.1;
const MODES = 4; // 0 massiv, 1 mit Lichtkanten, 2 aus Glas, 3 mit Nachbildern
const LIGHT = [-0.48, -0.62, -0.62]; // von links oben vorn

const CUBE = 0.3;
const CORNERS = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
];
// Zacke: Achse, Richtung und die vier Würfelecken ihrer Grundfläche der Reihe nach
const SPIKES = [
    [0, 1, [1, 2, 6, 5]], [0, -1, [0, 4, 7, 3]],
    [1, 1, [3, 7, 6, 2]], [1, -1, [0, 1, 5, 4]],
    [2, 1, [4, 5, 6, 7]], [2, -1, [0, 3, 2, 1]]
];
const FACES = SPIKES.flatMap(([, , base], spike) => base.map((corner, i) => [8 + spike, corner, base[(i + 1) % 4]]));
const POINTS = CORNERS.length + SPIKES.length;

export class C64VectorStar {
    constructor() {
        this.name = 'C64 Vector Star';
        this.pace = new Pace();
        this.colors = new LadderWipe(LADDERS);
        this.field = new ColorField();

        this.angles = [0.4, 0.2, 0];
        this.turnTime = 0;
        this.path = 0;
        this.speed = 1;
        this.direction = 1;
        this.renderMode = 0;
        this.flash = 0;
        this.voices = new Float32Array(3);
        this.space = Array.from({ length: POINTS }, () => new Float32Array(3));
        this.screen = Array.from({ length: POINTS }, () => new Float32Array(2));
        this.order = FACES.map((_, face) => face);
        this.depths = new Float32Array(FACES.length);
        this.trails = Array.from({ length: TRAILS }, () => Array.from({ length: POINTS }, () => new Float32Array(2)));
        this.trailCount = 0;
        this.trailTime = 0;
        this.box = { left: 0, top: 0, right: 0, bottom: 0 };
        this.usedBox = null; // im letzten Bild bemalter Bereich
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (this.field.fit(w, h)) {
            this.field.cells.fill(FREE);
            this.trailCount = 0;
        }
        this.colors.follow(pace, NIGHT);
        if (pace.level > 0) this.hit(state);
        this.move(state, metrics);
        this.project(w, h);
        this.paint(w, h, state);
        this.field.draw(ctx, w);
        this.keepTrail(state);
    }

    hit(state) {
        const { pace } = this;
        this.flash = [0, 0.35, 0.7, 1.2][pace.level];
        this.direction = pace.count & 1 ? 1 : -1;
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.colors.go((this.colors.next + 1) % NIGHT);
        if (pace.count % 8 === 0) this.renderMode = (this.renderMode + 1) % (state === 'playing' ? 2 : MODES);
    }

    move(state, metrics) {
        const { pace, voices, angles } = this;
        const { dt } = pace;
        const target = state === 'afterglow' ? 0.35 : lerp(0.8, 2, pace.tension);
        this.speed += (target - this.speed) * approach(0.4, dt);
        this.path += dt * this.speed;
        this.flash *= Math.exp(-dt / 0.13);
        for (let voice = 0; voice < 3; voice++) voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.06, dt);
        this.turnTime += dt;
        while (this.turnTime >= TURN_STEP - 1e-9) {
            this.turnTime -= TURN_STEP;
            const turn = TURN_STEP * this.speed * (1 + 1.2 * pace.impulse);
            angles[0] += turn * 0.9;
            angles[1] += turn * 1.25;
            angles[2] += turn * 0.45 * this.direction;
        }
    }

    project(w, h) {
        const { pace, voices, space, screen, angles } = this;
        const minimum = Math.min(w, h);
        const [sinX, sinY, sinZ] = angles.map(Math.sin);
        const [cosX, cosY, cosZ] = angles.map(Math.cos);
        const size = minimum * (0.35 + 0.06 * pace.impulse + 0.05 * pace.tension) * pace.visibility ** 0.7;
        const middleX = w * 0.5 + Math.sin(this.path * 0.61) * Math.max(0, w * 0.5 - minimum * 0.42) * 0.72;
        const middleY = h * 0.46 + Math.sin(this.path * 0.93 + 1) * h * 0.09;
        for (let point = 0; point < POINTS; point++) {
            let x = 0;
            let y = 0;
            let z = 0;
            if (point < 8) {
                [x, y, z] = CORNERS[point];
                x *= CUBE;
                y *= CUBE;
                z *= CUBE;
            } else {
                const [axis, sign] = SPIKES[point - 8];
                const reach = sign * (0.72 + 0.42 * voices[axis]);
                if (axis === 0) x = reach;
                else if (axis === 1) y = reach;
                else z = reach;
            }
            const y1 = y * cosX - z * sinX;
            const z1 = y * sinX + z * cosX;
            const x2 = x * cosY + z1 * sinY;
            const z2 = z1 * cosY - x * sinY;
            const x3 = x2 * cosZ - y1 * sinZ;
            const y3 = x2 * sinZ + y1 * cosZ;
            const scale = size * 2.8 / (2.8 + z2);
            space[point][0] = x3;
            space[point][1] = y3;
            space[point][2] = z2;
            screen[point][0] = (middleX + x3 * scale) / 2;
            screen[point][1] = middleY + y3 * scale;
        }
    }

    paint(w, h, state) {
        const { field, box, screen, renderMode, colors } = this;
        if (this.usedBox) this.clear(this.usedBox);
        box.left = field.columns;
        box.top = field.rows;
        box.right = 0;
        box.bottom = 0;

        this.sortFaces();
        const ladder = colors.at(1);
        const isGlass = renderMode === 2;
        for (const face of this.order) {
            const [a, b, c] = FACES[face];
            const isFront = isFacing(screen[a], screen[b], screen[c]);
            if (!isFront && !isGlass) continue;
            this.fillFace(screen[a], screen[b], screen[c], this.lightOf(face, isFront, isGlass), ladder, isGlass);
        }
        if (renderMode === 1 || isGlass) this.paintEdges(ladder);
        this.paintOutline();
        if (renderMode === 3 || state === 'climax') {
            for (let i = 0; i < this.trailCount; i++) this.paintTrail(this.trails[i], i, ladder[i === 0 ? 2 : 1]);
        }
        this.usedBox = { ...box };
    }

    clear({ left, top, right, bottom }) {
        const { cells, columns } = this.field;
        for (let y = top; y < bottom; y++) cells.fill(FREE, y * columns + left, y * columns + right);
    }

    // Fern vor nah. Die Reihenfolge ändert sich von Bild zu Bild kaum, Einfügen genügt.
    sortFaces() {
        const { order, depths, space } = this;
        FACES.forEach(([a, b, c], face) => { depths[face] = space[a][2] + space[b][2] + space[c][2]; });
        for (let i = 1; i < order.length; i++) {
            const face = order[i];
            let at = i;
            for (; at > 0 && depths[order[at - 1]] < depths[face]; at--) order[at] = order[at - 1];
            order[at] = face;
        }
    }

    // Helligkeit einer Fläche auf der Leiter, aus dem Winkel zur Lichtquelle
    lightOf(face, isFront, isGlass) {
        const { space, pace } = this;
        const [a, b, c] = FACES[face].map((point) => space[point]);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz) || 1;
        const facing = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / length;
        if (isGlass) return isFront ? 1 + clamp01(facing) * 1.4 : 0.9;
        const lit = Math.max(0, facing);
        return 0.95 + lit * 2.1 + lit ** 6 * 0.7 + this.flash - (pace.state === 'afterglow' ? 0.4 : 0);
    }

    // Zerlegt ein Dreieck in Zeilen und merkt sich den bemalten Bereich.
    scan(a, b, c, paintRow) {
        const { columns, rows } = this.field;
        const { box } = this;
        const upper = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5));
        const lower = Math.min(rows, Math.ceil(Math.max(a[1], b[1], c[1]) - 0.5));
        for (let y = upper; y < lower; y++) {
            let left = Infinity;
            let right = -Infinity;
            for (const [p, q] of [[a, b], [b, c], [c, a]]) {
                const from = p[1] - y - 0.5;
                const to = q[1] - y - 0.5;
                if ((from < 0) === (to < 0)) continue;
                const x = p[0] + (q[0] - p[0]) * from / (from - to);
                if (x < left) left = x;
                if (x > right) right = x;
            }
            const start = Math.max(0, Math.ceil(left - 0.5));
            const end = Math.min(columns, Math.ceil(right - 0.5));
            if (end <= start) continue;
            if (start < box.left) box.left = start;
            if (end > box.right) box.right = end;
            if (y < box.top) box.top = y;
            if (y >= box.bottom) box.bottom = y + 1;
            paintRow(y, y * columns, start, end);
        }
    }

    // Glas erhöht die Stufe, die schon da ist, statt sie zu ersetzen.
    fillFace(a, b, c, light, ladder, isGlass) {
        const { cells } = this.field;
        const top = ladder.length - 1;
        this.scan(a, b, c, (y, row, start, end) => {
            // Ein Lichtstreifen wandert als Rasterband über den Körper.
            const level = light + 0.35 * Math.sin(y * 0.11 - this.path * 2.6);
            const pattern = (y & 3) * 4;
            for (let x = start; x < end; x++) {
                const height = isGlass ? Math.max(0, ladder.indexOf(cells[row + x])) + level * 0.75 : level;
                const step = Math.floor(height);
                cells[row + x] = ladder[Math.max(1, Math.min(top, height - step > BAYER[pattern + (x & 3)] ? step + 1 : step))];
            }
        });
    }

    paintEdges(ladder) {
        const { screen } = this;
        const color = ladder[ladder.length - 1];
        for (const [apex, corner, next] of FACES) {
            if (!isFacing(screen[apex], screen[corner], screen[next])) continue;
            this.paintLine(screen[apex], screen[corner], color);
            this.paintLine(screen[corner], screen[next], ladder[ladder.length - 2]);
        }
    }

    // Kante nur dort, wo schon Körper ist: Verdecktes bleibt verdeckt, der Umriss glatt.
    paintLine(from, to, color) {
        const { cells, columns, rows } = this.field;
        const steps = Math.ceil(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])));
        for (let i = 0; i <= steps; i++) {
            const x = Math.floor(from[0] + (to[0] - from[0]) * i / steps);
            const y = Math.floor(from[1] + (to[1] - from[1]) * i / steps);
            if (x < 0 || y < 0 || x >= columns || y >= rows) continue;
            if (cells[y * columns + x] !== FREE) cells[y * columns + x] = color;
        }
    }

    // Nachbild: löchriges Muster der alten Lage, nur hinter dem Stern
    paintTrail(points, age, color) {
        const { cells } = this.field;
        for (const [a, b, c] of FACES) {
            if (!isFacing(points[a], points[b], points[c])) continue;
            this.scan(points[a], points[b], points[c], (y, row, start, end) => {
                if (age > 0 && (y & 1) === 1) return;
                for (let x = start + ((start + y * (age + 1)) & 1); x < end; x += 2) {
                    if (cells[row + x] === FREE) cells[row + x] = color;
                }
            });
        }
    }

    // Schwarzer Rand um alles Bemalte
    paintOutline() {
        const { cells, columns, rows } = this.field;
        const { box } = this;
        if (box.right <= box.left) return;
        box.left = Math.max(0, box.left - 1);
        box.top = Math.max(0, box.top - 1);
        box.right = Math.min(columns, box.right + 1);
        box.bottom = Math.min(rows, box.bottom + 1);
        for (let y = box.top; y < box.bottom; y++) {
            for (let x = box.left; x < box.right; x++) {
                const at = y * columns + x;
                if (cells[at] !== FREE) continue;
                const isEdge = (x > 0 && cells[at - 1] !== FREE && cells[at - 1] !== 0)
                    || (x + 1 < columns && cells[at + 1] !== FREE && cells[at + 1] !== 0)
                    || (y > 0 && cells[at - columns] !== FREE && cells[at - columns] !== 0)
                    || (y + 1 < rows && cells[at + columns] !== FREE && cells[at + columns] !== 0);
                if (isEdge) cells[at] = 0;
            }
        }
    }

    keepTrail(state) {
        const { pace, trails, screen } = this;
        if (state !== 'climax' && this.renderMode !== 3) {
            this.trailCount = 0;
            return;
        }
        this.trailTime += pace.dt;
        if (this.trailTime < TRAIL_STEP) return;
        this.trailTime = 0;
        const oldest = trails.pop();
        screen.forEach((point, i) => oldest[i].set(point));
        trails.unshift(oldest);
        this.trailCount = Math.min(TRAILS, this.trailCount + 1);
    }
}

// Der Umlaufsinn auf dem Bildschirm verrät, ob eine Fläche nach vorn zeigt.
function isFacing(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0;
}
