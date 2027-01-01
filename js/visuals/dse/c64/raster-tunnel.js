// === js/visuals/dse/c64/raster-tunnel.js ===
// Flug durch einen gewundenen Schacht, wie ihn C64-Demos aus Tabellen berechnen: vier gekachelte
// Wände in Multicolor, von unten beleuchtet, mit der Tiefe dunkler.
//
// Jeder Ring merkt sich, wie laut seine SID-Stimme beim Eintritt am fernen Ende war. Die Musik der
// letzten Sekunden fliegt einem so als Lichtmuster entgegen. Beats schicken helle Ringe hinterher.

import { BAYER, ColorField, LADDER, LadderWipe, Pace, approach, clamp01, lerp, smoothstep, voiceLevel } from './vic-kit.js';

const LADDERS = [LADDER.BLUE, LADDER.PURPLE, LADDER.GREEN, LADDER.FIRE];
const RINGS = 32;
const TILES = 5;                                  // Kacheln je Wand
const WALL_LIGHT = [0.42, 0.72, 1, 0.58];         // Decke, rechts, Boden, links
const TEXTURES = 4;
const PULSES = 6;
const PULSE_SPEED = 6;                            // Ringe je Sekunde, schneller als der Flug
const PULSE_GAP = 5;                              // Ringe
const PULSE_LIGHT = [0, 0.18, 0.3, 0.48];         // nach Beat-Stärke
const PULSE_FADE = 3.4;                           // kurz vor der Kamera verlöscht ein Ring wieder

// Verlauf des Schachts, in halben Schachtbreiten
const pathX = (z) => 3.2 * Math.sin(z * 0.113) + 1.6 * Math.sin(z * 0.271 + 1);
const pathY = (z) => 2.4 * Math.sin(z * 0.149 + 2) + 0.9 * Math.sin(z * 0.317);
const size = (depth) => 1 / (0.35 + 0.55 * depth);

export class C64RasterTunnel {
    constructor() {
        this.name = 'C64 Raster Tunnel';
        this.pace = new Pace();
        this.colors = new LadderWipe(LADDERS);
        this.field = new ColorField();

        this.flown = 0;                    // zurückgelegte Ringe
        this.farRing = null;
        this.ringLight = new Uint8Array(RINGS); // Stimmenpegel beim Eintritt, 0 bis 3
        this.bend = 0.4;
        this.turns = 0;                    // Drehung des Kachelmusters, in Kacheln
        this.turnSpeed = 0.5;
        this.turnDirection = 1;
        this.texture = 0;
        this.pulses = Array.from({ length: PULSES }, () => ({ isActive: false, depth: 0, light: 0 }));
        this.rings = Array.from({ length: RINGS + 2 }, () => new Float32Array(4));
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const isAfterglow = state === 'afterglow';
        const depth = Math.round(lerp(20, 30, smoothstep(0.2, 0.8, pace.tension)));

        this.colors.follow(pace, 0);
        if (pace.level > 0) this.hit(depth, isAfterglow);
        this.fly(depth, isAfterglow, metrics);
        this.projectRings(w, h, depth);
        this.paint(w, h, depth);
        this.field.draw(ctx, w);
    }

    hit(depth, isAfterglow) {
        const { pace, colors } = this;
        this.sendPulse(depth, PULSE_LIGHT[isAfterglow ? 1 : pace.level]);
        if (isAfterglow || pace.state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) {
            colors.go(colors.next + 1);
            this.turnDirection = -this.turnDirection;
        }
        if (pace.count % 8 === 0) this.texture = (this.texture + 1) % TEXTURES;
    }

    // Ein neuer Lichtring startet am fernen Ende. Folgt ein Beat zu dicht, wird nur der letzte Ring
    // heller, sonst flackerte der ganze Schacht.
    sendPulse(depth, light) {
        const start = depth * 0.7;
        const latest = this.pulses.find((pulse) => pulse.isActive && pulse.depth > start - PULSE_GAP);
        if (latest) {
            latest.light = Math.max(latest.light, light);
            return;
        }
        let slot = this.pulses[0];
        for (const pulse of this.pulses) {
            if (!pulse.isActive) {
                slot = pulse;
                break;
            }
            if (pulse.depth < slot.depth) slot = pulse;
        }
        slot.isActive = true;
        slot.depth = start;
        slot.light = light;
    }

