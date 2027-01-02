// === js/visuals/dj/stage-manager.js ===
import { createPixelSurface } from '../utils/pixel-surface.js';
import { getBeatLevel } from './track-monitor.js';

const TRANSITION_TIME = 1.5;
const PAL_FRAME_RATE = 50;
const MAX_DT = 0.1;
const Z_ORDER = { 'background': 0, 'floor': 1, 'foreground': 2, 'overlay': 3 };

function sanitizeDt(dt) {
    return Number.isFinite(dt) && dt > 0.0 ? Math.min(dt, MAX_DT) : 0.0;
}

export class StageManager {
    constructor(options = {}) {
        this.activeDSEs = [];
        this.frameCaches = new WeakMap();
        this.refreshDivisor = 1;
        this.createCanvas = typeof options.createCanvas === 'function'
            ? options.createCanvas
            : () => document.createElement('canvas');
        // Einmaliger Puffer fuer alte Metriken ohne beatImpulse. Der Renderloop
        // erzeugt dadurch auch im Kompatibilitaetsfall keine neuen Arrays.
        this.legacyBeatImpulse = new Float32Array(1);
        // Einmalige Puffer fuer Beats, die auf einem gecachten PAL-Tick lagen
        // (z.B. 60/120/144 Hz oder DSE-Divisor > 1) und am naechsten PAL-Tick nachgeliefert werden.
        this.latchedBeatEnvelope = new Float32Array(1);
        this.latchedBeatImpulse = new Float32Array(1);
        // Einmalige Per-Channel-Latching-Puffer (Zero-GC)
        this.latchedChannelEnvelope = new Float32Array(4);
        this.latchedChannelImpulse = new Float32Array(4);
        this.latchedChannelStrength = new Float32Array(4);
        this.latchedChannelLevel = new Uint8Array(4);
        this.latchedChannelStarted = new Uint8Array(4);
        this.zeroChannelFloat = new Float32Array(4);
    }

    clearPendingBeat(dse) {
        const cache = this.frameCaches.get(dse);
        if (cache) {
            cache.hasPendingBeat = false;
            cache.hasPendingChannelBeat = false;
            if (cache.pendingChannelBeatStarted) cache.pendingChannelBeatStarted.fill(0);
            if (cache.pendingChannelBeatStrength) cache.pendingChannelBeatStrength.fill(0);
            if (cache.pendingChannelBeatLevel) cache.pendingChannelBeatLevel.fill(0);
            if (cache.pendingChannelBeatEnvelope) cache.pendingChannelBeatEnvelope.fill(0);
            if (cache.pendingChannelBeatImpulse) cache.pendingChannelBeatImpulse.fill(0);
        }
    }

    invalidateCache(dse) {
        const cache = this.frameCaches.get(dse);
        if (cache) {
            cache.tick = null;
            this.clearPendingBeat(dse);
        }
    }

    setRefreshDivisor(divisor) {
        const parsed = Number(divisor);
        const next = (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4) ? parsed : 1;
        if (next === this.refreshDivisor) return;
        this.refreshDivisor = next;
        for (let i = 0; i < this.activeDSEs.length; i++) {
            this.invalidateCache(this.activeDSEs[i]);
        }
    }

    sortZOrder() {
        this.activeDSEs.sort((a, b) => Z_ORDER[a.metadata.layer] - Z_ORDER[b.metadata.layer]);
    }

    // Welcher Effekt steht gerade auf welcher Ebene? Füllt das Objekt des Aufrufers, denn gefragt wird laufend.
    readLineup(lineup) {
        lineup.background = lineup.floor = lineup.foreground = null;
        for (let i = 0; i < this.activeDSEs.length; i++) {
            const dse = this.activeDSEs[i];
            const { layer, name, lifecycle, isVoid } = dse.metadata;
            const isLeaving = dse._markedForRemoval || dse.state === 'idle' || dse.state === 'stopping';
            if (lifecycle === 'managed' && !isVoid && !isLeaving) lineup[layer] = name;
        }
    }

    getMaxClimaxHoldTime() {
        let maxHold = 0.0;
        let hasCandidate = false;
        for (let i = 0; i < this.activeDSEs.length; i++) {
            const dse = this.activeDSEs[i];
            const meta = dse && dse.metadata;
            if (!meta) continue;
            if (dse._markedForRemoval || dse.state === 'idle' || dse.state === 'stopping') continue;
            if (meta.isVoid || meta.lifecycle === 'oneshot' || meta.lifecycle === 'permanent') continue;
            if (Number.isFinite(meta.climaxHold) && meta.climaxHold > 0.0) {
                maxHold = Math.max(maxHold, meta.climaxHold);
                hasCandidate = true;
            }
        }
        return hasCandidate ? maxHold : 10.0;
    }

