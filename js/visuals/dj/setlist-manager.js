// =========================================================
// SCENE-DJ SKILL: SETLIST MANAGER (Fatigue Edition)
// Flawless Anti-Blackout prevention at source and organic
// Round-Robin weight recovery (Fatigue System).
// Dazu: abgeschaltete Effekte (disabled), Ebenen, die Platz machen (suppressedLayers), und das Solo,
// bei dem ein einzelner Effekt allein auf der Bühne bleibt. Die Exact-Besetzung spielt nacheinander,
// ein Part nach dem anderen, wie eine echte Demo.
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

function runsOn(dse, system) {
    return dse.metadata.systems.includes(system) || dse.metadata.systems.includes('all');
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
        this.solo = null;           // dieser Effekt bleibt allein auf der Bühne
        this.isSequence = false;    // ein Part nach dem anderen statt Ebenen übereinander
        this.part = null;
        this.hasPartEntered = false;
        this.unplayed = [];         // Parts, die in dieser Runde noch kommen
        this.track = null;
    }

    // Tauscht die Besetzung in einem harten Schnitt. Der vorderste Effekt macht in der anderen Fassung
    // weiter, damit man beide vergleichen kann.
    changeCast(dses, stageManager, info, macroState, { isSequence }) {
        const soloName = this.solo?.metadata.name ?? null;
        const visible = stageManager.activeDSEs.filter(({ metadata }) => metadata.lifecycle === 'managed' && !metadata.isVoid);
        const leadName = soloName ?? visible.pop()?.metadata.name;
        const permanent = this.registeredDSEs.filter(dse => dse.metadata.lifecycle === 'permanent');
        for (const dse of stageManager.activeDSEs) {
            if (permanent.includes(dse)) continue;
            dse.state = 'idle';
            dse._markedForRemoval = false;
        }
        stageManager.activeDSEs = stageManager.activeDSEs.filter(dse => permanent.includes(dse));
        this.pendingSwaps.clear();
        this.clearQueuedTransitions();
        this.registeredDSEs = permanent;
        for (const dse of dses) this.registerDSE(dse);
        this.isSequence = isSequence;
        this.part = null;
        this.unplayed = [];
        this.solo = null;
        if (this.track) this.tellTrack(info);
        const lead = this.registeredDSEs.find(dse => dse.metadata.name === leadName && runsOn(dse, info.system)) ?? null;
        if (soloName) this.solo = lead;
        else if (isSequence) this.part = lead;
        if (macroState === 'idle') return;
        if (lead) this.enter(lead, stageManager, macroState);
        this.fillEmptyLayers(stageManager, info, macroState);
    }

    clearQueuedTransitions() {
        this.queuedTransitions.clear();
        this.suppressedVacatedLayers.clear();
    }

    // name: Effekt, der allein bleiben soll, oder null für die Show mit allen Ebenen
    setSolo(name, stageManager, info, macroState) {
        const before = this.solo;
        this.solo = this.registeredDSEs.find(dse => dse.metadata.name === name && runsOn(dse, info.system)) || null;
        if (this.solo) {
            this.keepOnly(this.solo, stageManager, info, macroState);
            return name;
        }
        this.part = this.isSequence ? before : null;
        if (before && macroState !== 'idle') {
            if (before.state === 'playing' || before.state === 'buildup') before.stateTime = 0.0; // bleibt noch eine Runde
            this.fillEmptyLayers(stageManager, info);
        }
        return null;
    }

    // Räumt die Bühne für den einen Effekt und holt ihn zurück, falls er fehlt. Überblendet wird wie in
    // der Show: Vordergründe sofort, deckende Ebenen nacheinander.
    keepOnly(chosen, stageManager, info, macroState, initialState = 'starting') {
        this.pendingSwaps.clear();
        this.clearQueuedTransitions();
        let isLayerFree = true;
        for (const dse of stageManager.activeDSEs) {
            if (dse === chosen || dse.metadata.lifecycle === 'permanent') continue;
            dse._markedForRemoval = true;
            if (OPAQUE_LAYERS.has(chosen.metadata.layer) && dse.metadata.layer === chosen.metadata.layer) isLayerFree = false;
        }
        if (stageManager.activeDSEs.includes(chosen)) {
            if (chosen.metadata.lifecycle === 'managed') chosen._markedForRemoval = false;
        } else if (isLayerFree && macroState !== 'idle' && runsOn(chosen, info.system)) {
            this.enter(chosen, stageManager, initialState);
            stageManager.sortZOrder();
        }
    }

    // Jeder Part kommt einmal an die Reihe, bevor sich einer wiederholt. Gewechselt wird auf der Eins.
    playParts(stageManager, info, macroState, isBar, initialState) {
        const { part } = this;
        const isOnStage = stageManager.activeDSEs.includes(part);
        this.hasPartEntered ||= isOnStage;
        const isOver = part && (part.metadata.lifecycle === 'oneshot'
            ? this.hasPartEntered && (!isOnStage || part._markedForRemoval)
            : isBar && isOnStage && part.stateTime >= part.metadata.duration && (macroState === 'playing' || macroState === 'buildup'));
        if (!part || isOver || !runsOn(part, info.system)) this.part = this.nextPart(info);
        if (this.part) this.keepOnly(this.part, stageManager, info, macroState, initialState);
    }

    nextPart(info) {
        if (this.unplayed.length === 0) {
            this.unplayed = this.registeredDSEs.filter(dse => dse.metadata.lifecycle === 'managed'
                && !dse.metadata.isVoid && !dse.metadata.isDisabled && dse !== this.part && runsOn(dse, info.system));
        }
        this.hasPartEntered = false;
        const [next] = this.unplayed.splice(Math.floor(Math.random() * this.unplayed.length), 1);
        return next ?? null;
    }

    enter(dse, stageManager, state) {
        dse.state = state;
        dse.stateTime = 0.0;
        dse._markedForRemoval = false;
        if (typeof stageManager.invalidateCache === 'function') stageManager.invalidateCache(dse);
        stageManager.activeDSEs.push(dse);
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

    _spawnCandidateForLayer(layer, stageManager, info, initialState, activeInstanceCount, onlyVoid) {
        let visibleCount = stageManager.activeDSEs.filter(d =>
            !d._markedForRemoval &&
            d.metadata.lifecycle === 'managed' &&
            !d.metadata.isVoid
        ).length;

        let candidates = this.registeredDSEs.filter(alt => {
            if (alt.metadata.isDisabled) return false;
            if (alt.state !== 'idle' || alt._markedForRemoval) return false;
            if (this.isQueuedIncoming(alt)) return false;
            if (alt.metadata.layer !== layer) return false;
            if (alt.metadata.lifecycle !== 'managed') return false;
            if (!runsOn(alt, info.system)) return false;
            if ((activeInstanceCount[alt.metadata.name] || 0) >= getMaxInstances(alt)) return false;
            if (alt.metadata.isVoid && visibleCount === 0) return false;
            if (onlyVoid && !alt.metadata.isVoid) return false;
            if (this.hasMutualSuppressionConflict(alt, stageManager)) return false;

            return true;
        });

        if (candidates.length === 0) return null;

        let chosen = this.selectWeightedDSE(candidates);
        this.applyFatigue(chosen);

        this.enter(chosen, stageManager, initialState);
        activeInstanceCount[chosen.metadata.name] = (activeInstanceCount[chosen.metadata.name] || 0) + 1;

        return chosen;
    }

    fillEmptyLayers(stageManager, info, initialState = 'starting', targetLayers = null) {
        this.enterPermanents(stageManager, info, initialState);
        if (this.solo) {
            this.keepOnly(this.solo, stageManager, info, 'playing', initialState);
            return;
        }
        if (this.isSequence) {
            this.playParts(stageManager, info, 'playing', false, initialState);
            return;
        }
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

        this.enforceLayerSuppressions(stageManager);
        stageManager.sortZOrder();
    }

    // Die Limitleiste steht über allem, auch über einem Solo.
    enterPermanents(stageManager, info, initialState) {
        for (const dse of this.registeredDSEs) {
            if (dse.metadata.lifecycle !== 'permanent' || dse.metadata.isDisabled || !runsOn(dse, info.system)) continue;
            if (dse.state !== 'idle' || stageManager.activeDSEs.includes(dse)) continue;
            this.enter(dse, stageManager, initialState);
        }
    }

    setPermanentDseEnabled(name, enabled, stageManager, info, macroState = 'idle') {
        const flag = Boolean(enabled);
        for (let dse of this.registeredDSEs) {
            if (!dse.metadata || dse.metadata.name !== name) continue;
            dse.metadata.isDisabled = !flag;
            const idx = stageManager.activeDSEs.indexOf(dse);

            if (flag) {
                if (runsOn(dse, info.system) && macroState !== 'idle' && idx === -1) {
                    this.enter(dse, stageManager, 'starting');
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
        if (this.solo && !runsOn(this.solo, info.system)) this.solo = null;

        for (let i = stageManager.activeDSEs.length - 1; i >= 0; i--) {
            let dse = stageManager.activeDSEs[i];
            if (!runsOn(dse, info.system)) {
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
        if (this.solo) {
            this.keepOnly(this.solo, stageManager, info, macroState);
            return;
        }
        if (this.isSequence) {
            this.playParts(stageManager, info, macroState, barStarted);
            return;
        }
        const safeDt = sanitizeDt(dt);

        this.enforceLayerSuppressions(stageManager);
        const suppressedBeforeRelease = this.collectSuppressedLayers(stageManager);

        // 1. Vorgemerkte sequenzielle Uebergaenge auf opaken Layern freigeben,
        // sobald der ausgehende DSE vollstaendig ausgeblendet wurde.
        for (let [layer, entry] of this.queuedTransitions) {
            if (stageManager.activeDSEs.includes(entry.outgoing)) continue;

            this.queuedTransitions.delete(layer);
            const incoming = entry.incoming;
            const blockedBySuppression = suppressedBeforeRelease.has(layer) && !incoming.metadata.isVoid;
            const layerAlreadyOccupied = stageManager.activeDSEs.some(
                active => active.metadata.layer === layer && !active._markedForRemoval
            );

            if (
                !incoming.metadata.isDisabled &&
                !blockedBySuppression &&
                runsOn(incoming, info.system) &&
                incoming.state === 'idle' &&
                !layerAlreadyOccupied &&
                !this.hasMutualSuppressionConflict(incoming, stageManager)
            ) {
                this.enter(incoming, stageManager, 'starting');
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
                if (alt._markedForRemoval) return false;
                if (alt.state !== 'idle' && alt !== dse) return false;
                if (this.isQueuedIncoming(alt)) return false;
                if (alt.metadata.layer !== dse.metadata.layer) return false;
                if (alt.metadata.lifecycle !== 'managed') return false;
                if (!runsOn(alt, info.system)) return false;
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
                    this.enter(chosen, stageManager, 'starting');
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
        this.track = trackMetadata;
        const presenter = this.tellTrack(info);
        if (!presenter || this.solo) return; // neben einem einzelnen Effekt hat die Ansage nichts zu suchen

        if (this.isSequence) {
            this.part = presenter;
            this.hasPartEntered = false;
            this.keepOnly(presenter, stageManager, info, 'playing');
            return;
        }
        const idx = stageManager.activeDSEs.indexOf(presenter);
        if (idx !== -1) stageManager.activeDSEs.splice(idx, 1);
        this.enter(presenter, stageManager, 'starting');
        stageManager.sortZOrder();
    }

    // Manche Effekte nennen das laufende Stück in ihrem Text. Liefert die Ansage dieser Maschine.
    tellTrack(info) {
        for (const dse of this.registeredDSEs) {
            if (typeof dse.announceTrack === 'function') dse.announceTrack(this.track);
        }
        const presenter = this.registeredDSEs.find(dse => !dse.metadata.isDisabled &&
            dse.metadata.lifecycle === 'oneshot' && runsOn(dse, info.system));
        if (!presenter) return null;
        if (typeof presenter.setTrackInfo === 'function') presenter.setTrackInfo(this.track);
        else presenter.trackInfo = this.track;
        return presenter;
    }
}
