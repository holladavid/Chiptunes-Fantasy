// === js/visuals/dse/c64/sine-scroller.js ===
// Der Klassiker schlechthin: große Hires-Buchstaben auf einer Sinuswelle, Pixelspalte für
// Pixelspalte versetzt, mit durchlaufenden Rasterfarben, Fase und schwarzem Rand. Auf dem Boden
// läuft ihr Schatten mit. Im Hochformat zieht der Text von unten nach oben.
//
// Er grüßt und nennt das laufende Stück. Die drei SID-Stimmen heben je ein Drittel der Welle.

import { GLYPHS, GLYPH_HEIGHT, GLYPH_WIDTH, normalizeText } from '../../utils/bitmap-font.js';
import { ColorField, FREE, LADDER, LadderWipe, Pace, approach, clamp01, lerp, rasterColor, smoothstep, voiceLevel } from './vic-kit.js';

const LADDERS = [LADDER.BLUE, LADDER.PURPLE, LADDER.GREEN, LADDER.FIRE];
const GREETING = 'CHIPTUNES FANTASY';
const FAREWELL = 'GREETZ TO ALL SID FANS * 6581 + VIC-II POWER * KEEP THE BEAT ALIVE';
const HORIZON = 0.55;
const MODES = 4;             // 0 Welle, 1 Hüpfer, 2 Doppelwelle, 3 Streckung wie mit $D011
const SHINE_SECONDS = 0.45;  // so lange läuft ein Glanzlicht über die Zeile
const SHADOW = 0.5;          // Höhe des Schattens

const BODY = 1;
const LIGHT = 2;
const SHADE = 3;

export class C64SineScroller {
    constructor() {
        this.name = 'C64 Sine Scroller';
        this.pace = new Pace();
        this.colors = new LadderWipe(LADDERS);
        this.field = new ColorField(1);

        this.text = scrollText(null);
        this.scrollPos = 0;          // in Buchstaben, gilt für beide Ausrichtungen
        this.lastLetter = Infinity;  // beim Ausblenden kommt danach nichts mehr nach
        this.phase = 0;
        this.phaseSign = 1;
        this.rasterPhase = 0;
        this.mode = 0;
        this.shineAge = Infinity;
        this.shineStrength = 0;
        this.voices = new Float32Array(3);
        this.atlas = null;
        this.used = [0, 0];          // bemalte Zeilen des letzten Bildes
    }

    announceTrack(track) {
        const text = scrollText(track);
        if (text === this.text) return;
        this.text = text;
        this.scrollPos = -12;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, field } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (field.fit(w, h)) {
            field.cells.fill(FREE);
            this.used = [0, 0];
        }
        const isWide = w >= 0.75 * h;
        const scale = Math.min(4, Math.max(2, Math.floor(isWide ? Math.min(w, h) / 46 : w / 22)));
        if (this.atlas?.scale !== scale) this.atlas = letterAtlas(scale);
        const step = isWide ? this.atlas.width + scale : this.atlas.height + scale;

        this.colors.follow(pace, 0);
        if (pace.level > 0) this.hit(state);
        this.advance(state, metrics, step, isWide ? w : h);