    fly(depth, isAfterglow, metrics) {
        const { pace } = this;
        const speed = lerp(1.4, 2.9, pace.tension) * (isAfterglow ? 0.5 : 1) * (1 + 0.4 * pace.impulse);
        this.flown += speed * pace.dt;
        // Beats schieben die Drehung an, statt das Muster springen zu lassen.
        const turnSpeed = this.turnDirection * (0.3 + 0.7 * pace.tension + 1.2 * pace.impulse);
        this.turnSpeed += (turnSpeed - this.turnSpeed) * approach(0.15, pace.dt);
        this.turns += this.turnSpeed * pace.dt;
        this.bend += (lerp(0.3, 1, pace.tension) - this.bend) * approach(0.8, pace.dt);

        const farRing = Math.floor(this.flown + depth);
        if (this.farRing !== null && farRing > this.farRing) {
            for (let ring = this.farRing + 1; ring <= farRing; ring++) {
                this.ringLight[ring % RINGS] = Math.round(voiceLevel(metrics, ring % 3) * 3);
            }
        }
        this.farRing = farRing;

        for (const pulse of this.pulses) {
            if (!pulse.isActive) continue;
            pulse.depth -= (PULSE_SPEED + speed) * pace.dt;
            if (pulse.depth <= 0) pulse.isActive = false;
        }
    }

    // Kanten des Schachts je Ring: links, oben, rechts, unten. Die Kamera folgt der Bahn und blickt
    // halb in die Kurve hinein.
    projectRings(w, h, depth) {
        const { flown, bend, rings, pace } = this;
        const near = Math.floor(flown);
        const slopeX = (pathX(flown + 1) - pathX(flown)) * 0.55;
        const slopeY = (pathY(flown + 1) - pathY(flown)) * 0.55;
        const middleX = w * 0.5;
        const middleY = Math.floor(h * 0.55) - 1 - 0.03 * h * pace.impulse;
        for (let i = 0; i <= depth + 1; i++) {
            const distance = Math.max(0, near + i - flown);
            const scale = size(distance);
            const halfWidth = 0.5 * w * scale;
            const halfHeight = 0.5 * h * scale;
            const x = middleX + (pathX(flown + distance) - pathX(flown) - slopeX * distance) * bend * halfWidth;
            const y = middleY + (pathY(flown + distance) - pathY(flown) - slopeY * distance) * bend * halfHeight;
            rings[i][0] = (x - halfWidth) / 2;
            rings[i][1] = y - halfHeight;
            rings[i][2] = (x + halfWidth) / 2;
            rings[i][3] = y + halfHeight;
        }
    }

    // Von nah nach fern: Jeder Ring malt nur, was durch alle näheren hindurch zu sehen ist.
    paint(w, h, depth) {
        const { field, rings, pace } = this;
        field.fit(w, h);
        field.cells.fill(0);
        let left = 0;
        let top = 0;
        let right = field.columns;
        let bottom = field.rows + (field.rows & 1);
        // Beim Einblenden wächst das Licht vom fernen Ende zur Kamera.
        const firstVisible = (1 - pace.visibility) * depth * 0.75;
        for (let i = 0; i <= depth; i++) {
            const near = rings[i];
            const far = rings[i + 1];
            left = Math.max(left, Math.round(near[0]));
            top = Math.max(top, evenLine(near[1]));
            right = Math.min(right, Math.round(near[2]));
            bottom = Math.min(bottom, evenLine(near[3]));
            if (right <= left || bottom <= top) return;
            const ring = Math.floor(this.flown) + i;
            const distance = ring + 0.5 - this.flown;
            if (distance >= firstVisible) this.paintRing(near, far, left, top, right, bottom, ring, distance, depth);
        }
    }

