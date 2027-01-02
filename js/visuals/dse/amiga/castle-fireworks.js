// === js/visuals/dse/amiga/castle-fireworks.js ===
// Burg am Hochlandsee, darüber ein Feuerwerk. Die Szene entsteht in einem Feld aus Farbregistern:
// Himmel vom Copper, Wolken als Playfield, Mond und Burg aus einer festen Palette. Der See malt nichts
// Eigenes, er liest die Zeilen über dem Ufer rückwärts und verschiebt sie im Takt der Wellen.
//
// Jeder Beat zündet: Stärke, Zustand und Spannung bestimmen Art und Größe der Rakete. Ihr Schein
// hellt Himmel, Mauern und Wasser auf. Harte Beats bringen Blitze, höchstens alle 0,9 Sekunden.

import {
    CLOUD_STEPS, ColorFade, Mirror, OcsField, Pace,
    approach, clamp01, cloudBank, copperColor, dither, hash, mix, noiseField, paintClouds, ramp, smoothstep
} from './amiga-kit.js';

const RAW_PALETTE = [
    [0, 0, 0], [8, 8, 35], [12, 16, 61], [26, 16, 82],
    [54, 22, 92], [90, 29, 79], [123, 28, 58], [156, 41, 37],
    [90, 20, 30], [17, 13, 35], [32, 24, 55], [21, 18, 40],
    [39, 30, 61], [75, 52, 84], [70, 146, 193], [50, 205, 225],
    [243, 230, 167], [192, 210, 239], [255, 208, 79], [255, 127, 33],
    [230, 53, 60], [209, 73, 170], [67, 216, 157], [255, 255, 255],
    [64, 69, 105], [110, 122, 157], [28, 52, 104]
];

// Als 12-Bit-Register
const PALETTE = Uint16Array.from(RAW_PALETTE, ([red, green, blue]) => (
    (Math.round(red / 17) << 8) | (Math.round(green / 17) << 4) | Math.round(blue / 17)
));
export const MAX_FIREWORK_BURSTS = 6;
const MAX_BATS = 4;
const MAX_FOUNTAINS = 4;
const MAX_COMETS = 3;
const LIGHTNING_DURATION = 0.22;
const LIGHTNING_GAP = 0.9;
const SHORT_RUN = 12;       // darunter ist eine Schleife schneller als TypedArray.fill()
const MAIN_BOLT_SEGMENTS = 32;
const MAX_LIGHTNING_BRANCHES = 8;
const MAX_BRANCH_POINTS = 9;

const COLOR = Object.freeze({
    black: 0,
    deepSky: 1,
    blueSky: 2,
    indigo: 3,
    purple: 4,
    horizon: 5,
    wine: 6,
    rust: 7,
    blood: 8,
    farHill: 9,
    midHill: 10,
    castle: 11,
    stone: 12,
    stoneLight: 13,
    blue: 14,
    cyan: 15,
    moon: 16,
    silver: 17,
    gold: 18,
    orange: 19,
    red: 20,
    magenta: 21,
    jade: 22,
    white: 23,
    cloud: 24,
    cloudLight: 25,
    copperBlue: 26
});

// Himmel von oben bis hinter die Berge, dazu Licht und Schatten der Wolken
export const SKY_STOPS = 6;
export const SKIES = [
    [[0x001, 0x013, 0x217, 0x42a, 0x84a, 0xd77], [0x013, 0x226, 0x449, 0x88c, 0xccf]],
    [[0x001, 0x012, 0x026, 0x148, 0x47a, 0xa9a], [0x012, 0x024, 0x357, 0x79c, 0xcdf]],
    [[0x101, 0x203, 0x416, 0x726, 0xb45, 0xf84], [0x103, 0x315, 0x637, 0xa6a, 0xfbc]],
    [[0x000, 0x001, 0x012, 0x024, 0x136, 0x358], [0x001, 0x012, 0x135, 0x369, 0x69c]]
].map(([sky, cloud]) => Uint16Array.from([...sky, ...ramp(cloud, CLOUD_STEPS)]));
export const NIGHT = 3;
const HALO = 16;
const HALO_STEPS = 4;
const GLOWS = 10;           // Stufen für den Schein der Raketen
const MOON = ramp([0x347, 0x68a, 0xbcd, 0xffe, 0xfff], 12);
const BLOOD_MOON = ramp([0x301, 0x713, 0xc42, 0xf95, 0xfda], 12);

// Leuchtsätze von glühend bis fast weiß, dazu die Farbe, in der Mauern ihren Schein zurückwerfen
export const FIRE_STEPS = 10;
export const FIRES = [
    [[0x310, 0x940, 0xf92, 0xfe7, 0xffd], COLOR.gold],
    [[0x013, 0x16a, 0x3bf, 0xaff, 0xfff], COLOR.cyan],
    [[0x302, 0xa17, 0xf4b, 0xfad, 0xfff], COLOR.magenta],
    [[0x021, 0x174, 0x3e8, 0xafc, 0xfff], COLOR.jade],
    [[0x200, 0x911, 0xf33, 0xf98, 0xfed], COLOR.red],
    [[0x114, 0x54c, 0x98f, 0xdcf, 0xfff], COLOR.silver]
].map(([stops, rim]) => ({ colors: ramp(stops, FIRE_STEPS), rim }));
const PEONY = 0;
const HOOP = 1;
const WILLOW = 2;
const PALM = 3;
const CROWN = 4;

// Umriss der Fensterrose: halbe Breite je Zeile
const ROSE_CHORDS = [1, 3, 4, 4, 4, 4, 4, 3, 1];

const FOUNTAIN_X_OFFSETS = [0.23, 0.44, 0.59, 0.76];
const TORCH_DEPTHS = [0.18, 0.44, 0.72, 0.92];

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

