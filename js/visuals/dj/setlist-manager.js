// =========================================================
// SCENE-DJ SKILL: SETLIST MANAGER (Fatigue Edition)
// Flawless Anti-Blackout prevention at source and organic
// Round-Robin weight recovery (Fatigue System).
// Upgraded with Diagnostic Testing constraints (disabled & exclusive)
// and declarative layer suppression (suppressedLayers).
// =========================================================

const SWAP_BARLESS_TIMEOUT = 3.5; // länger als ein langsamer Viervierteltakt
const MAX_DT = 0.1;
const OPAQUE_LAYERS = new Set(['background', 'floor']);

function sanitizeDt(dt) {
    return Number.isFinite(dt) && dt > 0.0 ? Math.min(dt, MAX_DT) : 0.0;
}

function getBaseWeight(dse) {
    const w = dse && dse.metadata ? dse.metadata.weight : undefined;
    return Number.isFinite(w) ? w : 10.0;
}

function getMaxInstances(dse) {
    const m = dse && dse.metadata ? dse.metadata.maxInstances : undefined;
    return Number.isFinite(m) ? m : 1;
}

function getSuppressedLayers(dse) {
    const layers = dse && dse.metadata ? dse.metadata.suppressedLayers : null;
    return Array.isArray(layers) && layers.length > 0 ? layers : null;
}

export class SetlistManager {
    constructor() {
        this.registeredDSEs = [];
        this.pendingSwaps = new Map();
        this.queuedTransitions = new Map();
        this.suppressedVacatedLayers = new Set();
    }

    clearQueuedTransitions() {
        this.queuedTransitions.clear();
        this.suppressedVacatedLayers.clear();
    }

    isQueuedIncoming(dse) {
        for (let entry of this.queuedTransitions.values()) {
            if (entry.incoming === dse) return true;
        }
        return false;
    }

    collectSuppressedLayers(stageManager) {
        const suppressed = new Set();

        for (let dse of stageManager.activeDSEs) {
            if (dse.state === 'idle') continue;
            const layers = getSuppressedLayers(dse);
            if (!layers) continue;
            for (let layer of layers) {
                suppressed.add(layer);
            }
        }

        for (let entry of this.queuedTransitions.values()) {
            const layers = getSuppressedLayers(entry.incoming);
            if (!layers) continue;
            for (let layer of layers) {
                suppressed.add(layer);
            }
        }

        return suppressed;
    }

    hasMutualSuppressionConflict(candidate, stageManager) {
        const candidateSuppresses = getSuppressedLayers(candidate);
        if (!candidateSuppresses) return false;

        const candidateLayer = candidate.metadata.layer;

        for (let dse of stageManager.activeDSEs) {
            if (dse === candidate || dse._markedForRemoval || dse.state === 'idle') continue;
            if (!candidateSuppresses.includes(dse.metadata.layer)) continue;
            const otherSuppresses = getSuppressedLayers(dse);
            if (otherSuppresses && otherSuppresses.includes(candidateLayer)) {
                return true;
            }
        }

        for (let entry of this.queuedTransitions.values()) {
            const inc = entry.incoming;
            if (!candidateSuppresses.includes(inc.metadata.layer)) continue;
            const otherSuppresses = getSuppressedLayers(inc);
            if (otherSuppresses && otherSuppresses.includes(candidateLayer)) {
                return true;
            }
        }

        return false;
    }

    enforceLayerSuppressions(stageManager) {
        const suppressed = this.collectSuppressedLayers(stageManager);
        if (suppressed.size === 0) return;

        for (let [layer, entry] of this.queuedTransitions) {
            if (suppressed.has(layer) && !entry.incoming.metadata.isVoid) {
                this.queuedTransitions.delete(layer);
                this.suppressedVacatedLayers.add(layer);
            }
        }

        for (let dse of stageManager.activeDSEs) {
            if (dse._markedForRemoval) continue;
            if (!dse.metadata || dse.metadata.lifecycle !== 'managed' || dse.metadata.isVoid) continue;
            if (suppressed.has(dse.metadata.layer)) {
                dse._markedForRemoval = true;
                this.pendingSwaps.delete(dse);
                this.suppressedVacatedLayers.add(dse.metadata.layer);
            }
        }
    }

    registerDSE(dse) {
        if (this.registeredDSEs.includes(dse)) return;

        dse.state = 'idle';
        dse.stateTime = 0.0;
        dse._markedForRemoval = false;
        dse.currentWeight = getBaseWeight(dse);
        this.registeredDSEs.push(dse);
    }

