Here is the completely revised and expanded **Technical Specification** for `v1.2.0`. It now fully documents the ECS (Entity-Component-System) architecture, the zero-allocation data models, the separated DJ skills, and features the brand-new chapter detailing all DSEs and their precise reactions to macro/micro dynamics.

Save this document as `doc/Technical_spec.md`.

***

```markdown
# 💾 TECHNICAL SPECIFICATION: AUDIO-VISUAL PIPELINE & SCENE-DJ ARCHITECTURE
**Version:** 1.2.0 (Modular ECS-Pattern Revision)

This document outlines the architectural blueprint of the Chiptunes Fantasy real-time audio-visual pipeline. To maintain strict separation of concerns and guarantee 60FPS performance on low-end devices, the system decouples audio emulation, DSP analysis, scene orchestration, and rendering into distinct, zero-allocation modules.

---

## 1. The Audio-Visual Pipeline

The core rendering loop utilizes a **Unidirectional Data Flow**. State changes propagate strictly from the application layer down to the visual layer. The `SceneDJ` acts as a facade, coordinating data between specialized sub-modules ("Skills") without executing rendering code itself.

```mermaid
graph TD
    subgraph Audio Engine [1. Audio & Emulation Layer]
        A[Binary Parsers: YM, SID, MOD] -->|Frames| B(AudioWorklet Core)
        B ==>|48kHz PCM Audio| Speaker((Speaker))
        B -.->|Measured levels, bands, pattern row| C[visualizer.js]
        A -.->|playbackSessionId| C
    end

    subgraph Instrumentation [2. Track Instrumentation Layer]
        C -->|Raw Data| D[TrackMonitor]
        D -->|Mutates in place| E[(TrackInfo)]
        D -->|Mutates in place| F[(TrackDynamics)]
    end

    subgraph Scene DJ [3. Scene-DJ Orchestrator]
        E & F --> G[SceneDJ Facade]
        
        G <-->|1. Calculate Tension & Macro State| H[TensionManager]
        G <-->|2. Evaluate Playtime & Roll Swaps| I[SetlistManager]
        G <-->|3. Update Lifecycles & Z-Order| J[StageManager]
    end

    subgraph DSE Presentation [4. DSE Rendering Layer]
        J -->|Dispatch Render Call with Metrics| K[Active DSE Pool]
        K -->|Draws| L[HTML5 Canvas]
    end

    style B fill:#352879,stroke:#6c5eb5,color:#fff
    style D fill:#aa4400,stroke:#ff8800,color:#fff
    style G fill:#005500,stroke:#55ff55,color:#fff
    style K fill:#222,stroke:#fff,color:#fff
