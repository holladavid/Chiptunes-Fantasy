// === js/visuals/dse/c64/sid-silicon-bg.js ===
// =========================================================
// DEMO-SCENE-ELEMENT: SID 6581 MICROVERSE (BACKGROUND)
//
// DOM-free VIC-II / Colodore rendering of a 6581 die schematic:
//   3 voice modules (ADSR tracer + oscilloscope core), VCF spectrum with
//   resonance & cutoff, Manhattan bus with electron "sprites", OUT stage.
//
// C64 techniques used on purpose
//   * Hires 1x1 for lines / scopes, Multicolor 2x1 "fat pixels" for noise,
//   * $D021-style raster bars (copper families, 4th-beat copperlist switch),
//   * Sprite-multiplexer budget: fixed 3 x 6 electron pool,
//   * Palette-ramp cooling (hot -> warm -> cool -> cold) instead of any blend,
//   * Ordered-dither raster beam for starting / stopping (no alpha, no flash).
//
// Layer contract: background. Everything that matters lives ABOVE
// horizon = floor(height * 0.55); a floor DSE may cover the rest at any time.
// Below the horizon the register file $D400-$D418 shows every bit the player sets. Bits light up
// when they change. Without registers a quiet logic fabric takes its place.
// =========================================================

import {
    C64_PALETTE,
    rgbToHex,
    createXorshift32,
    drawAliasedLine,
    drawAliasedLineClipped
} from '../../utils/hardware-constraints.js';
import { GLYPH_STEP, getGlyphRowRuns } from '../../utils/bitmap-font.js';

// StageManager TRANSITION_TIME for managed DSEs.
const TRANSITION_TIME = 1.5;
const HORIZON_RATIO = 0.55;
const NOMINAL_DT = 0.02;       // one PAL tick
const MAX_DT = 0.1;
const POOL = 6;                // electrons per voice (sprite-multiplexer budget)
const MAX_BARS = 72;
const MAX_PADS = 96;
const REGISTERS = 25;          // $D400 to $D418
const REGISTER_GROUPS = Object.freeze([
    Object.freeze({ label: 'VOICE 1', first: 0, count: 7 }),
    Object.freeze({ label: 'VOICE 2', first: 7, count: 7 }),
    Object.freeze({ label: 'VOICE 3', first: 14, count: 7 }),
    Object.freeze({ label: 'FILTER', first: 21, count: 4 })
]);
const BIT_COOLING = 4.5;       // per second
const SPAN_OCT = 6.0;          // octaves shown by the VCF spectrum

const PAL = Object.freeze(C64_PALETTE.map(([r, g, b]) => rgbToHex(r, g, b)));

// Colodore palette indices (13 = light green is intentionally unused: too loud for a background)
const BLK = 0, WHT = 1, RED = 2, CYN = 3, PUR = 4, GRN = 5, BLU = 6, YEL = 7;
const ORG = 8, BRN = 9, LRD = 10, DGR = 11, GRY = 12, LBL = 14, LGR = 15;
const P = (i) => PAL[i];

// 4x4 Bayer matrix (same ordering as hardware-constraints ORDERED_FADE_MATRIX)
const BAYER_4X4 = Object.freeze([
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5
]);

// ---------------------------------------------------------
// Cooling stages: every colour role has a fixed palette ramp per stage.
// Stage index = quantised afterglow mix (palette-fade table, no blending).
// ---------------------------------------------------------
const STAGES = Object.freeze([
    { // 0: HOT
        bodyV: P(LBL), bodyF: P(PUR), hi: P(WHT), lo: P(LGR),
        bus: [P(BLU), P(LBL), P(CYN), P(WHT)],
        volCol: [P(CYN), P(YEL), P(LRD)],
        trail1: [P(LBL), P(ORG), P(RED)],
        trail2: [P(BLU), P(BRN), P(BRN)],
        grid: [P(DGR), P(BLU), P(LBL)],
        spec: [P(BLU), P(LBL), P(CYN), P(WHT)],
        peak: P(WHT), curve: P(YEL),
        needle: [P(LRD), P(LRD), P(WHT)],
        grat: P(DGR), ledOff: P(DGR), ledOn: P(YEL),
        padOff: P(DGR), padOn: [P(BLU), P(LBL), P(CYN), P(WHT)],
        rail: P(BLU), via: P(GRY), dim: P(GRY), beam: [P(LBL), P(CYN), P(WHT)]
    },
    { // 1: WARM
        bodyV: P(LBL), bodyF: P(PUR), hi: P(LGR), lo: P(GRY),
        bus: [P(BLU), P(LBL), P(CYN), P(CYN)],
        volCol: [P(CYN), P(YEL), P(LRD)],
        trail1: [P(LBL), P(ORG), P(RED)],
        trail2: [P(BLU), P(BRN), P(BRN)],
        grid: [P(DGR), P(BLU), P(LBL)],
        spec: [P(BLU), P(LBL), P(CYN), P(CYN)],
        peak: P(LGR), curve: P(YEL),
        needle: [P(LRD), P(LRD), P(WHT)],
        grat: P(DGR), ledOff: P(DGR), ledOn: P(ORG),
        padOff: P(DGR), padOn: [P(BLU), P(LBL), P(CYN), P(CYN)],
        rail: P(BLU), via: P(GRY), dim: P(GRY), beam: [P(BLU), P(LBL), P(CYN)]
    },
    { // 2: COOL
        bodyV: P(GRY), bodyF: P(BLU), hi: P(LBL), lo: P(DGR),
        bus: [P(DGR), P(BLU), P(LBL), P(LBL)],
        volCol: [P(LBL), P(GRY), P(LGR)],
        trail1: [P(BLU), P(DGR), P(DGR)],
        trail2: [P(DGR), P(DGR), P(DGR)],
        grid: [P(DGR), P(DGR), P(BLU)],
        spec: [P(DGR), P(BLU), P(LBL), P(LBL)],
        peak: P(GRY), curve: P(LGR),
        needle: [P(LBL), P(LBL), P(WHT)],
        grat: P(DGR), ledOff: P(DGR), ledOn: P(GRY),
        padOff: P(DGR), padOn: [P(DGR), P(BLU), P(LBL), P(LBL)],
        rail: P(DGR), via: P(DGR), dim: P(GRY), beam: [P(DGR), P(BLU), P(LBL)]
    },
    { // 3: COLD
        bodyV: P(DGR), bodyF: P(DGR), hi: P(GRY), lo: P(BLK),
        bus: [P(DGR), P(DGR), P(BLU), P(LBL)],
        volCol: [P(LBL), P(GRY), P(GRY)],
        trail1: [P(DGR), P(DGR), P(DGR)],
        trail2: [P(DGR), P(DGR), P(DGR)],
        grid: [P(DGR), P(DGR), P(DGR)],
        spec: [P(DGR), P(DGR), P(BLU), P(LBL)],
        peak: P(GRY), curve: P(GRY),
        needle: [P(BLU), P(LBL), P(LBL)],
        grat: P(DGR), ledOff: P(DGR), ledOn: P(GRY),
        padOff: P(DGR), padOn: [P(DGR), P(DGR), P(BLU), P(LBL)],
        rail: P(DGR), via: P(DGR), dim: P(DGR), beam: [P(DGR), P(BLU), P(BLU)]
    }
]);

// $D021 copper families (switched on every 4th beat). Cool stages force a blue/grey list.
const COPPER = Object.freeze([
    [P(DGR), P(BLU), P(LBL)],   // blue
    [P(BLU), P(PUR), P(LBL)],   // violet
    [P(DGR), P(DGR), P(GRN)],   // green
    [P(DGR), P(BRN), P(ORG)]    // amber
]);
const COPPER_COOL = Object.freeze([
    [P(DGR), P(BLU), P(LBL)],
    [P(DGR), P(DGR), P(BLU)]
]);

// SID envelope timings (seconds). Attack: 0 -> peak. Decay/Release: peak -> 0.
const ATTACK_S = Object.freeze([0.002, 0.008, 0.016, 0.024, 0.038, 0.056, 0.068, 0.080, 0.100, 0.250, 0.500, 0.800, 1.0, 3.0, 5.0, 8.0]);
const DECREL_S = Object.freeze([0.006, 0.024, 0.048, 0.072, 0.114, 0.168, 0.204, 0.240, 0.300, 0.750, 1.5, 2.4, 3.0, 9.0, 15.0, 24.0]);
const ENV_IDLE = 0, ENV_ATTACK = 1, ENV_DECAY = 2, ENV_SUSTAIN = 3, ENV_RELEASE = 4;

// Macro-state profiles. Tension modulates speed / rates on top of these.
const PROFILES = Object.freeze({
    starting:  { speed: 0.85, trail: 0, dash: 0, halo: 0, sweep: 0, moire: 0, chase: 0, busBase: 0, trickle: 0.30, ghost: 0 },
    playing:   { speed: 0.95, trail: 0, dash: 0, halo: 0, sweep: 0, moire: 0, chase: 0, busBase: 0, trickle: 0.45, ghost: 0 },
    buildup:   { speed: 1.45, trail: 1, dash: 1, halo: 1, sweep: 1, moire: 0, chase: 1, busBase: 1, trickle: 1.00, ghost: 1 },
    climax:    { speed: 2.25, trail: 2, dash: 2, halo: 2, sweep: 2, moire: 1, chase: 2, busBase: 2, trickle: 1.80, ghost: 2 },
    afterglow: { speed: 0.32, trail: 0, dash: 0, halo: 0, sweep: 0, moire: 0, chase: 0, busBase: 0, trickle: 0.15, ghost: 0 },
    stopping:  { speed: 0.40, trail: 0, dash: 0, halo: 0, sweep: 0, moire: 0, chase: 0, busBase: 0, trickle: 0.00, ghost: 0 }
});

