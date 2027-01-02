// === js/visuals/visualizer.js ===
// =========================================================
// HIGH-PERFORMANCE RETROWAVE VISUALIZER MODULE
// Modulare DJ-Orchestrierung & Core UI Trennung (v1.2.0)
// =========================================================

import { AudibleChipState } from './audible-chip-state.js';
import { SceneDJ } from './scene-dj.js';
import { createCast } from './dse/casts.js';
import { ExhibitStage } from './museum/exhibit-stage.js';
import { FftAnalyzer } from './components/fft-analyzer.js';
import { Oscilloscope } from './components/oscilloscope.js';
import { CrtGlitch } from './components/crt-glitch.js';
import { CrtShadowMask } from './components/crt-shadow-mask.js';
import { displaySettings, toCrtMaskOptions } from './display-settings.js';

function getActiveSystemFromDOM() {
    if (document.body.classList.contains('theme-atari')) return 'atari';
    if (document.body.classList.contains('theme-amiga')) return 'amiga';
    return 'c64';
}

export function initVisuals(stateGetters, callbacks) {
    const canvas = document.getElementById('demo-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });

    // =========================================================
    // INITIALISIERUNG SCENE-DJ (Hardware Rebootable)
    // =========================================================
    let dss = null;
    let solo = null; // Name des Effekts, der allein auf der Bühne steht; null heißt Show

    let edition = 'fantasy'; // oder 'exact'; gilt für alle drei Rechner
    let casts = {};          // die Show und je Rechner eine Exact-Besetzung
    let castOnStage = 'fantasy';

    // Im Museum spielt statt der Show ein Exponat, oder es laufen die Monitore in der Halle.
    const exhibitStage = new ExhibitStage();
    let wall = null;

    function wireSiliconDJ() {
        dss = new SceneDJ();
        casts = { fantasy: createCast('fantasy') };
        castOnStage = 'fantasy';
        for (const dse of casts.fantasy) dss.registerDSE(dse);
        dss.setOptions(displaySettings.getEffectiveEmu());
    }

    wireSiliconDJ(); // Kaltstart beim Boot

    let currentCrtSystem = getActiveSystemFromDOM();

    // Core UI (Vom DJ unabhängig)
    const fft = new FftAnalyzer();
    let pixelRatio = 1; // Leinwandpixel je CSS-Pixel
    document.fonts?.ready.then(() => { fft.layoutKey = osc.colorKey = ''; }); // Beschriftung neu setzen, sobald die Schrift da ist
    const osc = new Oscilloscope(canvas.width, canvas.height, displaySettings.getEffectiveOsc());
    const glitch = new CrtGlitch(); // NEU: Instanziiert den Glitcher
    const visualZone = document.getElementById('visual-zone');
    let isCrtWebglAvailable = false;
    const syncCrtMaskVisibility = (effectiveCrt = displaySettings.getEffectiveCrt(currentCrtSystem)) => {
        visualZone?.classList.toggle('crt-mask-active', isCrtWebglAvailable && effectiveCrt.quality !== 'off');
    };

    displaySettings.setCrtAvailable(false);
    const crtMask = new CrtShadowMask(
        canvas,
        document.getElementById('crt-mask-canvas'),
        isAvailable => {
            isCrtWebglAvailable = isAvailable;
            displaySettings.setCrtAvailable(isAvailable);
            syncCrtMaskVisibility();
        },
        toCrtMaskOptions(displaySettings.getEffectiveCrt(currentCrtSystem))
    );

    const applyCrtOptions = (system = getActiveSystemFromDOM()) => {
        currentCrtSystem = system;
        const effectiveCrt = displaySettings.getEffectiveCrt(system);
        crtMask.setOptions(toCrtMaskOptions(effectiveCrt));
        syncCrtMaskVisibility(effectiveCrt);
    };

    const applyOscOptions = () => {
        osc.setOptions(displaySettings.getEffectiveOsc());
    };

    const applyEmuOptions = () => {
        dss?.setOptions(displaySettings.getEffectiveEmu());
    };

    displaySettings.subscribe((_state, meta) => {
        if (meta.reason === 'availability') return;
        if (meta.reason === 'osc') {
            applyOscOptions();
        } else if (meta.reason === 'crt') {
            applyCrtOptions(getActiveSystemFromDOM());
        } else if (meta.reason === 'emu') {
            applyEmuOptions();
        } else {
            applyOscOptions();
            applyCrtOptions(getActiveSystemFromDOM());
            applyEmuOptions();
        }
    });

    // Horcht auf den physischen Power-Cycle und flusht den RAM
    window.addEventListener('hardware-power-cycle', () => {
        wireSiliconDJ();
        const sys = getActiveSystemFromDOM();
        dss.forceSystemChange(sys);
        setSolo(solo);
        applyEdition(sys);
        if (sys !== currentCrtSystem) {
            currentCrtSystem = sys;
            if (displaySettings.getState().crtPreset === 'auto') {
                applyCrtOptions(sys);
            }
        }
        if (canvas.width > 0 && canvas.height > 0) {
            dss.resize(canvas.width, canvas.height); // Skalierung für neue DSEs wiederherstellen
        }
    });

    // --- INTERACTIVE GIMMICK STATE & TOGGLE ---
    let showGimmick = false;
    const logo = document.getElementById('brand-logo');
    let logoIdleTimer = null;

    const revealLogoAndRestartTimer = () => {
        if (!logo) return;
        clearTimeout(logoIdleTimer);
        logo.classList.remove('logo-idle');

        if (showGimmick) {
            logoIdleTimer = setTimeout(() => {
                if (showGimmick) logo.classList.add('logo-idle');
            }, 10000);
        }
    };

    // Ein Effekt, der auf dieser Maschine nicht läuft, hebt das Solo auf.
    function setSolo(name) {
        const before = solo;
        solo = dss.setSolo(name);
        if (solo !== before) callbacks.onSoloChange?.(solo);
    }

    // Die Exact-Besetzung entsteht erst, wenn jemand sie sehen will.
    function applyEdition(system = getActiveSystemFromDOM()) {
        const wantedCast = edition === 'exact' ? system : edition;
        if (wantedCast !== castOnStage) {
            casts[wantedCast] ??= createCast(edition, system);
            castOnStage = wantedCast;
            dss.setEdition(edition, casts[wantedCast]);
        }
        callbacks.onEditionChange?.(edition);
    }

    function setEdition(nextEdition) {
        edition = nextEdition;
        applyEdition();
    }

    // Einziger Schalter für den Scene-DJ: Logo, Bedienleisten und Taste D laufen hier zusammen.
    function setSceneDjActive(active) {
        const nextActive = Boolean(active);
        if (nextActive === showGimmick) return;
        showGimmick = nextActive;
        if (!showGimmick) {
            osc.clear();
            setSolo(null); // die nächste Demo beginnt mit der ganzen Show von Chiptunes Fantasy
            setEdition('fantasy');
        }

        if (logo) {
            // NEU: Klassenzuweisung für den systemgetreuen Glow
            logo.classList.toggle('demo-mode-active', showGimmick);
            logo.setAttribute('aria-pressed', String(showGimmick));
            revealLogoAndRestartTimer();

            logo.style.filter = 'brightness(2.0)';
            setTimeout(() => logo.style.filter = '', 100);
        }
        callbacks.onSceneDjChange?.(showGimmick);
    }

    if (logo) {
        logo.addEventListener('click', () => {
            if (callbacks.onSceneDjToggle) callbacks.onSceneDjToggle();
            else setSceneDjActive(!showGimmick);
        });
        visualZone?.addEventListener('pointermove', revealLogoAndRestartTimer);
        visualZone?.addEventListener('pointerdown', revealLogoAndRestartTimer);
        visualZone?.addEventListener('pointerup', revealLogoAndRestartTimer);
    }

    function resizeCanvas() {
        const clientWidth = canvas.clientWidth;
        const clientHeight = canvas.clientHeight;
        if (clientWidth <= 0 || clientHeight <= 0) {
            if (canvas.width !== 0 || canvas.height !== 0) {
                canvas.width = 0;
                canvas.height = 0;
            }
            return;
        }

        // Native HiDPI-Skalierung (gedeckelt auf 1..2x und max. 1920px Breite)
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
        const targetWidth = Math.round(clientWidth * dpr);
        const targetHeight = Math.round(clientHeight * dpr);
        const maxResolutionWidth = 1920;
        let scale = 1.0;

        if (targetWidth > maxResolutionWidth) {
            scale = maxResolutionWidth / targetWidth;
        }

        const newWidth = Math.max(1, Math.floor(targetWidth * scale));
        const newHeight = Math.max(1, Math.floor(targetHeight * scale));
        pixelRatio = newWidth / clientWidth;

        if (canvas.width !== newWidth || canvas.height !== newHeight) {
            canvas.width = newWidth;
            canvas.height = newHeight;
            osc.resize(newWidth, newHeight);
            dss.resize(newWidth, newHeight); // Resize ans DSE-Ökosystem leiten
            crtMask.resize(newWidth, newHeight);
        }
    }

    // Initialer Resize (Nachdem dss deklariert wurde!)
    resizeCanvas();
    if (typeof ResizeObserver === 'function') {
        const resizeObserver = new ResizeObserver(resizeCanvas);
        resizeObserver.observe(canvas);
    }
    window.addEventListener('resize', resizeCanvas);
    document.addEventListener('fullscreenchange', resizeCanvas);
    document.addEventListener('webkitfullscreenchange', resizeCanvas);

    const activeSilicon = document.getElementById('living-silicon-container');
    const bodyClassList = document.body.classList;
    const startTime = performance.now();
    let hudCounter = 0;
    let lastDrawTime = performance.now();
    const chip = new AudibleChipState();
    const lineup = { background: null, floor: null, foreground: null }; // Effekte auf der Bühne

    function draw() {
        if (stateGetters.getEcoMode()) {
            stateGetters.clearVisualSnapshots();
            callbacks.updateTimelineUI();
            requestAnimationFrame(draw);
            return;
        }

        const now = performance.now();

        // A hidden or not-yet-laid-out canvas has no drawable surface. Skip the
        // complete frame before any offscreen canvas can reach drawImage at 0px.
        if (!wall && (canvas.width === 0 || canvas.height === 0)) {
            stateGetters.clearVisualSnapshots();
            requestAnimationFrame(draw);
            return;
        }

        const t = (now - startTime) * 0.001;
        let dt = (now - lastDrawTime) * 0.001;
        const elapsed = Math.max(0, Math.min(0.5, dt)); // echte Zeit, auch wenn das Gerät Bilder auslässt
        if (!Number.isFinite(dt) || dt < 0 || dt > 0.1) dt = 0.016; // FPS-Drop & Clock-Skew Protection
        lastDrawTime = now;

        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const currentSystem = getActiveSystemFromDOM();
        const lineColor = currentSystem === 'atari' ? '#55ff55' : currentSystem === 'amiga' ? '#ff8800' : '#6c5eb5';

        if (dss.currentSystem !== currentSystem) {
            dss.forceSystemChange(currentSystem);
            applyEdition(currentSystem);
        }
        if (currentSystem !== currentCrtSystem) {
            currentCrtSystem = currentSystem;
            if (displaySettings.getState().crtPreset === 'auto') {
                applyCrtOptions(currentSystem);
            }
        }

        // =========================================================
        // 1. AUDIO & REGISTER DATEN ABGREIFEN
        // =========================================================
        const isPlaying = stateGetters.getIsPlaying();
        const sessionId = stateGetters.getPlaybackSessionId();
        const trackMetadata = stateGetters.getTrackData()?.metadata || null;
        if (!isPlaying) stateGetters.clearVisualSnapshots();
        chip.advance(isPlaying, sessionId, target => stateGetters.drainVisualSnapshots(target, now));
        stateGetters.alignAnalyser(now);

        // =========================================================
        // 2. LIVING SILICON UPDATE (Hardware Labor Monitor)
        // =========================================================
        const isChipZoomed = stateGetters.getChipZoomed();
        const isInMuseum = Boolean(wall || exhibitStage.exhibit);
        const isChipVisible = !isInMuseum && !bodyClassList.contains('archive-expanded');
        if (activeSilicon && window.siliconVisualizerInstance && (isChipZoomed || isChipVisible)) {
            window.siliconVisualizerInstance.update(chip, t);
        }
        callbacks.updateTimelineUI(chip);

        // Hinter der Großansicht des Chips ist die Bühne nicht zu sehen; ihre Rechenzeit gehört dem Chip.
        if (isChipZoomed) {
            requestAnimationFrame(draw);
            return;
        }

        // =========================================================
        // 3. CANVAS RENDER ROUTING
        // =========================================================
        if (isInMuseum) dss.listen(t, chip.volumes, isPlaying, sessionId, trackMetadata, chip.regs, chip.snapshots);
        if (wall) {
            if (isPlaying) wall.render(t, dss.monitor.dynamics);
            requestAnimationFrame(draw);
            return;
        }
        if (exhibitStage.exhibit) {
            callbacks.onExhibitFrame?.(elapsed, isPlaying);
            exhibitStage.render(ctx, canvas.width, canvas.height, dss, trackMetadata);
        } else if (showGimmick) {
            dss.render(
                ctx, canvas.width, canvas.height, t, chip.volumes, isPlaying,
                sessionId, trackMetadata, chip.regs, chip.snapshots
            );
        } else {
            // Der Strahl leuchtet vor den Balken, sonst verschwände seine untere Hälfte dahinter.
            fft.render(ctx, canvas.width, canvas.height, stateGetters, currentSystem, dt, pixelRatio);
            osc.render(ctx, canvas.width, canvas.height, stateGetters, lineColor, dt, pixelRatio);
        }

        // =========================================================
        // 5. POST-PROCESSING (CRT Glitch)
        // =========================================================
        if (typeof glitch !== 'undefined' && glitch) {
            glitch.render(ctx, canvas.width, canvas.height, dt);
        }
        crtMask.render();

        hudCounter++;
        if (hudCounter % 4 === 0) {
            callbacks.updateChipHUD(chip);
            const hasShow = showGimmick && !isInMuseum;
            if (hasShow) dss.readLineup(lineup);
            callbacks.onLineup?.(hasShow ? lineup : null);
        }

        requestAnimationFrame(draw);
    }

    draw();

    return {
        isSceneDjActive: () => showGimmick,
        setSceneDjActive,
        getSolo: () => solo,
        setSolo,
        setEdition,
        exhibitStage,
        // Die Halle: js/visuals/museum/monitor-wall.js, null schaltet die Monitore ab.
        setWall: (nextWall) => { wall = nextWall; }
    };
}