    applyFatigue(selectedDse) {
        selectedDse.currentWeight = 0.1; // Erschöpfung!

        for (let d of this.registeredDSEs) {
            if (d !== selectedDse && d.metadata.layer === selectedDse.metadata.layer) {
                let baseWeight = getBaseWeight(d);
                d.currentWeight = Math.min(baseWeight, d.currentWeight + (baseWeight * 0.5));
            }
        }
    }

    selectWeightedDSE(candidates) {
        if (candidates.length === 0) return null;
        if (candidates.length === 1) return candidates[0];

        let totalWeight = 0.0;
        for (let c of candidates) totalWeight += c.currentWeight;

        const roll = Math.random() * totalWeight;
        let runningSum = 0.0;
        for (let c of candidates) {
            runningSum += c.currentWeight;
            if (roll <= runningSum) return c;
        }
        return candidates[0];
    }

    _spawnCandidateForLayer(layer, stageManager, info, initialState, activeInstanceCount, hasExclusive, onlyVoid) {
        let visibleCount = stageManager.activeDSEs.filter(d =>
            !d._markedForRemoval &&
            d.metadata.lifecycle === 'managed' &&
            !d.metadata.isVoid
        ).length;

        let candidates = this.registeredDSEs.filter(alt => {
            if (alt.metadata.isDisabled) return false;
            if (hasExclusive && alt.metadata.lifecycle === 'managed' && !alt.metadata.isExclusive) {
                return false;
            }
            if (alt.state !== 'idle' || alt._markedForRemoval) return false;
            if (this.isQueuedIncoming(alt)) return false;
            if (alt.metadata.layer !== layer) return false;
            if (alt.metadata.lifecycle !== 'managed') return false;
            if (!alt.metadata.systems.includes(info.system) && !alt.metadata.systems.includes('all')) return false;
            if ((activeInstanceCount[alt.metadata.name] || 0) >= getMaxInstances(alt)) return false;
            if (alt.metadata.isVoid && visibleCount === 0) return false;
            if (onlyVoid && !alt.metadata.isVoid) return false;
            if (this.hasMutualSuppressionConflict(alt, stageManager)) return false;

            return true;
        });

        if (candidates.length === 0) return null;

        let chosen = this.selectWeightedDSE(candidates);
        this.applyFatigue(chosen);

        chosen.state = initialState;
        chosen.stateTime = 0.0;
        chosen._markedForRemoval = false;
        if (typeof stageManager.invalidateCache === 'function') {
            stageManager.invalidateCache(chosen);
        }
        stageManager.activeDSEs.push(chosen);
        activeInstanceCount[chosen.metadata.name] = (activeInstanceCount[chosen.metadata.name] || 0) + 1;

        return chosen;
    }

