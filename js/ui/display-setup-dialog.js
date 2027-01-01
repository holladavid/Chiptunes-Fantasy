// === js/ui/display-setup-dialog.js ===
// =========================================================
// CRT SHADOW MASK & PHOSPHOR OSCILLOSCOPE CALIBRATION DECK
// Responsives Hardware-Setup-Panel mit Live-Vorschau,
// A/B-Werksvergleich und Touch-Fadern für alle Viewports.
// =========================================================

import {
    CRT_BOUNDS,
    CRT_DEFAULTS,
    EMU_BOUNDS,
    EMU_DEFAULTS,
    OSC_BOUNDS,
    OSC_DEFAULTS,
    displaySettings,
    SYSTEM_CRT_PRESETS
} from '../visuals/display-settings.js';

const CRT_PRESET_OPTIONS = Object.freeze([
    { id: 'default', label: 'FACTORY' },
    { id: 'auto', label: 'AUTO SYS' },
    { id: 'rgb', label: '1084S RGB' },
    { id: 'composite', label: '1702 COMP' },
    { id: 'grille', label: 'TRINITRON' },
    { id: 'delta', label: 'DELTA' }
]);

const CRT_PRESET_LABELS = Object.freeze({
    default: 'FACTORY',
    rgb: '1084S RGB',
    composite: '1702 COMP',
    grille: 'TRINITRON',
    delta: 'DELTA',
    custom: 'CUSTOM'
});

const CRT_ENUM_GROUPS = Object.freeze([
    {
        key: 'maskType',
        label: 'MASK',
        options: [
            { value: 'slot', label: 'SLOT' },
            { value: 'delta', label: 'DELTA' },
            { value: 'grille', label: 'GRILLE' }
        ]
    },
    {
        key: 'scanlineRows',
        label: 'SCAN',
        numeric: true,
        options: [
            { value: '1', label: '1X' },
            { value: '2', label: '2X' }
        ]
    },
    {
        key: 'quality',
        label: 'GPU',
        options: [
            { value: 'off', label: 'OFF' },
            { value: 'low', label: 'LOW' },
            { value: 'medium', label: 'MED' },
            { value: 'high', label: 'HIGH' }
        ]
    }
]);

const percent = v => `${Math.round(v * 100)}%`;
const pixels = digits => v => `${v.toFixed(digits)} px`;
const times = v => `${v.toFixed(2)}x`;

// Grenzen und Schrittweiten stehen in display-settings.js
const CRT_SLIDER_SPECS = Object.freeze([
    { key: 'pitch', label: 'MASK PITCH', format: pixels(1) },
    { key: 'maskStrength', label: 'MASK DEPTH', format: percent },
    { key: 'scanlineStrength', label: 'SCANLINES', format: percent },
    { key: 'beamBlur', label: 'BEAM BLUR', format: pixels(2) },
    { key: 'halation', label: 'HALATION', format: percent, blockedBy: crt => (crt.quality !== 'high' ? 'HIGH ONLY' : '') },
    { key: 'convergence', label: 'R/B DRIFT', format: pixels(1) },
    { key: 'curvature', label: 'TUBE CURVE', format: v => (v <= 0.0005 ? 'FLAT' : `${(v * 100).toFixed(1)}%`) },
    { key: 'vignette', label: 'VIGNETTE', format: percent },
    { key: 'contrast', label: 'CONTRAST', format: times }
]);

const OSC_ENUM_GROUPS = Object.freeze([
    {
        key: 'beamMode',
        label: 'BEAM FX',
        options: [
            { value: 'sparks', label: 'SPARKS' },
            { value: 'spot', label: 'SPOT' },
            { value: 'off', label: 'OFF' }
        ]
    },
    {
        key: 'triggerMode',
        label: 'TRIGGER',
        options: [
            { value: 'auto', label: 'AUTO' },
            { value: 'free', label: 'FREE' }
        ]
    },
    {
        key: 'phosphorTint',
        label: 'PHOSPHOR',
        options: [
            { value: 'system', label: 'SYS' },
            { value: 'p31', label: 'P31' },
            { value: 'p11', label: 'P11' },
            { value: 'amber', label: 'AMBER' }
        ]
    },
    {
        key: 'gainMode',
        label: 'V/DIV',
        options: [
            { value: 'auto', label: 'AUTO' },
            { value: 'fixed', label: 'FIX' }
        ]
    }
]);

