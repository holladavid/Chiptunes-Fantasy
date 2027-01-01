// === js/visuals/components/oscilloscope.js ===
// =========================================================
// REAL-TIME PCM CRT PHOSPHOR SWEEP OSCILLOSCOPE
// True Z-axis velocity modulation (dwell-time intensity),
// dual-stage P31/P11 phosphor persistence, optical glass
// halation, HF-rejected correlation trigger, automatic V/DIV
// & a cathode beam that sheds sparks.
// =========================================================
//
// Nutzung:
//   const osc = new Oscilloscope(width, height);
//   const osc = new Oscilloscope(width, height, { gain: 1.5, beamMode: 'spot' });
//   osc.setOptions({ persistence: 0.85, phosphorTint: 'p31' });
//   osc.render(ctx, width, height, stateGetters, lineColor, deltaTime);

import { hasPlayableTrackData } from '../../audio/sndh-track.js';

const DEFAULT_FRAME_INTERVAL = 1 / 60;
const BLOOM_SCALE = 0.25;
const COLOR_LUT_SIZE = 32;
const CORR_POINTS = 64;
const DIVISIONS = 10;                // Felder in der Breite, auf schmalen Bildschirmen weniger
const IDLE_CLEAR_SECONDS = 1.25;
const EPSILON = 1e-7;
const NO_LAYER = 255;

// Ab ~10 ms Schrittweite greifen die Untergrenzen der Fade-Raten nie (sie sollen nur 8-Bit-Alpha-
// Reste verhindern): das Nachleuchten bleibt bildratenunabhängig.
const MIN_STEP_SECONDS = 0.01;
// Einlagerung in die Memory-Schicht: bei 60 Hz 0.26, sonst proportional zur Fade-Rate des Schritts.
const MEMORY_DEPOSIT_AT_60HZ = 0.26;

// Eine Alpha-Fläche hat nur 256 Stufen. Verblasst sie in zu kleinen Schritten, bleiben ihre letzten
// Stufen durch Rundung für immer stehen und legen sich als grauer Schleier über das Bild. Deshalb
// verblassen Spur und Nachleuchten seltener, dafür in Schritten, die zählen.
const LEAST_FADE = 0.34;
const LEAST_MEMORY_FADE = 0.2;

// Der Strahl liegt etwas über der Bildmitte, weil unten die Frequenzbalken stehen.
const MIDDLE = 0.42;
const FULL_SCALE = 0.42;             // Bildhöhen je Einheit Signal bei Verstärkung 1

// Automatische Verstärkung: Chips und Stücke unterscheiden sich im Pegel um das Zehnfache. Der
// Spitzenwert der letzten Sekunden soll bei gain = 1.24 etwa ein Drittel der Höhe erreichen.
const AUTO_TARGET = 0.62;
const AUTO_LIMITS = [0.6, 10];
const AUTO_RELEASE_SECONDS = 2.5;    // so träge, dass laut und leise innerhalb eines Stücks sichtbar bleiben
const SILENCE = 0.002;

// Trigger: Suche nach der Stelle, die dem letzten Bild am ähnlichsten sieht
const TRIGGER_STRIDE = 6;            // erst grob in Schritten, dann genau
const TRIGGER_MEMORY = 0.5;          // Anteil der bisherigen Vorlage je Bild
const ZERO_CROSSING_BONUS = 0.15;    // bei Gleichstand gewinnt der steigende Nulldurchgang

// Funken: Der Strahl wirft so viele ab, dass im lauten Betrieb sparkCount zugleich leben.
const MAX_SPARKS = 512;
const SPARK_SECONDS = 0.45;          // mittlere Lebensdauer
const SPARK_STREAK_SECONDS = 0.07;  // so lang belichtet, wird aus einem Punkt ein kurzer Strich
const SPARK_SHADES = 6;

const DEFAULT_RGB = [85, 255, 85];

const PHOSPHOR_TINTS = Object.freeze({
    system: null,
    p31: '#55ff55',
    p11: '#4ce6ff',
    amber: '#ffaa22'
});

const BEAM_MODES = Object.freeze({
    sparks: 'sparks',
    spot: 'spot',
    off: 'off'
});

const TRIGGER_MODES = Object.freeze({
    auto: 'auto',
    free: 'free'
});

const GAIN_MODES = Object.freeze({
    auto: 'auto',
    fixed: 'fixed'
});

const DEFAULT_OPTIONS = Object.freeze({
    gain: 1.24,             // Vertikale Amplitude (0.50 .. 2.50)
    gainMode: 'auto',       // 'auto' | 'fixed': gain wirkt auf den nachgeführten oder den rohen Pegel
    timeWindowMs: 32,       // Zeitbasis in ms (8 .. 36)
    persistence: 0.5,       // Phosphor-Nachleuchten (0 .. 1)
    bloom: 0.52,            // Optische Glas-Halation (0 .. 1)
    graticule: 0.55,        // Geätzte Mittenskala (0 .. 1)
    beamMode: 'sparks',     // 'sparks' | 'spot' | 'off'
    sparkCount: 128,        // so viele Funken leben höchstens zugleich (16 .. 512)
    triggerMode: 'auto',    // 'auto' | 'free'
    phosphorTint: 'system'  // 'system' | 'p31' | 'p11' | 'amber'
});

const OPTION_KEYS = Object.freeze(Object.keys(DEFAULT_OPTIONS));

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
}

function clamp01(value) {
    return Math.max(0, Math.min(1, value));
}

function clampNumber(value, minimum, maximum, fallback) {
    return Number.isFinite(value) ? clamp(value, minimum, maximum) : fallback;
}

function resolveOptions(user) {
    const merged = { ...DEFAULT_OPTIONS, ...(user || null) };
    return {
        gain: clampNumber(merged.gain, 0.5, 2.5, DEFAULT_OPTIONS.gain),
        gainMode: has(GAIN_MODES, merged.gainMode) ? merged.gainMode : DEFAULT_OPTIONS.gainMode,
        timeWindowMs: clampNumber(merged.timeWindowMs, 8, 36, DEFAULT_OPTIONS.timeWindowMs),
        persistence: clampNumber(merged.persistence, 0, 1, DEFAULT_OPTIONS.persistence),
        bloom: clampNumber(merged.bloom, 0, 1, DEFAULT_OPTIONS.bloom),
        graticule: clampNumber(merged.graticule, 0, 1, DEFAULT_OPTIONS.graticule),
        beamMode: has(BEAM_MODES, merged.beamMode) ? merged.beamMode : DEFAULT_OPTIONS.beamMode,
        sparkCount: Math.round(clampNumber(merged.sparkCount, 16, MAX_SPARKS, DEFAULT_OPTIONS.sparkCount)),
        triggerMode: has(TRIGGER_MODES, merged.triggerMode) ? merged.triggerMode : DEFAULT_OPTIONS.triggerMode,
        phosphorTint: has(PHOSPHOR_TINTS, merged.phosphorTint) ? merged.phosphorTint : DEFAULT_OPTIONS.phosphorTint
    };
}

function getFastFadeRate(persistence) {
    return persistence <= 0.5
        ? 24.0 - (24.0 - 16.5) * (persistence / 0.5)
        : 16.5 - (16.5 - 11.5) * ((persistence - 0.5) / 0.5);
}

function getSlowFadeRate(persistence) {
    return persistence <= 0.5
        ? 16.0 - (16.0 - 8.0) * (persistence / 0.5)
        : 8.0 * Math.pow(0.25, (persistence - 0.5) / 0.5);
}