    fillEmptyLayers(stageManager, info, initialState = 'starting', targetLayers = null) {
        let layerFilled = { 'background': false, 'floor': false, 'foreground': false, 'overlay': false };
        let activeInstanceCount = {};

        for (let dse of stageManager.activeDSEs) {
            if (!dse._markedForRemoval) {
                layerFilled[dse.metadata.layer] = true;
                activeInstanceCount[dse.metadata.name] = (activeInstanceCount[dse.metadata.name] || 0) + 1;
            }
        }

        for (let [layer, entry] of this.queuedTransitions) {
            if (stageManager.activeDSEs.includes(entry.outgoing)) {
                layerFilled[layer] = true;
                const inc = entry.incoming;
                activeInstanceCount[inc.metadata.name] = (activeInstanceCount[inc.metadata.name] || 0) + 1;
            } else {
                this.queuedTransitions.delete(layer);
            }
        }

        const layers = targetLayers || ['background', 'floor', 'foreground', 'overlay'];

        // --- PRÜFUNG AUF EXKLUSIVES TEST-ELEMENT ---
        const hasExclusive = this.registeredDSEs.some(d =>
            d.metadata.isExclusive &&
            !d.metadata.isDisabled &&
            (d.metadata.systems.includes(info.system) || d.metadata.systems.includes('all'))
        );

        const newlyAddedByLayer = new Map();

        for (let layer of layers) {
            if (!layerFilled[layer]) {
                const suppressed = this.collectSuppressedLayers(stageManager);
                const chosen = this._spawnCandidateForLayer(
                    layer,
                    stageManager,
                    info,
                    initialState,
                    activeInstanceCount,
                    hasExclusive,
                    suppressed.has(layer)
                );

                if (chosen) {
                    layerFilled[layer] = true;
                    newlyAddedByLayer.set(layer, chosen);

                    // Falls ein höherer Layer einen in demselben Aufruf frisch gewählten
                    // niedrigeren Layer unterdrückt, diesen vor Frame 0 direkt ersetzen.
                    const chosenSuppresses = getSuppressedLayers(chosen);
                    if (chosenSuppresses) {
                        for (let sLayer of chosenSuppresses) {
                            const prevNew = newlyAddedByLayer.get(sLayer);
                            if (prevNew && !prevNew.metadata.isVoid) {
                                const idx = stageManager.activeDSEs.indexOf(prevNew);
                                if (idx !== -1) {
                                    stageManager.activeDSEs.splice(idx, 1);
                                }
                                prevNew.state = 'idle';
                                prevNew.stateTime = 0.0;
                                prevNew._markedForRemoval = false;
                                prevNew.currentWeight = getBaseWeight(prevNew);
                                activeInstanceCount[prevNew.metadata.name] =
                                    Math.max(0, (activeInstanceCount[prevNew.metadata.name] || 1) - 1);
                                newlyAddedByLayer.delete(sLayer);

                                const replacement = this._spawnCandidateForLayer(
                                    sLayer,
                                    stageManager,
                                    info,
                                    initialState,
                                    activeInstanceCount,
                                    hasExclusive,
                                    true
                                );
                                if (replacement) {
                                    newlyAddedByLayer.set(sLayer, replacement);
                                } else {
                                    layerFilled[sLayer] = false;
                                }
                            }
                        }
                    }
                }
            }
        }

        // Aktivierte permanente Overlays (z. B. LimitBar) unabhängig von One-Shots auf dem Layer aktivieren
        for (let perm of this.registeredDSEs) {
            if (perm.metadata.isDisabled) continue;
            if (perm.metadata.lifecycle !== 'permanent') continue;
            if (perm.state !== 'idle' || perm._markedForRemoval) continue;
            if (!perm.metadata.systems.includes(info.system) && !perm.metadata.systems.includes('all')) continue;
            if (stageManager.activeDSEs.includes(perm)) continue;

            perm.state = initialState;
            perm.stateTime = 0.0;
            perm._markedForRemoval = false;
            if (typeof stageManager.invalidateCache === 'function') {
                stageManager.invalidateCache(perm);
            }
            stageManager.activeDSEs.push(perm);
        }

        this.enforceLayerSuppressions(stageManager);
        stageManager.sortZOrder();
    }

    setPermanentDseEnabled(name, enabled, stageManager, info, macroState = 'idle') {
        const flag = Boolean(enabled);
        for (let dse of this.registeredDSEs) {
            if (!dse.metadata || dse.metadata.name !== name) continue;
            dse.metadata.isDisabled = !flag;
            const idx = stageManager.activeDSEs.indexOf(dse);

            if (flag) {
                const validSystem = dse.metadata.systems.includes(info.system) || dse.metadata.systems.includes('all');
                if (validSystem && macroState !== 'idle' && idx === -1) {
                    dse.state = 'starting';
                    dse.stateTime = 0.0;
                    dse._markedForRemoval = false;
                    if (typeof stageManager.invalidateCache === 'function') {
                        stageManager.invalidateCache(dse);
                    }
                    stageManager.activeDSEs.push(dse);
                    stageManager.sortZOrder();
                }
            } else if (idx !== -1) {
                dse.state = 'idle';
                dse.stateTime = 0.0;
                dse._markedForRemoval = false;
                if (typeof stageManager.clearPendingBeat === 'function') {
                    stageManager.clearPendingBeat(dse);
                }
                stageManager.activeDSEs.splice(idx, 1);
            }
        }
    }

    forceSystemChange(stageManager, info) {
        this.pendingSwaps.clear();
        this.queuedTransitions.clear();
        this.suppressedVacatedLayers.clear();

        for (let i = stageManager.activeDSEs.length - 1; i >= 0; i--) {
            let dse = stageManager.activeDSEs[i];
            if (!dse.metadata.systems.includes(info.system) && !dse.metadata.systems.includes('all')) {
                dse.state = 'idle';
                dse.stateTime = 0.0;
                dse._markedForRemoval = false;
                if (typeof stageManager.clearPendingBeat === 'function') {
                    stageManager.clearPendingBeat(dse);
                }
                stageManager.activeDSEs.splice(i, 1);
            }
        }

        for (let d of this.registeredDSEs) {
            d.currentWeight = getBaseWeight(d);
        }
    }

