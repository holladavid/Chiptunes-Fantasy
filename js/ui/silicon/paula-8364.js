// === js/ui/silicon/paula-8364.js ===
// =========================================================
// MOS 8364 (PAULA) & AMIGA 500 BOARD LIVING SILICON VISUALIZER
// - 4x Agnus/Paula DMA Channels with Live 6-Bit Volume Bars & Register Readout
// - Dual 8x6-Bit Multiplying DACs with scopes of their measured output (PAULA_DETAIL.SCOPE_*)
// - On-Die DMA/Clock Control Core (3.55MHz PAL CCK Pin 28, DMAL Pin 12, DMACON D0-D3)
// - Authentic Audio Pins: Pin 31 (AUDA Left) & Pin 30 (AUDB Right)
// - Linear A500 Approximation: 4.421kHz Static RC + 3.5% Bleed + 3.09kHz LED Filters
// =========================================================

import { PAULA_DETAIL, PAULA_SCOPE_POINTS } from '../../audio/chip-details.js';
import { BaseChip } from './base-chip.js';
import { buildScopePath } from './scope-trace.js';

const CHANNELS = [
    { index: 0, output: 'L' },
    { index: 3, output: 'L' },
    { index: 1, output: 'R' },
    { index: 2, output: 'R' }
];

const CURVE_L_ON = 'M 708 122 L 735 122 Q 744 122 750 132 L 764 143';
const CURVE_L_OFF = 'M 708 122 L 756 122 Q 761 122 764 128';
const CURVE_R_ON = 'M 708 176 L 735 176 Q 744 176 750 186 L 764 197';
const CURVE_R_OFF = 'M 708 176 L 756 176 Q 761 176 764 182';
const SCOPE_X = 260;
const SCOPE_MID_LEFT = 105;
const SCOPE_MID_RIGHT = 182;
const SCOPE_UNIT = 8; // ein Kanal mit voller Lautstärke; zwei füllen das Fenster
const SCOPE_LIMIT = 15;
const STEADY_CLOCK_GLOW = 0.6; // 3,55 MHz sind kein Blinken; ein Puls sähe aus wie ein Takt der Musik
const LED_FILTER_NOT_MODELED = 2;
const FILTER_OP_ON = Array.from({ length: 16 }, (_, q) => (0.45 + (q / 15) * 0.55).toFixed(2));
const FILTER_OP_OFF = Array.from({ length: 16 }, (_, q) => (0.30 + (q / 15) * 0.40).toFixed(2));

export class Paula8364 extends BaseChip {
    constructor(container) {
        super(container);
        this.levels = new Float32Array(4);
        this.lastFilterState = -99;
        this.lastOverrideState = -99;
        this.lastDmaMask = -1;
        this.lastVolWidths = new Int16Array([-1, -1, -1, -1]);
        this.lastStateKeys = new Int32Array([-1, -1, -1, -1]);
        this.lastChannelLc = new Int32Array([-1, -1, -1, -1]);
        this.lastChannelLen = new Int32Array([-1, -1, -1, -1]);
        this.lastChannelPer = new Int32Array([-1, -1, -1, -1]);
        this.lastFiltBarL = -1;
        this.lastFiltBarR = -1;
        this.lastFifoCount = -1;
        this.lastDiagChannels = '';
        this.lastDiagFilter = '';
        this.lastGuideKeys = [-1, -1, -1, -1];
    }

    get measuredLevels() { return 4; }

    generatePaulaPins() {
        const pinsPerSide = 24;
        const startX = 35;
        const width = 450;
        const spacing = width / pinsPerSide;
        const pinWidth = 8;
        let pins = '';

        for (let i = 0; i < pinsPerSide; i++) {
            const x = startX + i * spacing + (spacing - pinWidth) / 2;
            const topPin = 48 - i;
            const bottomPin = i + 1;
            const isAudioPin = topPin === 30 || topPin === 31;
            pins += `<rect class="silicon-pin pin-paula-${topPin}" x="${x}" y="8" width="${pinWidth}" height="19" rx="1" />`;
            pins += `<rect class="silicon-pin pin-paula-${bottomPin}" x="${x}" y="225" width="${pinWidth}" height="19" rx="1" />`;
            pins += `<text class="paula-pin-number${isAudioPin ? ' paula-audio-pin' : ''}" x="${x + pinWidth / 2}" y="33" text-anchor="middle">${topPin}</text>`;
            pins += `<text class="paula-pin-number" x="${x + pinWidth / 2}" y="222" text-anchor="middle">${bottomPin}</text>`;
        }

        return pins;
    }

