// === js/visuals/dse/c64/dance-floor.js ===
// Tanzboden aus Glasplatten mit Lampen darunter. Jede Platte merkt sich Farbe und Helligkeit und
// glimmt nach wie Leuchtphosphor, eine Stufe der Farbleiter nach der anderen. Im Climax wandern
// die Lichtflecken einer Spiegelkugel über den Boden.
//
// Links, Mitte und rechts gehören den drei SID-Stimmen. Fehlen Beats, hält ein eigener Takt das
// Muster in Gang.

import { createXorshift32 } from '../../utils/hardware-constraints.js';
import { BAYER, ColorField, FREE, LADDER, Pace, approach, clamp01, lerp, smoothstep, voiceLevel } from './vic-kit.js';

const LADDERS = [LADDER.BLUE, LADDER.PURPLE, LADDER.GREEN, LADDER.FIRE];
const HORIZON = 0.55;
const TILE_DEPTH = 0.42;      // Tiefe einer Platte; die vorderste Kante liegt bei 1
const ROWS = 20;
const COLUMNS = 81;
const CENTER = COLUMNS >> 1;
const PATTERNS = 4;           // 0 Ringe, 1 Schachbrett, 2 Pegel, 3 Diagonalen
const RIPPLES = 3;
const RIPPLE_SPEED = 9;       // Platten je Sekunde
const SPOTS = 10;
const LONE_BEAT_AFTER = 1.2;  // so lange ohne Beat, dann zählt der eigene Takt
const LONE_BEAT_SECONDS = 0.5;
const HEAT = [0, 0.45, 0.7, 1];

export class C64DanceFloor {
    constructor() {
        this.name = 'C64 Dance Floor';
        this.pace = new Pace();
        this.field = new ColorField();
        this.random = createXorshift32(0x464C4F52).float; // 'FLOR'

        this.heat = new Float32Array(ROWS * COLUMNS);
        this.hue = new Uint8Array(ROWS * COLUMNS);
        this.family = 0;
        this.pattern = 0;
        this.step = 0;                 // zählt Beats, eigene und fremde
        this.voices = new Float32Array(3);
        this.scroll = 0;               // Bruchteil einer Platte, die der Boden schon vorgerückt ist
        this.sinceBeat = 0;
        this.loneBeat = 0;
        this.time = 0;
        this.ball = 0;                 // Stärke der Spiegelkugel
        this.ripples = Array.from({ length: RIPPLES }, () => ({ isActive: false, row: 0, column: 0, radius: 0, heat: 0 }));
        this.glow = new Float32Array(0);
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (field.fit(w, h)) {
            field.cells.fill(FREE);
            this.glow = new Float32Array(field.columns);
        }
        this.advance(state, metrics);
        this.keepTime(state);
        this.lightVoices(state);
        this.spreadRipples();
        this.paint(w, h);
        field.draw(ctx, w);
    }

    advance(state, metrics) {
        const { pace, voices, heat } = this;
        const { dt } = pace;
        const calm = state === 'afterglow' ? 0.4 : 1;
        this.time += dt * calm;
        for (let voice = 0; voice < 3; voice++) voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.08, dt);
        const decay = Math.exp(-dt / (state === 'afterglow' ? 0.9 : lerp(0.36, 0.22, pace.tension)));
        for (let i = 0; i < heat.length; i++) heat[i] *= decay;
        this.ball += ((state === 'climax' ? 1 : 0) - this.ball) * approach(0.5, dt);

