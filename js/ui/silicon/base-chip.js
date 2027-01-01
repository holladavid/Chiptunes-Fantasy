// === js/ui/silicon/base-chip.js ===
// =========================================================
// LIVING SILICON BASE CLASS
// Provides shared physical modeling tools (Pins, Buses, Glow)
// =========================================================

const SVG_NS = 'http://www.w3.org/2000/svg';

const PIN_STDS = [1.8, 3.2];
const STAGE_STDS = [2.0, 3.4];
const WIRE_STDS = [1.5, 2.5];
const PACKET_STD = 2.2;

const PIN_FILTER_URLS = ['', 'url(#silicon-glow-pin-1)', 'url(#silicon-glow-pin-2)'];
const STAGE_FILTER_URLS = ['', 'url(#silicon-glow-stage-1)', 'url(#silicon-glow-stage-2)'];
const STAGE_VB_URLS = ['', 'url(#silicon-glow-stage-vb-1)', 'url(#silicon-glow-stage-vb-2)'];

const BUS_OPACITY_STRS = Array.from({ length: 21 }, (_, q) => Math.min(1.0, 0.25 + (q / 20) * 0.75).toFixed(2));
const WIRE_OPACITY_STRS = Array.from({ length: 21 }, (_, q) => Math.min(0.85, 0.35 + (q / 20) * 0.50).toFixed(2));
const BLOCK_OPACITY_TABLES = {
    30: Array.from({ length: 21 }, (_, q) => (0.30 + (q / 20) * 0.70).toFixed(2)),
    35: Array.from({ length: 21 }, (_, q) => (0.35 + (q / 20) * 0.65).toFixed(2)),
    40: Array.from({ length: 21 }, (_, q) => (0.40 + (q / 20) * 0.60).toFixed(2)),
    45: Array.from({ length: 21 }, (_, q) => (0.45 + (q / 20) * 0.55).toFixed(2))
};

// One packet per 59 units of wire, matching the stroke-dasharray in style.css.
const PACKET_SPACING = 59;
const PACKET_SECONDS = 1.2;
const PACKET_LENGTH = 6;

const WIRE_SELECTOR = '.silicon-bus-wire, .sid-bus-wire';
const PACKET_SELECTOR = '.silicon-bus-packet, .sid-bus-packet';
const WIRE_WIDTH = 1.2;
const PACKET_WIDTH = 2.2;

// The glow of wires and packets is a stack of translucent strokes instead of a blur filter: a filter
// works on the bounding box, and for a wire around the whole chip that is the whole picture, 30 times
// per second. The widths follow a bell curve, one stroke per step of height, in standard deviations.
const bellWidths = steps => Array.from({ length: steps }, (_, step) => 2 * Math.sqrt(-2 * Math.log((step + 0.5) / steps)));
const WIRE_HALO = bellWidths(6);
const PACKET_HALO = bellWidths(4); // dashes are small and cost more

// How much of a stroke is left in the middle after blurring it.
const blurredPeak = (size, std) => size / Math.hypot(size, std * Math.sqrt(2 * Math.PI));

function addHalo(el, isPacket) {
    const widths = isPacket ? PACKET_HALO : WIRE_HALO;
    const halo = createSvgEl('g', { class: isPacket ? 'silicon-bus-halo is-packet' : 'silicon-bus-halo' });
    for (let i = 0; i < widths.length; i++) halo.appendChild(createSvgEl('path', { d: el.getAttribute('d') }));
    halo.style.display = 'none';
    el.before(halo);
    el._halo = halo;
    halo._widths = widths;
}

function setHalo(el, std, opacity) {
    const halo = el._halo;
    if (!halo) return;
    halo.style.display = opacity > 0 ? '' : 'none';
    if (opacity === 0) return;
    halo.style.strokeOpacity = (opacity / halo._widths.length).toFixed(3);
    if (halo._std === std) return;
    halo._std = std;
    halo._widths.forEach((width, i) => halo.children[i].setAttribute('stroke-width', (width * std).toFixed(2)));
}

