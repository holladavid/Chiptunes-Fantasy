// === js/ui/silicon/sid-meter.js ===
// Demoscene-style SID activity instrument. Voice bars show envelope level,
// never loudness or processor load. The history shows register writes/second
// on a fixed logarithmic scale. All per-frame storage is preallocated.

const SID_ENV_STATE_LABELS = ['ATK', 'DEC', 'REL', 'IDLE', 'SUS'];
const IDLE_STATE = 3;
const SUSTAIN_STATE = 4; // der Chip kennt nur Decay/Sustain; am Sustain-Pegel steht die Hüllkurve
const SID_METER_VOICES = 3;
const SID_METER_SEGMENTS = 16;
const SID_BUS_HISTORY = 48;

export function sidBusMeterLevel(writesPerSecond) {
    if (!(writesPerSecond > 0)) return 0;
    return Math.min(1, Math.log10(writesPerSecond + 1) / 5);
}

export class SidMeter {
    constructor() {
        this.voiceLevels = new Uint8Array(SID_METER_VOICES);
        this.voicePeaks = new Float32Array(SID_METER_VOICES);
        this.voicePeakY = new Int16Array(SID_METER_VOICES);
        this.voicePeakY.fill(-1);
        this.voicePeakHold = new Float32Array(SID_METER_VOICES);
        this.voiceSegments = new Array(SID_METER_VOICES);
        this.voicePeaksSvg = new Array(SID_METER_VOICES);
        this.voiceGates = new Array(SID_METER_VOICES);
        this.voiceStates = new Array(SID_METER_VOICES);
        this.lastGateMask = -1;
        this.lastStateMask = -1;
        this.busHistory = new Float32Array(SID_BUS_HISTORY);
        this.busBarHeights = new Int8Array(SID_BUS_HISTORY);
        this.busBarHeights.fill(-1);
        this.busHistoryBars = null;
        this.busHistoryHead = 0;
        this.busHistoryAccumulator = 0;
        this.textAccumulator = 0;
        this.smoothedBusRate = 0;
        this.lastBusText = '';
        this.lastDigiActive = false;
        this.digiHoldTimer = 0;
        this.busText = null;
        this.digiLed = null;
    }