        field.cells.fill(FREE, this.used[0] * w, this.used[1] * w);
        this.used = [h, 0];
        const wave = this.shapeWave(w, h, isWide);
        if (isWide) this.paintWide(w, h, step, wave);
        else this.paintTall(w, h, step, wave);
        this.outline(w, h);
        if (isWide) this.castShadow(w, h);
        field.draw(ctx, w);
    }

    hit(state) {
        const { pace } = this;
        this.rasterPhase += pace.level * 3;
        if (pace.level >= 2) {
            this.shineAge = 0;
            this.shineStrength = pace.level === 3 ? 2.2 : 1.2;
        }
        if (state === 'afterglow' || state === 'stopping' || pace.count <= 0) return;
        if (pace.count % 4 === 0) this.colors.go(this.colors.next + 1);
        if (pace.count % 8 === 0) {
            this.phaseSign = -this.phaseSign;
            this.mode = (this.mode + 1) % (state === 'playing' ? 2 : MODES);
        }
    }

    advance(state, metrics, step, span) {
        const { pace, voices } = this;
        const { dt } = pace;
        const visible = span / step;
        if (pace.hasChanged) {
            if (state === 'starting') this.scrollPos = 0.8 - visible;
            this.lastLetter = state === 'stopping' ? Math.ceil(this.scrollPos + visible) : Infinity;
        }
        const calm = state === 'afterglow' ? 0.45 : 1;
        let speed = lerp(55, 120, pace.tension) * calm;
        if (state === 'stopping') speed = Math.max(speed, span * 1.15 / 1.5);
        this.scrollPos += speed / step * dt;
        this.phase += this.phaseSign * (1 + 1.7 * pace.tension) * calm * dt;
        this.rasterPhase += lerp(10, 34, pace.tension) * calm * dt;
        this.shineAge += dt;
        for (let voice = 0; voice < 3; voice++) voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.08, dt);
    }

    letterAt(index) {
        if (index < 0 || index >= this.lastLetter) return ' ';
        return this.text[index % this.text.length];
    }

    // null: Leerzeichen
    shapeOf(letter) {
        const { letters } = this.atlas;
        return letter in letters ? letters[letter] : letters['?'];
    }

    // Liefert zu einem Ort auf der Zeile Versatz und Streckung.
    shapeWave(w, h, isWide) {
        const { pace, phase, voices, mode } = this;
        const span = isWide ? w : h;
        const room = isWide ? h * 0.095 : Math.max(0, (w - this.atlas.width) / 2 - 3);
        const grow = pace.state === 'starting' ? pace.visibility : 1;
        const strength = room * lerp(0.35, 1, pace.tension) * (1 + 0.35 * pace.impulse) * grow;
        const turn = 2 * Math.PI / Math.max(span * 0.75, 180);
        return (place) => {
            const position = clamp01(place / span) * 2;
            const voice = position < 1 ? 0 : 1;
            const level = lerp(voices[voice], voices[voice + 1], smoothstep(0, 1, position - voice));
            const height = strength * (0.45 + 0.65 * level);
            const angle = place * turn + phase;
            if (mode === 1) return [height * (0.7 - 1.5 * Math.abs(Math.sin(angle * 0.9))), 1];
            if (mode === 2) return [height * (0.75 * Math.sin(angle) + 0.4 * Math.sin(angle * 2.1 - phase)), 1];
            if (mode === 3) return [height * 0.75 * Math.sin(angle), 1 + 0.32 * Math.cos(angle) * grow];
            return [height * Math.sin(angle), 1];
        };
    }

    shineAt(place, span) {
        if (this.shineAge > SHINE_SECONDS) return 0;
        const center = this.shineAge / SHINE_SECONDS * (span + 60) - 30;
        return this.shineStrength * Math.max(0, 1 - Math.abs(place - center) / 26);
    }

    // Farbe eines Buchstabenpixels: Rasterverlauf nach Bildzeile, Fase heller oder dunkler
    inkOf(part, y, ladder, extra) {
        const top = ladder.length - 1;
        const turn = (y + this.rasterPhase) / 40;
        const slope = Math.abs((turn - Math.floor(turn)) * 2 - 1);
        const edge = part === LIGHT ? 1.1 : (part === SHADE ? -1.1 : 0);
        return rasterColor(ladder, Math.max(1, 1.2 + (top - 1.2) * slope + edge + extra), y);
    }

    paintWide(w, h, step, wave) {
        const { cells } = this.field;
        const { atlas, pace } = this;
        const middle = h * 0.28 - pace.impulse * atlas.scale * 1.5;
        for (let x = 0; x < w; x++) {
            const place = this.scrollPos * step + x;
            const index = Math.floor(place / step);
            const column = Math.floor(place - index * step);
            if (column >= atlas.width) continue;
            const letter = this.shapeOf(this.letterAt(index));
            if (!letter) continue;
            // Beim Hüpfen springt jeder Buchstabe als Ganzes, sonst biegt sich die Zeile spaltenweise.
            const [offset, stretch] = wave(this.mode === 1 ? x - column + atlas.width / 2 : x);
            const ladder = this.colors.at(x / w);
            const extra = this.shineAt(x, w);
            const tall = Math.max(4, Math.round(atlas.height * stretch));
            const top = Math.round(middle + offset - tall / 2);
            for (let line = 0; line < tall; line++) {
                const part = letter[Math.floor(line / tall * atlas.height) * atlas.width + column];
                const y = top + line;
                if (part === 0 || y < 1 || y >= h - 1) continue;
                cells[y * w + x] = this.inkOf(part, y, ladder, extra);
            }
            this.use(top, top + tall, h);
        }
    }

    paintTall(w, h, step, wave) {
        const { cells } = this.field;
        const { atlas, pace } = this;
        for (let y = 0; y < h; y++) {
            const place = this.scrollPos * step + y;
            const index = Math.floor(place / step);
            const line = Math.floor(place - index * step);
            if (line >= atlas.height) continue;
            const letter = this.shapeOf(this.letterAt(index));
            if (!letter) continue;
            const [offset] = wave(y - line + atlas.height / 2); // gestapelte Buchstaben wandern als Ganzes
            const left = Math.round((w - atlas.width) / 2 + offset + pace.impulse * atlas.scale);
            const ladder = this.colors.at(y / h);
            const extra = this.shineAt(y, h);
            for (let column = 0; column < atlas.width; column++) {
                const part = letter[line * atlas.width + column];
                const x = left + column;
                if (part !== 0 && x >= 1 && x < w - 1) cells[y * w + x] = this.inkOf(part, y, ladder, extra);
            }
            this.use(y, y + 1, h);
        }
    }

    use(top, bottom, h) {
        this.used[0] = Math.max(0, Math.min(this.used[0], top - 1));
        this.used[1] = Math.min(h, Math.max(this.used[1], bottom + 1));
    }

    outline(w, h) {
        const { cells } = this.field;
        const isInk = (at) => cells[at] !== FREE && cells[at] !== 0;
        for (let y = this.used[0]; y < this.used[1]; y++) {
            for (let x = 0; x < w; x++) {
                const at = y * w + x;
                if (cells[at] !== FREE) continue;
                if ((x > 0 && isInk(at - 1)) || (x + 1 < w && isInk(at + 1))
                    || (y > 0 && isInk(at - w)) || (y + 1 < h && isInk(at + w))) cells[at] = 0;
            }
        }
    }

    // Schatten auf dem Boden: gestaucht und gerastert, damit der Boden durchscheint
    castShadow(w, h) {
        const { cells } = this.field;
        const horizon = Math.floor(h * HORIZON);
        for (let y = horizon + 4; y < h; y++) {
            const source = Math.round(horizon - (y - horizon) / SHADOW);
            if (source < this.used[0]) break;
            const row = y * w;
            for (let x = y & 1; x < w; x += 2) {
                const color = cells[source * w + x];
                if (color !== FREE && color !== 0) cells[row + x] = 0;
            }
            this.used[1] = Math.max(this.used[1], y + 1);
        }
    }
}