const OSC_SLIDER_SPECS = Object.freeze([
    { key: 'gain', label: 'V/DIV GAIN', format: times },
    { key: 'timeWindowMs', label: 'TIME/DIV', format: v => `${(v / 10).toFixed(1)} ms` }, // zehn Felder in der Breite
    { key: 'sparkCount', label: 'PARTICLES', format: v => String(Math.round(v)), blockedBy: osc => (osc.beamMode !== 'sparks' ? 'SPARKS ONLY' : '') },
    { key: 'persistence', label: 'PERSISTENCE', format: percent },
    { key: 'bloom', label: 'PHOSPHOR GLOW', format: percent },
    { key: 'graticule', label: 'GRATICULE', format: v => (v <= 0.005 ? 'OFF' : percent(v)) }
]);

const EMU_ENUM_GROUPS = Object.freeze([
    {
        key: 'dseRefreshDivisor',
        label: 'DSE RATE (HZ)',
        numeric: true,
        wide: true,
        options: [
            { value: '1', label: '50' },
            { value: '2', label: '25' },
            { value: '3', label: '16.7' },
            { value: '4', label: '12.5' }
        ]
    },
    {
        key: 'tensionSpeed',
        label: 'TENSION',
        options: [
            { value: 'slow', label: 'SLOW' },
            { value: 'normal', label: 'NORM' },
            { value: 'fast', label: 'FAST' }
        ]
    },
    {
        key: 'showLimitBar',
        label: 'LIMIT BAR',
        boolean: true,
        options: [
            { value: 'false', label: 'OFF' },
            { value: 'true', label: 'ON' }
        ]
    }
]);

const EMU_SLIDER_SPECS = Object.freeze([
    { key: 'sidTemperature', label: 'SID TEMP', format: v => `${Math.round(v)} °C`, blockedBy: (emu, system) => (system !== 'c64' ? 'C64 ONLY' : '') }
]);

const TABS = Object.freeze(['crt', 'osc', 'emu']);
const differs = (values, defaults) => Object.keys(defaults).some(key => values[key] !== defaults[key]);

function createElement(tag, className, textContent) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (textContent !== undefined) el.textContent = textContent;
    return el;
}

export class DisplaySetupDialog {
    constructor(options = {}) {
        this.root = options.root || document.getElementById('display-setup-dialog');
        this.triggerButton = options.triggerButton || document.getElementById('btn-display-setup');
        this.visualZone = options.visualZone || document.getElementById('visual-zone');
        this.playbackBar = options.playbackBar || document.getElementById('playback-bar');
        this.getSystem = typeof options.getSystem === 'function' ? options.getSystem : () => 'c64';
        this.isDemoActive = typeof options.isDemoActive === 'function' ? options.isDemoActive : () => false;
        this.isVisualFullscreen = typeof options.isVisualFullscreen === 'function' ? options.isVisualFullscreen : () => false;
        this.onOpenChange = typeof options.onOpenChange === 'function' ? options.onOpenChange : null;

        this.openFlag = false;
        this.activeTab = 'crt';
        this.returnFocusEl = null;

        this.crtPresetButtons = [];
        this.switches = { crt: [], osc: [], emu: [] };
        this.sliders = { crt: [], osc: [], emu: [] };

        if (!this.root) return;

        this.buildDOM();
        this.bindEvents();
        this.unsubscribe = displaySettings.subscribe(state => this.sync(state));
        this.sync();
    }

