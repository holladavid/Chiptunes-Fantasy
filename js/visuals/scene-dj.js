// === js/visuals/scene-dj.js ===
import { TrackMonitor } from './dj/track-monitor.js';
import { TensionManager, TENSION_MAX } from './dj/tension-manager.js';
import { SetlistManager } from './dj/setlist-manager.js';
import { StageManager } from './dj/stage-manager.js';
import { SYSTEM_RESOLUTIONS } from './utils/hardware-constraints.js';
import { CHIP_DETAIL_COUNT } from '../audio/chip-details.js';

const VISUAL_SNAPSHOT_REGISTERS = 33;
const VISUAL_SNAPSHOT_CHANNELS = 4;

// Begrenzte, vorallokierte Audio-Snapshot-Warteschlange. drain() gibt nur
// bereits hoerbare Snapshots frei und wird synchron im selben Browserframe
// konsumiert; erst danach duerfen die Eintraege erneut beschrieben werden.
export class VisualSnapshotQueue {
    // 64 Bilder reichen für rund 0,7 Sekunden; so weit hinkt auch Bluetooth-Ton nicht hinterher.
    constructor(capacity = 64) {
        if (!Number.isInteger(capacity) || capacity < 1) {
            throw new RangeError('capacity must be a positive integer');
        }
        this.capacity = capacity;
        this.items = Array.from({ length: capacity }, () => ({
            sessionId: 0,
            audioFrame: null,
            sidRegisterWriteRate: 0,
            hasRegs: false,
            chipRegs: new Uint8Array(VISUAL_SNAPSHOT_REGISTERS),
            channelVolumes: new Float32Array(VISUAL_SNAPSHOT_CHANNELS),
            details: new Float32Array(CHIP_DETAIL_COUNT)
        }));
        this.head = 0;
        this.size = 0;
        this.dropped = 0;
    }

    push(chipRegs, channelVolumes, sessionId = 0, audioFrame = null, sidRegisterWriteRate = 0, details = null) {
        let index;
        if (this.size < this.capacity) {
            index = (this.head + this.size) % this.capacity;
            this.size++;
        } else {
            index = this.head;
            this.head = (this.head + 1) % this.capacity;
            this.dropped++;
        }

        const item = this.items[index];
        item.sessionId = sessionId;
        item.audioFrame = Number.isFinite(audioFrame) && audioFrame >= 0 ? audioFrame : null;
        item.sidRegisterWriteRate = Number.isFinite(sidRegisterWriteRate) ? sidRegisterWriteRate : 0;
        item.hasRegs = Boolean(chipRegs);
        if (chipRegs) {
            for (let i = 0; i < VISUAL_SNAPSHOT_REGISTERS; i++) {
                item.chipRegs[i] = chipRegs[i] || 0;
            }
        } else {
            item.chipRegs.fill(0);
        }
        for (let channel = 0; channel < VISUAL_SNAPSHOT_CHANNELS; channel++) {
            const value = channelVolumes ? channelVolumes[channel] : 0;
            item.channelVolumes[channel] = Number.isFinite(value) ? value : 0;
        }
        if (details) item.details.set(details);
        else item.details.fill(0);
    }

    drain(target, dueAudioFrame = Number.POSITIVE_INFINITY, sessionId = null) {
        if (!Array.isArray(target)) throw new TypeError('target must be an array');
        target.length = 0;
        while (this.size > 0) {
            const item = this.items[this.head];
            const obsolete = sessionId !== null && item.sessionId !== 0 && item.sessionId !== sessionId;
            if (!obsolete && item.audioFrame !== null && item.audioFrame > dueAudioFrame) break;

            this.head = (this.head + 1) % this.capacity;
            this.size--;
            if (!obsolete) target.push(item);
        }
        if (this.size === 0) this.head = 0;
        return target;
    }

    clear() {
        this.head = 0;
        this.size = 0;
    }
}

