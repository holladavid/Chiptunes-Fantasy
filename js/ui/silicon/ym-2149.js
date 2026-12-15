// === js/ui/silicon/ym-2149.js ===
// =========================================================
// YAMAHA YM2149F (ATARI ST) LIVING SILICON VISUALIZER (v1.6.0)
// Zero-Allocation, Zero-Clipping, Hardware-Pinout-Exact Signal Flow:
// - Authentic DIP-40 Pinout: CH B (3), CH A (4), CH C (38), CLOCK (22)
// - 3x Square-Wave Tone Generators with Frame-Rate-Independent Scopes
// - 17-Bit LFSR Noise Generator with Live Shift-Register Bit Bar
// - 5-Bit (32-Step) Hardware Envelope Generator with Corrected Shape Scope & Sync-Buzzer Detector
// - 3x 32-Step Logarithmic DACs (-1.5dB/step) with Live Envelope & Digidrum Injection Buses
// - On-Die Digidrum / Timer-B Hijack Detector & 32-Step Log-DAC Curve Stage
// - External Atari ST Board Model: linear passive summing, polyphase resampling & analog output filters
// =========================================================

import { BaseChip } from './base-chip.js';
import { detectDigidrum, detectDigidrumVoice } from '../../worklets/lib/dsp-utils.js';

const YM_CLOCK = 2000000;
const VOICE_NAMES = ['NONE', 'DAC A', 'DAC B', 'DAC C'];
const CH_NAMES = ['A', 'B', 'C'];
const SQ_IDLE_PATHS = ['M 152 226 H 226', 'M 152 294 H 226', 'M 152 362 H 226'];
const BOARD_SUM_OPACITIES = Array.from({ length: 16 }, (_, q) => (0.35 + (q / 15) * 0.65).toFixed(2));

function periodFrequency(period, divider) {
    return period > 0 ? (YM_CLOCK / (divider * period)) : 0;
}

function portDirection(mixerRegister, bit) {
    return ((mixerRegister >> bit) & 1) ? 'IN' : 'OUT';
}

export class Ym2149 extends BaseChip {
    constructor(container) {
        super(container);
        this.levels = new Float32Array(3);
        this.toneEnabled = new Uint8Array(3);
        this.noiseEnabled = new Uint8Array(3);
        this.envFlags = new Uint8Array(3);
        this.volumeRegs = new Uint8Array(3);
        this.sqParts = new Array(6);

        this.lastShape = -1;
        this.lastMixerMask = -1;
        this.lastMixerReg = -1;
        this.lastNoiseBarW = -1;
        this.lastNoisePeriod = -1;
        this.lastEnvBarW = -1;
        this.lastEnvPeriod = -1;
        this.lastEnvShapeKey = -1;
        this.lastDigiKey = -1;
        this.lastBoardSumW = -1;
        this.lastBoardSumPct = -1;
        this.lastBoardOutW = -1;
        this.lastPortAKey = -1;
        this.lastPortBKey = -1;
        this.lastDiagMixer = -1;
        this.lastDiagHegKey = -1;
        this.lastDiagSumPct = -1;
        this.lastDacWidths = new Int16Array([-1, -1, -1]);
        this.lastDacModeKeys = new Int32Array([-1, -1, -1]);
        this.lastTonePer = new Int32Array([-1, -1, -1]);
        this.lastToneHzKeys = new Int32Array([-1, -1, -1]);
        this.lastSqKeys = new Int32Array([-1, -1, -1]);
        this.lastGuideKeys = [-1, -1, -1, -1];
        this.cachedNoiseHzStr = '0Hz';
        this.cachedEnvHzStr = '0.0Hz';

        this.sqPhaseA = 0.0;
        this.sqPhaseB = 0.0;
        this.sqPhaseC = 0.0;
        this.digiHoldTimer = 0.0;
        this.activeDigiSample = 0;
        this.activeDigiVoice = 0;
        this.activeDigiStreamMask = 0;
        this.lastT = 0.0;
    }

    cacheDOM() {
        const q = (selector) => this.container.querySelector(selector);
        this.cache = {
            diagVals: this.container.querySelectorAll('.silicon-diagnostics .d-val'),
            diagLbls: this.container.querySelectorAll('.silicon-diagnostics .d-lbl'),

            toneBlocks: [q('.ym-tone-a'), q('.ym-tone-b'), q('.ym-tone-c')],
            toneHzLabels: [q('.ym-tone-a-hz'), q('.ym-tone-b-hz'), q('.ym-tone-c-hz')],
            tonePerLabels: [q('.ym-tone-a-per'), q('.ym-tone-b-per'), q('.ym-tone-c-per')],
            sqWaves: [q('.ym-sq-wave-a'), q('.ym-sq-wave-b'), q('.ym-sq-wave-c')],

            regLabels: [q('.ym-reg-a'), q('.ym-reg-b'), q('.ym-reg-c')],
            mixerValue: q('.ym-mixer-value'),

            noiseGen: q('.ym-noise-gen'),
            noiseLabel: q('.ym-noise-hz'),
            noiseBar: q('.ym-noise-bar'),

            envGen: q('.ym-env-gen'),
            envLabel: q('.ym-env-hz'),
            envShape: q('.ym-env-shape-preview'),
            envShapeLabel: q('.ym-env-shape-label'),
            envLevel: q('.ym-env-level'),

            ioPortA: q('.ym-port-a-value'),
            ioPortB: q('.ym-port-b-value'),

            mixToneIndicators: [q('.mix-t-a'), q('.mix-t-b'), q('.mix-t-c')],
            mixNoiseIndicators: [q('.mix-n-a'), q('.mix-n-b'), q('.mix-n-c')],

            dacBlocks: [q('.ym-dac-a'), q('.ym-dac-b'), q('.ym-dac-c')],
            dacValLabels: [q('.ym-dac-val-a'), q('.ym-dac-val-b'), q('.ym-dac-val-c')],
            dacBars: [q('.ym-dac-bar-a'), q('.ym-dac-bar-b'), q('.ym-dac-bar-c')],

            digiEngine: q('.ym-digi-engine'),
            digiStatus: q('.ym-digi-status'),
            digiTarget: q('.ym-digi-target'),
            hegStatus: q('.ym-heg-status'),

            toneSignals: [q('.sig-tone-a'), q('.sig-tone-b'), q('.sig-tone-c')],
            noiseSignals: [q('.sig-noise-a'), q('.sig-noise-b'), q('.sig-noise-c')],
            mixSignals: [q('.sig-mix-a'), q('.sig-mix-b'), q('.sig-mix-c')],
            envSignals: [q('.sig-env-a'), q('.sig-env-b'), q('.sig-env-c')],
            digiSignals: [q('.sig-digi-a'), q('.sig-digi-b'), q('.sig-digi-c')],
            outSignals: [q('.sig-out-a'), q('.sig-out-b'), q('.sig-out-c')],

            boardInputs: [q('.ym-board-in-a'), q('.ym-board-in-b'), q('.ym-board-in-c')],
            boardSumFeed: q('.ym-board-sum-feed'),
            boardSum: q('.ym-board-sum'),
            boardSumBar: q('.ym-board-glue-bar'),
            boardSumText: q('.ym-board-glue-txt'),
            boardFilterBlock: q('.ym-board-filter'),
            boardOutBar: q('.ym-board-out-bar'),
            boardOut: q('.ym-board-out'),
            boardFinalOut: q('.ym-board-final-out'),

            // Authentic DIP-40 Pinout: CH A (4), CH B (3), CH C (38), CLOCK (22)
            pinOutA: q('.pin-bot-4'),
            pinOutB: q('.pin-bot-3'),
            pinOutC: q('.pin-top-38'),
            pinClock: q('.pin-top-22')
        };

        this.lastShape = -1;
        this.lastMixerMask = -1;
        this.lastMixerReg = -1;
        this.lastNoiseBarW = -1;
        this.lastNoisePeriod = -1;
        this.lastEnvBarW = -1;
        this.lastEnvPeriod = -1;
        this.lastEnvShapeKey = -1;
        this.lastDigiKey = -1;
        this.lastBoardSumW = -1;
        this.lastBoardSumPct = -1;
        this.lastBoardOutW = -1;
        this.lastPortAKey = -1;
        this.lastPortBKey = -1;
        this.lastDiagMixer = -1;
        this.lastDiagHegKey = -1;
        this.lastDiagSumPct = -1;
        this.lastDacWidths.fill(-1);
        this.lastDacModeKeys.fill(-1);
        this.lastTonePer.fill(-1);
        this.lastToneHzKeys.fill(-1);
        this.lastSqKeys.fill(-1);
        this.lastGuideKeys.fill(-1);
        this.digiHoldTimer = 0.0;
        this.activeDigiStreamMask = 0;
        this.lastT = 0.0;

        if (this.cache.diagLbls && this.cache.diagLbls.length >= 4) {
            this.cache.diagLbls[0].textContent = 'ST CLK';
            this.cache.diagLbls[1].textContent = 'MIX R07';
            this.cache.diagLbls[2].textContent = 'HEG/DIGI';
            this.cache.diagLbls[3].textContent = 'SUM LEVEL';
        }
    }

