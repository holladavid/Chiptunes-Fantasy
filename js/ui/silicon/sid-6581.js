// === js/ui/silicon/sid-6581.js ===
// =========================================================
// MOS 6581 (SID) LIVING SILICON DIE VISUALIZER
// Preallocated meter state and dirty-checked, hardware-synchronized telemetry:
// - 3x 24-Bit Oscillators with Live 12-Bit PWM Bar, TEST-Bit & NMOS Wire-AND Badge
// - Inter-Voice Cross-Modulation Pathways (Hard-Sync & XOR Ring-Modulation)
// - 3x Dynamic 8-Bit ADSR Envelope Graphs with Live Phase/Level Tracer Dot
// - Filter Routing Multiplexer ($D417) + Schematic-Accurate 3OFF ($D418 Bit 7) Switch
// - Multimode VCF curve at the cutoff the running core really uses (SID_DETAIL.CUTOFF_HZ)
// - 4-Bit Multiplying Master VCA with $D418 Digi & PlaySID DMA Detector and sample rate
// - Full DIP-28 Pinout Activity (CAP1/2, PHI2, /CS, A0-A4, D0-D7, AUDIO OUT)
// =========================================================

import { BaseChip } from './base-chip.js';
import { SID_DETAIL } from '../../audio/chip-details.js';
import { SidMeter } from './sid-meter.js';

const ADSR_BASE_Y = new Uint8Array([60, 95, 130]);
const LOG_MIN_HZ = Math.log(20.0); // Frequenzachse der Filterkurve: 20 Hz bis 20 kHz
const LOG_SPAN_HZ = Math.log(20000.0 / 20.0);
const STEADY_CLOCK_GLOW = 0.6; // 1 MHz ist kein Blinken; ein Puls sähe aus wie ein Takt der Musik
const SID_ADSR_STATES = ['ATK', 'DEC', 'SUS', 'REL', 'IDLE'];
const SID_DOT_FILLS = ['var(--chassis-dark)', 'var(--text-color)', 'var(--highlight-color)'];

function formatHz(hz) {
    if (hz >= 10000) return `${(hz / 1000).toFixed(1)}kHz`;
    return hz >= 1000 ? `${(hz / 1000).toFixed(2)}kHz` : `${hz}Hz`;
}

export class Sid6581 extends BaseChip {
    constructor(container) {
        super(container);
        // Zero-Allocation State Caches for Dirty-Checking & Bus Diffing
        this.lastRegs = new Uint8Array(32);
        this.lastAdsrPacked = new Int32Array([-1, -1, -1]);
        this.lastCtrlRegs = new Int16Array([-1, -1, -1]);
        this.lastPwPacked = new Int16Array([-1, -1, -1]);
        this.lastOscHzKeys = new Int32Array([-1, -1, -1]);
        this.lastDotX = new Int16Array([-1, -1, -1]);
        this.lastDotY = new Int16Array([-1, -1, -1]);
        this.lastDotFill = new Int8Array([-1, -1, -1]);
        this.lastAdsrState = new Int8Array([-1, -1, -1]);
        this.lastFilterGraphHash = -1;
        this.lastFilterModeBits = -1;
        this.lastModeBitsAll = -1;
        this.lastFiltCutHz = -1;
        this.lastRouteBits = -1;
        this.lastResReg = -1;
        this.lastMasterVol = -1;
        this.last3Off = -1;
        this.lastDigiVisual = '';
        this.lastDieTemp = -1;
        this.lastClockHz = 0;
        this.lastDiagBusKey = -1;
        this.lastDiagModeBits = -1;
        this.lastDiagTemp = -1;
        this.lastGuideKeys = [-1, -1, -1, -1];
        this.cachedModeStr = 'OFF';

        this.prevGate = new Uint8Array(3);
        this.releaseStart = new Float32Array([0.5, 0.5, 0.5]);

        this.digiHoldTimer = 0.0;
        this.digiModeType = 0; // 0 = IDLE, 1 = $D418 DIGI, 2 = PLAYSID DMA
        this.digiHz = 0;
        this.busHoldTimer = 0.0;
        this.lastBusAddr = 0;
        this.lastBusData = 0;
        this.lastT = 0.0;
        this.meter = new SidMeter();
    }

    getChassisClass() { return 'sid-chassis'; }

    getSidePanelHTML() { return this.meter.getHTML(); }