function getMemoryAlpha(persistence) {
    if (persistence <= 0.001) return 0;
    return persistence <= 0.5
        ? 0.44 * (persistence / 0.5)
        : 0.44 + (0.76 - 0.44) * ((persistence - 0.5) / 0.5);
}

function defaultCreateCanvas() {
    return document.createElement('canvas');
}

let colorProbeCtx = null;

// #rgb / #rgba / #rrggbb / #rrggbbaa, rgb()/rgba(); alles andere (benannte Farben, hsl(), ...)
// löst der Browser auf. Ungültige Werte ergeben das Standard-Phosphorgrün.
function parseColor(color, depth = 0) {
    if (typeof color !== 'string') return DEFAULT_RGB;
    const text = color.trim();

    const hexMatch = /^#([0-9a-f]+)$/i.exec(text);
    if (hexMatch) {
        let hex = hexMatch[1];
        if (hex.length === 3 || hex.length === 4) {
            hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
        }
        if (hex.length < 6) return DEFAULT_RGB;
        return [
            parseInt(hex.slice(0, 2), 16) || 0,
            parseInt(hex.slice(2, 4), 16) || 0,
            parseInt(hex.slice(4, 6), 16) || 0
        ];
    }

    const rgbMatch = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
    if (rgbMatch) {
        return [1, 2, 3].map(i => clamp(Math.round(parseFloat(rgbMatch[i])) || 0, 0, 255));
    }

    if (depth === 0 && typeof document !== 'undefined') {
        if (!colorProbeCtx) colorProbeCtx = document.createElement('canvas').getContext('2d');
        colorProbeCtx.fillStyle = '#55ff55';
        colorProbeCtx.fillStyle = text;   // ungültige Werte werden ignoriert
        return parseColor(colorProbeCtx.fillStyle, 1);
    }
    return DEFAULT_RGB;
}

// Quantisierte Fade-Strings vermeiden Template-String-Allokationen pro Frame
const FADE_STRING_CACHE = new Array(101);
function getFadeStyle(alpha) {
    const step = clamp(Math.round(alpha * 100), 1, 100);
    return FADE_STRING_CACHE[step] || (FADE_STRING_CACHE[step] = `rgba(0, 0, 0, ${(step / 100).toFixed(2)})`);
}

function applyDrawStyle(ctx, state, color, alpha) {
    const qAlpha = Math.round(clamp01(alpha) * 32) / 32;
    if (state.color !== color) {
        state.color = color;
        ctx.fillStyle = color;
    }
    if (state.alpha !== qAlpha) {
        state.alpha = qAlpha;
        ctx.globalAlpha = qAlpha;
    }
}

export class Oscilloscope {
    constructor(width, height, options = {}) {
        const initialOptions = (options && typeof options === 'object') ? options : {};
        this.createCanvas = typeof initialOptions.createCanvas === 'function'
            ? initialOptions.createCanvas
            : defaultCreateCanvas;

        this.userOptions = {};
        for (const key of OPTION_KEYS) {
            if (has(initialOptions, key) && initialOptions[key] !== undefined) {
                this.userOptions[key] = initialOptions[key];
            }
        }
        this.options = resolveOptions(this.userOptions);

        // 1:1 Phosphor-Röhrenschirm für gestochen scharfe 1px-Vertikalflanken
        this.offscreen = this.createCanvas();
        this.offscreenCtx = this.offscreen.getContext('2d');

        // Langzeit-Phosphoreszenz-Schicht (Nachleucht-Gedächtnis der Röhre)
        this.memory = this.createCanvas();
        this.memoryCtx = this.memory.getContext('2d');

        // Viertel-Auflösung mit bilinearer Filterung für echtes optisches Glas-Halation/Bloom
        this.bloom = this.createCanvas();
        this.bloomCtx = this.bloom.getContext('2d');

        // Statisches, im Röhrenglas geätztes Mess-Graticule (wird nur bei Resize gebaut)
        this.graticule = this.createCanvas();
        this.graticuleCtx = this.graticule.getContext('2d');

        this.width = 0;
        this.height = 0;
        this.pixelRatio = 1;         // Leinwandpixel je CSS-Pixel, für die Beschriftung
        this.divisions = DIVISIONS;  // Felder in der Breite
        this.configuredFftSize = 0;
        this.configuredSampleRate = 0;
        this.configuredTimeWindowMs = 0;
        this.timeDomainData = null;
        this.triggerFilterBuf = null;
        this.triggerTemplate = new Float32Array(CORR_POINTS); // letztes Bild, mittelwertfrei, Länge 1
        this.triggerWave = new Float32Array(CORR_POINTS);
        this.peakLevel = 0;          // nachgeführter Spitzenpegel
        this.autoGain = 1;
        this.timeDomainBytes = null;
        this.audioSampleRate = 48000;
        this.windowSampleCount = 0;
        this.captureCount = 0;
        this.triggerPosition = 0;
        this.triggered = false;
        this.signalRms = 0;

        this.columnMin = new Float32Array(0);
        this.columnMax = new Float32Array(0);
        this.columnTop = new Int16Array(0);
        this.columnBottom = new Int16Array(0);
        this.columnMid = new Int16Array(0);
        this.columnEnergy = new Float32Array(0);
        this.colColor = new Uint8Array(0);
        this.colAlphaHalo = new Uint8Array(0);
        this.colAlphaCore = new Uint8Array(0);
        this.colAlphaTurn = new Uint8Array(0);
        this.colAlphaPlateau = new Uint8Array(0);
        this.colSegTop = new Int16Array(0);
        this.colSpan = new Int16Array(0);
        this.dwellLut = new Float64Array(0);
        this.yMargin = 0;
        this.yUsable = 1;
        this.scale = 1;              // Bühnenhöhe im Verhältnis zum normalen Fenster
        this.dotScale = 1;

        this.stepAccumulator = 0;
        this.forceStep = true;
        this.fadeSeconds = 0;        // Zeit seit dem letzten Verblassen der Spur
        this.memorySeconds = 0;      // dasselbe für das Nachleuchten
        this.memoryDeposit = 0;      // Anteil der Spur, der in diesem Schritt ins Nachleuchten übergeht
        this.sweepActive = false;
        this.sweepPhase = 0;
        this.beamX = 0;
        this.beamY = 0;
        this.hasCurrentTrace = false;
        this.hasMemory = false;
        this.activeIdleFade = 0;
        this.idleElapsed = 0;

        this.colorKey = '';
        this.baseRgb = [85, 255, 85];
        this.coreColors = new Array(COLOR_LUT_SIZE);
        this.haloColors = new Array(COLOR_LUT_SIZE);
        this.offscreenStyle = { color: '', alpha: -1 };
        this.bloomStyle = { color: '', alpha: -1 };
        this.randomState = 0x6d2b79f5;

        this.sparks = [];
        this.sparkCursor = 0;
        this.sparkDebt = 0;          // angesammelter Bruchteil des nächsten Funkens
        this.hasActiveSparks = false;
        this.fillSparkPool();

        this.resize(width, height);
    }

    getOptions() {
        return { ...this.options };
    }