```

---

## 2. Track Instrumentation (`TrackMonitor`)

The `TrackMonitor` is the ear of the Scene DJ. It translates what the running core has measured (`js/audio/chip-details.js`) and the app state into two **zero-allocation data classes**. Two helpers do the listening:

*   `OnsetDetector`: finds attacks in the bass, mid and treble levels of the finished sound and in the level of each voice. An attack is a clear rise above the decay of the previous tone, always compared with the tune itself. It never reports more than seven per second.
*   `BeatClock`: knows beat and bar. MOD and XM report the row being played. For all other formats the clock finds the tempo by autocorrelation of the attacks and weighs the 16 rows of a bar.

### 2.1. `TrackInfo` (Static Context)
Contains metadata about the currently playing song. 
*   `system` (String): The active hardware tab (`'c64'`, `'amiga'`, `'atari'`).
*   `sessionId` (Number): A monotonically increasing ID. When this changes, the DJ executes a hard reset on tension accumulators (Unidirectional State Syncing).
*   `isPlaying` (Boolean): Global playback state driving the "Instant Wake-Up" or "Soft Sleep" transitions.

### 2.2. `TrackDynamics` (Real-Time Metrics)
Updated every frame (60Hz). Contains the heavily filtered DSP metrics utilized by the DSEs.
*   `masterEnergy` (Float): Smoothed mean of the channel levels, relative to the loudest channel of the tune.
*   `transientPulse` (Float): Rise of the finished sound at this moment.
*   `beatEnvelope` (Float): An exponential decay curve (`0.0 -> 1.0`). It starts at full amplitude for every beat.
*   `beatStrength` (Float): Continuous strength (`0.0 -> 1.0`) of the last beat, relative to the strongest attack of the last seconds.
*   `beatLevel` (Integer): Shared classification of that strength: `0` = none, `1` = soft, `2` = medium, `3` = hard.
*   `beatImpulse` (Float): Strength-weighted microdynamic response, calculated as `beatEnvelope[0] × beatStrength` and decaying without changing the retained strength or level.
*   `beatStarted` / `beatCount`: Exact one-frame beat event and beat number for discrete pattern, palette, formation, direction, or layout changes. The number is divisible by four exactly once per bar.
*   `barStarted`: One-frame event at each bar line. Scene changes and the climax wait for it.
*   `rawEnergyState` (String): The instantaneous, debounced threshold evaluation (`'playing'`, `'buildup'`, `'climax'`).

---

## 3. The Scene-DJ (Coordinator & Skills)

The `SceneDJ` delegates all logic to specialized "Skills" (Sub-Modules).

### Skill 1: `TensionManager` (Macro-Dynamics)
Reads the crowd and builds suspense using a mathematical accumulator (`tension`).
*   **Logic:** Integrates energy, momentum and register novelty over time. All three machines use the same speed; it nearly triples while every channel is loud.
*   **The Climax Lock:** Once `tension >= 20.0`, the state locks into `climax` at the next bar line. One half of the hold time belongs to the climax, the other half to the afterglow.
*   **Debouncing:** Implements a `0.5s` `MIN_BUILDUP_TIME` to prevent chaotic visual flickering between `playing` and `buildup` states.

### Skill 2: `SetlistManager` (Crate Digger / Swapping)
Responsible for variety and aesthetic coherence.
*   **Weighted Roulette Selection:** Uses `metadata.weight` to randomly select elements for a specific layer.
*   **Dynamic Weight Penalties:** If the roulette re-selects the currently active DSE, its `weight` is halved and its `stateTime` is reduced by 5s to force faster re-rolls, preventing visual stagnation.
*   **Black-Screen Protection:** Evaluates the active pool. If all non-overlay layers resolve to `isVoid === true`, it forces a re-roll of one layer to a physical GFX element to ensure the canvas is never completely empty.

### Skill 3: `StageManager` (Lifecycle & Crossfades)
The stage technician managing the active visual pool.
*   **State Machine:** Routes DSEs smoothly through `idle` $\to$ `starting` (1.5s) $\to$ `[macroState]` $\to$ `stopping` (1.5s) $\to$ `idle`.
*   **Instant Wake-Up:** Bypasses debouncing when transitioning from a stopped (`idle`) state to playback, triggering an immediate visual fade-in and a fresh DSE roulette roll.
*   **Z-Order Sorting:** Enforces strict rendering order (`background` $\to$ `floor` $\to$ `foreground` $\to$ `overlay`).
*   **Graded Metrics Routing:** Clamps `beatStrength`, maps `beatLevel` through the shared `getBeatLevel(...)` thresholds, and forwards `beatImpulse` to the persistent DSE metrics wrapper.
*   **Legacy Compatibility:** Metrics without graded fields retain full-strength beat behavior. A reusable one-element buffer supplies the impulse fallback without allocating new metric arrays in the render loop.

---

## 4. DSE Metadata Contract

Visual effects are decoupled classes registered inside `dse/registry.js`. The `defineDSE` wrapper validates the schema at compile time.

| Property | Type | Description |
| :--- | :--- | :--- |
| `name` | `String` | Human-readable class identifier. |
| `computerType` | `Array` | Hardware compatibility (`['c64']`, `['amiga']`, `['atari']`, `['all']`). |
| `placementType` | `String` | Z-Order assignment (`background`, `floor`, `foreground`, `overlay`). |
| `weight` | `Number` | Relative probability weight for the Roulette-Wheel selection. |
| `minPlayTime` | `Number` | Minimum seconds the DSE must run before it can be swapped. `Infinity` creates a permanent lock (used for the LimitBar). |
| `climaxHoldTime`| `Number` | The duration (in seconds) the DSE requests to stay in climax after track energy drops. The DJ uses `Math.max()` of all active DSEs. |
| `isVoid` | `Boolean` | Flags a zero-CPU transparent placeholder used for screen clearing. |

---

## 5. DSE Arsenal & Reactivity Mapping

Demo-Scene-Elements are designed to react to **Macro-Dynamics** (the overall `state` string managing base speed and pattern complexity) and **Micro-Dynamics**. Continuous reactions use `metrics.beatImpulse[0]`, while discrete changes require the exact `beatStarted`/`beatCount` event. A retained beat level during envelope decay is not a new event. All spatial modifiers are wrapped in "Continuous Math" low-pass interpolators to prevent visual teleportation during state transitions.

### 5.1. `LimitBar` (Overlay, currently disabled)
*   **Function:** Borderless tension accumulation meter, retained for isolated diagnostics but excluded from the active setlist through `.disabled()`.
*   **Macro-Reaction:** Bar width is mapped precisely to `tensionPct`. Color milestones change based on segment position (50% warning, 100% climax).
*   **Micro-Reaction:** `beatImpulse[0]` grades C64 raster borders, the Amiga sweep, and Atari spark count/length. The climax strobe also follows the weighted impulse.
*   **System Styling:** C64 chunky blocks & rasterbars; Amiga copper-sweeps; Atari ST quantized neon segments & aliased vector sparks. Entry and exit use a structural vertical slide without alpha blending.

### 5.2. `RetroSunset` (Background)
*   **Function:** A sunset over water, one scene per machine. The Atari ST version bows to the martial arts games of its time.
*   **Macro-Reaction (`state`):** The tension raises the sun. In the afterglow it sinks, and night or blue hour follows.
*   **Micro-Reaction (`beat`):** Every beat sends a streak of light across the water. On the Atari ST the fighter picks his move by the strength of the beat.
*   **System Styling:** C64 raster-line sky with dithered glow, coast and palms; Amiga copper sky with drifting cloud playfields and water that mirrors the lines above it; Atari ST four Timer B zones that give four of the 16 registers a new job on the way down.

### 5.3. `Starfield` (Background)
*   **Function:** Universal 3D warp starfield.
*   **Macro-Reaction (`state`):** Adjusts the base Z-axis warp velocity (`smoothedWarp`).
*   **Micro-Reaction (`beatImpulse`):** Grades instantaneous warp travel and system accents: C64 raster wobble, Amiga nebula/climax brightness, and an integer Atari star-size kick.
*   **Discrete Events:** Pattern and palette changes still require exact `beatStarted`/`beatCount` events; envelope decay cannot retrigger them.
*   **System Styling:** Deterministic recycling, integer rasterization, system-correct palettes, and bounded star pools on every system.

### 5.4. `Copperbars` (Floor)
*   **Function:** 3D Helix rasterbars.
*   **Macro-Reaction (`state`):** Scales the orbital `targetAmplitude` and rotation `targetSpeed`. Transitions unlock new behavioral patterns.
*   **Micro-Reaction (`beatImpulse`):** Grades the vertical nudge, climax interference, and core `punch` thickness. Formation and Copperlist changes remain restricted to exact fourth-beat events.

### 5.5. `TrackPresenter` (One-Shot Overlay)
*   **Function:** Three-second track-information overlay rendered entirely with deterministic bitmap typography.
*   **Micro-Reaction (`beatImpulse`):** Grades system-specific panel movement in `playing`, `buildup`, and `climax`; the climax also adds a horizontal title nudge.
*   **Discrete Events:** Layout changes remain restricted to exact fourth-beat events. Afterglow adds no panel kick, and the one-shot lifecycle is unchanged.

### 5.6. `AmigaCube` / `AtariBobs` (Foreground)
*   **Function:** Central 3D focal points (a glenz vector body with real transparency from six bitplanes / three chains of pre-rendered bobs on knotted paths).
*   **Macro-Reaction (`state`):** Increases target orbital or rotational speeds.
*   **Micro-Reaction (`beat`):** The voices stretch the spikes of the cube and thicken the chains; a beat runs through the chains as a swelling.
*   **Special:** Both measure their size by the shorter side of the stage, so they stay round on phones and in the flat window strip.

### 5.7. `VoidElement` (Floor / Background / Foreground)
*   **Function:** A structural placeholder returning empty render passes. It intentionally has no beat response, reads no visual metrics, and issues no drawing operations.
*   **Usage:** Allows the DJ's Roulette-Wheel to periodically clear specific Z-layers (e.g., hiding the Copperbars) to let the background elements breathe. Secured by the DJ's Black-Screen Protection to ensure the screen never goes completely blank.
```

***

