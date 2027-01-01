// === js/visuals/dse/c64/retro-sunset.js ===
// Sonnenuntergang am Meer. Der Himmel ist ein reiner Rasterverlauf: Die Farbe wechselt nur von Zeile
// zu Zeile, wie es ein Interrupt auf $D021 kann. Sonne, Strahlen, Küste und Palmen liegen als
// Multicolor-Bild darüber, das Wasser wird Zeile für Zeile mit $D016 verschoben.
//
// Die Spannung hebt die Sonne: halb versunken im ruhigen Teil, frei über dem Meer im Climax. Danach
// geht sie unter, und über dem dunklen Wasser stehen Mond und Sterne.

import { BAYER, ColorField, LadderWipe, Pace, Sprite, approach, clamp01, hash, lerp, rasterColor, smoothstep, voiceLevel } from './vic-kit.js';

const HORIZON = 0.55;
const SKIES = [
    [0, 6, 4, 2, 8, 7, 1],      // Glut
    [0, 6, 14, 4, 10, 7, 1]     // Miami
];
const NIGHT_SKY = [0, 0, 6, 6, 14, 4, 10];
const SEA = [0, 6, 14, 4, 8, 7, 1];
const NIGHT_SEA = [0, 0, 6, 11, 14, 14, 15];
const SUN = [4, 2, 10, 8, 7, 7, 1];           // von unten nach oben
const DUSK_SUN = [6, 4, 2, 2, 8, 8, 10];

// Höhe der Sonnenmitte über dem Horizont, in Sonnenradien
const SUN_HEIGHT = { starting: 0.05, playing: 0.2, buildup: 0.55, climax: 0.98, afterglow: -1.3, stopping: -1.2 };
const HALO_TOP = 4.3;                         // hellste Stufe des Hofs, damit sich die Sonne davon abhebt
const RAYS = 14;
// Palmwedel: Richtung in halben Umdrehungen (-0.5 zeigt nach oben) und Länge
const FRONDS = [[-1.02, 0.5], [-0.86, 0.6], [-0.7, 0.56], [-0.54, 0.42], [-0.36, 0.52], [-0.18, 0.6], [0, 0.5], [-0.62, 0.3], [-0.44, 0.3]];
const WAVE_SECONDS = 0.8;

const MOON = new Sprite([
    '...111..',
    '..111...',
    '.111....',
    '.111....',
    '.111....',
    '.1111..1',
    '..11111.',
    '...111..'
]);
const GULL = [
    new Sprite(['1.....1', '.1...1.', '..111..']),
    new Sprite(['.......', '.11.11.', '1..1..1'])
];

export class C64RetroSunset {
    constructor() {
        this.name = 'C64 Retro Sunset';
        this.pace = new Pace();
        this.skies = new LadderWipe(SKIES);
        this.field = new ColorField();

        this.time = 0;
        this.waterTime = 0;
        this.night = 0;            // 0 bis 1
        this.sunHeight = -1.2;
        this.rays = 0;             // Stärke der Strahlen im Climax
        this.rayTurn = 0;
        this.waveAge = Infinity;   // Lichtstreifen, den ein Beat übers Wasser schickt
        this.waveStrength = 0;
        this.breeze = 0;
        this.voices = new Float32Array(3);
        this.beams = new Float32Array(0); // Strahlen einer Zeile, sie gelten für zwei
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        const horizon = Math.min(h - 1, Math.max(1, Math.floor(h * HORIZON)));
        this.follow(state, metrics);

        if (this.field.fit(w, h)) this.beams = new Float32Array(this.field.columns);
        const sun = this.placeSun(w, h, horizon);
        this.paintSky(horizon, sun);
        this.paintStars(horizon);
        this.paintCoast(w, h, horizon);
        this.paintSea(h, horizon, sun);
        this.paintPalms(w, h, horizon);
        this.field.draw(ctx, w);
        this.drawMoon(ctx, w, h, horizon);
        this.drawGulls(ctx, w, h, horizon);
    }