    cacheDOM() {
        const q = (sel) => this.container.querySelector(sel);
        this.cache = {
            // Side Chassis Diagnostics (from BaseChip wrapper)
            diagVals: this.container.querySelectorAll('.silicon-diagnostics .d-val'),
            diagLbls: this.container.querySelectorAll('.silicon-diagnostics .d-lbl'),

            // Oscillator Blocks, Labels, PWM Bars & Badges (preallocated arrays)
            oscBlocks: [q('.sid-osc1'), q('.sid-osc2'), q('.sid-osc3')],
            oscHzLabels: [q('.sid-osc1-hz'), q('.sid-osc2-hz'), q('.sid-osc3-hz')],
            pwBars: [q('.sid-pw-bar-1'), q('.sid-pw-bar-2'), q('.sid-pw-bar-3')],
            wandBadges: [q('.sid-wand-1'), q('.sid-wand-2'), q('.sid-wand-3')],

            // Waveform LEDs (T, S, P, N)
            waveLeds: [
                [q('.w1-t'), q('.w1-s'), q('.w1-p'), q('.w1-n')],
                [q('.w2-t'), q('.w2-s'), q('.w2-p'), q('.w2-n')],
                [q('.w3-t'), q('.w3-s'), q('.w3-p'), q('.w3-n')]
            ],

            // Cross-Modulation (SYNC / RING) Badges & Buses
            syncBadges: [q('.sid-sync-1'), q('.sid-sync-2'), q('.sid-sync-3')],
            ringBadges: [q('.sid-ring-1'), q('.sid-ring-2'), q('.sid-ring-3')],
            xmodBuses: [q('.sig-xmod-1'), q('.sig-xmod-2'), q('.sig-xmod-3')],

            // ADSR Blocks, Dynamic Paths, Live Tracer Dots & State Labels
            envBlocks: [q('.sid-env1'), q('.sid-env2'), q('.sid-env3')],
            adsrPaths: [q('.sid-adsr-path-1'), q('.sid-adsr-path-2'), q('.sid-adsr-path-3')],
            adsrDots: [q('.sid-adsr-dot-1'), q('.sid-adsr-dot-2'), q('.sid-adsr-dot-3')],
            adsrStates: [q('.sid-adsr-st-1'), q('.sid-adsr-st-2'), q('.sid-adsr-st-3')],
            gateLeds: [q('.sid-gate-1'), q('.sid-gate-2'), q('.sid-gate-3')],

            // Filter Block, Dynamic Response Curve & Mode LEDs
            filtBlock: q('.sid-filt-block'),
            filtCutLabel: q('.sid-filt-cut'),
            filtModeLabel: q('.sid-filt-mode'),
            filtCurvePath: q('.sid-vcf-curve'),
            filtCutLine: q('.sid-vcf-cut-line'),
            filtResBar: q('.sid-filt-res-bar'),
            lpLed: q('.sid-lp-led'), bpLed: q('.sid-bp-led'), hpLed: q('.sid-hp-led'),
            rt1Led: q('.sid-rt-1'), rt2Led: q('.sid-rt-2'), rt3Led: q('.sid-rt-3'),

            // 3OFF Switch & Master VCA / Digi Block
            v3OffBox: q('.sid-3off-box'),
            v3OffText: q('.sid-3off-text'),
            vcaBlock: q('.sid-vca'),
            vcaVolText: q('.sid-vca-vol'),
            vcaVolBar: q('.sid-vca-vol-bar'),
            digiBox: q('.sid-digi-box'),
            digiStatus: q('.sid-digi-status'),
            digiSub: q('.sid-digi-sub'),
            dieTempText: q('.sid-die-temp'),

            // Signal Routing Buses
            sigOsc1Filt: q('.sig-osc1-filt'), sigOsc1Byp: q('.sig-osc1-byp'),
            sigOsc2Filt: q('.sig-osc2-filt'), sigOsc2Byp: q('.sig-osc2-byp'),
            sigOsc3Filt: q('.sig-osc3-filt'), sigOsc3Byp: q('.sig-osc3-byp'),
            sigVcfOut: q('.sig-vcf-out'), sigMasterOut: q('.sig-master-out'),
            sigCap1: q('.sig-cap-1'), sigCap2: q('.sig-cap-2'),
            sigCap3: q('.sig-cap-3'), sigCap4: q('.sig-cap-4'),

            // Physical DIP-28 Pins
            pinCap1A: q('.pin-bot-1'), pinCap1B: q('.pin-bot-2'),
            pinCap2A: q('.pin-bot-3'), pinCap2B: q('.pin-bot-4'),
            pinPhi2: q('.pin-bot-6'),
            pinCs: q('.pin-bot-8'),
            pinA0: q('.pin-bot-9'), pinA1: q('.pin-bot-10'), pinA2: q('.pin-bot-11'),
            pinA3: q('.pin-bot-12'), pinA4: q('.pin-bot-13'),
            pinD0: q('.pin-top-15'), pinD1: q('.pin-top-16'), pinD2: q('.pin-top-17'),
            pinD3: q('.pin-top-18'), pinD4: q('.pin-top-19'), pinD5: q('.pin-top-20'),
            pinD6: q('.pin-top-21'), pinD7: q('.pin-top-22'),
            pinOut: q('.pin-top-27'),
            pinVdd: q('.pin-top-28')
        };

        // Reset dirty caches on fresh mount
        this.lastAdsrPacked.fill(-1);
        this.lastCtrlRegs.fill(-1);
        this.lastPwPacked.fill(-1);
        this.lastOscHzKeys.fill(-1);
        this.lastDotX.fill(-1);
        this.lastDotY.fill(-1);
        this.lastDotFill.fill(-1);
        this.lastAdsrState.fill(-1);
        this.lastFilterGraphHash = -1;
        this.lastFilterModeBits = -1;
        this.lastModeBitsAll = -1;
        this.lastFiltCutHz = -1;
        this.lastRouteBits = -1;
        this.lastResReg = -1;
        this.lastMasterVol = -1;
        this.last3Off = -1;
        this.lastDigiVisual = '';
        this.lastDieTemp = -1;
        this.lastClockHz = 0;
        this.lastDiagBusKey = -1;
        this.lastDiagModeBits = -1;
        this.lastDiagTemp = -1;
        this.lastGuideKeys.fill(-1);
        this.cachedModeStr = 'OFF';

        // Configure side diagnostic labels for C64 Hardware Lab
        if (this.cache.diagLbls && this.cache.diagLbls.length >= 4) {
            this.cache.diagLbls[0].textContent = 'PAL CLK';
            this.cache.diagLbls[1].textContent = 'SID BUS';
            this.cache.diagLbls[2].textContent = 'VCF MODE';
            this.cache.diagLbls[3].textContent = 'MODEL TEMP';
        }
        this.meter.cacheDOM(this.container);
    }

    updateVoiceADSR(vIdx, baseX, baseY, ad, sr, gate, envNorm, envState) {
        const packed = (ad << 8) | sr;
        const a = (ad >> 4) & 15;
        const d = ad & 15;
        const s = (sr >> 4) & 15;
        const r = sr & 15;

        // Geometry inside 44x14 ADSR graph window
        const w = 44;
        const h = 14;
        const bottomY = baseY + h;

        const atkW = Math.max(3, Math.round((a / 15) * 12));
        const decW = Math.max(3, Math.round((d / 15) * 12));
        const relW = Math.max(3, Math.round((r / 15) * 10));
        const susY = Math.round(bottomY - (s / 15) * h);

        const xA = baseX + atkW;
        const xD = xA + decW;
        const xS = baseX + w - relW;
        const xR = baseX + w;

        // Only update SVG path string if AD/SR registers changed (Zero-Allocation Dirty Check)
        if (this.lastAdsrPacked[vIdx] !== packed) {
            this.lastAdsrPacked[vIdx] = packed;
            const pathEl = this.cache.adsrPaths[vIdx];
            if (pathEl) {
                pathEl.setAttribute('d', `M ${baseX} ${bottomY} L ${xA} ${baseY} L ${xD} ${susY} L ${xS} ${susY} L ${xR} ${bottomY}`);
            }
        }

        // Track falling gate edge for smooth Release tracing even when Sustain = 0
        if (this.prevGate[vIdx] && !gate) {
            this.releaseStart[vIdx] = Math.max(0.06, envNorm);
        } else if (gate && envNorm > this.releaseStart[vIdx]) {
            this.releaseStart[vIdx] = envNorm;
        }
        this.prevGate[vIdx] = gate ? 1 : 0;

        let dotX = baseX;
        const dotY = Math.max(baseY, Math.min(bottomY, bottomY - Math.round(envNorm * h)));
        let stateCode = 4; // 0=ATK, 1=DEC, 2=SUS, 3=REL, 4=IDLE
        const susNorm = s / 15.0;

        if (!gate && envNorm <= 0.005) {
            stateCode = 4;
        } else if (!gate || envState >= 2) {
            const relBase = Math.max(0.06, this.releaseStart[vIdx] || susNorm || 0.5);
            const relProgress = 1.0 - Math.min(1.0, envNorm / relBase);
            dotX = Math.round(xS + Math.max(0, Math.min(1, relProgress)) * (xR - xS));
            stateCode = 3;
        } else if (envState === 0) {
            dotX = Math.round(baseX + Math.min(1, envNorm) * (xA - baseX));
            stateCode = 0;
        } else if (envNorm > susNorm + 0.015) {
            const decProgress = 1.0 - ((envNorm - susNorm) / Math.max(0.01, 1.0 - susNorm));
            dotX = Math.round(xA + Math.max(0, Math.min(1, decProgress)) * (xD - xA));
            stateCode = 1;
        } else {
            dotX = Math.round((xD + xS) * 0.5);
            stateCode = 2;
        }

        const dotEl = this.cache.adsrDots[vIdx];
        if (dotEl) {
            if (this.lastDotX[vIdx] !== dotX) {
                this.lastDotX[vIdx] = dotX;
                dotEl.setAttribute('cx', dotX);
            }
            if (this.lastDotY[vIdx] !== dotY) {
                this.lastDotY[vIdx] = dotY;
                dotEl.setAttribute('cy', dotY);
            }
            const fillCode = gate ? 2 : (envNorm > 0.02 ? 1 : 0);
            if (this.lastDotFill[vIdx] !== fillCode) {
                this.lastDotFill[vIdx] = fillCode;
                dotEl.style.fill = SID_DOT_FILLS[fillCode];
            }
        }

        if (this.lastAdsrState[vIdx] !== stateCode) {
            this.lastAdsrState[vIdx] = stateCode;
            const stEl = this.cache.adsrStates[vIdx];
            if (stEl) stEl.textContent = SID_ADSR_STATES[stateCode];
        }
    }