export class SceneDJ {
    constructor(options = {}) {
        const createCanvas = typeof options.createCanvas === 'function'
            ? options.createCanvas
            : () => document.createElement('canvas');

        this.monitor = new TrackMonitor();
        this.tension = new TensionManager();
        this.setlist = new SetlistManager();
        this.stage = new StageManager({ createCanvas });
        this.lastTime = null;
        this.dt = 0.016;
        this.didWakeUp = false;
        this.pendingPresenterMetadata = null;
        this.edition = 'fantasy';

        // Aggregation mehrerer Audio-Snapshots innerhalb eines Browserframes.
        this.batchChannelEnvelope = new Float32Array(4);
        this.batchChannelImpulse = new Float32Array(4);
        this.batchChannelStrength = new Float32Array(4);
        this.batchChannelLevel = new Uint8Array(4);
        this.batchChannelStarted = new Uint8Array(4);

        this.metricsWrapper = {
            tensionPct: 0.0,
            isClimaxLocked: false,
            climaxTimer: 0.0,
            climaxHoldTime: 0.0
        };

        // --- RETRO BLITTER BUFFER ---
        this.retroCanvas = createCanvas();
        this.retroCtx = this.retroCanvas.getContext('2d', { alpha: false });

        this.setOptions(options);
    }

    setOptions(options = {}) {
        if (options.dseRefreshDivisor !== undefined) {
            this.stage.setRefreshDivisor(options.dseRefreshDivisor);
        }
        if (options.tensionSpeed !== undefined) {
            this.tension.setSpeedMode(options.tensionSpeed);
        }
        if (options.showLimitBar !== undefined && typeof this.setlist.setPermanentDseEnabled === 'function') {
            this.setlist.setPermanentDseEnabled(
                'LimitBar',
                options.showLimitBar,
                this.stage,
                this.monitor.info,
                this.tension.macroState
            );
        }
    }

    get currentSystem() {
        return this.monitor.info.system;
    }

    registerDSE(dse) {
        this.setlist.registerDSE(dse);
    }

    forceSystemChange(newSystem) {
        this.monitor.info.system = newSystem;
        this.monitor.reset();
        this.tension.reset();
        this.pendingPresenterMetadata = null;
        this.setlist.forceSystemChange(this.stage, this.monitor.info);
    }

    // Zeigt nur noch diesen Effekt; null bringt die Show mit allen Ebenen zurück. Meldet, wer jetzt allein steht.
    setSolo(name) {
        return this.setlist.setSolo(name, this.stage, this.monitor.info, this.tension.macroState);
    }

    // Wechselt zwischen der Show mit Ebenen und den Exact-Fassungen, die nacheinander laufen.
    setEdition(edition, cast) {
        this.edition = edition;
        this.setlist.changeCast(cast, this.stage, this.monitor.info, this.tension.macroState, { isSequence: edition === 'exact' });
    }

    // Auflösung der Bühne. Die Show füllt jede Breite, die Exact-Fassungen brauchen Platz für ihr ganzes
    // Bild; was die Bühne breiter oder höher ist, wird Rahmen.
    resolutionFor(width, height) {
        if (this.edition !== 'exact') {
            const lines = SYSTEM_RESOLUTIONS[this.monitor.info.system] || 200;
            return [Math.max(8, Math.floor(lines * (width / height))), lines];
        }
        const [frameWidth, frameHeight] = this.stage.activeDSEs.find(({ metadata }) => metadata.frame)?.metadata.frame ?? [320, 200];
        const scale = Math.min(width / frameWidth, height / frameHeight);
        return [Math.max(frameWidth, Math.round(width / scale)), Math.max(frameHeight, Math.round(height / scale))];
    }

    readLineup(lineup) {
        const { solo } = this.setlist;
        if (!solo) {
            this.stage.readLineup(lineup);
            return;
        }
        // Im Solo gibt es nur ein Schild, und das bleibt auch hängen, während überblendet wird.
        lineup.background = lineup.floor = null;
        lineup.foreground = solo.metadata.name;
    }

    resize(width, height) {
        if (width <= 0 || height <= 0 || !Number.isFinite(width / height)) return;

        const aspect = width / height;
        const defaultResY = SYSTEM_RESOLUTIONS[this.currentSystem] || 200;
        const defaultResX = Math.max(8, Math.floor(defaultResY * aspect));

        for (let dse of this.setlist.registeredDSEs) {
            if (typeof dse.resize !== 'function') continue;

            const systems = dse.metadata && dse.metadata.systems;
            if (systems && systems.length === 1 && systems[0] !== 'all' && SYSTEM_RESOLUTIONS[systems[0]]) {
                const sysResY = SYSTEM_RESOLUTIONS[systems[0]];
                const sysResX = Math.max(8, Math.floor(sysResY * aspect));
                dse.resize(sysResX, sysResY);
            } else {
                dse.resize(defaultResX, defaultResY);
            }
        }
    }