    setOptions(options = {}) {
        if (!options || typeof options !== 'object') return;

        const prevTriggerMode = this.options.triggerMode;
        const prevTimeWindowMs = this.options.timeWindowMs;
        const prevSparkCount = this.options.sparkCount;

        for (const key of OPTION_KEYS) {
            if (has(options, key) && options[key] !== undefined) {
                this.userOptions[key] = options[key];
            }
        }
        this.options = resolveOptions(this.userOptions);
        this.userOptions = { ...this.options };

        if (this.options.persistence <= 0.001 && this.hasMemory) {
            this.hasMemory = false;
            this.clearSurface(this.memoryCtx, this.memory);
        }

        if (this.options.bloom <= 0.001) {
            this.clearSurface(this.bloomCtx, this.bloom);
        }

        if (this.options.sparkCount !== prevSparkCount) this.fillSparkPool();
        if (this.options.beamMode !== 'sparks') this.killSparks();

        if (prevTriggerMode !== this.options.triggerMode && this.options.triggerMode === 'auto') {
            this.captureCount = 0;
        }

        if (prevTimeWindowMs !== this.options.timeWindowMs && this.colorKey) this.buildGraticule();
        if (prevTimeWindowMs !== this.options.timeWindowMs && this.configuredFftSize > 0) {
            this.updateWindowSampleCount();
            if (this.sweepActive && this.timeDomainData) {
                this.buildSweepRaster();
                this.beamY = this.getSweepY(this.beamX);
            }
        }
    }

    // Ein kleinerer Vorrat behält die jüngsten Funken, die ältesten fallen weg.
    fillSparkPool() {
        const { sparkCount } = this.options;
        const alive = this.sparks.filter((spark) => spark.life > 0).sort((a, b) => b.life - a.life);
        this.sparks = Array.from({ length: sparkCount }, (_, i) => alive[i] ?? { x: 0, y: 0, vx: 0, vy: 0, life: 0, decay: 0 });
        this.sparkCursor = 0;
        this.sparkDebt = 0;
    }

    killSparks() {
        for (const spark of this.sparks) spark.life = 0;
        this.sparkDebt = 0;
        this.hasActiveSparks = false;
    }

    copySurface(source) {
        if (!source || source.width <= 0 || source.height <= 0) return null;
        const copy = this.createCanvas();
        copy.width = source.width;
        copy.height = source.height;
        copy.getContext('2d').drawImage(source, 0, 0);
        return copy;
    }

    clearSurface(ctx, surface) {
        if (!surface || surface.width <= 0 || surface.height <= 0) return;
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.shadowBlur = 0;
        ctx.clearRect(0, 0, surface.width, surface.height);
        ctx.restore();
    }

    allocateRaster(width) {
        if (this.columnMid.length === width) return;
        this.columnMin = new Float32Array(width);
        this.columnMax = new Float32Array(width);
        this.columnTop = new Int16Array(width);
        this.columnBottom = new Int16Array(width);
        this.columnMid = new Int16Array(width);
        this.columnEnergy = new Float32Array(width);
        this.colColor = new Uint8Array(width);
        this.colAlphaHalo = new Uint8Array(width);
        this.colAlphaCore = new Uint8Array(width);
        this.colAlphaTurn = new Uint8Array(width);
        this.colAlphaPlateau = new Uint8Array(width);
        this.colSegTop = new Int16Array(width);
        this.colSpan = new Int16Array(width);
    }

    // Höhenabhängige Tabellen: Wertebereich der Spur und Verweildauer-Energie (pow() je Spalte -> Lookup)
    buildHeightTables(height) {
        const margin = Math.min(6, Math.floor(height * 0.04));
        this.yMargin = margin;
        this.yUsable = Math.max(1, height - margin * 2);
        // Auf der hohen Vollbildbühne wachsen Funken und Brennfleck mit, sonst gingen sie unter.
        this.scale = clamp(height / 270, 0.6, 4);
        this.dotScale = Math.sqrt(this.scale);
        const size = Math.max(0, height) + 2;
        if (this.dwellLut.length !== size) {
            this.dwellLut = new Float64Array(size);
            for (let d = 0; d < size; d++) this.dwellLut[d] = Math.pow(1 / (1 + d * 0.22), 0.62);
        }
    }

    resize(newWidth, newHeight) {
        const width = Math.max(0, Math.floor(newWidth));
        const height = Math.max(0, Math.floor(newHeight));
        if (width === this.width && height === this.height) return;

        const oldWidth = this.offscreen.width;
        const prevTrace = (this.hasCurrentTrace && this.width > 0 && this.height > 0)
            ? this.copySurface(this.offscreen)
            : null;
        const prevMemory = (this.hasMemory && this.width > 0 && this.height > 0)
            ? this.copySurface(this.memory)
            : null;

        this.width = width;
        this.height = height;

        this.offscreen.width = width;
        this.offscreen.height = height;
        this.memory.width = width;
        this.memory.height = height;
        this.bloom.width = Math.max(1, Math.ceil(width * BLOOM_SCALE));
        this.bloom.height = Math.max(1, Math.ceil(height * BLOOM_SCALE));
        this.graticule.width = width;
        this.graticule.height = height;

        this.offscreenCtx.imageSmoothingEnabled = false;
        this.memoryCtx.imageSmoothingEnabled = true;
        this.bloomCtx.imageSmoothingEnabled = true;

        this.allocateRaster(width);
        this.buildHeightTables(height);

        if (width > 0 && height > 0) {
            if (prevTrace) {
                this.offscreenCtx.drawImage(
                    prevTrace, 0, 0, prevTrace.width, prevTrace.height,
                    0, 0, width, height
                );
            }
            if (prevMemory) {
                this.memoryCtx.drawImage(
                    prevMemory, 0, 0, prevMemory.width, prevMemory.height,
                    0, 0, width, height
                );
            }
            if (this.colorKey) {
                this.buildGraticule();
            }
        }

        if (oldWidth > 0 && width > 0) {
            this.beamX = clamp(this.beamX * (width / oldWidth), 0, width - 1);
        } else {
            this.beamX = 0;
        }

        if (this.sweepActive && this.timeDomainData) {
            this.buildSweepRaster();
        }
        this.beamY = this.sweepActive ? this.getSweepY(this.beamX) : Math.floor(height * MIDDLE);
        this.killSparks();
        this.forceStep = true;
    }

    clear() {
        this.triggerPosition = 0;
        this.triggered = false;
        this.captureCount = 0;
        this.signalRms = 0;
        this.peakLevel = 0;
        if (this.timeDomainData) this.timeDomainData.fill(0);
        this.columnMin.fill(0);
        this.columnMax.fill(0);
        this.columnTop.fill(0);
        this.columnBottom.fill(0);
        this.columnMid.fill(0);
        this.columnEnergy.fill(0);
        this.sweepActive = false;
        this.sweepPhase = 0;
        this.beamX = 0;
        this.beamY = Math.floor(this.height * MIDDLE);
        this.hasCurrentTrace = false;
        this.hasMemory = false;
        this.activeIdleFade = 0;
        this.idleElapsed = 0;
        this.stepAccumulator = 0;
        this.forceStep = true;
        this.killSparks();
        this.clearSurface(this.offscreenCtx, this.offscreen);
        this.clearSurface(this.memoryCtx, this.memory);
        this.clearSurface(this.bloomCtx, this.bloom);
    }

    nextRandom() {
        let value = this.randomState;
        value ^= value << 13;
        value ^= value >>> 17;
        value ^= value << 5;
        this.randomState = value >>> 0;
        return this.randomState / 0x100000000;
    }