    cacheDOM() {
        const q = (sel) => this.container.querySelector(sel);
        this.cache = {
            diagVals: this.container.querySelectorAll('.silicon-diagnostics .d-val'),
            diagLbls: this.container.querySelectorAll('.silicon-diagnostics .d-lbl'),

            channels: CHANNELS.map(({ index }) => q(`.paula-channel-${index}`)),
            states: CHANNELS.map(({ index }) => q(`.paula-channel-state-${index}`)),
            registers: CHANNELS.map(({ index }) => q(`.paula-channel-registers-${index}`)),
            volBars: CHANNELS.map(({ index }) => q(`.paula-vol-bar-${index}`)),
            volTexts: CHANNELS.map(({ index }) => q(`.paula-vol-txt-${index}`)),
            paths: CHANNELS.map(({ index }) => q(`.sig-path-${index}`)),
            dmaLeds: [q('.paula-dmacon-0'), q('.paula-dmacon-1'), q('.paula-dmacon-2'), q('.paula-dmacon-3')],
            dmaLedTexts: [q('.paula-dmacon-txt-0'), q('.paula-dmacon-txt-1'), q('.paula-dmacon-txt-2'), q('.paula-dmacon-txt-3')],

            mixL: q('.paula-mix-l'),
            mixR: q('.paula-mix-r'),
            zohPathL: q('.paula-zoh-wave-l'),
            zohPathR: q('.paula-zoh-wave-r'),
            coreBlock: q('.paula-core-ctrl'),
            fifoStatus: q('.paula-fifo-status'),

            sigDacL: q('.sig-dac-l'),
            sigDacR: q('.sig-dac-r'),
            sigRcaL: q('.sig-rca-l'),
            sigRcaR: q('.sig-rca-r'),

            rcStage: q('.paula-rc-stage'),
            filtL: q('.paula-filt-l'),
            filtR: q('.paula-filt-r'),
            filtCurveL: q('.paula-filt-curve-l'),
            filtCurveR: q('.paula-filt-curve-r'),
            filtBarL: q('.paula-filt-bar-l'),
            filtBarR: q('.paula-filt-bar-r'),
            filterStatus: q('.paula-filter-status'),

            // Authentic MOS 8364 DIP-48 Audio, Clock & DMAL Pins
            pinOutL: q('.pin-paula-31'),
            pinOutR: q('.pin-paula-30'),
            pinClk: q('.pin-paula-28'),
            pinDmaL: q('.pin-paula-12')
        };

        this.lastFilterState = -99;
        this.lastOverrideState = -99;
        this.lastDmaMask = -1;
        this.lastVolWidths.fill(-1);
        this.lastStateKeys.fill(-1);
        this.lastChannelLc.fill(-1);
        this.lastChannelLen.fill(-1);
        this.lastChannelPer.fill(-1);
        this.lastFiltBarL = -1;
        this.lastFiltBarR = -1;
        this.lastFifoCount = -1;
        this.lastDiagChannels = '';
        this.lastDiagFilter = '';
        this.lastGuideKeys.fill(-1);

        if (this.cache.diagLbls && this.cache.diagLbls.length >= 4) {
            this.cache.diagLbls[0].textContent = 'PAL CLK';
            this.cache.diagLbls[1].textContent = 'DMACON';
            this.cache.diagLbls[2].textContent = 'DAC SCOPE';
            this.cache.diagLbls[3].textContent = 'LED FILT';
        }
        if (this.cache.diagVals && this.cache.diagVals.length >= 1) {
            this.cache.diagVals[0].textContent = '3.55 MHz';
        }
    }

    // Leise Stellen werden angehoben, bleiben aber kleiner als laute.
    drawScope(path, details, offset, yMid) {
        let peak = 0;
        for (let i = 0; i < PAULA_SCOPE_POINTS; i++) peak = Math.max(peak, Math.abs(details[offset + i]));
        const gain = SCOPE_UNIT / Math.sqrt(Math.max(peak / 2, 0.05));
        path?.setAttribute('d', buildScopePath(details, offset, PAULA_SCOPE_POINTS, SCOPE_X, 1, value =>
            yMid - Math.max(-SCOPE_LIMIT, Math.min(SCOPE_LIMIT, Math.round(value * gain * 2) / 2))));
    }

    updateFilterStage(filter, level, filterOn) {
        if (!filter) return;
        const quant = Math.round(level * 15);
        const filterKey = (filterOn ? 32 : 0) | quant;
        if (filter._filtKey === filterKey) return;
        filter._filtKey = filterKey;

        filter.style.opacity = filterOn ? FILTER_OP_ON[quant] : FILTER_OP_OFF[quant];
        const normLvl = quant / 15;
        this.updateStageGlow(filter, filterOn && normLvl > 0.1 ? normLvl : 0);
    }