    buildSquareWavePath(x0, yMid, width, amp, halfPeriods, flip) {
        const segW = width / halfPeriods;
        const yHigh = Math.round(yMid - amp);
        const yLow = Math.round(yMid + amp);

        for (let s = 0; s < halfPeriods; s++) {
            const xStart = Math.round(x0 + s * segW);
            const xEnd = Math.round(x0 + (s + 1) * segW);
            const y = ((s + flip) & 1) === 0 ? yHigh : yLow;
            this.sqParts[s] = s === 0 ? `M ${xStart} ${y} H ${xEnd}` : `V ${y} H ${xEnd}`;
        }
        return this.sqParts.slice(0, halfPeriods).join(' ');
    }

    buildEnvelopeShapePath(shape) {
        const x0 = 582, x1 = 602, x2 = 622, x3 = 642;
        const hi = 133, lo = 151;
        const s = shape & 0x0F;

        if (s < 4 || s === 9) return `M ${x0} ${hi} L ${x1} ${lo} H ${x3}`;
        if (s < 8 || s === 15) return `M ${x0} ${lo} L ${x1} ${hi} V ${lo} H ${x3}`;
        switch (s) {
            case 8: return `M ${x0} ${hi} L ${x1} ${lo} V ${hi} L ${x2} ${lo} V ${hi} L ${x3} ${lo}`;
            case 10: return `M ${x0} ${hi} L ${x1} ${lo} L ${x2} ${hi} L ${x3} ${lo}`;
            case 11: return `M ${x0} ${hi} L ${x1} ${lo} V ${hi} H ${x3}`;
            case 12: return `M ${x0} ${lo} L ${x1} ${hi} V ${lo} L ${x2} ${hi} V ${lo} L ${x3} ${hi}`;
            case 13: return `M ${x0} ${lo} L ${x1} ${hi} H ${x3}`;
            case 14: return `M ${x0} ${lo} L ${x1} ${hi} L ${x2} ${lo} L ${x3} ${hi}`;
            default: return `M ${x0} ${lo} H ${x3}`;
        }
    }

