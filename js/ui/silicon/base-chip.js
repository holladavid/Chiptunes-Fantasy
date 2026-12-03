// === js/ui/silicon/base-chip.js ===
// =========================================================
// LIVING SILICON BASE CLASS
// Provides shared physical modeling tools (Pins, Buses, Glow)
// =========================================================

const SVG_NS = 'http://www.w3.org/2000/svg';

const PIN_STDS = [1.6, 2.6, 3.6];
const STAGE_STDS = [1.8, 2.7, 3.6];
const WIRE_SPECS = [
    { std: 1.4, layers: 2 },
    { std: 2.1, layers: 3 },
    { std: 2.8, layers: 3 }
];
const PACKET_SPECS = [
    { std: 1.8, layers: 2 },
    { std: 2.5, layers: 2 },
    { std: 3.2, layers: 3 }
];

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

function appendStrokeGlowFilter(defs, id, region, std, mergeLayers = 2) {
    if (defs.querySelector(`#${id}`)) return;

    const filter = createSvgEl('filter', {
        id,
        'color-interpolation-filters': 'sRGB',
        ...region
    });

    filter.appendChild(createSvgEl('feGaussianBlur', {
        in: 'SourceGraphic',
        stdDeviation: std.toFixed(2),
        result: 'blur'
    }));

    const merge = createSvgEl('feMerge');
    for (let i = 0; i < mergeLayers; i++) {
        merge.appendChild(createSvgEl('feMergeNode', { in: 'blur' }));
    }
    merge.appendChild(createSvgEl('feMergeNode', { in: 'SourceGraphic' }));
    filter.appendChild(merge);

    defs.appendChild(filter);
}

export class BaseChip {
    constructor(container) {
        this.container = container;
        this.cache = {};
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
            x: '-40%',
            y: '-40%',
            width: '180%',
            height: '180%'
        };

        const vbPad = Math.ceil(24 * scale);
        const vbRegion = {
            filterUnits: 'userSpaceOnUse',
            x: rawVbX - vbPad,
            y: rawVbY - vbPad,
            width: rawVbW + vbPad * 2,
            height: rawVbH + vbPad * 2
        };

        for (let i = 0; i < 3; i++) {
            const tier = i + 1;
            appendFloodGlowFilter(defs, `silicon-glow-pin-${tier}`, pinRegion, PIN_STDS[i] * scale, 'silicon-glow-flood-text', '#ffffff', 1);
            appendFloodGlowFilter(defs, `silicon-glow-stage-${tier}`, boxRegion, STAGE_STDS[i] * scale, 'silicon-glow-flood-active', '#ff8800', 2);
            appendFloodGlowFilter(defs, `silicon-glow-stage-vb-${tier}`, vbRegion, STAGE_STDS[i] * scale, 'silicon-glow-flood-active', '#ff8800', 2);

            appendStrokeGlowFilter(defs, `silicon-glow-wire-${tier}`, boxRegion, WIRE_SPECS[i].std * scale, WIRE_SPECS[i].layers);
            appendStrokeGlowFilter(defs, `silicon-glow-packet-${tier}`, boxRegion, PACKET_SPECS[i].std * scale, PACKET_SPECS[i].layers);

            appendStrokeGlowFilter(defs, `silicon-glow-wire-vb-${tier}`, vbRegion, WIRE_SPECS[i].std * scale, WIRE_SPECS[i].layers);
            appendStrokeGlowFilter(defs, `silicon-glow-packet-vb-${tier}`, vbRegion, PACKET_SPECS[i].std * scale, PACKET_SPECS[i].layers);
        }