function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
        for (const [key, value] of Object.entries(attrs)) {
            el.setAttribute(key, String(value));
        }
    }
    return el;
}

function appendFloodGlowFilter(defs, id, region, std, floodClass, fallbackColor, mergeLayers = 1) {
    if (defs.querySelector(`#${id}`)) return;

    const filter = createSvgEl('filter', {
        id,
        'color-interpolation-filters': 'sRGB',
        ...region
    });

    filter.appendChild(createSvgEl('feGaussianBlur', {
        in: 'SourceAlpha',
        stdDeviation: std.toFixed(2),
        result: 'blur'
    }));
    filter.appendChild(createSvgEl('feFlood', {
        class: floodClass,
        'flood-color': fallbackColor,
        'flood-opacity': '1',
        result: 'color'
    }));
    filter.appendChild(createSvgEl('feComposite', {
        in: 'color',
        in2: 'blur',
        operator: 'in',
        result: 'glow'
    }));

    const merge = createSvgEl('feMerge');
    for (let i = 0; i < mergeLayers; i++) {
        merge.appendChild(createSvgEl('feMergeNode', { in: 'glow' }));
    }
    merge.appendChild(createSvgEl('feMergeNode', { in: 'SourceGraphic' }));
    filter.appendChild(merge);

    defs.appendChild(filter);
}

export class BaseChip {
    constructor(container) {
        this.container = container;
        this.cache = {};
        this.guideEl = null;
        this.hasCustomGuideReadout = false;
        this.activePackets = new Set();
        this.glowScale = 1;
    }

    // Erzeugt physikalisch korrekte DIP-Pins
    generatePins(pinCount, startX, width, topY = 15, bottomY = 170, showNumbers = false) {
        const pinsPerSide = pinCount / 2;
        const spacing = width / pinsPerSide;
        let pinsHTML = '';
        for (let i = 0; i < pinsPerSide; i++) {
            const px = startX + (i * spacing) + (spacing * 0.25);
            const pinW = spacing * 0.5;
            const bottomPin = i + 1;
            const topPin = pinCount - i;
            const bottomCenter = px + pinW / 2;
            const topCenter = bottomCenter + (pinCount === 40 && topPin === 38 ? 15 : 0);
            pinsHTML += `<rect class="silicon-pin pin-bot-${bottomPin}" x="${px}" y="${bottomY}" width="${pinW}" height="15" rx="1" />`;
            pinsHTML += `<rect class="silicon-pin pin-top-${topPin}" x="${px}" y="${topY}" width="${pinW}" height="15" rx="1" />`;
            if (showNumbers) {
                pinsHTML += `<text class="silicon-pin-number" x="${bottomCenter}" y="${bottomY + 26}" text-anchor="middle">${bottomPin}</text>`;
                pinsHTML += `<text class="silicon-pin-number" x="${topCenter}" y="${topY - 5}" text-anchor="middle">${topPin}</text>`;
            }
        }
        return pinsHTML;
    }

    setBlockOpacity(el, minOp, value) {
        if (!el) return;
        const quant = Math.round(Math.max(0, Math.min(1, value)) * 20);
        const minKey = Math.round(minOp * 100);
        const key = (minKey << 5) | quant;
        if (el._opKey === key) return;
        el._opKey = key;
        const table = BLOCK_OPACITY_TABLES[minKey];
        el.style.opacity = table ? table[quant] : (minOp + (quant / 20) * (1 - minOp)).toFixed(2);
    }