    prepareColors(lineColor) {
        if (!lineColor || lineColor === this.colorKey) return;
        this.colorKey = lineColor;

        const [rBase, gBase, bBase] = parseColor(lineColor);
        this.baseRgb = [rBase, gBase, bBase];

        // 32-stufige Phosphor-Farbtemperatur-Kurve:
        // Niedrige Energie (schnelle Flanken) -> tief gesättigtes Phosphor-Primärlicht
        // Hohe Energie (flache Verweildauer / Umkehrpunkte) -> weißglühender Kathodenkern
        for (let i = 0; i < COLOR_LUT_SIZE; i++) {
            const t = i / (COLOR_LUT_SIZE - 1);
            const hotness = Math.pow(t, 1.55) * 0.92;
            const saturationBoost = Math.sin(t * Math.PI) * 28;

            const r = clamp(Math.round(rBase + (255 - rBase) * hotness + (rBase > 180 ? saturationBoost : 0)), 0, 255);
            const g = clamp(Math.round(gBase + (255 - gBase) * hotness + (gBase > 180 ? saturationBoost : 0)), 0, 255);
            const b = clamp(Math.round(bBase + (255 - bBase) * hotness + (bBase > 180 ? saturationBoost : 0)), 0, 255);
            this.coreColors[i] = `rgb(${r}, ${g}, ${b})`;

            const hr = clamp(Math.round(rBase * (0.65 + 0.35 * t) + (255 - rBase) * (t * 0.25)), 0, 255);
            const hg = clamp(Math.round(gBase * (0.65 + 0.35 * t) + (255 - gBase) * (t * 0.25)), 0, 255);
            const hb = clamp(Math.round(bBase * (0.65 + 0.35 * t) + (255 - bBase) * (t * 0.25)), 0, 255);
            this.haloColors[i] = `rgb(${hr}, ${hg}, ${hb})`;
        }

        if (this.width > 0 && this.height > 0) {
            this.buildGraticule();
        }
    }

    // Ein Feld ist überall ein Zehntel der Zeitbasis. Schmale Bildschirme zeigen weniger Felder statt
    // derselben Zeit auf einem Viertel der Breite, sonst wird der Strahl auf dem Handy zum Farbband.
    updateDivisions() {
        const divisions = clamp(2 * Math.round(this.width / this.pixelRatio / 130), 4, DIVISIONS);
        if (divisions === this.divisions) return;
        this.divisions = divisions;
        this.colorKey = '';          // Raster neu zeichnen
        this.updateWindowSampleCount();
    }

    // Raster in Feldern. Nach unten läuft es aus, damit die Frequenzbalken frei bleiben.
    buildGraticule() {
        const ctx = this.graticuleCtx;
        const { width: w, height: h } = this;
        if (w <= 0 || h <= 0) return;

        ctx.clearRect(0, 0, w, h);
        const [r, g, b] = this.baseRgb.map((value) => Math.round(value + (255 - value) * 0.25));
        const color = (alpha) => `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        const middle = Math.round(h * MIDDLE);
        const field = h * FULL_SCALE / 4;                 // vier Felder nach oben und unten
        const last = Math.min(h, middle + field * 3);

        const { divisions } = this;
        for (let i = 1; i < divisions; i++) {
            const x = Math.round(w * i / divisions);
            for (let y = 0; y < last; y += 4) {           // gepunktet: ein Pixel an, drei aus
                ctx.fillStyle = color((i === divisions / 2 ? 0.34 : 0.2) * clamp01((last - y) / (field * 1.5)));
                ctx.fillRect(x, y, 1, 1);
            }
        }
        for (let i = -3; i <= 2; i++) {
            if (i === 0) continue;
            ctx.fillStyle = color(i > 0 ? 0.12 : 0.18);
            for (let x = 0; x < w; x += 4) ctx.fillRect(x, Math.round(middle + i * field), 1, 1);
        }

        // Mittellinie mit fünf Teilstrichen je Feld wie beim Tektronix 465
        ctx.fillStyle = color(0.2);
        ctx.fillRect(0, middle, w, 1);
        for (let i = 0; i <= divisions * 5; i++) {
            const half = i % 5 === 0 ? 4 : 2;
            ctx.fillStyle = color(i % 5 === 0 ? 0.4 : 0.24);
            ctx.fillRect(Math.min(w - 1, Math.round(w * i / (divisions * 5))), middle - half, 1, half * 2 + 1);
        }

        const size = Math.round(17 * this.pixelRatio);
        ctx.font = `${size}px "VT323", monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillStyle = color(0.95);
        ctx.fillText(`${(this.options.timeWindowMs / DIVISIONS).toFixed(1)} ms/DIV`, w - size * 0.6, size * 0.4);
    }

    updateWindowSampleCount() {
        const fftSize = this.configuredFftSize;
        if (fftSize <= 0) return;
        const maxWindow = fftSize > 128 ? fftSize - 64 : Math.max(16, fftSize - 4);
        const visibleMs = this.options.timeWindowMs * this.divisions / DIVISIONS;
        const requestedSamples = Math.round(this.audioSampleRate * (visibleMs / 1000));
        this.windowSampleCount = Math.min(maxWindow, Math.max(64, requestedSamples));
        this.configuredTimeWindowMs = this.options.timeWindowMs;
    }

    configureAnalyser(analyser, audioCtx) {
        if (!analyser || !audioCtx) return false;
        const fftSize = analyser.fftSize || 2048;
        const sampleRate = Number.isFinite(audioCtx.sampleRate) ? audioCtx.sampleRate : 48000;
        const sizeChanged = fftSize !== this.configuredFftSize || sampleRate !== this.configuredSampleRate;

        if (sizeChanged) {
            this.configuredFftSize = fftSize;
            this.configuredSampleRate = sampleRate;
            this.audioSampleRate = sampleRate;
            if (!this.timeDomainData || this.timeDomainData.length !== fftSize) {
                this.timeDomainData = new Float32Array(fftSize);
                this.triggerFilterBuf = new Float32Array(fftSize);
                this.timeDomainBytes = null;
            }
            this.updateWindowSampleCount();
        } else if (this.configuredTimeWindowMs !== this.options.timeWindowMs) {
            this.updateWindowSampleCount();
        }

        return true;
    }

    captureWaveform(analyser, dt = DEFAULT_FRAME_INTERVAL) {
        const data = this.timeDomainData;
        const trigBuf = this.triggerFilterBuf;
        if (!analyser || !data || !trigBuf) return false;

        if (typeof analyser.getFloatTimeDomainData === 'function') {
            analyser.getFloatTimeDomainData(data);
        } else if (typeof analyser.getByteTimeDomainData === 'function') {
            if (!this.timeDomainBytes) this.timeDomainBytes = new Uint8Array(data.length);
            analyser.getByteTimeDomainData(this.timeDomainBytes);
            for (let i = 0; i < data.length; i++) {
                data[i] = (this.timeDomainBytes[i] - 128) / 128;
            }
        } else {
            return false;
        }

        // 1. DC-Offset-Entfernung & RMS-Energiemessung
        let mean = 0;
        for (let i = 0; i < data.length; i++) mean += data[i];
        mean /= data.length;

        let sumSq = 0;
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
            const v = data[i] - mean;
            data[i] = v;
            sumSq += v * v;
            const av = Math.abs(v);
            if (av > peak) peak = av;
        }
        this.signalRms = Math.sqrt(sumSq / data.length);
        this.followLevel(peak, dt);

        if (this.options.triggerMode === 'free' || peak < SILENCE) {
            this.triggerPosition = 0;
            this.triggered = false;
        } else {
            // HF-Reject: Der Trigger hört auf das Signal hinter einem einpoligen Tiefpass, damit Rauschen,
            // Oberwellen und PWM-Spitzen das Bild nicht verwackeln.
            let lowPass = data[0];
            for (let i = 0; i < data.length; i++) {
                lowPass += (data[i] - lowPass) * 0.22;
                trigBuf[i] = lowPass;
            }
            this.triggerPosition = this.findTrigger();
            this.triggered = true;
        }