    paintRing(near, far, left, top, right, bottom, ring, distance, depth) {
        const { cells, columns } = this.field;
        const { texture, turns } = this;
        const ladder = this.colors.at(1 - distance / depth);
        const steps = ladder.length - 1;
        const fog = 1 - smoothstep(0.3, 1, distance / depth);
        const light = (0.66 + this.ringLight[ring % RINGS] * 0.05) * fog;
        const flash = this.pulseLight(distance);
        const holeLeft = Math.round(far[0]);
        const holeTop = evenLine(far[1]);
        const holeRight = Math.round(far[2]);
        const holeBottom = evenLine(far[3]);
        const spanLeft = 1 / (far[0] - near[0]);
        const spanRight = 1 / (near[2] - far[2]);
        const spanTop = 1 / (far[1] - near[1]);
        const spanBottom = 1 / (near[3] - far[3]);

        // Gerechnet wird für zwei Zeilen zugleich, gerastert für jede einzeln.
        for (let y = top & ~1; y < bottom; y += 2) {
            const isBesideHole = y >= holeTop && y < holeBottom;
            const fromTop = spanTop > 0 ? (y + 1 - near[1]) * spanTop : 2;
            const fromBottom = spanBottom > 0 ? (near[3] - y - 1) * spanBottom : 2;
            const vertical = Math.min(fromTop, fromBottom);
            const row = y * columns;
            const pattern = (y & 3) * 4;
            const hasNext = y + 1 < this.field.rows;
            for (let x = left; x < right; x++) {
                if (isBesideHole && x >= holeLeft && x < holeRight) {
                    x = holeRight - 1;
                    continue;
                }
                const fromLeft = spanLeft > 0 ? (x + 0.5 - near[0]) * spanLeft : 2;
                const fromRight = spanRight > 0 ? (near[2] - x - 0.5) * spanRight : 2;
                let share = vertical;
                let wall = fromTop < fromBottom ? 0 : 2;
                if (fromLeft < share) {
                    share = fromLeft;
                    wall = 3;
                }
                if (fromRight < share) {
                    share = fromRight;
                    wall = 1;
                }
                // Ort auf dem Umfang, im Uhrzeigersinn ab der linken oberen Ecke
                let place;
                if (wall === 0 || wall === 2) {
                    const from = near[0] + (far[0] - near[0]) * share;
                    const to = near[2] + (far[2] - near[2]) * share;
                    place = (x + 0.5 - from) / (to - from);
                } else {
                    const from = near[1] + (far[1] - near[1]) * share;
                    const to = near[3] + (far[3] - near[3]) * share;
                    place = (y + 1 - from) / (to - from);
                }
                if (wall >= 2) place = 1 - place;
                const tile = (wall + clamp01(place)) * TILES + turns;
                const value = (light * WALL_LIGHT[wall] * tileLight(texture, tile, ring, share) + flash) * steps;
                const step = Math.floor(value);
                const rest = value - step;
                const upper = pattern + (x & 3);
                cells[row + x] = ladder[Math.min(steps, rest > BAYER[upper] ? step + 1 : step)];
                if (hasNext) cells[row + columns + x] = ladder[Math.min(steps, rest > BAYER[upper + 4] ? step + 1 : step)];
            }
        }
    }

    pulseLight(distance) {
        let light = 0;
        for (const pulse of this.pulses) {
            if (!pulse.isActive) continue;
            const near = 1 - Math.abs(pulse.depth - distance) / 0.9;
            if (near > 0) light = Math.max(light, near * pulse.light * clamp01((distance - 0.8) / PULSE_FADE));
        }
        return light;
    }
}

const evenLine = (y) => Math.round(y / 2) * 2;

const DARK_TILE = 0.45;

// Muster der Kacheln, 0 bis 1
function tileLight(texture, tile, ring, share) {
    const column = Math.floor(tile);
    switch (texture) {
        case 0: // Schachbrett
            return (column + ring) & 1 ? 1 : DARK_TILE;
        case 1: // Spirale: Jeder Ring versetzt das Muster um eine halbe Kachel
            return (Math.floor(tile + ring * 0.5) & 3) < 2 ? 1 : DARK_TILE;
        case 2: // Schienen, von Querträgern gehalten
            return ring % 4 === 0 ? 1 : ((column & 1) ? 0.72 : DARK_TILE);
        default: { // Platten mit heller Kante
            const inTile = tile - column;
            return share < 0.18 || inTile < 0.1 ? 1 : ((column + (ring >> 1)) & 1 ? 0.62 : DARK_TILE);
        }
    }
}