    getHTML() {
        let voices = '';
        for (let v = 0; v < SID_METER_VOICES; v++) {
            const cx = 38 + v * 52; // 38, 90, 142 -> perfekt zentriert in 0..180
            let segments = '';
            for (let s = 0; s < SID_METER_SEGMENTS; s++) {
                const zoneClass = s >= 14 ? 'sid-seg-peak' : (s >= 10 ? 'sid-seg-mid' : 'sid-seg-low');
                segments += `<rect class="sid-meter-segment ${zoneClass}" x="${cx - 12}" y="${94 - s * 4}" width="24" height="2.8" />`;
            }
            voices += `
                <g class="sid-meter-voice sid-meter-voice-${v}">
                    <rect class="sid-meter-bay" x="${cx - 18}" y="25" width="36" height="75" rx="1.5" />
                    <rect class="sid-meter-gate" x="${cx - 12}" y="28" width="24" height="3" rx="0.5" />
                    ${segments}
                    <line class="sid-meter-peak" x1="${cx - 13}" x2="${cx + 13}" y1="98" y2="98" />
                    <text class="sid-meter-voice-label" x="${cx}" y="108" text-anchor="middle">V${v + 1}</text>
                    <text class="sid-meter-state" x="${cx}" y="116" text-anchor="middle">IDLE</text>
                </g>`;
        }

        let history = '';
        for (let i = 0; i < SID_BUS_HISTORY; i++) {
            const bx = (11 + i * 3.3).toFixed(2);
            const headClass = i === SID_BUS_HISTORY - 1 ? ' is-head' : '';
            history += `<rect class="sid-bus-history-bar${headClass}" x="${bx}" y="148" width="2.3" height="0" />`;
        }

        return `
            <aside class="sid-activity" aria-label="SID voice envelope and register bus activity">
                <svg viewBox="0 0 180 154" role="img" aria-label="Three envelope meters and logarithmic SID register write history">
                    <defs>
                        <filter id="sid-meter-glow" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse" x="0" y="0" width="180" height="154">
                            <feGaussianBlur in="SourceGraphic" stdDeviation="1.8" result="blur" />
                            <feMerge>
                                <feMergeNode in="blur" />
                                <feMergeNode in="blur" />
                                <feMergeNode in="SourceGraphic" />
                            </feMerge>
                        </filter>
                    </defs>
                    <rect class="sid-meter-frame" x="1.5" y="1.5" width="177" height="151" rx="3" />
                    <text class="sid-meter-title" x="9" y="12">SID ACTIVITY</text>
                    <text class="sid-meter-caption" x="9" y="19">ENVELOPE / GATE</text>
                    <rect class="sid-meter-digi" x="141" y="6" width="30" height="9" rx="1" />
                    <text class="sid-meter-digi-label" x="156" y="12.5" text-anchor="middle">D418</text>
                    <line class="sid-meter-divider" x1="9" y1="22" x2="171" y2="22" />

                    <!-- Dezente Skalen-Ticks (100% / 50% / 0%) -->
                    <line class="sid-meter-scale-tick" x1="12" y1="34" x2="16" y2="34" />
                    <line class="sid-meter-scale-tick" x1="12" y1="66" x2="16" y2="66" />
                    <line class="sid-meter-scale-tick" x1="12" y1="97" x2="16" y2="97" />
                    <line class="sid-meter-scale-tick" x1="63" y1="34" x2="65" y2="34" />
                    <line class="sid-meter-scale-tick" x1="63" y1="66" x2="65" y2="66" />
                    <line class="sid-meter-scale-tick" x1="63" y1="97" x2="65" y2="97" />
                    <line class="sid-meter-scale-tick" x1="115" y1="34" x2="117" y2="34" />
                    <line class="sid-meter-scale-tick" x1="115" y1="66" x2="117" y2="66" />
                    <line class="sid-meter-scale-tick" x1="115" y1="97" x2="117" y2="97" />
                    <line class="sid-meter-scale-tick" x1="164" y1="34" x2="168" y2="34" />
                    <line class="sid-meter-scale-tick" x1="164" y1="66" x2="168" y2="66" />
                    <line class="sid-meter-scale-tick" x1="164" y1="97" x2="168" y2="97" />

                    ${voices}

                    <line class="sid-meter-divider" x1="9" y1="120" x2="171" y2="120" />
                    <text class="sid-meter-caption" x="9" y="128">REG WR/S · LOG</text>
                    <text class="sid-meter-bus-value" x="171" y="128" text-anchor="end">0</text>
                    <rect class="sid-bus-history-frame" x="9" y="131" width="162" height="18" rx="1" />
                    <line class="sid-bus-history-grid" x1="10" y1="140" x2="170" y2="140" />
                    ${history}
                </svg>
            </aside>`;
    }

    cacheDOM(container) {
        for (let v = 0; v < SID_METER_VOICES; v++) {
            const group = container.querySelector(`.sid-meter-voice-${v}`);
            this.voiceSegments[v] = group.querySelectorAll('.sid-meter-segment');
            this.voicePeaksSvg[v] = group.querySelector('.sid-meter-peak');
            this.voiceGates[v] = group.querySelector('.sid-meter-gate');
            this.voiceStates[v] = group.querySelector('.sid-meter-state');
        }
        this.busHistoryBars = container.querySelectorAll('.sid-bus-history-bar');
        this.busText = container.querySelector('.sid-meter-bus-value');
        this.digiLed = container.querySelector('.sid-meter-digi');
        this.lastGateMask = -1;
        this.lastStateMask = -1;
        this.lastBusText = '';
        this.lastDigiActive = false;
        this.digiHoldTimer = 0;
        this.voicePeakY.fill(-1);
        this.busBarHeights.fill(-1);
    }