    render(ctx, width, height, t, channelVolumes, isPlaying, sessionId, trackMetadata, chipRegs, visualSnapshots = null) {
        // --- SCHUTZSCHALTUNG 1: Abfangen von 0px, NaN oder Infinity Viewports & Zeit ---
        if (width <= 0 || height <= 0 || !Number.isFinite(width / height) || !Number.isFinite(t)) return;
        this.listen(t, channelVolumes, isPlaying, sessionId, trackMetadata, chipRegs, visualSnapshots);
        this.perform(ctx, width, height, t);
    }

    // Hört zu: Anschläge, Takt und Spannung des laufenden Stücks. Im Museum bleibt es dabei, dort spielt
    // statt der Show ein Exponat.
    listen(t, channelVolumes, isPlaying, sessionId, trackMetadata, chipRegs, visualSnapshots = null) {
        let dt = 0.016;
        if (this.lastTime !== null) {
            dt = t - this.lastTime;
            if (!Number.isFinite(dt) || dt < 0.0 || dt > 0.1) dt = 0.016;
        }
        this.lastTime = t;

        // Unidirectional State Sync (Neues Lied gewählt)
        if (this.monitor.info.sessionId !== sessionId) {
            this.monitor.reset();
            this.tension.reset();
            this.monitor.info.sessionId = sessionId;
            this.pendingPresenterMetadata = trackMetadata || null;
        }

        this.monitor.info.isPlaying = isPlaying;

        // 1. Audio-Analyse inklusive echter Soundchip-Register. Alle seit dem
        // letzten Browserframe eingegangenen Snapshots werden in Reihenfolge
        // ausgewertet; kurze Ereignisse werden anschliessend zusammengefasst.
        let didWakeUp = false;
        let latestChannelVolumes = channelVolumes;
        let latestChipRegs = chipRegs;
        let snapshotCount = 0;

        if (visualSnapshots && visualSnapshots.length > 0) {
            for (let i = 0; i < visualSnapshots.length; i++) {
                const snapshot = visualSnapshots[i];
                if (snapshot && (snapshot.sessionId === undefined || snapshot.sessionId === sessionId)) {
                    snapshotCount++;
                }
            }
        }

        if (snapshotCount > 0) {
            const snapshotDt = dt / snapshotCount;
            let batchBeatStarted = false;
            let batchBarStarted = false;
            let batchBeatEnvelope = 0.0;
            let batchBeatImpulse = 0.0;
            let batchPulse = 0.0;
            let batchBeatStrength = 0.0;
            let batchBeatLevel = 0;
            this.batchChannelEnvelope.fill(0);
            this.batchChannelImpulse.fill(0);
            this.batchChannelStrength.fill(0);
            this.batchChannelLevel.fill(0);
            this.batchChannelStarted.fill(0);

            for (let i = 0; i < visualSnapshots.length; i++) {
                const snapshot = visualSnapshots[i];
                if (!snapshot || (snapshot.sessionId !== undefined && snapshot.sessionId !== sessionId)) continue;

                latestChannelVolumes = snapshot.channelVolumes || null;
                latestChipRegs = snapshot.hasRegs === false
                    ? null
                    : (snapshot.chipRegs || snapshot.regs || null);
                this.monitor.update(latestChannelVolumes, snapshotDt, latestChipRegs, snapshot.details || null);
                const dynamics = this.monitor.dynamics;

                batchBeatStarted = batchBeatStarted || dynamics.beatStarted;
                batchBarStarted = batchBarStarted || dynamics.barStarted;
                batchBeatEnvelope = Math.max(batchBeatEnvelope, dynamics.beatEnvelope[0]);
                batchBeatImpulse = Math.max(batchBeatImpulse, dynamics.beatImpulse[0]);
                batchPulse = Math.max(batchPulse, dynamics.transientPulse[0]);
                batchBeatStrength = Math.max(batchBeatStrength, dynamics.beatStrength);
                batchBeatLevel = Math.max(batchBeatLevel, dynamics.beatLevel);
                for (let channel = 0; channel < 4; channel++) {
                    this.batchChannelStarted[channel] |= dynamics.channelBeatStarted[channel];
                    this.batchChannelEnvelope[channel] = Math.max(
                        this.batchChannelEnvelope[channel], dynamics.channelBeatEnvelope[channel]
                    );
                    this.batchChannelImpulse[channel] = Math.max(
                        this.batchChannelImpulse[channel], dynamics.channelBeatImpulse[channel]
                    );
                    this.batchChannelStrength[channel] = Math.max(
                        this.batchChannelStrength[channel], dynamics.channelBeatStrength[channel]
                    );
                    this.batchChannelLevel[channel] = Math.max(
                        this.batchChannelLevel[channel], dynamics.channelBeatLevel[channel]
                    );
                }

                didWakeUp = this.tension.update(
                    dynamics, this.monitor.info, this.stage, snapshotDt, latestChipRegs
                ) || didWakeUp;
            }

            const dynamics = this.monitor.dynamics;
            dynamics.beatStarted = batchBeatStarted;
            dynamics.barStarted = batchBarStarted;
            dynamics.beatEnvelope[0] = batchBeatEnvelope;
            dynamics.beatImpulse[0] = batchBeatImpulse;
            dynamics.transientPulse[0] = batchPulse;
            dynamics.beatStrength = batchBeatStrength;
            dynamics.beatLevel = batchBeatLevel;
            for (let channel = 0; channel < 4; channel++) {
                dynamics.channelBeatStarted[channel] = this.batchChannelStarted[channel];
                dynamics.channelBeatEnvelope[channel] = this.batchChannelEnvelope[channel];
                dynamics.channelBeatImpulse[channel] = this.batchChannelImpulse[channel];
                dynamics.channelBeatStrength[channel] = this.batchChannelStrength[channel];
                dynamics.channelBeatLevel[channel] = this.batchChannelLevel[channel];
            }
        } else {
            this.monitor.update(channelVolumes, dt, chipRegs);
            didWakeUp = this.tension.update(this.monitor.dynamics, this.monitor.info, this.stage, dt, chipRegs);
        }

        // 2. Makro-Zustand wurde oben fuer jeden Snapshot fortgeschrieben.
        this.dt = dt;
        this.didWakeUp ||= didWakeUp; // gilt, bis perform() die Bühne gefüllt hat; im Museum kann das dauern
        this.metricsWrapper.regs = latestChipRegs;
    }