    ensureSvgGlowDefs(svg) {
        if (!svg) return null;
        let defs = svg.querySelector('defs');
        if (svg._siliconGlowReady && defs) return defs;

        if (!defs) {
            defs = createSvgEl('defs');
            svg.insertBefore(defs, svg.firstChild);
        }

        let rawVbX = 0;
        let rawVbY = 0;
        let rawVbW = 800;
        let rawVbH = 305;
        const vbAttr = svg.getAttribute('viewBox');
        if (vbAttr) {
            const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
            if (parts.length === 4 && parts.every(Number.isFinite)) {
                [rawVbX, rawVbY, rawVbW, rawVbH] = parts;
            }
        } else if (svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width > 0) {
            const vb = svg.viewBox.baseVal;
            rawVbX = vb.x;
            rawVbY = vb.y;
            rawVbW = vb.width;
            rawVbH = vb.height;
        }

        const scale = rawVbW > 800 ? Math.min(1.5, rawVbW / 800) : 1.0;
        svg._glowScale = scale;

        const pinRegion = {
            filterUnits: 'objectBoundingBox',
            x: '-160%',
            y: '-160%',
            width: '420%',
            height: '420%'
        };
        const boxRegion = {
            filterUnits: 'objectBoundingBox',
            x: '-30%',
            y: '-35%',
            width: '160%',
            height: '170%'
        };

        const vbPad = Math.ceil(20 * scale);
        const vbRegion = {
            filterUnits: 'userSpaceOnUse',
            x: rawVbX - vbPad,
            y: rawVbY - vbPad,
            width: rawVbW + vbPad * 2,
            height: rawVbH + vbPad * 2
        };

        for (let i = 0; i < 2; i++) {
            const tier = i + 1;
            appendFloodGlowFilter(defs, `silicon-glow-pin-${tier}`, pinRegion, PIN_STDS[i] * scale, 'silicon-glow-flood-text', '#ffffff', 1);
            appendFloodGlowFilter(defs, `silicon-glow-stage-${tier}`, boxRegion, STAGE_STDS[i] * scale, 'silicon-glow-flood-active', '#ff8800', 2);
            appendFloodGlowFilter(defs, `silicon-glow-stage-vb-${tier}`, vbRegion, STAGE_STDS[i] * scale, 'silicon-glow-flood-active', '#ff8800', 2);
        }

        svg._siliconGlowReady = true;
        return defs;
    }

    getStageGlowFilterUrls(el) {
        if (el._stageGlowUrls) return el._stageGlowUrls;

        const svg = el.ownerSVGElement;
        if (!svg) return null;
        const defs = this.ensureSvgGlowDefs(svg);
        if (!defs) return null;

        let bbox = null;
        try {
            bbox = el.getBBox();
        } catch (_) {
            bbox = null;
        }

        if (!bbox || (bbox.width === 0 && bbox.height === 0)) {
            return STAGE_VB_URLS;
        }

        if (bbox.width >= 48 && bbox.height >= 48) {
            el._stageGlowUrls = STAGE_FILTER_URLS;
            return STAGE_FILTER_URLS;
        }

        const scale = svg._glowScale || 1.0;
        const pad = Math.ceil(16 * scale);
        const rx = Math.floor(bbox.x - pad);
        const ry = Math.floor(bbox.y - pad);
        const rw = Math.max(pad * 2, Math.ceil(bbox.width + pad * 2));
        const rh = Math.max(pad * 2, Math.ceil(bbox.height + pad * 2));
        const fmt = (n) => (n < 0 ? `n${-n}` : `${n}`);
        const regionKey = `${fmt(rx)}-${fmt(ry)}-${rw}-${rh}`;
        const region = {
            filterUnits: 'userSpaceOnUse',
            x: rx,
            y: ry,
            width: rw,
            height: rh
        };

        const urls = ['', '', ''];
        for (let i = 0; i < 2; i++) {
            const id = `silicon-glow-stage-u-${regionKey}-${i + 1}`;
            appendFloodGlowFilter(defs, id, region, STAGE_STDS[i] * scale, 'silicon-glow-flood-active', '#ff8800', 2);
            urls[i + 1] = `url(#${id})`;
        }

        el._stageGlowUrls = urls;
        return urls;
    }

    setElementSvgFilterUrl(el, filterUrl) {
        if (!el) return;
        if (filterUrl) {
            if (el._svgFilterVal !== filterUrl) {
                el._svgFilterVal = filterUrl;
                el.setAttribute('filter', filterUrl);
            }
        } else if (el._svgFilterVal) {
            el._svgFilterVal = '';
            el.removeAttribute('filter');
        }
    }