    update(vols, regs, t, registerWriteRate, details) {
        // Der Balken zeigt das Lautstärkeregister, alles Leuchtende den gemessenen DAC-Ausgang.
        for (let channel = 0; channel < 4; channel++) this.levels[channel] = details[PAULA_DETAIL.LEVEL + channel];
        const dmaMask = regs[31] & 0x0F;
        let activeChannelCount = 0;

        for (let i = 0; i < CHANNELS.length; i++) {
            const { index } = CHANNELS[i];
            const offset = index * 7;
            const lc = details[PAULA_DETAIL.ADDRESS + index];
            const length = ((regs[offset + 2] || 0) << 8) | (regs[offset + 3] || 0);
            const period = ((regs[offset + 4] || 0) << 8) | (regs[offset + 5] || 0);
            const volume = Math.min(64, regs[offset + 6] || 0);
            const level = this.levels[index];

            const dmaActive = (dmaMask & (1 << index)) !== 0;
            if (dmaActive) activeChannelCount++;

            const stateKey = (dmaActive ? 0x10000 : 0) | (period & 0xFFFF);
            if (this.lastStateKeys[i] !== stateKey) {
                this.lastStateKeys[i] = stateKey;
                const stateEl = this.cache.states[i];
                if (stateEl) {
                    const hz = (dmaActive && period > 0) ? Math.round(3546895 / period) : 0;
                    stateEl.textContent = hz > 0 ? `DMA · ${hz}Hz` : 'DMA OFF';
                }
            }

            if (this.lastChannelLc[i] !== lc || this.lastChannelLen[i] !== length || this.lastChannelPer[i] !== period) {
                this.lastChannelLc[i] = lc;
                this.lastChannelLen[i] = length;
                this.lastChannelPer[i] = period;
                const regEl = this.cache.registers[i];
                if (regEl) {
                    const address = lc > 0 ? `$${lc.toString(16).padStart(6, '0').toUpperCase()}` : 'n/a';
                    regEl.textContent = `LC:${address} LEN:${length} PER:${period}`;
                }
            }

            const barW = Math.round((volume / 64.0) * 130);
            if (this.lastVolWidths[i] !== barW) {
                this.lastVolWidths[i] = barW;
                if (this.cache.volBars[i]) this.cache.volBars[i].setAttribute('width', barW);
                if (this.cache.volTexts[i]) this.cache.volTexts[i].textContent = `V:${volume.toString().padStart(2, '0')}`;
            }

            this.setBlockOpacity(this.cache.channels[i], 0.35, dmaActive ? Math.max(level, 0.35) : 0);
            this.updateBusFlow(this.cache.paths[i], level);
        }

        if (this.lastDmaMask !== dmaMask) {
            this.lastDmaMask = dmaMask;
            for (let ch = 0; ch < 4; ch++) {
                const active = (dmaMask & (1 << ch)) !== 0;
                if (this.cache.dmaLeds[ch]) {
                    this.cache.dmaLeds[ch].style.fill = active ? 'var(--highlight-color)' : 'var(--chassis-dark)';
                }
                if (this.cache.dmaLedTexts[ch]) {
                    this.cache.dmaLedTexts[ch].style.fill = active ? 'var(--screen-bg)' : 'var(--panel-text)';
                }
            }
        }

        const outL = Math.min(1.0, (this.levels[0] + this.levels[3]) * 0.65);
        const outR = Math.min(1.0, (this.levels[1] + this.levels[2]) * 0.65);
        const totalOut = Math.max(outL, outR);

        this.setBlockOpacity(this.cache.mixL, 0.35, outL);
        this.setBlockOpacity(this.cache.mixR, 0.35, outR);
        this.setBlockOpacity(this.cache.coreBlock, 0.35, activeChannelCount > 0 ? 0.35 + totalOut * 0.65 : 0);

        if (this.lastFifoCount !== activeChannelCount) {
            this.lastFifoCount = activeChannelCount;
            if (this.cache.fifoStatus) {
                this.cache.fifoStatus.textContent = activeChannelCount > 0 ? `FIFO ${activeChannelCount}CH FETCH` : 'FIFO STANDBY';
            }
        }

        this.drawScope(this.cache.zohPathL, details, PAULA_DETAIL.SCOPE_LEFT, SCOPE_MID_LEFT);
        this.drawScope(this.cache.zohPathR, details, PAULA_DETAIL.SCOPE_RIGHT, SCOPE_MID_RIGHT);

        // Bus & Authentic DIP-48 Pin Glows
        this.updateBusFlow(this.cache.sigDacL, outL);
        this.updateBusFlow(this.cache.sigDacR, outR);
        this.updateBusFlow(this.cache.sigRcaL, outL);
        this.updateBusFlow(this.cache.sigRcaR, outR);
        this.updatePinGlow(this.cache.pinOutL, outL);
        this.updatePinGlow(this.cache.pinOutR, outR);
        this.updatePinGlow(this.cache.pinClk, STEADY_CLOCK_GLOW);
        this.updatePinGlow(this.cache.pinDmaL, activeChannelCount > 0 ? 0.85 : 0.0);

        // External Amiga 500 Motherboard Filter Stage
        this.setBlockOpacity(this.cache.rcStage, 0.35, totalOut);

        const filterState = regs[29];
        const overrideState = regs[30] || 0;
        const filterOn = filterState === 1;

        if (this.lastFilterState !== filterState || this.lastOverrideState !== overrideState) {
            this.lastFilterState = filterState;
            this.lastOverrideState = overrideState;

            const modeSuffix = overrideState > 0 ? ' [OVR]' : '';
            if (this.cache.filterStatus) {
                this.cache.filterStatus.textContent = filterState === LED_FILTER_NOT_MODELED
                    ? 'LED FILTER: NOT IN THIS CORE'
                    : `LED FILTER: ${filterOn ? 'ACTIVE 3.09kHz 12dB/OCT' : 'BYPASS'}${modeSuffix}`;
            }

            if (this.cache.filtCurveL) this.cache.filtCurveL.setAttribute('d', filterOn ? CURVE_L_ON : CURVE_L_OFF);
            if (this.cache.filtCurveR) this.cache.filtCurveR.setAttribute('d', filterOn ? CURVE_R_ON : CURVE_R_OFF);
        }

        const filtW_L = Math.round(outL * 96);
        if (this.lastFiltBarL !== filtW_L) {
            this.lastFiltBarL = filtW_L;
            if (this.cache.filtBarL) this.cache.filtBarL.setAttribute('width', filtW_L);
        }
        const filtW_R = Math.round(outR * 96);
        if (this.lastFiltBarR !== filtW_R) {
            this.lastFiltBarR = filtW_R;
            if (this.cache.filtBarR) this.cache.filtBarR.setAttribute('width', filtW_R);
        }

        this.updateFilterStage(this.cache.filtL, outL, filterOn);
        this.updateFilterStage(this.cache.filtR, outR, filterOn);

        // Side Chassis Diagnostics (integer dirty-checked)
        if (this.cache.diagVals && this.cache.diagVals.length >= 4) {
            // XM-Stücke mischen mehr Stimmen, als Paula Kanäle hat; der Chip zeigt die ersten vier.
            const extraChannels = Math.max(0, details[PAULA_DETAIL.CHANNEL_COUNT] - 4);
            const channelText = `${activeChannelCount}/4 CH${extraChannels ? ` +${extraChannels}` : ''}`;
            if (this.lastDiagChannels !== channelText) {
                this.lastDiagChannels = channelText;
                this.cache.diagVals[1].textContent = channelText;
                this.cache.diagVals[2].textContent = activeChannelCount > 0 ? 'LIVE' : 'STANDBY';
            }
            const filterText = filterState === LED_FILTER_NOT_MODELED ? 'NO MODEL' : (filterOn ? '3.09k ON' : 'BYPASS');
            if (this.lastDiagFilter !== filterText) {
                this.lastDiagFilter = filterText;
                this.cache.diagVals[3].textContent = filterText;
            }
        }

        if (this.isGuideOpen()) {
            this.updateGuideReadout(regs, dmaMask, activeChannelCount, filterState, overrideState);
        }
    }

