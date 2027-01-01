// === js/visuals/components/fft-analyzer.js ===
// Frequenzbalken wie auf einem Messgerät mit Leuchtsegmenten: 48 Bänder von 45 Hz bis 12 kHz, sechs je
// Oktave. Jeder Balken zeigt den lautesten Teilton seines Bandes in Dezibel. Eine Rasterlinie sind
// 12 dB, ein Segment 1,5 dB.
//
// Die oberste Linie folgt langsam dem lautesten Band der letzten Sekunden. So nutzt ein leises Stück die
// ganze Höhe und ein lautes stößt nicht oben an. Zu den Höhen hin steigt die Empfindlichkeit, weil die
// Obertöne einer Rechteck- oder Sägezahnwelle mit jeder Oktave schwächer werden.

const SAMPLE_INTERVAL = 1 / 75;      // jedes Bild bei 60 Hz, jedes zweite bei 120 Hz
const MIN_FREQUENCY = 45;
const MAX_FREQUENCY = 12000;
const BARS = 48;

const RANGE_DB = 48;                 // vom Boden bis zur obersten Linie
const TILT_DB = 3;                   // je Oktave
const HEADROOM_DB = 3;               // so viel bleibt über dem lautesten Band frei
const CEILING_FALL_DB = 5;           // je Sekunde sinkt die oberste Linie, wenn es leiser wird
const SILENT_DB = -200;              // digitale Stille meldet der Browser als -Infinity
const LOWEST_CEILING_DB = -62;       // Stille wird nicht zum Rauschen hochgezogen

const SHARE = 0.43;                  // Anteil der Bühnenhöhe
const PEAK_HOLD = 0.44;              // Sekunden
const PEAK_FALL = 0.55;              // Anteil der Höhe je Sekunde
const LABEL_SIZE = 17;               // Schriftgröße in CSS-Pixeln