    // Verbindet jedes Paket mit der Leitung davor und legt unter beide ihren Schein.
    prepareBuses(svg) {
        for (const packet of svg.querySelectorAll(PACKET_SELECTOR)) {
            const previous = packet.previousElementSibling;
            packet._wire = previous?.matches(WIRE_SELECTOR) ? previous : null;
            if (packet._wire) addHalo(packet._wire, false);
            addHalo(packet, true);
        }
    }

    updateBusFlow(el, volume) {
        if (!el) return;
        const wire = el._wire;

        if (volume <= 0.04) {
            if (el._busQuant === 0) return;
            el._busQuant = 0;
            el._busActive = false;
            this.activePackets.delete(el);
            el.style.opacity = '0';
            setHalo(el, 0, 0);
            if (wire) {
                wire.style.stroke = 'var(--text-color)';
                wire.style.opacity = '0.20';
                setHalo(wire, 0, 0);
            }
            return;
        }

        const quant = Math.max(1, Math.min(20, Math.round(volume * 20)));
        if (el._busQuant === quant) return;
        el._busQuant = quant;
        this.activePackets.add(el);
        const scale = this.glowScale;

        // 1. Traveling energy packet: opacity scales brightness
        const packetStd = PACKET_STD * scale;
        el.style.opacity = BUS_OPACITY_STRS[quant];
        setHalo(el, packetStd, BUS_OPACITY_STRS[quant] * blurredPeak(PACKET_WIDTH, packetStd) * blurredPeak(PACKET_LENGTH, packetStd));

        // 2. Base circuit wire glows gently in the system color (C64 blue, Amiga orange, Atari green)
        if (wire) {
            if (!el._busActive) {
                el._busActive = true;
                wire.style.stroke = 'var(--bus-active-color)';
            }
            wire.style.opacity = WIRE_OPACITY_STRS[quant];
            const wireStd = WIRE_STDS[quant <= 10 ? 0 : 1] * scale;
            setHalo(wire, wireStd, WIRE_OPACITY_STRS[quant] * (1 - (1 - blurredPeak(WIRE_WIDTH, wireStd)) ** 2));
        }
    }

    // Moves the packets together with all other changes. A CSS animation would
    // repaint the die in every browser frame, even for invisible packets.
    moveBusPackets(t) {
        const offset = (-(t % PACKET_SECONDS) / PACKET_SECONDS * PACKET_SPACING).toFixed(1);
        for (const el of this.activePackets) {
            el.style.strokeDashoffset = offset;
            if (el._halo) el._halo.style.strokeDashoffset = offset;
        }
    }

    updatePinGlow(el, val) {
        if (!el) return;
        const quant = val > 0.1 ? Math.max(1, Math.min(10, Math.round(val * 10))) : 0;
        if (el._pinQuant === quant) return;
        el._pinQuant = quant;

        if (quant > 0) {
            if (!el._pinLit) {
                el._pinLit = true;
                el.style.fill = 'var(--highlight-color)';
            }
            const tier = quant <= 5 ? 1 : 2;
            if (el._pinTier !== tier) {
                el._pinTier = tier;
                this.ensureSvgGlowDefs(el.ownerSVGElement);
                this.setElementSvgFilterUrl(el, PIN_FILTER_URLS[tier]);
            }
        } else {
            if (el._pinLit) {
                el._pinLit = false;
                el.style.fill = 'var(--panel-text)';
            }
            el._pinTier = 0;
            this.setElementSvgFilterUrl(el, '');
        }
    }

    updateStageGlow(el, val) {
        if (!el) return;
        const tier = val > 0.1 ? (val <= 0.55 ? 1 : 2) : 0;
        if (el._stageTier === tier) return;
        el._stageTier = tier;

        if (tier > 0) {
            const urls = this.getStageGlowFilterUrls(el);
            if (urls) this.setElementSvgFilterUrl(el, urls[tier]);
        } else {
            this.setElementSvgFilterUrl(el, '');
        }
    }

    isGuideOpen() {
        return Boolean(this.guideEl && this.guideEl.open);
    }