    // barStarted: Bühnenwechsel beginnen auf dem Taktstrich.
    manageSwaps(stageManager, info, macroState, dt, barStarted = false) {
        const safeDt = sanitizeDt(dt);

        // --- PRÜFUNG AUF EXKLUSIVES TEST-ELEMENT ---
        const hasExclusive = this.registeredDSEs.some(d =>
            d.metadata.isExclusive &&
            !d.metadata.isDisabled &&
            (d.metadata.systems.includes(info.system) || d.metadata.systems.includes('all'))
        );

        this.enforceLayerSuppressions(stageManager);
        const suppressedBeforeRelease = this.collectSuppressedLayers(stageManager);

        // 1. Vorgemerkte sequenzielle Uebergaenge auf opaken Layern freigeben,
        // sobald der ausgehende DSE vollstaendig ausgeblendet wurde.
        for (let [layer, entry] of this.queuedTransitions) {
            if (stageManager.activeDSEs.includes(entry.outgoing)) continue;

            this.queuedTransitions.delete(layer);
            const incoming = entry.incoming;
            const validSystem = incoming.metadata.systems.includes(info.system) || incoming.metadata.systems.includes('all');
            const blockedByExclusive = hasExclusive && incoming.metadata.lifecycle === 'managed' && !incoming.metadata.isExclusive;
            const blockedBySuppression = suppressedBeforeRelease.has(layer) && !incoming.metadata.isVoid;
            const layerAlreadyOccupied = stageManager.activeDSEs.some(
                active => active.metadata.layer === layer && !active._markedForRemoval
            );

            if (
                !incoming.metadata.isDisabled &&
                !blockedByExclusive &&
                !blockedBySuppression &&
                validSystem &&
                incoming.state === 'idle' &&
                !layerAlreadyOccupied &&
                !this.hasMutualSuppressionConflict(incoming, stageManager)
            ) {
                incoming.state = 'starting';
                incoming.stateTime = 0.0;
                incoming._markedForRemoval = false;
                if (typeof stageManager.invalidateCache === 'function') {
                    stageManager.invalidateCache(incoming);
                }
                stageManager.activeDSEs.push(incoming);
                stageManager.sortZOrder();
            }
        }

        // Swaps bewusst nur in playing/buildup, damit Climax & Afterglow nicht abgeschnitten werden.
        const swappableStates = ['playing', 'buildup'];
        const canSwap = dse => dse.metadata.lifecycle === 'managed' && swappableStates.includes(dse.state);

        for (let [dse] of this.pendingSwaps) {
            if (!stageManager.activeDSEs.includes(dse) || dse._markedForRemoval || !canSwap(dse)) {
                this.pendingSwaps.delete(dse);
            }
        }

        for (let dse of stageManager.activeDSEs) {
            if (dse._markedForRemoval) continue;

            // --- EXKLUSIVES TESTING-FADE-OUT ---
            if (hasExclusive && dse.metadata.lifecycle === 'managed' && !dse.metadata.isExclusive) {
                dse._markedForRemoval = true;
                this.pendingSwaps.delete(dse);
                continue;
            }

            if (canSwap(dse) && dse.stateTime >= dse.metadata.duration && !this.pendingSwaps.has(dse)) {
                this.pendingSwaps.set(dse, { wait: 0.0 });
            }
        }

        for (let [dse, pending] of this.pendingSwaps) {
            pending.wait += safeDt;
            if (!barStarted && pending.wait < SWAP_BARLESS_TIMEOUT) continue;

            const suppressed = this.collectSuppressedLayers(stageManager);
            const layerSuppressed = suppressed.has(dse.metadata.layer);

            let otherVisibleCount = stageManager.activeDSEs.filter(d =>
                d !== dse &&
                !d._markedForRemoval &&
                d.metadata.lifecycle === 'managed' &&
                !d.metadata.isVoid
            ).length;

            let activeInstanceCount = {};
            for (let active of stageManager.activeDSEs) {
                if (active !== dse && !active._markedForRemoval) {
                    activeInstanceCount[active.metadata.name] = (activeInstanceCount[active.metadata.name] || 0) + 1;
                }
            }
            for (let entry of this.queuedTransitions.values()) {
                activeInstanceCount[entry.incoming.metadata.name] = (activeInstanceCount[entry.incoming.metadata.name] || 0) + 1;
            }

            let candidates = this.registeredDSEs.filter(alt => {
                if (alt.metadata.isDisabled) return false;
                if (hasExclusive && alt.metadata.lifecycle === 'managed' && !alt.metadata.isExclusive) return false;
                if (alt._markedForRemoval) return false;
                if (alt.state !== 'idle' && alt !== dse) return false;
                if (this.isQueuedIncoming(alt)) return false;
                if (alt.metadata.layer !== dse.metadata.layer) return false;
                if (alt.metadata.lifecycle !== 'managed') return false;
                if (!alt.metadata.systems.includes(info.system) && !alt.metadata.systems.includes('all')) return false;
                if ((activeInstanceCount[alt.metadata.name] || 0) >= getMaxInstances(alt)) return false;
                if (alt.metadata.isVoid && otherVisibleCount === 0) return false;
                if (layerSuppressed && !alt.metadata.isVoid) return false;
                if (this.hasMutualSuppressionConflict(alt, stageManager)) return false;
                return true;
            });

            if (candidates.length === 0) {
                pending.wait = 0.0;
                continue;
            }

            let chosen = this.selectWeightedDSE(candidates);
            this.pendingSwaps.delete(dse);

            if (chosen === dse) {
                dse.stateTime = 0.0;
                this.applyFatigue(dse);
            } else {
                const layer = dse.metadata.layer;
                const sequentialOpaqueSwap = OPAQUE_LAYERS.has(layer)
                    && !dse.metadata.isVoid
                    && !chosen.metadata.isVoid;

                dse._markedForRemoval = true;
                this.applyFatigue(chosen);

                if (sequentialOpaqueSwap) {
                    this.queuedTransitions.set(layer, { outgoing: dse, incoming: chosen });
                } else {
                    chosen.state = 'starting';
                    chosen.stateTime = 0.0;
                    chosen._markedForRemoval = false;
                    if (typeof stageManager.invalidateCache === 'function') {
                        stageManager.invalidateCache(chosen);
                    }
                    stageManager.activeDSEs.push(chosen);
                    stageManager.sortZOrder();
                }
            }
        }

        // Neu eingestiegene Suppressoren aus obigem Swap sofort durchsetzen
        this.enforceLayerSuppressions(stageManager);

        // Zuvor durch Suppression geräumte Layer wieder beleben, sobald keine
        // aktive/ausblendende Suppression mehr auf ihnen liegt.
        if (this.suppressedVacatedLayers.size > 0 && swappableStates.includes(macroState)) {
            const currentSuppressed = this.collectSuppressedLayers(stageManager);
            const layersToRefill = [];

            for (let layer of this.suppressedVacatedLayers) {
                if (currentSuppressed.has(layer)) continue;

                const occupied = stageManager.activeDSEs.some(
                    d => d.metadata.layer === layer && d.state !== 'idle'
                );
                if (!occupied && !this.queuedTransitions.has(layer)) {
                    layersToRefill.push(layer);
                }
            }

            if (layersToRefill.length > 0) {
                this.fillEmptyLayers(stageManager, info, 'starting', layersToRefill);
                for (let layer of layersToRefill) {
                    this.suppressedVacatedLayers.delete(layer);
                }
            }
        }
    }

    triggerPresenter(stageManager, info, trackMetadata) {
        // Manche Effekte nennen das laufende Stück in ihrem Text.
        for (const dse of this.registeredDSEs) {
            if (typeof dse.announceTrack === 'function') dse.announceTrack(trackMetadata);
        }

        let candidates = this.registeredDSEs.filter(d =>
            !d.metadata.isDisabled &&
            d.metadata.lifecycle === 'oneshot' &&
            (d.metadata.systems.includes(info.system) || d.metadata.systems.includes('all'))
        );

        if (candidates.length > 0) {
            let presenter = candidates[0];

            if (typeof presenter.setTrackInfo === 'function') {
                presenter.setTrackInfo(trackMetadata);
            } else {
                presenter.trackInfo = trackMetadata;
            }

            let idx = stageManager.activeDSEs.indexOf(presenter);
            presenter.state = 'starting';
            presenter.stateTime = 0.0;
            presenter._markedForRemoval = false;
            if (typeof stageManager.invalidateCache === 'function') {
                stageManager.invalidateCache(presenter);
            }
            if (idx === -1) {
                stageManager.activeDSEs.push(presenter);
                stageManager.sortZOrder();
            }
        }
    }
}