    update(vols, regs, t = 0) {
        if (!regs || regs.length < 16) return;

        const dt = this.lastT === 0 ? 0.016 : Math.max(0.001, Math.min(0.1, t - this.lastT));
        this.lastT = t;
        const dtScale = dt * 60.0;

        const vA = Math.min(1, vols[0] || 0);
        const vB = Math.min(1, vols[1] || 0);
        const vC = Math.min(1, vols[2] || 0);
        this.levels[0] = vA;
        this.levels[1] = vB;
        this.levels[2] = vC;

        const periodA = regs[0] | ((regs[1] & 0x0F) << 8);
        const periodB = regs[2] | ((regs[3] & 0x0F) << 8);
        const periodC = regs[4] | ((regs[5] & 0x0F) << 8);
        const mixer = regs[7];

        for (let i = 0; i < 3; i++) {
            this.toneEnabled[i] = (mixer & (1 << i)) === 0 ? 1 : 0;
            this.noiseEnabled[i] = (mixer & (1 << (i + 3))) === 0 ? 1 : 0;
        }

        // 1. Tone Registers & Frequency Labels (integer dirty-checked)
        const periods0 = periodA;
        const periods1 = periodB;
        const periods2 = periodC;
        for (let i = 0; i < 3; i++) {
            const per = i === 0 ? periods0 : (i === 1 ? periods1 : periods2);
            const lvl = this.levels[i];
            if (this.lastTonePer[i] !== per) {
                this.lastTonePer[i] = per;
                const hexPer = per.toString(16).toUpperCase().padStart(3, '0');
                if (this.cache.regLabels[i]) this.cache.regLabels[i].textContent = `${CH_NAMES[i]}:$${hexPer}`;
                if (this.cache.tonePerLabels[i]) {
                    const regLo = (i * 2).toString().padStart(2, '0');
                    const regHi = (i * 2 + 1).toString().padStart(2, '0');
                    this.cache.tonePerLabels[i].textContent = `R${regLo}/${regHi}:$${hexPer}`;
                }
            }

            const activeHz = (lvl > 0.02 || this.toneEnabled[i]) && per > 0;
            const hzKey = activeHz ? (0x1000 | per) : 0;
            if (this.lastToneHzKeys[i] !== hzKey) {
                this.lastToneHzKeys[i] = hzKey;
                if (this.cache.toneHzLabels[i]) {
                    if (!activeHz) {
                        this.cache.toneHzLabels[i].textContent = 'IDLE';
                    } else {
                        const hz = Math.round(periodFrequency(per, 16));
                        this.cache.toneHzLabels[i].textContent = hz >= 10000 ? `${(hz / 1000).toFixed(1)}kHz` : `${hz} Hz`;
                    }
                }
            }
        }

        if (this.lastMixerReg !== mixer) {
            this.lastMixerReg = mixer;
            if (this.cache.mixerValue) {
                this.cache.mixerValue.textContent = `MIX R07:$${mixer.toString(16).toUpperCase().padStart(2, '0')}`;
            }
        }

        // 2. Square-Wave Scopes (quantized dirty-check, zero alloc on idle/steady frames)
        this.sqPhaseA = (this.sqPhaseA + (vA > 0.02 ? 0.35 * dtScale : 0)) % (Math.PI * 2);
        this.sqPhaseB = (this.sqPhaseB + (vB > 0.02 ? 0.35 * dtScale : 0)) % (Math.PI * 2);
        this.sqPhaseC = (this.sqPhaseC + (vC > 0.02 ? 0.35 * dtScale : 0)) % (Math.PI * 2);

        const yMids0 = 226, yMids1 = 294, yMids2 = 362;
        for (let i = 0; i < 3; i++) {
            const lvl = this.levels[i];
            const per = i === 0 ? periods0 : (i === 1 ? periods1 : periods2);
            const ph = i === 0 ? this.sqPhaseA : (i === 1 ? this.sqPhaseB : this.sqPhaseC);
            const yMid = i === 0 ? yMids0 : (i === 1 ? yMids1 : yMids2);
            const active = lvl > 0.02 && this.toneEnabled[i] === 1;
            const ampQ = active ? Math.round(Math.max(2, lvl * 8) * 2) : 0;
            const halfPeriods = per < 120 ? 6 : (per < 350 ? 4 : 2);
            const flip = Math.sin(ph) >= 0 ? 0 : 1;
            const sqKey = active ? ((ampQ << 4) | (halfPeriods << 1) | flip) : 0;
            if (this.lastSqKeys[i] !== sqKey) {
                this.lastSqKeys[i] = sqKey;
                const sqEl = this.cache.sqWaves[i];
                if (sqEl) {
                    sqEl.setAttribute('d', sqKey === 0
                        ? SQ_IDLE_PATHS[i]
                        : this.buildSquareWavePath(152, yMid, 74, Math.max(2, lvl * 8), halfPeriods, flip));
                }
            }
        }

        // 3. Mixer Gate Indicators
        const mixerBits = mixer & 0x3F;
        if (this.lastMixerMask !== mixerBits) {
            this.lastMixerMask = mixerBits;
            for (let i = 0; i < 3; i++) {
                if (this.cache.mixToneIndicators[i]) {
                    this.cache.mixToneIndicators[i].style.fill = this.toneEnabled[i] ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                }
                if (this.cache.mixNoiseIndicators[i]) {
                    this.cache.mixNoiseIndicators[i].style.fill = this.noiseEnabled[i] ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                }
            }
        }

        // 4. 17-Bit LFSR Noise Generator
        const noisePeriod = regs[6] & 0x1F;
        if (this.lastNoisePeriod !== noisePeriod) {
            this.lastNoisePeriod = noisePeriod;
            const noiseHz = Math.round(periodFrequency(noisePeriod || 1, 16));
            this.cachedNoiseHzStr = noiseHz >= 10000 ? `${(noiseHz / 1000).toFixed(1)}kHz` : `${noiseHz}Hz`;
            if (this.cache.noiseLabel) {
                this.cache.noiseLabel.textContent = `R06:$${noisePeriod.toString(16).toUpperCase().padStart(2, '0')} · ${this.cachedNoiseHzStr}`;
            }
        }

        const noiseHigh = regs[30] === 1;
        const anyNoiseRouted = (this.noiseEnabled[0] && vA > 0.02) || (this.noiseEnabled[1] && vB > 0.02) || (this.noiseEnabled[2] && vC > 0.02);
        this.setBlockOpacity(this.cache.noiseGen, 0.35, anyNoiseRouted ? (noiseHigh ? 1.0 : 0.46) : 0.0);

        const nWidth = anyNoiseRouted ? Math.max(18, Math.round((noiseHigh ? 1.0 : 0.45) * ((32 - noisePeriod) / 32) * 150)) : 0;
        if (this.lastNoiseBarW !== nWidth) {
            this.lastNoiseBarW = nWidth;
            if (this.cache.noiseBar) this.cache.noiseBar.setAttribute('width', nWidth);
        }

        // 5. 5-Bit (32-Step) Hardware Envelope Generator (HEG) & Sync-Buzzer Detection
        const envelopePeriod = ((regs[12] & 0xFF) << 8) | (regs[11] & 0xFF);
        const envelopeHz = periodFrequency(envelopePeriod || 1, 256);
        const shape = regs[13] & 0x0F;
        const envelopeLevel = Math.max(0, Math.min(1, (Number(regs[31]) || 0) / 255));

        this.envFlags[0] = (regs[8] & 0x10) !== 0 ? 1 : 0;
        this.envFlags[1] = (regs[9] & 0x10) !== 0 ? 1 : 0;
        this.envFlags[2] = (regs[10] & 0x10) !== 0 ? 1 : 0;
        const anyEnvActive = (this.envFlags[0] | this.envFlags[1] | this.envFlags[2]) !== 0;
        const isSyncBuzzer = anyEnvActive && envelopeHz >= 35.0;

        if (this.lastEnvPeriod !== envelopePeriod) {
            this.lastEnvPeriod = envelopePeriod;
            this.cachedEnvHzStr = envelopeHz >= 1000 ? `${(envelopeHz / 1000).toFixed(1)}kHz` : `${envelopeHz.toFixed(1)}Hz`;
            if (this.cache.envLabel) {
                this.cache.envLabel.textContent = `P:$${envelopePeriod.toString(16).toUpperCase().padStart(4, '0')} ${this.cachedEnvHzStr}`;
            }
        }
        const envShapeKey = (shape << 1) | (isSyncBuzzer ? 1 : 0);
        if (this.lastEnvShapeKey !== envShapeKey) {
            this.lastEnvShapeKey = envShapeKey;
            if (this.cache.envShapeLabel) {
                const sHex = shape.toString(16).toUpperCase();
                this.cache.envShapeLabel.textContent = isSyncBuzzer ? `SHP:$${sHex} BUZZER!` : `SHAPE:$${sHex} (32-ST)`;
            }
        }

        this.setBlockOpacity(this.cache.envGen, 0.35, anyEnvActive ? (0.31 + envelopeLevel * 0.69) : 0.0);
        const envBarW = Math.round((anyEnvActive ? envelopeLevel : 0) * 66);
        if (this.lastEnvBarW !== envBarW) {
            this.lastEnvBarW = envBarW;
            if (this.cache.envLevel) this.cache.envLevel.setAttribute('width', envBarW);
        }
        if (this.lastShape !== shape && this.cache.envShape) {
            this.lastShape = shape;
            this.cache.envShape.setAttribute('d', this.buildEnvelopeShapePath(shape));
        }

        // 6. Digidrum / Timer-B DAC Hijack Detection
        const trigSample = detectDigidrum(regs);
        const trigVoice = detectDigidrumVoice(regs);
        if (trigSample > 0) {
            this.activeDigiSample = trigSample;
            this.activeDigiVoice = trigVoice || 1;
            this.digiHoldTimer = 0.18;
        } else if (this.digiHoldTimer > 0) {
            this.digiHoldTimer = Math.max(0.0, this.digiHoldTimer - dt);
            if (this.digiHoldTimer === 0) {
                this.activeDigiSample = 0;
                this.activeDigiVoice = 0;
            }
        }

        const isTimerDigiActive = this.digiHoldTimer > 0;
        const digiStreamMask = regs[16] & 0x07;
        this.activeDigiStreamMask = digiStreamMask;
        const isDigiActive = isTimerDigiActive || digiStreamMask !== 0;
        this.setBlockOpacity(this.cache.digiEngine, 0.45, (isDigiActive || isSyncBuzzer) ? 1.0 : 0.0);

        const digiKey = (isTimerDigiActive ? ((1 << 12) | (this.activeDigiSample << 4) | this.activeDigiVoice) : 0)
            | (isSyncBuzzer ? (1 << 13) : 0)
            | (anyEnvActive ? (1 << 14) : 0)
            | (digiStreamMask << 16);
        if (this.lastDigiKey !== digiKey) {
            this.lastDigiKey = digiKey;
            if (this.cache.digiStatus) {
                const streamVoices = (digiStreamMask & 1) + ((digiStreamMask >> 1) & 1) + ((digiStreamMask >> 2) & 1);
                this.cache.digiStatus.textContent = digiStreamMask
                    ? `DIGI: ${streamVoices}CH VGM STREAM`
                    : (isTimerDigiActive ? `DIGI: SMP #${this.activeDigiSample.toString().padStart(2, '0')}` : 'DIGI: STANDBY');
            }
            if (this.cache.digiTarget) {
                const streamTargets = CH_NAMES.filter((name, index) => (digiStreamMask & (1 << index)) !== 0).join('+');
                this.cache.digiTarget.textContent = digiStreamMask
                    ? `YM DAC -> ${streamTargets}`
                    : (isTimerDigiActive ? `INJECT -> ${VOICE_NAMES[this.activeDigiVoice]}` : 'TIMER-B: IDLE');
            }
            if (this.cache.hegStatus) {
                this.cache.hegStatus.textContent = isSyncBuzzer ? 'HEG: SYNC-BUZZER' : (anyEnvActive ? 'HEG: 5-BIT ENV' : 'HEG: FIX 4-BIT');
            }
        }

        // 7. 3x 32-Step Logarithmic DACs (R08, R09, R10)
        this.volumeRegs[0] = regs[8];
        this.volumeRegs[1] = regs[9];
        this.volumeRegs[2] = regs[10];
        const envStep5 = Math.round(envelopeLevel * 31);

        for (let i = 0; i < 3; i++) {
            const rawReg = this.volumeRegs[i];
            const lvl = this.levels[i];
            const isHijacked = isTimerDigiActive && this.activeDigiVoice === (i + 1);
            const isStreamed = (digiStreamMask & (1 << i)) !== 0;
            const v4 = rawReg & 0x0F;
            const dacModeKey = isHijacked
                ? ((1 << 16) | this.activeDigiSample)
                : (isStreamed ? ((1 << 17) | v4) : (this.envFlags[i] ? ((1 << 15) | envStep5) : v4));

            if (this.lastDacModeKeys[i] !== dacModeKey) {
                this.lastDacModeKeys[i] = dacModeKey;
                const valEl = this.cache.dacValLabels[i];
                if (valEl) {
                    if (isHijacked) {
                        valEl.textContent = `DIGI SMP #${this.activeDigiSample} (5B)`;
                    } else if (isStreamed) {
                        valEl.textContent = `VGM DIGI ${v4}/15`;
                    } else if (this.envFlags[i]) {
                        valEl.textContent = `ENV 5-BIT (${envStep5}/31)`;
                    } else {
                        const step5 = v4 === 0 ? 0 : (v4 * 2 + 1);
                        valEl.textContent = `FIX ${v4}/15 (${step5}/31)`;
                    }
                }
            }

            const dacW = Math.round(lvl * 168);
            if (this.lastDacWidths[i] !== dacW) {
                this.lastDacWidths[i] = dacW;
                if (this.cache.dacBars[i]) this.cache.dacBars[i].setAttribute('width', dacW);
            }
            this.setBlockOpacity(this.cache.dacBlocks[i], 0.35, lvl);
            this.setBlockOpacity(this.cache.toneBlocks[i], 0.35, lvl);

            // 8. Signal Buses
            this.updateBusFlow(this.cache.toneSignals[i], this.toneEnabled[i] ? lvl : 0);
            this.updateBusFlow(this.cache.noiseSignals[i], (this.noiseEnabled[i] && noiseHigh) ? Math.max(0.25, lvl) : 0);
            this.updateBusFlow(this.cache.mixSignals[i], lvl);
            this.updateBusFlow(this.cache.envSignals[i], this.envFlags[i] ? Math.max(0.35, envelopeLevel) : 0);
            this.updateBusFlow(this.cache.digiSignals[i], (isHijacked || isStreamed) ? Math.max(0.6, lvl) : 0);
            this.updateBusFlow(this.cache.outSignals[i], lvl);
            this.updateBusFlow(this.cache.boardInputs[i], lvl);
        }

        // 9. External Atari ST Board Model (linear sum with fixed output scaling)
        const sumRaw = vA + vB + vC;
        const normSum = Math.min(1.0, sumRaw / 3.0);
        const sumPct = Math.round(normSum * 100);

        this.updateBusFlow(this.cache.boardSumFeed, normSum);
        if (this.cache.boardSum) {
            const sumQuant = Math.round(normSum * 15);
            if (this.cache.boardSum._sumQuant !== sumQuant) {
                this.cache.boardSum._sumQuant = sumQuant;
                this.cache.boardSum.style.opacity = BOARD_SUM_OPACITIES[sumQuant];
                const qNorm = sumQuant / 15;
                this.updateStageGlow(this.cache.boardSum, qNorm > 0.1 ? qNorm : 0);
            }
        }

        const sumBarW = Math.round(normSum * 150);
        if (this.lastBoardSumW !== sumBarW) {
            this.lastBoardSumW = sumBarW;
            if (this.cache.boardSumBar) this.cache.boardSumBar.setAttribute('width', sumBarW);
        }
        if (this.lastBoardSumPct !== sumPct) {
            this.lastBoardSumPct = sumPct;
            if (this.cache.boardSumText) this.cache.boardSumText.textContent = `LINEAR SUM: ${sumPct}%`;
        }

        this.setBlockOpacity(this.cache.boardFilterBlock, 0.40, normSum);
        if (this.lastBoardOutW !== sumBarW) {
            this.lastBoardOutW = sumBarW;
            if (this.cache.boardOutBar) this.cache.boardOutBar.setAttribute('width', sumBarW);
        }
        this.updateBusFlow(this.cache.boardOut, normSum);
        this.updateBusFlow(this.cache.boardFinalOut, normSum);

        // 10. DIP-40 Physical Pins & Parallel I/O Ports
        this.updatePinGlow(this.cache.pinOutA, vA);
        this.updatePinGlow(this.cache.pinOutB, vB);
        this.updatePinGlow(this.cache.pinOutC, vC);
        this.updatePinGlow(this.cache.pinClock, 0.45 + 0.35 * Math.sin(t * 22.0));

        const portA = regs[14] & 0xFF;
        const portAKey = (portA << 1) | ((mixer >> 6) & 1);
        if (this.lastPortAKey !== portAKey) {
            this.lastPortAKey = portAKey;
            if (this.cache.ioPortA) {
                this.cache.ioPortA.textContent = `PA(FLP):$${portA.toString(16).toUpperCase().padStart(2, '0')} ${portDirection(mixer, 6)}`;
            }
        }
        const portB = regs[15] & 0xFF;
        const portBKey = (portB << 1) | ((mixer >> 7) & 1);
        if (this.lastPortBKey !== portBKey) {
            this.lastPortBKey = portBKey;
            if (this.cache.ioPortB) {
                this.cache.ioPortB.textContent = `PB(PRT):$${portB.toString(16).toUpperCase().padStart(2, '0')} ${portDirection(mixer, 7)}`;
            }
        }

        // 11. Side Chassis Diagnostics (integer dirty-checked)
        if (this.cache.diagVals && this.cache.diagVals.length >= 4) {
            if (this.lastDiagMixer !== mixer) {
                this.lastDiagMixer = mixer;
                this.cache.diagVals[1].textContent = `$${mixer.toString(16).toUpperCase().padStart(2, '0')}`;
            }
            const diagHegKey = isDigiActive
                ? ((1 << 8) | this.activeDigiSample)
                : (isSyncBuzzer ? 0x80 : (anyEnvActive ? (0x40 | shape) : 0));
            if (this.lastDiagHegKey !== diagHegKey) {
                this.lastDiagHegKey = diagHegKey;
                this.cache.diagVals[2].textContent = isDigiActive
                    ? `SMP#${this.activeDigiSample}`
                    : (isSyncBuzzer ? 'BUZZER' : (anyEnvActive ? `SHP $${shape.toString(16).toUpperCase()}` : 'LOG-32'));
            }
            if (this.lastDiagSumPct !== sumPct) {
                this.lastDiagSumPct = sumPct;
                this.cache.diagVals[3].textContent = `${sumPct}% LINEAR`;
            }
        }

        if (this.isGuideOpen()) {
            this.updateGuideReadout(
                noisePeriod,
                envelopePeriod,
                shape,
                anyEnvActive,
                anyNoiseRouted,
                isSyncBuzzer,
                isDigiActive,
                sumPct
            );
        }
    }