    setGuideCell(index, text) {
        const cell = this.readoutValues?.[index];
        if (!cell || cell.textContent === text) return;
        cell.textContent = text;
    }

    // Texte, die vom Klangkern abhängen (core-labels.js). Ohne Angabe gelten die aus dem SVG.
    setCoreLabels(labels = {}) {
        for (const element of this.container.querySelectorAll('[data-core-label]')) {
            element._ownText ??= element.textContent;
            const text = labels[element.dataset.coreLabel] || element._ownText;
            if (element.textContent !== text) element.textContent = text;
        }
    }

    // So viele der ersten Messwerte sind Pegel; von ihnen zählt der Spitzenwert seit dem letzten Bild.
    get measuredLevels() { return 0; }

    // Muss von Kind-Klassen überschrieben werden
    getSvg() { return ''; }
    getChassisClass() { return ''; }
    getSidePanelHTML() { return ''; }
    cacheDOM() {}
    update(vols, regs, t, registerWriteRate, details) {}

    getGuideProfile() {
        const profiles = {
            Sid6581: {
                labels: ['PAL CLK', 'SID BUS', 'VCF MODE', 'MODEL TEMP'],
                values: ['0.985 MHz', 'STANDBY', 'STANDBY', '55°C SIM'],
                stages: ['OSC 1–3 + XMOD', '8-BIT ADSR', 'MUX ($D417) / 3OFF', 'VCF (CAP1/2)', '4-BIT VCA / $D418', 'PIN 27 OUT'],
                readout: [
                    { label: 'VOICES (T·S·P·N)', value: '1:-- · 2:-- · 3:--' },
                    { label: 'VCF + MUX ($D417)', value: 'OFF · BYP' },
                    { label: 'XMOD / 3OFF / DIE', value: 'XMOD:OFF · 3ON · 55°C' },
                    { label: '$D418 VCA / BUS', value: 'VOL:0 · 0/s' }
                ],
                highlights: [
                    '<strong>Oscillators &amp; Cross-Mod:</strong> 24-bit voices with 12-bit PWM, NMOS Wire-AND (<code>W&amp;</code>) combined waves, and cyclic <code>OSC3&rarr;1&rarr;2&rarr;3</code> Hard-Sync (<code>SY</code>) / Ring-Mod (<code>RM</code>).',
                    '<strong>Multimode VCF &amp; 3OFF:</strong> <code>$D417</code> routes voices into the state-variable filter (<code>CAP1/2</code>, Pins 1–4); <code>FC</code> shows the cutoff the running core really uses: an S-curve on the 6581, a straight line on the 8580. <code>3OFF</code> mutes only unfiltered V3 (leaking DC).',
                    '<strong>$D418 Digis &amp; Meter:</strong> Rapid 4-bit master volume writes or PlaySID DMA play samples; the box shows their measured sample rate. The right meter tracks <strong>envelope</strong> levels (not loudness) and log bus writes/s.'
                ],
                diagramLabel: 'MOS 6581 SID oscillators, envelopes, multimode filter and audio output'
            },
            Paula8364: {
                labels: ['PAL CLK', 'DMACON', 'DAC SCOPE', 'LED FILT'],
                values: ['3.55 MHz', '0/4 CH', 'STANDBY', 'STANDBY'],
                stages: ['DMA 0–3 (L-R-R-L)', '8-BIT SAMPLE', '× 6-BIT VOLUME', 'PIN 31 / 30', '4.42k RC', '3.09k LED FILT'],
                readout: [
                    { label: 'LEFT · PIN 31 (CH0+3)', value: 'CH0:IDLE · CH3:IDLE' },
                    { label: 'RIGHT · PIN 30 (CH1+2)', value: 'CH1:IDLE · CH2:IDLE' },
                    { label: 'MDAC / DMA CORE', value: '0/4 CH · STANDBY · 3.55M' },
                    { label: 'A500 RC + LED FILT', value: '4.42k RC · LED BYPASS' }
                ],
                highlights: [
                    '<strong>Hardwired L-R-R-L Stereo:</strong> Agnus DMA feeds Paula’s 4 voices with fixed panning—<code>CH0 + CH3</code> to <strong>Left (Pin 31 AUDA)</strong>, <code>CH1 + CH2</code> to <strong>Right (Pin 30 AUDB)</strong>; Pin 12 pulses <code>DMAL</code>.',
                    '<strong>14-Bit MDAC, no smoothing:</strong> Each voice multiplies 8-bit PCM samples by a 6-bit PWM volume (<code>V:00–64</code>). The scopes show the real DAC output: every step is one held sample, so higher notes have narrower steps.',
                    '<strong>A500 Analog Stage:</strong> Audio passes a fixed <code>4.421 kHz</code> RC filter and the switchable <code>3.09 kHz</code> 12 dB/oct <strong>LED Filter</strong>, off until the tune asks for it <em>(tip: click the HUD power LED to toggle it live)</em>.'
                ],
                diagramLabel: 'MOS 8364 Paula DMA channels, 14-bit MDACs, A500 filter stage and stereo output'
            },
            Ym2149: {
                labels: ['ST CLK', 'MIX R07', 'HEG/DIGI', 'NODE LEVEL'],
                values: ['2.005 MHz', 'STANDBY', 'STANDBY', 'STANDBY'],
                stages: ['3× TONE + 17B LFSR', 'MIX R07 + 5B HEG', '32-STEP LOG DAC', 'PINS 4·3·38', 'R8 1kΩ NODE', 'C10 RC 2.1–4.5k'],
                readout: [
                    { label: 'MIX R07 DECODED', value: 'A:-- · B:-- · C:--' },
                    { label: '5-BIT HEG / NOISE', value: 'HEG:OFF · NOI:IDLE' },
                    { label: 'LOG DAC / DIGI', value: 'A:0 B:0 C:0 · LOG32' },
                    { label: 'ST BOARD (2.005MHz)', value: 'R8 1kΩ · NODE 0%' }
                ],
                highlights: [
                    '<strong>Tone, 17-Bit LFSR &amp; R07:</strong> Three square-wave channels and shared 17-bit LFSR noise combine in active-low <code>MIX R07</code>, while <code>R14/15</code> handle ST floppy &amp; printer I/O.',
                    '<strong>5-Bit HEG &amp; MFP Timers:</strong> The 32-step Hardware Envelope (<code>SHAPE $0–$F</code>) modulates volume—or at <code>&ge; 20 Hz</code> becomes the <strong>Buzzer</strong>. MFP timers retrigger it (<strong>Sync-Buzzer</strong>), chop a DAC (<strong>SID-Voice</strong>) or play samples (<strong>Digidrums</strong>).',
                    '<strong>Log-DAC &amp; Passive ST Sum:</strong> Three <code>-1.5 dB</code> log DACs exit <strong>Pins 4, 3 &amp; 38</strong>, which the ST ties together on one <code>1 kΩ</code> load (<code>R8</code>), so loud voices squeeze each other. <code>C10</code> rounds off the edges: rising ones at 2.9–4.5 kHz, falling ones at 2.1 kHz.'
                ],
                diagramLabel: 'Yamaha YM2149F tone generators, mixer, hardware envelope, log DACs and ST output stage'
            }
        };
        return profiles[this.constructor.name] || {
            labels: ['CLOCK', 'BUS', 'REGS', 'PWR'],
            values: ['1.00 MHz', 'STANDBY', '16', 'NOMINAL'],
            stages: ['INPUT', 'CORE', 'MIX', 'OUTPUT'],
            highlights: [
                '<strong>Live Silicon Telemetry:</strong> Registers, signal buses and pins reflect the emulated audio hardware in real time.'
            ],
            diagramLabel: 'Emulated audio chip and signal flow'
        };
    }