    clearNonPermanentDSEs() {
        for (let i = this.activeDSEs.length - 1; i >= 0; i--) {
            const dse = this.activeDSEs[i];
            const lifecycle = dse.metadata ? dse.metadata.lifecycle : 'managed';
            if (lifecycle === 'managed' || (lifecycle === 'oneshot' && (dse.state === 'idle' || dse.state === 'stopping'))) {
                dse.state = 'idle';
                dse.stateTime = 0.0;
                dse._markedForRemoval = false;
                this.clearPendingBeat(dse);
                this.activeDSEs.splice(i, 1);
            }
        }
    }

    updateCrossfades(macroState, dt) {
        const safeDt = sanitizeDt(dt);

        for (let i = this.activeDSEs.length - 1; i >= 0; i--) {
            const dse = this.activeDSEs[i];
            const meta = dse.metadata || {};

            // --- DIAGNOSTISCHER DIAG-HARD-KILL (Debugging) ---
            if (meta.isDisabled) {
                dse.state = 'idle';
                dse.stateTime = 0.0;
                dse._markedForRemoval = false;
                this.clearPendingBeat(dse);
                this.activeDSEs.splice(i, 1);
                continue;
            }

            dse.stateTime += safeDt;

            const isOneshot = meta.lifecycle === 'oneshot';
            const transitionTime = isOneshot ? 1.0 : TRANSITION_TIME;
            const isActiveOnstage = dse.state !== 'idle' && dse.state !== 'starting' && dse.state !== 'stopping';

            if (isOneshot && !dse._markedForRemoval && macroState !== 'idle' && isActiveOnstage) {
                if (dse.stateTime >= meta.duration) {
                    dse._markedForRemoval = true;
                }
            }

            if (dse._markedForRemoval) {
                if (dse.state !== 'stopping') {
                    dse.state = 'stopping';
                    dse.stateTime = 0.0;
                } else if (dse.stateTime >= transitionTime) {
                    dse.state = 'idle';
                    dse.stateTime = 0.0;
                    dse._markedForRemoval = false;
                    this.clearPendingBeat(dse);
                    this.activeDSEs.splice(i, 1);
                }
                continue;
            }

            if (macroState === 'idle') {
                if (dse.state !== 'idle' && dse.state !== 'stopping') {
                    dse.state = 'stopping';
                    dse.stateTime = 0.0;
                } else if (dse.state === 'stopping' && dse.stateTime >= transitionTime) {
                    dse.state = 'idle';
                    dse.stateTime = 0.0;
                    this.clearPendingBeat(dse);
                    if (isOneshot) {
                        this.activeDSEs.splice(i, 1);
                    }
                } else if (dse.state === 'idle' && isOneshot) {
                    this.clearPendingBeat(dse);
                    this.activeDSEs.splice(i, 1);
                }
            } else {
                if (dse.state === 'idle' || dse.state === 'stopping') {
                    // Wer mitten im Ausblenden zurückgeholt wird, blendet von dort wieder auf.
                    dse.stateTime = dse.state === 'stopping' ? Math.max(0.0, transitionTime - dse.stateTime) : 0.0;
                    dse.state = 'starting';
                } else if (dse.state === 'starting' && dse.stateTime >= transitionTime) {
                    dse.state = macroState;
                    dse.stateTime = 0.0;
                } else if (dse.state === 'playing' || dse.state === 'buildup' || dse.state === 'climax' || dse.state === 'afterglow') {
                    if (dse.state !== macroState) {
                        dse.state = macroState;
                    }
                }
            }
        }
    }