    updateFilterResponseCurve(fhz, resReg, fMode) {
        const freqBucket = Math.min(1023, Math.round(fhz / 8));
        const hash = (freqBucket << 8) | (resReg << 4) | (fMode >> 4);
        if (this.lastFilterGraphHash === hash) return;
        this.lastFilterGraphHash = hash;

        const pathEl = this.cache.filtCurvePath;
        const cutLineEl = this.cache.filtCutLine;
        if (!pathEl) return;

        // Graph bounds: x = 244..332 (w = 88), y = 73..105 (h = 32)
        const gx = 244;
        const gy = 73;
        const gw = 88;
        const gh = 32;
        const bottomY = gy + gh - 2;
        const midY = gy + 18;

        const normLog = Math.max(0, Math.min(1, (Math.log(Math.max(20, fhz)) - LOG_MIN_HZ) / LOG_SPAN_HZ));
        const cutX = Math.round(gx + 6 + normLog * (gw - 12));
        const resPeak = Math.round((resReg / 15.0) * 14);
        const peakY = Math.max(gy + 2, midY - resPeak);

        if (cutLineEl) {
            cutLineEl.setAttribute('x1', cutX);
            cutLineEl.setAttribute('x2', cutX);
        }

        const hasLP = (fMode & 16) !== 0;
        const hasBP = (fMode & 32) !== 0;
        const hasHP = (fMode & 64) !== 0;

        let d = '';
        if (!hasLP && !hasBP && !hasHP) {
            d = `M ${gx} ${bottomY} L ${gx + gw} ${bottomY}`;
        } else if (hasLP && hasHP) {
            const notchHalfW = Math.max(4, Math.round(13 - (resReg / 15.0) * 8));
            const nLeft = Math.max(gx + 2, cutX - notchHalfW);
            const nRight = Math.min(gx + gw - 2, cutX + notchHalfW);
            const dipY = hasBP ? Math.round((midY + bottomY) * 0.5) : bottomY;
            d = `M ${gx} ${midY} L ${nLeft} ${midY} Q ${cutX} ${dipY} ${nRight} ${midY} L ${gx + gw} ${midY}`;
        } else if (hasLP) {
            const kneeX = Math.max(gx + 2, cutX - 10);
            const dropX = Math.min(gx + gw, cutX + 16);
            d = `M ${gx} ${midY} L ${kneeX} ${midY} Q ${cutX} ${peakY - (hasBP ? 2 : 0)} ${dropX} ${bottomY} L ${gx + gw} ${bottomY}`;
        } else if (hasHP) {
            const riseX = Math.max(gx, cutX - 16);
            const kneeX = Math.min(gx + gw - 2, cutX + 10);
            d = `M ${gx} ${bottomY} L ${riseX} ${bottomY} Q ${cutX} ${peakY - (hasBP ? 2 : 0)} ${kneeX} ${midY} L ${gx + gw} ${midY}`;
        } else {
            const halfW = Math.max(7, Math.round(18 - (resReg / 15.0) * 8));
            const leftX = Math.max(gx, cutX - halfW);
            const rightX = Math.min(gx + gw, cutX + halfW);
            d = `M ${gx} ${bottomY} L ${leftX} ${bottomY} Q ${cutX} ${Math.max(gy + 1, peakY - 4)} ${rightX} ${bottomY} L ${gx + gw} ${bottomY}`;
        }

        pathEl.setAttribute('d', d);
    }