function boltHash(seed, index) {
    let h = (Math.imul(seed | 0, 374761393) + Math.imul(index | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return ((h & 0xffff) / 32767.5) - 1;
}

function lightningEnvelope(timer) {
    if (!Number.isFinite(timer) || timer <= 0) return 0;
    const tNorm = 1 - clamp(timer / LIGHTNING_DURATION, 0, 1);
    if (tNorm < 0.28) return 1.0 - (tNorm / 0.28) * 0.40;
    if (tNorm < 0.42) return 0.20;
    if (tNorm < 0.68) return 0.88 - ((tNorm - 0.42) / 0.26) * 0.38;
    return 0.42 * (1 - (tNorm - 0.68) / 0.32);
}

function macroTension(state) {
    if (state === 'climax') return 0.9;
    if (state === 'buildup') return 0.72;
    if (state === 'afterglow') return 0.24;
    if (state === 'starting') return 0.35;
    return 0.4;
}

export class AmigaCastleFireworks {
    constructor() {
        this.name = 'Amiga Castle Fireworks';
        this.pace = new Pace();
        this.skies = new ColorFade(SKIES);
        this.field = new OcsField();
        this.lake = new Mirror(0.82, 0.3);
        this.curtain = new Mirror(1, 0);     // dunkelt beim Ein- und Ausblenden alle Farben ab
        this.clouds = [];
        this.skyRows = 0;
        this.moon = null;
        this.halos = Array.from({ length: HALO_STEPS }, (_, step) => new Mirror(1, (step + 1) * 0.085));
        this.glows = FIRES.map(({ colors }) => Array.from({ length: GLOWS }, (_, step) => ({ light: colors[6], mirror: new Mirror(1, step / GLOWS) })));
        this.blood = 0;                      // 0 bis 1: So rot steht der Mond
        this.burstCursor = 0;
        this.batCursor = 0;
        this.fountainCursor = 0;
        this.cometCursor = 0;
        this.beatPulse = 0;
        this.softPulse = 0;
        this.medPulse = 0;
        this.heavyPulse = 0;
        this.currentBeatLevel = 1;
        this.lightningTimer = 0;
        this.lightningAge = Infinity;
        this.lightningX = 0.5;
        this.lightningSeed = 0;
        this.leftGlow = 0;
        this.rightGlow = 0;
        this.leftGlowColor = COLOR.stoneLight;
        this.rightGlowColor = COLOR.stoneLight;

        this.boltX = new Float32Array(MAIN_BOLT_SEGMENTS + 1);
        this.boltY = new Float32Array(MAIN_BOLT_SEGMENTS + 1);
        this.branchX = new Float32Array(MAX_LIGHTNING_BRANCHES * MAX_BRANCH_POINTS);
        this.branchY = new Float32Array(MAX_LIGHTNING_BRANCHES * MAX_BRANCH_POINTS);
        this.branchPoints = new Uint8Array(MAX_LIGHTNING_BRANCHES);
        this.branchTier = new Uint8Array(MAX_LIGHTNING_BRANCHES);

        this.bursts = Array.from({ length: MAX_FIREWORK_BURSTS }, () => ({
            active: false,
            x: 0,
            y: 0,
            startTime: 0,
            duration: 0,
            radiusFactor: 0,
            strength: 0,
            particleCount: 0,
            pattern: PEONY,
            fire: 0,
            color: COLOR.gold,
            seed: 0
        }));

        this.bats = Array.from({ length: MAX_BATS }, () => ({
            active: false,
            startX: 0,
            startY: 0,
            targetX: 0,
            targetY: 0,
            startTime: -100,
            duration: 2.5,
            flapSpeed: 10
        }));

        this.fountains = Array.from({ length: MAX_FOUNTAINS }, () => ({
            active: false,
            slot: 0,
            startTime: -100,
            duration: 0.55,
            level: 1
        }));

        this.comets = Array.from({ length: MAX_COMETS }, () => ({
            active: false,
            startX: 0,
            startY: 0,
            dx: 0,
            dy: 0,
            startTime: -100,
            duration: 0.45,
            color: COLOR.cyan
        }));
    }

    rect(x, y, rectWidth, rectHeight, colorIndex) {
        const { cells, columns, rows } = this.field;
        const left = Math.max(0, Math.floor(x));
        const top = Math.max(0, Math.floor(y));
        const right = Math.min(columns, Math.ceil(x + rectWidth));
        const bottom = Math.min(rows, Math.ceil(y + rectHeight));
        if (!(right > left)) return;
        const color = PALETTE[colorIndex];
        for (let line = top; line < bottom; line++) {
            const start = line * columns + left;
            const end = line * columns + right;
            if (right - left > SHORT_RUN) cells.fill(color, start, end);
            else for (let cell = start; cell < end; cell++) cells[cell] = color;
        }
    }

    scaledRect(left, top, castleWidth, castleHeight, x, y, rectWidth, rectHeight, color) {
        this.rect(left + x * castleWidth,
            top + y * castleHeight,
            rectWidth * castleWidth,
            rectHeight * castleHeight,
            color
        );
    }

    drawSky(width, height, skyRows, time) {
        const { field: { cells }, skies: { colors }, clouds } = this;
        const stops = colors.subarray(0, SKY_STOPS);
        for (let y = 0; y < skyRows; y++) cells.fill(copperColor(stops, (y / skyRows) ** 1.15, y), y * width, y * width + width);
        cells.fill(PALETTE[COLOR.farHill], skyRows * width);

        const twinkling = 0.55 + 0.35 * this.softPulse;
        for (let i = 0; i < 70; i++) {
            const row = Math.floor(hash(i * 3 + 1) ** 1.3 * skyRows * 0.7);
            const at = row * width + Math.floor(hash(i * 3) * width);
            const light = clamp01((twinkling + 0.35 * Math.sin(time * (1.2 + 3 * hash(i + 40)) + i * 2.1)) * (1 - row / skyRows));
            cells[at] = mix(cells[at], 0xeff, light);
        }
        this.drawComets(width, height, time);
        this.drawMoon(width, height);

        for (const bank of clouds) paintClouds(this.field, bank, bank.top, skyRows, Math.floor(time * bank.speed), colors, SKY_STOPS);
    }

    drawComets(width, height, time) {
        for (const comet of this.comets) {
            const age = time - comet.startTime;
            comet.active = comet.active && age >= 0 && age < comet.duration;
            if (!comet.active) continue;
            const share = age / comet.duration;
            for (let i = 0; i < 9; i++) {
                const back = share - i * 0.035;
                const x = Math.floor((comet.startX + comet.dx * back) * width);
                const y = Math.floor((comet.startY + comet.dy * back) * height);
                if (back < 0 || x < 0 || x >= width || y < 0 || y >= height) continue;
                const at = y * width + x;
                this.field.cells[at] = mix(this.field.cells[at], i === 0 ? 0xfff : PALETTE[comet.color], (1 - i / 9) * (1 - share));
            }
        }
    }

    // Steigt die Spannung, wird der Mond zum Blutmond.
    drawMoon(width, height) {
        const { field: { cells }, blood, moon, halos } = this;
        const { size, steps } = moon;
        const left = Math.floor(width * 0.2) - (size >> 1);
        const top = Math.floor(height * 0.17) - (size >> 1);
        const colors = MOON.map((color, step) => mix(color, BLOOD_MOON[step], blood));
        const light = mix(0x9ae, 0xf73, blood);
        const tables = halos.map((halo) => halo.tint(light));
        for (let row = Math.max(0, -top); row < size && top + row < this.skyRows; row++) {
            for (let column = Math.max(0, -left); column < size && left + column < width; column++) {
                const step = steps[row * size + column];
                if (step === 0) continue;
                const at = (top + row) * width + left + column;
                cells[at] = step > HALO ? tables[step - HALO - 1][cells[at]] : colors[step - 1];
            }
        }
    }

    drawBoltSegment(x0, y0, x1, y1, thickness, colorIndex) {
        if (!Number.isFinite(x0) || !Number.isFinite(y0) ||
            !Number.isFinite(x1) || !Number.isFinite(y1)) return;

        let ix0 = Math.round(x0);
        let iy0 = Math.round(y0);
        const ix1 = Math.round(x1);
        const iy1 = Math.round(y1);
        const dx = Math.abs(ix1 - ix0);
        const dy = Math.abs(iy1 - iy0);
        const sx = ix0 < ix1 ? 1 : -1;
        const sy = iy0 < iy1 ? 1 : -1;
        let err = dx - dy;
        const half = thickness >> 1;
        let guard = dx + dy + 2;

        while (guard-- > 0) {
            this.rect(ix0 - half, iy0 - half, thickness, thickness, colorIndex);
            if (ix0 === ix1 && iy0 === iy1) break;
            const e2 = err << 1;
            if (e2 > -dy) {
                err -= dy;
                ix0 += sx;
            }
            if (e2 < dx) {
                err += dx;
                iy0 += sy;
            }
        }
    }

    drawLightning(width, height) {
        if (this.lightningTimer <= 0) return;
        const minDim = Math.min(width, height);
        if (!Number.isFinite(minDim) || minDim < 4) return;

        const env = lightningEnvelope(this.lightningTimer);
        if (env <= 0.02) return;

        const px = clamp(Math.floor(minDim / 280), 1, 3);
        const seed = this.lightningSeed | 0;
        const lx = Number.isFinite(this.lightningX) ? clamp(this.lightningX, 0.05, 0.95) : 0.5;
        const maxX = Math.max(1, width - 2);
        const startX = clamp(Math.floor(lx * width), 1, maxX);
        const startY = 0;
        const endY = Math.max(startY + 2, Math.floor(height * 0.70));

        let drift = boltHash(seed, 3) * width * 0.13;
        if (lx < 0.15 && drift > 0) {
            drift = -Math.abs(drift) * 0.55;
        }
        const endX = clamp(Math.floor(startX + drift), 1, maxX);

        // Minimaler Fallback für sehr kleine Test-Canvases
        if (minDim < 24) {
            const midX = clamp(Math.floor((startX + endX) * 0.5 + boltHash(seed, 4) * width * 0.12), 0, Math.max(0, width - 1));
            const midY = Math.floor((startY + endY) * 0.5);
            const col = env > 0.5 ? COLOR.white : COLOR.cyan;
            this.drawBoltSegment(startX, startY, midX, midY, 1, col);
            this.drawBoltSegment(midX, midY, endX, endY, 1, col);
            return;
        }

        // 1. Fraktales Midpoint-Displacement für den 32-Segment-Hauptkanal
        const N = MAIN_BOLT_SEGMENTS;
        const bx = this.boltX;
        const by = this.boltY;
        bx[0] = startX;
        by[0] = startY;
        bx[N] = endX;
        by[N] = endY;

        let step = N;
        let level = 0;
        const spanX = Math.max(4, width * 0.070);
        const spanY = Math.max(1, (endY - startY) * 0.045);
        let hIdx = 10;
        while (step > 1) {
            const half = step >> 1;
            const decayX = spanX * Math.pow(0.58, level);
            const decayY = level < 3 ? spanY * Math.pow(0.45, level) : 0;
            for (let i = 0; i < N; i += step) {
                const mid = i + half;
                let rx = boltHash(seed, hIdx++);
                const ry = boltHash(seed, hIdx++);
                if (level >= 2 && Math.abs(rx) < 0.25) {
                    rx = ((mid + seed) & 1) === 0 ? 0.45 : -0.45;
                }
                bx[mid] = clamp((bx[i] + bx[i + step]) * 0.5 + rx * decayX, 1, maxX);
                by[mid] = clamp((by[i] + by[i + step]) * 0.5 + ry * decayY, startY, endY);
            }
            step = half;
            level++;
        }

        // 2. Hierarchische Äste (Wolken-Ausläufer, Hauptgabeln, Nebenäste)
        const fx = this.branchX;
        const fy = this.branchY;
        let branchCount = 0;

        for (let c = 0; c < 2 && branchCount < MAX_LIGHTNING_BRANCHES; c++) {
            const cAnchor = 1 + c * 2;
            const cax = bx[cAnchor];
            const cay = by[cAnchor];
            const cSide = c === 0 ? -1 : 1;
            const cScale = ((lx < 0.15 && cSide > 0) || (lx < 0.34 && cSide < 0)) ? 0.40 : 1.0;
            const cex = clamp(cax + cSide * width * (0.055 + Math.abs(boltHash(seed, 50 + c)) * 0.07) * cScale, 1, maxX);
            const cey = clamp(cay + height * (0.04 + Math.abs(boltHash(seed, 60 + c)) * 0.05), 1, height * 0.20);
            const off = branchCount * MAX_BRANCH_POINTS;
            fx[off] = cax;
            fy[off] = cay;
            fx[off + 4] = cex;
            fy[off + 4] = cey;
            fx[off + 2] = clamp((fx[off] + fx[off + 4]) * 0.5 + boltHash(seed, 70 + c) * width * 0.015 * cScale, 1, maxX);
            fy[off + 2] = clamp((fy[off] + fy[off + 4]) * 0.5 + boltHash(seed, 75 + c) * height * 0.020, 1, height * 0.22);
            fx[off + 1] = clamp((fx[off] + fx[off + 2]) * 0.5, 1, maxX);
            fy[off + 1] = clamp((fy[off] + fy[off + 2]) * 0.5 + boltHash(seed, 80 + c) * height * 0.012, 1, height * 0.22);
            fx[off + 3] = clamp((fx[off + 2] + fx[off + 4]) * 0.5, 1, maxX);
            fy[off + 3] = clamp((fy[off + 2] + fy[off + 4]) * 0.5 + boltHash(seed, 85 + c) * height * 0.012, 1, height * 0.22);
            this.branchPoints[branchCount] = 5;
            this.branchTier[branchCount] = 2;
            branchCount++;
        }

        const primaryTotal = 3 + (Math.abs(seed) & 1);
        for (let b = 0; b < primaryTotal && branchCount < MAX_LIGHTNING_BRANCHES; b++) {
            const anchorIdx = 5 + ((b * 5 + Math.abs(seed * 3)) % 17);
            const ax = bx[anchorIdx];
            const ay = by[anchorIdx];
            const side = ((b + seed) & 1) === 0 ? -1 : 1;
            const frac = 1.0 - (anchorIdx / N) * 0.45;
            const bDx = side * width * (0.04 + Math.abs(boltHash(seed, 100 + b * 7)) * 0.075) * frac;
            const bDy = Math.max(Math.abs(bDx) * 0.72, height * (0.11 + Math.abs(boltHash(seed, 101 + b * 7)) * 0.14) * frac);
            const ex = clamp(ax + bDx, 1, maxX);
            const ey = clamp(ay + bDy, startY, endY);

            const off = branchCount * MAX_BRANCH_POINTS;
            fx[off] = ax;
            fy[off] = ay;
            fx[off + 8] = ex;
            fy[off + 8] = ey;
            let bStep = 8;
            let bLevel = 0;
            while (bStep > 1) {
                const bHalf = bStep >> 1;
                const bDec = Math.max(2.5, width * 0.028) * Math.pow(0.56, bLevel);
                for (let i = 0; i < 8; i += bStep) {
                    const mid = i + bHalf;
                    const rx = boltHash(seed, 120 + b * 20 + mid);
                    const ry = boltHash(seed, 140 + b * 20 + mid);
                    fx[off + mid] = clamp((fx[off + i] + fx[off + i + bStep]) * 0.5 + rx * bDec, 1, maxX);
                    fy[off + mid] = clamp((fy[off + i] + fy[off + i + bStep]) * 0.5 + ry * bDec * 0.25, startY, endY);
                }
                bStep = bHalf;
                bLevel++;
            }
            this.branchPoints[branchCount] = 9;
            this.branchTier[branchCount] = 1;
            const primaryOff = off;
            branchCount++;

            if (b < 2 && branchCount < MAX_LIGHTNING_BRANCHES) {
                const tAnchor = 3 + (b & 1);
                const tax = fx[primaryOff + tAnchor];
                const tay = fy[primaryOff + tAnchor];
                const tSide = boltHash(seed, 200 + b) > -0.25 ? side : -side;
                const tDx = tSide * width * (0.022 + Math.abs(boltHash(seed, 210 + b)) * 0.035);
                const tDy = Math.max(Math.abs(tDx) * 0.75, height * (0.055 + Math.abs(boltHash(seed, 220 + b)) * 0.055));
                const tex = clamp(tax + tDx, 1, maxX);
                const tey = clamp(tay + tDy, startY, endY);

                const tOff = branchCount * MAX_BRANCH_POINTS;
                fx[tOff] = tax;
                fy[tOff] = tay;
                fx[tOff + 4] = tex;
                fy[tOff + 4] = tey;
                fx[tOff + 2] = clamp((fx[tOff] + fx[tOff + 4]) * 0.5 + boltHash(seed, 230 + b) * width * 0.012, 1, maxX);
                fy[tOff + 2] = (fy[tOff] + fy[tOff + 4]) * 0.5;
                fx[tOff + 1] = clamp((fx[tOff] + fx[tOff + 2]) * 0.5 + boltHash(seed, 235 + b) * width * 0.006, 1, maxX);
                fy[tOff + 1] = (fy[tOff] + fy[tOff + 2]) * 0.5;
                fx[tOff + 3] = clamp((fx[tOff + 2] + fx[tOff + 4]) * 0.5 + boltHash(seed, 240 + b) * width * 0.006, 1, maxX);
                fy[tOff + 3] = (fy[tOff + 2] + fy[tOff + 4]) * 0.5;
                this.branchPoints[branchCount] = 5;
                this.branchTier[branchCount] = 2;
                branchCount++;
            }
        }

        // 3. Mehrschichtiges Painter's-Order-Rendering (Corona -> Plasma -> weißer Kern)
        let outerCol = COLOR.indigo;
        let midCol = COLOR.copperBlue;
        let coreCol = COLOR.blue;
        let branchHalo = COLOR.indigo;
        let branchCore = COLOR.copperBlue;
        let twigCol = COLOR.indigo;
        let outerThick = px * 2;
        let midThick = px;
        const coreThick = px;

        if (env > 0.65) {
            outerCol = COLOR.blue;
            midCol = COLOR.cyan;
            coreCol = COLOR.white;
            branchHalo = COLOR.copperBlue;
            branchCore = COLOR.silver;
            twigCol = COLOR.cyan;
            outerThick = px * 3;
            midThick = px * 2;
        } else if (env > 0.32) {
            outerCol = COLOR.copperBlue;
            midCol = COLOR.blue;
            coreCol = COLOR.cyan;
            branchHalo = COLOR.indigo;
            branchCore = COLOR.blue;
            twigCol = COLOR.copperBlue;
            outerThick = px * 2 + 1;
            midThick = px * 2;
        }

        for (let b = 0; b < branchCount; b++) {
            if (this.branchTier[b] !== 1 || env <= 0.30) continue;
            const off = b * MAX_BRANCH_POINTS;
            const pts = this.branchPoints[b];
            for (let i = 0; i < pts - 2; i++) {
                this.drawBoltSegment(fx[off + i], fy[off + i], fx[off + i + 1], fy[off + i + 1], px * 2, branchHalo);
            }
        }
        for (let i = 0; i < N; i++) {
            const tThick = i < N * 0.72 ? outerThick : Math.max(px, outerThick - px);
            this.drawBoltSegment(bx[i], by[i], bx[i + 1], by[i + 1], tThick, outerCol);
        }

        for (let b = 0; b < branchCount; b++) {
            const off = b * MAX_BRANCH_POINTS;
            const pts = this.branchPoints[b];
            const tier = this.branchTier[b];
            const baseCol = tier === 1 ? branchCore : twigCol;
            const tipCol = env > 0.45 ? COLOR.blue : COLOR.indigo;
            for (let i = 0; i < pts - 1; i++) {
                const segCol = i < pts - 3 ? baseCol : tipCol;
                this.drawBoltSegment(fx[off + i], fy[off + i], fx[off + i + 1], fy[off + i + 1], px, segCol);
            }
            if (tier === 1 && env > 0.58) {
                this.drawBoltSegment(fx[off], fy[off], fx[off + 1], fy[off + 1], px, env < 0.8 ? COLOR.cyan : COLOR.white);
            }
        }
        for (let i = 0; i < N; i++) {
            this.drawBoltSegment(bx[i], by[i], bx[i + 1], by[i + 1], midThick, midCol);
        }

        for (let i = 0; i < N; i++) {
            const tCore = (env > 0.78 && i < N * 0.35 && px === 1) ? px + 1 : coreThick;
            const tCol = (env > 0.45 || i < N - 6) ? coreCol : midCol;
            this.drawBoltSegment(bx[i], by[i], bx[i + 1], by[i + 1], tCore, tCol);
        }
    }

    drawBats(width, height, time) {
        for (let i = 0; i < this.bats.length; i++) {
            const bat = this.bats[i];
            if (!bat.active) continue;

            const age = time - bat.startTime;
            if (age < 0 || age >= bat.duration) {
                bat.active = false;
                continue;
            }

            const prog = age / bat.duration;
            const wave = Math.sin(prog * Math.PI * 4 + bat.startTime) * height * 0.038;
            const curX = clamp(
                Math.floor((bat.startX + (bat.targetX - bat.startX) * prog) * width),
                0,
                Math.max(0, width - 7)
            );
            const curY = clamp(
                Math.floor((bat.startY + (bat.targetY - bat.startY) * prog) * height + wave),
                0,
                Math.max(0, height - 5)
            );
            const flap = Math.floor((age * bat.flapSpeed) % 3);
            const wingCol = this.pace.tension > 0.72 ? COLOR.blood : COLOR.castle;

            if (flap === 0) {
                this.rect(curX + 2, curY + 1, 3, 2, COLOR.black);
                this.rect(curX, curY, 2, 2, wingCol);
                this.rect(curX + 5, curY, 2, 2, wingCol);
            } else if (flap === 1) {
                this.rect(curX + 2, curY + 1, 3, 2, COLOR.black);
                this.rect(curX, curY + 1, 2, 1, wingCol);
                this.rect(curX + 5, curY + 1, 2, 1, wingCol);
            } else {
                this.rect(curX + 2, curY, 3, 2, COLOR.black);
                this.rect(curX + 1, curY + 2, 2, 2, wingCol);
                this.rect(curX + 4, curY + 2, 2, 2, wingCol);
            }
            const eyeCol = this.heavyPulse > 0.4 ? COLOR.gold : COLOR.red;
            this.rect(curX + 3, curY + 1, 1, 1, eyeCol);
        }
    }

    acceptsBeat(index, state) {
        if (state === 'climax') return true;
        if (state === 'buildup') return index % 2 === 1;
        if (state === 'afterglow') return index % 4 === 0;
        if (state === 'starting') return index % 4 === 1;
        if (state === 'stopping' || state === 'idle') return false;
        return index % 3 === 1;
    }

    spawnFountain(index, level, tension, time) {
        const count = level === 3 ? 2 : 1;
        for (let f = 0; f < count; f++) {
            const fountain = this.fountains[this.fountainCursor];
            this.fountainCursor = (this.fountainCursor + 1) % MAX_FOUNTAINS;
            fountain.active = true;
            fountain.slot = (index + f * 2) % FOUNTAIN_X_OFFSETS.length;
            fountain.startTime = time;
            fountain.duration = 0.42 + level * 0.14 + tension * 0.12;
            fountain.level = level;
        }
    }

    spawnComet(index, time) {
        const comet = this.comets[this.cometCursor];
        this.cometCursor = (this.cometCursor + 1) % MAX_COMETS;
        const fromLeft = (index & 1) === 0;
        comet.active = true;
        comet.startX = fromLeft ? 0.08 + ((index * 7) % 25) / 100 : 0.92 - ((index * 7) % 25) / 100;
        comet.startY = 0.05 + ((index * 5) % 16) / 100;
        comet.dx = fromLeft ? 0.22 : -0.22;
        comet.dy = 0.09 + ((index % 3) * 0.03);
        comet.startTime = time;
        comet.duration = 0.38;
        comet.color = (index % 3 === 0) ? COLOR.cyan : ((index % 3 === 1) ? COLOR.gold : COLOR.magenta);
    }

    spawnBurst(index, strength, tension, state, time, beatLevel = 2) {
        if (!this.acceptsBeat(index, state)) return;
        const burst = this.bursts[this.burstCursor];
        this.burstCursor = (this.burstCursor + 1) % MAX_FIREWORK_BURSTS;

        const fromLeft = (index & 1) === 0;
        const isFinale = beatLevel === 3 || state === 'climax';
        burst.active = true;
        burst.seed = index * 53 + 7;
        burst.x = fromLeft ? 0.1 + 0.22 * hash(burst.seed) : 0.9 - 0.22 * hash(burst.seed);
        burst.y = 0.14 + 0.24 * hash(burst.seed + 1);
        burst.startTime = time;
        burst.strength = strength;
        burst.radiusFactor = 0.1 + strength * 0.13 + tension * 0.055;
        burst.particleCount = 20 + Math.round(strength * 50);
        burst.pattern = isFinale ? [CROWN, WILLOW, HOOP, PEONY][index & 3] : [PEONY, PALM, HOOP][index % 3];
        burst.duration = (burst.pattern === WILLOW ? 1.9 : 1.25) + tension * 0.4;
        burst.fire = burst.pattern === WILLOW ? 0 : (index * 5 + (index >> 3)) % FIRES.length;
        burst.color = FIRES[burst.fire].rim;
        if (strength >= 0.5 || tension >= 0.58) this.startleBat(index, strength, time);
    }

    startleBat(index, strength, time) {
        const bat = this.bats[this.batCursor];
        this.batCursor = (this.batCursor + 1) % this.bats.length;
        bat.active = true;
        bat.startTime = time;
        bat.duration = 2.1 + ((index * 7) % 3) * 0.45;
        const spawnLeft = (index & 1) === 0;
        bat.startX = spawnLeft ? 0.28 : 0.72;
        bat.startY = 0.38 + ((index % 3) * 0.04);
        bat.targetX = spawnLeft ? -0.08 : 1.08;
        bat.targetY = 0.09 + ((index * 5) % 5) * 0.05;
        bat.flapSpeed = 10 + Math.round(strength * 6);
    }

    drawFireworks(width, height, horizon, time) {
        const minimum = Math.min(width, height);
        for (const burst of this.bursts) {
            const age = time - burst.startTime;
            burst.active = burst.active && age >= 0 && age < burst.duration;
            if (!burst.active) continue;
            const flight = {
                burst, age, minimum, width, horizon,
                share: age / burst.duration,
                x: burst.x * width,
                y: burst.y * height,
                radius: Math.max(2, minimum * burst.radiusFactor)
            };
            this.lightSky(flight);
            this.drawRocket(flight);
            for (let spark = 0; spark < burst.particleCount; spark++) this.drawSpark(flight, spark);
        }
        this.drawFountains(width, horizon, time);
    }

    // Schein der Explosion am Himmel, in Blöcken von 2 × 2 Pixeln
    lightSky({ burst, share, x, y, radius, width, horizon }) {
        const { cells } = this.field;
        const strength = 0.42 * (1 - share) ** 3 * (0.4 + 0.6 * burst.strength);
        if (strength < 0.03) return;
        const glows = this.glows[burst.fire];
        const reach = radius * 2;
        const bright = strength * GLOWS / (reach * reach);
        const firstRow = Math.max(0, Math.floor((y - reach) / 2) * 2);
        const lastRow = Math.min(horizon - 1, y + reach);
        for (let top = firstRow; top < lastRow; top += 2) {
            const dy = top - y;
            const half = Math.sqrt(Math.max(0, reach * reach - dy * dy));
            const last = Math.min(width - 1, x + half);
            for (let left = Math.max(0, Math.floor((x - half) / 2) * 2); left < last; left += 2) {
                const near = Math.max(0, reach - Math.sqrt((left - x) ** 2 + dy * dy));
                const level = dither(near * near * bright, left >> 1, top >> 1);
                if (level === 0) continue;
                const table = glows[level].mirror.tint(glows[level].light);
                const at = top * width + left;
                cells[at] = table[cells[at]];
                cells[at + 1] = table[cells[at + 1]];
                cells[at + width] = table[cells[at + width]];
                cells[at + width + 1] = table[cells[at + width + 1]];
            }
        }
    }

    // Die Spur der Rakete steht noch kurz am Himmel, wenn sie mit dem Beat zerplatzt.
    drawRocket({ burst, age, x, y, horizon }) {
        if (age > 0.35) return;
        const { colors } = FIRES[burst.fire];
        const from = horizon * 0.95;
        for (let line = Math.ceil(y); line < from; line++) {
            const far = (line - y) / (from - y);
            const level = (1 - far) * (1 - age / 0.35) * 8;
            if (level < 1.2 || hash(line * 7 + burst.seed) > 0.7) continue;
            this.plotSpark(x + Math.sin(far * 9 + burst.seed) * 2 * far + far * far * 12 * (burst.x < 0.5 ? 1 : -1), line, colors[Math.floor(level)], 1);
        }
    }

    // Ein Funke mit Schweif: sein Ort folgt allein aus dem Alter.
    drawSpark(flight, spark) {
        const { burst, age, share, minimum } = flight;
        const { pattern, seed, particleCount } = burst;
        const isSecond = pattern === CROWN && (spark & 1) === 1;
        const { colors } = FIRES[isSecond ? (burst.fire + 1) % FIRES.length : burst.fire];
        const tail = pattern === WILLOW ? 11 : (pattern === PALM ? 9 : 5);
        const isBig = pattern === PALM || burst.strength > 0.6;
        const light = (1 - share ** 2.2) * (FIRE_STEPS - 0.5);
        const twinkle = share > 0.62 ? hash(spark * 31 + Math.floor(age * 25) + seed) * 6 : 0;
        for (let step = tail; step >= 0; step--) {
            const then = age - step * (pattern === WILLOW ? 0.04 : 0.026);
            if (then < 0) continue;
            const level = Math.floor(light - step * (8 / tail) - twinkle);
            if (level < 1) continue;
            const [x, y] = this.sparkPlace(flight, spark, then, particleCount, minimum, isSecond);
            this.plotSpark(x, y, colors[Math.min(FIRE_STEPS - 1, level)], step === 0 && isBig && share < 0.6 ? 2 : 1);
        }
    }

    sparkPlace({ burst: { pattern, seed, duration }, x, y, radius }, spark, age, count, minimum, isSecond) {
        const spread = 1 - Math.exp(-age / duration * (pattern === WILLOW ? 3.4 : 5));
        let fall = age * age * minimum * (pattern === WILLOW ? 0.075 : 0.045);
        let across;
        let down;
        if (pattern === HOOP) {                       // gekippter Ring, der zweite steht quer dazu
            const angle = spark / count * 4 * Math.PI;
            const tilt = seed + (spark & 1 ? 1.4 : 0);
            across = Math.cos(angle) * Math.cos(tilt) - Math.sin(angle) * Math.sin(tilt) * 0.35;
            down = Math.cos(angle) * Math.sin(tilt) + Math.sin(angle) * Math.cos(tilt) * 0.35;
        } else if (pattern === PALM) {                // wenige dicke Arme
            const arm = spark % 9;
            const angle = arm / 9 * 2 * Math.PI + seed;
            const reach = 0.72 + 0.4 * hash(arm + seed) - Math.floor(spark / 9) * 0.09;
            across = Math.cos(angle) * reach;
            down = Math.sin(angle) * reach - 0.15;
            fall *= 1.7;
        } else {                                      // Kugelschale, gleichmäßig verteilt
            const height = 1 - (spark + 0.5) / count * 2;
            const ring = Math.sqrt(1 - height * height);
            const angle = spark * 2.39996 + seed;
            const reach = (isSecond ? 0.55 : 1) * (0.92 + 0.16 * hash(spark + seed));
            across = Math.cos(angle) * ring * reach;
            down = height * reach;
        }
        return [x + across * radius * spread, y + down * radius * spread + fall];
    }

    plotSpark(x, y, color, size) {
        const { cells, columns } = this.field;
        const left = Math.round(x);
        const top = Math.round(y);
        for (let line = Math.max(0, top); line < Math.min(this.skyRows, top + size); line++) {
            for (let column = Math.max(0, left); column < Math.min(columns, left + size); column++) cells[line * columns + column] = color;
        }
    }

    // Goldregen von den Zinnen
    drawFountains(width, horizon, time) {
        for (const fountain of this.fountains) {
            const age = time - fountain.startTime;
            fountain.active = fountain.active && age >= 0 && age < fountain.duration;
            if (!fountain.active) continue;
            const { colors } = FIRES[fountain.level === 1 ? 0 : fountain.level];
            const x = FOUNTAIN_X_OFFSETS[fountain.slot] * width;
            const force = horizon * (0.28 + fountain.level * 0.09);
            for (let spark = 0; spark < 14 + fountain.level * 6; spark++) {
                const born = hash(spark + fountain.slot * 40) * fountain.duration * 0.6;
                const life = age - born;
                if (life < 0) continue;
                const side = (hash(spark * 3 + 1) - 0.5) * width * 0.1;
                const lift = life * force * (1 + 0.5 * hash(spark * 5)) - life * life * force * 2.4;
                const level = Math.floor((1 - life / (fountain.duration * 0.9)) * FIRE_STEPS);
                if (level > 0) this.plotSpark(x + side * life * 2.2, horizon * 0.62 - lift, colors[Math.min(FIRE_STEPS - 1, level)], 1);
            }
        }
    }

    // =========================================================================
    // PIXEL-ACCURATE GOTHIC ARCHITECTURE HELPERS (Clean 1px Contours, Zero Seams)
    // =========================================================================

    drawConicalRoof(centerX, baseY, baseHalfW, roofH, px, leftRimCol, rightContourCol, hasDormer) {
        if (roofH < 2 || baseHalfW < 2) {
            this.rect(centerX - 1, baseY - 2, 2, 2, leftRimCol);
            return baseY - 2;
        }

        const topY = baseY - roofH;
        const litSlate = lightningEnvelope(this.lightningTimer) > 0.35 ? COLOR.cyan : COLOR.blue;        const midSlate = COLOR.copperBlue;
        const darkSlate = COLOR.castle;
        const deepShadow = COLOR.black;

        for (let dy = 0; dy <= roofH; dy += px) {
            const t = dy / roofH;
            const profile = t < 0.78
                ? Math.pow(t / 0.78, 0.96) * 0.80
                : 0.80 + Math.pow((t - 0.78) / 0.22, 1.35) * 0.20;

            const hw = Math.round(baseHalfW * profile);
            const rowY = topY + dy;
            const leftX = centerX - hw;
            const totalW = hw * 2 + px;

            if (totalW <= px * 2) {
                this.rect(centerX, rowY, px, px, COLOR.silver);
                continue;
            }

            const c0 = leftX;
            const c1 = leftX + px;
            const c2 = leftX + Math.max(px * 2, Math.floor(totalW * 0.30));
            const c3 = leftX + Math.max(px * 3, Math.floor(totalW * 0.56));
            const c4 = leftX + Math.max(px * 4, totalW - px * 2);
            const c5 = leftX + totalW - px;
            const cEnd = leftX + totalW;

            const isShingleLine = (Math.floor(dy / (px * 4)) & 1) === 0 && (dy % (px * 4) < px);

            this.rect(c0, rowY, c1 - c0, px, leftRimCol);
            if (c2 > c1) this.rect(c1, rowY, c2 - c1, px, litSlate);
            if (c3 > c2) this.rect(c2, rowY, c3 - c2, px, isShingleLine ? COLOR.indigo : midSlate);
            if (c4 > c3) this.rect(c3, rowY, c4 - c3, px, darkSlate);
            if (c5 > c4) this.rect(c4, rowY, c5 - c4, px, deepShadow);
            if (cEnd > c5) this.rect(c5, rowY, cEnd - c5, px, rightContourCol);
        }

        this.rect(centerX - baseHalfW, baseY, baseHalfW * 2 + px, px, COLOR.stoneLight);
        this.rect(centerX - baseHalfW + px, baseY + px, Math.max(px, baseHalfW * 2 - px), px * 2, COLOR.black);

        if (hasDormer && baseHalfW >= px * 7 && roofH >= px * 12) {
            const dormCx = centerX - Math.floor(baseHalfW * 0.25);
            const dormBaseY = topY + Math.floor(roofH * 0.72);
            const dormW = Math.max(3, px * 3);
            const dormH = Math.max(4, px * 5);
            this.rect(dormCx - Math.floor(dormW * 0.5) - px, dormBaseY - dormH, dormW + px * 2, dormH, COLOR.black);
            this.rect(dormCx - Math.floor(dormW * 0.5), dormBaseY - dormH, dormW, dormH, COLOR.stoneLight);
            this.rect(dormCx - px, dormBaseY - dormH - px, px * 2, px, COLOR.silver);
            this.rect(dormCx, dormBaseY - dormH + px * 2, px, Math.max(2, dormH - px * 2), COLOR.gold);
        }

        const finialH = Math.max(4, Math.floor(roofH * 0.24));
        const apexY = topY - finialH;
        this.rect(centerX, apexY, px, finialH, COLOR.silver);
        this.rect(centerX - px, apexY + Math.floor(finialH * 0.45), px * 3, px, COLOR.gold);
        return apexY;
    }

    drawPixelTower(castleX, castleY, castleWidth, castleHeight, tx, ty, tw, th, roofH, merlonCount, leftRim, rightRim, rightSkyContour, hasDormer = false) {
        const px = Math.max(1, Math.floor(Math.min(castleWidth, castleHeight) / 260));
        const x0 = Math.floor(castleX + tx * castleWidth);
        const xEnd = Math.floor(castleX + (tx + tw) * castleWidth);
        const totalW = Math.max(4, xEnd - x0);
        const yTop = Math.floor(castleY + ty * castleHeight);
        const yBot = Math.floor(castleY + (ty + th) * castleHeight);
        const totalH = Math.max(4, yBot - yTop);
        const centerX = x0 + Math.floor(totalW * 0.5);

        const s1 = x0 + Math.max(px, Math.floor(totalW * 0.08));
        const s2 = x0 + Math.floor(totalW * 0.32);
        const s3 = x0 + Math.floor(totalW * 0.62);
        const s4 = x0 + Math.floor(totalW * 0.86);
        const s5 = xEnd - px;

        this.rect(x0, yTop, s1 - x0, totalH, leftRim);
        this.rect(s1, yTop, s2 - s1, totalH, COLOR.stoneLight);
        this.rect(s2, yTop, s3 - s2, totalH, COLOR.stone);
        this.rect(s3, yTop, s4 - s3, totalH, COLOR.castle);
        this.rect(s4, yTop, Math.max(0, s5 - s4), totalH, rightRim);
        this.rect(s5, yTop, px, totalH, rightSkyContour);

        const coursePx = Math.max(6, Math.floor(castleHeight * 0.052));
        for (let cy = yTop + coursePx; cy < yBot - px * 2; cy += coursePx) {
            this.rect(s1, cy, s4 - s1, 1, COLOR.castle);
            const staggerX = ((Math.floor((cy - yTop) / coursePx)) & 1) === 0 ? s1 + px * 2 : s2;
            this.rect(staggerX, cy - Math.floor(coursePx * 0.45), Math.max(2, Math.floor(totalW * 0.14)), px, COLOR.silver);
        }

        const overhangPx = Math.max(px, Math.floor(totalW * 0.07));
        const pLeft = x0 - overhangPx;
        const pWidth = totalW + overhangPx * 2;
        const collarH = Math.max(2, px * 2);

        this.rect(x0 - Math.floor(overhangPx * 0.5), yTop + collarH, totalW + overhangPx, collarH, COLOR.black);
        const corbels = Math.max(3, Math.floor(pWidth / (px * 4)));
        const corbelSpan = pWidth / corbels;
        for (let c = 0; c < corbels; c++) {
            const cx = Math.floor(pLeft + c * corbelSpan + px);
            const cCol = c < corbels * 0.45 ? COLOR.stoneLight : (c < corbels * 0.78 ? COLOR.stone : COLOR.castle);
            this.rect(cx, yTop + collarH, Math.max(1, Math.floor(corbelSpan * 0.45)), collarH, cCol);
        }

        this.rect(pLeft, yTop, Math.floor(pWidth * 0.36), collarH, leftRim);
        this.rect(pLeft + Math.floor(pWidth * 0.36), yTop, Math.floor(pWidth * 0.42), collarH, COLOR.stone);
        this.rect(pLeft + Math.floor(pWidth * 0.78), yTop, pWidth - Math.floor(pWidth * 0.78) - px, collarH, rightRim);
        this.rect(pLeft + pWidth - px, yTop, px, collarH, rightSkyContour);

        let apexY = yTop;

        if (roofH > 0 && merlonCount === 0) {
            const rHeightPx = Math.max(4, Math.floor(roofH * castleHeight));
            const rHalfW = Math.floor(pWidth * 0.5) + px;
            apexY = this.drawConicalRoof(centerX, yTop, rHalfW, rHeightPx, px, leftRim, rightSkyContour, hasDormer);
        } else if (roofH > 0 && merlonCount > 0) {
            const rHeightPx = Math.max(4, Math.floor(roofH * castleHeight));
            const rHalfW = Math.max(2, Math.floor(totalW * 0.43));
            apexY = this.drawConicalRoof(centerX, yTop - px, rHalfW, rHeightPx, px, leftRim, rightSkyContour, hasDormer);
        }

        if (merlonCount > 0) {
            const mHeight = Math.max(3, Math.floor(castleHeight * 0.024));
            const mSpan = pWidth / merlonCount;
            const mWidth = Math.max(2, Math.floor(mSpan * 0.60));
            for (let m = 0; m < merlonCount; m++) {
                const mx = Math.floor(pLeft + m * mSpan + (mSpan - mWidth) * 0.5);
                const my = yTop - mHeight;
                const faceCol = m < merlonCount * 0.45 ? COLOR.stoneLight : (m < merlonCount * 0.78 ? COLOR.stone : COLOR.castle);
                this.rect(mx, my, mWidth, mHeight, faceCol);
                this.rect(mx, my, px, mHeight, leftRim);
                this.rect(mx + mWidth - px, my, px, mHeight, COLOR.black);
                this.rect(mx, my, mWidth, 1, COLOR.silver);
            }
            if (roofH <= 0) apexY = yTop - mHeight;
        }

        return apexY;
    }

    drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, wx, wy, ww, wh, outerGlow, coreGlow) {
        const px = Math.max(1, Math.floor(Math.min(castleWidth, castleHeight) / 280));
        const cx = Math.floor(castleX + (wx + ww * 0.5) * castleWidth);
        const halfW = Math.max(1, Math.floor(ww * castleWidth * 0.5));
        const topY = Math.floor(castleY + wy * castleHeight);
        const winH = Math.max(3, Math.floor(wh * castleHeight));

        this.rect(cx - halfW - px, topY, (halfW + px) * 2, winH + px, COLOR.black);
        this.rect(cx - halfW - px, topY + winH, (halfW + px) * 2 + 1, px, COLOR.stoneLight);
        this.rect(cx + halfW, topY + px * 2, px, Math.max(1, winH - px * 2), COLOR.stone);

        if (halfW >= 2) {
            this.rect(cx - 1, topY - px * 2, 2, px, outerGlow);
            this.rect(cx - halfW + 1, topY - px, Math.max(2, (halfW - 1) * 2), px, outerGlow);
        } else {
            this.rect(cx, topY - px, 1, px, outerGlow);
        }

        this.rect(cx - halfW, topY, halfW * 2, winH, outerGlow);
        if (halfW >= 2 && winH >= 5) {
            this.rect(cx - halfW + 1, topY + px, Math.max(1, (halfW - 1) * 2), Math.max(2, winH - px * 2), coreGlow);
            this.rect(cx - halfW, topY + Math.floor(winH * 0.45), halfW * 2, 1, COLOR.castle);
        }
    }

    drawRoseWindow(castleX, castleY, castleWidth, castleHeight, cxNorm, cyNorm, outerColor, coreColor) {
        const unit = Math.max(1, Math.floor(Math.min(castleWidth, castleHeight) / 210));
        const cx = Math.floor(castleX + cxNorm * castleWidth);
        const cy = Math.floor(castleY + cyNorm * castleHeight);

        for (let r = 0; r < ROSE_CHORDS.length; r++) {
            const dy = r - 4;
            const hw = ROSE_CHORDS[r];
            const rowY = cy + dy * unit;
            this.rect(cx - (hw + 1) * unit, rowY, (hw * 2 + 3) * unit, unit, COLOR.black);
            this.rect(cx - hw * unit, rowY, (hw * 2 + 1) * unit, unit, outerColor);
            if (Math.abs(dy) <= 1) {
                this.rect(cx - unit, rowY, unit * 3, unit, coreColor);
            }
        }
        this.rect(cx, cy - 4 * unit, unit, 9 * unit, COLOR.castle);
        this.rect(cx - 4 * unit, cy, 9 * unit, unit, COLOR.castle);
        this.rect(cx, cy, unit, unit, COLOR.white);
    }

    drawCastle(width, height, baseline, castleX, castleY, castleWidth, castleHeight, time, tension, beatPulse) {
        const px = Math.max(1, Math.floor(Math.min(castleWidth, castleHeight) / 260));
        const flashEnv = lightningEnvelope(this.lightningTimer);

        // 0. Distant Misty Mountain Range BEHIND the castle
        const mtnStep = Math.max(2, Math.ceil(width / 240));
        for (let x = 0; x < width; x += mtnStep) {
            const nx = x / Math.max(1, width);
            const farWave = Math.sin(nx * Math.PI * 3.2 + 0.4) * height * 0.055
                + Math.cos(nx * Math.PI * 7.5 + 1.1) * height * 0.022;
            const farSlope = Math.cos(nx * Math.PI * 3.2 + 0.4);
            const farY = Math.floor(baseline - height * 0.11 + farWave);
            const mtnCol = farSlope > 0.1 ? COLOR.midHill : COLOR.farHill;
            const ridgeCol = flashEnv > 0.70
            ? COLOR.white
            : (flashEnv > 0.35 ? COLOR.silver : (farSlope > 0 ? COLOR.stone : COLOR.castle));            this.rect(x, farY, mtnStep, baseline - farY + 4, mtnCol);
            this.rect(x, farY, mtnStep, 2, ridgeCol);
        }

        const leftRim = flashEnv > 0.45
            ? COLOR.white
            : (flashEnv > 0.22 ? COLOR.silver : (this.leftGlow > 0.20 ? this.leftGlowColor : COLOR.silver));
        const rightRim = flashEnv > 0.45
            ? COLOR.stoneLight
            : (this.rightGlow > 0.20 ? this.rightGlowColor : COLOR.farHill);
        const rightSkyContour = flashEnv > 0.55
            ? COLOR.white
            : (flashEnv > 0.25 ? COLOR.cyan : (this.rightGlow > 0.18 ? this.rightGlowColor : COLOR.stone));
            
        // 1. Sculpted Craggy Cliff Promontory
        const cliffStep = Math.max(2, Math.floor(castleWidth / 90));
        const cliffLeft = Math.floor(castleX + castleWidth * 0.07);
        const cliffRight = Math.floor(castleX + castleWidth * 0.92);
        const cliffBottom = baseline + Math.floor(height * 0.02);

        for (let rx = cliffLeft; rx < cliffRight; rx += cliffStep) {
            const cnx = (rx - castleX) / Math.max(1, castleWidth);
            const eastPeak = Math.exp(-Math.pow((cnx - 0.62) / 0.18, 2)) * 0.08;
            const westPeak = Math.exp(-Math.pow((cnx - 0.22) / 0.12, 2)) * 0.05;
            const gorgeDip = Math.exp(-Math.pow((cnx - 0.33) / 0.05, 2)) * 0.06;
            const cragJagged = Math.sin(cnx * 52) * 0.010 + Math.cos(cnx * 27) * 0.008;

            const topNormY = 0.77 - eastPeak - westPeak + gorgeDip + cragJagged;
            const cragTopY = Math.floor(castleY + topNormY * castleHeight);
            const cragH = Math.max(2, cliffBottom - cragTopY);

            const localSlope = Math.cos(cnx * 52);
            const rockCol = localSlope > 0.25 ? COLOR.stoneLight : (localSlope > -0.2 ? COLOR.stone : COLOR.castle);
            this.rect(rx, cragTopY, cliffStep, cragH, COLOR.black);
            this.rect(rx, cragTopY, cliffStep, Math.floor(cragH * 0.78), rockCol);
            if (localSlope > 0) {
                this.rect(rx, cragTopY, cliffStep, px * 2, leftRim);
            }
            const strataY = cragTopY + Math.floor(((cnx * 180) % 1) * cragH * 0.55) + px * 4;
            if (strataY < cliffBottom - 4) {
                this.rect(rx, strataY, cliffStep, px, COLOR.castle);
            }
        }

        // 2. High Gothic Stone Viaduct Arch spanning the mountain gorge
        const viaLeft = Math.floor(castleX + 0.265 * castleWidth);
        const viaW = Math.floor(0.115 * castleWidth);
        const viaTop = Math.floor(castleY + 0.50 * castleHeight);
        const viaH = Math.floor(0.24 * castleHeight);
        this.rect(viaLeft, viaTop, viaW, viaH, COLOR.stone);
        this.rect(viaLeft, viaTop, viaW, px * 2, leftRim);
        const chasmCx = viaLeft + Math.floor(viaW * 0.5);
        const chasmHalfW = Math.max(2, Math.floor(viaW * 0.32));
        for (let ay = 0; ay < viaH - px * 5; ay += px) {
            const archT = ay / Math.max(1, viaH * 0.35);
            const curHW = archT < 1 ? Math.max(1, Math.floor(chasmHalfW * Math.sin(archT * Math.PI * 0.5))) : chasmHalfW;
            this.rect(chasmCx - curHW, viaTop + px * 5 + ay, curHW * 2, px, COLOR.indigo);
        }

        // 3. Western Bastion & Tall Western Wizard Watchtower
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.105, 0.54, 0.075, 0.23, 0, 3, leftRim, rightRim, rightSkyContour, false
        );
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.175, 0.35, 0.105, 0.39, 0.16, 0, leftRim, rightRim, rightSkyContour, true
        );

        // 4. Central Great Hall / Palas with Scanline-Crisp Pitched Slate Roof
        const hallX = Math.floor(castleX + 0.365 * castleWidth);
        const hallW = Math.floor(0.205 * castleWidth);
        const hallY = Math.floor(castleY + 0.38 * castleHeight);
        const hallH = Math.floor(0.36 * castleHeight);
        const hallRoofH = Math.floor(0.105 * castleHeight);

        this.rect(hallX, hallY, hallW, hallH, COLOR.stone);
        this.rect(hallX, hallY, Math.floor(hallW * 0.26), hallH, COLOR.stoneLight);
        this.rect(hallX + Math.floor(hallW * 0.76), hallY, hallW - Math.floor(hallW * 0.76), hallH, COLOR.castle);

        for (let ry = 0; ry <= hallRoofH; ry += px) {
            const rt = ry / Math.max(1, hallRoofH);
            const inset = Math.floor((1 - rt) * hallW * 0.14);
            const rx = hallX + inset;
            const rw = Math.max(4, hallW - inset);
            const rowY = hallY - hallRoofH + ry;
            const slateCol = ((Math.floor(ry / (px * 3)) & 1) === 0) ? COLOR.copperBlue : COLOR.blue;
            this.rect(rx, rowY, rw, px, slateCol);
            this.rect(rx, rowY, px * 2, px, leftRim);
            this.rect(rx + Math.floor(rw * 0.72), rowY, rw - Math.floor(rw * 0.72), px, COLOR.castle);
        }
        this.rect(hallX + Math.floor(hallW * 0.14), hallY - hallRoofH - px, Math.floor(hallW * 0.86), px, COLOR.silver);
        this.rect(hallX, hallY, hallW, px * 2, COLOR.black);

        // 5. Soaring Grand Donjon / Keep on the Right Golden Ratio Axis
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.545, 0.22, 0.18, 0.51, 0, 6, leftRim, rightRim, rightSkyContour, false
        );
        const highestApexY = this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.580, 0.11, 0.11, 0.11, 0.13, 0, leftRim, rightRim, rightSkyContour, true
        );
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.520, 0.27, 0.048, 0.18, 0.075, 0, leftRim, rightRim, rightSkyContour, false
        );

        // Swallowtail Royal Pennant Flag attached cleanly to the finial mast apex
        const mastX = Math.floor(castleX + (0.580 + 0.055) * castleWidth) + px;
        const flagLen = Math.max(6, Math.floor(castleWidth * 0.052));
        const flagCol = tension > 0.68 ? COLOR.red : (this.currentBeatLevel === 3 ? COLOR.gold : COLOR.cyan);
        for (let fx = 0; fx < flagLen; fx += px) {
            const ft = fx / flagLen;
            const waveY = Math.round(Math.sin(ft * Math.PI * 2.2 - time * (7 + tension * 9)) * px * 1.6 * ft);
            const fh = Math.max(px, Math.round((1 - ft * 0.55) * px * 3));
            const fCol = ft > 0.62 ? COLOR.gold : flagCol;
            this.rect(mastX + fx, highestApexY + px + waveY, px, fh, fCol);
        }

        // 6. Eastern Flanking Watchtower & Outer Cliff Bastion
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.720, 0.39, 0.105, 0.35, 0.14, 0, leftRim, rightRim, rightSkyContour, true
        );
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.815, 0.54, 0.075, 0.23, 0, 3, leftRim, rightRim, rightSkyContour, false
        );

        // 7. Gothic Rose Mandala, Pointed Lancets & Barbican Gatehouse
        const roseOuter = beatPulse > 0.45
            ? (tension > 0.65 ? COLOR.gold : COLOR.cyan)
            : (tension > 0.65 ? COLOR.magenta : COLOR.blue);
        const roseCore = this.heavyPulse > 0.35
            ? COLOR.white
            : (this.medPulse > 0.3 ? COLOR.gold : COLOR.cyan);

        this.drawRoseWindow(castleX, castleY, castleWidth, castleHeight, 0.635, 0.285, roseOuter, roseCore);
        this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.585, 0.365, 0.018, 0.085, roseOuter, roseCore);
        this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.626, 0.355, 0.020, 0.095, roseOuter, roseCore);
        this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.668, 0.365, 0.018, 0.085, roseOuter, roseCore);

        for (let w = 0; w < 4; w++) {
            const wx = 0.390 + w * 0.036;
            const flicker = Math.sin(time * 8 + w * 1.7) > 0.05;
            const wOuter = flicker ? COLOR.orange : COLOR.rust;
            const wCore = beatPulse > 0.5 ? COLOR.white : (flicker ? COLOR.gold : COLOR.orange);
            this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, wx, 0.435, 0.016, 0.065, wOuter, wCore);
        }

        for (let tier = 0; tier < 3; tier++) {
            const wy = 0.41 + tier * 0.095;
            const flicker = Math.sin(time * 9 + tier * 2.3) > 0.1;
            const wOuter = flicker ? COLOR.orange : COLOR.rust;
            const wCore = beatPulse > 0.5 ? COLOR.white : COLOR.gold;
            this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.218, wy, 0.016, 0.052, wOuter, wCore);
            this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.763, wy + 0.035, 0.016, 0.052, wOuter, wCore);
        }
        this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.135, 0.59, 0.012, 0.045, COLOR.rust, COLOR.gold);
        this.drawSlenderWindow(castleX, castleY, castleWidth, castleHeight, 0.845, 0.59, 0.012, 0.045, COLOR.rust, COLOR.gold);

        // Foreground Twin-Drum Gatehouse Barbican
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.392, 0.56, 0.062, 0.21, 0, 3, leftRim, rightRim, rightSkyContour, false
        );
        this.drawPixelTower(
            castleX, castleY, castleWidth, castleHeight,
            0.506, 0.56, 0.062, 0.21, 0, 3, leftRim, rightRim, rightSkyContour, false
        );
        this.scaledRect(castleX, castleY, castleWidth, castleHeight, 0.448, 0.57, 0.064, 0.20, COLOR.stone);
        this.scaledRect(castleX, castleY, castleWidth, castleHeight, 0.448, 0.56, 0.064, 0.012, leftRim);

        const gateCx = Math.floor(castleX + 0.480 * castleWidth);
        const gateHW = Math.max(3, Math.floor(0.024 * castleWidth));
        const gateTop = Math.floor(castleY + 0.645 * castleHeight);
        const gateH = Math.max(4, Math.floor(0.125 * castleHeight));
        this.rect(gateCx - gateHW - px, gateTop, (gateHW + px) * 2, gateH, COLOR.black);
        this.rect(gateCx - gateHW + px, gateTop - px * 2, (gateHW - px) * 2, px * 2, COLOR.black);
        this.rect(gateCx - gateHW + px, gateTop + px, (gateHW - px) * 2, gateH - px, COLOR.rust);
        this.rect(gateCx - Math.floor(gateHW * 0.6), gateTop + px * 2, Math.floor(gateHW * 1.2), gateH - px * 2, beatPulse > 0.4 ? COLOR.gold : COLOR.orange);
        this.rect(gateCx - Math.floor(gateHW * 0.4), gateTop + px, 1, gateH - px * 2, COLOR.castle);
        this.rect(gateCx + Math.floor(gateHW * 0.35), gateTop + px, 1, gateH - px * 2, COLOR.castle);
        this.rect(gateCx - gateHW + px, gateTop + Math.floor(gateH * 0.38), (gateHW - px) * 2, 1, COLOR.castle);

        const flameBoost = beatPulse * 0.015;
        const flameH = 0.020 + flameBoost + Math.sin(time * 13) * 0.004;
        const tipCol = this.heavyPulse > 0.35 ? COLOR.cyan : COLOR.white;
        const midFlameCol = beatPulse > 0.45 ? COLOR.gold : COLOR.orange;
        const beacons = [
            [0.140, 0.515],
            [0.420, 0.535],
            [0.534, 0.535],
            [0.850, 0.515]
        ];
        for (let b = 0; b < beacons.length; b++) {
            const [bx, by] = beacons[b];
            this.scaledRect(castleX, castleY, castleWidth, castleHeight, bx - 0.004, by - flameH * 0.45, 0.012, flameH * 0.45, COLOR.rust);
            this.scaledRect(castleX, castleY, castleWidth, castleHeight, bx - 0.002, by - flameH * 0.80, 0.008, flameH * 0.55, midFlameCol);
            this.scaledRect(castleX, castleY, castleWidth, castleHeight, bx, by - flameH, 0.004, flameH * 0.35, tipCol);
        }
    }

    drawHills(width, height, baseline, time) {
        const { cells } = this.field;
        const mirror = this.lake.tint(this.skies.colors[2]);
        const step = Math.max(1, Math.ceil(width / 360));
        const lakeTop = Math.floor(baseline - height * 0.005);
        const lakeBottom = Math.min(height, Math.floor(baseline + height * 0.145));

        // 1. Flanking Forested Valley Slopes
        for (let x = 0; x < width; x += step) {
            const nx = x / Math.max(1, width);
            const valleyMask = nx < 0.32
                ? Math.cos((nx / 0.32) * (Math.PI * 0.5))
                : (nx > 0.70 ? Math.sin(((nx - 0.70) / 0.30) * (Math.PI * 0.5)) : 0);

            const hillUndulation = Math.sin(nx * Math.PI * 5 + 1.2) * height * 0.018;
            const slopeY = Math.floor(baseline + height * 0.01 - valleyMask * height * 0.105 + hillUndulation);

            this.rect(x, slopeY, step, 3, COLOR.farHill);
            this.rect(x, slopeY + 3, step, lakeBottom + 4 - slopeY, COLOR.midHill); // darunter liegt das Ufer

            if (valleyMask > 0.08) {
                const treeWave = Math.abs(Math.sin(nx * 55) * Math.cos(nx * 23));
                const treeH = Math.max(2, Math.floor(height * (0.015 + treeWave * 0.032) * valleyMask));
                const treeTop = slopeY - treeH;
                this.rect(x, treeTop + 2, step, treeH, COLOR.black);
                this.rect(x, treeTop + 1, step, Math.max(1, Math.floor(treeH * 0.55)), COLOR.castle);
                if ((Math.floor(x / step) & 1) === 0) {
                    this.rect(x, treeTop, step, 2, COLOR.copperBlue);
                }
            }
        }

        // 2. Organic Winding Highland Loch / Mountain Lake
        if (lakeBottom > lakeTop + 2) {
            for (let wy = lakeTop; wy < lakeBottom; wy++) {
                const depth = (wy - lakeTop) / Math.max(1, lakeBottom - lakeTop);

                let leftShoreRatio = 0.10
                    - Math.sin(depth * Math.PI * 1.35) * 0.065
                    + Math.sin(depth * Math.PI * 3.8 + 0.6) * 0.045;
                let rightShoreRatio = 0.86
                    - depth * 0.07
                    - Math.sin(depth * Math.PI * 2.6 + 0.4) * 0.065
                    + Math.cos(depth * Math.PI * 4.2) * 0.030;

                if (depth > 0.82) {
                    const closeT = (depth - 0.82) / 0.18;
                    const curve = closeT * closeT;
                    leftShoreRatio += curve * 0.24;
                    rightShoreRatio -= curve * 0.26;
                }

                const lakeLeft = Math.floor(clamp(leftShoreRatio, 0.03, 0.45) * width);
                const lakeRight = Math.floor(clamp(rightShoreRatio, 0.52, 0.96) * width);
                const spanW = lakeRight - lakeLeft;
                if (spanW <= 4) continue;

                const bplShift = Math.floor(Math.sin(wy * 0.75 + time * 6.5) * (1.5 + depth * 3.0));

                // Der See liest das Bild über dem Ufer rückwärts, gestaucht und Zeile für Zeile verschoben.
                const ripple = Math.sin(wy * 1.7 - time * 5.2) * depth * 3;
                const source = clamp(Math.round(lakeTop - 2 - (wy - lakeTop) * 2.6 + ripple), 0, lakeTop - 1) * width;
                const row = wy * width;
                for (let x = lakeLeft + 2; x < lakeRight - 2; x++) {
                    cells[row + x] = mirror[cells[source + clamp(x + bplShift, 0, width - 1)]];
                }

                // Lichtwege von Mond, Raketen und Blitz reichen weiter, als der gestauchte Spiegel zeigt.
                const glitter = (middle, wide, color, light) => {
                    const half = wide * (0.35 + depth * 0.8) * (0.55 + 0.45 * Math.sin(wy * 1.3 + time * 4)) / 2;
                    const from = Math.max(lakeLeft + 3, Math.round(middle + bplShift * 1.3 - half));
                    const to = Math.min(lakeRight - 3, middle + bplShift * 1.3 + half);
                    for (let x = from; x < to; x++) cells[row + x] = mix(cells[row + x], color, light);
                };
                glitter(width * 0.2, width * 0.055, mix(0xdef, 0xf83, this.blood), 0.75);
                for (const burst of this.bursts) {
                    if (!burst.active) continue;
                    const share = (time - burst.startTime) / burst.duration;
                    glitter(burst.x * width, width * 0.13, FIRES[burst.fire].colors[6], clamp01((1 - share) ** 1.6) * 0.75);
                }
                const flash = lightningEnvelope(this.lightningTimer);
                if (flash > 0.28) glitter(this.lightningX * width, width * 0.07, 0xcef, flash * 0.7);

                // Organic Shoreline Banks & Water-Edge Ripples
                const bankW = Math.max(3, Math.floor(width * (0.022 + depth * 0.025)));
                this.rect(lakeLeft - bankW, wy, bankW, 1, (wy & 1) ? COLOR.stone : COLOR.castle);
                this.rect(lakeLeft, wy, Math.max(2, Math.floor(bankW * 0.35)), 1, COLOR.copperBlue);
                this.rect(lakeRight - Math.max(2, Math.floor(bankW * 0.35)), wy, Math.max(2, Math.floor(bankW * 0.35)), 1, COLOR.indigo);
                this.rect(lakeRight, wy, bankW, 1, (wy & 1) ? COLOR.castle : COLOR.black);
            }
        }

        // 3. Organic Tapered Pine-Clad Peninsulas jutting into the Loch
        const leftPenY = Math.floor(lakeTop + (lakeBottom - lakeTop) * 0.46);
        const leftPenW = Math.floor(width * 0.165);
        for (let x = 0; x < leftPenW; x += step) {
            const pt = 1 - x / Math.max(1, leftPenW);
            const penH = Math.max(1, Math.floor(height * 0.024 * Math.pow(pt, 0.75)));
            this.rect(x, leftPenY - penH, step, penH + 2, COLOR.black);
            this.rect(x, leftPenY - penH, step, 1, COLOR.stone);
            if (pt > 0.22 && (Math.floor(x / (step * 4)) & 1) === 0) {
                const pineH = Math.floor(height * 0.028 * pt);
                this.rect(x, leftPenY - penH - pineH, Math.max(1, step), pineH, COLOR.black);
                this.rect(x - 1, leftPenY - penH - Math.floor(pineH * 0.55), step + 2, Math.floor(pineH * 0.55), COLOR.castle);
            }
        }

        const rightPenY = Math.floor(lakeTop + (lakeBottom - lakeTop) * 0.35);
        const rightPenStart = Math.floor(width * 0.81);
        for (let x = rightPenStart; x < width; x += step) {
            const pt = (x - rightPenStart) / Math.max(1, width - rightPenStart);
            const penH = Math.max(1, Math.floor(height * 0.026 * Math.pow(pt, 0.75)));
            this.rect(x, rightPenY - penH, step, penH + 2, COLOR.black);
            this.rect(x, rightPenY - penH, step, 1, COLOR.castle);
            if (pt > 0.20 && (Math.floor(x / (step * 4)) & 1) === 1) {
                const pineH = Math.floor(height * 0.026 * pt);
                this.rect(x, rightPenY - penH - pineH, Math.max(1, step), pineH, COLOR.black);
            }
        }

        // 4. Foreground Repoussoir Framing Slopes
        for (let x = 0; x < width; x += step) {
            const nx = x / Math.max(1, width);
            const leftBluff = nx < 0.36 ? Math.pow(1 - nx / 0.36, 1.5) * height * 0.12 : 0;
            const rightBluff = nx > 0.62 ? Math.pow((nx - 0.62) / 0.38, 1.4) * height * 0.14 : 0;
            const fgWave = Math.sin(nx * Math.PI * 6 + 0.8) * height * 0.008;
            const fgTopY = Math.floor(lakeBottom - leftBluff - rightBluff + fgWave);

            this.rect(x, fgTopY, step, height - fgTopY, COLOR.black);
            this.rect(x, fgTopY, step, 3, (nx < 0.45) ? COLOR.stone : COLOR.castle);
            this.rect(x, fgTopY + 3, step, Math.max(2, Math.floor((height - fgTopY) * 0.35)), COLOR.farHill);
        }

        // 5. Soft Drifting Highland Mist Wisps over the Loch
        for (let m = 0; m < 2; m++) {
            const mistSpeed = m === 0 ? 0.018 : -0.014;
            const mistY = Math.floor(lakeTop + (lakeBottom - lakeTop) * (0.22 + m * 0.35));
            const mistOffset = Math.floor(time * width * mistSpeed);
            for (let mx = Math.floor(width * 0.14); mx < Math.floor(width * 0.84); mx += 12) {
                const px = ((mx + mistOffset) % width + width) % width;
                if (px > width * 0.14 && px < width * 0.82) {
                    const wave = Math.sin(mx * 0.05 + time * 2.0 + m) * 2;
                    this.rect(px, Math.floor(mistY + wave), 7, 1, COLOR.copperBlue);
                }
            }
        }
    }

    drawPath(width, height, time, tension, beatPulse) {
        const startY = Math.floor(height * 0.72);
        const lakeEndY = Math.floor(height * 0.855);
        const maxWidth = Math.max(2, Math.floor(Math.min(width * 0.24, height * 0.20)));
        const rowStep = Math.max(1, Math.ceil(height / 240));

        // 1. Continuous Scanline-Sculpted Multi-Arch Stone Viaduct spanning the Loch
        if (lakeEndY > startY + 4) {
            const bridgeSpan = lakeEndY - startY;
            for (let wy = startY; wy < lakeEndY; wy += rowStep) {
                const bProg = (wy - startY) / Math.max(1, bridgeSpan);
                const depth = (wy - startY) / Math.max(1, height - startY);
                const sCurve = Math.sin(depth * Math.PI * 1.85 - 0.35) * maxWidth * 0.38;
                const roadW = Math.max(3, Math.floor(maxWidth * (0.18 + Math.pow(depth, 1.1) * 0.82)));
                const center = Math.floor(width * 0.48 + sCurve);

                // Stone viaduct substructure extending down beneath the right/outer curve into the lake
                const wallDrop = Math.max(3, Math.floor(height * 0.028 * Math.sin(bProg * Math.PI)));
                const wallLeft = Math.floor(center - roadW * 0.56);
                const wallW = Math.floor(roadW * 1.12);

                this.rect(wallLeft, wy, wallW, wallDrop, COLOR.stone);
                this.rect(wallLeft, wy, Math.max(1, Math.floor(wallW * 0.22)), wallDrop, COLOR.stoneLight);
                this.rect(wallLeft + Math.floor(wallW * 0.78), wy, Math.max(1, Math.floor(wallW * 0.22)), wallDrop, COLOR.castle);

                // Carve 4 crisp rounded arches out of the viaduct wall showing shimmering water underneath
                const archPhase = (bProg * 4) % 1;
                if (archPhase > 0.18 && archPhase < 0.82) {
                    const archNorm = (archPhase - 0.18) / 0.64;
                    const archOpenH = Math.floor(wallDrop * 0.72 * Math.sin(archNorm * Math.PI));
                    if (archOpenH >= 2) {
                        const openY = wy + wallDrop - archOpenH;
                        const openX = wallLeft + Math.floor(wallW * 0.24);
                        const openW = Math.max(2, Math.floor(wallW * 0.52));
                        this.rect(openX, openY, openW, archOpenH, COLOR.black);
                        this.rect(openX, openY + archOpenH - 1, openW, 1, COLOR.copperBlue);
                    }
                }
            }
        }

        // 2. Graceful S-Curve Cobblestone Causeway & Crenellated Parapet Curbs
        for (let y = Math.max(0, startY); y < height; y += rowStep) {
            const depth = (y - startY) / Math.max(1, height - startY);
            const sCurve = Math.sin(depth * Math.PI * 1.85 - 0.35) * maxWidth * 0.38;
            const pathWidth = Math.max(2, Math.floor(maxWidth * (0.18 + Math.pow(depth, 1.1) * 0.82)));
            const center = Math.floor(width * 0.48 + sCurve);
            const leftEdge = Math.floor(center - pathWidth / 2);
            const curbW = Math.max(1, Math.floor(pathWidth * 0.10));

            const courseIdx = Math.floor((y - startY) / (rowStep * 2));
            const isMerlon = (courseIdx & 1) === 0;
            this.rect(leftEdge - curbW, y, curbW, rowStep, isMerlon ? COLOR.silver : COLOR.stoneLight);
            this.rect(leftEdge + pathWidth, y, curbW, rowStep, isMerlon ? COLOR.stone : COLOR.castle);

            const baseStoneCol = isMerlon ? COLOR.stone : COLOR.castle;
            this.rect(leftEdge, y, pathWidth, rowStep, baseStoneCol);

            if (pathWidth >= 8) {
                const stones = 4;
                const stoneW = Math.floor(pathWidth / stones);
                const stagger = isMerlon ? 0 : Math.floor(stoneW * 0.45);
                for (let s = 0; s < stones; s++) {
                    const sx = leftEdge + s * stoneW + stagger;
                    if (sx + stoneW * 0.72 < leftEdge + pathWidth) {
                        const cobbleCol = s === 0 ? COLOR.stoneLight : (s === stones - 1 ? COLOR.midHill : COLOR.stone);
                        this.rect(sx, y, Math.max(1, Math.floor(stoneW * 0.70)), rowStep, cobbleCol);
                    }
                }
            }

            if (depth < 0.11) {
                const plankCol = isMerlon ? COLOR.rust : COLOR.blood;
                this.rect(leftEdge + 1, y, Math.max(1, pathWidth - 2), rowStep, plankCol);
            }
        }

        // 3. Wrought-Iron Bridge Lanterns & Cobblestone Torchlight Pools
        for (let t = 0; t < TORCH_DEPTHS.length; t++) {
            const depth = TORCH_DEPTHS[t];
            const y = Math.floor(startY + depth * (height - startY));
            const sCurve = Math.sin(depth * Math.PI * 1.85 - 0.35) * maxWidth * 0.38;
            const pathWidth = Math.max(2, Math.floor(maxWidth * (0.18 + Math.pow(depth, 1.1) * 0.82)));
            const center = Math.floor(width * 0.48 + sCurve);
            const primarySide = (t & 1) === 0 ? -1 : 1;

            const sides = tension > 0.55 ? 2 : 1;
            for (let s = 0; s < sides; s++) {
                const side = s === 0 ? primarySide : -primarySide;
                const torchX = Math.floor(center + side * (pathWidth / 2 + 2));
                const postH = Math.max(4, Math.floor(4 + depth * 5));

                const poolW = Math.max(2, Math.floor(3 + depth * 4 + beatPulse * 2));
                const poolX = side < 0 ? torchX + 2 : torchX - poolW - 1;
                this.rect(poolX, y, poolW, Math.max(1, rowStep), COLOR.rust);
                if (beatPulse > 0.35) {
                    this.rect(poolX + 1, y, Math.max(1, poolW - 2), 1, COLOR.orange);
                }

                this.rect(torchX, y - postH, 2, postH + 1, COLOR.black);
                this.rect(torchX - 1, y - postH - 1, 4, 1, COLOR.stoneLight);

                const flamePulse = beatPulse * 3.0 + this.heavyPulse * 2.0;
                const flameFlicker = Math.sin(time * 13 + t * 3.5 + s * 2) * 1.2;
                const flameH = Math.max(2, Math.floor(3 + depth * 2 + flamePulse + flameFlicker));
                const outerFlame = this.heavyPulse > 0.4 ? COLOR.magenta : COLOR.orange;
                const innerFlame = this.heavyPulse > 0.4
                    ? COLOR.cyan
                    : (beatPulse > 0.5 ? COLOR.white : COLOR.gold);

                this.rect(torchX - 1, y - postH - 1 - Math.floor(flameH * 0.7), 3, Math.max(1, Math.floor(flameH * 0.7)), outerFlame);
                this.rect(torchX, y - postH - 1 - flameH, 1, flameH, innerFlame);
            }
        }
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const time = pace.lastT;
        this.skyRows = Math.max(1, Math.floor(h * 0.74));
        if (field.fit(w, h)) {
            this.clouds = driftingClouds(this.skyRows);
            this.moon = moonPicture(Math.max(2, Math.min(w, h) * 0.083));
        }
        this.fade(state);
        if (pace.level > 0) this.hit(state, metrics, time);
        this.gatherGlow(time);

        const minimum = Math.min(w, h);
        const horizon = Math.floor(h * 0.72);
        const castleWidth = Math.max(1, Math.min(w * 0.92, minimum * 0.82));
        const castleHeight = Math.max(1, Math.min(h * 0.52, minimum * 0.86));
        const castleX = Math.floor((w - castleWidth) / 2);
        const castleY = Math.floor(horizon - castleHeight);
        this.drawSky(w, h, this.skyRows, time);
        this.drawLightning(w, h);
        this.drawBats(w, h, time);
        this.drawFireworks(w, h, horizon, time);
        this.drawCastle(w, h, horizon, castleX, castleY, castleWidth, castleHeight, time, pace.tension, this.beatPulse);
        this.drawHills(w, h, horizon, time);
        this.drawPath(w, h, time, pace.tension, this.beatPulse);

        if (pace.visibility < 1) {
            this.curtain.light = pace.visibility;
            this.curtain.material = -1;
            const dark = this.curtain.tint(0x000);
            for (let cell = 0; cell < field.cells.length; cell++) field.cells[cell] = dark[field.cells[cell]];
        }
        field.draw(ctx, w);
    }

    fade(state) {
        const { pace } = this;
        const { dt } = pace;
        this.beatPulse = Math.max(0, this.beatPulse - dt * 2.8);
        this.softPulse = Math.max(0, this.softPulse - dt * 3.4);
        this.medPulse = Math.max(0, this.medPulse - dt * 2.9);
        this.heavyPulse = Math.max(0, this.heavyPulse - dt * 2.4);
        this.lightningTimer = Math.max(0, this.lightningTimer - dt);
        this.lightningAge += dt;
        this.skies.follow(pace, NIGHT);
        this.blood += ((pace.tension > 0.72 && state !== 'afterglow' ? 1 : 0) - this.blood) * approach(0.8, dt);
    }

    hit(state, metrics, time) {
        const { pace } = this;
        const beat = pace.count;
        const strength = clamp01(metrics.beatStrength ?? [0, 0.2, 0.5, 0.9][pace.level]);
        const tension = Math.max(pace.tension, macroTension(state));
        this.currentBeatLevel = pace.level;
        this.beatPulse = Math.max(this.beatPulse, strength);
        this.softPulse = Math.max(this.softPulse, 0.6 + strength * 0.4);
        if (pace.level >= 2) this.medPulse = 0.85;
        if (pace.level === 3) this.heavyPulse = 1;
        this.spawnBurst(beat, strength, tension, state, time, pace.level);
        if (state === 'stopping') return;
        this.spawnFountain(beat, pace.level, tension, time);
        if (pace.level >= 2 || tension > 0.65) this.spawnComet(beat, time);
        if (state !== 'afterglow' && beat > 0 && beat % 16 === 0) this.skies.go((this.skies.next + 1) % NIGHT);
        if (pace.level === 3 && pace.tension >= 0.5 && this.lightningAge >= LIGHTNING_GAP) {
            this.lightningTimer = LIGHTNING_DURATION;
            this.lightningAge = 0;
            this.lightningX = 0.28 + 0.64 * hash(beat * 73 + 19);
            this.lightningSeed = beat;
        }
    }

    // Hellste Rakete links und rechts: In ihrer Farbe leuchten die Kanten der Burg.
    gatherGlow(time) {
        this.leftGlow = 0;
        this.rightGlow = 0;
        for (const burst of this.bursts) {
            if (!burst.active) continue;
            const glow = Math.max(0, 1 - (time - burst.startTime) / burst.duration * 2) * burst.strength;
            if (burst.x < 0.5 && glow > this.leftGlow) {
                this.leftGlow = glow;
                this.leftGlowColor = burst.color;
            } else if (burst.x >= 0.5 && glow > this.rightGlow) {
                this.rightGlow = glow;
                this.rightGlowColor = burst.color;
            }
        }
    }
}