// ---------------------------------------------------------
// Small helpers (module scope, no state)
// ---------------------------------------------------------
function clamp01(v) {
    if (!Number.isFinite(v)) return 0;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function clampInt(v, lo, hi) {
    const m = v < hi ? v : hi;
    return m > lo ? m : lo;
}

function readChannel(arr, idx, fallback) {
    if (!arr || idx >= arr.length) return fallback;
    return clamp01(arr[idx]);
}

function levelFromStrength(s) {
    return s >= 2 / 3 ? 3 : (s >= 1 / 3 ? 2 : 1);
}

function makeLayout() {
    return {
        w: 0, h: 0, horizon: 0, portrait: false, detail: 2, bt: 1, ringH: 0,
        topY: 0, botY: 0,
        modX: 0, modW: 0, modH: 0, modY: new Int32Array(3),
        vcfX: 0, vcfY: 0, vcfW: 0, vcfH: 0,
        outX: 0, outY: 0, outW: 0, outH: 0,
        busX0: 0, busYS: new Int32Array(3), busYE: new Int32Array(3), busMX: new Int32Array(3),
        busYO: 0,
        nPads: 0, padX0: 0,
        // electron paths: up to 8 points per voice, cumulative manhattan length
        pathN: new Uint8Array(3), pathHidden: new Int8Array(3),
        pathX: new Int32Array(24), pathY: new Int32Array(24), pathCum: new Float32Array(24),
        pathTot: new Float32Array(3),
        noiseCols: 0
    };
}

function noise8(l) {
    return (((l >>> 20) & 1) << 7) | (((l >>> 18) & 1) << 6) | (((l >>> 14) & 1) << 5) | (((l >>> 11) & 1) << 4) |
        (((l >>> 9) & 1) << 3) | (((l >>> 5) & 1) << 2) | (((l >>> 4) & 1) << 1) | ((l >>> 2) & 1);
}

const LOG2K = Object.freeze([0, 1, 1.5849625, 2]);

export class SidSiliconBg {
    constructor() {
        this.name = 'SID 6581 Microverse';

        // Time & state tracking
        this.lastT = null;
        this.lastState = 'idle';
        this.stateAge = 0;

        // Continuous simulation state (preserved across resize / rotation)
        this.internalT = 0;
        this.smoothedSpeed = 1.0;
        this.afterglowMix = 0.0;
        this.sweepMix = 0.0;
        this.stage = 0;
        this.S = STAGES[0];

        // Discrete beat-driven state (only ever changed on beatStarted)
        this.lastBeatCount = 0;
        this.beatSeen = false;
        this.beatParity = 0;
        this.busAccentPhase = 0;
        this.copperFamily = 0;

        // Zero-allocation register cache
        this.lastRegs = new Uint8Array(32);
        this.regsSeen = false;
        this.bitAge = new Float32Array(REGISTERS * 8); // 1 = just changed
        this.shownRegs = new Uint8Array(REGISTERS);
        this.hasRegs = false;

        // Per-voice SID state: 16-bit-style phase, 23-bit hardware LFSR
        this.phase = new Float32Array(3);
        this.lfsr = new Uint32Array(3);
        this.lfsr.fill(0x7FFFFF);
        this.ctrl = new Uint8Array(3);
        this.pw12 = new Uint16Array(3);
        this.adReg = new Uint8Array(3);
        this.srReg = new Uint8Array(3);
        this.pitchS = Float32Array.of(0.30, 0.45, 0.60);
        this.pwS = Float32Array.of(0.5, 0.5, 0.5);
        this.envLvl = new Float32Array(3);
        this.envPh = new Uint8Array(3);
        this.envRel = new Float32Array(3).fill(1);
        this.gatePrev = new Uint8Array(3).fill(2); // 2 = unknown (first frame)
        this.vols = new Float32Array(3);
        this.noiseBuf = [new Uint8Array(160), new Uint8Array(160), new Uint8Array(160)];

        // VCF / spectrum
        this.cutS = 0.4;
        this.resQ = 3;
        this.filtMode = 1;
        this.filtRoute = 7;
        this.volReg = 15;
        this.barH = new Float32Array(MAX_BARS);
        this.barPk = new Float32Array(MAX_BARS);
        this.barResp = new Float32Array(MAX_BARS);
        this._barTmp = new Float32Array(MAX_BARS);
        this._nbPrev = 0;

        // Local accents (all time-based, never frame-counted)
        this.flash = new Float32Array(3);
        this.vcfFlash = 0;
        this.arrive = new Float32Array(3);
        this.vu = new Float32Array(3);
        this.vuPk = new Float32Array(3);
        this.padAge = new Float32Array(MAX_PADS);
        this.trickleAcc = new Float32Array(3);
        this.regCool = new Float32Array(3);
        this.busStep = new Uint8Array(3);
        this.imp = 0;
        this.impStep = 0;
        this.hy = new Uint8Array(5);   // Schmitt triggers: 0 dash, 1 ghost, 2 bus+1, 3 bus+2, 4 bus cap
        this.noiseHit = 0;             // latched by beatStarted (fallback synthesis: noise burst on the 3rd voice)

        // Instance-owned deterministic PRNG (never Math.random)
        this.rng = createXorshift32(0x6581D400);

        // Preallocated signal electron packets (3 voices x POOL, sprite-multiplexer budget)
        this.electrons = Array.from({ length: 3 }, () => Array.from({ length: POOL }, () => ({
            pos: 0.0,
            active: false,
            speed: 1.5,
            type: 0 // 0: Freq, 1: PW, 2: ADSR
        })));

        // Per-frame feature flags (derived from macro state + tension)
        this.fx = { speed: 1, trail: 0, dash: 0, halo: 0, sweep: 0, moire: 0, chase: 0, busBase: 0, trickle: 0.4, ghost: 0 };

        // Layout + draw scratch
        this.L = makeLayout();
        this._W = 0;
        this._H = 0;
        this._cx0 = 0;
        this._cy0 = 0;
        this._cx1 = 0;
        this._cy1 = 0;
        this._clip = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        this._px = 0;
        this._py = 0;
        this._phz = true;
    }

    resize() {
        // Everything size-dependent is derived from the next render() size.
        // Phases, LFSRs, envelopes, electrons (normalised path position) and the
        // spectrum (resampled in _layout) survive rotation and resizing.
        this.L.w = 0;
        this.L.h = 0;
    }

    // -----------------------------------------------------
    // LAYOUT: derived from horizon, never from raw buffer height
    // -----------------------------------------------------
    _pp(o, i, x, y) {
        this.L.pathX[o + i] = x;
        this.L.pathY[o + i] = y;
    }

    _layout(w, h) {
        const L = this.L;
        if (L.w === w && L.h === h) return;
        L.w = w;
        L.h = h;

        const horizon = Math.max(1, Math.floor(h * HORIZON_RATIO));
        const U = Math.max(8, horizon);
        L.horizon = horizon;
        const area = w * h;
        L.detail = area <= 90000 ? 2 : (area <= 140000 ? 1 : 0);
        const bt = h >= 120 ? 2 : 1;
        L.bt = bt;

        const portrait = w < U * 1.45;
        L.portrait = portrait;
        L.ringH = (U >= 44 && h >= 80) ? 5 : 0;
        const vMargin = clampInt(Math.floor(U * 0.05), 2, 6);
        const topY = L.ringH + vMargin;
        const botY = Math.max(topY + 24, U - vMargin);
        L.topY = topY;
        L.botY = botY;
        const regionH = botY - topY;

        if (!portrait) {
            // ---- Landscape / widescreen: signal flows left -> right, all above the horizon
            const padX = clampInt(Math.floor(w * 0.035), 3, 14);
            const gapV = clampInt(Math.floor(regionH * 0.07), 2, 8);
            const modH = Math.max(8, Math.floor((regionH - gapV * 2) / 3));
            let modW = clampInt(Math.floor(w * 0.36), 24, Math.floor(U * 1.5));
            let vcfW = clampInt(Math.floor(w * 0.27), 20, Math.floor(U * 1.15));
            let outW = w >= U * 2.7 ? clampInt(Math.floor(w * 0.085), 16, Math.floor(U * 0.5)) : 0;
            const avail = w - padX * 2;
            if (modW + vcfW + outW + 16 > avail) {
                const k = Math.max(0.2, (avail - 16) / (modW + vcfW + outW));
                modW = Math.max(8, Math.floor(modW * k));
                vcfW = Math.max(8, Math.floor(vcfW * k));
                outW = Math.floor(outW * k);
                if (outW < 12) outW = 0;
            }
            const gap = Math.max(0, w - padX * 2 - modW - vcfW - outW);
            const stackH = modH * 3 + gapV * 2;
            const y0 = topY + Math.max(0, Math.floor((regionH - stackH) / 2));
            L.modX = padX;
            L.modW = modW;
            L.modH = modH;
            for (let v = 0; v < 3; v++) L.modY[v] = y0 + v * (modH + gapV);
            L.busX0 = padX + modW;
            const bus1 = outW > 0 ? Math.floor(gap * 0.68) : gap;
            L.vcfX = L.busX0 + bus1;
            L.vcfW = vcfW;
            L.vcfY = topY;
            L.vcfH = regionH;
            L.outW = outW;
            L.outX = w - padX - outW;
            L.outY = topY + Math.floor(regionH * 0.18);
            L.outH = Math.max(12, Math.floor(regionH * 0.64));
            L.busYO = L.vcfY + (L.vcfH >> 1);
            for (let v = 0; v < 3; v++) {
                L.busYS[v] = L.modY[v] + (modH >> 1);
                L.busYE[v] = L.vcfY + Math.round(L.vcfH * (0.5 + (v - 1) * 0.2));
                L.busMX[v] = L.busX0 + Math.round(bus1 * (0.28 + v * 0.22));
            }
        } else {
            // ---- Portrait: voices stacked, vertical bus lanes down to the VCF, still above the horizon
            const padX = clampInt(Math.floor(w * 0.06), 2, 8);
            const chanW = clampInt(Math.floor(w * 0.20), 6, 22);
            const vcfT = clampInt(Math.floor(regionH * 0.30), 12, Math.max(12, Math.floor(regionH * 0.45)));
            const gapB = clampInt(Math.floor(regionH * 0.10), 4, 12);
            const oscH = Math.max(18, regionH - vcfT - gapB);
            const gapV = clampInt(Math.floor(oscH * 0.05), 2, 5);
            const modH = Math.max(6, Math.floor((oscH - gapV * 2) / 3));
            const modW = Math.max(12, w - padX * 2 - chanW);
            const stackH = modH * 3 + gapV * 2;
            L.modX = padX;
            L.modW = modW;
            L.modH = modH;
            for (let v = 0; v < 3; v++) L.modY[v] = topY + v * (modH + gapV);
            L.busX0 = padX + modW;
            L.vcfX = padX;
            L.vcfW = Math.max(10, w - padX * 2);
            L.vcfY = topY + stackH + gapB;
            L.vcfH = Math.max(10, botY - L.vcfY);
            L.outW = 0;
            L.outX = 0;
            L.outY = 0;
            L.outH = 0;
            L.busYO = 0;
            for (let v = 0; v < 3; v++) {
                L.busYS[v] = L.modY[v] + (modH >> 1);
                L.busYE[v] = L.vcfY;
                L.busMX[v] = clampInt(L.busX0 + Math.round(chanW * (3 - v) / 4), L.busX0 + 1, Math.max(L.busX0 + 1, w - bt - 1));
            }
        }

        // ---- voice module internals (shared by simulation & drawing)
        const pad = L.modH >= 24 ? 3 : 2;
        L.pad = pad;
        L.innerH = Math.max(4, L.modH - pad * 2);
        L.hasAdsr = L.modW >= 34;
        if (L.hasAdsr) {
            L.adsrW = Math.max(8, Math.floor((L.modW - pad * 3) * 0.30));
            L.coreW = Math.max(8, L.modW - pad * 3 - L.adsrW);
        } else {
            L.adsrW = 0;
            L.coreW = Math.max(4, L.modW - pad * 2);
        }
        L.noiseCols = Math.min(160, Math.ceil(Math.max(4, L.coreW - 2) / 2));

        // ---- VCF spectrum screen
        const vp = clampInt(Math.floor(Math.min(L.vcfW, L.vcfH) * 0.10), 2, 4);
        L.vcfPad = vp;
        L.specX = L.vcfX + vp;
        L.specY = L.vcfY + vp;
        L.specW = Math.max(0, L.vcfW - vp * 2);
        L.specH = Math.max(0, L.vcfH - vp * 2);
        L.specPitch = L.detail >= 1 ? 3 : 4;
        const nb = clampInt(Math.floor((L.specW - 2) / L.specPitch), 0, MAX_BARS);
        L.specN = nb;
        if (this._nbPrev > 0 && nb > 0 && this._nbPrev !== nb) {
            // resample analyser data instead of resetting it
            const tmp = this._barTmp;
            for (let i = 0; i < nb; i++) tmp[i] = this.barH[Math.min(MAX_BARS - 1, Math.floor(i * this._nbPrev / nb))];
            for (let i = 0; i < nb; i++) this.barH[i] = tmp[i];
            for (let i = 0; i < nb; i++) tmp[i] = this.barPk[Math.min(MAX_BARS - 1, Math.floor(i * this._nbPrev / nb))];
            for (let i = 0; i < nb; i++) this.barPk[i] = tmp[i];
        }
        this._nbPrev = nb;

        // ---- pad ring
        const padPitch = 8;
        const np = clampInt(Math.floor((w - 6 + 2) / padPitch), 0, MAX_PADS);
        L.nPads = np;
        L.padX0 = Math.max(0, Math.floor((w - (np * padPitch - 2)) / 2));

        // ---- electron paths (normalised 0..1 along cumulative manhattan length)
        for (let v = 0; v < 3; v++) {
            const o = v * 8;
            const yS = L.busYS[v];
            const yE = L.busYE[v];
            const mx = L.busMX[v];
            this._pp(o, 0, L.busX0, yS);
            this._pp(o, 1, mx, yS);
            let n;
            L.pathHidden[v] = -1;
            if (portrait) {
                this._pp(o, 2, mx, yE);
                n = 3;
            } else {
                this._pp(o, 2, mx, yE);
                this._pp(o, 3, L.vcfX, yE);
                n = 4;
                if (L.outW > 0) {
                    this._pp(o, 4, L.vcfX + L.vcfW - 1, L.busYO);
                    this._pp(o, 5, L.outX, L.busYO);
                    L.pathHidden[v] = 3;
                    n = 6;
                }
            }
            L.pathN[v] = n;
            L.pathCum[o] = 0;
            for (let i = 1; i < n; i++) {
                let seg = Math.abs(L.pathX[o + i] - L.pathX[o + i - 1]) + Math.abs(L.pathY[o + i] - L.pathY[o + i - 1]);
                if (i - 1 === L.pathHidden[v]) seg = Math.max(1, L.vcfW * 0.5);
                L.pathCum[o + i] = L.pathCum[o + i - 1] + seg;
            }
            L.pathTot[v] = L.pathCum[o + n - 1];
        }
    }

    // Point on voice path at manhattan distance d. Sets _px/_py/_phz; false when hidden / off-path.
    _pathPoint(v, d) {
        const L = this.L;
        const n = L.pathN[v];
        const tot = L.pathTot[v];
        if (n < 2 || !(tot > 0) || !(d >= 0) || d > tot) return false;
        const o = v * 8;
        for (let i = 1; i < n; i++) {
            const c1 = L.pathCum[o + i];
            if (d <= c1) {
                const c0 = L.pathCum[o + i - 1];
                const f = c1 > c0 ? (d - c0) / (c1 - c0) : 0;
                const x0 = L.pathX[o + i - 1];
                const y0 = L.pathY[o + i - 1];
                this._px = x0 + (L.pathX[o + i] - x0) * f;
                this._py = y0 + (L.pathY[o + i] - y0) * f;
                this._phz = y0 === L.pathY[o + i];
                return (i - 1) !== L.pathHidden[v];
            }
        }
        return false;
    }

    // -----------------------------------------------------
    // ELECTRONS, PADS, BEAT EVENTS
    // -----------------------------------------------------
    _triggerElectron(v, type) {
        const pool = this.electrons[v];
        if (!pool) return false;
        for (let e = 0; e < pool.length; e++) {
            const el = pool[e];
            if (!el.active) {
                el.active = true;
                el.pos = 0.0;
                el.type = type;
                const tot = this.L.pathTot[v];
                const pxs = type === 0 ? 150 : (type === 1 ? 105 : 72);
                el.speed = pxs / (tot > 24 ? tot : 24);
                return true;
            }
        }
        return false;
    }

    _activeCount(v) {
        const pool = this.electrons[v];
        let n = 0;
        for (let e = 0; e < pool.length; e++) if (pool[e].active) n++;
        return n;
    }

    _lightPads(count, n) {
        const np = this.L.nPads;
        if (np <= 0) return;
        const spread = Math.max(2, Math.floor(np / n));
        for (let k = 0; k < n; k++) {
            const idx = (((count * 11 + k * spread + this.rng.int(3)) % np) + np) % np;
            this.padAge[idx] = 1.0;
        }
    }

    // Graded reaction. Called exactly once per accepted beat (deduplicated by beatCount).
    _onBeat(count, level, state, allowSwitches) {
        const vols = this.vols;
        let lead = 0;
        if (vols[1] > vols[lead]) lead = 1;
        if (vols[2] > vols[lead]) lead = 2;
        const rot = ((count % 3) + 3) % 3;

        if (state !== 'stopping') {
            // Electron bursts are graded 3 / 2 / 1; voices rotate with beatCount (deterministic).
            // The loudest channel additionally gets the local frame flash (accent, never full-screen).
            if (level >= 3) {
                // HARD: all three voices fire, 4 pad flashes, long flash on lead + VCF
                this._triggerElectron(0, 0);
                this._triggerElectron(1, 1);
                this._triggerElectron(2, 2);
                this._lightPads(count, 4);
                this.flash[lead] = 0.14;
                this.vcfFlash = 0.14;
                this.noiseHit = 0.18;
            } else if (level === 2) {
                // MEDIUM: two voices, 2 pad flashes, short flash on lead
                this._triggerElectron(rot, 1);
                this._triggerElectron((rot + 1) % 3, 0);
                this._lightPads(count, 2);
                this.flash[lead] = 0.08;
                if (this.noiseHit < 0.10) this.noiseHit = 0.10;
            } else {
                // SOFT: one envelope packet, one pad flash
                this._triggerElectron(rot, 2);
                this._lightPads(count, 1);
            }
        }

        if (allowSwitches && count > 0 && count % 4 === 0) {
            this.busAccentPhase = (this.busAccentPhase + 1) & 1;
            this.copperFamily = (this.copperFamily + 1) & 3;
        }
    }

    // -----------------------------------------------------
    // SID ENVELOPE (real timing tables when regs exist, level follower otherwise)
    // -----------------------------------------------------
    _stepEnv(v, dt, gate, hasRegs, vol) {
        const ad = this.adReg[v];
        const sr = this.srReg[v];
        const A = ad >> 4;
        const D = ad & 15;
        const R = sr & 15;
        const sus = (sr >> 4) / 15;
        let env = this.envLvl[v];
        let ph = this.envPh[v];

        if (hasRegs) {
            const prevGate = this.gatePrev[v];
            const was = prevGate === 2 ? gate : prevGate !== 0;
            if (gate && !was) {
                ph = ENV_ATTACK;
            } else if (!gate && was) {
                ph = ENV_RELEASE;
                this.envRel[v] = Math.max(0.05, env);
            }
            if (ph === ENV_ATTACK) {
                env += dt / ATTACK_S[A];
                if (env >= 1) { env = 1; ph = ENV_DECAY; }
            } else if (ph === ENV_DECAY) {
                env -= dt / DECREL_S[D];
                if (env <= sus) { env = sus; ph = ENV_SUSTAIN; }
            } else if (ph === ENV_SUSTAIN) {
                if (env > sus) env = Math.max(sus, env - dt / DECREL_S[D]);
            } else if (ph === ENV_RELEASE) {
                env -= dt / DECREL_S[R];
                if (env <= 0) { env = 0; ph = ENV_IDLE; }
            }
            if (gate && ph === ENV_IDLE) ph = ENV_ATTACK;
            if (!gate && ph !== ENV_RELEASE && ph !== ENV_IDLE) {
                ph = ENV_RELEASE;
                this.envRel[v] = Math.max(0.05, env);
            }
        } else {
            const prev = env;
            const tgt = clamp01(vol);
            env += (tgt - env) * Math.min(1, dt * (tgt > env ? 14 : 4.5));
            if (gate) {
                if (env - prev > 0.015 && env < 0.97) ph = ENV_ATTACK;
                else ph = env > sus + 0.05 ? ENV_DECAY : ENV_SUSTAIN;
            } else {
                if (ph !== ENV_IDLE && ph !== ENV_RELEASE) this.envRel[v] = Math.max(0.05, env);
                ph = env > 0.02 ? ENV_RELEASE : ENV_IDLE;
            }
        }
        this.envLvl[v] = env < 0 ? 0 : (env > 1 ? 1 : env);
        this.envPh[v] = ph;
    }

    // -----------------------------------------------------
    // PER-VOICE SIMULATION (phase, LFSR, envelope, register events, electron trickle)
    // -----------------------------------------------------
    _simVoices(dt, hasRegs, regs, state, tension, imp) {
        const vols = this.vols;
        const fx = this.fx;
        this.noiseHit = this.noiseHit > dt ? this.noiseHit - dt : 0;
        for (let v = 0; v < 3; v++) {
            const vol = vols[v];
            let ctrl;
            let pw12;
            let ad;
            let sr;
            let pitchT;
            let freq = 0;

            if (hasRegs) {
                const b = v * 7;
                freq = regs[b] | (regs[b + 1] << 8);
                pw12 = regs[b + 2] | ((regs[b + 3] & 15) << 8);
                ctrl = regs[b + 4];
                ad = regs[b + 5];
                sr = regs[b + 6];
                pitchT = clamp01((Math.log2(1 + freq) - 9) / 7);
            } else {
                // Graceful deterministic synthesis when regs are absent
                const wasOn = this.gatePrev[v] === 1;
                const gate = wasOn ? ((vol > 0.16 || imp > 0.10) ? 1 : 0) : ((vol > 0.24 || imp > 0.20) ? 1 : 0);
                if (state === 'climax') ctrl = v === 0 ? 0x61 : (v === 1 ? 0x21 : (this.noiseHit > 0 ? 0x81 : 0x11));
                else if (state === 'buildup' && v === 2 && this.noiseHit > 0) ctrl = 0x81;
                else ctrl = v === 0 ? 0x41 : (v === 1 ? 0x21 : 0x11);
                ctrl = (ctrl & 0xFE) | gate;
                pw12 = Math.floor(600 + 2800 * (0.5 + 0.5 * Math.sin(this.internalT * 1.4 + v)));
                ad = 0x06;
                sr = 0x94;
                pitchT = clamp01(0.22 + 0.18 * v + 0.12 * Math.sin(this.internalT * 0.7 + v * 2.1) + (v === 1 ? 0.2 * tension : 0));
            }

            this.ctrl[v] = ctrl;
            this.pw12[v] = pw12;
            this.adReg[v] = ad;
            this.srReg[v] = sr;

            // Pitch and PW are low-passed so 50 Hz arpeggios / PWM never alias into flicker.
            this.pitchS[v] += (pitchT - this.pitchS[v]) * Math.min(1, dt * 8);
            const pwT = pw12 / 4095;
            this.pwS[v] += ((pwT < 0.04 ? 0.04 : (pwT > 0.96 ? 0.96 : pwT)) - this.pwS[v]) * Math.min(1, dt * 25);

            // Scope scroll is decoupled from the raw 16-bit frequency (which would alias at 50 Hz).
            const rate = (0.8 + 4.2 * this.pitchS[v]) * (0.55 + 0.45 * this.smoothedSpeed);
            this.phase[v] = (this.phase[v] + dt * rate) % 1.0;

            // Hardware noise: authentic 23-bit LFSR (taps 22/17), output bits 20,18,14,11,9,5,4,2
            if (ctrl & 8) {
                this.lfsr[v] = 0x7FFFF8; // TEST bit resets the shift register
            } else if (ctrl & 0x80) {
                const buf = this.noiseBuf[v];
                const cols = Math.min(buf.length, this.L.noiseCols);
                let l = this.lfsr[v];
                for (let i = 0; i < cols; i++) {
                    for (let k = 0; k < 2; k++) {
                        const bit = ((l >>> 22) ^ (l >>> 17)) & 1;
                        l = ((l << 1) & 0x7FFFFF) | bit;
                    }
                    buf[i] = noise8(l);
                }
                this.lfsr[v] = l;
            }

            const gate = (ctrl & 1) !== 0;
            this._stepEnv(v, dt, gate, hasRegs, vol);

            // Note-on (real gate edge from regs) is a musical event, but only when the channel is audible.
            if (hasRegs && gate && this.gatePrev[v] === 0 && vol >= 0.05) this._triggerElectron(v, 2);
            this.gatePrev[v] = gate ? 1 : 0;

            // Register events: pitch jump (0), PW jump / waveform switch (1), instrument change (2).
            // Rate-limited and audibility-gated; register write rate is never treated as energy.
            if (hasRegs) {
                this.regCool[v] -= dt;
                if (this.regsSeen && this.regCool[v] <= 0 && vol >= 0.08) {
                    const b = v * 7;
                    const lr = this.lastRegs;
                    const lf = lr[b] | (lr[b + 1] << 8);
                    const df = freq > lf ? freq - lf : lf - freq;
                    const lpw = lr[b + 2] | ((lr[b + 3] & 15) << 8);
                    const dpw = pw12 > lpw ? pw12 - lpw : lpw - pw12;
                    if (df > (lf >> 5) + 4) {
                        this._triggerElectron(v, 0);
                        this.regCool[v] = 0.12;
                    } else if (dpw > 192 || ((ctrl ^ lr[b + 4]) & 0xF0) !== 0) {
                        this._triggerElectron(v, 1);
                        this.regCool[v] = 0.12;
                    } else if (ad !== lr[b + 5] || sr !== lr[b + 6]) {
                        this._triggerElectron(v, 2);
                        this.regCool[v] = 0.12;
                    }
                }
            }

            // Time-driven electron trickle keeps the bus alive without beats or regs.
            const rateE = (fx.trickle + 1.6 * tension) * (0.25 + 1.1 * vol);
            let acc = this.trickleAcc[v] + dt * rateE;
            if (acc >= 1) {
                acc -= 1;
                if (this._activeCount(v) < POOL - 2) this._triggerElectron(v, this.rng.int(3));
            }
            this.trickleAcc[v] = acc > 2 ? 2 : acc;

            // local accent timers
            const f = this.flash[v];
            this.flash[v] = f > dt ? f - dt : 0;
        }
        this.vcfFlash = this.vcfFlash > dt ? this.vcfFlash - dt : 0;

        if (hasRegs) {
            const lim = Math.min(32, regs.length);
            for (let i = 0; i < lim; i++) this.lastRegs[i] = regs[i];
            this.regsSeen = true;
        }
    }

    // -----------------------------------------------------
    // VCF: 2-pole transfer function -> spectrum bars
    // -----------------------------------------------------
    _simSpectrum(dt, hasRegs, regs, tension, imp, pulse, energy) {
        const L = this.L;
        let cutoff;
        let res;
        if (hasRegs) {
            cutoff = (regs[21] & 7) | (regs[22] << 3);
            res = (regs[23] >> 4) & 15;
            this.filtRoute = regs[23] & 15;
            if (regs.length > 24) {
                this.filtMode = (regs[24] >> 4) & 7;
                this.volReg = regs[24] & 15;
            } else {
                this.filtMode = 1;
                this.volReg = 15;
            }
        } else {
            cutoff = Math.floor(350 + 1100 * (0.5 + 0.5 * Math.sin(this.internalT * 0.9)) + imp * 500 + pulse * 200);
            res = Math.min(15, Math.floor(3 + tension * 8 + imp * 4));
            this.filtRoute = 7;
            this.filtMode = 1;
            this.volReg = 15;
        }
        this.cutS += (clamp01(cutoff / 2047) - this.cutS) * Math.min(1, dt * 20);
        this.resQ = 0.7 + res * 0.55;

        const nb = L.specN;
        if (nb < 3) return;
        const cutPos = 0.10 + 0.80 * this.cutS;
        const Q = this.resQ;
        const invQ2 = 1 / (Q * Q);
        const mode = this.filtMode;
        const lp = (mode & 1) !== 0;
        const bp = (mode & 2) !== 0;
        const hp = (mode & 4) !== 0;
        const ag = this.afterglowMix;
        const up = Math.min(1, dt * 22);
        const dn = Math.min(1, dt * 7);
        const pk = dt * 0.55;
        const vols = this.vols;

        for (let i = 0; i < nb; i++) {
            const p = i / (nb - 1);
            const x = Math.pow(2, (p - cutPos) * SPAN_OCT);
            const x2 = x * x;
            const den = Math.sqrt((1 - x2) * (1 - x2) + x2 * invQ2) + 1e-9;
            let mag;
            if (lp && hp && !bp) {
                mag = Math.abs(1 - x2) / den;
            } else {
                mag = 0;
                if (lp || (!bp && !hp)) mag = 1 / den;
                if (bp) mag = Math.max(mag, (x / Q) / den);
                if (hp) mag = Math.max(mag, x2 / den);
            }
            const resp = clamp01((20 * Math.log10(mag + 1e-6) + 34) / 46);
            this.barResp[i] = resp;

            // input spectrum: first four harmonics of each voice at its smoothed pitch
            let ex = 0;
            for (let v = 0; v < 3; v++) {
                const pp = 0.06 + 0.62 * this.pitchS[v];
                const vv = vols[v];
                for (let k = 0; k < 4; k++) {
                    const a = 1 - Math.abs((p - (pp + LOG2K[k] / SPAN_OCT)) * nb) / 1.6;
                    if (a > 0) ex += vv * a / (k + 1);
                }
            }
            let drive = 0.18 + 0.55 * (ex > 1 ? 1 : ex) + 0.20 * energy + 0.30 * imp + 0.12 * tension;
            drive *= 1 - 0.45 * ag;
            const tgt = resp * (0.42 + 0.58 * (drive > 1 ? 1 : drive));
            const cur = this.barH[i];
            const nv = cur + (tgt - cur) * (tgt > cur ? up : dn);
            this.barH[i] = nv;
            const pv = this.barPk[i] - pk;
            this.barPk[i] = pv > nv ? pv : nv;
        }
    }

    _simPads(dt) {
        const np = this.L.nPads;
        if (np <= 0) return;
        const dec = dt * 3.5;
        for (let i = 0; i < np; i++) {
            const a = this.padAge[i];
            if (a > 0) this.padAge[i] = a > dec ? a - dec : 0;
        }
        const chase = this.fx.chase;
        if (chase > 0) {
            const i0 = Math.floor(this.internalT * 11) % np;
            if (this.padAge[i0] < 1) this.padAge[i0] = 1;
            if (chase > 1) {
                const i1 = np - 1 - i0;
                if (this.padAge[i1] < 1) this.padAge[i1] = 1;
            }
        }
    }

    _simRegisterFile(dt, regs) {
        const { bitAge, shownRegs } = this;
        for (let i = 0; i < bitAge.length; i++) bitAge[i] = Math.max(0, bitAge[i] - dt * BIT_COOLING);
        if (regs && regs.length >= REGISTERS) {
            for (let r = 0; r < REGISTERS; r++) {
                const changed = this.hasRegs ? regs[r] ^ shownRegs[r] : 0;
                for (let bit = 0; changed >> bit; bit++) if ((changed >> bit) & 1) bitAge[r * 8 + bit] = 1;
                shownRegs[r] = regs[r];
            }
        }
        this.hasRegs = Boolean(regs && regs.length >= REGISTERS);
    }

    _simElectrons(dt, imp) {
        const scale = (0.7 + 0.3 * this.smoothedSpeed) * (1.0 + imp * 0.45) * (this.stage >= 2 ? 0.55 : 1.0);
        for (let v = 0; v < 3; v++) {
            const pool = this.electrons[v];
            for (let e = 0; e < pool.length; e++) {
                const el = pool[e];
                if (!el.active) continue;
                el.pos += dt * el.speed * scale;
                if (el.pos >= 1.0) {
                    el.active = false;
                    el.pos = 0.0;
                    this.arrive[v] = 1.0;
                }
            }
            const a = this.arrive[v];
            this.arrive[v] = a > dt * 4 ? a - dt * 4 : 0;

            // OUT-stage VU (fast attack, slow release) + peak hold
            const lvl = Math.max(this.vols[v] * 0.85, this.arrive[v] * 0.8);
            const cur = this.vu[v];
            this.vu[v] = cur + (lvl - cur) * Math.min(1, dt * (lvl > cur ? 30 : 9));
            const pv = this.vuPk[v] - dt * 0.6;
            this.vuPk[v] = pv > this.vu[v] ? pv : this.vu[v];
        }
    }

    _computeBusSteps(state, tension, locked) {
        const fx = this.fx;
        let base = fx.busBase;
        if (state === 'playing' && this.hy[2]) base = 1;
        else if (state === 'buildup' && this.hy[3]) base = 2;
        else if (state === 'climax' && locked) base = 3;
        const cap = this.hy[4] ? 3 : 2;
        for (let v = 0; v < 3; v++) {
            let s = base + (this.vols[v] > 0.72 ? 1 : 0) + this.impStep;
            if (s > 3) s = 3;
            if (state !== 'climax' && s > cap) s = cap;
            this.busStep[v] = s;
        }
    }

    // -----------------------------------------------------
    // DRAW PRIMITIVES: one integer, clipped fillRect path
    // -----------------------------------------------------
    _setClip(x0, y0, x1, y1) {
        this._cx0 = x0 < 0 ? 0 : x0;
        this._cy0 = y0 < 0 ? 0 : y0;
        this._cx1 = x1 > this._W ? this._W : x1;
        this._cy1 = y1 > this._H ? this._H : y1;
    }

    _clipAll() {
        this._cx0 = 0;
        this._cy0 = 0;
        this._cx1 = this._W;
        this._cy1 = this._H;
    }

    _r(ctx, x, y, rw, rh) {
        let x0 = Math.floor(x);
        let y0 = Math.floor(y);
        let x1 = Math.floor(x + rw);
        let y1 = Math.floor(y + rh);
        if (x0 < this._cx0) x0 = this._cx0;
        if (y0 < this._cy0) y0 = this._cy0;
        if (x1 > this._cx1) x1 = this._cx1;
        if (y1 > this._cy1) y1 = this._cy1;
        if (x1 > x0 && y1 > y0) ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }

    _housing(ctx, x, y, w, h, body) {
        if (w < 4 || h < 4) return;
        const S = this.S;
        ctx.fillStyle = PAL[BLK];
        this._r(ctx, x + 2, y + 2, w, h);               // hard drop shadow
        ctx.fillStyle = body;
        this._r(ctx, x, y, w, h);
        ctx.fillStyle = S.hi;                            // 1px bevel highlight
        this._r(ctx, x, y, w, 1);
        this._r(ctx, x, y, 1, h);
        ctx.fillStyle = S.lo;                            // 1px bevel shade
        this._r(ctx, x + 1, y + h - 1, w - 1, 1);
        this._r(ctx, x + w - 1, y + 1, 1, h - 1);
    }

    // -----------------------------------------------------
    // SUBSTRATE: sweeps, dot grid, pad rings, lower substrate
    // -----------------------------------------------------
    _drawSweeps(ctx, w, h) {
        const n = this.sweepMix >= 0.75 ? 2 : (this.sweepMix >= 0.25 ? 1 : 0);
        if (n === 0) return;
        const ramp = this.stage >= 2 ? COPPER_COOL[this.stage - 2] : COPPER[this.copperFamily];
        for (let k = 0; k < n; k++) {
            const ph = this.internalT * (0.55 + 0.27 * k) + k * 2.4;
            const cy = Math.floor((h - 1) * (0.5 + 0.46 * Math.sin(ph)));
            // the bright centre line only flares on a graded beat (local accent, never a flash)
            const centre = this.impStep >= 2 ? ramp[2] : ramp[1];
            if (n === 2) {
                // climax: 5-line copper bar  c0 c1 centre c1 c0
                ctx.fillStyle = ramp[0]; this._r(ctx, 0, cy - 2, w, 1); this._r(ctx, 0, cy + 2, w, 1);
                ctx.fillStyle = ramp[1]; this._r(ctx, 0, cy - 1, w, 1); this._r(ctx, 0, cy + 1, w, 1);
                ctx.fillStyle = centre; this._r(ctx, 0, cy, w, 1);
            } else {
                // buildup: dim 3-line bar  c0 centre c0
                ctx.fillStyle = ramp[0]; this._r(ctx, 0, cy - 1, w, 1); this._r(ctx, 0, cy + 1, w, 1);
                ctx.fillStyle = ramp[1]; this._r(ctx, 0, cy, w, 1);
            }
        }
    }

    _drawGrid(ctx, w, h) {
        const L = this.L;
        const S = this.S;
        const step = L.detail >= 1 ? 16 : 24;
        const flow = Math.floor(this.internalT * 9);
        let gi = 0;
        if (this.impStep >= 3) gi = 2;
        else if (this.impStep >= 1 || (this.busAccentPhase === 1 && this.fx.busBase > 0)) gi = 1;
        ctx.fillStyle = S.grid[gi];
        // dots drift along the signal flow: left->right (landscape) / top->bottom (portrait)
        const offX = L.portrait ? 5 : (flow % step);
        const offY = L.portrait ? (flow % step) : 5;
        for (let y = offY; y < h; y += step) {
            for (let x = offX; x < w; x += step) ctx.fillRect(x, y, 1, 1);
        }
    }

    _drawPadRow(ctx, y) {
        const L = this.L;
        const S = this.S;
        const np = L.nPads;
        for (let i = 0; i < np; i++) {
            const age = this.padAge[i];
            let col = S.padOff;
            if (age > 0.66) col = S.padOn[3];
            else if (age > 0.33) col = S.padOn[2];
            else if (age > 0.08) col = S.padOn[1];
            ctx.fillStyle = col;
            this._r(ctx, L.padX0 + i * 8, y, 3, 2);
        }
    }

    // Everything here may be hidden by a floor DSE; nothing essential lives below the horizon.
    // Quiet logic-array fabric on the 8x8 char grid. A pad flash on the top ring runs down its
    // column, so the substrate answers the beat without ever competing with a floor DSE.
    _drawLower(ctx, w, h) {
        const L = this.L;
        const S = this.S;
        const hz = L.horizon;
        if (h - hz < 12) return;
        ctx.fillStyle = S.rail;
        this._r(ctx, 0, hz + 2, w, 1);
        ctx.fillStyle = S.grat;
        this._r(ctx, 0, h - 9, w, 1);
        if (this.hasRegs && this._drawRegisterFile(ctx, w, hz + 5, h - 11)) {
            this._drawPadRow(ctx, h - 5);
            return;
        }
        if (L.detail < 1) return;
        const np = L.nPads;
        const yEnd = h - 14;
        const colStep = L.detail >= 2 ? 1 : 2;               // LOD: half the columns on large buffers
        for (let y = hz + 10, j = 0; y + 3 <= yEnd; y += 8, j++) {
            for (let i = 0; i < np; i += colStep) {
                const hs = ((i * 73856093) ^ (j * 19349663)) >>> 0;
                if ((hs & 7) >= 3) continue;                      // 3 of 8 cells exist
                const age = this.padAge[i];
                let col;
                if (age > 0.66) col = S.padOn[3];
                else if (age > 0.33) col = S.padOn[2];
                else if (age > 0.08) col = S.padOn[1];
                else col = (hs & 8) !== 0 ? S.rail : S.grat;
                ctx.fillStyle = col;
                this._r(ctx, L.padX0 + i * 8, y, 5, 3);
            }
        }
        this._drawPadRow(ctx, h - 5);
    }

    // One column per register, bit 7 on top. false: not enough room for legible cells.
    _drawRegisterFile(ctx, w, top, bottom) {
        const S = this.S;
        const isRow = w >= 200;                              // four groups side by side, else 2 x 2
        const slots = isRow ? REGISTERS + 3 : 2 * 7 + 1;     // columns including the gaps
        const lines = isRow ? 1 : 2;
        const cellX = Math.min(14, Math.floor((w - 12) / slots));
        const cellY = Math.floor(((bottom - top) / lines - 10) / 8);
        if (cellX < 4 || cellY < 3) return false;
        const left = Math.floor((w - slots * cellX) / 2);
        for (let g = 0; g < REGISTER_GROUPS.length; g++) {
            const group = REGISTER_GROUPS[g];
            const x0 = left + (isRow ? group.first + g : (g & 1) * 8) * cellX;
            const y0 = top + (isRow ? 0 : (g >> 1) * Math.floor((bottom - top) / 2));
            this._label(ctx, group.label, x0, y0 + 8 * cellY + 2, group.count * cellX, S.rail);
            ctx.fillStyle = S.rail;
            this._r(ctx, x0, y0 + 8 * cellY, isRow ? group.count * cellX - 1 : 7 * cellX - 1, 1);
            // In 2 x 2 the four filter registers fill the width of seven.
            const wide = isRow ? cellX : Math.floor(7 * cellX / group.count);
            for (let r = 0; r < group.count; r++) {
                const reg = group.first + r;
                const value = this.shownRegs[reg];
                for (let bit = 0; bit < 8; bit++) {
                    const age = this.bitAge[reg * 8 + bit];
                    const x = x0 + r * wide;
                    const y = y0 + (7 - bit) * cellY;
                    if ((value >> bit) & 1) {
                        ctx.fillStyle = age > 0.85 ? S.padOn[2] : (age > 0.45 ? S.padOn[1] : S.rail);
                        this._r(ctx, x, y, wide - 2, Math.max(2, cellY - 3));
                    } else {
                        ctx.fillStyle = age > 0.5 ? S.rail : S.grat;
                        this._r(ctx, x + (wide >> 1) - 1, y + (cellY >> 1) - 1, 2, 1);
                    }
                }
            }
        }
        return true;
    }

    _label(ctx, text, x, y, room, color) {
        if (text.length * GLYPH_STEP > room + 2) return;
        ctx.fillStyle = color;
        for (let i = 0; i < text.length; i++) {
            const rows = getGlyphRowRuns(text[i]);
            for (let line = 0; line < rows.length; line++) {
                for (const run of rows[line]) this._r(ctx, x + i * GLYPH_STEP + run.start, y + line, run.len, 1);
            }
        }
    }

    // -----------------------------------------------------
    // BUS, CLOCK DASHES, ELECTRON SPRITES
    // -----------------------------------------------------
    _busSegs(ctx, v, grow, col) {
        const L = this.L;
        const bt = L.bt;
        const yS = L.busYS[v];
        const yE = L.busYE[v];
        const mx = L.busMX[v];
        ctx.fillStyle = col;
        if (!L.portrait) {
            this._r(ctx, L.busX0, yS - grow, mx - L.busX0 + bt + grow, bt + grow * 2);
            const vy0 = (yS < yE ? yS : yE) - grow;
            const vy1 = (yS > yE ? yS : yE) + bt + grow;
            this._r(ctx, mx - grow, vy0, bt + grow * 2, vy1 - vy0);
            this._r(ctx, mx, yE - grow, L.vcfX - mx, bt + grow * 2);
        } else {
            this._r(ctx, L.busX0, yS - grow, mx - L.busX0 + bt + grow, bt + grow * 2);
            this._r(ctx, mx - grow, yS - grow, bt + grow * 2, yE - yS + grow);
        }
    }

    _drawBuses(ctx) {
        const L = this.L;
        const S = this.S;
        const fx = this.fx;
        const bt = L.bt;
        let maxStep = 0;
        for (let v = 0; v < 3; v++) {
            const step = this.busStep[v];
            if (step > maxStep) maxStep = step;
            if (fx.halo > 0 && step > 0) {
                if (fx.halo > 1) this._busSegs(ctx, v, 2, S.bus[0]);
                this._busSegs(ctx, v, 1, S.bus[step > 1 ? 1 : 0]);
            }
            const col = step === 0 ? S.bus[0] : (step === 1 ? S.bus[1] : (step === 2 ? S.volCol[v] : S.bus[3]));
            this._busSegs(ctx, v, 0, col);
        }
        // post-filter output bus (landscape with OUT stage)
        if (!L.portrait && L.outW > 0) {
            const r = L.vcfX + L.vcfW;
            if (L.outX > r) {
                if (fx.halo > 0 && maxStep > 0) {
                    ctx.fillStyle = S.bus[0];
                    this._r(ctx, r, L.busYO - fx.halo, L.outX - r, bt + fx.halo * 2);
                }
                ctx.fillStyle = S.bus[maxStep];
                this._r(ctx, r, L.busYO, L.outX - r, bt);
            }
        }
        // vias at the corners + filter-routing LEDs at the VCF input (SID $D417 bits 0..2)
        for (let v = 0; v < 3; v++) {
            const yS = L.busYS[v];
            const yE = L.busYE[v];
            const mx = L.busMX[v];
            ctx.fillStyle = S.via;
            this._r(ctx, mx - 1, yS - 1, bt + 2, bt + 2);
            const routed = ((this.filtRoute >> v) & 1) !== 0;
            if (!L.portrait) {
                this._r(ctx, mx - 1, yE - 1, bt + 2, bt + 2);
                if (mx - L.busX0 >= 40) this._r(ctx, L.busX0 + ((mx - L.busX0) >> 1) - 2, yS - 1, 5, bt + 2);
                if (L.vcfX - mx >= 40) this._r(ctx, mx + ((L.vcfX - mx) >> 1) - 2, yE - 1, 5, bt + 2);
                ctx.fillStyle = routed ? S.ledOn : S.ledOff;
                this._r(ctx, L.vcfX - 3, yE - 1, 2, bt + 2);
            } else {
                ctx.fillStyle = routed ? S.ledOn : S.ledOff;
                this._r(ctx, mx - 1, yE - 3, bt + 2, 2);
            }
        }
    }

    _drawClock(ctx) {
        const fx = this.fx;
        if (fx.dash <= 0) return;
        const L = this.L;
        const S = this.S;
        const bt = L.bt;
        const pitch = 12;
        const spd = 22 + 16 * fx.dash;
        for (let v = 0; v < 3; v++) {
            ctx.fillStyle = this.busStep[v] >= 3 ? S.volCol[v] : S.bus[3];
            const tot = L.pathTot[v];
            const off = (this.internalT * spd + v * 4) % pitch;
            for (let d = off; d < tot; d += pitch) {
                if (this._pathPoint(v, d)) this._r(ctx, this._px, this._py, bt, bt);
            }
        }
    }

    _drawElectrons(ctx) {
        const L = this.L;
        const S = this.S;
        const bt = L.bt;
        const trail = this.fx.trail;
        const stepPx = bt + 3;
        for (let v = 0; v < 3; v++) {
            const pool = this.electrons[v];
            const tot = L.pathTot[v];
            if (!(tot > 0)) continue;
            const head = this.busStep[v] === 2 ? S.bus[3] : S.volCol[v];
            for (let e = 0; e < pool.length; e++) {
                const el = pool[e];
                if (!el.active) continue;
                const d = el.pos * tot;
                for (let k = trail; k >= 0; k--) {
                    if (!this._pathPoint(v, d - k * stepPx)) continue;
                    const x = this._px;
                    const y = this._py;
                    if (k > 0) {
                        ctx.fillStyle = k === 1 ? S.trail1[v] : S.trail2[v];
                        this._r(ctx, x, y, bt, bt);
                        continue;
                    }
                    ctx.fillStyle = head;
                    if (el.type === 0) this._r(ctx, x, y, bt + 1, bt + 1);                       // freq: fat pixel
                    else if (el.type === 1) this._r(ctx, x - 1, y - 1, bt + 2, bt + 2);          // PW: block
                    else if (this._phz) this._r(ctx, x - 2, y, bt + 4, bt);                       // env: bar
                    else this._r(ctx, x, y - 2, bt, bt + 4);
                }
            }
        }
    }

    // -----------------------------------------------------
    // VOICE MODULE: housing + ADSR tracer + scope core
    // -----------------------------------------------------
    _trace(ctx, ctrl, x0, n, yB, rng, ph, cyc, pw, col) {
        ctx.fillStyle = col;
        let runStart = 0;
        let runY = 0;
        for (let i = 0; i < n; i++) {
            let f = ph + (i / n) * cyc;
            f -= Math.floor(f);
            let val = 1;
            // combined waveforms behave like a digital AND on the real chip
            if (ctrl & 16) { const tri = f < 0.5 ? f * 2 : 2 - f * 2; if (tri < val) val = tri; }
            if (ctrl & 32) { if (f < val) val = f; }
            if ((ctrl & 64) && f >= pw) val = 0;
            const y = yB - Math.floor(val * rng + 0.5);
            if (i === 0) {
                runStart = 0;
                runY = y;
                continue;
            }
            if (y !== runY) {
                this._r(ctx, x0 + runStart, runY, i - runStart, 1);          // flat run
                const lo = y < runY ? y : runY;
                const hi = y < runY ? runY : y;
                this._r(ctx, x0 + i, lo, 1, hi - lo + 1);                    // vertical connector
                runStart = i + 1;
                runY = y;
            }
        }
        if (runStart <= n - 1) this._r(ctx, x0 + runStart, runY, n - runStart, 1);
    }

    _drawCore(ctx, v, x, y, cw, ch) {
        if (cw < 4 || ch < 4) return;
        const S = this.S;
        const L = this.L;
        const fx = this.fx;
        const ctrl = this.ctrl[v];
        const vol = this.vols[v];
        this._setClip(x, y, x + cw, y + ch);
        ctx.fillStyle = PAL[BLK];
        this._r(ctx, x, y, cw, ch);

        // scope graticule on the 8-px char-cell grid
        ctx.fillStyle = S.grat;
        this._r(ctx, x, y + (ch >> 1), cw, 1);
        if (cw >= 16 && ch >= 8) {
            for (let gx = x + 8; gx < x + cw - 1; gx += 8) this._r(ctx, gx, y + 1, 1, ch - 2);
        }

        const padY = ch >= 12 ? 2 : 1;
        const top = y + padY;
        const span = Math.max(1, ch - padY * 2 - 1);
        const x0 = x + 1;
        const n = Math.max(1, cw - 2);
        const gate = (ctrl & 1) !== 0;
        const flat = (ctrl & 8) !== 0 || (ctrl & 0xF0) === 0 ||
            ((ctrl & 0x80) !== 0 && (ctrl & 0x70) !== 0) || (vol < 0.04 && !gate);
        const traceCol = (this.impStep >= 3 && this.stage < 2) ? S.bus[3] : S.volCol[v];

        if (flat) {
            ctx.fillStyle = S.dim;
            this._r(ctx, x0, top + (span >> 1), n, 1);
        } else {
            const amp = 0.30 + 0.70 * (vol > 1 ? 1 : vol);
            const half = Math.floor((1 - amp) * 0.5 * span);
            const yB = top + span - half;
            const rng = Math.max(0, span - half * 2);
            if (ctrl & 0x80) {
                // NOISE: LFSR samples as multicolor-style 2x1 fat pixels
                const buf = this.noiseBuf[v];
                const cols = Math.min(buf.length, n >> 1);
                ctx.fillStyle = traceCol;
                for (let i = 0; i < cols; i++) {
                    this._r(ctx, x0 + i * 2, yB - Math.floor(buf[i] / 255 * rng + 0.5), 2, 1);
                }
            } else {
                const pw = this.pwS[v];
                const cyc = 1.0 + 2.4 * this.pitchS[v];
                const ph = this.phase[v];
                const g = L.detail >= 1 ? fx.ghost : 0;
                if (g >= 2) this._trace(ctx, ctrl, x0, n, yB, rng, ph - 0.11, cyc, pw, S.trail2[v]);
                if (g >= 1) this._trace(ctx, ctrl, x0, n, yB, rng, ph - 0.055, cyc, pw, S.trail1[v]);
                this._trace(ctx, ctrl, x0, n, yB, rng, ph, cyc, pw, traceCol);
            }
        }

        // hard / medium beat: local frame flash on the lead voice only (never full-screen)
        if (this.flash[v] > 0) {
            ctx.fillStyle = S.bus[3];
            this._r(ctx, x, y, cw, 1);
            this._r(ctx, x, y + ch - 1, cw, 1);
            this._r(ctx, x, y, 1, ch);
            this._r(ctx, x + cw - 1, y, 1, ch);
        }
        this._clipAll();
    }

    _drawAdsr(ctx, v, x, y, cw, ch) {
        if (cw < 6 || ch < 6) return;
        const S = this.S;
        this._setClip(x, y, x + cw, y + ch);
        ctx.fillStyle = PAL[BLK];
        this._r(ctx, x, y, cw, ch);

        const ad = this.adReg[v];
        const sr = this.srReg[v];
        const Sn = sr >> 4;
        // segment widths follow the real A/D/R nibbles, sustain level follows S
        const aW = 0.10 + 0.20 * ((ad >> 4) / 15);
        const dW = 0.10 + 0.20 * ((ad & 15) / 15);
        const sW = 0.18;
        const rW = 0.10 + 0.20 * ((sr & 15) / 15);
        const tot = aW + dW + sW + rW;
        const fA = aW / tot;
        const fD = (aW + dW) / tot;
        const fS = (aW + dW + sW) / tot;
        const wv = cw - 1;
        const hv = ch - 1;
        const xA = x + Math.floor(wv * fA);
        const xD = x + Math.floor(wv * fD);
        const xS = x + Math.floor(wv * fS);
        const xE = x + wv;
        const yBot = y + hv;
        const yS = yBot - Math.round((Sn / 15) * hv);

        if (x >= 0 && y >= 0 && x + cw <= this._W && y + ch <= this._H) {
            // block fully inside the buffer: allocation-free run-merged Bresenham
            drawAliasedLine(ctx, x, yBot, xA, y, S.dim);
            drawAliasedLine(ctx, xA, y, xD, yS, S.dim);
            drawAliasedLine(ctx, xD, yS, xS, yS, S.dim);
            drawAliasedLine(ctx, xS, yS, xE, yBot, S.dim);
        } else {
            const c = this._clip;
            c.minX = x < 0 ? 0 : x;
            c.minY = y < 0 ? 0 : y;
            c.maxX = x + cw > this._W ? this._W : x + cw;
            c.maxY = y + ch > this._H ? this._H : y + ch;
            if (c.maxX > c.minX && c.maxY > c.minY) {
                drawAliasedLineClipped(ctx, x, yBot, xA, y, S.dim, c);
                drawAliasedLineClipped(ctx, xA, y, xD, yS, S.dim, c);
                drawAliasedLineClipped(ctx, xD, yS, xS, yS, S.dim, c);
                drawAliasedLineClipped(ctx, xS, yS, xE, yBot, S.dim, c);
            }
        }

        // tracer dot follows the simulated hardware envelope phase
        const env = this.envLvl[v];
        const ph = this.envPh[v];
        let dx = x;
        let dy = yBot - env * hv;
        if (ph === ENV_ATTACK) {
            dx = x + wv * fA * env;
        } else if (ph === ENV_DECAY) {
            const q = Sn < 15 ? clamp01((1 - env) / (1 - Sn / 15)) : 1;
            dx = x + wv * (fA + (fD - fA) * q);
        } else if (ph === ENV_SUSTAIN) {
            dx = x + wv * (fD + (fS - fD) * (0.5 + 0.4 * Math.sin(this.internalT * 2.2 + v)));
        } else if (ph === ENV_RELEASE) {
            const q = clamp01(1 - env / this.envRel[v]);
            dx = x + wv * (fS + (1 - fS) * q);
        } else {
            dy = yBot;
        }
        ctx.fillStyle = ph === ENV_IDLE ? S.dim : S.volCol[v];
        this._r(ctx, dx - 1, dy - 1, 2, 2);
        this._clipAll();
    }

    _drawVoice(ctx, v) {
        const L = this.L;
        const mx = L.modX;
        const my = L.modY[v];
        const mw = L.modW;
        const mh = L.modH;
        if (mw < 8 || mh < 6) return;
        this._housing(ctx, mx, my, mw, mh, this.S.bodyV);
        const pad = L.pad;
        if (L.hasAdsr) {
            this._drawAdsr(ctx, v, mx + pad, my + pad, L.adsrW, L.innerH);
            this._drawCore(ctx, v, mx + pad * 2 + L.adsrW, my + pad, L.coreW, L.innerH);
        } else {
            this._drawCore(ctx, v, mx + pad, my + pad, L.coreW, L.innerH);
        }
    }

    // -----------------------------------------------------
    // VCF: spectrum bars under the 2-pole response curve, cutoff needle, moire in climax
    // -----------------------------------------------------
    _drawVcf(ctx) {
        const L = this.L;
        const S = this.S;
        const fx = this.fx;
        const x = L.vcfX;
        const y = L.vcfY;
        const w = L.vcfW;
        const h = L.vcfH;
        if (w < 10 || h < 8) return;
        this._housing(ctx, x, y, w, h, S.bodyF);

        const sx = L.specX;
        const sy = L.specY;
        const sw = L.specW;
        const sh = L.specH;
        if (sw >= 6 && sh >= 6) {
            this._setClip(sx, sy, sx + sw, sy + sh);
            ctx.fillStyle = PAL[BLK];
            this._r(ctx, sx, sy, sw, sh);

            // dB graticule on the 8-px char grid
            ctx.fillStyle = S.grat;
            for (let gy = sy + sh - 9; gy > sy; gy -= 8) this._r(ctx, sx, gy, sw, 1);

            const nb = L.specN;
            if (nb >= 3) {
                const pitch = L.specPitch;
                const barW = pitch - 1;
                const x0 = sx + 1 + ((sw - 2 - nb * pitch + 1) >> 1);
                const baseY = sy + sh - 1;
                const maxH = Math.max(4, sh - 3);

                // climax interference: two combs of different pitch drifting in opposite directions
                if (fx.moire > 0 && L.detail >= 1) {
                    const shift = Math.floor(this.internalT * 14);
                    ctx.fillStyle = S.grat;
                    for (let cx = sx + (shift % 5); cx < sx + sw; cx += 5) this._r(ctx, cx, sy, 1, sh);
                    ctx.fillStyle = S.bus[0];
                    for (let cx = sx + sw - 1 - (shift % 6); cx >= sx; cx -= 6) this._r(ctx, cx, sy, 1, sh);
                }

                // spectrum bars with raster-style colour bands (colour depends on absolute height)
                const t1 = Math.floor(maxH * 0.18);
                const t2 = Math.floor(maxH * 0.38);
                const t3 = Math.floor(maxH * 0.62);
                for (let i = 0; i < nb; i++) {
                    const bx = x0 + i * pitch;
                    const bh = Math.round(this.barH[i] * maxH);
                    if (bh > 0) {
                        let top = baseY + 1;
                        let n = bh < t1 ? bh : t1;
                        ctx.fillStyle = S.spec[0];
                        this._r(ctx, bx, top - n, barW, n);
                        top -= n;
                        if (bh > t1) {
                            n = (bh < t2 ? bh : t2) - t1;
                            ctx.fillStyle = S.spec[1];
                            this._r(ctx, bx, top - n, barW, n);
                            top -= n;
                        }
                        if (bh > t2) {
                            n = (bh < t3 ? bh : t3) - t2;
                            ctx.fillStyle = S.spec[2];
                            this._r(ctx, bx, top - n, barW, n);
                            top -= n;
                        }
                        if (bh > t3) {
                            n = bh - t3;
                            ctx.fillStyle = S.spec[3];
                            this._r(ctx, bx, top - n, barW, n);
                        }
                    }
                    const pk = Math.round(this.barPk[i] * maxH);
                    if (pk > bh + 1) {
                        ctx.fillStyle = S.peak;
                        this._r(ctx, bx, baseY - pk + 1, barW, 1);
                    }
                }

                // filter response curve (what the 6581 filter does to the spectrum)
                ctx.fillStyle = S.curve;
                for (let i = 0; i < nb; i++) {
                    const yc = baseY - Math.round(this.barResp[i] * maxH) + 1;
                    const bx = x0 + i * pitch;
                    this._r(ctx, bx, yc, barW, 1);
                    if (i < nb - 1) {
                        const yn = baseY - Math.round(this.barResp[i + 1] * maxH) + 1;
                        const lo = yc < yn ? yc : yn;
                        const hi = yc < yn ? yn : yc;
                        this._r(ctx, bx + barW, lo, 1, hi - lo + 1);
                    }
                }

                // cutoff needle (width / colour step follow the graded beat impulse)
                const cutPos = 0.10 + 0.80 * this.cutS;
                const nx = x0 + Math.round(cutPos * (nb - 1) * pitch) + (barW >> 1);
                const ns = this.impStep;
                const nw = ns >= 2 ? 2 : 1;
                ctx.fillStyle = S.needle[ns >= 3 ? 2 : (ns >= 1 ? 1 : 0)];
                this._r(ctx, nx, sy, nw, sh);
                this._r(ctx, nx - 1, sy + 1, nw + 2, 1);
            }

            if (this.vcfFlash > 0) {
                ctx.fillStyle = S.bus[3];
                this._r(ctx, sx, sy, sw, 1);
                this._r(ctx, sx, sy + sh - 1, sw, 1);
                this._r(ctx, sx, sy, 1, sh);
                this._r(ctx, sx + sw - 1, sy, 1, sh);
            }
            this._clipAll();
        }

        // LP / BP / HP mode pips in the housing's top pad row
        if (L.vcfPad >= 2 && w >= 20) {
            for (let k = 0; k < 3; k++) {
                ctx.fillStyle = ((this.filtMode >> k) & 1) !== 0 ? S.ledOn : S.ledOff;
                this._r(ctx, x + w - 14 + k * 4, y + 1, 3, 1);
            }
        }
    }

    // -----------------------------------------------------
    // OUT STAGE (landscape): three voice VU bars scaled by the master volume register
    // -----------------------------------------------------
    _drawOut(ctx) {
        const L = this.L;
        const S = this.S;
        if (L.portrait || L.outW < 12) return;
        const x = L.outX;
        const y = L.outY;
        const w = L.outW;
        const h = L.outH;
        this._housing(ctx, x, y, w, h, S.bodyF);
        const sx = x + 2;
        const sy = y + 2;
        const sw = w - 4;
        const sh = h - 4;
        if (sw < 7 || sh < 6) return;
        this._setClip(sx, sy, sx + sw, sy + sh);
        ctx.fillStyle = PAL[BLK];
        this._r(ctx, sx, sy, sw, sh);
        const bw = Math.max(2, Math.floor((sw - 4) / 3));
        const total = bw * 3 + 2;
        const bx0 = sx + ((sw - total) >> 1);
        const baseY = sy + sh - 1;
        const maxH = sh - 2;
        const gain = 0.35 + 0.65 * (this.volReg / 15);
        ctx.fillStyle = S.grat;
        for (let gy = baseY - 8; gy > sy; gy -= 8) this._r(ctx, sx, gy, sw, 1);
        for (let v = 0; v < 3; v++) {
            const bx = bx0 + v * (bw + 1);
            const bh = Math.round(this.vu[v] * maxH * gain);
            if (bh > 0) {
                ctx.fillStyle = S.volCol[v];
                this._r(ctx, bx, baseY - bh + 1, bw, bh);
            }
            const pk = Math.round(this.vuPk[v] * maxH * gain);
            if (pk > bh + 1) {
                ctx.fillStyle = S.peak;
                this._r(ctx, bx, baseY - pk + 1, bw, 1);
            }
        }
        this._clipAll();
    }

    // -----------------------------------------------------
    // RASTER BEAM for starting / stopping (opaque Bayer dither band + 3-line beam, no alpha)
    // -----------------------------------------------------
    _drawBeam(ctx, w, h, reveal) {
        const S = this.S;
        const band = clampInt(Math.floor(h * 0.06), 3, 12);
        const front = 3 + Math.floor(reveal * (h + band));   // beam is visible from the very first frame
        ctx.fillStyle = PAL[BLK];
        if (front < h) this._r(ctx, 0, front < 0 ? 0 : front, w, h - (front < 0 ? 0 : front));
        const y0 = Math.max(0, front - band);
        const y1 = Math.min(h, front);
        const cols = Math.ceil(w / 2);
        for (let y = y0; y < y1; y += 2) {
            const vis = (front - 1 - y) / band;
            const level = Math.round((vis < 0 ? 0 : (vis > 1 ? 1 : vis)) * 16);
            if (level >= 16) continue;
            const rowH = Math.min(2, y1 - y);
            const brow = ((y >> 1) & 3) * 4;
            let runStart = -1;
            for (let c = 0; c <= cols; c++) {
                const masked = c < cols && BAYER_4X4[brow + (c & 3)] >= level;
                if (masked) {
                    if (runStart < 0) runStart = c;
                } else if (runStart >= 0) {
                    this._r(ctx, runStart * 2, y, (c - runStart) * 2, rowH);
                    runStart = -1;
                }
            }
        }
        if (front > 0 && front <= h + 3) {
            for (let j = 0; j < 3; j++) {
                ctx.fillStyle = S.beam[j];
                this._r(ctx, 0, front - 3 + j, w, 1);
            }
        }
    }

    // =====================================================
    // RENDER
    // =====================================================
    render(ctx, width, height, t, state, stateTime, metrics) {
        const safeT = Number.isFinite(t) ? t : (this.lastT !== null ? this.lastT : 0);

        if (
            !ctx ||
            !Number.isFinite(width) ||
            !Number.isFinite(height) ||
            width <= 0 ||
            height <= 0 ||
            !Number.isFinite(width / height)
        ) {
            this.lastT = safeT;
            return;
        }

        const w = Math.floor(width);
        const h = Math.floor(height);
        if (w <= 0 || h <= 0) {
            this.lastT = safeT;
            return;
        }

        if (state === 'idle') {
            this.lastT = safeT;
            this.lastState = 'idle';
            this.stateAge = 0;
            // Off stage: cooling / sweep / accent state must not leak into the next run.
            this.afterglowMix = 0;
            this.sweepMix = 0;
            this.vcfFlash = 0;
            this.noiseHit = 0;
            this.flash.fill(0);
            this.hy.fill(0);
            return;
        }

        // PAL-friendly dt: small hiccups are clamped, long pauses (tab switch) use one nominal tick.
        let dt = this.lastT === null ? NOMINAL_DT : (safeT - this.lastT);
        this.lastT = safeT;
        if (!Number.isFinite(dt) || dt < 0 || dt > 0.25) dt = NOMINAL_DT;
        else if (dt > MAX_DT) dt = MAX_DT;

        if (this.lastState !== state) {
            this.lastState = state;
            this.stateAge = 0;
        } else {
            this.stateAge += dt;
        }

        // ---------------------------------------------------------
        // Defensive metric parsing (every field optional)
        // ---------------------------------------------------------
        const m = metrics || {};
        const energy = clamp01(m.energy ?? 0.35);
        const pulse = clamp01(m.pulse ?? 0);
        const tension = clamp01(m.tensionPct ?? 0.3);
        const locked = Boolean(m.isClimaxLocked);

        const beatArr = m.beat;
        const beatEnv = beatArr && beatArr.length > 0 ? clamp01(beatArr[0]) : 0;
        const impArr = m.beatImpulse;
        const imp = impArr && impArr.length > 0 ? clamp01(impArr[0]) : beatEnv;
        const beatStarted = Boolean(m.beatStarted);
        const beatStrength = Number.isFinite(m.beatStrength) ? clamp01(m.beatStrength) : imp;
        const beatLevelIn = Number.isFinite(m.beatLevel) ? m.beatLevel : 0;

        const smooth = (Array.isArray(m.smooth) || ArrayBuffer.isView(m.smooth)) ? m.smooth : null;
        this.vols[0] = readChannel(smooth, 0, energy);
        this.vols[1] = readChannel(smooth, 1, energy * 0.9);
        this.vols[2] = readChannel(smooth, 2, energy * 0.8);

        const hasRegs = Boolean(m.regs && m.regs.length >= 24);
        const regs = hasRegs ? m.regs : null;

        // Layout is cached per size; rotation / resize keeps every simulation object alive.
        this._W = w;
        this._H = h;
        this._layout(w, h);
        this._clipAll();
        const L = this.L;

        // ---------------------------------------------------------
        // Macro state profile (tension decides WHAT behaves HOW)
        // ---------------------------------------------------------
        const known = Object.prototype.hasOwnProperty.call(PROFILES, state);
        const prof = known ? PROFILES[state] : PROFILES.playing;
        const fx = this.fx;
        fx.trail = prof.trail;
        fx.dash = prof.dash;
        fx.halo = prof.halo;
        fx.sweep = prof.sweep;
        fx.moire = prof.moire;
        fx.chase = prof.chase;
        fx.busBase = prof.busBase;
        fx.trickle = prof.trickle;
        fx.ghost = prof.ghost;
        // Tension-gated layers use Schmitt triggers so they never chatter around a threshold.
        const hy = this.hy;
        if (tension > 0.58) hy[0] = 1; else if (tension < 0.50) hy[0] = 0;
        if (tension > 0.78) hy[1] = 1; else if (tension < 0.70) hy[1] = 0;
        if (tension > 0.64) hy[2] = 1; else if (tension < 0.56) hy[2] = 0;
        if (tension > 0.80) hy[3] = 1; else if (tension < 0.72) hy[3] = 0;
        if (tension > 0.52) hy[4] = 1; else if (tension < 0.46) hy[4] = 0;
        if (state === 'playing') {
            if (hy[0]) fx.dash = 1;
            if (hy[1]) fx.ghost = 1;
        }

        let targetSpeed = prof.speed;
        if (state === 'playing') targetSpeed += tension * 0.35;
        else if (state === 'buildup') targetSpeed += tension * 0.55;
        else if (state === 'climax') targetSpeed += tension * 0.70 + (locked ? 0.2 : 0);
        else if (!known) targetSpeed = 1.0 + tension * 0.35;

        let targetAg = 0;
        if (state === 'afterglow') targetAg = 1;
        else if (state === 'stopping') targetAg = this.afterglowMix; // hold the cooled palette while fading out

        this.smoothedSpeed += (targetSpeed - this.smoothedSpeed) * Math.min(1, dt * 4);
        this.afterglowMix += (targetAg - this.afterglowMix) * Math.min(1, dt * (targetAg > this.afterglowMix ? 1.4 : 1.0));
        this.sweepMix += (fx.sweep * 0.5 - this.sweepMix) * Math.min(1, dt * 3);

        const busBoost = 1.0 + imp * (state === 'afterglow' ? 0.12 : 0.45);
        this.internalT += dt * this.smoothedSpeed * busBoost;

        // ---------------------------------------------------------
        // Raster-beam visibility for starting / stopping (exactly TRANSITION_TIME)
        // ---------------------------------------------------------
        let reveal = 1.0;
        if (state === 'starting') reveal = clamp01(this.stateAge / TRANSITION_TIME);
        else if (state === 'stopping') reveal = 1.0 - clamp01(this.stateAge / TRANSITION_TIME);

        // Cooling stage = quantised afterglow; starting/stopping also run through the ramps
        const ag = this.afterglowMix;
        let stage = ag < 0.15 ? 0 : (ag < 0.40 ? 1 : (ag < 0.70 ? 2 : 3));
        if (reveal < 1.0) {
            const boost = Math.floor((1.0 - reveal) * 3.99);
            if (boost > stage) stage = boost;
        }
        this.stage = stage;
        this.S = STAGES[stage];

        this.imp = imp;
        this.impStep = imp >= 0.62 ? 3 : (imp >= 0.34 ? 2 : (imp >= 0.12 ? 1 : 0));

        // ---------------------------------------------------------
        // Discrete beat event: strictly beatStarted, deduplicated by beatCount
        // ---------------------------------------------------------
        const allowSwitches = state !== 'afterglow' && state !== 'stopping';
        if (beatStarted) {
            const hasCount = Number.isFinite(m.beatCount);
            const incoming = hasCount ? Math.floor(m.beatCount) : (this.lastBeatCount + 1);
            if (!this.beatSeen || incoming !== this.lastBeatCount || !hasCount) {
                this.beatSeen = true;
                this.lastBeatCount = incoming;
                this.beatParity = incoming & 1;
                const fromStrength = levelFromStrength(beatStrength);
                const level = (beatLevelIn >= 3 || fromStrength === 3) ? 3 : ((beatLevelIn === 2 || fromStrength === 2) ? 2 : 1);
                this._onBeat(incoming, level, state, allowSwitches);
            }
        }

        if (state === 'stopping' && reveal <= 0.0005) {
            ctx.fillStyle = PAL[BLK];
            ctx.fillRect(0, 0, w, h);
            return;
        }

        // ---------------------------------------------------------
        // Simulation
        // ---------------------------------------------------------
        this._simVoices(dt, hasRegs, regs, state, tension, imp);
        this._simSpectrum(dt, hasRegs, regs, tension, imp, pulse, energy);
        this._simPads(dt);
        this._simRegisterFile(dt, regs);
        this._simElectrons(dt, imp);
        this._computeBusSteps(state, tension, locked);

        // ---------------------------------------------------------
        // Drawing, back to front
        // ---------------------------------------------------------
        ctx.fillStyle = PAL[BLK];
        ctx.fillRect(0, 0, w, h);

        this._drawSweeps(ctx, w, h);
        this._drawGrid(ctx, w, h);
        if (L.ringH > 0) this._drawPadRow(ctx, 1);
        this._drawLower(ctx, w, h);
        this._drawBuses(ctx);
        this._drawClock(ctx);
        this._drawElectrons(ctx);
        for (let v = 0; v < 3; v++) this._drawVoice(ctx, v);
        this._drawVcf(ctx);
        this._drawOut(ctx);

        if (reveal < 1.0) this._drawBeam(ctx, w, h, reveal);
    }
}