const PALETTES = {
    c64: { low: '#352879', mid: '#6c5eb5', high: '#a49dff', peak: '#ffffff', grid: '#6c5eb5' },
    amiga: { low: '#0055ff', mid: '#ff8800', high: '#ffffff', peak: '#ffffff', grid: '#ff8800' },
    atari: { low: '#33ff33', mid: '#ffff33', high: '#ff3333', peak: '#ffffff', grid: '#33ff33' }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const clamp01 = (value) => clamp(value, 0, 1);
const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const rgba = (hex, alpha) => `rgba(${channels(hex).join(', ')}, ${alpha})`;
const towardsWhite = (hex, amount) => `rgb(${channels(hex).map((value) => Math.round(value + (255 - value) * amount)).join(', ')})`;

export class FftAnalyzer {
    constructor() {
        this.barCount = BARS;
        // Alle Pegel von 0 am Boden bis 1 an der obersten Linie
        this.levels = new Float32Array(BARS);
        this.targets = new Float32Array(BARS);
        this.trails = new Float32Array(BARS);
        this.peaks = new Float32Array(BARS);
        this.peakHoldSeconds = new Float32Array(BARS);
        this.barX = new Int32Array(BARS);
        this.barWidths = new Int32Array(BARS);
        this.exactBinRanges = new Float32Array(BARS + 1);
        this.bandDb = new Float32Array(BARS);
        this.ceilingDb = LOWEST_CEILING_DB;

        this.dataArray = null;
        this.analyser = null;
        this.analyserKey = '';
        this.layoutKey = '';
        this.staticGrid = null;
        this.strips = new Map();          // Balkenbreite -> ganz beleuchteter Balken
        this.sampleAccumulator = 0;

        this.width = 0;
        this.height = 0;
        this.baseY = 0;
        this.maxBarHeight = 0;
        this.maxSegments = 0;
        this.segmentHeight = 3;
        this.segmentStep = 4;
        this.palette = PALETTES.c64;
    }

    configureAnalyser(analyser, audioCtx) {
        if (!analyser || !audioCtx) return;
        const key = `${analyser.frequencyBinCount}:${analyser.fftSize}:${audioCtx.sampleRate}`;
        if (analyser === this.analyser && key === this.analyserKey) return;
        this.analyser = analyser;
        this.analyserKey = key;
        analyser.smoothingTimeConstant = 0;              // die Trägheit der Balken steckt in move()
        if (this.dataArray?.length !== analyser.frequencyBinCount) this.dataArray = new Float32Array(analyser.frequencyBinCount);

        // Gebrochene Grenzen der Bänder, ab Bin 1, damit ein Gleichanteil draußen bleibt
        const hzPerBin = audioCtx.sampleRate / analyser.fftSize;
        const ratio = Math.min(MAX_FREQUENCY, audioCtx.sampleRate * 0.48) / MIN_FREQUENCY;
        for (let i = 0; i <= BARS; i++) {
            this.exactBinRanges[i] = clamp(MIN_FREQUENCY * ratio ** (i / BARS) / hzPerBin, 1, analyser.frequencyBinCount - 1);
        }
    }

    // pixelRatio: Leinwandpixel je CSS-Pixel, damit die Beschriftung überall gleich groß ist
    buildLayout(width, height, system, pixelRatio) {
        const labelSize = Math.round(LABEL_SIZE * pixelRatio);
        const key = `${width}x${height}:${system}:${labelSize}`;
        if (key === this.layoutKey) return;
        this.layoutKey = key;

        this.width = width;
        this.height = height;
        this.palette = PALETTES[system] || PALETTES.c64;
        // 32 Segmente zu 1,5 dB. Auf sehr flachen Bühnen halb so viele, sonst bleibt keine Fuge.
        const room = height * SHARE;
        this.maxSegments = room / 32 >= 2.5 ? 32 : 16;
        this.segmentStep = Math.max(2, Math.round(room / this.maxSegments));
        this.segmentHeight = this.segmentStep - Math.max(1, Math.round(this.segmentStep * 0.2));
        this.maxBarHeight = this.maxSegments * this.segmentStep;
        this.baseY = Math.max(1, height - labelSize - 4);

        const gap = width < 600 ? 1 : Math.max(2, Math.round(width / BARS * 0.08));
        for (let i = 0; i < BARS; i++) {
            const left = Math.floor((i * width) / BARS);
            const right = Math.floor(((i + 1) * width) / BARS);
            this.barX[i] = left + Math.floor(gap / 2);
            this.barWidths[i] = Math.max(1, right - left - gap);
        }

        this.strips.clear();
        for (const barWidth of this.barWidths) {
            if (!this.strips.has(barWidth)) this.strips.set(barWidth, this.buildStrip(barWidth));
        }
        this.buildStaticGrid(system, labelSize);
    }

    // Ein Balken mit allen Segmenten an. Beim Zeichnen wird davon nur der untere Teil kopiert.
    buildStrip(barWidth) {
        const strip = document.createElement('canvas');
        strip.width = barWidth;
        strip.height = this.maxBarHeight;
        const ctx = strip.getContext('2d');
        for (let segment = 0; segment < this.maxSegments; segment++) {
            const level = segment / (this.maxSegments - 1);
            const color = level > 0.82 ? this.palette.high : (level > 0.55 ? this.palette.mid : this.palette.low);
            const top = this.maxBarHeight - (segment + 1) * this.segmentStep + this.segmentStep - this.segmentHeight;
            ctx.fillStyle = color;
            ctx.fillRect(0, top, barWidth, this.segmentHeight);
            if (barWidth < 3 || this.segmentHeight < 3) continue;
            // heißer Glühfaden in der Mitte jedes Segments
            ctx.fillStyle = towardsWhite(color, level > 0.82 ? 0.65 : 0.42);
            const thread = Math.max(1, Math.round(this.segmentHeight / 4));
            ctx.fillRect(1, top + ((this.segmentHeight - thread) >> 1), barWidth - 2, thread);
        }
        return strip;
    }

    buildStaticGrid(system, labelSize) {
        this.staticGrid ??= document.createElement('canvas');
        this.staticGrid.width = this.width;
        this.staticGrid.height = this.height;
        const ctx = this.staticGrid.getContext('2d');
        const { width, height, baseY, palette } = this;
        const topY = Math.max(0, baseY - this.maxBarHeight);
        ctx.clearRect(0, 0, width, height);

        // Dunkle Segmente
        ctx.fillStyle = rgba(palette.grid, 0.075);
        for (let i = 0; i < BARS; i++) {
            for (let segment = 0; segment < this.maxSegments; segment++) {
                ctx.fillRect(this.barX[i], baseY - segment * this.segmentStep - this.segmentHeight, this.barWidths[i], this.segmentHeight);
            }
        }

        // Alle 12 dB eine Linie
        for (let quarter = 1; quarter <= 4; quarter++) {
            ctx.fillStyle = rgba(palette.grid, quarter === 4 ? 0.3 : 0.2);
            ctx.fillRect(0, Math.round(baseY - this.maxBarHeight * quarter / 4), width, 1);
        }
        ctx.fillStyle = rgba(palette.grid, 0.52);
        ctx.fillRect(0, baseY + 1, width, 1);

        // Frequenzen: jeder Teilstrich eine runde Zahl, wie auf logarithmischem Papier
        const place = (frequency) => Math.log(frequency / MIN_FREQUENCY) / Math.log(MAX_FREQUENCY / MIN_FREQUENCY) * width;
        ctx.fillStyle = rgba(palette.grid, 0.45);
        for (const decade of [10, 100, 1000, 10000]) {
            for (let digit = 1; digit < 10; digit++) {
                const frequency = decade * digit;
                if (frequency > MIN_FREQUENCY && frequency < MAX_FREQUENCY) ctx.fillRect(Math.round(place(frequency)), baseY + 2, 1, 3);
            }
        }
        ctx.font = `${labelSize}px "VT323", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const isNarrow = width / labelSize < 40;
        for (const frequency of isNarrow ? [50, 200, 1000, 4000, 12000] : [50, 100, 200, 500, 1000, 2000, 5000, 12000]) {
            const x = clamp(Math.round(place(frequency)), labelSize, width - labelSize);
            ctx.fillStyle = towardsWhite(palette.grid, 0.45);
            ctx.fillText(frequency >= 1000 ? `${frequency / 1000}K` : String(frequency), x, height);
        }

        if (this.maxBarHeight > labelSize * 10) {         // im flachen Fenster läge der Strahl darüber
            ctx.textAlign = 'right';
            ctx.fillText('12 dB/DIV', width - labelSize * 0.6, topY + labelSize + 2);
        }

        ctx.fillStyle = rgba(palette.grid, 0.45);
        ctx.fillRect(0, topY, 1, this.maxBarHeight);
        ctx.fillRect(width - 1, topY, 1, this.maxBarHeight);
        if (system === 'amiga' && topY >= 4) {
            ctx.fillStyle = rgba(palette.mid, 0.42);
            for (let x = 0; x < width; x += 16) ctx.fillRect(x, topY - 3, 8, 1);
        }
    }

    // Lautester Wert zwischen zwei gebrochenen Bins, dazwischen linear
    loudestBetween(from, to) {
        const data = this.dataArray;
        const at = (bin) => {
            const index = Math.min(data.length - 2, Math.floor(bin));
            const [left, right] = [Math.max(SILENT_DB, data[index]), Math.max(SILENT_DB, data[index + 1])];
            return left + (right - left) * (bin - index);
        };
        let loudest = Math.max(at(from), at(to));
        for (let bin = Math.ceil(from); bin <= to; bin++) loudest = Math.max(loudest, data[bin]);
        return loudest;
    }

    sampleSpectrum(analyser, elapsed) {
        analyser.getFloatFrequencyData(this.dataArray);
        const octaves = Math.log2(MAX_FREQUENCY / MIN_FREQUENCY);
        let loudest = -Infinity;
        for (let i = 0; i < BARS; i++) {
            const db = this.loudestBetween(this.exactBinRanges[i], this.exactBinRanges[i + 1]) + TILT_DB * octaves * i / BARS;
            this.bandDb[i] = db;
            if (db > loudest) loudest = db;
        }
        this.ceilingDb = Math.max(LOWEST_CEILING_DB, loudest + HEADROOM_DB, this.ceilingDb - CEILING_FALL_DB * elapsed);
        for (let i = 0; i < BARS; i++) this.targets[i] = clamp01(1 + (this.bandDb[i] - this.ceilingDb) / RANGE_DB);
    }

    move(dt) {
        const attack = 1 - Math.exp(-30 * dt);
        const release = 1 - Math.exp(-9 * dt);
        const trailDecay = 1 - Math.exp(-4.2 * dt);
        for (let i = 0; i < BARS; i++) {
            const target = this.targets[i];
            this.levels[i] += (target - this.levels[i]) * (target > this.levels[i] ? attack : release);
            const level = this.levels[i];
            this.trails[i] = Math.max(level, this.trails[i] + (level - this.trails[i]) * trailDecay);
            if (level >= this.peaks[i]) {
                this.peaks[i] = level;
                this.peakHoldSeconds[i] = PEAK_HOLD;
            } else if (this.peakHoldSeconds[i] > 0) {
                this.peakHoldSeconds[i] -= dt;
            } else {
                this.peaks[i] = Math.max(level, this.peaks[i] - PEAK_FALL * dt);
            }
        }
    }

    render(ctx, width, height, stateGetters, system, deltaTime = 1 / 60, pixelRatio = 1) {
        if (width <= 0 || height <= 0) return;
        this.buildLayout(width, height, system, pixelRatio);

        const analyser = stateGetters.getAnalyserNode();
        this.configureAnalyser(analyser, stateGetters.getAudioContext());
        const dt = Number.isFinite(deltaTime) ? clamp(deltaTime, 0, 0.1) : 1 / 60;
        if (!analyser || !stateGetters.getIsPlaying()) {
            this.targets.fill(0);
            this.sampleAccumulator = 0;
        } else {
            this.sampleAccumulator += dt;
            if (this.sampleAccumulator >= SAMPLE_INTERVAL) {
                this.sampleSpectrum(analyser, this.sampleAccumulator);
                this.sampleAccumulator = 0;
            }
        }
        this.move(dt);
        this.paint(ctx, system);
    }

    paint(ctx, system) {
        const { width, height, baseY, maxBarHeight, maxSegments, segmentStep, palette } = this;
        const gridTop = Math.max(0, baseY - maxBarHeight - (system === 'amiga' ? 4 : 0));
        ctx.save();
        ctx.drawImage(this.staticGrid, 0, gridTop, width, height - gridTop, 0, gridTop, width, height - gridTop);

        for (let i = 0; i < BARS; i++) {
            const [x, barWidth] = [this.barX[i], this.barWidths[i]];
            const strip = this.strips.get(barWidth);
            const lit = Math.round(this.levels[i] * maxSegments) * segmentStep;
            const trail = Math.round(this.trails[i] * maxSegments) * segmentStep;
            if (trail > lit) {
                ctx.globalAlpha = 0.18;
                ctx.drawImage(strip, 0, maxBarHeight - trail, barWidth, trail - lit, x, baseY - trail, barWidth, trail - lit);
            }
            if (lit > 0) {
                ctx.globalAlpha = 1;
                ctx.drawImage(strip, 0, maxBarHeight - lit, barWidth, lit, x, baseY - lit, barWidth, lit);
            }
        }

        // Spitzenwerte mit schwachem Hof
        const thick = Math.max(2, Math.round(segmentStep / 3));
        for (const [grow, color, alpha] of [[1, palette.high, 0.28], [0, palette.peak, 1]]) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = color;
            for (let i = 0; i < BARS; i++) {
                const y = baseY - Math.round(this.peaks[i] * maxSegments) * segmentStep;
                if (y < baseY) ctx.fillRect(this.barX[i] - grow, y - grow, this.barWidths[i] + grow * 2, thick + grow * 2);
            }
        }
        ctx.restore();
    }
}
