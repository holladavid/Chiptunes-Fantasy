// =========================================================
// DEMO-SCENE-ELEMENT: AMIGA ROTOZOOMER (Background)
// OCS Copper-Chunky Rotozoomer mit center-symmetrischem
// Zellraster, 4 kachelnden 64x64 Texturen, Dual-Playfield-
// Climax, $DFF102-Scanline-Welle, Bayer-geditherten Paula-
// L-R-R-L Zonen & vertikalen Copper-Curtains.
// =========================================================

import { bayerFadeCells } from '../../utils/hardware-constraints.js';
import {
    RAMPS,
    INK,
    SNOW,
    FAM,
    PAULA_LRRL,
    PP6,
    TRANSITION_IN,
    TRANSITION_OUT
} from './amiga-kit.js';

const TWO_PI = Math.PI * 2;
const FALLBACK_TENSION = Object.freeze({
    starting: 0.20,
    playing: 0.30,
    buildup: 0.65,
    climax: 1.0,
    afterglow: 0.20,
    stopping: 0.20
});

const ORDERED_BAYER_4X4 = new Uint8Array([
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5
]);

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const lerp = (a, b, k) => a + (b - a) * k;

function hashInt(n) {
    let x = (n | 0) ^ 0x9e3779b9;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function fillClippedRect(ctx, rx, ry, rw, rh, maxW, maxH) {
    const x0 = rx < 0 ? 0 : rx;
    const y0 = ry < 0 ? 0 : ry;
    const x1 = rx + rw > maxW ? maxW : rx + rw;
    const y1 = ry + rh > maxH ? maxH : ry + rh;
    const fw = x1 - x0;
    const fh = y1 - y0;
    if (fw > 0 && fh > 0) {
        ctx.fillRect(x0, y0, fw, fh);
    }
}

function buildTextures() {
    const t0 = new Uint8Array(4096); // Diamanten
    const t1 = new Uint8Array(4096); // Schachbrett mit Fase
    const t2 = new Uint8Array(4096); // Ziegel mit Lichtkante
    const t3 = new Uint8Array(4096); // Sinus-Strudel-Interferenz

    for (let v = 0; v < 64; v++) {
        const fv = Math.abs(((v + 32) & 63) - 32);
        const row = v >> 3;
        const vEdge = v & 7;
        const mv = v & 15;
        const sinV = Math.sin((TWO_PI * 3 * v) / 64);

        for (let u = 0; u < 64; u++) {
            const idx = (v << 6) | u;
            const fu = Math.abs(((u + 32) & 63) - 32);

            // T0: Diamanten
            t0[idx] = ((fu + fv) >> 2) % 6;

            // T1: Schachbrett mit Fase
            const base = (((u >> 4) ^ (v >> 4)) & 1) ? 4 : 1;
            const mu = u & 15;
            if (mu === 0 || mv === 0) {
                t1[idx] = base + 1;
            } else if (mu === 15 || mv === 15) {
                t1[idx] = base - 1;
            } else {
                t1[idx] = base;
            }

            // T2: Ziegel (8px hoch, 16px breit, ungerade Reihen +8 versetzt)
            const uEff = (row & 1) ? ((u + 8) & 63) : u;
            const uBrick = uEff & 15;
            if (vEdge === 0 || uBrick === 0) {
                t2[idx] = 0;
            } else {
                const brickId = row * 4 + (uEff >> 4);
                t2[idx] = (vEdge === 1 || uBrick === 1)
                    ? 4 + (brickId & 1)
                    : 1 + ((brickId * 5) % 3);
            }

            // T3: Gleichmaessig ueber 0..5 skalierte Sinus-Interferenz ohne Clip-Plateau
            const sinU = Math.sin((TWO_PI * 2 * u) / 64);
            const raw = Math.floor(3.0 + 1.49 * (sinU + sinV));
            t3[idx] = raw < 0 ? 0 : (raw > 5 ? 5 : raw);
        }
    }

    return Object.freeze([t0, t1, t2, t3]);
}

const TEXTURES = buildTextures();

export class AmigaRotoZoomer {
    constructor() {
        this.name = 'Amiga RotoZoomer';

        // Zeit & Zustandsverfolgung
        this.lastT = null;
        this.simTime = 0;
        this.lastState = 'idle';
        this.stateAge = 0;

        // Kontinuierliche Simulationsphasen (bleiben bei Resize/Rotation erhalten)
        this.theta = 0;
        this.ou = 16;
        this.ov = 16;
        this.wavePhase = 0;
        this.ten = 0.2;
        this.rotSign = 1;
        this.rotSignTarget = 1;
        this.angVelKick = 0;
        this.snap = 1.0;

        // Makrozustands-Hüllkurven (Zero-Re-Seed bei Übergängen)
        this.buildupMix = 0;
        this.climaxMix = 0;
        this.afterglowMix = 0;

        // Diskreter Beat- & Musterzustand (null erlaubt Beat #0)
        this.lastBeatCount = null;
        this.beatParity = 1;
        this.hardCooldown = 0;
        this.shift = 0;

        // Textur & vertikaler Copper-Wipe (0.45s)
        this.tex = 0;
        this.texPrev = 0;
        this.texWipeT0 = -10;

        // Symmetrische Kaleidoskop-Faltungen (X und Y unabhaengig, 0.35s)
        this.kTarget = 0;
        this.kPendingAge = 0;
        this.fx = 0;
        this.fxPrev = 0;
        this.fxWipeT0 = -10;
        this.fy = 0;
        this.fyPrev = 0;
        this.fyWipeT0 = -10;

        // Rampenfamilie & vertikaler Copper-Wipe (0.55s)
        this.fam = 0;
        this.wipeFrom = FAM[0];
        this.wipeTo = FAM[0];
        this.wipeT0 = -10;

        // Graduierter Copper-Rasterbar-Impuls (medium / hard)
        this.copperTimer = 0;
        this.copperLevel = 0;
        this.copperYFrac = 0.5;
        this.copperHFrac = 0.09;

        // Vorallokierter Paula-L-R-R-L Puffer (Zero-GC)
        this.zoneBias = new Float32Array(4);
    }

    resize() {
        // Zellraster leitet sich direkt aus (width, height) in render() ab;
        // kontinuierliche Koordinaten (theta, ou, ov) bleiben erhalten.
    }

    _setRamp(nextRampName) {
        if (nextRampName === this.wipeTo) return;
        const progress = clamp01((this.simTime - this.wipeT0) / 0.55);
        this.wipeFrom = progress < 1 ? (progress > 0.5 ? this.wipeTo : this.wipeFrom) : this.wipeTo;
        this.wipeTo = nextRampName;
        this.wipeT0 = this.simTime;
    }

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
            return;
        }

        let dt = this.lastT === null ? 0.02 : (safeT - this.lastT);
        this.lastT = safeT;
        if (!Number.isFinite(dt) || dt < 0) {
            dt = 0.02;
        } else if (dt > 0.1) {
            dt = 0.1;
        }

        const prevState = this.lastState;
        if (prevState !== state) {
            this.lastState = state;
            this.stateAge = 0;
        } else {
            this.stateAge += dt;
        }

        this.simTime += dt;

        // Vorherige Kurzzeit-Impulse zuerst altern (Beat-Frame rendert mit Peak)
        this.hardCooldown = Math.max(0, this.hardCooldown - dt);
        this.copperTimer = Math.max(0, this.copperTimer - dt);
        if (this.copperTimer <= 0) {
            this.copperLevel = 0;
        }
        this.angVelKick *= Math.exp(-dt / 0.18);
        this.snap = 1 + (this.snap - 1) * Math.exp(-dt / 0.20);

        // Defensives Metrik-Parsing (ohne Audio lebendig)
        const safeMetrics = metrics || {};
        const fallbackTen = FALLBACK_TENSION[state] ?? 0.2;
        let targetTen = clamp01(safeMetrics.tensionPct ?? fallbackTen);
        if (state === 'afterglow') targetTen = Math.min(targetTen, 0.30);
        if (state === 'starting' || state === 'stopping') targetTen = Math.min(targetTen, 0.25);

        this.ten += (targetTen - this.ten) * (1 - Math.exp(-dt / (targetTen > this.ten ? 0.30 : 0.90)));

        // Makrozustands-Mix (unterscheidet playing / buildup / climax / afterglow klar)
        const targetBuildup = state === 'buildup' ? 1 : (state === 'climax' ? 0.65 : 0);
        const targetClimax = state === 'climax' ? 1 : 0;
        const targetAfterglow = state === 'afterglow' ? 1 : 0;

        this.buildupMix += (targetBuildup - this.buildupMix) * (1 - Math.exp(-dt / 0.22));
        this.climaxMix += (targetClimax - this.climaxMix) * (1 - Math.exp(-dt / (targetClimax > this.climaxMix ? 0.14 : 0.35)));
        this.afterglowMix += (targetAfterglow - this.afterglowMix) * (1 - Math.exp(-dt / (targetAfterglow > this.afterglowMix ? 0.28 : 0.24)));

        const impulseArr = safeMetrics.beatImpulse;
        const beatArr = safeMetrics.beat;
        const impulse = clamp01(
            (impulseArr && impulseArr.length > 0 && Number.isFinite(impulseArr[0]) ? impulseArr[0] : undefined) ??
            (beatArr && beatArr.length > 0 && Number.isFinite(beatArr[0]) ? beatArr[0] : 0)
        );

        const hasBeatCount = Number.isFinite(safeMetrics.beatCount);
        const count = hasBeatCount
            ? Math.floor(safeMetrics.beatCount)
            : (this.lastBeatCount === null ? 1 : this.lastBeatCount + 1);
        const onBeat = safeMetrics.beatStarted === true && (this.lastBeatCount === null || count !== this.lastBeatCount);

        let level = 0;
        let beatStrength = 0;
        if (onBeat) {
            const rawLevel = safeMetrics.beatLevel;
            if (rawLevel === 1 || rawLevel === 2 || rawLevel === 3) {
                level = rawLevel;
                beatStrength = Number.isFinite(safeMetrics.beatStrength)
                    ? clamp01(safeMetrics.beatStrength)
                    : (level === 1 ? 0.20 : (level === 2 ? 0.50 : 0.90));
            } else {
                beatStrength = Number.isFinite(safeMetrics.beatStrength) ? clamp01(safeMetrics.beatStrength) : 1;
                level = beatStrength < 1 / 3 ? 1 : (beatStrength < 2 / 3 ? 2 : 3);
            }
            this.lastBeatCount = count;
            this.beatParity = (count & 1) ? 1 : -1;
        }

        // ---------------------------------------------------------
        // Diskrete Beat-Reaktionen & Copper-Bar-Impulse
        // ---------------------------------------------------------
        const allowDiscrete = state !== 'afterglow' && state !== 'stopping';
        if (onBeat && allowDiscrete) {
            this.angVelKick += (0.35 + 0.85 * beatStrength) * this.beatParity;

            if (level === 1) {
                this.shift = (this.shift + 1) % 10;
            } else if (level === 2) {
                this.shift = (this.shift + 2) % 10;
                this.copperTimer = 0.20;
                this.copperLevel = 1;
                this.copperYFrac = 0.08 + hashInt(count * 31 + 7) * 0.78;
                this.copperHFrac = 0.09;
            } else if (level === 3) {
                this.shift = (this.shift + 3) % 10;
                this.copperTimer = 0.24;
                this.copperLevel = 2;
                this.copperYFrac = 0.06 + hashInt(count * 53 + 11) * 0.78;
                this.copperHFrac = 0.13;
                if (this.hardCooldown <= 0) {
                    this.snap = 1.28;
                    this.hardCooldown = 0.25;
                }
            }

            if (count > 0 && count % 4 === 0) {
                this.texPrev = this.tex;
                this.tex = (this.tex + 1) & 3;
                this.texWipeT0 = this.simTime;
            }
            if (count > 0 && count % 8 === 0) {
                this.rotSignTarget = -this.rotSignTarget;
                this.fam = (this.fam + 1) & 3;
            }
        }

        // Afterglow vs aktive Rampe per vertikalem Copper-Split
        const targetRampName = state === 'afterglow' ? 'STEEL' : FAM[this.fam];
        this._setRamp(targetRampName);

        // Kaleidoskop-Zielzustand je Makrozustand & Hysterese
        if (state === 'afterglow' || state === 'stopping') {
            this.kTarget = 0;
        } else if (state === 'climax') {
            this.kTarget = 2;
        } else if (state === 'buildup') {
            this.kTarget = this.ten >= 0.78 ? 2 : 1;
        } else {
            if (this.kTarget === 0) {
                if (this.ten >= 0.45) this.kTarget = this.ten >= 0.80 ? 2 : 1;
            } else if (this.kTarget === 1) {
                if (this.ten < 0.35) this.kTarget = 0;
                else if (this.ten >= 0.80) this.kTarget = 2;
            } else {
                if (this.ten < 0.35) this.kTarget = 0;
                else if (this.ten < 0.70) this.kTarget = 1;
            }
        }

        const wantFx = this.kTarget >= 1 ? 1 : 0;
        const wantFy = this.kTarget === 2 ? 1 : 0;
        const fxDone = (this.simTime - this.fxWipeT0) >= 0.35;
        const fyDone = (this.simTime - this.fyWipeT0) >= 0.35;

        if (wantFx !== this.fx || wantFy !== this.fy) {
            this.kPendingAge += dt;
            const immediateCue =
                (state === 'climax' && prevState !== 'climax') ||
                (state === 'afterglow' && prevState !== 'afterglow');
            if (onBeat || immediateCue || this.kPendingAge >= 0.80) {
                if (wantFx !== this.fx && fxDone) {
                    this.fxPrev = this.fx;
                    this.fx = wantFx;
                    this.fxWipeT0 = this.simTime;
                }
                if (wantFy !== this.fy && fyDone) {
                    this.fyPrev = this.fy;
                    this.fy = wantFy;
                    this.fyWipeT0 = this.simTime;
                }
                if (this.fx === wantFx && this.fy === wantFy) {
                    this.kPendingAge = 0;
                }
            }
        } else {
            this.kPendingAge = 0;
        }

        // ---------------------------------------------------------
        // Kontinuierliche Kinematik (Slew & Integration)
        // ---------------------------------------------------------
        if (this.rotSign !== this.rotSignTarget) {
            const maxStep = (2 * dt) / 0.25;
            const diff = this.rotSignTarget - this.rotSign;
            this.rotSign = Math.abs(diff) <= maxStep ? this.rotSignTarget : this.rotSign + Math.sign(diff) * maxStep;
        }

        const speedMul = lerp(1.0, 0.30, this.afterglowMix) * (1.0 + 0.25 * this.climaxMix);
        const omega = lerp(0.25, 1.35, this.ten) * this.rotSign * speedMul;
        const drift = lerp(6, 38, this.ten) * speedMul;

        this.theta = (this.theta + (omega + this.angVelKick * (1 - this.afterglowMix)) * dt) % TWO_PI;
        this.wavePhase = (this.wavePhase + lerp(2.2, 5.5, this.ten) * dt) % TWO_PI;

        const driftAngle = 0.7 * this.simTime;
        this.ou = (this.ou + Math.cos(driftAngle) * drift * dt) % 64;
        this.ov = (this.ov + Math.sin(driftAngle) * drift * dt) % 64;
        if (this.ou < 0) this.ou += 64;
        if (this.ov < 0) this.ov += 64;

        // Sichtbarkeit (starting / stopping ueber StageManager 1.5s)
        const stTime = Number.isFinite(stateTime) ? stateTime : this.stateAge;
        let vis = 1;
        if (state === 'starting') {
            vis = clamp01(stTime / TRANSITION_IN);
            if (vis <= 0) {
                ctx.fillStyle = INK;
                ctx.fillRect(0, 0, w, h);
                return;
            }
        } else if (state === 'stopping') {
            vis = 1 - clamp01(stTime / TRANSITION_OUT);
            if (vis <= 0) {
                return;
            }
        }

        // ---------------------------------------------------------
        // Center-symmetrisches Zellraster (max. 6000 Zellen)
        // ---------------------------------------------------------
        const centerX = Math.round(w * 0.5);
        const centerY = Math.round(h * 0.5);
        let cell = Math.max(3, Math.ceil(Math.sqrt((w * h) / 6000)));
        let midCol = 0;
        let midRow = 0;
        let cols = 0;
        let rows = 0;
        while (true) {
            midCol = Math.ceil(centerX / cell);
            midRow = Math.ceil(centerY / cell);
            cols = midCol + Math.ceil((w - centerX) / cell);
            rows = midRow + Math.ceil((h - centerY) / cell);
            if ((cols * rows <= 6000 && cell >= 3) || cell >= 64) {
                break;
            }
            cell++;
        }
        const startX = centerX - midCol * cell;
        const startY = centerY - midRow * cell;

        const minDim = Math.min(w, h);
        const zoomAmp = lerp(lerp(0.20, 0.38, this.ten), 0.14, this.afterglowMix);
        const zoomBase = 1 + zoomAmp * Math.sin(0.55 * this.simTime);
        const zFactor = zoomBase * this.snap * (1 + 0.30 * impulse) * (1 + 3 * (1 - vis));
        const sc = 64 / Math.max(1, 0.42 * minDim) / Math.max(0.05, zFactor);

        const cosT = Math.cos(this.theta) * sc;
        const sinT = Math.sin(this.theta) * sc;
        const ou = this.ou;
        const ov = this.ov;

        // Dual-Playfield-Projektion fuer Climax
        const useDualPlayfield = this.climaxMix > 0.02;
        const theta2 = -this.theta * 0.75 + 0.4;
        const sc2 = sc * 0.68;
        const cosT2 = Math.cos(theta2) * sc2;
        const sinT2 = Math.sin(theta2) * sc2;
        const ou2 = (64 - ou * 0.5) % 64;
        const ov2 = (ov * 0.5) % 64;

        // Symmetrische Copper-Wipes (vertikale Scanline-Grenzen)
        const texP = clamp01((this.simTime - this.texWipeT0) / 0.45);
        const texWipeY = texP >= 1 ? h + cell : texP * h;

        const rampP = clamp01((this.simTime - this.wipeT0) / 0.55);
        const rampWipeY = rampP >= 1 ? h + cell : rampP * h;
        const rampNew = RAMPS[this.wipeTo];
        const rampOld = RAMPS[this.wipeFrom];

        const fxP = clamp01((this.simTime - this.fxWipeT0) / 0.35);
        const fxWipeY = fxP >= 1 ? h + cell : fxP * h;

        const fyP = clamp01((this.simTime - this.fyWipeT0) / 0.35);
        const fyWipeY = fyP >= 1 ? h + cell : fyP * centerY; // fertig = ganzes Bild, sonst behält die untere Hälfte das alte Dither-Muster

        // 4 Paula L-R-R-L Kanaele (smooth + optionales channelBeatImpulse)
        const smooth = (Array.isArray(safeMetrics.smooth) || ArrayBuffer.isView(safeMetrics.smooth))
            ? safeMetrics.smooth
            : null;
        const chImpulse = (Array.isArray(safeMetrics.channelBeatImpulse) || ArrayBuffer.isView(safeMetrics.channelBeatImpulse))
            ? safeMetrics.channelBeatImpulse
            : null;
        const zoneScale = 1.35 * (1 - 0.75 * this.afterglowMix);
        for (let i = 0; i < 4; i++) {
            const c = PAULA_LRRL[i];
            const sm = (smooth && c < smooth.length && Number.isFinite(smooth[c])) ? clamp01(smooth[c]) : 0;
            const cb = (chImpulse && c < chImpulse.length && Number.isFinite(chImpulse[c])) ? clamp01(chImpulse[c]) : 0;
            this.zoneBias[i] = Math.max(sm, cb * 0.9) * zoneScale;
        }
        const zb0 = this.zoneBias[0];
        const zb1 = this.zoneBias[1];
        const zb2 = this.zoneBias[2];
        const zb3 = this.zoneBias[3];

        // Graduierter Copper-Rasterbar (im Afterglow unterdrueckt)
        const copperActive = state !== 'afterglow' && this.copperTimer > 0 && this.copperLevel > 0;
        const copperY0 = Math.floor(this.copperYFrac * h);
        const copperH = Math.max(cell, Math.round(this.copperHFrac * h));
        const copperY1 = copperY0 + copperH;
        const copperMid = (copperY0 + copperY1) * 0.5;
        const copperHalfH = Math.max(1, copperH * 0.5);
        const copperDecay = this.copperLevel === 2 ? (this.copperTimer / 0.24) : (this.copperTimer / 0.20);

        // $DFF102 Scanline-Welle in Buildup / Climax (0 im Playing / Afterglow)
        const waveAmp = (this.buildupMix * 3.5 + this.climaxMix * 4.5 + 2.5 * impulse * (this.buildupMix + this.climaxMix)) *
            (1 - this.afterglowMix) * (minDim / 256);

        const invHalfH = 1 / Math.max(1, h * 0.5);
        const halfCell = cell * 0.5;
        const beamTol = cell * 0.75;
        const climaxMix = this.climaxMix;
        const afterglowMix = this.afterglowMix;
        const shift = this.shift;

        // ---------------------------------------------------------
        // Chunky-Scan mit horizontalem Run-Merging
        // ---------------------------------------------------------
        for (let gy = 0; gy < rows; gy++) {
            const ry = startY + gy * cell;
            const pyRaw = ry + halfCell;

            // Symmetrische Top-/Bottom-Vignette um centerY
            const dyNorm = Math.abs(pyRaw - centerY) * invHalfH;
            let vig = 0;
            if (dyNorm > 0.76) {
                vig = afterglowMix > 0.45 ? 2 : 1;
            } else if (afterglowMix > 0.45 && dyNorm > 0.50) {
                vig = 1;
            }

            // Graduierter Copperbar + 1-Zellen-Copper-Curtain-Glanz
            let bandBoost = 0;
            let copperSnowLine = false;
            if (copperActive && pyRaw >= copperY0 && pyRaw < copperY1) {
                const distNorm = Math.abs(pyRaw - copperMid) / copperHalfH;
                if (this.copperLevel === 2 && distNorm < 0.26 && copperDecay > 0.55) {
                    copperSnowLine = true;
                } else {
                    bandBoost = distNorm < 0.55 ? 2 : 1;
                }
            }

            const onCopperWipeEdge =
                (texP > 0 && texP < 1 && Math.abs(pyRaw - texWipeY) < beamTol) ||
                (rampP > 0 && rampP < 1 && Math.abs(pyRaw - rampWipeY) < beamTol) ||
                (fxP > 0 && fxP < 1 && Math.abs(pyRaw - fxWipeY) < beamTol) ||
                (fyP > 0 && fyP < 1 && Math.abs(pyRaw - fyWipeY) < beamTol);
            if (onCopperWipeEdge) {
                bandBoost = 2;
                if (climaxMix > 0.5) copperSnowLine = true;
            }

            const texEff = pyRaw <= texWipeY ? this.tex : this.texPrev;
            const texA = TEXTURES[texEff];
            const texB = TEXTURES[(texEff + 2) & 3];
            const ramp = pyRaw <= rampWipeY ? rampNew : rampOld;
            const fxEff = pyRaw <= fxWipeY ? this.fx : this.fxPrev;
            const fyEff = pyRaw <= fyWipeY ? this.fy : this.fyPrev;

            const dy = fyEff ? Math.abs(pyRaw - centerY) : (pyRaw - centerY);
            const scanWave = waveAmp > 0.05
                ? waveAmp * Math.sin((fyEff || fxEff ? Math.abs(dy) : dy) * 0.075 + this.wavePhase)
                : 0;

            const by = fyEff ? ((gy < midRow ? (midRow - 1 - gy) : (gy - midRow)) & 3) : (gy & 3);
            const bayerRow = by << 2;

            let runHex = '';
            let runStart = 0;

            for (let gx = 0; gx < cols; gx++) {
                const pxRaw = startX + gx * cell + halfCell;
                const dxBase = fxEff ? Math.abs(pxRaw - centerX) : (pxRaw - centerX);
                const dx = dxBase + scanWave;

                const u = Math.floor(dx * cosT - dy * sinT + ou) & 63;
                const v = Math.floor(dx * sinT + dy * cosT + ov) & 63;
                let texel = texA[(v << 6) | u];

                if (useDualPlayfield) {
                    const u2 = Math.floor(dx * cosT2 - dy * sinT2 + ou2) & 63;
                    const v2 = Math.floor(dx * sinT2 + dy * cosT2 + ov2) & 63;
                    const texel2 = texB[(v2 << 6) | u2];
                    const pf2 = (texel + texel2 + ((texel ^ texel2) & 1)) >> 1;
                    texel = Math.round(texel + (pf2 - texel) * climaxMix);
                }

                // Stetig ueber xNorm interpolierte Paula-Zonen (kein harter Schnitt bei w/2)
                const xNorm = clamp01(0.5 + (pxRaw - centerX) / w);
                let zVal;
                if (xNorm <= 0.125) {
                    zVal = zb0;
                } else if (xNorm <= 0.375) {
                    zVal = zb0 + (zb1 - zb0) * ((xNorm - 0.125) * 4);
                } else if (xNorm <= 0.625) {
                    zVal = zb1 + (zb2 - zb1) * ((xNorm - 0.375) * 4);
                } else if (xNorm <= 0.875) {
                    zVal = zb2 + (zb3 - zb2) * ((xNorm - 0.625) * 4);
                } else {
                    zVal = zb3;
                }

                const bx = fxEff ? ((gx < midCol ? (midCol - 1 - gx) : (gx - midCol)) & 3) : (gx & 3);
                const bayer = ORDERED_BAYER_4X4[bayerRow | bx] * 0.0625;
                const zoneLift = Math.floor(zVal + bayer);

                let idx = PP6[(texel + shift) % 10] + zoneLift + bandBoost - vig;
                let hex;
                if (copperSnowLine && idx >= 4) {
                    hex = SNOW;
                } else {
                    if (idx < 0) idx = 0;
                    else if (idx > 5) idx = 5;
                    hex = ramp[idx];
                }

                if (gx === 0) {
                    runHex = hex;
                    runStart = 0;
                } else if (hex !== runHex) {
                    ctx.fillStyle = runHex;
                    fillClippedRect(ctx, startX + runStart * cell, ry, (gx - runStart) * cell, cell, w, h);
                    runHex = hex;
                    runStart = gx;
                }
            }

            if (cols > 0) {
                ctx.fillStyle = runHex;
                fillClippedRect(ctx, startX + runStart * cell, ry, (cols - runStart) * cell, cell, w, h);
            }
        }

        if (vis < 1) {
            bayerFadeCells(ctx, 0, 0, w, h, vis, 2, INK);
        }
    }
}