    buildDOM() {
        this.root.innerHTML = '';

        // --- Header ---
        const header = createElement('div', 'setup-deck-header');
        const titleGroup = createElement('div', 'setup-title-group');
        const title = createElement('h2', 'setup-deck-title', '> CRT & SCOPE CALIBRATION');
        title.id = 'display-setup-title';
        this.crtBadge = createElement('span', 'setup-status-badge', '[ WEBGL CRT ]');
        this.crtBadge.id = 'setup-crt-badge';
        titleGroup.append(title, this.crtBadge);

        const headerActions = createElement('div', 'setup-header-actions');

        this.abBtn = createElement('button', 'setup-action-btn setup-ab-btn');
        this.abBtn.type = 'button';
        this.abBtn.id = 'setup-btn-ab';
        this.abBtn.setAttribute('aria-pressed', 'false');
        this.abBtn.setAttribute('aria-keyshortcuts', 'B');
        this.abBtn.title = 'Live-Vergleich: Eigene Kalibrierung vs. Werkseinstellung [B]';
        this.abLed = createElement('i', 'setup-ab-led');
        this.abLed.setAttribute('aria-hidden', 'true');
        this.abLabel = createElement('span', '', 'A/B');
        this.abBtn.append(this.abLed, this.abLabel);
        this.abBtn.addEventListener('click', () => this.toggleBypass());

        this.resetBtn = createElement('button', 'setup-action-btn', '[ RESET ALL ]');
        this.resetBtn.type = 'button';
        this.resetBtn.id = 'setup-btn-reset';
        this.resetBtn.title = 'Alle CRT-, Oszi- und Emulationswerte auf Werkseinstellung zurücksetzen';

        this.closeBtn = createElement('button', 'setup-action-btn setup-close-btn', '[ CLOSE ]');
        this.closeBtn.type = 'button';
        this.closeBtn.id = 'setup-btn-close';
        this.closeBtn.setAttribute('aria-label', 'Einstellungsdialog schließen');

        headerActions.append(this.abBtn, this.resetBtn, this.closeBtn);
        header.append(titleGroup, headerActions);

        // --- Tab Bar (Mobile & schmale Fenster) ---
        const tabBar = createElement('div', 'setup-tab-bar');
        tabBar.setAttribute('role', 'tablist');
        tabBar.setAttribute('aria-label', 'Kalibrierungsbereich wählen');

        this.tabButtons = {
            crt: this.createTabButton('crt', '[ CRT ]', 'setup-section-crt'),
            osc: this.createTabButton('osc', '[ SCOPE ]', 'setup-section-osc'),
            emu: this.createTabButton('emu', '[ EMU ]', 'setup-section-emu')
        };
        tabBar.append(this.tabButtons.crt, this.tabButtons.osc, this.tabButtons.emu);
        tabBar.addEventListener('keydown', event => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!step) return;
            event.preventDefault();
            this.setActiveTab(TABS[(TABS.indexOf(this.activeTab) + step + TABS.length) % TABS.length]);
            this.tabButtons[this.activeTab].focus();
        });

        // --- A/B Bypass Statusleiste ---
        this.bypassBanner = createElement(
            'div',
            'setup-bypass-banner hidden',
            'A/B COMPARE: WERKSEINSTELLUNG AUF STAGE AKTIV · REGLER BEWEGEN ODER [B] FÜR EIGENE KALIBRIERUNG'
        );
        this.bypassBanner.setAttribute('role', 'status');

        // --- Body ---
        const body = createElement('div', 'setup-deck-body');
        this.deckBody = body;
        const crtSection = this.buildCrtSection();
        const oscSection = this.buildOscSection();
        const emuSection = this.buildEmuSection();
        body.append(crtSection, oscSection, emuSection);

        this.root.append(header, tabBar, this.bypassBanner, body);
        this.setActiveTab(this.activeTab);
    }

    createTabButton(tabId, label, controlsId) {
        const btn = createElement('button', 'setup-tab-btn', label);
        btn.type = 'button';
        btn.id = `setup-tab-${tabId}`;
        btn.dataset.setupTab = tabId;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-controls', controlsId);
        btn.setAttribute('aria-selected', String(tabId === this.activeTab));
        btn.addEventListener('click', () => this.setActiveTab(tabId));
        return btn;
    }

    buildCrtSection() {
        const section = createElement('section', 'setup-section setup-section-crt');
        section.id = 'setup-section-crt';
        section.setAttribute('aria-labelledby', 'setup-heading-crt');
        this.crtSection = section;

        const headingRow = createElement('div', 'setup-section-head');
        const heading = createElement('h3', 'setup-section-heading', '> CRT SHADOW MASK');
        heading.id = 'setup-heading-crt';
        this.presetIndicator = createElement('span', 'setup-preset-indicator', 'FACTORY');
        headingRow.append(heading, this.presetIndicator);

        this.fallbackNote = createElement(
            'p',
            'setup-fallback-note hidden',
            'WebGL CRT-Shader nicht aktiv – CSS-Fallback läuft. Oszilloskop-Regler sind voll aktiv.'
        );

        // Monitor Presets
        const presetBlock = createElement('div', 'setup-control-block');
        const presetLabel = createElement('span', 'setup-group-label', 'MONITOR PRESET');
        const presetRow = createElement('div', 'setup-preset-row');
        for (const preset of CRT_PRESET_OPTIONS) {
            const btn = createElement('button', 'setup-chip-btn', preset.label);
            btn.type = 'button';
            btn.dataset.crtPreset = preset.id;
            btn.setAttribute('aria-pressed', 'false');
            btn.addEventListener('click', () => {
                displaySettings.setCrtPreset(preset.id, this.getSystem());
            });
            this.crtPresetButtons.push(btn);
            presetRow.appendChild(btn);
        }
        presetBlock.append(presetLabel, presetRow);

        const update = patch => displaySettings.updateCrt(patch, this.getSystem());
        const segmentedGrid = this.buildSwitches('crt', CRT_ENUM_GROUPS, update);
        const slidersGrid = this.buildSliders('crt', CRT_SLIDER_SPECS, CRT_BOUNDS, CRT_DEFAULTS, update);

        section.append(headingRow, this.fallbackNote, presetBlock, segmentedGrid, slidersGrid);
        return section;
    }

    buildOscSection() {
        const section = createElement('section', 'setup-section setup-section-osc');
        section.id = 'setup-section-osc';
        section.setAttribute('aria-labelledby', 'setup-heading-osc');
        this.oscSection = section;

        const headingRow = createElement('div', 'setup-section-head');
        const heading = createElement('h3', 'setup-section-heading', '> PHOSPHOR OSCILLOSCOPE');
        heading.id = 'setup-heading-osc';
        this.oscResetBtn = this.createSectionReset('Oszilloskop', () => displaySettings.resetOsc());
        headingRow.append(heading, this.oscResetBtn);
        this.oscNote = createElement('p', 'setup-hint hidden', 'Die Demo läuft. Den Strahl siehst du erst wieder nach STOP DEMO.');

        const update = patch => displaySettings.updateOsc(patch);
        const segmentedGrid = this.buildSwitches('osc', OSC_ENUM_GROUPS, update);
        const slidersGrid = this.buildSliders('osc', OSC_SLIDER_SPECS, OSC_BOUNDS, OSC_DEFAULTS, update);

        section.append(headingRow, this.oscNote, segmentedGrid, slidersGrid);
        return section;
    }

    buildEmuSection() {
        const section = createElement('section', 'setup-section setup-section-emu');
        section.id = 'setup-section-emu';
        section.setAttribute('aria-labelledby', 'setup-heading-emu');
        this.emuSection = section;

        const headingRow = createElement('div', 'setup-section-head');
        const heading = createElement('h3', 'setup-section-heading', '> EMULATION & TIMING');
        heading.id = 'setup-heading-emu';
        this.emuResetBtn = this.createSectionReset('Emulation', () => displaySettings.resetEmu());
        headingRow.append(heading, this.emuResetBtn);

        const update = patch => displaySettings.updateEmu(patch);
        const segmentedGrid = this.buildSwitches('emu', EMU_ENUM_GROUPS, update);
        const slidersGrid = this.buildSliders('emu', EMU_SLIDER_SPECS, EMU_BOUNDS, EMU_DEFAULTS, update);
        this.emuNote = createElement('p', 'setup-hint', 'Rate, Spannung und Limit Bar wirken, sobald die Demo läuft.');

        section.append(headingRow, segmentedGrid, this.emuNote, slidersGrid);
        return section;
    }

    // Zeigt FACTORY, solange nichts verstellt ist, sonst setzt ein Klick nur diesen Bereich zurück.
    createSectionReset(name, onReset) {
        const btn = createElement('button', 'setup-preset-indicator setup-section-reset', 'FACTORY');
        btn.type = 'button';
        btn.title = `${name}: alle Werte auf Werkseinstellung`;
        btn.addEventListener('click', () => {
            onReset();
            btn.closest('.setup-section').querySelector('input').focus({ preventScroll: true }); // der Knopf ist jetzt gesperrt
        });
        return btn;
    }

    buildSwitches(section, groups, update) {
        const grid = createElement('div', 'setup-segmented-grid');
        for (const group of groups) {
            const groupEl = createElement('div', `setup-segment-group${group.wide ? ' setup-segment-group-wide' : ''}`);
            groupEl.setAttribute('role', 'group');
            groupEl.setAttribute('aria-label', group.label);
            const row = createElement('div', 'setup-segment-row');
            for (const { value, label } of group.options) {
                const btn = createElement('button', 'setup-seg-btn', label);
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    update({ [group.key]: group.boolean ? value === 'true' : (group.numeric ? Number(value) : value) });
                });
                this.switches[section].push({ key: group.key, value, btn });
                row.appendChild(btn);
            }
            groupEl.append(createElement('span', 'setup-group-label', group.label), row);
            grid.appendChild(groupEl);
        }
        return grid;
    }

    buildSliders(section, specs, bounds, defaults, update) {
        const grid = createElement('div', `setup-sliders-grid setup-sliders-${section}`);
        for (const spec of specs) {
            const entry = this.createSliderField(section, spec, bounds[spec.key], defaults[spec.key], value => update({ [spec.key]: value }));
            this.sliders[section].push(entry);
            grid.appendChild(entry.field);
        }
        return grid;
    }

    createSliderField(prefix, spec, { min, max, step }, factory, onInput) {
        const field = createElement('div', 'setup-slider-field');
        const input = createElement('input', 'setup-slider-input');
        Object.assign(input, { type: 'range', id: `setup-${prefix}-${spec.key}`, min, max, step });
        input.title = 'Doppelklick setzt diesen Regler auf Werkseinstellung zurück';
        input.addEventListener('input', () => {
            const parsed = Number.parseFloat(input.value);
            if (Number.isFinite(parsed)) onInput(parsed);
        });
        input.addEventListener('dblclick', () => {
            if (!input.disabled) onInput(factory);
        });

        const metaRow = createElement('div', 'setup-slider-meta');
        const label = createElement('label', 'setup-slider-label', spec.label);
        label.htmlFor = input.id;
        // Der Messwert ist zugleich der Knopf zurück zum Werkswert, auch für Finger und Tastatur.
        const readout = createElement('button', 'setup-slider-value');
        readout.type = 'button';
        readout.title = `Zurück auf ${spec.format(factory)}`;
        readout.setAttribute('aria-label', `${spec.label}: zurück auf ${spec.format(factory)}`);
        readout.addEventListener('click', () => {
            onInput(factory);
            input.focus({ preventScroll: true }); // der Knopf ist jetzt gesperrt
        });
        metaRow.append(label, readout);

        const inputWrap = createElement('div', 'setup-slider-track-wrap');
        inputWrap.appendChild(input);
        field.append(metaRow, inputWrap);
        return { spec, factory, field, input, readout };
    }

    bindEvents() {
        this.triggerButton?.addEventListener('click', () => this.toggle());
        this.closeBtn?.addEventListener('click', () => this.close());
        this.resetBtn?.addEventListener('click', () => displaySettings.resetAll());

        this.handleWindowResize = () => {
            if (this.openFlag) this.updateDesktopBounds();
        };
        window.addEventListener('resize', this.handleWindowResize);

        if (typeof ResizeObserver === 'function' && this.playbackBar) {
            this.layoutObserver = new ResizeObserver(() => {
                if (this.openFlag) this.updateDesktopBounds();
            });
            this.layoutObserver.observe(this.playbackBar);
            if (this.visualZone) this.layoutObserver.observe(this.visualZone);
        }
    }

    setActiveTab(tabId) {
        this.activeTab = TABS.includes(tabId) ? tabId : 'crt';
        const sections = {
            crt: this.crtSection,
            osc: this.oscSection,
            emu: this.emuSection
        };
        for (const id of TABS) {
            const active = this.activeTab === id;
            this.tabButtons[id]?.classList.toggle('active', active);
            this.tabButtons[id]?.setAttribute('aria-selected', String(active));
            this.tabButtons[id]?.setAttribute('tabindex', active ? '0' : '-1');
            sections[id]?.classList.toggle('is-active-tab', active);
        }
    }

    isOpen() {
        return this.openFlag;
    }

    toggleBypass() {
        displaySettings.setBypassed(!displaySettings.isBypassed());
    }

    open() {
        if (!this.root || this.openFlag) return;
        this.returnFocusEl = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : this.triggerButton;
        this.openFlag = true;

        document.body.classList.add('setup-open');
        this.updateHostMount();
        this.root.classList.remove('hidden');
        this.root.setAttribute('aria-hidden', 'false');
        this.triggerButton?.setAttribute('aria-expanded', 'true');
        this.sync();

        requestAnimationFrame(() => {
            if (!this.openFlag) return;
            this.updateDesktopBounds();
            this.closeBtn?.focus({ preventScroll: true });
        });
        this.onOpenChange?.(true);
    }

    close({ restoreFocus = true } = {}) {
        if (!this.root || !this.openFlag) return;
        displaySettings.setBypassed(false);
        this.openFlag = false;

        document.body.classList.remove('setup-open');
        this.root.classList.add('hidden');
        this.root.setAttribute('aria-hidden', 'true');
        this.triggerButton?.setAttribute('aria-expanded', 'false');

        if (this.root.parentElement !== document.body) {
            document.body.appendChild(this.root);
        }
        this.root.classList.remove('in-stage-fullscreen');

        if (restoreFocus) {
            const target = (this.returnFocusEl?.isConnected && this.returnFocusEl.getClientRects().length > 0)
                ? this.returnFocusEl
                : this.triggerButton;
            target?.focus({ preventScroll: true });
        }
        this.returnFocusEl = null;
        this.onOpenChange?.(false);
    }

    toggle() {
        if (this.openFlag) this.close();
        else this.open();
    }

    handleViewportChange() {
        if (!this.openFlag) return;
        this.updateHostMount();
        this.sync();
    }

    updateHostMount() {
        if (!this.root) return;
        const fullscreen = Boolean(this.isVisualFullscreen());
        const targetParent = (fullscreen && this.visualZone) ? this.visualZone : document.body;

        if (this.root.parentElement !== targetParent) {
            const focusedChild = this.root.contains(document.activeElement)
                ? document.activeElement
                : null;
            targetParent.appendChild(this.root);
            if (focusedChild instanceof HTMLElement) {
                focusedChild.focus({ preventScroll: true });
            }
        }

        this.root.classList.toggle('in-stage-fullscreen', fullscreen);
        this.updateDesktopBounds();
    }

    updateDesktopBounds() {
        if (!this.root || !this.openFlag || this.isVisualFullscreen()) return;
        const anchor = this.playbackBar || this.visualZone;
        if (!anchor) return;
        const rect = anchor.getBoundingClientRect();
        if (rect.height <= 0) return;

        const minDeckHeight = 250;
        const maxTop = Math.max(120, window.innerHeight - minDeckHeight);
        const top = Math.min(maxTop, Math.max(0, Math.round(rect.bottom + 8)));
        this.root.style.setProperty('--setup-deck-top', `${top}px`);
    }

    sync(state = displaySettings.getState()) {
        if (!this.root) return;
        const system = this.getSystem();
        // Im A/B-Bypass zeigen die Regler weiterhin die eigene Kalibrierung,
        // während die Stage live auf Factory Defaults schaltet.
        const shownCrt = state.crtPreset === 'auto'
            ? displaySettings.getPresetCrt('auto', system)
            : state.crt;
        const shownOsc = state.osc;
        const crtAvailable = Boolean(state.crtAvailable);
        const crtOff = shownCrt.quality === 'off';
        const isBypassed = Boolean(state.bypassed);

        if (this.abBtn) {
            this.abBtn.classList.toggle('is-bypassed', isBypassed);
            this.abBtn.setAttribute('aria-pressed', String(isBypassed));
        }
        if (this.abLabel) {
            this.abLabel.textContent = isBypassed ? 'ORIG' : 'A/B';
        }
        if (this.bypassBanner) {
            this.bypassBanner.classList.toggle('hidden', !isBypassed);
        }
        this.deckBody?.classList.toggle('is-bypassed', isBypassed);

        if (this.crtBadge) {
            if (!crtAvailable) {
                this.crtBadge.textContent = '[ CSS FALLBACK ]';
                this.crtBadge.dataset.status = 'fallback';
            } else if (crtOff) {
                this.crtBadge.textContent = '[ SHADER OFF · CSS ]';
                this.crtBadge.dataset.status = 'ready';
            } else if (shownCrt.quality !== 'high') {
                this.crtBadge.textContent = `[ WEBGL · ${shownCrt.quality.toUpperCase()} ]`;
                this.crtBadge.dataset.status = 'ready';
            } else {
                this.crtBadge.textContent = '[ WEBGL CRT ]';
                this.crtBadge.dataset.status = 'ready';
            }
        }

        if (this.fallbackNote) {
            this.fallbackNote.classList.toggle('hidden', crtAvailable);
        }

        if (this.presetIndicator) {
            let presetText;
            if (state.crtPreset === 'auto') {
                const sysTarget = SYSTEM_CRT_PRESETS[system] || 'rgb';
                presetText = `AUTO (${system.toUpperCase()} · ${CRT_PRESET_LABELS[sysTarget]})`;
            } else {
                presetText = CRT_PRESET_LABELS[state.crtPreset] || 'CUSTOM';
            }
            this.presetIndicator.textContent = (crtAvailable && crtOff) ? `${presetText} · OFF` : presetText;
        }

        for (const btn of this.crtPresetButtons) {
            const isActive = btn.dataset.crtPreset === state.crtPreset;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
            btn.disabled = !crtAvailable || crtOff;
        }

        const shownEmu = state.emu || EMU_DEFAULTS;
        this.syncSwitches('crt', shownCrt, key => !crtAvailable || (crtOff && key !== 'quality'));
        this.syncSwitches('osc', shownOsc);
        this.syncSwitches('emu', shownEmu);
        this.syncSliders('crt', shownCrt, system, !crtAvailable || crtOff, state.crtPreset === 'custom');
        this.syncSliders('osc', shownOsc, system);
        this.syncSliders('emu', shownEmu, system);

        for (const [btn, values, defaults] of [[this.oscResetBtn, shownOsc, OSC_DEFAULTS], [this.emuResetBtn, shownEmu, EMU_DEFAULTS]]) {
            const isCustom = differs(values, defaults);
            btn.textContent = isCustom ? '[ RESET ]' : 'FACTORY';
            btn.disabled = !isCustom;
        }
        const isDemo = this.isDemoActive();
        this.oscNote.classList.toggle('hidden', !isDemo);
        this.emuNote.classList.toggle('hidden', isDemo);
    }

    syncSwitches(section, values, isDisabled = () => false) {
        for (const { key, value, btn } of this.switches[section]) {
            const isActive = value === String(values[key]);
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', String(isActive));
            btn.disabled = isDisabled(key);
        }
    }

    // marksChanges: Bei einem fertigen Monitor-Profil weicht jeder Regler vom Werk ab, ohne verstellt zu sein.
    syncSliders(section, values, system, isOff = false, marksChanges = true) {
        for (const { spec, factory, field, input, readout } of this.sliders[section]) {
            const value = values[spec.key];
            if (Math.abs(Number.parseFloat(input.value) - value) > 1e-6) input.value = String(value);
            const blocked = isOff ? '' : (spec.blockedBy?.(values, system) || '');
            const isDisabled = isOff || blocked !== '';
            const isChanged = marksChanges && !isDisabled && Math.abs(value - factory) > 1e-6;
            input.disabled = isDisabled;
            field.classList.toggle('is-disabled', isDisabled);
            field.classList.toggle('is-changed', isChanged);
            readout.textContent = blocked || spec.format(value);
            readout.disabled = !isChanged;
            input.setAttribute('aria-valuetext', readout.textContent);
        }
    }

    dispose() {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }
        window.removeEventListener('resize', this.handleWindowResize);
        this.layoutObserver?.disconnect();
        this.close({ restoreFocus: false });
    }
}