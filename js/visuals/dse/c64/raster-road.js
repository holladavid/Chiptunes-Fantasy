// === js/visuals/dse/c64/raster-road.js ===
// Fahrt über eine Landstraße, Zeile für Zeile perspektivisch gerechnet wie in den Rennspielen der
// Achtziger. Vier Landschaften wechseln im Takt, am Rand stehen Bäume, Kakteen oder Laternen, und
// bei kräftigen Beats taucht vorn ein Wagen auf, den man überholt.
//
// Die drei Fahrspuren leuchten mit den drei SID-Stimmen. Alles bleibt unter dem Horizont, darüber
// gehört das Bild dem Hintergrund.

import { BAYER, ColorField, FREE, LADDER, Pace, Sprite, approach, hash, lerp, smoothstep, voiceLevel } from './vic-kit.js';

const HORIZON = 0.55;
const BAND = 0.5;                 // Länge eines hellen und eines dunklen Streifens
const TOP_SPEED = 2.8;
const CAR_POOL = 4;
const CAR_START = 11;
const SCENERY_STEP = 0.8;         // Abstand der Dinge am Straßenrand
const SCENERY_COUNT = 13;
const WIPE_SECONDS = 0.8;
const RAINBOW = [2, 8, 7, 5, 14, 4];

const FIR = new Sprite([
    '....1....',
    '...112...',
    '...122...',
    '..11222..',
    '...122...',
    '..11222..',
    '.1112222.',
    '..11222..',
    '.1112222.',
    '111222222',
    '....3....',
    '....3....'
]);
const BUSH = new Sprite([
    '...111....',
    '.1111121..',
    '1141112212',
    '1111122122',
    '.112242222',
    '..22222.2.'
]);
const CACTUS = new Sprite([
    '...12...',
    '...12...',
    '...12.1.',
    '1..12.12',
    '12.12.12',
    '12.12222',
    '1111222.',
    '..112...',
    '...12...',
    '...12...',
    '...12...'
]);
const ROCK = new Sprite([
    '...111...',
    '.1111222.',
    '111122222',
    '112222223'
]);
const LAMP = new Sprite([
    '.4444.',
    '445544',
    '.4444.',
    '..12..',
    '..12..',
    '..12..',
    '..12..',
    '..12..',
    '..12..',
    '..12..',
    '..12..',
    '.1122.'
]);
const CAR = new Sprite([
    '......1111111111......',
    '.....148444444442.....',
    '....14884444444442....',
    '...1144444444444422...',
    '.11111111111111111122.',
    '1222222222222222222223',
    '1666622222222222266663',
    '1666622277777722266663',
    '2333333377777733333333',
    '5555555555555555555555',
    '5555533333333333355555',
    '55555............55555',
    '.555..............555.'
]);

// Leiter und Stufen je Streifen, dazu was am Rand steht
const LANDS = [
    { ladder: [0, 9, 5, 13], ground: [1.4, 1.9], kerb: [2, 1], things: [BUSH, FIR], paint: { 1: 13, 2: 5, 3: 9, 4: 10 }, fir: { 1: 5, 2: 11, 3: 9 } },
    { ladder: [6, 14, 3, 1], ground: [2.1, 2.75], kerb: [6, 1], things: [FIR, ROCK], paint: { 1: 1, 2: 14, 3: 9 } },
    { ladder: [0, 9, 8, 7], ground: [1.65, 2.2], kerb: [2, 7], things: [CACTUS, ROCK], paint: { 1: 13, 2: 5, 3: 9 }, rock: { 1: 10, 2: 2, 3: 9 } },
    { ladder: [0, 6, 14, 3], ground: [0.55, 0.95], kerb: [4, 3], things: [LAMP], paint: { 1: 12, 2: 11, 4: 7, 5: 1 } }
];
const ROCK_PAINT = { 1: 15, 2: 12, 3: 11 };
const NIGHT = 3;
const ASPHALT = LADDER.GREY;
const CAR_PAINTS = [[10, 2, 9], [3, 14, 6], [7, 8, 9], [13, 5, 11]];

const path = (z) => 1.9 * Math.sin(z * 0.21) + 1.1 * Math.sin(z * 0.47 + 1);

export class C64RasterRoad {
    constructor() {
        this.name = 'C64 Raster Road';
        this.pace = new Pace();
        this.field = new ColorField();

        this.driven = 0;
        this.speed = 0.6;
        this.land = 0;
        this.nextLand = 0;
        this.landShare = 1;       // die neue Landschaft zieht vom Horizont heran
        this.keptLand = 0;
        this.curve = 0.5;
        this.mirror = 1;          // spiegelt die Kurven, wechselt weich
        this.mirrorTarget = 1;
        this.lanes = new Float32Array(3);
        this.rainbow = 0;
        this.brake = 0;
        this.cars = Array.from({ length: CAR_POOL }, () => ({ isActive: false, z: 0, lane: 0, paint: 0 }));
        this.steer = 0;
        this.view = { w: 0, h: 0, horizon: 0, depth: 0, half: 0 };
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.max(0, Math.floor(h * HORIZON)));
        this.view = { w, h, horizon, depth: h - horizon, half: 0.5 * Math.min(0.9 * w, 1.15 * h) };
        if (field.fit(w, h)) field.cells.fill(FREE);