        this.scroll += dt * calm * lerp(0.25, 1.3, pace.tension);
        while (this.scroll >= 1) {
            this.scroll -= 1;
            heat.copyWithin(0, COLUMNS);
            heat.fill(0, (ROWS - 1) * COLUMNS);
            this.hue.copyWithin(0, COLUMNS);
            for (const ripple of this.ripples) ripple.row -= 1;
        }
    }

    keepTime(state) {
        const { pace } = this;
        this.sinceBeat += pace.dt;
        if (pace.level > 0) {
            this.sinceBeat = 0;
            this.loneBeat = 0;
            this.strike(pace.level, state);
            const mayChange = state !== 'afterglow' && state !== 'stopping' && pace.count > 0;
            if (mayChange && pace.count % 4 === 0) this.pattern = (this.pattern + 1) % PATTERNS;
            if (mayChange && pace.count % 8 === 0) this.family = (this.family + 1) % LADDERS.length;
            return;
        }
        if (this.sinceBeat < LONE_BEAT_AFTER) return;
        this.loneBeat -= pace.dt;
        if (this.loneBeat > 0) return;
        this.loneBeat = LONE_BEAT_SECONDS;
        this.strike(1, state);
    }

    strike(level, state) {
        const strength = HEAT[state === 'afterglow' ? 1 : level];
        this.step++;
        if (this.pattern === 1) {
            for (let row = 0; row < ROWS; row++) {
                for (let column = 0; column < COLUMNS; column++) {
                    if ((row + column + this.step) & 1) this.light(row, column, 0.15 + 0.35 * strength, row);
                }
            }
        }
        if (this.pattern === 0 || level === 3) this.startRipple(strength);
        // Ein paar Platten antworten auf jeden Beat.
        for (let i = 0; i < level * 3; i++) {
            this.light(Math.floor(this.random() * 7), CENTER + Math.floor((this.random() - 0.5) * 16), strength, i);
        }
    }

    startRipple(strength) {
        let slot = this.ripples[0];
        for (const ripple of this.ripples) {
            if (!ripple.isActive) {
                slot = ripple;
                break;
            }
            if (ripple.radius > slot.radius) slot = ripple;
        }
        slot.isActive = true;
        slot.row = 1 + Math.floor(this.random() * 4);
        slot.column = CENTER + Math.floor((this.random() - 0.5) * 7);
        slot.radius = 0;
        slot.heat = strength;
    }

    spreadRipples() {
        for (const ripple of this.ripples) {
            if (!ripple.isActive) continue;
            ripple.radius += RIPPLE_SPEED * this.pace.dt;
            const heat = ripple.heat * (1 - ripple.radius / 13);
            if (heat <= 0.05) {
                ripple.isActive = false;
                continue;
            }
            for (let row = 0; row < ROWS; row++) {
                for (let column = Math.max(0, Math.floor(ripple.column - ripple.radius - 1)); column < Math.min(COLUMNS, ripple.column + ripple.radius + 2); column++) {
                    const distance = Math.hypot(row - ripple.row, column - ripple.column);
                    if (Math.abs(distance - ripple.radius) < 0.6) this.light(row, column, heat, 0);
                }
            }
        }
    }

    // Was die Stimmen dauernd anknipsen
    lightVoices(state) {
        const { voices, pace, pattern } = this;
        const calm = state === 'afterglow' ? 0.5 : 1;
        if (pattern === 2) { // Pegelanzeige: je Stimme sieben Spalten
            for (let column = -10; column <= 10; column++) {
                const voice = Math.floor((column + 10) / 7);
                const lit = voices[voice] ** 2 * 7 * (0.7 + 0.3 * Math.sin(this.time * 9 + column * 1.9));
                for (let row = 0; row < lit; row++) this.light(row, CENTER + column, (0.34 + 0.06 * row) * calm, voice);
            }
        } else if (pattern === 3) { // Diagonalen laufen von beiden Seiten zur Mitte
            const shift = Math.floor(this.time * lerp(3, 6, pace.tension));
            for (let row = 0; row < ROWS; row++) {
                for (let column = -20; column <= 20; column++) {
                    if ((Math.abs(column) + row + shift) % 8 === 0) this.light(row, CENTER + column, (0.3 + 0.35 * voices[column < -4 ? 0 : (column > 4 ? 2 : 1)]) * calm, 0);
                }
            }
        }
        for (let voice = 0; voice < 3; voice++) { // Funkeln
            if (this.random() < voices[voice] * 12 * pace.dt) {
                this.light(Math.floor(this.random() * 8), CENTER + (voice - 1) * 7 + Math.floor((this.random() - 0.5) * 8), 0.35 + 0.4 * voices[voice], voice);
            }
        }
    }

    // Im Climax bekommt jede Reihe oder Stimme eine eigene Farbe.
    light(row, column, heat, shade) {
        if (row < 0 || row >= ROWS || column < 0 || column >= COLUMNS) return;
        const at = row * COLUMNS + column;
        if (heat <= this.heat[at]) return;
        this.heat[at] = Math.min(1, heat);
        const { state } = this.pace;
        this.hue[at] = state === 'afterglow' ? 0 : (this.family + (state === 'climax' ? shade : 0)) % LADDERS.length;
    }

    paint(w, h) {
        const { field, heat, hue, pace, glow, scroll } = this;
        const { cells, columns } = field;
        const horizon = Math.min(h - 1, Math.max(0, Math.floor(h * HORIZON)));
        const depth = h - horizon;
        const reach = pace.visibility * depth;
        const tileWidth = Math.max(6, Math.min(w * 0.22, depth * 0.44)); // vorn, in Bildpunkten
        const hop = 1 + 0.04 * pace.impulse;

        for (let line = 0; line < depth; line++) {
            const y = horizon + line;
            const out = y * columns;
            if (line > reach) {
                cells.fill(FREE, out, out + columns);
                continue;
            }
            const z = depth / (line + 1);
            const place = (z - 1) / TILE_DEPTH + scroll;
            const row = Math.floor(place);
            const inRow = place - row;
            // Eine Fuge ist mindestens eine Zeile hoch, in der Ferne verschwimmt sie.
            const nextPlace = (depth / (line + 2) - 1) / TILE_DEPTH + scroll;
            const isJoint = Math.floor(nextPlace) !== row && z < 5;
            const haze = smoothstep(4, 8, z);
            const perCell = 2 * z / (tileWidth * hop);
            const pattern = (y & 3) * 4;
            const hasSpots = this.gatherSpots(line, depth, w);

            for (let x = 0; x < columns; x++) {
                const across = (x + 0.5 - columns / 2) * perCell + CENTER + 0.5;
                const column = Math.floor(across);
                const inColumn = across - column;
                if (isJoint || (inColumn < perCell && z < 5)) {
                    cells[out + x] = 0;
                    continue;
                }
                const at = row < ROWS && column >= 0 && column < COLUMNS ? row * COLUMNS + column : -1;
                const lit = at < 0 ? 0 : heat[at];
                const ladder = LADDERS[at < 0 ? this.family : hue[at]];
                // Die Lampe sitzt in der Mitte unter dem Glas.
                const off = (inColumn - 0.5) ** 2 + (inRow - 0.5) ** 2;
                const bulb = lit * (0.42 - 2.1 * off) * (1 - haze);
                const level = 0.62 + (1 - haze) * 0.2 + (lit + bulb) * (ladder.length - 1.9) + (hasSpots ? glow[x] : 0);
                const step = Math.floor(level);
                cells[out + x] = ladder[Math.max(0, Math.min(ladder.length - 1, level - step > BAYER[pattern + (x & 3)] ? step + 1 : step))];
            }
        }
    }

    // Lichtflecken der Spiegelkugel in dieser Bildzeile
    gatherSpots(line, depth, w) {
        if (this.ball < 0.05) return false;
        const { glow, time, pace } = this;
        let isAny = false;
        for (let spot = 0; spot < SPOTS; spot++) {
            const angle = time * 0.9 + spot * 2.4;
            const z = 1.35 + 1.6 * (1 + Math.sin(angle * 0.77 + spot));
            const middle = depth / z;
            const tall = depth * 0.075 / z * 1.6;
            const dy = (line - middle) / tall;
            if (Math.abs(dy) >= 1) continue;
            if (!isAny) glow.fill(0);
            isAny = true;
            const wide = depth * 0.2 / z * Math.sqrt(1 - dy * dy);
            const x = w / 2 + Math.sin(angle) * w * 0.62 / Math.sqrt(z);
            const from = Math.max(0, Math.round((x - wide) / 2));
            const to = Math.min(glow.length, Math.round((x + wide) / 2));
            const light = this.ball * (1.2 + 0.8 * pace.impulse) * clamp01(1.4 - Math.abs(dy));
            for (let column = from; column < to; column++) glow[column] += light;
        }
        return isAny;
    }
}