        svg._siliconGlowReady = true;
        return defs;
    }

    getBusGlowFilterId(el, isPacket, tier) {
        const svg = el.ownerSVGElement;
        if (!svg) return null;
        const defs = this.ensureSvgGlowDefs(svg);
        if (!defs) return null;

        if (el._busGlowIds) {
            return el._busGlowIds[tier - 1];
        }

        const kind = isPacket ? 'packet' : 'wire';
        let bbox = null;
        try {
            bbox = el.getBBox();
        } catch (_) {
            bbox = null;
        }

        if (!bbox || (bbox.width === 0 && bbox.height === 0)) {
            return `silicon-glow-${kind}-vb-${tier}`;
        }

        if (bbox.width >= 48 && bbox.height >= 48) {
            el._busGlowIds = [
                `silicon-glow-${kind}-1`,
                `silicon-glow-${kind}-2`,
                `silicon-glow-${kind}-3`
            ];
            return el._busGlowIds[tier - 1];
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

        const specs = isPacket ? PACKET_SPECS : WIRE_SPECS;
        const ids = [];
        for (let i = 0; i < 3; i++) {
            const id = `silicon-glow-${kind}-u-${regionKey}-${i + 1}`;
            appendStrokeGlowFilter(defs, id, region, specs[i].std * scale, specs[i].layers);
            ids.push(id);
        }

        el._busGlowIds = ids;
        return ids[tier - 1];
    }

    getStageGlowFilterId(el, tier) {
        const svg = el.ownerSVGElement;
        if (!svg) return null;
        const defs = this.ensureSvgGlowDefs(svg);
        if (!defs) return null;

        if (el._stageGlowIds) {
            return el._stageGlowIds[tier - 1];
        }

        let bbox = null;
        try {
            bbox = el.getBBox();
        } catch (_) {
            bbox = null;
        }

        if (!bbox || (bbox.width === 0 && bbox.height === 0)) {
            return `silicon-glow-stage-vb-${tier}`;
        }

        if (bbox.width >= 48 && bbox.height >= 48) {
            el._stageGlowIds = [
                'silicon-glow-stage-1',
                'silicon-glow-stage-2',
                'silicon-glow-stage-3'
            ];
            return el._stageGlowIds[tier - 1];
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

        const ids = [];
        for (let i = 0; i < 3; i++) {
            const id = `silicon-glow-stage-u-${regionKey}-${i + 1}`;
            appendFloodGlowFilter(defs, id, region, STAGE_STDS[i] * scale, 'silicon-glow-flood-active', '#ff8800', 2);
            ids.push(id);
        }

        el._stageGlowIds = ids;
        return ids[tier - 1];
    }

    setElementSvgFilter(el, filterId) {
        if (!el) return;
        if (filterId) {
            const val = `url(#${filterId})`;
            if (el._svgFilterVal !== val) {
                el._svgFilterVal = val;
                el.setAttribute('filter', val);
            }
        } else if (el._svgFilterVal) {
            el._svgFilterVal = '';
            el.removeAttribute('filter');
        }
    }

    updateBusFlow(el, volume) {
        if (!el) return;
        const wire = el._wire !== undefined
            ? el._wire
            : (el._wire = (el.previousElementSibling && (el.previousElementSibling.classList.contains('silicon-bus-wire') || el.previousElementSibling.classList.contains('sid-bus-wire'))) ? el.previousElementSibling : null);

        if (volume <= 0.04) {
            if (el._busQuant === 0) return;
            el._busQuant = 0;
            el.style.opacity = '0';
            this.setElementSvgFilter(el, null);
            if (wire) {
                wire.style.stroke = 'var(--text-color)';
                wire.style.opacity = '0.20';
                this.setElementSvgFilter(wire, null);
            }
            return;
        }

        const quant = Math.max(1, Math.min(20, Math.round(volume * 20)));
        if (el._busQuant === quant) return;
        el._busQuant = quant;

        const norm = quant / 20;
        const tier = quant <= 6 ? 1 : (quant <= 13 ? 2 : 3);

        // 1. Traveling Discrete Energy Packet (Photon)
        el.style.opacity = Math.min(1.0, 0.25 + norm * 0.75);
        this.setElementSvgFilter(el, this.getBusGlowFilterId(el, true, tier));

        // 2. Base Circuit Wire Gentle Glow in System Color (C64 Blue, Amiga Orange, Atari Green)
        if (wire) {
            wire.style.stroke = 'var(--bus-active-color)';
            wire.style.opacity = Math.min(0.85, 0.35 + norm * 0.50);
            this.setElementSvgFilter(wire, this.getBusGlowFilterId(wire, false, tier));
        }
    }

    updatePinGlow(el, val) {
        if (!el) return;
        const quant = val > 0.1 ? Math.max(1, Math.min(10, Math.round(val * 10))) : 0;
        if (el._pinQuant === quant) return;
        el._pinQuant = quant;

        if (quant > 0) {
            el.style.fill = 'var(--highlight-color)';
            const tier = quant <= 3 ? 1 : (quant <= 6 ? 2 : 3);
            this.ensureSvgGlowDefs(el.ownerSVGElement);
            this.setElementSvgFilter(el, `silicon-glow-pin-${tier}`);
        } else {
            el.style.fill = 'var(--panel-text)';
            this.setElementSvgFilter(el, null);
        }
    }

    updateStageGlow(el, val) {
        if (!el) return;
        const tier = val > 0.1 ? (val <= 0.4 ? 1 : (val <= 0.75 ? 2 : 3)) : 0;
        if (el._stageTier === tier) return;
        el._stageTier = tier;

        if (tier > 0) {
            this.setElementSvgFilter(el, this.getStageGlowFilterId(el, tier));
        } else {
            this.setElementSvgFilter(el, null);
        }
    }

    // Muss von Kind-Klassen überschrieben werden
    getSvg() { return ''; }
    getChassisClass() { return ''; }
    getSidePanelHTML() { return ''; }
    cacheDOM() {}
    update(vols, regs, t, telemetry) {}

    getGuideProfile() {
        const profiles = {
            Sid6581: {
                labels: ['PAL CLK', '$D418 BUS', 'VCF MODE', 'MODEL TEMP'],
                values: ['0.985 MHz', 'STANDBY', 'STANDBY', '55°C SIM'],
                stages: ['OSC 1–3', 'VCF', 'VCA', 'AUDIO OUT'],
                description: 'Three oscillators feed the multimode filter and master VCA. Bright buses reveal active routing; envelope phases and filter values follow the emulated SID registers.',
                diagramLabel: 'MOS 6581 SID Oszillatoren, Hüllkurven, Filter und Audioausgang'
            },
            Paula8364: {
                labels: ['PAL CLK', 'DMACON', 'ZOH DAC', 'LED FILT'],
                values: ['3.54 MHz', '0/4 CH', 'STANDBY', 'STANDBY'],
                stages: ['DMA 0–3', 'ZOH DAC', 'RC + LED', 'L / R OUT'],
                description: 'Four DMA voices feed the zero-order-hold DACs and the Amiga 500 filter stage. Channel states, output scopes and filter telemetry mirror the active Paula registers.',
                diagramLabel: 'MOS 8364 Paula DMA-Kanäle, DACs, Filter und Stereoausgang'
            },
            Ym2149: {
                labels: ['ST CLK', 'MIX R07', 'HEG/DIGI', 'SUM LEVEL'],
                values: ['2.00 MHz', 'STANDBY', 'STANDBY', 'STANDBY'],
                stages: ['TONE A–C', 'MIX + HEG', 'LOG DAC', 'BOARD OUT'],
                description: 'Tone and noise sources pass through the mixer, hardware envelope and logarithmic DACs. Digidrum activity and board-level output remain visible in the same signal chain.',
                diagramLabel: 'Yamaha YM2149 Tonquellen, Mixer, Hüllkurve und Ausgangsstufe'
            }
        };
        return profiles[this.constructor.name] || {
            labels: ['CLOCK', 'BUS', 'REGS', 'PWR'],
            values: ['1.00 MHz', 'STANDBY', '16', 'NOMINAL'],
            stages: ['INPUT', 'CORE', 'MIX', 'OUTPUT'],
            description: 'Live telemetry follows the emulated audio signal from its sources to the hardware output.',
            diagramLabel: 'Emulierter Audiochip und Signalfluss'
        };
    }

    syncReadout() {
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
        const readout = profile.labels.map((label, index) => `
            <div><dt>${label}</dt><dd>${profile.values[index]}</dd></div>
        `).join('');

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
            </div>
            <details class="silicon-guide">
                <summary>&gt; SIGNAL GUIDE <span>LIVE READOUT</span></summary>
                <div class="silicon-guide-content">
                    <ol class="silicon-signal-flow" aria-label="Audio-Signalweg">
                        ${profile.stages.map(stage => `<li>${stage}</li>`).join('')}
                    </ol>
                    <p class="silicon-guide-copy">${profile.description}</p>
                    <dl class="silicon-readout" aria-label="Aktuelle Chip-Telemetrie">${readout}</dl>
                    <p class="silicon-guide-note">Values follow emulation telemetry; no synthetic demo animation.</p>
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
        }

        this.cacheDOM();
        this.sourceDiagLabels = this.container.querySelectorAll('.silicon-diagnostics .d-lbl');
        this.sourceDiagValues = this.container.querySelectorAll('.silicon-diagnostics .d-val');
        this.readoutLabels = this.container.querySelectorAll('.silicon-readout dt');
        this.readoutValues = this.container.querySelectorAll('.silicon-readout dd');
        this.syncReadout();
    }
}