// Mondscheibe mit Meeren, Kratern und Hof. 1 bis 12: Helligkeit der Kugel, über HALO: Stufe des Hofs
function moonPicture(radius) {
    const size = Math.ceil(radius * 6.4);
    const seas = noiseField(16, 16, 9);
    const craters = noiseField(32, 32, 17);
    const steps = Uint8Array.from({ length: size * size }, (_, cell) => {
        const x = cell % size;
        const y = Math.floor(cell / size);
        const dx = (x + 0.5 - size / 2) / radius;
        const dy = (y + 0.5 - size / 2) / radius;
        const distance = dx * dx + dy * dy;
        if (distance < 1) {
            const facing = Math.max(0, -0.5 * dx - 0.45 * dy + 0.75 * Math.sqrt(1 - distance));
            const sea = smoothstep(0.52, 0.68, seas(dx * 2.1 + 5, dy * 2.1 + 5)) * 2.6;
            const crater = smoothstep(0.7, 0.85, craters(dx * 6 + 12, dy * 6 + 12)) * 1.6;
            return 1 + Math.max(0, Math.min(MOON.length - 1, dither(1.6 + facing * 10 - sea - crater, x, y)));
        }
        const near = 1 - Math.sqrt(distance) / 3.2;
        const level = near > 0 ? dither(near * near * 7, x, y) : 0;
        return level > 0 ? HALO + Math.min(HALO_STEPS, level) : 0;
    });
    return { size, steps };
}

// Zwei Wolkenbänke: hoch und fern, tief und schneller
function driftingClouds(skyRows) {
    return [
        { top: Math.round(skyRows * 0.05), speed: 3, ...cloudBank(Math.max(1, Math.round(skyRows * 0.3)), { cells: 9, flat: 0.26, light: -1, cover: 0.47, seed: 51 }) },
        { top: Math.round(skyRows * 0.5), speed: 7, ...cloudBank(Math.max(1, Math.round(skyRows * 0.3)), { cells: 12, flat: 0.17, light: -1, cover: 0.44, seed: 71 }) }
    ];
}