export function scrollText(track) {
    const title = track?.name || track?.title;
    const author = track?.author;
    const isKnown = title && !/^(unknown|untitled|\?)/i.test(title);
    const parts = [GREETING];
    if (isKnown) parts.push(`NOW PLAYING: ${title}${author && !/^unknown/i.test(author) ? ` BY ${author}` : ''}`);
    parts.push(FAREWELL);
    return normalizeText(` * ${parts.join(' * ')}`, ' ').replace(/\s+/g, ' ');
}

const atlases = new Map();

// Buchstaben in Zielgröße: vergrößert ohne Treppen (Scale2x/Scale3x), fetter gemacht, mit Fase
// auf der Lichtseite oben links und Schatten unten rechts.
function letterAtlas(scale) {
    if (!atlases.has(scale)) {
        const weight = scale - 1; // so viele Pixel fetter
        const width = GLYPH_WIDTH * scale + weight;
        const height = GLYPH_HEIGHT * scale + 1;
        const letters = {};
        for (const [name, rows] of Object.entries(GLYPHS)) {
            letters[name] = name === ' ' ? null : bevel(enlarge(rows, scale), weight, width, height);
        }
        atlases.set(scale, { scale, width, height, letters });
    }
    return atlases.get(scale);
}

function enlarge(rows, scale) {
    let bitmap = { width: GLYPH_WIDTH, height: GLYPH_HEIGHT, at: (x, y) => (rows[y] >> (GLYPH_WIDTH - 1 - x)) & 1 };
    if (scale === 3) return magnify(bitmap, 3);
    bitmap = magnify(bitmap, 2);
    return scale === 4 ? magnify(bitmap, 2) : bitmap;
}

function magnify({ width, height, at }, factor) {
    const read = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : at(x, y));
    const wide = width * factor;
    const cells = new Uint8Array(wide * height * factor);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const own = read(x, y);
            const up = read(x, y - 1);
            const down = read(x, y + 1);
            const left = read(x - 1, y);
            const right = read(x + 1, y);
            const isCorner = up !== down && left !== right;
            for (let v = 0; v < factor; v++) {
                for (let u = 0; u < factor; u++) {
                    const isEnd = (u === 0 || u === factor - 1) && (v === 0 || v === factor - 1);
                    const row = v === 0 ? up : down;
                    const column = u === 0 ? left : right;
                    cells[(y * factor + v) * wide + x * factor + u] = isCorner && isEnd && row === column ? row : own;
                }
            }
        }
    }
    return { width: wide, height: height * factor, at: (x, y) => cells[y * wide + x] };
}

function bevel({ width: narrow, height: low, at }, weight, width, height) {
    const solid = new Uint8Array(width * height);
    for (let y = 0; y < low; y++) {
        for (let x = 0; x < narrow; x++) {
            if (!at(x, y)) continue;
            for (let line = y; line <= y + 1; line++) solid.fill(1, line * width + x, line * width + x + weight + 1);
        }
    }
    const isSolid = (x, y) => x >= 0 && y >= 0 && x < width && y < height && solid[y * width + x] === 1;
    const cells = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!isSolid(x, y)) continue;
            const isLit = !isSolid(x, y - 1) || !isSolid(x - 1, y);
            const isShaded = !isSolid(x, y + 1) || !isSolid(x + 1, y);
            cells[y * width + x] = isLit === isShaded ? BODY : (isLit ? LIGHT : SHADE);
        }
    }
    return cells;
}