    follow(state, metrics) {
        const { pace, voices } = this;
        const { dt } = pace;
        if (pace.level > 0) {
            this.waveAge = 0;
            this.waveStrength = pace.level / 3;
            this.breeze += 0.25 * pace.level * (pace.count & 1 ? 1 : -1);
            const mayChange = state !== 'afterglow' && state !== 'stopping';
            if (mayChange && pace.count > 0 && pace.count % 8 === 0) this.skies.go(this.skies.next + 1);
        }
        this.skies.share = Math.min(1, this.skies.share + dt / 1.6);
        if (this.skies.share >= 1) this.skies.current = this.skies.next;

        for (let voice = 0; voice < 3; voice++) {
            voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.1, dt);
        }
        const isAfterglow = state === 'afterglow';
        const calm = isAfterglow ? 0.4 : 1;
        this.time += dt * calm;
        this.waterTime += dt * calm * (lerp(0.7, 2, pace.tension) + 2 * pace.impulse);
        this.waveAge += dt;
        this.breeze *= Math.exp(-dt / 0.5);
        this.night += ((isAfterglow ? 1 : 0) - this.night) * approach(1.1, dt);
        this.sunHeight += ((SUN_HEIGHT[state] ?? 0.2) - this.sunHeight) * approach(isAfterglow || state === 'stopping' ? 0.9 : 1.1, dt);
        this.rays += ((state === 'climax' ? 1 : 0) - this.rays) * approach(0.5, dt);
        this.rayTurn += dt * (0.12 + 0.5 * pace.impulse);
    }

    placeSun(w, h, horizon) {
        const minimum = Math.min(w, h);
        const radius = Math.max(4, minimum * (0.235 + 0.02 * this.voices[0] + 0.03 * this.pace.impulse));
        return { x: w * 0.5, y: horizon - this.sunHeight * radius, radius };
    }

    // Gemeinsame Stufe zum Auf- und Abblenden: Alle Farben wandern die Leiter hinunter bis Schwarz.
    get fade() {
        return (1 - this.pace.visibility) * 6.5;
    }

    paintSky(horizon, sun) {
        const { field, skies, night, rays, fade, beams } = this;
        const { cells, columns } = field;
        const glow = (1.7 + 0.8 * this.pace.impulse) * (1 - 0.85 * night) * smoothstep(-1.1, 0.1, this.sunHeight);
        const reach = sun.radius * 1.9;
        const middle = sun.x / 2;
        const sunColors = night > 0.35 ? DUSK_SUN : SUN;
        const slitScroll = this.time * 0.32;

        for (let y = 0; y < horizon; y++) {
            const place = y / horizon;
            const base = 0.75 + 4.2 * Math.pow(place, 1.35) + 0.35 * this.voices[1] * place;
            // Die Nacht zieht von oben her auf.
            const ladder = night > place * 0.6 + 0.35 * BAYER[(y * 5) & 15] ? NIGHT_SKY : skies.at(1 - place);
            const level = base - fade;
            const out = y * columns;
            cells.fill(rasterColor(ladder, level, y), out, out + columns);

            const dy = y + 0.5 - sun.y;
            const pattern = (y & 3) * 4;
            // Strahlen und Hof hellen den Himmel auf.
            if (rays > 0.02 || Math.abs(dy) < reach) {
                for (let x = 0; x < columns; x++) {
                    const dx = (x + 0.5 - middle) * 2;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    let light = distance < reach ? glow * (1 - (distance - sun.radius) / (reach - sun.radius)) : 0;
                    if (rays > 0.02) {
                        if ((y & 1) === 0) beams[x] = this.beamAt(dx, dy, distance / sun.radius);
                        light += beams[x];
                    }
                    if (light <= 0) continue;
                    const height = Math.max(0, Math.min(Math.max(level, HALO_TOP), level + light));
                    const step = Math.floor(height);
                    cells[out + x] = ladder[height - step > BAYER[pattern + (x & 3)] ? step + 1 : step];
                }
            }

            const inside = sun.radius * sun.radius - dy * dy;
            if (inside <= 0) continue;
            const share = (dy + sun.radius) / (2 * sun.radius); // 0 oben, 1 unten
            const slit = share * 7.5 - slitScroll;
            if (share > 0.38 && slit - Math.floor(slit) < (share - 0.34) * 0.85) continue;
            const color = rasterColor(sunColors, (1 - share) * 6.6 - fade * 0.9, y);
            const half = Math.sqrt(inside) / 2;
            cells.fill(color, out + Math.max(0, Math.round(middle - half)), out + Math.min(columns, Math.round(middle + half)));
        }
    }

    beamAt(dx, dy, radii) {
        const reach = clamp01(1.5 - radii / 5);
        if (reach === 0) return 0;
        const turn = (Math.atan2(dy, dx) / (2 * Math.PI) + this.rayTurn * 0.1) * RAYS;
        const beam = 1 - Math.abs((turn - Math.floor(turn)) * 4 - 2);
        return beam > 0 ? this.rays * 1.25 * Math.min(1, beam * 2.5) * reach : 0;
    }

    // Zwei Bergketten, die zur Mitte hin auslaufen und den Blick aufs Meer freigeben
    paintCoast(w, h, horizon) {
        const { field, night, fade } = this;
        const { cells, columns } = field;
        const minimum = Math.min(w, h);
        const far = fade > 4.5 ? 0 : (night > 0.5 ? 6 : 4);
        const ridge = fade > 3.5 ? 0 : (night > 0.5 ? 14 : 10);
        for (let x = 0; x < columns; x++) {
            const place = x / columns;
            const side = clamp01(Math.abs(place - 0.5) * 2.6 - 0.32);
            const back = side * minimum * (0.1 + 0.035 * Math.sin(x * 0.11 + 1) + 0.025 * Math.sin(x * 0.29) + 0.015 * hash(x >> 1));
            const front = clamp01(Math.abs(place - 0.48) * 2.4 - 0.62) * minimum * (0.12 + 0.03 * Math.sin(x * 0.17 + 4) + 0.012 * hash((x >> 1) + 90));
            const backTop = Math.round(horizon - back);
            const frontTop = Math.round(horizon - front);
            for (let y = Math.max(0, backTop); y < horizon; y++) {
                if (y >= frontTop) cells[y * columns + x] = 0;
                else cells[y * columns + x] = y === backTop && (x & 3) !== 3 ? ridge : ((y - backTop) > 5 && (x + y) & 1 ? 6 : far);
            }
        }
    }

    // Wellenreihen werden nach vorn breiter. Über die Mitte läuft der Lichtweg der Sonne.
    paintSea(h, horizon, sun) {
        const { field, night, pace, voices, fade, waterTime } = this;
        const { cells, columns } = field;
        const depth = Math.max(1, h - horizon);
        const ladder = night > 0.45 ? NIGHT_SEA : SEA;
        const top = ladder.length - 1;
        const middle = sun.x / 2;
        const shine = clamp01(1.25 + this.sunHeight * 0.8);
        const crest = this.waveAge < WAVE_SECONDS ? this.waveAge / WAVE_SECONDS : 2;

        let row = 0;
        let rowTop = 0;
        let rowHeight = 1;
        for (let line = 0; line < depth; line++) {
            if (line >= rowTop + rowHeight) {
                row++;
                rowTop += rowHeight;
                rowHeight = 1 + Math.round(5 * rowTop / depth);
            }
            const near = line / depth;
            const y = horizon + line;
            const out = y * columns;
            const isCrest = line - rowTop < Math.max(1, rowHeight >> 1);
            const base = lerp(1.7, 0.55, Math.min(1, near * 1.5)) + (isCrest ? 0.25 : 0);
            cells.fill(rasterColor(ladder, base - fade, y), out, out + columns);
            if (!isCrest) continue;

            // Wellenkämme
            const length = 3 + Math.floor(near * 13);
            const shift = waterTime * (2 + near * 9) * (row & 1 ? 1 : -0.7) + hash(row) * 97;
            const swell = Math.sin(waterTime * 0.8 + row * 0.9) * (1 + near * 4);
            const first = Math.floor(shift / length);
            const offset = shift - first * length;
            const foam = Math.max(0, Math.min(top, 1.9 + near * 0.5 - fade));
            for (let i = 0; i * length < columns + length; i++) {
                const seed = hash((first + i) * 31 + row * 977);
                if (seed > 0.42) continue;
                fillCells(cells, out, columns, i * length - offset + swell, length * (0.4 + seed), ladder[Math.round(foam)]);
            }

            // Lichtweg
            if (shine <= 0) continue;
            const half = (sun.radius * (0.42 + 0.95 * near) * (0.75 + 0.25 * voices[0] + 0.3 * pace.impulse)) / 2 * shine;
            const isLit = Math.abs(near - crest) < 0.09;
            const glint = 1 + near * 5;
            for (let i = 0; i < 7; i++) {
                const seed = hash(row * 13 + i * 71);
                const sway = Math.sin(waterTime * (1.1 + seed * 1.7) + seed * 40);
                const at = (seed * 2 - 1) * half + sway * half * 0.3;
                const size = glint * (1.2 + 1.6 * hash(row * 7 + i * 29)) * (0.75 + 0.35 * sway);
                const center = 1 - Math.abs(at) / (half * 1.3);
                const height = 3.2 + 2.6 * center * (0.5 + 0.5 * voices[2]) + (isLit ? 1.6 * this.waveStrength : 0) - fade - 1.6 * night;
                fillCells(cells, out, columns, middle + at - size / 2, size, ladder[Math.max(0, Math.min(top, Math.round(height)))]);
            }
        }
    }

    // Schattenrisse im Vordergrund: Stamm und Wedel als Kurven, die im Wind nachgeben
    paintPalms(w, h, horizon) {
        const size = Math.min(w, h) * 0.5;
        const wind = 0.05 * Math.sin(this.time * 1.3) + 0.05 * this.breeze;
        this.paintPalm(w * 0.075, h * 1.02, horizon - size * 0.42, size, 0.16, wind);
        this.paintPalm(w * 0.17, h * 1.04, horizon - size * 0.12, size * 0.72, -0.12, wind * 1.3);
        this.paintPalm(w * 0.93, h * 1.02, horizon - size * 0.3, size * 0.9, -0.2, wind);
    }

    paintPalm(footX, footY, crownY, size, lean, wind) {
        const { cells, columns, rows } = this.field;
        const crownX = footX + size * (lean + wind);
        const tall = footY - crownY;
        for (let y = Math.max(0, Math.floor(crownY)); y < Math.min(rows, footY); y++) {
            const share = (footY - y) / tall;
            const x = lerp(footX, crownX, share * share);
            const ring = (y & 3) === 0 ? 0.7 : 0;
            fillCells(cells, y * columns, columns, x / 2 - 1 - (1 - share) * 1.2 - ring / 2, 2 + (1 - share) * 2.4 + ring, 0);
        }
        for (const [direction, reach] of FRONDS) {
            const angle = (direction + wind * 0.8) * Math.PI;
            const length = size * reach;
            for (let i = 0; i <= 36; i++) {
                const share = i / 36;
                const x = crownX + Math.cos(angle) * length * share;
                const y = crownY + Math.sin(angle) * length * share + length * 0.85 * share * share;
                const leaf = size * 0.1 * Math.sin(0.4 + share * 2.6) * (i % 4 === 0 ? 1 : 0.45); // hängende Fiedern
                const bottom = Math.min(rows, y + 1.5 + leaf);
                for (let line = Math.max(0, Math.floor(y)); line < bottom; line++) fillCells(cells, line * columns, columns, x / 2, 1, 0);
            }
        }
    }

    get starlight() {
        return this.night - this.fade * 0.3;
    }

    paintStars(horizon) {
        const { cells, columns } = this.field;
        if (this.starlight < 0.35) return;
        for (let i = 0; i < 30; i++) {
            if (hash(i + 7) > (this.starlight - 0.3) * 1.5) continue;
            const twinkle = Math.sin(this.time * (1.5 + 3 * hash(i + 40)) + i * 2.1);
            const row = Math.floor(hash(i * 3 + 1) * horizon * 0.62);
            cells[row * columns + Math.floor(hash(i * 3) * columns)] = twinkle > 0.5 ? 1 : (twinkle > -0.4 ? 15 : 14);
        }
    }

    drawMoon(ctx, w, h, horizon) {
        if (this.starlight < 0.6) return;
        const scale = Math.max(1, Math.round(Math.min(w, h) / 80));
        MOON.draw(ctx, Math.round(w * 0.7), Math.round(horizon * 0.2), { 1: 15 }, w, h, { scaleX: scale * 1.2, scaleY: scale });
    }

    drawGulls(ctx, w, h, horizon) {
        if (this.night > 0.5 || this.fade > 1) return;
        for (let i = 0; i < 3; i++) {
            const path = (this.time * (9 + i * 2) + i * 37) % (w + 160) - 40;
            const y = horizon * (0.3 + 0.07 * i) + 5 * Math.sin(this.time * 0.9 + i * 2);
            const flap = Math.sin(this.time * (5 + i) + i * 1.7) > 0 ? 1 : 0;
            GULL[flap].draw(ctx, Math.round(path + i * 13), Math.round(y), { 1: 0 }, w, h);
        }
    }
}

function fillCells(cells, start, columns, from, length, color) {
    const left = Math.max(0, Math.round(from));
    const right = Math.min(columns, Math.round(from + length));
    if (right > left) cells.fill(color, start + left, start + right);
}