    // Stellt die Effekte auf und zeichnet sie.
    perform(ctx, width, height, t) {
        const { dt, didWakeUp } = this;
        this.didWakeUp = false;
        const { isPlaying } = this.monitor.info;

        // 3. Setlist / Presenter / Swaps auf musikalischen Ereignissen buendeln
        if (isPlaying) {
            if (this.pendingPresenterMetadata && this.setlist.triggerPresenter) {
                this.setlist.triggerPresenter(this.stage, this.monitor.info, this.pendingPresenterMetadata);
                this.pendingPresenterMetadata = null;
            }

            if (didWakeUp) {
                if (typeof this.setlist.clearQueuedTransitions === 'function') {
                    this.setlist.clearQueuedTransitions();
                }
                this.setlist.fillEmptyLayers(this.stage, this.monitor.info, 'starting');
            }

            this.setlist.manageSwaps(
                this.stage,
                this.monitor.info,
                this.tension.macroState,
                dt,
                this.monitor.dynamics.barStarted
            );
        }

        // 4. Bühne aktualisieren
        this.stage.updateCrossfades(this.tension.macroState, dt);

        // 5. Daten übergeben und zeichnen
        this.metricsWrapper.tensionPct = this.tension.tension / TENSION_MAX;
        this.metricsWrapper.isClimaxLocked = this.tension.isClimaxLocked;
        this.metricsWrapper.climaxTimer = this.tension.climaxTimer;
        this.metricsWrapper.climaxHoldTime = this.tension.currentClimaxHoldTime;

        // =========================================================
        // HARDWARE RESOLUTION CONSTRAINTS (RETRO BLITTER)
        // =========================================================
        const [targetResX, targetResY] = this.resolutionFor(width, height);

        if (this.retroCanvas.width !== targetResX || this.retroCanvas.height !== targetResY) {
            this.retroCanvas.width = targetResX;
            this.retroCanvas.height = targetResY;
            this.retroCtx.imageSmoothingEnabled = false;
        }

        this.retroCtx.fillStyle = '#000000';
        this.retroCtx.fillRect(0, 0, targetResX, targetResY);

        this.stage.renderAll(this.retroCtx, targetResX, targetResY, t, this.monitor.dynamics, this.monitor.info, this.metricsWrapper);

        ctx.imageSmoothingEnabled = targetResY > height; // verkleinert fielen sonst ganze Zeilen weg
        ctx.drawImage(this.retroCanvas, 0, 0, width, height);
    }
}