    updateGuideReadout(noisePeriod, envelopePeriod, shape, anyEnvActive, anyNoiseRouted, isSyncBuzzer, isDigiActive, sumPct) {
        let mixKey = 0;
        for (let i = 0; i < 3; i++) {
            const isHijacked = isDigiActive && this.activeDigiVoice === (i + 1);
            const code = isHijacked
                ? 31
                : (!this.toneEnabled[i] && !this.noiseEnabled[i]
                    ? 0
                    : ((this.volumeRegs[i] & 0x1F) === 0
                        ? 1
                        : (2 | (this.toneEnabled[i] ? 4 : 0) | (this.noiseEnabled[i] ? 8 : 0) | (this.envFlags[i] ? 16 : 0))));
            mixKey |= code << (i * 5);
        }
        if (this.lastGuideKeys[0] !== mixKey) {
            this.lastGuideKeys[0] = mixKey;
            const formatMix = (i) => {
                if (isDigiActive && this.activeDigiVoice === (i + 1)) return `${CH_NAMES[i]}:DIGI`;
                if (!this.toneEnabled[i] && !this.noiseEnabled[i]) return `${CH_NAMES[i]}:--`;
                if ((this.volumeRegs[i] & 0x1F) === 0) return `${CH_NAMES[i]}:MUTE`;
                let m = '';
                if (this.toneEnabled[i]) m += 'T';
                if (this.noiseEnabled[i]) m += (m ? '+N' : 'N');
                if (this.envFlags[i]) m += (m ? '+E' : 'E');
                return `${CH_NAMES[i]}:${m || '--'}`;
            };
            this.setGuideCell(0, `${formatMix(0)} · ${formatMix(1)} · ${formatMix(2)}`);
        }

        const hegKey = (anyEnvActive ? 1 : 0)
            | (isSyncBuzzer ? 2 : 0)
            | ((shape & 0x0F) << 2)
            | ((envelopePeriod & 0xFFFF) << 6)
            | (anyNoiseRouted ? (1 << 22) : 0)
            | ((noisePeriod & 0x1F) << 23);
        if (this.lastGuideKeys[1] !== hegKey) {
            this.lastGuideKeys[1] = hegKey;
            const envStr = anyEnvActive
                ? `SHP:$${shape.toString(16).toUpperCase()} ${this.cachedEnvHzStr}${isSyncBuzzer ? ' BUZ' : ''}`
                : 'HEG:OFF';
            const noiseStr = anyNoiseRouted ? `NOI:${this.cachedNoiseHzStr}` : 'NOI:IDLE';
            this.setGuideCell(1, `${envStr} · ${noiseStr}`);
        }

        const dacMode = (i) => (this.envFlags[i] ? 16 : (this.volumeRegs[i] & 0x0F));
        const dacKey = isDigiActive
            ? ((1 << 18) | (this.activeDigiSample << 2) | this.activeDigiVoice)
            : (dacMode(0) | (dacMode(1) << 5) | (dacMode(2) << 10));
        if (this.lastGuideKeys[2] !== dacKey) {
            this.lastGuideKeys[2] = dacKey;
            const fmtDac = (i) => (this.envFlags[i] ? 'E' : String(this.volumeRegs[i] & 0x0F));
            this.setGuideCell(2, isDigiActive
                ? `SMP#${this.activeDigiSample.toString().padStart(2, '0')} -> ${VOICE_NAMES[this.activeDigiVoice]}`
                : `A:${fmtDac(0)} B:${fmtDac(1)} C:${fmtDac(2)} · LOG32`);
        }

        if (this.lastGuideKeys[3] !== sumPct) {
            this.lastGuideKeys[3] = sumPct;
            this.setGuideCell(3, `R43–45 1kΩ · SUM ${sumPct}%`);
        }
    }