        this.captureCount++;
        this.buildSweepRaster();
        return true;
    }

    // Spitzenpegel der letzten Sekunden: springt sofort hoch, sinkt langsam. Stille lässt ihn stehen.
    followLevel(peak, dt) {
        if (peak < SILENCE) return;
        if (peak >= this.peakLevel || this.captureCount === 0) this.peakLevel = peak;
        else this.peakLevel += (peak - this.peakLevel) * (1 - Math.exp(-dt / AUTO_RELEASE_SECONDS));
        this.autoGain = clamp(AUTO_TARGET / this.peakLevel, ...AUTO_LIMITS);
    }

    // Beginn des Bildausschnitts. Das erste Bild startet am steilsten steigenden Nulldurchgang. Jedes
    // weitere sucht die Stelle, an der die Welle dem letzten Bild am ähnlichsten sieht, erst grob, dann
    // genau. So bleibt ein mehrstimmiges Stück stehen, auch wenn seine Nulldurchgänge wandern.
    findTrigger() {
        const signal = this.triggerFilterBuf;
        const { triggerWave: wave, triggerTemplate: template } = this;
        const last = Math.max(1, signal.length - this.windowSampleCount - 2);
        const stride = Math.max(1, Math.floor(this.windowSampleCount / CORR_POINTS));
        const isFirst = this.captureCount === 0;
        let peak = EPSILON;
        for (let i = 0; i < signal.length; i++) peak = Math.max(peak, Math.abs(signal[i]));

        const load = (at) => {
            let mean = 0;
            for (let k = 0; k < CORR_POINTS; k++) mean += wave[k] = signal[Math.min(signal.length - 1, at + k * stride)];
            mean /= CORR_POINTS;
            let power = EPSILON;
            for (let k = 0; k < CORR_POINTS; k++) {
                wave[k] -= mean;
                power += wave[k] * wave[k];
            }
            return 1 / Math.sqrt(power);
        };
        const score = (at) => {
            const rise = (signal[Math.min(signal.length - 1, at + 8)] - signal[Math.max(0, at - 8)]) / (2 * peak);
            const isCrossing = Math.max(0, rise) * Math.max(0, 1 - Math.abs(signal[at]) / (peak * 0.5));
            const early = 0.03 * at / last;
            if (isFirst) return isCrossing - early;
            const norm = load(at);
            let match = 0;
            for (let k = 0; k < CORR_POINTS; k++) match += wave[k] * template[k];
            return match * norm + ZERO_CROSSING_BONUS * isCrossing - early;
        };

        let best = 1;
        let bestScore = -Infinity;
        const search = (from, to, step) => {
            for (let at = from; at <= to; at += step) {
                const value = score(at);
                if (value > bestScore) [best, bestScore] = [at, value];
            }
        };
        search(1, last, isFirst ? 1 : TRIGGER_STRIDE);
        if (!isFirst) search(Math.max(1, best - TRIGGER_STRIDE + 1), Math.min(last, best + TRIGGER_STRIDE - 1), 1);

        const norm = load(best);
        let power = EPSILON;
        for (let k = 0; k < CORR_POINTS; k++) {
            template[k] = isFirst ? wave[k] * norm : template[k] * TRIGGER_MEMORY + wave[k] * norm * (1 - TRIGGER_MEMORY);
            power += template[k] * template[k];
        }
        const scale = 1 / Math.sqrt(power);
        for (let k = 0; k < CORR_POINTS; k++) template[k] *= scale;

        // Liegt hier ein steigender Nulldurchgang, zählt er auf den Bruchteil eines Samples genau.
        for (const at of [best, best + 1]) {
            if (signal[at - 1] <= 0 && signal[at] > 0) return at - 1 + signal[at - 1] / (signal[at - 1] - signal[at]);
        }
        return best;
    }

    // Kubische Catmull-Rom-Interpolation + dezenter analoger Transienten-Overshoot
    sampleInterpolated(position) {
        const data = this.timeDomainData;
        const maxIdx = data.length - 1;
        const i1 = clamp(Math.floor(position), 0, maxIdx);
        const frac = position - i1;

        const i0 = Math.max(0, i1 - 1);
        const i2 = Math.min(maxIdx, i1 + 1);
        const i3 = Math.min(maxIdx, i1 + 2);

        const y0 = data[i0];
        const y1 = data[i1];
        const y2 = data[i2];
        const y3 = data[i3];

        const c0 = y1;
        const c1 = 0.5 * (y2 - y0);
        const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
        const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);

        const cubic = ((c3 * frac + c2) * frac + c1) * frac + c0;
        // Dezentes analoges RC-Hochpass-Überschwingen an harten Rechteck-/Sägezahn-Kanten
        const stepAccent = (y2 - y1) * 0.045;
        return cubic + stepAccent;
    }

    // Bildhöhen je Einheit Signal
    verticalGain() {
        const { gain, gainMode } = this.options;
        return gain * FULL_SCALE * (gainMode === 'auto' ? this.autoGain : 1);
    }

    valueToY(value) {
        if (this.offscreen.height <= 2) return 0;
        // Thermisches Rauschen des Verstärkers, etwa ein Viertelpixel: Damit lebt auch die Nulllinie.
        const noise = (this.nextRandom() - 0.5) * 0.5;
        const normalized = clamp01(MIDDLE - value * this.verticalGain());
        return this.yMargin + clamp(Math.round(normalized * this.yUsable + noise), 0, this.yUsable);
    }

    buildSweepRaster() {
        const width = this.offscreen.width;
        const data = this.timeDomainData;
        if (!data || width <= 0 || this.windowSampleCount <= 0) return;

        const start = this.triggerPosition;
        const samplesPerCol = this.windowSampleCount / width;
        let vStart = this.sampleInterpolated(start);

        for (let x = 0; x < width; x++) {
            const posStart = start + x * samplesPerCol;
            const posEnd = posStart + samplesPerCol;

            const firstIdx = clamp(Math.ceil(posStart), 0, data.length - 1);
            const lastIdx = clamp(Math.floor(posEnd), 0, data.length - 1);

            const vMid = this.sampleInterpolated(posStart + samplesPerCol * 0.5);
            const vEnd = this.sampleInterpolated(posEnd);

            let minimum = Math.min(vStart, vMid, vEnd);
            let maximum = Math.max(vStart, vMid, vEnd);

            for (let i = firstIdx; i <= lastIdx; i++) {
                const v = data[i];
                if (v < minimum) minimum = v;
                if (v > maximum) maximum = v;
            }

            vStart = vEnd;

            this.columnMin[x] = minimum;
            this.columnMax[x] = maximum;

            const topY = this.valueToY(maximum);
            const bottomY = this.valueToY(minimum);
            const midY = this.valueToY((minimum + maximum) * 0.5);

            this.columnTop[x] = Math.min(topY, bottomY);
            this.columnBottom[x] = Math.max(topY, bottomY);
            this.columnMid[x] = midY;
        }
    }

    getSweepY(x) {
        if (this.columnMid.length === 0) return Math.floor(this.height * MIDDLE);
        return this.columnMid[clamp(Math.round(x), 0, this.columnMid.length - 1)];
    }

    fadePhosphorSurfaces(dt, isActive) {
        if (!this.hasCurrentTrace && !this.hasMemory) return;

        const persistence = this.options.persistence;
        const memoryActive = persistence > 0.001;
        const bloomActive = this.options.bloom > 0.001;
        const idleClearSeconds = persistence <= 0.5
            ? IDLE_CLEAR_SECONDS
            : IDLE_CLEAR_SECONDS + (persistence - 0.5) * 3.5;

        if (!isActive) {
            this.idleElapsed += dt;
            // Verhindert dauerhafte 8-Bit-Alpha-Geisterreste durch destination-out-Rundung
            if (this.idleElapsed >= idleClearSeconds && this.activeIdleFade <= 0) {
                this.hasCurrentTrace = false;
                this.hasMemory = false;
                this.clearSurface(this.offscreenCtx, this.offscreen);
                this.clearSurface(this.memoryCtx, this.memory);
                this.clearSurface(this.bloomCtx, this.bloom);
                return;
            }
        } else {
            this.idleElapsed = 0;
        }

        // Zweistufiges P31/P11-Phosphor-Abklingen:
        const fastRate = getFastFadeRate(persistence);
        const slowRate = getSlowFadeRate(persistence);

        this.fadeSeconds += dt;
        const fastFade = 1 - Math.exp(-fastRate * (isActive ? 1 : 8.5 / 16.5) * this.fadeSeconds);

        this.memorySeconds += dt;
        const slowFade = Math.min(0.6, 1 - Math.exp(-slowRate * (isActive ? 1 : 1.25) * this.memorySeconds));
        this.memoryDeposit = 0;

        const bloomFade = clamp(1 - Math.exp(-18.0 * dt), 0.15, 0.55);

        if (this.offscreen.width > 0 && this.offscreen.height > 0) {
            if (fastFade >= LEAST_FADE) {
                this.fadeSeconds = 0;
                this.offscreenCtx.save();
                this.offscreenCtx.globalCompositeOperation = 'destination-out';
                this.offscreenCtx.fillStyle = getFadeStyle(Math.min(0.7, fastFade));
                this.offscreenCtx.fillRect(0, 0, this.offscreen.width, this.offscreen.height);
                this.offscreenCtx.restore();
            }

            if (memoryActive && slowFade >= LEAST_MEMORY_FADE) {
                this.memorySeconds = 0;
                // Ablagern und Verblassen halten sich die Waage: gleiche Helligkeit bei jeder Bildrate
                this.memoryDeposit = clamp01(MEMORY_DEPOSIT_AT_60HZ * slowFade / (1 - Math.exp(-slowRate / 60)));
                this.memoryCtx.save();
                this.memoryCtx.globalCompositeOperation = 'destination-out';
                this.memoryCtx.fillStyle = getFadeStyle(slowFade);
                this.memoryCtx.fillRect(0, 0, this.memory.width, this.memory.height);
                this.memoryCtx.restore();
            }

            if (bloomActive) {
                this.bloomCtx.save();
                this.bloomCtx.globalCompositeOperation = 'destination-out';
                this.bloomCtx.fillStyle = getFadeStyle(bloomFade);
                this.bloomCtx.fillRect(0, 0, this.bloom.width, this.bloom.height);
                this.bloomCtx.restore();
            }
        }
    }

    burnPhosphorTrace(dt) {
        const width = this.offscreen.width;
        const height = this.offscreen.height;
        if (width <= 0 || height <= 0) return;

        const ctx = this.offscreenCtx;
        const bCtx = this.bloomCtx;
        const bScaleX = this.bloom.width / width;
        const bScaleY = this.bloom.height / height;
        const oState = this.offscreenStyle;
        const bState = this.bloomStyle;

        const beamMode = this.options.beamMode;
        const showBeam = beamMode !== 'off';
        const bloomActive = this.options.bloom > 0.001;

        // Stroboskopischer Kathoden-Fokusstrahl wandert sichtbar über die Welle (~2.1 Sweeps/Sek),
        // während die gesamte getriggerte Welle mit echter Verweildauer-Physik den Phosphor anregt.
        if (showBeam) {
            const sweepRate = 2.15 + clamp01(this.signalRms * 1.8) * 0.85;
            this.sweepPhase = (this.sweepPhase + dt * sweepRate) % 1;
            this.beamX = this.sweepPhase * (width - 1);
            this.beamY = this.getSweepY(this.beamX);
        }

        const beamCol = Math.round(this.beamX);
        const cometLength = Math.max(18, Math.round(width * 0.14));

        const columnTop = this.columnTop;
        const columnBottom = this.columnBottom;
        const columnMid = this.columnMid;
        const columnEnergy = this.columnEnergy;
        const dwellLut = this.dwellLut;
        const colColor = this.colColor;
        const aHalo = this.colAlphaHalo;
        const aCore = this.colAlphaCore;
        const aTurn = this.colAlphaTurn;
        const aPlateau = this.colAlphaPlateau;
        const colSegTop = this.colSegTop;
        const colSpan = this.colSpan;

        if (bloomActive) {
            bCtx.save();
            bCtx.globalCompositeOperation = 'source-over';
            bState.color = '';
            bState.alpha = -1;
        }

        // Durchlauf 1: Parameter je Spalte bestimmen, Bloom einspeisen
        for (let x = 0; x < width; x++) {
            const top = columnTop[x];
            const bottom = columnBottom[x];
            const mid = columnMid[x];

            const prevTop = x > 0 ? columnTop[x - 1] : top;
            const prevBottom = x > 0 ? columnBottom[x - 1] : bottom;
            const prevMid = x > 0 ? columnMid[x - 1] : mid;

            // Lückenlose vertikale Verbindung zwischen Spalte x-1 und x
            const segTop = Math.min(top, prevBottom);
            const segBottom = Math.max(bottom, prevTop);
            const span = Math.max(1, segBottom - segTop + 1);
            const deltaY = Math.max(bottom - top, Math.abs(mid - prevMid), span - 1);

            // ECHTE CRT-PHYSIK (Z-Modulation / Dwell-Time):
            const dwellEnergy = deltaY < dwellLut.length
                ? dwellLut[deltaY]
                : Math.pow(1 / (1 + deltaY * 0.22), 0.62);

            const distBehindBeam = (beamCol - x + width) % width;
            const cometBoost = showBeam && distBehindBeam < cometLength
                ? Math.pow(1 - distBehindBeam / cometLength, 2.2) * 0.38
                : 0;

            const totalEnergy = clamp01(dwellEnergy * (showBeam ? 0.86 : 0.96) + cometBoost);
            columnEnergy[x] = totalEnergy;

            const colorIdx = clamp(Math.round(totalEnergy * (COLOR_LUT_SIZE - 1)), 0, COLOR_LUT_SIZE - 1);
            colColor[x] = colorIdx;
            colSegTop[x] = segTop;
            colSpan[x] = span;

            // Lagenmerkmale: Alpha als Index in 1/32-Schritten (so quantisiert auch applyDrawStyle)
            aHalo[x] = totalEnergy > 0.28 ? Math.round(clamp01((totalEnergy - 0.22) * 0.42) * 32) : NO_LAYER;
            if (span > 2) {
                const edgeAlpha = clamp(0.11 + Math.pow(totalEnergy, 1.15) * 0.89, 0.11, 1.0);
                aCore[x] = Math.round(clamp01(edgeAlpha) * 32);
                aTurn[x] = Math.round(clamp01(clamp(edgeAlpha * 1.45, 0.28, 0.96)) * 32);
                aPlateau[x] = NO_LAYER;
            } else {
                aCore[x] = NO_LAYER;
                aTurn[x] = NO_LAYER;
                aPlateau[x] = Math.round(clamp01(totalEnergy * 0.95) * 32);
            }

            // Optisches Halation-Blooming ins Viertel-Auflösungs-Canvas einspeisen, mittig auf dem
            // Spurabschnitt (Spalte x-1 -> x), nicht ab seinem Mittelpunkt nach unten
            if (bloomActive && (x & 1) === 0 && totalEnergy > 0.24) {
                const bloomHeight = Math.max(2, Math.ceil(span * bScaleY));
                const bloomX = Math.floor(x * bScaleX) - 1;
                const bloomY = Math.round((segTop + (span - 1) * 0.5) * bScaleY - bloomHeight * 0.5);
                applyDrawStyle(bCtx, bState, this.coreColors[colorIdx], totalEnergy * 0.55);
                bCtx.fillRect(bloomX, bloomY, 2, bloomHeight);
            }
        }

        if (bloomActive) bCtx.restore();

        // Durchlauf 2: Spur lagenweise zeichnen (Korona -> Kern -> Umkehrpunkte -> Plateau).
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        oState.color = '';
        oState.alpha = -1;

        const halo = this.haloColors;
        const core = this.coreColors;

        for (let x = 0; x < width; x++) {
            const a = aHalo[x];
            if (a === NO_LAYER) continue;
            const color = halo[colColor[x]];
            if (oState.color !== color) { oState.color = color; ctx.fillStyle = color; }
            if (oState.alpha !== a) { oState.alpha = a; ctx.globalAlpha = a / 32; }
            ctx.fillRect(x, colSegTop[x] - 1, 1, colSpan[x] + 2);
        }

        for (let x = 0; x < width; x++) {
            const a = aCore[x];
            if (a === NO_LAYER) continue;
            const color = core[colColor[x]];
            if (oState.color !== color) { oState.color = color; ctx.fillStyle = color; }
            if (oState.alpha !== a) { oState.alpha = a; ctx.globalAlpha = a / 32; }
            ctx.fillRect(x, colSegTop[x], 1, colSpan[x]);
        }

        // Umkehrpunkt-Aufhellung an lokalen Extrema
        for (let x = 0; x < width; x++) {
            const a = aTurn[x];
            if (a === NO_LAYER) continue;
            const color = core[clamp(colColor[x] + 7, 0, COLOR_LUT_SIZE - 1)];
            if (oState.color !== color) { oState.color = color; ctx.fillStyle = color; }
            if (oState.alpha !== a) { oState.alpha = a; ctx.globalAlpha = a / 32; }
            const top = columnTop[x];
            ctx.fillRect(x, top, 1, 2);
            ctx.fillRect(x, Math.max(top, columnBottom[x] - 1), 1, 2);
        }

        // Flache Plateaus (vermeidet Doppel-Draws)
        for (let x = 0; x < width; x++) {
            const a = aPlateau[x];
            if (a === NO_LAYER) continue;
            const color = core[Math.min(COLOR_LUT_SIZE - 1, colColor[x] + 5)];
            if (oState.color !== color) { oState.color = color; ctx.fillStyle = color; }
            if (oState.alpha !== a) { oState.alpha = a; ctx.globalAlpha = a / 32; }
            ctx.fillRect(x, columnMid[x], 1, 2);
        }

        ctx.restore();

        // Die frische Spur lagert sich im langsamer abklingenden Nachleuchten ab.
        if (this.options.persistence <= 0.001) {
            this.hasMemory = false;
        } else if (this.memoryDeposit > 0) {
            this.memoryCtx.save();
            this.memoryCtx.globalCompositeOperation = 'lighter';
            this.memoryCtx.globalAlpha = this.memoryDeposit;
            this.memoryCtx.drawImage(this.offscreen, 0, 0);
            this.memoryCtx.restore();
            this.hasMemory = true;
        }

        this.hasCurrentTrace = true;
        this.activeIdleFade = 1;
        this.idleElapsed = 0;

        if (beamMode === 'sparks') this.emitSparks(dt);
    }

    // Der Strahl verliert Funken auf dem Stück, das er in diesem Schritt überstrichen hat. An steilen
    // Flanken sprühen sie, auf ruhigen Strecken glimmen nur wenige nach.
    emitSparks(dt) {
        if (this.peakLevel < SILENCE || this.signalRms < SILENCE / 4) return;
        const { width, height } = this.offscreen;
        const { sparkCount } = this.options;
        const window = Math.max(2, Math.ceil(width * dt * 2.5));
        const beam = Math.round(this.beamX);
        const steepAt = (column) => clamp01(this.colSpan[column] / (height * 0.2));
        const draw = () => (beam - Math.floor(this.nextRandom() * window) + width) % width;

        let steepest = 0;
        for (let i = 0; i < window; i++) steepest = Math.max(steepest, steepAt((beam - i + width) % width));
        this.sparkDebt = Math.min(sparkCount, this.sparkDebt + sparkCount / SPARK_SECONDS * dt * (0.6 + 0.5 * steepest));

        for (; this.sparkDebt >= 1; this.sparkDebt--) {
            let x = draw();
            for (let i = 0; i < 2; i++) {            // von drei Spalten gewinnt die steilste
                const other = draw();
                if (this.colSpan[other] > this.colSpan[x]) x = other;
            }
            const steep = steepAt(x);
            const angle = this.nextRandom() * 2 * Math.PI;
            const speed = (24 + this.nextRandom() * (56 + 130 * steep)) * this.scale;
            const spark = this.sparks[this.sparkCursor];
            this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
            spark.x = x;
            spark.y = this.colSegTop[x] + this.nextRandom() * this.colSpan[x];
            spark.vx = Math.cos(angle) * speed - 40 * this.scale;
            spark.vy = Math.sin(angle) * speed - 30 * steep * this.scale;
            spark.life = 1;
            spark.decay = (0.65 + this.nextRandom() * 0.8) / SPARK_SECONDS;
        }
        this.hasActiveSparks = true;
    }

    updateSparks(deltaTime) {
        if (!this.hasActiveSparks) return;
        const drag = Math.exp(-3.2 * deltaTime);
        const gravity = 170 * this.scale * deltaTime;
        let anyAlive = false;

        for (const spark of this.sparks) {
            if (spark.life <= 0) continue;
            spark.vx *= drag;
            spark.vy = spark.vy * drag + gravity;
            spark.x += spark.vx * deltaTime;
            spark.y += spark.vy * deltaTime;
            spark.life -= spark.decay * deltaTime;
            if (spark.life <= 0 || spark.x < -4 || spark.y < -4 || spark.y > this.offscreen.height + 4) spark.life = 0;
            else anyAlive = true;
        }
        this.hasActiveSparks = anyAlive;
    }

    // Funken als kurze Striche. Sie kühlen in wenigen Stufen von Weiß auf Phosphor ab; je Stufe genügt
    // ein Pfad, deshalb kosten auch 512 Funken kaum Zeit.
    drawSparks(ctx) {
        ctx.lineCap = 'round';
        for (let shade = 0; shade < SPARK_SHADES; shade++) {
            const heat = (shade + 0.5) / SPARK_SHADES;
            let isEmpty = true;
            for (const spark of this.sparks) {
                if (spark.life <= 0 || Math.min(SPARK_SHADES - 1, Math.floor(spark.life * SPARK_SHADES)) !== shade) continue;
                if (isEmpty) ctx.beginPath();
                isEmpty = false;
                ctx.moveTo(spark.x - spark.vx * SPARK_STREAK_SECONDS, spark.y - spark.vy * SPARK_STREAK_SECONDS);
                ctx.lineTo(spark.x, spark.y);
            }
            if (isEmpty) continue;
            ctx.strokeStyle = this.coreColors[Math.round(heat * (COLOR_LUT_SIZE - 1))];
            ctx.lineWidth = (1.2 + 0.9 * heat) * Math.sqrt(this.dotScale);
            ctx.globalAlpha = clamp01(0.25 + heat);
            ctx.stroke();
        }
    }

    drawBeamAndSparks(ctx, lineColor) {
        const showBeam = this.sweepActive && this.options.beamMode !== 'off';
        if (!showBeam && !this.hasActiveSparks) return;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        if (this.hasActiveSparks) this.drawSparks(ctx);

        if (showBeam) {
            const bx = this.beamX;
            const by = this.beamY;
            const dot = this.dotScale;
            const colIdx = clamp(Math.round(bx), 0, Math.max(0, this.width - 1));
            const localSlope = Math.abs(
                this.getSweepY(colIdx) - this.getSweepY(Math.max(0, colIdx - 3))
            );

            // 1. Weicher äußerer Elektronenlinsen-Halo
            ctx.globalAlpha = 0.24;
            ctx.fillStyle = lineColor;
            ctx.beginPath();
            ctx.arc(bx, by, 7.5 * dot, 0, Math.PI * 2);
            ctx.fill();

            // 2. Mittlere heiße Korona
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = this.coreColors[Math.max(0, COLOR_LUT_SIZE - 6)];
            ctx.beginPath();
            ctx.arc(bx, by, 3.2 * dot, 0, Math.PI * 2);
            ctx.fill();

            // 3. Anamorphotischer CRT-Horizontal-Streak & vertikaler Deflektions-Blitz
            const flareHeight = Math.min(this.height * 0.42, 7 + localSlope * 1.45);
            ctx.globalAlpha = 0.68;
            ctx.fillStyle = '#ffffff';
            const reach = Math.round(14 * dot);
            ctx.fillRect(Math.round(bx - reach), Math.round(by), reach * 2 + 1, 1);
            ctx.fillRect(
                Math.round(bx),
                Math.round(by - flareHeight * 0.5),
                1,
                Math.max(1, Math.round(flareHeight))
            );

            // 4. Inkandeszenter, weißglühender Kathoden-Brennspot
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(bx, by, 1.7 * dot, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    // Ein Simulationsschritt: Welle erfassen, Phosphor abklingen lassen, Spur einbrennen, Funken abwerfen.
    // Capture läuft vor dem Fade, damit auch ein fehlschlagender Capture den Idle-Pfad (mit Löschen) nimmt.
    simulate(dt, mayCapture, analyser) {
        const captured = mayCapture && this.captureWaveform(analyser, dt);
        this.fadePhosphorSurfaces(dt, captured);

        if (captured) {
            this.sweepActive = true;
            this.burnPhosphorTrace(dt);
        } else {
            this.sweepActive = false;
            this.activeIdleFade = Math.max(0, this.activeIdleFade - dt * 2.4);
        }
    }

    render(ctx, width, height, stateGetters, lineColor, deltaTime = DEFAULT_FRAME_INTERVAL, pixelRatio = 1) {
        width = Math.floor(width);
        height = Math.floor(height);
        if (!(width > 0) || !(height > 0)) return;
        if (this.width !== width || this.height !== height) {
            this.resize(width, height);
        }
        if (this.offscreen.width <= 0 || this.offscreen.height <= 0) return;
        if (pixelRatio !== this.pixelRatio) {
            this.pixelRatio = pixelRatio;
            this.colorKey = '';      // Raster neu beschriften
        }
        this.updateDivisions();

        const effectiveColor = PHOSPHOR_TINTS[this.options.phosphorTint] || lineColor || '#55ff55';
        this.prepareColors(effectiveColor);

        const getters = stateGetters || {};
        const trackData = getters.getTrackData ? getters.getTrackData() : null;
        // Unknown/endless SNDH durations use length = 0 but remain playable.
        const hasTrack = hasPlayableTrackData(trackData);
        const isPlaying = getters.getIsPlaying ? getters.getIsPlaying() : hasTrack;
        const analyser = getters.getAnalyserNode ? getters.getAnalyserNode() : null;
        const audioCtx = getters.getAudioContext ? getters.getAudioContext() : null;
        const mayCapture = hasTrack && isPlaying && this.configureAnalyser(analyser, audioCtx);
        const dt = Number.isFinite(deltaTime) ? clamp(deltaTime, 0.001, 0.1) : DEFAULT_FRAME_INTERVAL;

        // Auf schnellen Displays Schritte bündeln (>= MIN_STEP_SECONDS), Komposition läuft jeden Frame
        this.stepAccumulator += dt;
        if (this.forceStep || this.stepAccumulator >= MIN_STEP_SECONDS) {
            const stepDt = Math.min(this.stepAccumulator, 0.1);
            this.stepAccumulator = 0;
            this.forceStep = false;
            this.simulate(stepDt, mayCapture, analyser);
        }

        this.updateSparks(dt);
        this.compose(ctx, width, height, effectiveColor);
    }

    compose(ctx, width, height, lineColor) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // 1. Subtiles geätztes Innen-Graticule (leuchtet leicht mit, wenn die Röhre aktiv ist)
        const baseGrat = this.options.graticule;
        if (this.graticule.width > 0 && baseGrat > 0.001) {
            ctx.globalAlpha = clamp01(baseGrat + (baseGrat / 0.55) * 0.45 * this.activeIdleFade);
            ctx.drawImage(this.graticule, 0, 0);
        }

        if (this.hasMemory || this.hasCurrentTrace) {
            const prevSmooth = ctx.imageSmoothingEnabled;

            // 2. Weites optisches Röhrenglas-Halation (weiches bilineares Upscaling des 0.25x Buffers)
            if (this.options.bloom > 0.001) {
                ctx.imageSmoothingEnabled = true;
                ctx.globalAlpha = this.options.bloom;
                ctx.drawImage(
                    this.bloom,
                    0, 0, this.bloom.width, this.bloom.height,
                    0, 0, width, height
                );
            }

            // 3. Langzeit-Phosphoreszenz (Nachleucht-Schatten vergangener Perioden)
            const memoryAlpha = getMemoryAlpha(this.options.persistence);
            if (this.hasMemory && memoryAlpha > 0.001) {
                ctx.globalAlpha = memoryAlpha;
                ctx.drawImage(this.memory, 0, 0, width, height);
            }

            // 4. Gestochen scharfe 1:1-Elektronenstrahl-Hauptspur
            ctx.imageSmoothingEnabled = false;
            ctx.globalAlpha = 1.0;
            ctx.drawImage(this.offscreen, 0, 0, width, height);

            ctx.imageSmoothingEnabled = prevSmooth;
        }

        ctx.restore();

        // 5. Brennspot, Lensflare & ballistische Kathoden-Funken
        this.drawBeamAndSparks(ctx, lineColor);
    }
}

Oscilloscope.DEFAULT_OPTIONS = DEFAULT_OPTIONS;
Oscilloscope.PHOSPHOR_TINTS = PHOSPHOR_TINTS;
Oscilloscope.BEAM_MODES = BEAM_MODES;
Oscilloscope.TRIGGER_MODES = TRIGGER_MODES;
Oscilloscope.GAIN_MODES = GAIN_MODES;