    syncReadout() {
        if (this.hasCustomGuideReadout || !this.isGuideOpen()) return;
        if (!this.readoutLabels || !this.readoutValues || !this.sourceDiagLabels || !this.sourceDiagValues) return;
        for (let index = 0; index < this.readoutLabels.length; index++) {
            const label = this.sourceDiagLabels[index]?.textContent || '';
            const value = this.sourceDiagValues[index]?.textContent || '';
            if (this.readoutLabels[index].textContent !== label) this.readoutLabels[index].textContent = label;
            if (this.readoutValues[index].textContent !== value) this.readoutValues[index].textContent = value;
        }
    }

    // Mountet den Chip physisch auf das Mainboard und injiziert die Flanken-Diagnostik
    mount() {
        const profile = this.getGuideProfile();
        const diagnostics = profile.labels.map((label, index) => `
            <div class="diag-block"><span class="d-lbl">${label}</span><span class="d-val">${profile.values[index]}</span></div>
        `);
        const readoutItems = profile.readout || profile.labels.map((label, index) => ({
            label,
            value: profile.values[index]
        }));
        const readout = readoutItems.map(({ label, value }) => `
            <div><dt>${label}</dt><dd>${value}</dd></div>
        `).join('');
        const bodyHtml = profile.highlights
            ? `<ul class="silicon-guide-highlights" aria-label="Architecture highlights">${profile.highlights.map(item => `<li>${item}</li>`).join('')}</ul>`
            : `<p class="silicon-guide-copy">${profile.description || ''}</p>`;

        this.container.innerHTML = `
            <div class="silicon-chassis ${this.getChassisClass()}">
                <div class="silicon-diagnostics diag-left">
                    ${diagnostics[0]}
                    ${diagnostics[1]}
                </div>
                <div class="silicon-die-wrapper">
                    ${this.getSvg()}
                </div>
                <div class="silicon-diagnostics diag-right">
                    ${diagnostics[2]}
                    ${diagnostics[3]}
                </div>
                ${this.getSidePanelHTML()}
                <button type="button" class="workspace-mode-btn silicon-zoom-btn" aria-haspopup="dialog"
                    aria-keyshortcuts="Z" title="Chip fensterfüllend zeigen [Z]">[ ZOOM ]</button>
            </div>
            <details class="silicon-guide">
                <summary>&gt; SIGNAL GUIDE <span>LIVE READOUT</span></summary>
                <div class="silicon-guide-content">
                    <ol class="silicon-signal-flow" aria-label="Audio signal path">
                        ${profile.stages.map(stage => `<li>${stage}</li>`).join('')}
                    </ol>
                    <ul class="silicon-guide-legend" aria-label="Visualization key">
                        <li><span class="sg-swatch sg-pulse" aria-hidden="true"></span>Active signal pulse</li>
                        <li><span class="sg-swatch sg-bus" aria-hidden="true"></span>Routed circuit bus</li>
                        <li><span class="sg-swatch sg-pin" aria-hidden="true"></span>Active hardware pin</li>
                    </ul>
                    <dl class="silicon-readout" aria-label="Live chip telemetry">${readout}</dl>
                    ${bodyHtml}
                    <p class="silicon-guide-note" data-core-label="guideNote">Values and scopes are measured in the running core and shown when you hear them.</p>
                </div>
            </details>
        `;

        const diagram = this.container.querySelector('.silicon-die-wrapper svg');
        if (diagram) {
            if (!diagram.hasAttribute('role')) diagram.setAttribute('role', 'img');
            if (!diagram.hasAttribute('aria-label') && !diagram.hasAttribute('aria-labelledby')) {
                diagram.setAttribute('aria-label', profile.diagramLabel);
            }
            this.ensureSvgGlowDefs(diagram);
            this.glowScale = diagram._glowScale;
            this.prepareBuses(diagram);
        }

        this.cacheDOM();
        this.guideEl = this.container.querySelector('.silicon-guide');
        this.hasCustomGuideReadout = Boolean(profile.readout);
        this.sourceDiagLabels = this.container.querySelectorAll('.silicon-diagnostics .d-lbl');
        this.sourceDiagValues = this.container.querySelectorAll('.silicon-diagnostics .d-val');
        this.readoutLabels = this.container.querySelectorAll('.silicon-readout dt');
        this.readoutValues = this.container.querySelectorAll('.silicon-readout dd');
        this.syncReadout();
    }
}