    update(vols, regs, t, registerWriteRate, details) {
        const dt = this.lastT === 0 ? 0.016 : Math.max(0.001, Math.min(0.1, t - this.lastT));
        this.lastT = t;

        const v0 = vols[0] || 0.0;
        const v1 = vols[1] || 0.0;
        const v2 = vols[2] || 0.0;

        // =========================================================
        // 1. DETECT CPU BUS REGISTER WRITES (HOLD FOR 60/120Hz DISPLAYS)
        // =========================================================
        let frameWrittenReg = -1;
        let frameWrittenVal = 0;

        for (let r = 0; r < 25; r++) {
            if (regs[r] !== this.lastRegs[r]) {
                frameWrittenReg = r;
                frameWrittenVal = regs[r];
                this.lastRegs[r] = regs[r];
            }
        }

        if (frameWrittenReg >= 0) {
            this.lastBusAddr = frameWrittenReg;
            this.lastBusData = frameWrittenVal;
            this.busHoldTimer = 0.045;
        } else if (registerWriteRate > 0.01) {
            this.busHoldTimer = Math.max(this.busHoldTimer, 0.035);
        } else if (this.busHoldTimer > 0) {
            this.busHoldTimer = Math.max(0.0, this.busHoldTimer - dt);
        }

        // Ein einzelner Schreibzugriff auf $D418 ist eine Blende oder ein Filterwechsel, kein Sample.
        const digiHz = details[SID_DETAIL.DIGI_HZ];
        if (digiHz > 0) {
            this.digiHoldTimer = 0.20;
            this.digiModeType = regs[26] !== 0 ? 2 : 1;
            this.digiHz += (digiHz - this.digiHz) * (this.digiHz > 0 ? 0.15 : 1);
        } else if (this.digiHoldTimer > 0) {
            this.digiHoldTimer = Math.max(0.0, this.digiHoldTimer - dt);
            if (this.digiHoldTimer === 0) {
                this.digiModeType = 0;
                this.digiHz = 0;
            }
        }

        const clockHz = details[SID_DETAIL.CLOCK_HZ];
        if (this.lastClockHz !== clockHz) {
            this.lastClockHz = clockHz;
            this.lastOscHzKeys.fill(-1);
            this.cache.diagLbls[0].textContent = clockHz > 1000000 ? 'NTSC CLK' : 'PAL CLK';
            this.cache.diagVals[0].textContent = `${(clockHz / 1e6).toFixed(3)} MHz`;
        }

        // =========================================================
        // 2. OSCILLATORS 1-3: FREQ, TEST-BIT, 12-BIT PWM, WIRE-AND & SYNC/RING
        // =========================================================
        for (let v = 0; v < 3; v++) {
            const base = v * 7;
            const freqReg = regs[base] | (regs[base + 1] << 8);
            const pwReg = regs[base + 2] | ((regs[base + 3] & 15) << 8);
            const ctrl = regs[base + 4];
            const ad = regs[base + 5];
            const sr = regs[base + 6];
            const vol = vols[v] || 0.0;

            const isTest = (ctrl & 8) !== 0;
            const isSync = (ctrl & 2) !== 0;
            const isRing = (ctrl & 4) !== 0;
            const isGate = (ctrl & 1) !== 0;

            // Frequency or TEST-Bit Lock Display (integer dirty-checked)
            const hasWaveform = (ctrl & 0xF0) !== 0;
            const hzKey = (freqReg << 2) | (hasWaveform ? 2 : 0) | (isTest ? 1 : 0);
            if (this.lastOscHzKeys[v] !== hzKey) {
                this.lastOscHzKeys[v] = hzKey;
                const hzEl = this.cache.oscHzLabels[v];
                if (hzEl) {
                    const hz = Math.round((freqReg * clockHz) / 16777216);
                    if (isTest) hzEl.textContent = 'TEST';
                    else if (hz === 0) hzEl.textContent = hasWaveform ? '0Hz' : 'IDLE'; // der Oszillator steht, die Stimme kann trotzdem klingen
                    else hzEl.textContent = hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${hz}Hz`;
                }
            }

            // 12-Bit PWM Duty Cycle Bar (dirty-checked; TEST on Pulse forces 100% DC)
            const hasPulse = (ctrl & 64) !== 0;
            const pwNorm = (hasPulse && isTest) ? 1.0 : (pwReg / 4095.0);
            const pwW = Math.max(1, Math.round(pwNorm * 40));
            const pwPacked = (pwW << 1) | (hasPulse ? 1 : 0);
            if (this.lastPwPacked[v] !== pwPacked) {
                this.lastPwPacked[v] = pwPacked;
                const pwBar = this.cache.pwBars[v];
                if (pwBar) {
                    pwBar.setAttribute('width', pwW);
                    pwBar.style.opacity = hasPulse ? '0.95' : '0.25';
                }
            }

            // Waveform LEDs, Gate LED, Wire-AND & Sync/Ring Badges (dirty-checked per ctrl byte)
            if (this.lastCtrlRegs[v] !== ctrl) {
                this.lastCtrlRegs[v] = ctrl;
                const waveMask = ctrl & 0xF0;
                const isCombined = (waveMask !== 0 && waveMask !== 0x10 && waveMask !== 0x20 && waveMask !== 0x40 && waveMask !== 0x80);

                const wandEl = this.cache.wandBadges[v];
                if (wandEl) {
                    wandEl.style.opacity = isCombined ? '1.0' : '0.15';
                    wandEl.style.fill = isCombined ? 'var(--highlight-color)' : 'var(--text-color)';
                }

                const leds = this.cache.waveLeds[v];
                if (leds[0]) leds[0].style.fill = (ctrl & 16) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                if (leds[1]) leds[1].style.fill = (ctrl & 32) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                if (leds[2]) leds[2].style.fill = hasPulse ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                if (leds[3]) leds[3].style.fill = (ctrl & 128) ? 'var(--highlight-color)' : 'var(--chassis-dark)';

                const syncEl = this.cache.syncBadges[v];
                const ringEl = this.cache.ringBadges[v];
                const gateEl = this.cache.gateLeds[v];
                if (syncEl) syncEl.style.fill = isSync ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                if (ringEl) ringEl.style.fill = isRing ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                if (gateEl) gateEl.style.fill = isGate ? 'var(--highlight-color)' : 'var(--chassis-dark)';
            }

            this.updateBusFlow(this.cache.xmodBuses[v], (isSync || isRing) ? Math.max(0.35, vol) : 0.0);

            // Quantized Block Opacity
            this.setBlockOpacity(this.cache.oscBlocks[v], 0.30, vol);
            this.setBlockOpacity(this.cache.envBlocks[v], 0.30, vol);

            // Update Dynamic ADSR Graph & Live Tracer Dot
            this.updateVoiceADSR(v, 156, ADSR_BASE_Y[v], ad, sr, isGate, vol, regs[30 + v]);
        }

        // =========================================================
        // 3. 2MHz ZDF MULTIMODE VCF & SCHEMATIC-ACCURATE 3OFF ROUTING
        // =========================================================
        const resReg = regs[23] >> 4;
        const routeReg = regs[23] & 15;
        const fMode = regs[24] & 0xF0;
        const masterVol4Bit = regs[24] & 0x0F;
        const is3Off = (fMode & 128) !== 0;
        const temp = regs[29] || 55;

        const fhz = Math.round(details[SID_DETAIL.CUTOFF_HZ]);

        if (this.lastFiltCutHz !== fhz) {
            this.lastFiltCutHz = fhz;
            if (this.cache.filtCutLabel) this.cache.filtCutLabel.textContent = `FC:${formatHz(fhz)}`;
        }
        if (this.lastResReg !== resReg) {
            this.lastResReg = resReg;
            if (this.cache.filtResBar) this.cache.filtResBar.setAttribute('width', Math.round((resReg / 15) * 52));
        }

        // Filter Mode String (cached per mode bits 4..6)
        const modeBitsAll = fMode & 112;
        if (this.lastModeBitsAll !== modeBitsAll) {
            this.lastModeBitsAll = modeBitsAll;
            let modeStr = 'OFF';
            if ((fMode & 80) === 80) modeStr = (fMode & 32) ? 'LP+BP+HP' : 'NOTCH';
            else if (fMode & 16) modeStr = (fMode & 32) ? 'LP+BP' : 'LOWPASS';
            else if (fMode & 64) modeStr = (fMode & 32) ? 'BP+HP' : 'HIGHPASS';
            else if (fMode & 32) modeStr = 'BANDPASS';
            this.cachedModeStr = modeStr;
            if (this.cache.filtModeLabel) this.cache.filtModeLabel.textContent = modeStr;
        }

        this.updateFilterResponseCurve(fhz, resReg, fMode);

        // Filter Mode & Routing LEDs (dirty-checked)
        const modeBits = (fMode >> 4) & 7;
        if (this.lastFilterModeBits !== modeBits) {
            this.lastFilterModeBits = modeBits;
            if (this.cache.lpLed) this.cache.lpLed.style.fill = (fMode & 16) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
            if (this.cache.bpLed) this.cache.bpLed.style.fill = (fMode & 32) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
            if (this.cache.hpLed) this.cache.hpLed.style.fill = (fMode & 64) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
        }

        const routeBits = routeReg & 7;
        if (this.lastRouteBits !== routeBits) {
            this.lastRouteBits = routeBits;
            if (this.cache.rt1Led) this.cache.rt1Led.style.fill = (routeReg & 1) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
            if (this.cache.rt2Led) this.cache.rt2Led.style.fill = (routeReg & 2) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
            if (this.cache.rt3Led) this.cache.rt3Led.style.fill = (routeReg & 4) ? 'var(--highlight-color)' : 'var(--chassis-dark)';
        }

        // 3OFF Switch State (Schematic-accurate: only disconnects unfiltered Voice 3 path, leaks DC!)
        const v3OffFlag = is3Off ? 1 : 0;
        if (this.last3Off !== v3OffFlag) {
            this.last3Off = v3OffFlag;
            if (this.cache.v3OffBox) this.cache.v3OffBox.style.opacity = is3Off ? '1.0' : '0.35';
            if (this.cache.v3OffText) this.cache.v3OffText.textContent = is3Off ? '3OFF:DC' : '3ON';
        }

        // Ohne Wellenform oder mit gesetztem TEST-Bit schwingt eine Stimme nicht, auch bei offener Hüllkurve.
        const s0 = this.isOscillating(regs[4]) ? v0 : 0;
        const s1 = this.isOscillating(regs[11]) ? v1 : 0;
        const s2 = this.isOscillating(regs[18]) ? v2 : 0;

        let filterLoad = 0.0;
        if (routeReg & 1) filterLoad += s0;
        if (routeReg & 2) filterLoad += s1;
        if (routeReg & 4) filterLoad += s2;
        const resonance = filterLoad > 0.01 ? resReg / 15.0 : 0;

        this.setBlockOpacity(this.cache.filtBlock, 0.30, Math.min(1.0, filterLoad * 0.64 + resonance * 0.50));

        // Filter vs Bypass Signal Bus Flows
        this.updateBusFlow(this.cache.sigOsc1Filt, (routeReg & 1) ? s0 : 0);
        this.updateBusFlow(this.cache.sigOsc1Byp,  (routeReg & 1) ? 0 : s0);

        this.updateBusFlow(this.cache.sigOsc2Filt, (routeReg & 2) ? s1 : 0);
        this.updateBusFlow(this.cache.sigOsc2Byp,  (routeReg & 2) ? 0 : s1);

        this.updateBusFlow(this.cache.sigOsc3Filt, (routeReg & 4) ? s2 : 0);
        const v2BypassFlow = (routeReg & 4) ? 0 : (is3Off ? s2 * 0.18 : s2);
        this.updateBusFlow(this.cache.sigOsc3Byp, v2BypassFlow);

        this.updateBusFlow(this.cache.sigVcfOut, filterLoad);

        // =========================================================
        // 4. MASTER VCA, $D418 DIGI DETECTOR & THERMAL READOUT
        // =========================================================
        const isDigiActive = this.digiModeType > 0;
        const masterActivity = Math.max((s0 + s1 + s2) / 3.0, isDigiActive ? (masterVol4Bit / 15.0) : 0.0);

        this.setBlockOpacity(this.cache.vcaBlock, 0.40, masterActivity);
        if (this.lastMasterVol !== masterVol4Bit) {
            this.lastMasterVol = masterVol4Bit;
            if (this.cache.vcaVolText) {
                this.cache.vcaVolText.textContent = `VOL:${masterVol4Bit.toString().padStart(2, '0')} ($${masterVol4Bit.toString(16).toUpperCase()})`;
            }
            if (this.cache.vcaVolBar) {
                this.cache.vcaVolBar.setAttribute('width', Math.round((masterVol4Bit / 15.0) * 56));
            }
        }

        const digiText = isDigiActive ? `4-BIT ${(this.digiHz / 1000).toFixed(1)}kHz` : 'MULTIPLIER';
        const digiKey = this.digiModeType + digiText;
        if (this.lastDigiVisual !== digiKey) {
            this.lastDigiVisual = digiKey;
            if (this.cache.digiBox) {
                this.cache.digiBox.style.opacity = isDigiActive ? '1.0' : '0.30';
                this.updateStageGlow(this.cache.digiBox, isDigiActive ? 0.85 : 0);
            }
            if (this.cache.digiStatus && this.cache.digiSub) {
                this.cache.digiStatus.textContent = ['4-BIT DAC', '$D418 DIGI', 'PLAYSID DMA'][this.digiModeType];
                this.cache.digiSub.textContent = digiText;
            }
        }

        if (this.lastDieTemp !== temp) {
            this.lastDieTemp = temp;
            if (this.cache.dieTempText) this.cache.dieTempText.textContent = `SIM:${temp}°C`;
        }

        this.updateBusFlow(this.cache.sigMasterOut, masterActivity);

        // =========================================================
        // 5. DIP-28 PHYSICAL PINS & SIDE DIAGNOSTIC TELEMETRY
        // =========================================================
        const capGlow = Math.min(1.0, (filterLoad * 0.55) + resonance * 0.45);
        this.updateBusFlow(this.cache.sigCap1, capGlow);
        this.updateBusFlow(this.cache.sigCap2, capGlow);
        this.updateBusFlow(this.cache.sigCap3, capGlow);
        this.updateBusFlow(this.cache.sigCap4, capGlow);

        this.updatePinGlow(this.cache.pinCap1A, capGlow);
        this.updatePinGlow(this.cache.pinCap1B, capGlow);
        this.updatePinGlow(this.cache.pinCap2A, capGlow);
        this.updatePinGlow(this.cache.pinCap2B, capGlow);
        this.updatePinGlow(this.cache.pinOut, masterActivity);
        this.updatePinGlow(this.cache.pinPhi2, STEADY_CLOCK_GLOW);
        this.updatePinGlow(this.cache.pinVdd, 0.5);

        // Address (A0-A4), Data (D0-D7) & /CS Pin Flash on CPU Register Writes
        const hasBusWrite = this.busHoldTimer > 0 || isDigiActive;
        const activeAddr = isDigiActive ? 24 : this.lastBusAddr;
        const activeData = isDigiActive ? regs[24] : this.lastBusData;

        this.updatePinGlow(this.cache.pinCs, hasBusWrite ? 0.9 : 0.0);
        this.updatePinGlow(this.cache.pinA0, (hasBusWrite && (activeAddr & 1)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinA1, (hasBusWrite && (activeAddr & 2)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinA2, (hasBusWrite && (activeAddr & 4)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinA3, (hasBusWrite && (activeAddr & 8)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinA4, (hasBusWrite && (activeAddr & 16)) ? 0.85 : 0.0);

        this.updatePinGlow(this.cache.pinD0, (hasBusWrite && (activeData & 1)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD1, (hasBusWrite && (activeData & 2)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD2, (hasBusWrite && (activeData & 4)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD3, (hasBusWrite && (activeData & 8)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD4, (hasBusWrite && (activeData & 16)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD5, (hasBusWrite && (activeData & 32)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD6, (hasBusWrite && (activeData & 64)) ? 0.85 : 0.0);
        this.updatePinGlow(this.cache.pinD7, (hasBusWrite && (activeData & 128)) ? 0.85 : 0.0);

        // Side Chassis Diagnostics (integer dirty-checked)
        if (this.cache.diagVals && this.cache.diagVals.length >= 4) {
            const diagBusKey = this.digiModeType === 2
                ? 0x100
                : (this.digiModeType === 1 ? 0x101 : (hasBusWrite ? (activeAddr & 0x1F) : 0x102));
            if (this.lastDiagBusKey !== diagBusKey) {
                this.lastDiagBusKey = diagBusKey;
                this.cache.diagVals[1].textContent = this.digiModeType === 2
                    ? 'DMA DIGI'
                    : (this.digiModeType === 1
                        ? '$D418 MOD'
                        : (hasBusWrite ? `$D4${activeAddr.toString(16).toUpperCase().padStart(2, '0')}` : 'LOCKSTEP'));
            }
            if (this.lastDiagModeBits !== modeBitsAll) {
                this.lastDiagModeBits = modeBitsAll;
                this.cache.diagVals[2].textContent = this.cachedModeStr;
            }
            if (this.lastDiagTemp !== temp) {
                this.lastDiagTemp = temp;
                this.cache.diagVals[3].textContent = `${temp}°C SIM`;
            }
        }

        this.meter.update(vols, regs, registerWriteRate, dt);

        if (this.isGuideOpen()) {
            this.updateGuideReadout(vols, regs, fhz, this.cachedModeStr, resReg, routeReg, is3Off, temp, masterVol4Bit, registerWriteRate);
        }
    }

    isOscillating(ctrl) {
        return (ctrl & 0xF0) !== 0 && (ctrl & 8) === 0;
    }

    updateGuideReadout(vols, regs, fhz, modeStr, resReg, routeReg, is3Off, temp, masterVol4Bit, registerWriteRate) {
        const c0 = regs[4], c1 = regs[11], c2 = regs[18];
        const a0 = (vols[0] || 0) > 0.005 || (c0 & 1) !== 0 ? 2 : 0;
        const a1 = (vols[1] || 0) > 0.005 || (c1 & 1) !== 0 ? 2 : 0;
        const a2 = (vols[2] || 0) > 0.005 || (c2 & 1) !== 0 ? 2 : 0;
        const vKey = ((c0 & 0xF9) | a0) + (((c1 & 0xF9) | a1) * 256) + (((c2 & 0xF9) | a2) * 65536);

        if (this.lastGuideKeys[0] !== vKey) {
            this.lastGuideKeys[0] = vKey;
            const formatVoice = (v, ctrl, active) => {
                if (!active) return `${v + 1}:--`;
                if (ctrl & 8) return `${v + 1}:TEST`;
                let w = '';
                if (ctrl & 16) w += 'T';
                if (ctrl & 32) w += 'S';
                if (ctrl & 64) w += 'P';
                if (ctrl & 128) w += 'N';
                return `${v + 1}:${w || '--'}`;
            };
            this.setGuideCell(0, `${formatVoice(0, c0, a0)} · ${formatVoice(1, c1, a1)} · ${formatVoice(2, c2, a2)}`);
        }

        const fModeNib = ((regs[24] >> 4) & 7);
        const fKey = (fhz * 2048) + (resReg * 128) + ((routeReg & 7) * 8) + fModeNib;
        if (this.lastGuideKeys[1] !== fKey) {
            this.lastGuideKeys[1] = fKey;
            let modeShort = modeStr;
            if (modeStr === 'LOWPASS') modeShort = 'LP';
            else if (modeStr === 'HIGHPASS') modeShort = 'HP';
            else if (modeStr === 'BANDPASS') modeShort = 'BP';

            let mux = '';
            if (routeReg & 1) mux += '1';
            if (routeReg & 2) mux += '2';
            if (routeReg & 4) mux += '3';
            const muxStr = mux === '123' ? 'ALL' : (mux ? `V${mux.split('').join('+')}` : 'BYP');
            const fhzStr = fhz >= 1000 ? `${(fhz / 1000).toFixed(1)}k` : `${fhz}Hz`;
            this.setGuideCell(1, modeShort === 'OFF' ? `OFF · ${muxStr}` : `${modeShort} ${fhzStr} R${resReg} · ${muxStr}`);
        }

        const xKey = ((c0 & 6) >> 1) | ((c1 & 6) << 1) | ((c2 & 6) << 3) | (is3Off ? 64 : 0) | (temp << 7);
        if (this.lastGuideKeys[2] !== xKey) {
            this.lastGuideKeys[2] = xKey;
            let xmod = '';
            for (let v = 0; v < 3; v++) {
                const ctrl = regs[v * 7 + 4];
                if (ctrl & 2) xmod += `${xmod ? ' ' : ''}S${v + 1}`;
                if (ctrl & 4) xmod += `${xmod ? ' ' : ''}R${v + 1}`;
            }
            this.setGuideCell(2, `${xmod || 'XMOD:OFF'} · ${is3Off ? '3OFF:DC' : '3ON'} · ${temp}°C`);
        }

        const rate = Math.min(262143, Math.round(registerWriteRate || 0));
        const bKey = (masterVol4Bit * 1048576) + (this.digiModeType * 262144) + rate;
        if (this.lastGuideKeys[3] !== bKey) {
            this.lastGuideKeys[3] = bKey;
            const rateStr = rate >= 1000 ? `${(rate / 1000).toFixed(1)}k/s` : `${rate}/s`;
            const busTag = this.digiModeType === 2 ? 'DMA DIGI' : (this.digiModeType === 1 ? '$D418 DIGI' : rateStr);
            this.setGuideCell(3, `VOL:${masterVol4Bit} · ${busTag}`);
        }
    }

    getSvg() {
        return `
            <svg class="sid-visualization" viewBox="44 0 412 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="sid-title sid-description">
                <title id="sid-title">MOS 6581 SID Living Silicon Signalfluss</title>
                <desc id="sid-description">Drei 24-Bit-Oszillatoren mit 12-Bit-PWM, Kreuzmodulation und 8-Bit-ADSR-Hüllkurven speisen das Multimode-Filter mit seinen externen Kondensatoren oder den Bypass zum 4-Bit-Master-VCA.</desc>

                <!-- 28 DIP Pins (1-14 Bottom, 28-15 Top) -->
                ${this.generatePins(28, 50, 400, 15, 170, true)}
                
                <!-- Ceramic / NMOS DIP-28 Package Body -->
                <rect class="silicon-chip-body" x="50" y="30" width="400" height="140" rx="4" />
                <path d="M 50 85 A 15 15 0 0 1 50 115 Z" fill="var(--chassis-dark)" />
                <circle cx="63" cy="42" r="3.5" fill="var(--chassis-dark)" />
                <text x="250" y="38" class="silicon-chip-label" data-core-label="die" font-size="6" fill="var(--panel-text)" text-anchor="middle" dominant-baseline="middle">MOS 6581 SOUND INTERFACE DEVICE · 3-VOICE DIE</text>

                <!-- Silicon Die Cavity Window -->
                <rect x="70" y="46" width="360" height="108" rx="2" fill="var(--screen-bg)" stroke="var(--chassis-dark)" stroke-width="2" />

                <!-- =========================================================
                     INTER-VOICE CROSS-MODULATION BUS (SYNC / RING)
                     OSC3 -> OSC1 -> OSC2 -> OSC3
                     ========================================================= -->
                <path class="sid-bus-wire" d="M 79 135 L 74 135 L 74 65 L 79 65" />
                <path class="sid-bus-packet sig-xmod-1" d="M 79 135 L 74 135 L 74 65 L 79 65" />

                <path class="sid-bus-wire" d="M 79 65 L 76 65 L 76 100 L 79 100" />
                <path class="sid-bus-packet sig-xmod-2" d="M 79 65 L 76 65 L 76 100 L 79 100" />

                <path class="sid-bus-wire" d="M 79 100 L 76 100 L 76 135 L 79 135" />
                <path class="sid-bus-packet sig-xmod-3" d="M 79 100 L 76 100 L 76 135 L 79 135" />

                <!-- =========================================================
                     STAGE 1: 3x 24-BIT OSCILLATORS & WAVEFORM SELECTORS
                     ========================================================= -->
                <!-- OSC 1 -->
                <g class="sid-osc1" style="opacity: 0.30;">
                    <rect x="79" y="50" width="68" height="30" rx="1" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="83" y="56" font-size="4.8" fill="var(--text-color)" font-weight="bold" dominant-baseline="middle">V1</text>
                    <text x="113" y="56" class="sid-osc1-hz" font-size="5" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">IDLE</text>
                    <text x="144" y="56" class="sid-wand-1" font-size="4.2" fill="var(--text-color)" text-anchor="end" dominant-baseline="middle" style="opacity:0.15;">W&amp;</text>
                    
                    <rect x="83" y="61" width="40" height="3" fill="var(--chassis-dark)" />
                    <rect class="sid-pw-bar-1" x="83" y="61" width="20" height="3" fill="var(--highlight-color)" />
                    <rect class="sid-sync-1" x="127" y="60" width="7" height="4" fill="var(--chassis-dark)" />
                    <text x="130.5" y="62.5" font-size="3" fill="var(--screen-bg)" text-anchor="middle" dominant-baseline="middle">SY</text>
                    <rect class="sid-ring-1" x="136" y="60" width="7" height="4" fill="var(--chassis-dark)" />
                    <text x="139.5" y="62.5" font-size="3" fill="var(--screen-bg)" text-anchor="middle" dominant-baseline="middle">RM</text>

                    <rect class="w1-t" x="83" y="67" width="4" height="4" fill="var(--chassis-dark)"/><text x="85" y="75" font-size="4" fill="var(--text-color)" text-anchor="middle">T</text>
                    <rect class="w1-s" x="96" y="67" width="4" height="4" fill="var(--chassis-dark)"/><text x="98" y="75" font-size="4" fill="var(--text-color)" text-anchor="middle">S</text>
                    <rect class="w1-p" x="109" y="67" width="4" height="4" fill="var(--chassis-dark)"/><text x="111" y="75" font-size="4" fill="var(--text-color)" text-anchor="middle">P</text>
                    <rect class="w1-n" x="122" y="67" width="4" height="4" fill="var(--chassis-dark)"/><text x="124" y="75" font-size="4" fill="var(--text-color)" text-anchor="middle">N</text>
                </g>

                <!-- OSC 2 -->
                <g class="sid-osc2" style="opacity: 0.30;">
                    <rect x="79" y="85" width="68" height="30" rx="1" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="83" y="91" font-size="4.8" fill="var(--text-color)" font-weight="bold" dominant-baseline="middle">V2</text>
                    <text x="113" y="91" class="sid-osc2-hz" font-size="5" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">IDLE</text>
                    <text x="144" y="91" class="sid-wand-2" font-size="4.2" fill="var(--text-color)" text-anchor="end" dominant-baseline="middle" style="opacity:0.15;">W&amp;</text>
                    
                    <rect x="83" y="96" width="40" height="3" fill="var(--chassis-dark)" />
                    <rect class="sid-pw-bar-2" x="83" y="96" width="20" height="3" fill="var(--highlight-color)" />
                    <rect class="sid-sync-2" x="127" y="95" width="7" height="4" fill="var(--chassis-dark)" />
                    <text x="130.5" y="97.5" font-size="3" fill="var(--screen-bg)" text-anchor="middle" dominant-baseline="middle">SY</text>
                    <rect class="sid-ring-2" x="136" y="95" width="7" height="4" fill="var(--chassis-dark)" />
                    <text x="139.5" y="97.5" font-size="3" fill="var(--screen-bg)" text-anchor="middle" dominant-baseline="middle">RM</text>

                    <rect class="w2-t" x="83" y="102" width="4" height="4" fill="var(--chassis-dark)"/><text x="85" y="110" font-size="4" fill="var(--text-color)" text-anchor="middle">T</text>
                    <rect class="w2-s" x="96" y="102" width="4" height="4" fill="var(--chassis-dark)"/><text x="98" y="110" font-size="4" fill="var(--text-color)" text-anchor="middle">S</text>
                    <rect class="w2-p" x="109" y="102" width="4" height="4" fill="var(--chassis-dark)"/><text x="111" y="110" font-size="4" fill="var(--text-color)" text-anchor="middle">P</text>
                    <rect class="w2-n" x="122" y="102" width="4" height="4" fill="var(--chassis-dark)"/><text x="124" y="110" font-size="4" fill="var(--text-color)" text-anchor="middle">N</text>
                </g>

                <!-- OSC 3 -->
                <g class="sid-osc3" style="opacity: 0.30;">
                    <rect x="79" y="120" width="68" height="30" rx="1" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="83" y="126" font-size="4.8" fill="var(--text-color)" font-weight="bold" dominant-baseline="middle">V3</text>
                    <text x="113" y="126" class="sid-osc3-hz" font-size="5" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">IDLE</text>
                    <text x="144" y="126" class="sid-wand-3" font-size="4.2" fill="var(--text-color)" text-anchor="end" dominant-baseline="middle" style="opacity:0.15;">W&amp;</text>
                    
                    <rect x="83" y="131" width="40" height="3" fill="var(--chassis-dark)" />
                    <rect class="sid-pw-bar-3" x="83" y="131" width="20" height="3" fill="var(--highlight-color)" />
                    <rect class="sid-sync-3" x="127" y="130" width="7" height="4" fill="var(--chassis-dark)" />
                    <text x="130.5" y="132.5" font-size="3" fill="var(--screen-bg)" text-anchor="middle" dominant-baseline="middle">SY</text>
                    <rect class="sid-ring-3" x="136" y="130" width="7" height="4" fill="var(--chassis-dark)" />
                    <text x="139.5" y="132.5" font-size="3" fill="var(--screen-bg)" text-anchor="middle" dominant-baseline="middle">RM</text>

                    <rect class="w3-t" x="83" y="137" width="4" height="4" fill="var(--chassis-dark)"/><text x="85" y="145" font-size="4" fill="var(--text-color)" text-anchor="middle">T</text>
                    <rect class="w3-s" x="96" y="137" width="4" height="4" fill="var(--chassis-dark)"/><text x="98" y="145" font-size="4" fill="var(--text-color)" text-anchor="middle">S</text>
                    <rect class="w3-p" x="109" y="137" width="4" height="4" fill="var(--chassis-dark)"/><text x="111" y="145" font-size="4" fill="var(--text-color)" text-anchor="middle">P</text>
                    <rect class="w3-n" x="122" y="137" width="4" height="4" fill="var(--chassis-dark)"/><text x="124" y="145" font-size="4" fill="var(--text-color)" text-anchor="middle">N</text>
                </g>

                <!-- =========================================================
                     STAGE 2: 3x 8-BIT ADSR ENVELOPE GENERATORS + LIVE TRACER
                     ========================================================= -->
                <!-- ADSR 1 -->
                <g class="sid-env1" style="opacity: 0.30;">
                    <rect x="152" y="50" width="52" height="30" rx="1" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="156" y="56" font-size="4.4" fill="var(--text-color)" dominant-baseline="middle">ENV1</text>
                    <text x="184" y="56" class="sid-adsr-st-1" font-size="4.4" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">IDLE</text>
                    <circle class="sid-gate-1" cx="199" cy="55.5" r="2" fill="var(--chassis-dark)" />
                    <path class="sid-adsr-path-1" d="M 156 74 L 164 60 L 174 66 L 190 66 L 200 74" fill="none" stroke="var(--text-color)" stroke-width="1.1" />
                    <circle class="sid-adsr-dot-1" cx="156" cy="74" r="2.2" fill="var(--chassis-dark)" />
                </g>

                <!-- ADSR 2 -->
                <g class="sid-env2" style="opacity: 0.30;">
                    <rect x="152" y="85" width="52" height="30" rx="1" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="156" y="91" font-size="4.4" fill="var(--text-color)" dominant-baseline="middle">ENV2</text>
                    <text x="184" y="91" class="sid-adsr-st-2" font-size="4.4" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">IDLE</text>
                    <circle class="sid-gate-2" cx="199" cy="90.5" r="2" fill="var(--chassis-dark)" />
                    <path class="sid-adsr-path-2" d="M 156 109 L 164 95 L 174 101 L 190 101 L 200 109" fill="none" stroke="var(--text-color)" stroke-width="1.1" />
                    <circle class="sid-adsr-dot-2" cx="156" cy="109" r="2.2" fill="var(--chassis-dark)" />
                </g>

                <!-- ADSR 3 -->
                <g class="sid-env3" style="opacity: 0.30;">
                    <rect x="152" y="120" width="52" height="30" rx="1" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="156" y="126" font-size="4.4" fill="var(--text-color)" dominant-baseline="middle">ENV3</text>
                    <text x="184" y="126" class="sid-adsr-st-3" font-size="4.4" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">IDLE</text>
                    <circle class="sid-gate-3" cx="199" cy="125.5" r="2" fill="var(--chassis-dark)" />
                    <path class="sid-adsr-path-3" d="M 156 144 L 164 130 L 174 136 L 190 136 L 200 144" fill="none" stroke="var(--text-color)" stroke-width="1.1" />
                    <circle class="sid-adsr-dot-3" cx="156" cy="144" r="2.2" fill="var(--chassis-dark)" />
                </g>

                <!-- =========================================================
                     STAGE 3: MULTIMODE VCF
                     ========================================================= -->
                <g class="sid-filt-block" style="opacity: 0.30;">
                    <rect x="238" y="50" width="102" height="100" rx="2" fill="none" stroke="var(--text-color)" stroke-width="1.5" />
                    <text x="289" y="57" font-size="5" fill="var(--text-color)" font-weight="bold" text-anchor="middle" dominant-baseline="middle">ZDF MULTIMODE VCF</text>
                    
                    <text x="243" y="66" class="sid-filt-cut" font-size="4.8" fill="var(--highlight-color)" dominant-baseline="middle">FC:30Hz</text>
                    <text x="335" y="66" class="sid-filt-mode" font-size="4.4" fill="var(--text-color)" text-anchor="end" dominant-baseline="middle">OFF</text>

                    <!-- Live Filter Frequency Response Graph Window -->
                    <rect x="243" y="72" width="92" height="35" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <line class="sid-vcf-cut-line" x1="255" y1="73" x2="255" y2="106" stroke="var(--text-color)" stroke-width="0.6" stroke-dasharray="1,1" />
                    <path class="sid-vcf-curve" d="M 244 103 L 332 103" fill="none" stroke="var(--highlight-color)" stroke-width="1.4" />

                    <!-- Resonance Bar -->
                    <text x="243" y="114" font-size="4.6" fill="var(--text-color)" dominant-baseline="middle">RES</text>
                    <rect x="260" y="111.5" width="52" height="4" fill="none" stroke="var(--text-color)" stroke-width="0.8" />
                    <rect class="sid-filt-res-bar" x="260" y="111.5" width="0" height="4" fill="var(--highlight-color)" />
                    <text x="335" y="114" font-size="4.2" fill="var(--text-color)" text-anchor="end" dominant-baseline="middle" data-core-label="filterTech">NMOS</text>

                    <!-- Filter Mode LEDs (LP / BP / HP) -->
                    <circle class="sid-lp-led" cx="255" cy="125" r="3" fill="var(--chassis-dark)" />
                    <text x="255" y="133" font-size="4.4" fill="var(--text-color)" text-anchor="middle">LP</text>
                    
                    <circle class="sid-bp-led" cx="289" cy="125" r="3" fill="var(--chassis-dark)" />
                    <text x="289" y="133" font-size="4.4" fill="var(--text-color)" text-anchor="middle">BP</text>

                    <circle class="sid-hp-led" cx="323" cy="125" r="3" fill="var(--chassis-dark)" />
                    <text x="323" y="133" font-size="4.4" fill="var(--text-color)" text-anchor="middle">HP</text>

                    <!-- Filter Voice Routing Indicators ($D417) -->
                    <text x="244" y="143" font-size="4.1" fill="var(--text-color)" dominant-baseline="middle">MUX:</text>
                    <rect class="sid-rt-1" x="264" y="140" width="5" height="5" fill="var(--chassis-dark)" /><text x="273" y="143" font-size="4.1" fill="var(--text-color)" dominant-baseline="middle">V1</text>
                    <rect class="sid-rt-2" x="286" y="140" width="5" height="5" fill="var(--chassis-dark)" /><text x="295" y="143" font-size="4.1" fill="var(--text-color)" dominant-baseline="middle">V2</text>
                    <rect class="sid-rt-3" x="308" y="140" width="5" height="5" fill="var(--chassis-dark)" /><text x="317" y="143" font-size="4.1" fill="var(--text-color)" dominant-baseline="middle">V3</text>
                </g>

                <!-- =========================================================
                     STAGE 4: MASTER VCA, $D418 DIGI ENGINE & DIE SENSOR
                     ========================================================= -->
                <g class="sid-vca" style="opacity: 0.90;">
                    <rect x="352" y="50" width="70" height="100" rx="2" fill="none" stroke="var(--text-color)" stroke-width="1.5" />
                    <text x="387" y="57" font-size="5" fill="var(--text-color)" font-weight="bold" text-anchor="middle" dominant-baseline="middle">MASTER VCA</text>
                    
                    <text x="387" y="67" class="sid-vca-vol" font-size="4.6" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">VOL:15 ($F)</text>
                    <rect x="359" y="72" width="56" height="4" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <rect class="sid-vca-vol-bar" x="359" y="72" width="56" height="4" fill="var(--highlight-color)" />

                    <!-- $D418 Digidrum / PlaySID DMA Detector Box -->
                    <g class="sid-digi-box" style="opacity: 0.30;">
                        <rect x="357" y="82" width="60" height="28" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="1" />
                        <text x="387" y="91" class="sid-digi-status" font-size="4.4" fill="var(--highlight-color)" font-weight="bold" text-anchor="middle" dominant-baseline="middle">4-BIT DAC</text>
                        <text x="387" y="101" class="sid-digi-sub" font-size="3.6" fill="var(--text-color)" text-anchor="middle" dominant-baseline="middle">MULTIPLIER</text>
                    </g>

                    <!-- Thermal Sensor & R3 Mixer DC Bias -->
                    <text x="387" y="121" class="sid-die-temp" font-size="4.8" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">SIM:55°C</text>
                    <text x="387" y="132" font-size="4.2" fill="var(--text-color)" text-anchor="middle" dominant-baseline="middle" data-core-label="output">6581 R3 OUT</text>
                    <text x="387" y="142" font-size="4.1" fill="var(--text-color)" text-anchor="middle" dominant-baseline="middle" data-core-label="outputNote">AC COUPLED</text>
                </g>

                <!-- =========================================================
                     SIGNAL BUS: FILTER MULTIPLEXER, BYPASS & 3OFF GATE
                     ========================================================= -->
                <!-- Paths to Filter -->
                <path class="sid-bus-wire" d="M 204 65 L 238 65" />
                <path class="sid-bus-packet sig-osc1-filt" d="M 204 65 L 238 65" />

                <path class="sid-bus-wire" d="M 204 100 L 238 100" />
                <path class="sid-bus-packet sig-osc2-filt" d="M 204 100 L 238 100" />

                <path class="sid-bus-wire" d="M 204 135 L 238 135" />
                <path class="sid-bus-packet sig-osc3-filt" d="M 204 135 L 238 135" />

                <!-- Paths bypassing the Filter (Direct to Master VCA) -->
                <path class="sid-bus-wire" d="M 204 56 L 216 56 L 216 48 L 368 48 L 368 50" />
                <path class="sid-bus-packet sig-osc1-byp" d="M 204 56 L 216 56 L 216 48 L 368 48 L 368 50" />

                <path class="sid-bus-wire" d="M 204 91 L 212 91 L 212 48 L 368 48 L 368 50" />
                <path class="sid-bus-packet sig-osc2-byp" d="M 204 91 L 212 91 L 212 48 L 368 48 L 368 50" />

                <path class="sid-bus-wire" d="M 204 144 L 216 144 L 216 152 L 368 152 L 368 150" />
                <path class="sid-bus-packet sig-osc3-byp" d="M 204 144 L 216 144 L 216 152 L 368 152 L 368 150" />

                <!-- Schematic-Accurate 3OFF Gate Badge on Voice 3 Unfiltered Bypass -->
                <g class="sid-3off-box" style="opacity: 0.35;">
                    <rect x="206" y="145" width="30" height="8" rx="1" fill="var(--screen-bg)" stroke="var(--text-color)" stroke-width="0.8" />
                    <text x="221" y="149.5" class="sid-3off-text" font-size="3.4" fill="var(--highlight-color)" text-anchor="middle" dominant-baseline="middle">3ON</text>
                </g>

                <!-- VCF Output to Master VCA -->
                <path class="sid-bus-wire" d="M 340 100 L 352 100" />
                <path class="sid-bus-packet sig-vcf-out" d="M 340 100 L 352 100" />
                
                <!-- Master VCA Output to Pin 27 (Routed cleanly inside package leadframe) -->
                <path class="sid-bus-wire" d="M 422 100 L 434 100 L 434 43 L 93 43 L 93 30" />
                <path class="sid-bus-packet sig-master-out" d="M 422 100 L 434 100 L 434 43 L 93 43 L 93 30" />

                <!-- VCF Integrators to External Polystyrene Filter Capacitors (Pins 1-4) -->
                <path class="sid-bus-wire" d="M 255 150 L 255 160 L 64 160 L 64 170" />
                <path class="sid-bus-packet sig-cap-1" d="M 255 150 L 255 160 L 64 160 L 64 170" />

                <path class="sid-bus-wire" d="M 275 150 L 275 163 L 93 163 L 93 170" />
                <path class="sid-bus-packet sig-cap-2" d="M 275 150 L 275 163 L 93 163 L 93 170" />

                <path class="sid-bus-wire" d="M 295 150 L 295 163 L 121 163 L 121 170" />
                <path class="sid-bus-packet sig-cap-3" d="M 295 150 L 295 163 L 121 163 L 121 170" />

                <path class="sid-bus-wire" d="M 315 150 L 315 160 L 150 160 L 150 170" />
                <path class="sid-bus-packet sig-cap-4" d="M 315 150 L 315 160 L 150 160 L 150 170" />
            </svg>
        `;
    }
}