    getSvg() {
        return `
            <svg class="ym-visualization" viewBox="0 0 1240 480" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="YM2149 Atari ST signal flow">
                <defs>
                    <marker id="ym-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
                        <path d="M 0 0 L 5 2.5 L 0 5 Z" fill="var(--bus-active-color)" />
                    </marker>
                </defs>

                <!-- =========================================================
                     1. YAMAHA YM2149F DIP-40 PACKAGE & PINS
                     ========================================================= -->
                <rect class="silicon-chip-body" x="40" y="70" width="820" height="335" rx="8" />
                ${this.generatePins(40, 70, 760, 55, 405, true)}
                <circle cx="60" cy="88" r="7" fill="var(--chassis-dark)" />
                <text x="450" y="90" class="silicon-chip-label" fill="var(--panel-text)" text-anchor="middle" dominant-baseline="middle">YAMAHA YM2149F · 2.00 MHz SSG / PSG (DIP-40)</text>
                <text x="55" y="110" class="ym-section-label" fill="var(--highlight-color)">YM2149 SILICON DIE · 3x TONE · 17-BIT LFSR · 5-BIT HEG · 32-STEP LOG DAC</text>

                <!-- =========================================================
                     2. TOP ROW: REGISTERS, 17-BIT NOISE, 5-BIT HEG, I/O PORTS
                     ========================================================= -->
                <!-- 2A: Tone Period & Mixer Registers -->
                <g class="ym-registers">
                    <rect x="55" y="118" width="195" height="56" rx="3" />
                    <text x="65" y="133" fill="var(--highlight-color)">TONE &amp; MIXER REGS</text>
                    <text class="ym-reg-a" x="65" y="149">A:$000</text>
                    <text class="ym-reg-b" x="128" y="149">B:$000</text>
                    <text class="ym-reg-c" x="190" y="149">C:$000</text>
                    <text class="ym-mixer-value" x="65" y="164" fill="var(--highlight-color)">MIX R07:$FF</text>
                    <text x="165" y="164">2.00MHz</text>
                </g>

                <!-- 2B: Shared 17-Bit LFSR Noise Generator -->
                <g class="ym-noise-gen" style="opacity:0.35">
                    <rect x="262" y="118" width="176" height="56" rx="3" />
                    <text x="350" y="133" text-anchor="middle" fill="var(--highlight-color)">17-BIT NOISE LFSR</text>
                    <text class="ym-noise-hz" x="350" y="149" text-anchor="middle">R06:$00 · IDLE</text>
                    <rect x="275" y="158" width="150" height="6" class="ym-envelope-meter-bg" />
                    <rect class="ym-noise-bar" x="275" y="158" width="0" height="6" fill="var(--highlight-color)" />
                </g>

                <!-- 2C: Shared 5-Bit (32-Step) Hardware Envelope Generator (ZERO OVERLAP!) -->
                <g class="ym-env-gen" style="opacity:0.35">
                    <rect x="450" y="118" width="205" height="56" rx="3" />
                    <text x="458" y="133" fill="var(--highlight-color)">5-BIT ENV (HEG)</text>
                    <text class="ym-env-hz" x="458" y="149">P:$0000 0.0Hz</text>
                    <text class="ym-env-shape-label" x="458" y="164">SHAPE:$0 (32-ST)</text>
                    <!-- Dedicated CRT Scope Box for Envelope Shape (x=579..645, y=126..156) -->
                    <rect x="579" y="126" width="66" height="30" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.8" />
                    <path class="ym-env-shape-preview" d="M 582 133 L 602 151 H 642" />
                    <!-- Live 5-Bit Envelope Output Bar -->
                    <rect x="579" y="160" width="66" height="5" class="ym-envelope-meter-bg" />
                    <rect class="ym-env-level" x="579" y="160" width="0" height="5" />
                </g>

                <!-- 2D: Parallel I/O Ports A & B (Floppy / Printer / Digidrum Regs R14/R15) -->
                <g class="ym-ioports">
                    <rect x="667" y="118" width="178" height="56" rx="3" />
                    <text x="676" y="133" fill="var(--highlight-color)">I/O PORTS R14/15</text>
                    <text class="ym-port-a-value" x="676" y="149">PA(FLP):$00 OUT</text>
                    <text class="ym-port-b-value" x="676" y="164">PB(PRT):$00 OUT</text>
                </g>

                <!-- =========================================================
                     3. THREE CHANNEL ROWS: TONE GEN -> MIXER GATE -> LOG DAC
                     ========================================================= -->
                <!-- TONE GENERATORS A, B, C (With Live Square-Wave Scopes!) -->
                <g class="ym-channel ym-tone-a">
                    <rect x="55" y="192" width="180" height="54" rx="3" />
                    <text x="64" y="207" fill="var(--highlight-color)">TONE A</text>
                    <text class="ym-tone-a-per" x="226" y="207" text-anchor="end">R00/01:$000</text>
                    <text class="ym-tone-a-hz" x="64" y="229" fill="var(--highlight-color)">IDLE</text>
                    <rect x="148" y="214" width="80" height="24" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.7" />
                    <path class="ym-sq-wave-a" d="M 152 226 H 226" fill="none" stroke="var(--highlight-color)" stroke-width="1.3" />
                </g>

                <g class="ym-channel ym-tone-b">
                    <rect x="55" y="260" width="180" height="54" rx="3" />
                    <text x="64" y="275" fill="var(--highlight-color)">TONE B</text>
                    <text class="ym-tone-b-per" x="226" y="275" text-anchor="end">R02/03:$000</text>
                    <text class="ym-tone-b-hz" x="64" y="297" fill="var(--highlight-color)">IDLE</text>
                    <rect x="148" y="282" width="80" height="24" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.7" />
                    <path class="ym-sq-wave-b" d="M 152 294 H 226" fill="none" stroke="var(--highlight-color)" stroke-width="1.3" />
                </g>

                <g class="ym-channel ym-tone-c">
                    <rect x="55" y="328" width="180" height="54" rx="3" />
                    <text x="64" y="343" fill="var(--highlight-color)">TONE C</text>
                    <text class="ym-tone-c-per" x="226" y="343" text-anchor="end">R04/05:$000</text>
                    <text class="ym-tone-c-hz" x="64" y="365" fill="var(--highlight-color)">IDLE</text>
                    <rect x="148" y="350" width="80" height="24" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.7" />
                    <path class="ym-sq-wave-c" d="M 152 362 H 226" fill="none" stroke="var(--highlight-color)" stroke-width="1.3" />
                </g>

                <!-- MIXER GATES A, B, C (Tone & Noise NAND/OR Matrix) -->
                <g class="ym-gates">
                    <rect x="262" y="192" width="176" height="54" rx="3" />
                    <text x="350" y="208" text-anchor="middle" fill="var(--highlight-color)">MIXER GATE A</text>
                    <rect class="mix-t-a" x="280" y="220" width="12" height="12" />
                    <text x="298" y="230">TONE</text>
                    <rect class="mix-n-a" x="356" y="220" width="12" height="12" />
                    <text x="374" y="230">NOISE</text>

                    <rect x="262" y="260" width="176" height="54" rx="3" />
                    <text x="350" y="276" text-anchor="middle" fill="var(--highlight-color)">MIXER GATE B</text>
                    <rect class="mix-t-b" x="280" y="288" width="12" height="12" />
                    <text x="298" y="298">TONE</text>
                    <rect class="mix-n-b" x="356" y="288" width="12" height="12" />
                    <text x="374" y="298">NOISE</text>

                    <rect x="262" y="328" width="176" height="54" rx="3" />
                    <text x="350" y="344" text-anchor="middle" fill="var(--highlight-color)">MIXER GATE C</text>
                    <rect class="mix-t-c" x="280" y="356" width="12" height="12" />
                    <text x="298" y="366">TONE</text>
                    <rect class="mix-n-c" x="356" y="356" width="12" height="12" />
                    <text x="374" y="366">NOISE</text>
                </g>

                <!-- 32-STEP LOGARITHMIC DACS A, B, C (R08, R09, R10) -->
                <g class="ym-dac ym-dac-a">
                    <rect x="468" y="192" width="186" height="54" rx="3" />
                    <text x="478" y="207" fill="var(--highlight-color)">LOG DAC A · R08</text>
                    <text class="ym-dac-val-a" x="478" y="224">FIX 0/15 (0/31)</text>
                    <rect x="478" y="233" width="168" height="6" class="ym-envelope-meter-bg" />
                    <rect class="ym-dac-bar-a" x="478" y="233" width="0" height="6" fill="var(--highlight-color)" />
                </g>

                <g class="ym-dac ym-dac-b">
                    <rect x="468" y="260" width="186" height="54" rx="3" />
                    <text x="478" y="275" fill="var(--highlight-color)">LOG DAC B · R09</text>
                    <text class="ym-dac-val-b" x="478" y="292">FIX 0/15 (0/31)</text>
                    <rect x="478" y="301" width="168" height="6" class="ym-envelope-meter-bg" />
                    <rect class="ym-dac-bar-b" x="478" y="301" width="0" height="6" fill="var(--highlight-color)" />
                </g>

                <g class="ym-dac ym-dac-c">
                    <rect x="468" y="328" width="186" height="54" rx="3" />
                    <text x="478" y="343" fill="var(--highlight-color)">LOG DAC C · R10</text>
                    <text class="ym-dac-val-c" x="478" y="360">FIX 0/15 (0/31)</text>
                    <rect x="478" y="369" width="168" height="6" class="ym-envelope-meter-bg" />
                    <rect class="ym-dac-bar-c" x="478" y="369" width="0" height="6" fill="var(--highlight-color)" />
                </g>

                <!-- =========================================================
                     4. ON-DIE DIGIDRUM & 32-STEP LOG-DAC ENGINE (RIGHT COLUMN)
                     ========================================================= -->
                <g class="ym-digi-engine" style="opacity:0.45">
                    <rect x="674" y="192" width="171" height="190" rx="3" fill="var(--screen-bg)" stroke="var(--text-color)" stroke-width="1.5" />
                    <text x="759" y="208" text-anchor="middle" fill="var(--highlight-color)">DAC &amp; DIGI CORE</text>
                    <text x="759" y="222" text-anchor="middle" style="font-size:6px;">32-STEP LOG (-1.5dB)</text>

                    <!-- Logarithmic Staircase Curve Window -->
                    <rect x="686" y="230" width="147" height="44" rx="2" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.7" />
                    <path d="M 692 268 H 712 V 265 H 732 V 260 H 752 V 252 H 772 V 242 H 792 V 234 H 826" fill="none" stroke="var(--highlight-color)" stroke-width="1.4" />
                    <text x="700" y="244" style="font-size:5.5px;" fill="var(--text-color)">5-BIT EXP CURVE</text>

                    <!-- Live Digidrum / Timer-B Hijack Detector -->
                    <rect x="686" y="282" width="147" height="46" rx="2" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.8" />
                    <text class="ym-digi-status" x="759" y="298" text-anchor="middle" fill="var(--highlight-color)">DIGI: STANDBY</text>
                    <text class="ym-digi-target" x="759" y="315" text-anchor="middle" style="font-size:6px;">TIMER-B: IDLE</text>

                    <!-- HEG / Sync-Buzzer Status & Pin Legend -->
                    <text class="ym-heg-status" x="759" y="346" text-anchor="middle" fill="var(--highlight-color)">HEG: FIX 4-BIT</text>
                    <text x="759" y="366" text-anchor="middle" style="font-size:6px;">OUT: A/4 · B/3 · C/38</text>
                </g>

                <!-- =========================================================
                     5. INTERNAL DIE SIGNAL ROUTING (WITH SCHEMATIC JUMPERS)
                     ========================================================= -->
                <!-- Tone A/B/C -> Mixer Gates (Straight horizontal, 0 crossings) -->
                <path class="silicon-bus-wire" d="M 235 219 H 262" /><path class="silicon-bus-packet sig-tone-a" d="M 235 219 H 262" />
                <path class="silicon-bus-wire" d="M 235 287 H 262" /><path class="silicon-bus-packet sig-tone-b" d="M 235 287 H 262" />
                <path class="silicon-bus-wire" d="M 235 355 H 262" /><path class="silicon-bus-packet sig-tone-c" d="M 235 355 H 262" />

                <!-- Shared Noise LFSR -> Mixer Gates A/B/C (Continuous paths down x=248 with jumper arcs over y=219 & y=287) -->
                <path class="silicon-bus-wire" d="M 350 174 V 183 H 248 V 205 H 262 M 248 205 V 215 A 4 4 0 0 1 248 223 V 273 H 262 M 248 273 V 283 A 4 4 0 0 1 248 291 V 341 H 262" />
                <path class="silicon-bus-packet sig-noise-a" d="M 350 174 V 183 H 248 V 205 H 262" />
                <path class="silicon-bus-packet sig-noise-b" d="M 350 174 V 183 H 248 V 273 H 262" />
                <path class="silicon-bus-packet sig-noise-c" d="M 350 174 V 183 H 248 V 341 H 262" />

                <!-- Mixer Gates -> Log DACs A/B/C -->
                <path class="silicon-bus-wire" d="M 438 219 H 468" /><path class="silicon-bus-packet sig-mix-a" d="M 438 219 H 468" />
                <path class="silicon-bus-wire" d="M 438 287 H 468" /><path class="silicon-bus-packet sig-mix-b" d="M 438 287 H 468" />
                <path class="silicon-bus-wire" d="M 438 355 H 468" /><path class="silicon-bus-packet sig-mix-c" d="M 438 355 H 468" />

                <!-- Shared 5-Bit Envelope (HEG) -> Log DACs A/B/C (Down x=454 corridor) -->
                <path class="silicon-bus-wire" d="M 540 174 V 183 H 454 V 205 H 468 M 454 205 V 215 A 4 4 0 0 1 454 223 V 273 H 468 M 454 273 V 283 A 4 4 0 0 1 454 291 V 341 H 468" />
                <path class="silicon-bus-packet sig-env-a" d="M 540 174 V 183 H 454 V 205 H 468" />
                <path class="silicon-bus-packet sig-env-b" d="M 540 174 V 183 H 454 V 273 H 468" />
                <path class="silicon-bus-packet sig-env-c" d="M 540 174 V 183 H 454 V 341 H 468" />

                <!-- Digidrum Injection Paths -> Log DACs A/B/C -->
                <path class="silicon-bus-wire" d="M 674 210 H 654" /><path class="silicon-bus-packet sig-digi-a" d="M 674 210 H 654" />
                <path class="silicon-bus-wire" d="M 674 278 H 654" /><path class="silicon-bus-packet sig-digi-b" d="M 674 278 H 654" />
                <path class="silicon-bus-wire" d="M 674 346 H 654" /><path class="silicon-bus-packet sig-digi-c" d="M 674 346 H 654" />

                <!-- Internal Die Output Traces to Package Pins (100% inside chip body!) -->
                <!-- DAC A (654, 228) -> Corridor x=662 -> y=390 -> Pin 4 (203, 405) -->
                <path class="silicon-bus-wire" d="M 654 228 H 662 V 390 H 203 V 405" />
                <path class="silicon-bus-packet sig-out-a" d="M 654 228 H 662 V 390 H 203 V 405" />

                <!-- DAC B (654, 296) -> Corridor x=668 -> y=397 -> Pin 3 (165, 405) -->
                <path class="silicon-bus-wire" d="M 654 296 H 658 A 4 4 0 0 1 666 296 H 668 V 397 H 207 A 4 4 0 0 1 199 397 H 165 V 405" />
                <path class="silicon-bus-packet sig-out-b" d="M 654 296 H 668 V 397 H 165 V 405" />

                <!-- DAC C (654, 364) -> Bottom/Right Inner Perimeter x=852 -> y=78 -> Pin 38 (165, 70) -->
                <path class="silicon-bus-wire" d="M 654 364 H 658 A 4 4 0 0 1 670 364 V 392 H 852 V 78 H 165 V 70" />
                <path class="silicon-bus-packet sig-out-c" d="M 654 364 H 670 V 392 H 852 V 78 H 165 V 70" />

                <!-- =========================================================
                     6. EXTERNAL ATARI ST MOTHERBOARD AUDIO MODEL
                     ========================================================= -->
                <g class="ym-board">
                    <rect x="896" y="70" width="324" height="335" rx="6" />
                    <text x="1058" y="94" class="ym-board-title" text-anchor="middle">ATARI ST · BOARD MODEL</text>
                    <text x="1058" y="110" class="ym-board-note" text-anchor="middle">LINEAR SUM · RESAMPLE · ANALOG MODEL</text>

                    <!-- External PCB Traces from Pin 4 (203, 420), Pin 3 (165, 420) & Pin 38 (165, 55) -->
                    <!-- Steps cleanly around Pin Numbers 4 & 3 (at y=431) -->
                    <path class="silicon-bus-wire" d="M 203 420 H 216 V 442 H 876 V 168 H 918" marker-end="url(#ym-arrow)" />
                    <path class="silicon-bus-packet ym-board-in-a" d="M 203 420 H 216 V 442 H 876 V 168 H 918" />

                    <path class="silicon-bus-wire" d="M 165 420 H 178 V 456 H 886 V 192 H 918" marker-end="url(#ym-arrow)" />
                    <path class="silicon-bus-packet ym-board-in-b" d="M 165 420 H 178 V 456 H 886 V 192 H 918" />

                    <path class="silicon-bus-wire" d="M 165 55 V 28 H 886 V 216 H 918" marker-end="url(#ym-arrow)" />
                    <path class="silicon-bus-packet ym-board-in-c" d="M 165 55 V 28 H 886 V 216 H 918" />

                    <!-- Stage 6A: Linear passive summing bus (R43, R44, R45 = 1k Ohm) -->
                    <rect x="918" y="128" width="280" height="122" rx="4" />
                    <text x="1058" y="145" text-anchor="middle" fill="var(--highlight-color)">PASSIVE SUMMING (R43-R45 1k)</text>

                    <text x="928" y="171" style="font-size:6px;">PIN 4 (A)</text>
                    <rect x="992" y="163" width="32" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.8" />
                    <text x="1008" y="171" style="font-size:5.5px;" text-anchor="middle">R43</text>

                    <text x="928" y="195" style="font-size:6px;">PIN 3 (B)</text>
                    <rect x="992" y="187" width="32" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.8" />
                    <text x="1008" y="195" style="font-size:5.5px;" text-anchor="middle">R44</text>

                    <text x="928" y="219" style="font-size:6px;">PIN 38 (C)</text>
                    <rect x="992" y="211" width="32" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.8" />
                    <text x="1008" y="219" style="font-size:5.5px;" text-anchor="middle">R45</text>

                    <path class="silicon-bus-wire" d="M 1024 168 H 1055 V 192 H 1082 M 1024 192 H 1082 M 1024 216 H 1055 V 192" />
                    <path class="silicon-bus-packet ym-board-sum-feed" d="M 1024 168 H 1055 V 192 H 1082 M 1024 192 H 1082 M 1024 216 H 1055 V 192" />

                    <circle class="ym-board-sum" cx="1092" cy="192" r="9" fill="var(--highlight-color)" opacity="0.35" />
                    <text x="1152" y="188" text-anchor="middle" fill="var(--highlight-color)" style="font-size:6px;">ATARI BUS</text>
                    <text class="ym-board-glue-txt" x="1152" y="201" text-anchor="middle" style="font-size:5.5px;">LINEAR SUM: 0%</text>

                    <!-- Linear summed-level meter -->
                    <rect x="932" y="234" width="150" height="6" class="ym-envelope-meter-bg" />
                    <rect class="ym-board-glue-bar" x="932" y="234" width="0" height="6" fill="var(--highlight-color)" />
                    <text x="1142" y="240" text-anchor="middle" style="font-size:5.5px;">FIXED SCALE × (A+B+C)</text>

                    <!-- Connection from Summing Node to Analog Filter Stage -->
                    <path class="silicon-bus-wire" d="M 1092 201 V 268" marker-end="url(#ym-arrow)" />
                    <path class="silicon-bus-packet ym-board-out" d="M 1092 201 V 268" />

                    <!-- Stage 6B: Sinc-FIR Decimator & Atari Analog Filter Stage -->
                    <g class="ym-board-filter" style="opacity:0.45">
                        <rect x="918" y="268" width="280" height="106" rx="4" fill="var(--screen-bg)" stroke="var(--text-color)" stroke-width="1.5" />
                        <text x="1058" y="286" text-anchor="middle" fill="var(--highlight-color)">ST ANALOG &amp; SINC-FIR STAGE</text>
                        <text x="1058" y="303" text-anchor="middle" style="font-size:5.4px;">2-STAGE · 256-PH KAISER-SINC · 20kHz · 96dB</text>
                        <text x="1058" y="319" text-anchor="middle" style="font-size:6px;">15.9kHz LP · 25Hz HP · LINEAR</text>

                        <text x="932" y="343" style="font-size:6px;" fill="var(--highlight-color)">MONO OUT</text>
                        <rect x="996" y="336" width="150" height="7" class="ym-envelope-meter-bg" />
                        <rect class="ym-board-out-bar" x="996" y="336" width="0" height="7" fill="var(--highlight-color)" />
                        <text x="1058" y="362" class="ym-board-note" text-anchor="middle">PIN 4 + PIN 3 + PIN 38 PASSIVE SUM</text>
                    </g>

                    <!-- Clean Forward-Pointing Audio Output Arrow -->
                    <path class="silicon-bus-wire" d="M 1198 321 H 1232" marker-end="url(#ym-arrow)" />
                    <path class="silicon-bus-packet ym-board-final-out" d="M 1198 321 H 1232" />
                </g>
            </svg>
        `;
    }
}