        this.changeLand(state);
        if (pace.level > 0) this.hit(state, metrics);
        this.drive(state, metrics);
        this.paintGround();
        field.draw(ctx, w);
        if (pace.visibility > 0.55) this.drawThings(ctx, state);
    }

    changeLand(state) {
        const { pace } = this;
        if (pace.hasChanged && state === 'afterglow') {
            this.keptLand = this.nextLand;
            this.goTo(NIGHT);
        } else if (pace.hasChanged && pace.previousState === 'afterglow' && state !== 'stopping') {
            this.goTo(this.keptLand);
        }
        this.landShare = Math.min(1, this.landShare + pace.dt / WIPE_SECONDS);
        if (this.landShare >= 1) this.land = this.nextLand;
    }

    goTo(land) {
        if (land === this.nextLand) return;
        this.land = this.nextLand;
        this.nextLand = land;
        this.landShare = 0;
    }

    hit(state, metrics) {
        const { pace } = this;
        this.brake = [0, 0.4, 0.8, 1][pace.level];
        if (state === 'afterglow' || state === 'stopping') return;
        if (pace.level === 3) {
            this.sendCar(metrics);
            if (state === 'climax') this.rainbow = 1;
        }
        if (pace.count <= 0) return;
        if (pace.count % 4 === 0) this.goTo((this.nextLand + 1) % LANDS.length);
        if (pace.count % 8 === 0) this.mirrorTarget = -this.mirrorTarget;
    }

    // Ein Wagen in der Spur der lautesten Stimme, mit Abstand zum vorigen
    sendCar(metrics) {
        const free = this.cars.find((car) => !car.isActive);
        if (!free || this.cars.some((car) => car.isActive && car.z > CAR_START - 3)) return;
        let lane = 0;
        for (let voice = 1; voice < 3; voice++) if (voiceLevel(metrics, voice) > voiceLevel(metrics, lane)) lane = voice;
        if (lane === 1) lane = this.pace.count & 1 ? 0 : 2; // die Mitte gehört dem eigenen Wagen
        free.isActive = true;
        free.z = CAR_START;
        free.lane = lane;
        free.paint = 1 + Math.abs(this.pace.count) % (CAR_PAINTS.length - 1); // Rot fährt nur man selbst
    }

    drive(state, metrics) {
        const { pace, lanes } = this;
        const { dt } = pace;
        const calm = state === 'afterglow' ? 0.45 : 1;
        this.speed = Math.min(TOP_SPEED, lerp(0.7, 2, pace.tension) * calm * (1 + 0.6 * pace.impulse));
        this.driven += this.speed * dt;
        this.mirror += (this.mirrorTarget - this.mirror) * approach(0.7, dt);
        this.curve += (lerp(0.35, 1, pace.tension) * calm - this.curve) * approach(0.8, dt);
        this.rainbow = Math.max(0, this.rainbow - dt / 0.5);
        this.brake *= Math.exp(-dt / 0.16);
        for (let voice = 0; voice < 3; voice++) lanes[voice] += (voiceLevel(metrics, voice) - lanes[voice]) * approach(0.08, dt);
        for (const car of this.cars) {
            if (!car.isActive) continue;
            car.z -= Math.max(0.5, this.speed * 0.75) * dt * 1.6;
            if (car.z < 0.75) car.isActive = false;
        }
        const pull = (this.centerAt(3) - this.centerAt(1)) / Math.max(1, this.view.half);
        this.steer += (pull - this.steer) * approach(0.2, dt);
    }

    // Mitte der Straße in der Entfernung z, in Bildpunkten. Die Kamera schaut halb in die Kurve.
    centerAt(z) {
        const { w, half } = this.view;
        const slope = (path(this.driven + 0.6) - path(this.driven)) / 0.6;
        const drift = path(this.driven + z) - path(this.driven) - slope * z * 0.55;
        return w / 2 + drift * this.curve * this.mirror * half / z;
    }

    paintGround() {
        const { field, pace, view, lanes, rainbow, driven } = this;
        const { cells, columns } = field;
        const { horizon, depth, half } = view;
        const reach = pace.visibility * depth;
        for (let row = 0; row < depth; row++) {
            const y = horizon + row;
            const out = y * columns;
            if (row > reach) {
                cells.fill(FREE, out, out + columns);
                continue;
            }
            const near = (row + 1) / depth;
            const z = 1 / near;
            const place = (z + driven) / BAND;
            const isLight = Math.floor(place) & 1;
            // In der Ferne verschwimmen die Streifen, statt zu flimmern.
            const haze = smoothstep(4.5, 9, z);
            const land = LANDS[near < this.landShare ? this.nextLand : this.land];
            const ground = lerp(land.ground[isLight], (land.ground[0] + land.ground[1]) / 2, haze);
            const asphalt = lerp(isLight ? 1.75 : 1.5, 1.6, haze);
            const kerbStep = Math.floor(place * 2);
            const kerb = haze > 0.6 ? land.kerb[row & 1] : (rainbow > 0 ? RAINBOW[((kerbStep % 6) + 6) % 6] : land.kerb[kerbStep & 1]);
            const hasDash = haze < 0.8 && place - Math.floor(place / 2) * 2 < 1;

            const middle = this.centerAt(z) / 2;
            const wide = half * near / 2 * (1 + 0.03 * pace.impulse);
            const kerbWidth = Math.max(0.6, wide * 0.09);
            const dashWidth = Math.max(0.5, wide * 0.018);
            const pattern = (y & 3) * 4;
            for (let x = 0; x < columns; x++) {
                const across = x + 0.5 - middle;
                const away = Math.abs(across);
                const threshold = BAYER[pattern + (x & 3)];
                if (away > wide + kerbWidth) {
                    cells[out + x] = stepOf(land.ladder, ground, threshold);
                } else if (away > wide) {
                    cells[out + x] = kerb;
                } else {
                    const lane = across < -wide / 3 ? 0 : (across > wide / 3 ? 2 : 1);
                    if (hasDash && Math.abs(away - wide / 3) < dashWidth) {
                        cells[out + x] = 1;
                        continue;
                    }
                    const lit = lanes[lane] * (0.35 + 0.75 * near);
                    cells[out + x] = stepOf(ASPHALT, asphalt + lit, threshold);
                }
            }
        }
    }

    // Von fern nach nah: Dinge am Rand, überholte Wagen, zuletzt der eigene
    drawThings(ctx, state) {
        const { driven, cars, view } = this;
        const first = Math.floor(driven / SCENERY_STEP) + 1;
        for (let i = SCENERY_COUNT; i >= 0; i--) {
            const z = (first + i) * SCENERY_STEP - driven + 0.55;
            for (const car of cars) {
                if (car.isActive && car.z <= z && car.z > z - SCENERY_STEP) this.drawCar(ctx, car.z, car.lane, CAR_PAINTS[car.paint], 1);
            }
            if (z < 0.8 || z > 12) continue;
            const land = LANDS[1 / z < this.landShare ? this.nextLand : this.land];
            for (const side of [-1, 1]) this.drawScenery(ctx, first + i, z, side, land);
        }
        if (view.depth < 24) return;
        const isNight = state === 'afterglow';
        this.drawCar(ctx, 1.22, 1, isNight ? [12, 11, 0] : CAR_PAINTS[0], 1.05, true);
    }

    drawScenery(ctx, number, z, side, land) {
        const seed = hash(number * 2 + (side > 0 ? 1 : 0));
        const thing = land.things[Math.floor(seed * 7.3) % land.things.length];
        if (thing !== LAMP && seed < 0.22) return;
        const { w, h, horizon, depth, half } = this.view;
        const ground = horizon + depth / z;
        // Nichts ragt über den Horizont: Alles hier ist niedriger als die Augenhöhe des Fahrers.
        const share = thing === ROCK ? 0.26 : (thing === BUSH ? 0.4 : 0.86);
        const scaleY = depth / z * share / thing.height;
        const scaleX = scaleY * (thing === LAMP ? 0.95 : 1.7);
        const offset = half / z * (thing === LAMP ? 1.3 : 1.28 + seed * 0.9);
        const x = this.centerAt(z) + side * (offset + thing.width * scaleX / 2) - thing.width * scaleX / 2;
        const paint = (thing === ROCK && (land.rock ?? ROCK_PAINT)) || (thing === FIR && land.fir) || land.paint;
        thing.draw(ctx, x, ground - thing.height * scaleY, paint, w, h, { scaleX, scaleY, top: horizon, flip: side > 0 && thing !== LAMP });
    }

    drawCar(ctx, z, lane, [light, body, dark], size, isOwn = false) {
        const { w, h, horizon, depth, half } = this.view;
        const wide = half / z * 0.56 * size;
        const scaleX = wide / CAR.width;
        const scaleY = Math.min(wide * 0.6, depth / z * 0.8) / CAR.height;
        const hop = isOwn ? this.pace.impulse * 2 : 0;
        const across = (lane - 1) * half / z * 0.66 + (isOwn ? -this.steer * wide * 0.4 : 0);
        const x = (isOwn ? w / 2 + (this.centerAt(z) - w / 2) * 0.6 : this.centerAt(z)) + across - wide / 2;
        const lamp = this.brake > 0.5 ? 1 : (this.brake > 0.2 ? 10 : 2);
        const colors = { 1: light, 2: body, 3: dark, 4: 6, 5: 0, 6: lamp, 7: 15, 8: 14 };
        CAR.draw(ctx, x, horizon + depth / z - CAR.height * scaleY - hop, colors, w, h, { scaleX, scaleY, top: horizon });
    }
}

function stepOf(ladder, level, threshold) {
    const step = Math.floor(level);
    return ladder[Math.max(0, Math.min(ladder.length - 1, level - step > threshold ? step + 1 : step))];
}
