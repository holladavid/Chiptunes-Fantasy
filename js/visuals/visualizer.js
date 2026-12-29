// === js/visuals/visualizer.js ===
// =========================================================
// HIGH-PERFORMANCE RETROWAVE VISUALIZER MODULE
// Modulare DJ-Orchestrierung & Core UI Trennung (v1.2.0)
// =========================================================

import { SceneDJ } from './scene-dj.js';
import { dseRegistry } from './dse/registry.js';
import { FftAnalyzer } from './components/fft-analyzer.js';
import { Oscilloscope } from './components/oscilloscope.js';
import { LivingSilicon } from '../ui/living-silicon.js';
import { CrtGlitch } from './components/crt-glitch.js';
import { CrtShadowMask } from './components/crt-shadow-mask.js';
import { displaySettings, toCrtMaskOptions } from './display-settings.js';

// NEU: Statisches, prä-allozierte Null-Array zur Vermeidung von Heap-Garbages bei Inaktivität
const zeroVolumes = new Float32Array(4);
const idleRegs = new Uint8Array(32);
idleRegs[7] = 0xFF; // Schaltet alle Mixer-LED-Gatter des YM2149 im Idle-Modus ab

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

    function wireSiliconDJ() {
        dss = new SceneDJ();
        dseRegistry.forEach(entry => {
            try {
                const effectInstance = new entry.Class();
                effectInstance.metadata = { ...entry.metadata };
                dss.registerDSE(effectInstance);
            } catch (err) {
                console.error(`[SCENE-DJ] Failed to register DSE: ${entry.Class.name}`, err);
            }
        });
        dss.setOptions(displaySettings.getEffectiveEmu());
    }

    wireSiliconDJ(); // Kaltstart beim Boot

    let currentCrtSystem = getActiveSystemFromDOM();

    // Core UI (Vom DJ unabhängig)
    const fft = new FftAnalyzer();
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

    // Einziger Schalter für den Scene-DJ: Logo, Bedienleisten und Taste D laufen hier zusammen.
    function setSceneDjActive(active) {
        const nextActive = Boolean(active);
        if (nextActive === showGimmick) return;
        showGimmick = nextActive;
        if (!showGimmick) osc.clear();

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
    const visualSnapshotBatch = [];
    const presentedVisualVolumes = new Float32Array(4);
    const presentedVisualRegs = new Uint8Array(33);
    let presentedVisualSessionId = null;
    let presentedVisualHasState = false;
    let presentedVisualHasRegs = false;
    let presentedSidBusRate = 0;

    function draw() {
        if (stateGetters.getEcoMode()) {
            stateGetters.clearVisualSnapshots?.();
            callbacks.updateTimelineUI();
            requestAnimationFrame(draw);
            return;
        }

        const now = performance.now();

        // A hidden or not-yet-laid-out canvas has no drawable surface. Skip the
        // complete frame before any offscreen canvas can reach drawImage at 0px.
        if (canvas.width === 0 || canvas.height === 0) {
            stateGetters.clearVisualSnapshots?.();
            requestAnimationFrame(draw);
            return;
        }

        const t = (now - startTime) * 0.001;
        let dt = (now - lastDrawTime) * 0.001;
        if (!Number.isFinite(dt) || dt < 0 || dt > 0.1) dt = 0.016; // FPS-Drop & Clock-Skew Protection
        lastDrawTime = now;

        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const currentSystem = getActiveSystemFromDOM();
        const lineColor = currentSystem === 'atari' ? '#55ff55' : currentSystem === 'amiga' ? '#ff8800' : '#6c5eb5';

        if (dss.currentSystem !== currentSystem) {
            dss.forceSystemChange(currentSystem);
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
        const channelVolumes = (isPlaying && stateGetters.getChannelVolumes)
            ? stateGetters.getChannelVolumes()
            : zeroVolumes;

        let chipRegs = idleRegs;
        if (isPlaying && stateGetters.getCurrentChipRegs) {
            const r = stateGetters.getCurrentChipRegs();
            if (r) chipRegs = r;
        }

        const sessionId = stateGetters.getPlaybackSessionId ? stateGetters.getPlaybackSessionId() : 0;
        const trkData = stateGetters.getTrackData ? stateGetters.getTrackData() : null;
        const trackMetadata = trkData ? trkData.metadata : null;
        const immediateSidBusRate = stateGetters.getSidRegisterWriteRate
            ? stateGetters.getSidRegisterWriteRate()
            : 0;

        let presentedVolumes = channelVolumes;
        let presentedRegs = chipRegs;
        let presentedBusRate = immediateSidBusRate;
        let visualSnapshots = null;

        if (!isPlaying) {
            stateGetters.clearVisualSnapshots?.();
            presentedVisualHasState = false;
            presentedVisualSessionId = sessionId;
        }

        // Im Demo-Modus verwenden beide Visualisierungen ausschliesslich
        // Snapshots, deren Audio bis zu diesem Browserframe hoerbar ist.
        if (showGimmick && stateGetters.drainVisualSnapshots) {
            if (presentedVisualSessionId !== sessionId) {
                presentedVisualSessionId = sessionId;
                presentedVisualHasState = false;
                presentedVisualHasRegs = false;
                presentedSidBusRate = 0;
            }

            visualSnapshots = isPlaying
                ? stateGetters.drainVisualSnapshots(visualSnapshotBatch, now)
                : null;

            if (visualSnapshots) {
                for (const snapshot of visualSnapshots) {
                    if (!snapshot || (snapshot.sessionId && snapshot.sessionId !== sessionId)) continue;
                    presentedVisualVolumes.set(snapshot.channelVolumes || zeroVolumes);
                    presentedVisualHasRegs = snapshot.hasRegs !== false && Boolean(snapshot.chipRegs || snapshot.regs);
                    if (presentedVisualHasRegs) {
                        const sourceRegs = snapshot.chipRegs || snapshot.regs;
                        for (let i = 0; i < presentedVisualRegs.length; i++) {
                            presentedVisualRegs[i] = sourceRegs[i] || 0;
                        }
                    }
                    presentedSidBusRate = Number.isFinite(snapshot.sidRegisterWriteRate)
                        ? snapshot.sidRegisterWriteRate
                        : 0;
                    presentedVisualHasState = true;
                }
            }

            if (presentedVisualHasState) {
                presentedVolumes = presentedVisualVolumes;
                presentedRegs = presentedVisualHasRegs ? presentedVisualRegs : idleRegs;
                presentedBusRate = presentedSidBusRate;
            } else {
                presentedVolumes = zeroVolumes;
                presentedRegs = idleRegs;
                presentedBusRate = 0;
            }
        } else if (!showGimmick) {
            presentedVisualHasState = false;
            presentedVisualSessionId = sessionId;
        }

        // =========================================================
        // 2. LIVING SILICON UPDATE (Hardware Labor Monitor)
        // =========================================================
        if (activeSilicon && window.siliconVisualizerInstance && !bodyClassList.contains('archive-expanded')) {
            window.siliconVisualizerInstance.update(presentedVolumes, presentedRegs, t, presentedBusRate);
        }
        
        // =========================================================
        // 3. CANVAS RENDER ROUTING
        // =========================================================
        if (showGimmick) {
            dss.render(
                ctx, canvas.width, canvas.height, t, presentedVolumes, isPlaying,
                sessionId, trackMetadata, presentedRegs, visualSnapshots
            );
        } else {
            stateGetters.clearVisualSnapshots?.();
            osc.render(ctx, canvas.width, canvas.height, stateGetters, lineColor, dt);
            fft.render(ctx, canvas.width, canvas.height, stateGetters, lineColor, dt, currentSystem);
        }

        // =========================================================
        // 5. POST-PROCESSING (CRT Glitch)
        // =========================================================
        if (typeof glitch !== 'undefined' && glitch) {
            glitch.render(ctx, canvas.width, canvas.height, dt);
        }
        crtMask.render();

        hudCounter++;
        callbacks.updateTimelineUI();
        if (hudCounter % 4 === 0) callbacks.updateChipHUD();

        requestAnimationFrame(draw);
    }

    draw();

    return {
        isSceneDjActive: () => showGimmick,
        setSceneDjActive
    };
}