    updateGuideReadout(regs, dmaMask, activeChannelCount, filterState, overrideState) {
        const formatChannel = (ch) => {
            const active = (dmaMask & (1 << ch)) !== 0;
            const period = ((regs[ch * 7 + 4] || 0) << 8) | (regs[ch * 7 + 5] || 0);
            const hz = (active && period > 0) ? Math.round(3546895 / period) : 0;
            const hzStr = hz > 0 ? (hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${hz}Hz`) : 'IDLE';
            return `CH${ch}:${hzStr}`;
        };

        const chState = (ch) => ((dmaMask & (1 << ch)) ? (0x10000 | (((regs[ch * 7 + 4] || 0) << 8) | (regs[ch * 7 + 5] || 0))) : 0);
        const keyL = chState(0) * 0x20000 + chState(3);
        if (this.lastGuideKeys[0] !== keyL) {
            this.lastGuideKeys[0] = keyL;
            this.setGuideCell(0, `${formatChannel(0)} · ${formatChannel(3)}`);
        }

        const keyR = chState(1) * 0x20000 + chState(2);
        if (this.lastGuideKeys[1] !== keyR) {
            this.lastGuideKeys[1] = keyR;
            this.setGuideCell(1, `${formatChannel(1)} · ${formatChannel(2)}`);
        }

        if (this.lastGuideKeys[2] !== activeChannelCount) {
            this.lastGuideKeys[2] = activeChannelCount;
            this.setGuideCell(2, `${activeChannelCount}/4 CH · ${activeChannelCount > 0 ? 'FETCH' : 'STANDBY'} · 3.55M`);
        }

        const keyF = (filterState << 1) | (overrideState > 0 ? 1 : 0);
        if (this.lastGuideKeys[3] !== keyF) {
            this.lastGuideKeys[3] = keyF;
            this.setGuideCell(3, filterState === LED_FILTER_NOT_MODELED
                ? 'STUDIO CORE · NO A500 FILTER'
                : `4.42k RC · ${filterState === 1 ? 'LED 3.09k ON' : 'LED BYPASS'}${overrideState > 0 ? ' [OVR]' : ''}`);
        }
    }

    getSvg() {
        return `
            <svg class="paula-visualization" viewBox="0 -42 800 305" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="paula-title paula-description">
                <title id="paula-title">MOS 8364 Paula &amp; Amiga 500 Audio Signalfluss</title>
                <desc id="paula-description">Vier Agnus/Paula DMA-Kanäle speisen je zwei 8×6-Bit Multiplying DACs links und rechts; die Mini-Oszilloskope zeigen deren gemessenen Ausgang. Über Pin 31 (AUDA) und Pin 30 (AUDB) gelangt das Stereosignal in die lineare A500-Filterapproximation (4.421 kHz RC-Tiefpass und schaltbares 3.09 kHz Butterworth LED-Filter).</desc>
                <defs>
                    <marker id="paula-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
                        <path d="M 0 0 L 5 2.5 L 0 5 Z" fill="var(--bus-active-color)" />
                    </marker>
                </defs>

                <!-- =========================================================
                     1. MOS 8364 PAULA DIP-48 PACKAGE & DIE CAVITY
                     ========================================================= -->
                <rect class="silicon-chip-body" x="20" y="27" width="480" height="199" rx="7" />
                <path d="M 20 88 A 15 15 0 0 1 20 118 Z" fill="var(--chassis-dark)" />
                <circle cx="39" cy="45" r="4" fill="var(--chassis-dark)" />
                ${this.generatePaulaPins()}
                <text data-core-label="die" x="260" y="40" class="silicon-chip-label" fill="var(--panel-text)" text-anchor="middle">MOS 8364 PAULA · 4-CHANNEL DMA &amp; 14-BIT MDAC</text>
                
                <!-- Silicon Die Cavity -->
                <rect x="34" y="48" width="452" height="164" rx="3" fill="var(--screen-bg)" stroke="var(--chassis-dark)" stroke-width="1.5" />
                <text x="42" y="57" class="paula-section-label" fill="var(--panel-text)">AGNUS/PAULA DMA CHANNELS (L-R-R-L)</text>
                <text data-core-label="scopeTitle" x="306" y="57" class="paula-section-label" fill="var(--panel-text)" text-anchor="middle">14-BIT MDAC + ZOH</text>
                <text x="429" y="57" class="paula-section-label" fill="var(--panel-text)" text-anchor="middle">DMA CORE</text>

                <!-- =========================================================
                     2. FOUR AUDIO DMA CHANNELS (WIDTH 192px -> ZERO CLIPPING!)
                     ========================================================= -->
                <!-- CH 0 (LEFT) -->
                <g class="paula-channel-0" style="opacity:0.35">
                    <rect x="42" y="61" width="192" height="33" rx="2" fill="none" stroke="var(--text-color)" />
                    <text x="48" y="70" class="paula-channel-name" fill="var(--text-color)">CH 0 · LEFT</text>
                    <text x="228" y="70" class="paula-channel-state paula-channel-state-0" fill="var(--highlight-color)" text-anchor="end">DMA OFF</text>
                    <text x="48" y="80" class="paula-channel-registers paula-channel-registers-0" fill="var(--text-color)">LC:$000000 LEN:0 PER:0</text>
                    <rect x="48" y="85" width="130" height="4" fill="var(--chassis-dark)" />
                    <rect class="paula-vol-bar-0" x="48" y="85" width="0" height="4" fill="var(--highlight-color)" />
                    <text x="228" y="89" class="paula-channel-registers paula-vol-txt-0" fill="var(--highlight-color)" text-anchor="end">V:00</text>
                </g>

                <!-- CH 3 (LEFT) -->
                <g class="paula-channel-3" style="opacity:0.35">
                    <rect x="42" y="98" width="192" height="33" rx="2" fill="none" stroke="var(--text-color)" />
                    <text x="48" y="107" class="paula-channel-name" fill="var(--text-color)">CH 3 · LEFT</text>
                    <text x="228" y="107" class="paula-channel-state paula-channel-state-3" fill="var(--highlight-color)" text-anchor="end">DMA OFF</text>
                    <text x="48" y="117" class="paula-channel-registers paula-channel-registers-3" fill="var(--text-color)">LC:$000000 LEN:0 PER:0</text>
                    <rect x="48" y="122" width="130" height="4" fill="var(--chassis-dark)" />
                    <rect class="paula-vol-bar-3" x="48" y="122" width="0" height="4" fill="var(--highlight-color)" />
                    <text x="228" y="126" class="paula-channel-registers paula-vol-txt-3" fill="var(--highlight-color)" text-anchor="end">V:00</text>
                </g>

                <!-- CH 1 (RIGHT) -->
                <g class="paula-channel-1" style="opacity:0.35">
                    <rect x="42" y="135" width="192" height="33" rx="2" fill="none" stroke="var(--text-color)" />
                    <text x="48" y="144" class="paula-channel-name" fill="var(--text-color)">CH 1 · RIGHT</text>
                    <text x="228" y="144" class="paula-channel-state paula-channel-state-1" fill="var(--highlight-color)" text-anchor="end">DMA OFF</text>
                    <text x="48" y="154" class="paula-channel-registers paula-channel-registers-1" fill="var(--text-color)">LC:$000000 LEN:0 PER:0</text>
                    <rect x="48" y="159" width="130" height="4" fill="var(--chassis-dark)" />
                    <rect class="paula-vol-bar-1" x="48" y="159" width="0" height="4" fill="var(--highlight-color)" />
                    <text x="228" y="163" class="paula-channel-registers paula-vol-txt-1" fill="var(--highlight-color)" text-anchor="end">V:00</text>
                </g>

                <!-- CH 2 (RIGHT) -->
                <g class="paula-channel-2" style="opacity:0.35">
                    <rect x="42" y="172" width="192" height="33" rx="2" fill="none" stroke="var(--text-color)" />
                    <text x="48" y="181" class="paula-channel-name" fill="var(--text-color)">CH 2 · RIGHT</text>
                    <text x="228" y="181" class="paula-channel-state paula-channel-state-2" fill="var(--highlight-color)" text-anchor="end">DMA OFF</text>
                    <text x="48" y="191" class="paula-channel-registers paula-channel-registers-2" fill="var(--text-color)">LC:$000000 LEN:0 PER:0</text>
                    <rect x="48" y="196" width="130" height="4" fill="var(--chassis-dark)" />
                    <rect class="paula-vol-bar-2" x="48" y="196" width="0" height="4" fill="var(--highlight-color)" />
                    <text x="228" y="200" class="paula-channel-registers paula-vol-txt-2" fill="var(--highlight-color)" text-anchor="end">V:00</text>
                </g>

                <!-- Uncrossed Channel-to-MDAC Buses -->
                <path class="silicon-bus-wire" d="M 234 77 L 252 77" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-path-0" d="M 234 77 L 252 77" />
                <path class="silicon-bus-wire" d="M 234 114 L 252 114" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-path-3" d="M 234 114 L 252 114" />
                <path class="silicon-bus-wire" d="M 234 151 L 252 151" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-path-1" d="M 234 151 L 252 151" />
                <path class="silicon-bus-wire" d="M 234 188 L 252 188" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-path-2" d="M 234 188 L 252 188" />

                <!-- =========================================================
                     3. DUAL MULTIPLYING DAC + MEASURED OUTPUT
                     ========================================================= -->
                <!-- LEFT MDAC (CH 0 + CH 3) -->
                <g class="paula-mix-l" style="opacity:0.35">
                    <rect x="252" y="61" width="108" height="66" rx="3" fill="none" stroke="var(--text-color)" stroke-width="1.3" />
                    <text data-core-label="leftTitle" x="306" y="72" class="paula-stage-title" fill="var(--text-color)" text-anchor="middle">LEFT MDAC</text>
                    <text data-core-label="leftNote" x="306" y="82" class="paula-stage-caption" fill="var(--highlight-color)" text-anchor="middle">CH0+3 · 8x6 ZOH</text>
                    <!-- Measured DAC output -->
                    <rect x="258" y="88" width="96" height="33" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <path class="paula-zoh-wave-l" d="M 260 105 L 352 105" fill="none" stroke="var(--highlight-color)" stroke-width="1.3" />
                </g>

                <!-- RIGHT MDAC (CH 1 + CH 2) -->
                <g class="paula-mix-r" style="opacity:0.35">
                    <rect x="252" y="137" width="108" height="68" rx="3" fill="none" stroke="var(--text-color)" stroke-width="1.3" />
                    <text data-core-label="rightTitle" x="306" y="148" class="paula-stage-title" fill="var(--text-color)" text-anchor="middle">RIGHT MDAC</text>
                    <text data-core-label="rightNote" x="306" y="158" class="paula-stage-caption" fill="var(--highlight-color)" text-anchor="middle">CH1+2 · 8x6 ZOH</text>
                    <!-- Measured DAC output -->
                    <rect x="258" y="164" width="96" height="35" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <path class="paula-zoh-wave-r" d="M 260 182 L 352 182" fill="none" stroke="var(--highlight-color)" stroke-width="1.3" />
                </g>

                <!-- =========================================================
                     4. ON-DIE AGNUS/PAULA DMA & CLOCK ENGINE (RIGHT COLUMN)
                     ========================================================= -->
                <g class="paula-core-ctrl" style="opacity:0.35">
                    <rect x="376" y="61" width="102" height="144" rx="3" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text x="427" y="73" class="paula-stage-title" fill="var(--text-color)" text-anchor="middle">PAULA LOGIC</text>
                    <text x="427" y="84" class="paula-stage-caption" fill="var(--highlight-color)" text-anchor="middle">3.55MHz PAL</text>

                    <rect x="383" y="92" width="88" height="24" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <text data-core-label="logicRate" x="427" y="101" class="paula-channel-registers" fill="var(--text-color)" text-anchor="middle">ZOH OVERSAMPLE</text>
                    <text data-core-label="logicRateValue" x="427" y="111" class="paula-channel-state" fill="var(--highlight-color)" text-anchor="middle">4x HOST RATE</text>

                    <!-- DMACON Active Channel Gate Matrix -->
                    <text x="427" y="128" class="paula-channel-registers" fill="var(--text-color)" text-anchor="middle">DMACON GATES</text>
                    <rect class="paula-dmacon-0" x="386" y="134" width="16" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <text x="394" y="141" class="paula-pin-number paula-dmacon-txt-0" text-anchor="middle">D0</text>
                    <rect class="paula-dmacon-1" x="408" y="134" width="16" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <text x="416" y="141" class="paula-pin-number paula-dmacon-txt-1" text-anchor="middle">D1</text>
                    <rect class="paula-dmacon-2" x="430" y="134" width="16" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <text x="438" y="141" class="paula-pin-number paula-dmacon-txt-2" text-anchor="middle">D2</text>
                    <rect class="paula-dmacon-3" x="452" y="134" width="16" height="10" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <text x="460" y="141" class="paula-pin-number paula-dmacon-txt-3" text-anchor="middle">D3</text>

                    <!-- 16-Bit AUDxDAT Demux Status -->
                    <rect x="383" y="154" width="88" height="42" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <text x="427" y="166" class="paula-channel-registers" fill="var(--text-color)" text-anchor="middle">AUDxDAT DEMUX</text>
                    <text x="427" y="178" class="paula-channel-state" fill="var(--highlight-color)" text-anchor="middle">16B-&gt;HI/LO 8B</text>
                    <text x="427" y="190" class="paula-channel-registers paula-fifo-status" fill="var(--text-color)" text-anchor="middle">FIFO STANDBY</text>
                </g>

                <!-- =========================================================
                     5. UNCROSSED SCHEMATIC ROUTING TO PIN 31 (AUDA L) & PIN 30 (AUDB R)
                     ========================================================= -->
                <!-- LEFT: MDAC L (360, 77) -> Corridor x=363.125 -> Pin 31 (363.125, 8) -> Board RC & Left LED Filter -->
                <path class="silicon-bus-wire" d="M 360 77 L 363.125 77 L 363.125 8 L 363.125 -14 L 528 -14 L 528 74 L 558 74 M 528 74 L 528 126 L 558 126" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-dac-l" d="M 360 77 L 363.125 77 L 363.125 8 L 363.125 -14 L 528 -14 L 528 126 L 558 126" />

                <!-- RIGHT: MDAC R (360, 171) -> Corridor x=369 -> y=54 -> Pin 30 (381.875, 8) -> Board Right LED Filter -->
                <path class="silicon-bus-wire" d="M 360 171 L 369 171 L 369 54 L 381.875 54 L 381.875 8 L 381.875 -28 L 512 -28 L 512 180 L 558 180" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-dac-r" d="M 360 171 L 369 171 L 369 54 L 381.875 54 L 381.875 8 L 381.875 -28 L 512 -28 L 512 180 L 558 180" />

                <!-- =========================================================
                     6. EXTERNAL AMIGA 500 MOTHERBOARD ANALOG STAGE
                     ========================================================= -->
                <rect class="paula-board-frame" x="546" y="27" width="242" height="216" rx="5" fill="var(--screen-bg)" stroke="var(--chassis-light)" stroke-dasharray="5 3" />
                <text data-core-label="board" x="667" y="42" class="silicon-chip-label" fill="var(--panel-text)" text-anchor="middle">AMIGA 500 BOARD · ANALOG STAGE</text>

                <!-- Stage 6A: Linear 4.421kHz static RC approximation -->
                <g class="paula-rc-stage" style="opacity:0.35">
                    <rect x="558" y="54" width="216" height="40" rx="3" fill="none" stroke="var(--text-color)" stroke-width="1.2" />
                    <text data-core-label="rcTitle" x="568" y="68" class="paula-stage-title" fill="var(--text-color)">LINEAR A500 · STATIC RC</text>
                    <text data-core-label="rcNote" x="568" y="83" class="paula-stage-caption" fill="var(--highlight-color)">4.421kHz LP · 3.5% BLEED</text>
                </g>

                <!-- Stage 6B: Left 3.09kHz 12dB/oct Butterworth LED Filter -->
                <g class="paula-filt-l" style="opacity:0.35">
                    <rect x="558" y="102" width="216" height="48" rx="3" fill="none" stroke="var(--text-color)" stroke-dasharray="4 2" />
                    <text data-core-label="filterLeft" x="568" y="116" class="paula-stage-title" fill="var(--text-color)">LED FILTER · LEFT</text>
                    <text data-core-label="filterLeftNote" x="568" y="129" class="paula-stage-caption" fill="var(--text-color)">PIN 31 · AUDA (L)</text>
                    <rect x="568" y="137" width="96" height="5" fill="var(--chassis-dark)" />
                    <rect class="paula-filt-bar-l" x="568" y="137" width="0" height="5" fill="var(--highlight-color)" />
                    <!-- Mini Filter Response Curve Window -->
                    <rect x="704" y="110" width="64" height="34" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <path class="paula-filt-curve-l" d="M 708 122 L 735 122 Q 744 122 750 132 L 764 143" fill="none" stroke="var(--highlight-color)" stroke-width="1.4" />
                </g>

                <!-- Stage 6C: Right 3.09kHz 12dB/oct Butterworth LED Filter -->
                <g class="paula-filt-r" style="opacity:0.35">
                    <rect x="558" y="156" width="216" height="48" rx="3" fill="none" stroke="var(--text-color)" stroke-dasharray="4 2" />
                    <text data-core-label="filterRight" x="568" y="170" class="paula-stage-title" fill="var(--text-color)">LED FILTER · RIGHT</text>
                    <text data-core-label="filterRightNote" x="568" y="183" class="paula-stage-caption" fill="var(--text-color)">PIN 30 · AUDB (R)</text>
                    <rect x="568" y="191" width="96" height="5" fill="var(--chassis-dark)" />
                    <rect class="paula-filt-bar-r" x="568" y="191" width="0" height="5" fill="var(--highlight-color)" />
                    <!-- Mini Filter Response Curve Window -->
                    <rect x="704" y="164" width="64" height="34" rx="1" fill="var(--chassis-dark)" stroke="var(--text-color)" stroke-width="0.6" />
                    <path class="paula-filt-curve-r" d="M 708 176 L 735 176 Q 744 176 750 186 L 764 197" fill="none" stroke="var(--highlight-color)" stroke-width="1.4" />
                </g>

                <!-- Clean RCA Output Arrows Exiting Right Edge of Filter Stages -->
                <path class="silicon-bus-wire" d="M 774 126 L 794 126" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-rca-l" d="M 774 126 L 794 126" />
                <path class="silicon-bus-wire" d="M 774 180 L 794 180" marker-end="url(#paula-arrow)" />
                <path class="silicon-bus-packet sig-rca-r" d="M 774 180 L 794 180" />

                <text x="667" y="226" class="paula-filter-status" fill="var(--highlight-color)" text-anchor="middle">LED FILTER: ACTIVE 3.09kHz 12dB/OCT</text>
            </svg>
        `;
    }
}