    renderAll(ctx, width, height, t, dynamics, info, metricsWrapper) {
        if (width <= 0 || height <= 0 || !Number.isFinite(width / height) || !Number.isFinite(t)) {
            return;
        }

        const system = info ? info.system : undefined;
        const liveBeatStarted = Boolean(dynamics.beatStarted);
        const liveBeatCount = dynamics.beatCount;

        metricsWrapper.energy = dynamics.masterEnergy[0];
        metricsWrapper.beat = dynamics.beatEnvelope;
        metricsWrapper.beatStarted = liveBeatStarted;
        metricsWrapper.beatCount = liveBeatCount;

        const envelope = dynamics.beatEnvelope && Number.isFinite(dynamics.beatEnvelope[0])
            ? Math.max(0.0, Math.min(1.0, dynamics.beatEnvelope[0]))
            : 0.0;
        const strength = Number.isFinite(dynamics.beatStrength)
            ? Math.max(0.0, Math.min(1.0, dynamics.beatStrength))
            : (envelope > 0.0 || liveBeatStarted ? 1.0 : 0.0);
        const beatLevel = Number.isInteger(dynamics.beatLevel)
            && dynamics.beatLevel >= 0 && dynamics.beatLevel <= 3
            ? dynamics.beatLevel
            : getBeatLevel(strength);

        metricsWrapper.beatStrength = strength;
        metricsWrapper.beatLevel = beatLevel;

        let liveBeatImpulse;
        if (dynamics.beatImpulse && Number.isFinite(dynamics.beatImpulse[0])) {
            liveBeatImpulse = dynamics.beatImpulse;
        } else {
            this.legacyBeatImpulse[0] = envelope * strength;
            liveBeatImpulse = this.legacyBeatImpulse;
        }
        metricsWrapper.beatImpulse = liveBeatImpulse;

        const liveImpulseValue = Number.isFinite(liveBeatImpulse[0])
            ? Math.max(0.0, Math.min(1.0, liveBeatImpulse[0]))
            : 0.0;
        const livePulseValue = dynamics.transientPulse && Number.isFinite(dynamics.transientPulse[0])
            ? Math.max(0.0, Math.min(1.0, dynamics.transientPulse[0]))
            : 0.0;
        metricsWrapper.pulse = livePulseValue;

        // Per-Channel-Beats nur weiterreichen, wenn dynamics diese explizit liefert
        // (bei Legacy-Mocks bleiben die Felder null, sodass DSE-Fallbacks greifen).
        const hasChannelBeatArrays = Boolean(dynamics.channelBeatLevel && dynamics.channelBeatStarted);
        const liveChEnv = hasChannelBeatArrays ? (dynamics.channelBeatEnvelope || this.zeroChannelFloat) : null;
        const liveChImp = hasChannelBeatArrays ? (dynamics.channelBeatImpulse || this.zeroChannelFloat) : null;
        const liveChStr = hasChannelBeatArrays ? (dynamics.channelBeatStrength || this.zeroChannelFloat) : null;
        const liveChLvl = hasChannelBeatArrays ? dynamics.channelBeatLevel : null;
        const liveChStart = hasChannelBeatArrays ? dynamics.channelBeatStarted : null;
        const hasLiveVisualEvent = liveBeatStarted || (hasChannelBeatArrays && (
            liveChStart[0] === 1 || liveChStart[1] === 1 || liveChStart[2] === 1 || liveChStart[3] === 1
        ));

        metricsWrapper.channelBeat = liveChEnv;
        metricsWrapper.channelBeatImpulse = liveChImp;
        metricsWrapper.channelBeatStrength = liveChStr;
        metricsWrapper.channelBeatLevel = liveChLvl;
        metricsWrapper.channelBeatStarted = liveChStart;

        metricsWrapper.smooth = dynamics.channelSmooth;
        metricsWrapper.rawEnergyState = dynamics.rawEnergyState;
        metricsWrapper.system = system;

        const effectiveRate = PAL_FRAME_RATE / this.refreshDivisor;
        const palTick = Math.floor(t * effectiveRate + 1e-7);
        for (let i = 0; i < this.activeDSEs.length; i++) {
            const dse = this.activeDSEs[i];
            if (dse.state === 'idle') {
                const existingCache = this.frameCaches.get(dse);
                if (existingCache) {
                    this.clearPendingBeat(dse);
                    existingCache.state = 'idle';
                }
                continue;
            }

            let cache = this.frameCaches.get(dse);
            if (!cache) {
                const canvas = this.createCanvas();
                const context = canvas.getContext('2d');
                cache = {
                    canvas,
                    ctx: context,
                    surface: createPixelSurface(context),
                    tick: null,
                    state: null,
                    system: null,
                    hasPendingBeat: false,
                    hasPendingChannelBeat: false,
                    pendingChannelBeatStarted: new Uint8Array(4),
                    pendingChannelBeatStrength: new Float32Array(4),
                    pendingChannelBeatLevel: new Uint8Array(4),
                    pendingChannelBeatEnvelope: new Float32Array(4),
                    pendingChannelBeatImpulse: new Float32Array(4)
                };
                this.frameCaches.set(dse, cache);
            }

            if (cache.canvas.width !== width || cache.canvas.height !== height) {
                cache.canvas.width = width;
                cache.canvas.height = height;
                cache.tick = null;
            }

            const restartedStarting = dse.state === 'starting'
                && Number.isFinite(dse.stateTime)
                && Number.isFinite(cache.lastStateTime)
                && dse.stateTime < cache.lastStateTime;

            // Hörbare Ereignisse nicht auf den nächsten DSE-Cache-Tick verzögern.
            // Die absolute Tick-Kadenz bleibt für alle ereignislosen Frames unverändert.
            const needsRender = restartedStarting
                || cache.tick !== palTick
                || cache.state !== dse.state
                || cache.system !== system
                || hasLiveVisualEvent;

            if (needsRender) {
                const useLatchedBeat = !liveBeatStarted && Boolean(cache.hasPendingBeat);
                if (useLatchedBeat) {
                    this.latchedBeatEnvelope[0] = Math.max(envelope, cache.pendingBeatEnvelope);
                    this.latchedBeatImpulse[0] = Math.max(liveImpulseValue, cache.pendingBeatImpulse);

                    metricsWrapper.beatStarted = true;
                    metricsWrapper.beatCount = cache.pendingBeatCount;
                    metricsWrapper.beatStrength = cache.pendingBeatStrength;
                    metricsWrapper.beatLevel = cache.pendingBeatLevel;
                    metricsWrapper.beat = this.latchedBeatEnvelope;
                    metricsWrapper.beatImpulse = this.latchedBeatImpulse;
                    metricsWrapper.pulse = Math.max(livePulseValue, cache.pendingPulse);
                }

                const useLatchedChannelBeat = hasChannelBeatArrays && Boolean(cache.hasPendingChannelBeat);
                if (useLatchedChannelBeat) {
                    for (let c = 0; c < 4; c++) {
                        if (liveChStart[c] === 1) {
                            const cStr = Number.isFinite(liveChStr[c]) ? Math.max(0.0, Math.min(1.0, liveChStr[c])) : 0.0;
                            this.latchedChannelStarted[c] = 1;
                            this.latchedChannelStrength[c] = cStr;
                            this.latchedChannelLevel[c] = Number.isInteger(liveChLvl[c]) && liveChLvl[c] >= 0 && liveChLvl[c] <= 3
                                ? liveChLvl[c]
                                : getBeatLevel(cStr);
                            this.latchedChannelEnvelope[c] = Number.isFinite(liveChEnv[c]) ? Math.max(0.0, Math.min(1.0, liveChEnv[c])) : 0.0;
                            this.latchedChannelImpulse[c] = Number.isFinite(liveChImp[c]) ? Math.max(0.0, Math.min(1.0, liveChImp[c])) : 0.0;
                        } else if (cache.pendingChannelBeatStarted[c] === 1) {
                            const curEnv = Number.isFinite(liveChEnv[c]) ? Math.max(0.0, Math.min(1.0, liveChEnv[c])) : 0.0;
                            const curImp = Number.isFinite(liveChImp[c]) ? Math.max(0.0, Math.min(1.0, liveChImp[c])) : 0.0;
                            this.latchedChannelStarted[c] = 1;
                            this.latchedChannelStrength[c] = cache.pendingChannelBeatStrength[c];
                            this.latchedChannelLevel[c] = cache.pendingChannelBeatLevel[c];
                            this.latchedChannelEnvelope[c] = Math.max(curEnv, cache.pendingChannelBeatEnvelope[c]);
                            this.latchedChannelImpulse[c] = Math.max(curImp, cache.pendingChannelBeatImpulse[c]);
                        } else {
                            const cStr = Number.isFinite(liveChStr[c]) ? Math.max(0.0, Math.min(1.0, liveChStr[c])) : 0.0;
                            this.latchedChannelStarted[c] = 0;
                            this.latchedChannelStrength[c] = cStr;
                            this.latchedChannelLevel[c] = Number.isInteger(liveChLvl[c]) && liveChLvl[c] >= 0 && liveChLvl[c] <= 3
                                ? liveChLvl[c]
                                : getBeatLevel(cStr);
                            this.latchedChannelEnvelope[c] = Number.isFinite(liveChEnv[c]) ? Math.max(0.0, Math.min(1.0, liveChEnv[c])) : 0.0;
                            this.latchedChannelImpulse[c] = Number.isFinite(liveChImp[c]) ? Math.max(0.0, Math.min(1.0, liveChImp[c])) : 0.0;
                        }
                    }

                    metricsWrapper.channelBeat = this.latchedChannelEnvelope;
                    metricsWrapper.channelBeatImpulse = this.latchedChannelImpulse;
                    metricsWrapper.channelBeatStrength = this.latchedChannelStrength;
                    metricsWrapper.channelBeatLevel = this.latchedChannelLevel;
                    metricsWrapper.channelBeatStarted = this.latchedChannelStarted;
                }

                this.clearPendingBeat(dse);

                if (cache.surface) {
                    cache.surface.begin();
                    dse.render(cache.surface, width, height, t, dse.state, dse.stateTime, metricsWrapper);
                    cache.surface.end();
                } else {
                    cache.ctx.clearRect(0, 0, width, height);
                    cache.ctx.globalAlpha = 1.0;
                    cache.ctx.imageSmoothingEnabled = false;
                    dse.render(cache.ctx, width, height, t, dse.state, dse.stateTime, metricsWrapper);
                }

                if (useLatchedBeat) {
                    metricsWrapper.beatStarted = liveBeatStarted;
                    metricsWrapper.beatCount = liveBeatCount;
                    metricsWrapper.beatStrength = strength;
                    metricsWrapper.beatLevel = beatLevel;
                    metricsWrapper.beat = dynamics.beatEnvelope;
                    metricsWrapper.beatImpulse = liveBeatImpulse;
                    metricsWrapper.pulse = livePulseValue;
                }
                if (useLatchedChannelBeat) {
                    metricsWrapper.channelBeat = liveChEnv;
                    metricsWrapper.channelBeatImpulse = liveChImp;
                    metricsWrapper.channelBeatStrength = liveChStr;
                    metricsWrapper.channelBeatLevel = liveChLvl;
                    metricsWrapper.channelBeatStarted = liveChStart;
                }

                cache.tick = palTick;
                cache.state = dse.state;
                cache.system = system;
                cache.lastStateTime = dse.stateTime;
            } else {
                if (liveBeatStarted) {
                    cache.hasPendingBeat = true;
                    cache.pendingBeatCount = Number.isFinite(liveBeatCount) ? liveBeatCount : 0;
                    cache.pendingBeatStrength = strength;
                    cache.pendingBeatLevel = beatLevel;
                    cache.pendingBeatEnvelope = envelope;
                    cache.pendingBeatImpulse = liveImpulseValue;
                    cache.pendingPulse = livePulseValue;
                }
                if (hasChannelBeatArrays) {
                    for (let c = 0; c < 4; c++) {
                        if (liveChStart[c] !== 1) continue;
                        const cStr = Number.isFinite(liveChStr[c]) ? Math.max(0.0, Math.min(1.0, liveChStr[c])) : 1.0;
                        const cLvl = Number.isInteger(liveChLvl[c]) && liveChLvl[c] >= 0 && liveChLvl[c] <= 3
                            ? liveChLvl[c]
                            : getBeatLevel(cStr);
                        const cEnv = Number.isFinite(liveChEnv[c]) ? Math.max(0.0, Math.min(1.0, liveChEnv[c])) : 0.0;
                        const cImp = Number.isFinite(liveChImp[c]) ? Math.max(0.0, Math.min(1.0, liveChImp[c])) : 0.0;

                        cache.hasPendingChannelBeat = true;
                        cache.pendingChannelBeatStarted[c] = 1;
                        cache.pendingChannelBeatStrength[c] = Math.max(cache.pendingChannelBeatStrength[c], cStr);
                        cache.pendingChannelBeatLevel[c] = Math.max(cache.pendingChannelBeatLevel[c], cLvl);
                        cache.pendingChannelBeatEnvelope[c] = Math.max(cache.pendingChannelBeatEnvelope[c], cEnv);
                        cache.pendingChannelBeatImpulse[c] = Math.max(cache.pendingChannelBeatImpulse[c], cImp);
                    }
                }
            }

            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(cache.canvas, 0, 0);
        }
    }
}