    update(vols, regs, writesPerSecond, dt) {
        let gateMask = 0;
        let stateMask = 0;
        for (let v = 0; v < SID_METER_VOICES; v++) {
            const envelope = Math.max(0, Math.min(1, vols[v] || 0));
            const level = Math.round(envelope * SID_METER_SEGMENTS);
            if (this.voiceLevels[v] !== level) {
                this.voiceLevels[v] = level;
                const segments = this.voiceSegments[v];
                for (let s = 0; s < SID_METER_SEGMENTS; s++) {
                    segments[s].classList.toggle('is-active', s < level);
                }
            }

            if (envelope >= this.voicePeaks[v]) {
                this.voicePeaks[v] = envelope;
                this.voicePeakHold[v] = 0.25;
            } else if (this.voicePeakHold[v] > 0) {
                this.voicePeakHold[v] = Math.max(0, this.voicePeakHold[v] - dt);
            } else {
                this.voicePeaks[v] = Math.max(envelope, this.voicePeaks[v] - dt * 1.8);
            }

            const peakY = 98 - Math.round(this.voicePeaks[v] * 64);
            if (this.voicePeakY[v] !== peakY) {
                this.voicePeakY[v] = peakY;
                this.voicePeaksSvg[v].setAttribute('y1', peakY);
                this.voicePeaksSvg[v].setAttribute('y2', peakY);
            }

            const gate = (regs[v * 7 + 4] & 1) !== 0;
            if (gate) gateMask |= (1 << v);
            const sustain = (regs[v * 7 + 6] >> 4) / 15;
            let state = gate ? regs[30 + v] & 3 : 2;
            if (!gate && envelope < 0.005) state = IDLE_STATE;
            else if (state === 1 && envelope <= sustain + 0.015) state = SUSTAIN_STATE;
            stateMask |= state << (v * 3);
        }

        if (this.lastGateMask !== gateMask) {
            this.lastGateMask = gateMask;
            for (let v = 0; v < SID_METER_VOICES; v++) {
                const active = (gateMask & (1 << v)) !== 0;
                this.voiceGates[v].classList.toggle('is-active', active);
                if (active) {
                    this.voiceGates[v].setAttribute('filter', 'url(#sid-meter-glow)');
                } else {
                    this.voiceGates[v].removeAttribute('filter');
                }
            }
        }

        if (this.lastStateMask !== stateMask) {
            this.lastStateMask = stateMask;
            for (let v = 0; v < SID_METER_VOICES; v++) {
                const state = (stateMask >>> (v * 3)) & 7;
                const label = SID_ENV_STATE_LABELS[state];
                if (this.voiceStates[v].textContent !== label) this.voiceStates[v].textContent = label;
                this.voiceStates[v].classList.toggle('is-active', state !== IDLE_STATE);
            }
        }

        const blend = Math.min(1, dt * 12);
        this.smoothedBusRate += ((writesPerSecond || 0) - this.smoothedBusRate) * blend;
        this.textAccumulator += dt;
        if (this.textAccumulator >= 0.1) {
            this.textAccumulator = 0;
            const text = String(Math.round(this.smoothedBusRate));
            if (text !== this.lastBusText) {
                this.lastBusText = text;
                this.busText.textContent = text;
            }
        }

        if ((regs[25] || 0) > 2 || (regs[26] || 0) !== 0) {
            this.digiHoldTimer = 0.18;
        } else if (this.digiHoldTimer > 0) {
            this.digiHoldTimer = Math.max(0, this.digiHoldTimer - dt);
        }

        const digiActive = this.digiHoldTimer > 0;
        if (digiActive !== this.lastDigiActive) {
            this.lastDigiActive = digiActive;
            this.digiLed.classList.toggle('is-active', digiActive);
            if (digiActive) {
                this.digiLed.setAttribute('filter', 'url(#sid-meter-glow)');
            } else {
                this.digiLed.removeAttribute('filter');
            }
        }

        this.busHistoryAccumulator += dt;
        if (this.busHistoryAccumulator >= 0.05) {
            this.busHistoryAccumulator %= 0.05;
            this.busHistory[this.busHistoryHead] = sidBusMeterLevel(this.smoothedBusRate);
            this.busHistoryHead = (this.busHistoryHead + 1) % SID_BUS_HISTORY;
            for (let i = 0; i < SID_BUS_HISTORY; i++) {
                const level = this.busHistory[(this.busHistoryHead + i) % SID_BUS_HISTORY];
                const height = Math.round(level * 15);
                if (this.busBarHeights[i] === height) continue;
                this.busBarHeights[i] = height;
                this.busHistoryBars[i].setAttribute('y', 148 - height);
                this.busHistoryBars[i].setAttribute('height', height);
            }
        }
    }
}