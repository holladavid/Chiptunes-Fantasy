# 💾 CHIPTUNES FANTASY (v1.7.2)
> **The Ultimate 8-Bit/16-Bit Bare-Metal Music Disk Emulator & Hardware Laboratory**

---

## 🎯 The Vision ("Von Nerds für Nerds")
**Chiptunes Fantasy** is not a simple music player. It is a high-fidelity, real-time emulated music disk and interactive hardware laboratory that runs entirely in your web browser with zero external framework dependencies. Hardware-oriented emulation is validated subsystem by subsystem; measured reference agreement is not a claim of universal chip accuracy.

We do not play MP3s or pre-recorded audio. We parse genuine, vintage binary tracker and music-driver formats (`.sid`, `.hip`, `.hipc`, `.mod`, `.xm`, `.ym`, `.sndh`) and synthesize every single waveform, DMA fetch, filter, and envelope on-the-fly using highly optimized, low-latency asynchronous `AudioWorkletProcessors`.

### 🌌 Why "Fantasy"?
A real Commodore 64, Amiga 500, or Atari ST could *never* execute a cycle-exact sound routine, calculate a 3D vector star, render a PETSCII plasma, and drive a logic analyzer simultaneously—it would have melted the CPU instantly.

But memory paints the past grander than it actually was. **This is our Fantasy.**
Every single *Demo-Scene-Element (DSE)* you see on screen is programmed with ruthless historical accuracy (strict hardware palettes, true bit-banged integer math, zero anti-aliasing). Our `Scene-DJ` then acts as the ultimate virtual orchestrator, taking these isolated, period-accurate effects and layering them into a breathtaking, synchronized demoscene experience that feels *exactly* like our childhood memories.

### 🏛️ The Road Ahead: A Living Museum of the Home-Computer Era
While **Chiptunes Fantasy** began with music at its core—and its spirit is already growing beyond chiptunes alone—our long-term dream is to build a lasting, playable **historical testimony to both the chiptunes and the demoscene of the home-computer era**.

Today, our **Digital Museum** already documents the tracks, their composers, the soundchips, and the hardware engineers who built them. Looking ahead, we want to expand the Museum into an interactive **Demoscene Effects Encyclopedia**:
*   **Read It, Then Watch It Live:** Every classic technique—from *Copperbars*, *Tech-Tech*, and *Open-Border Rasters* to *Rotozoomers*, *Voxel Hills*, *Vector Balls*, *Metaballs*, *Julia Fractals*, and *Flat-Shaded 3D*—paired directly with its matching **Demo-Scene-Element (DSE)** so visitors can inspect and experience the effect right alongside the historical text.
*   **Evolution of Craftsmanship:** Tracing the historical progression of each effect over time—from early, rough hardware tricks to ever smoother, faster, multi-layered breakthroughs as coders pushed 8-bit and 16-bit machines past their limits.
*   **Origins, Pioneers & Milestones:** Recording **who invented each technique**, **which demo or game showcased it first**, and **on which home computer** (C64, Amiga, Atari ST, and their contemporaries) the breakthrough was born.

---

## 🚀 What's New in v1.7.2

Version 1.7.2 delivers **Atari ST 1040STF YM2149F hardware-model calibration and instruction-weighted 68000 SNDH timing**, a **VIC-II/Colodore overhaul of the C64 `SidSiliconBg` Microverse** backed by strict rule-conformance tests, **tiered SVG `<defs>` glow filters and live `SIGNAL GUIDE` telemetry** in Living Silicon, **`IK+` sprite-mirroring polish**, and **Digital Museum fact-checking plus SEO/discovery metadata**.

### 🔊 Atari ST YM2149F STF Calibration & Weighted 68000 SNDH Replay
*   **Nonlinear `32³` ST Node Mixing & Asymmetric `C10` RC Stage (`dsp-utils.js`, `ym2149-core.js`, `ym-exact.js`, `sndh-replay.js`):** Replaced linear three-voice summation with a precomputed `32×32×32` conductance divider LUT (`YM2149_MIX32`) modeling the shared 1 kΩ pull-down (`R8`/`Q1`), paired with the measured ~1.5 dB/step `YM2149_DAC32` curve for per-voice telemetry and the chip-rate asymmetric `StfOutputRC` (`C10 = 0.1 µF`: `7,693.7 Hz` rising / `2,096.6 Hz` falling) before resampling.
*   **250/125 kHz Up-Counters, `R7` Effect Gating & Variable `masterClock` (`ym2149-core.js`, `ym6-effects.js`, `ym-exact.js`):** Switched tone, envelope (`250 kHz` `/8` prescaler) and noise (`125 kHz`) dividers to hardware-style up-counting so mid-wave period updates take effect within 8 YM cycles; added `YM_REG_MASKS` readback masking (`readRegister()`); decoupled Digidrum forced gating from `SID-Voice`/`Sinus-SID` via `voiceForceGate` so `R7` tone/noise modulation stays intact; and enabled dynamic `250 kHz – 8 MHz` `masterClock` reconfiguration in `ym-exact` (skipping dump `R13 = $FF` writes while preserving native `$FF` R13 execution on `$FF8802`).
*   **Instruction-Weighted 68000 SNDH Timing & ST Bus Fidelity (`m68k.js`, `atari-st-bus.js`, `sndh-replay.js`, `sndh-exact.js`):** Added zero-allocation `lastCycles`/`eaCycles` weights paced against `cpuWaitCycles` in 4-clock (`2 MHz` YM) bus quanta; fixed `A7`/`USP` swapping across `SR` writes/`enterException`/`RTE` and `MOVEM (An)+` self-restore edge cases; added dynamic PAL/NTSC Shifter scanline video counter readbacks (`$FF8205/$07/$09`); preserved validly routed auxiliary timers and `$FFFA17` software-EOI mode; switched auto-looping to in-place `SndhMachine.restart()` (zero 4 MiB RAM reallocation); and added `renderIdleSample()` so paused fade-outs decay cleanly through `AtariAnalogFilter`.

### 🕹️ `SidSiliconBg` Microverse Overhaul & `IK+` Sprite Alignment
*   **VIC-II/Colodore `SidSiliconBg` Rewrite & Rule Suite (`sid-silicon-bg.js`, `test/sid-silicon-bg.rules.test.mjs`):** Enforces a strict `0.55 × height` floor-horizon contract for all primary schematic blocks; adds 4 discrete palette-ramp cooling stages (`HOT`/`WARM`/`COOL`/`COLD`), `$D021`-style copper raster sweeps, SID hardware ADSR attack/decay/release curves, 23-bit LFSR fat-pixel noise (`TEST` reset), a 2-pole VCF spectrum transfer analyzer with climax moiré and `$D417` routing LEDs, landscape OUT-stage VU bars, a `3×6` Manhattan-path electron multiplexer, Schmitt-triggered tension hysteresis, `createXorshift32` determinism, and `1.5 s` Bayer 4×4 raster-beam transitions—verified by a new 23-test rule-conformance suite.
*   **Atari ST `IK+` Keyframes & Mirror Sync (`ik-fighter-sprites.js`):** Re-proportioned key 44-column fighter poses for consistent limb lengths and planted support-foot columns, and introduced pixel-snapped `fillFacing()` mirroring in `drawFighterTrailingDetail()` so hair and headband trails lock identically to `drawCompiledSprite()` on both facings.

### 🧬 Living Silicon SVG Glow, Interactive `SIGNAL GUIDE` & Framed SID Meter
*   **Tiered `<defs>` SVG Glow & Eco Mode (`base-chip.js`, `sid-6581.js`, `paula-8364.js`, `ym-2149.js`, `style.css`):** Replaced hot per-frame inline `drop-shadow` strings with prebuilt multi-tier SVG `<filter>` definitions (`userSpaceOnUse` bbox-safe fallbacks for thin buses/elements) and added `body.eco-mode` rules pausing packet animations and disabling SVG glow filters.
*   **Interactive `SIGNAL GUIDE` & Framed SID Activity Meter (`base-chip.js`, `sid-meter.js`, `style.css`):** Upgraded the collapsible guide into a 6-stage architecture breakdown with a visual swatch key, hardware notes, and open-gated live telemetry cells (`isGuideOpen()`); refined `SidMeter` with a framed chassis (`clamp(180px, 16vw, 235px)`), per-voice meter bays, 3-zone level segments, scale ticks, `#sid-meter-glow` LEDs, and head-bar highlighting.

### 📚 Museum Fact-Check, Deep-Dive Sync & Web Discovery
*   **Editorial & Technical Documentation (`museum.js`, `technical-deep-dive-atari.md`):** Fact-checked and copy-edited the SID, Paula, and YM2149 museum dossiers (marking open verification notes as hidden `<!-- PRÜFEN: ... -->` comments) and synchronized `technical-deep-dive-atari.md` with the STF calibration, `YMT1`/`YMT2`, `YM2!`, and weighted-68000 behavior.
*   **SEO, Social Metadata & Crawling (`index.html`, `robots.txt`, `sitemap.xml`):** Added canonical URL, Open Graph / Twitter Card tags, `WebApplication` JSON-LD structured data, semantic `.sr-only` `<header>` landmark, `<noscript>` notice, `robots.txt`, and `sitemap.xml`.

---

## ✨ Core Features & Architecture

### 🎬 Scene-DJ & System-Accurate Demo-Scene Elements (DSEs)
*   **PAL VBL Orchestration (`50 / 25 / 16.7 / 12.5 Hz`):** Our `Scene-DJ` drains due audio-timed snapshots (`VisualSnapshotQueue`), monitors channel energies, track novelty, global and per-channel beat strength (`soft` / `medium` / `hard` impulses vs. exact musical beat boundaries with immediate onset cache refresh), and configurable macro tension buildup (`playing`, `buildup`, `climax`, `afterglow`) to choreograph layered background, floor, foreground, and presenter/limit overlays—spanning classic *Castles*, *Retro Sunsets*, *Kefrens Checkerboards*, *PETSCII Plasmas*, *C64 Raster Tunnels/Roads/SID Microverse*, *Amiga Voxel Hills/Twisters/Vector Balls/Copper Dual-Playfield Rotozoomers*, and *Atari ST Timer-B Laser Grids/Pond Ripples/3D Raytraced Bobs/Flat-Shaded Crystals/Julia Cyclers/IK+ Fighters*.
*   **Ruthless Historical Accuracy:** All DSEs run DOM-free inside system-strict retro rasters and hardware color tables (16-color C64 Colodore, 4,096-color 12-bit Amiga OCS, 512-color 9-bit Atari ST Shifter) with Bayer 4×4 ordered dithering, zero alpha blending, and crisp `image-rendering: pixelated` scaling.
*   **Row-Batched FFT Phosphor Analyzer:** 48 logarithmic VFD/phosphor bars from `45 Hz` to `12 kHz` sampled from a 4096-point FFT with DC-offset rejection, time-based peak-hold gravity, and row-batched draw calls.

### 🎛️ Interactive CRT, Scope & Emulation Calibration Deck (`[ CRT / SCOPE ]`, Shortcut `[C]`)
*   **Live Calibration & Persistent Profiles:** Tune CRT optics, oscilloscope parameters, DSE emulation timing, and C64 SID chip temperature in real time via `DisplaySettingsStore` (`localStorage`-persisted) across **FACTORY**, **AUTO SYS** (`C64 → 1702 COMP`, `Amiga → 1084S RGB`, `Atari ST → TRINITRON`), **1084S RGB**, **1702 COMP**, **TRINITRON**, and **DELTA** profiles, with double-click per-slider reset, `[ RESET ]`, and instant **A/B live factory comparison (`[B]`)**.
*   **Linear-Light WebGL CRT Shadow Mask (`crt-shadow-mask.js`):** Gamma-2.0 linear-light pipeline on a `highp` fullscreen triangle with analytical pixel-snapped **Slot**, **Delta**, and **Aperture Grille** masks, 2-pass low-res FBO glass halation (`HIGH` tier), unimodal 3-tap beam filtering, energy-preserving scanline spot-blooming, `1×`/`2×` scanlines, R/B convergence drift, barrel curvature with rounded SDF bezel, $\cos^4$ vignette, and **`GPU: OFF`** / CSS `.scanlines` fallback.
*   **100 Hz-Capped Phosphor Oscilloscope (`oscilloscope.js`):** Decoupled `simulate()`/`compose()` architecture (`10 ms` step cap) delivering identical phosphor persistence across 60 Hz–240 Hz displays, level-normalized Schmitt + `-MSE` triggering, layer-batched drawing, and front-panel **V/DIV Gain**, **Timebase**, **Persistence**, **Phosphor Glow**, **Graticule**, **Beam FX**, **Trigger Mode**, and **Phosphor Tint** (`SYS`, `P31`, `P11`, `AMBER`) controls.
*   **Emulation & Timing (`EMULATION`):** Choose authentic PAL VBL engine refresh divisors (**50 / 25 / 16.7 / 12.5 Hz**), macro **Tension** buildup speed (**SLOW / NORM / FAST**), live **Limit Bar** toggle (**OFF / ON**), and **SID Temp** (**15–75 °C**).

### 🧬 Interactive "Living Silicon" Die & Motherboard Telemetry
Each soundchip pillar drives a real-time SVG silicon die, external motherboard circuit model, and collapsible `SIGNAL GUIDE` (6-stage signal path, swatch key, architecture notes, and open-gated live telemetry) directly from audible-time emulator data using tiered `<defs>` SVG glow filters:
*   **MOS 6581 SID (C64):** Live 12-bit PWM duty-cycle bars, `TEST`-bit DC lock & `W&` (NMOS Wire-AND) indicators, Hard-Sync (`SY`) and Ring-Mod (`RM`) pathways, register-driven ADSR graphs with live phase/level tracer dots, logarithmic 6581 ZDF VCF response curve (`LP`/`BP`/`HP`/`NOTCH`), `3OFF` direct routing, `$D418` digi detection, active DIP-28 pins (`A0–A4`, `D0–D7`, `/CS`, `PHI2`), and a framed 3-zone SID Activity Meter with scale ticks and 48-column log write-rate history.
*   **MOS 8364 Paula (Amiga 500):** 4-channel Agnus/Paula DMA telemetry (`LC`, `LEN`, `PER`, `Hz`, 6-bit `AUDxVOL`), Dual 14-Bit Multiplying DACs with **live animated 4× Zero-Order Hold (ZOH) staircase oscilloscopes**, authentic DIP-48 pin assignments (`Pin 31 AUDA`, `Pin 30 AUDB`, `Pin 28 CCK`, `Pin 12 DMAL`), `DMACON` & FIFO status, and an external linear A500 filter stage (`4.421 kHz` static RC + morphing `3.09 kHz` LED filter).
*   **Yamaha YM2149F (Atari ST):** Live period-scaled square-wave oscilloscopes for Tone A/B/C, 17-bit LFSR noise activity, dedicated CRT scope for all 16 5-bit Hardware Envelope shapes with Sync-Buzzer detection, visible HEG and Digidrum DAC injection buses, authentic `Pin 22 CLOCK` indicator, 32-step Log-DAC readout, and external Atari ST board output filters.

### 📚 265-Entry Curated Library & Story-First Digital Museum
*   **Three Computer Pillars:** **265 curated entries** across **Amiga (83)**, **Commodore 64 (67: 66 music tracks + 1 60-test SID emulation suite)**, and **Atari ST (115)** with full-library cross-folder transport stepping (`BUS >` / `< MEM`), search, and subsong switching.
*   **Story-First Museum & Workspace Modes:** Switch right-hand panels between `[ SPLIT ]`, `[ MUSEUM ]` (`[A]`), and `[ CHIP ]` modes. Every track features fact-checked historical liner notes, DeepSID/CSDb/Demozoo/Modland provenance, binary structure analysis, system hardware dossiers, register cheat sheets, and a synchronized adaptive bottom scroller (`TRACK` / `TECH` / `STORY`) with direct `MUSEUM ↗` jumping.

### 🎧 Audiophile Master Bus DSP & Ergonomics
*   **Complementary Bauer Binaural Crossfeed (bs2b):** 700 Hz crossfeed low-pass + 1000 Hz direct high-shelf (`0 dB` DC mono sum, `-4.73 dB` crossfeed) with a click-free 10 ms toggle crossfade (`[ STEREO BLEND ]`) to eliminate headphone fatigue on hard-panned Amiga and StereoSID mixes.
*   **1.0 ms Smoothed Lookahead Brickwall Limiter:** O(1) monotonic sliding-window minimum deque with moving-average attack smoothing capping peaks cleanly at `-0.35 dBFS` without pre-transient stepping or OS ducking.
*   **Cockpit & Power Saving:** Supports Desktop Command Deck layouts (up to 3-column ultrawide), native & pseudo-fullscreen stages with timeline scrubbing, auto-hiding overlays in both windowed and fullscreen modes, Media Session lockscreen integration, and `[ HALT GFX ]` Eco Mode (`[M]`).

---

## 🎛️ The Three Soundchip Pillars

Each system supports an **Exact** hardware-oriented core plus optional **Fantasy Studio** / **Blade Runner** DSP reinterpretations:

### 1. MOS Technology SID 6581 / CSG 8580 (Commodore 64)
*   **1 MHz Cycle-Stepped 6510 / MOS 6526 CIA / SID Core:** PSID v2NG PAL (`985.248 Hz`, `63×312`) / NTSC (`1.022727 MHz`, `65×263`) timing & VIC raster-wrap VBI dispatch, multi-SID window isolation (`$D420+`/`$DE00+`), sub-cycle store pipelining, RMW dummy-writes, NMOS `BRK` NMI-hijacking, delayed CIA2 NMI edges, `50/60 Hz` TOD tenths dividers, corrected illegal `NOP`s / `LAX #imm`, RSID CIA1 `$4025` reset state, re-entrant Play-IRQ dispatcher (`$FFD0–$FFDD`), and mirror-safe PlaySID DMA (`3.6×` auto-conversion & `$D418` restore).
*   **MOS 6581 R3 Digital & Analogue Stage:** 24-bit phase accumulators, reSID-polarity pulse comparator & measured `$50` Triangle+Pulse lookup, `35,000`-cycle test-bit LFSR reset delay, Hard-Sync/RingMod, free-running 15-bit ADSR rate counter (`19532`/`31251` slow rate periods & saturation-safe Attack retrigger), black-box-calibrated clock-scaled 2× oversampled ZDF-SVF filter & mixer, cached 256-phase Kaiser-Sinc resampling (`≥96 dB` stopband), and `16 Hz` `C13` AC coupling.
*   **Studio & Blade Runner Cores:** *Fantasy Studio* (CSG 8580 R-2R DACs, 20 kHz airband ZDF, StereoSID staging, 48 Hz digidrum sub-exciter) and *Blade Runner v1.1* (1 MHz lockstep Stereo SID + 3-voice Yamaha CS-80 dual-rank PolyBLEP layer, 64-cycle bus-settle latch, `$D418` onset designer, Dimension-D chorus, multi-tap tape delay, orthogonal Lexicon 224 FDN reverb, and $C^\infty$ tape saturation).

### 2. MOS Technology Paula 8364 / AHI (Amiga 500 & A1200)
*   **Native COSO / HIPC / HIP68K & Tracker Replay:** Bit-accurate Jochen Hippel replay at PAL CIA timer period 14188 (`~49.99852 Hz`), raster-timed 68000 DMA latches (`HIP68K`), plus full `.mod` and `.xm` effect execution (arpeggio, portamento, vibrato, tremolo, volume slides, linear XM frequencies, variable pattern lengths, and multi-channel attenuation).
*   **Paula 8364 Exact / A500 Output Approximation:** 4× host-rate oversampling, word-aligned 16-bit Agnus latch-on-wrap DMA, 6-bit volume scaling, physical L-R-R-L panning with 3.5% crosstalk, and a linear A500 filter approximation (`4.421 kHz` RC, switchable `3.09 kHz` LED filter with continuous bypass state, 255-tap Sinc-FIR decimator).
*   **Paula / AHI Studio Core:** 14-bit Hermite cubic interpolation across live DMA loop wraps, constant-power stereo panning, Schroeder/Moorer diffusion reverb, and `>8 kHz` airband exciter.

### 3. Yamaha YM2149F (Atari ST)
*   **2 MHz Cycle-Stepped Digital Core & STF Output Chain:** Free-running `/8` (`250 kHz`) tone/envelope and `/2` (`125 kHz`) 17-bit noise LFSR up-counters, active-low mixer gates with physical register masks, measured `YM2149_DAC32` telemetry, nonlinear `32×32×32` ST output-node mixing (`R8`/`Q1`), and the chip-rate asymmetric `StfOutputRC` (`C10 = 0.1 µF`) low-pass filter (`7.69 kHz` rise / `2.10 kHz` fall).
*   **YM2/YM3/YM5/YM6, YMT1/YMT2 & MFP-Timer Effects:** Format-correct YM decoding (with dynamic `250 kHz – 8 MHz` `masterClock` reconfiguration in `ym-exact`), two MFP-clocked effect slots separating gate-forced `Digidrum` from `R7`-modulated `SID-Voice`/`Sinus-SID` plus `Sync-Buzzer`, variable replay rates including 200 Hz, and host-rate interpolated `YMT1`/`YMT2` sample playback.
*   **Bounded Native SNDH Replay:** Selected YM2149/MFP SNDH files execute their original 68000 init, play, exit and auxiliary timer handlers in a memory- and instruction-bounded ST environment with multi-subtune support, instruction-weighted 68000 timing stepped in 4-clock (`2 MHz`) bus quanta, live Shifter video counters (`$FF8205/$07/$09`), and in-place loop restarts. This bounded instruction-weighted scheduler is not prefetch- or waitstate-cycle-accurate 68000 timing. Bounded ICE! 2.4 unpacking enforces the same 3 MiB output ceiling and rejects corrupt backreferences; legacy `Ice!` and unsupported DMA hardware remain controlled rejections, while `ym-exact` stays a register-dump/YMT player.
*   **Two-Stage 256-Phase Kaiser-Sinc Resampler & Blade Runner v2.5:** Converts chip-rate output to 44.1/48/96 kHz (`>98 dB` stopband attenuation) with linear `15.9 kHz` LP / `25 Hz` AC-coupling HP filtering, alongside the *YM Blade Runner v2.5* CS-80 ZDF-SVF + Dimension-D + Lexicon 224 core.

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| **`C`** | Open / close the CRT, Scope & Emulation Calibration Deck |
| **`B`** | Toggle **A/B** Factory Default live comparison (while Calibration Deck is open) |
| **`F`** | Toggle Fullscreen Stage |
| **`M`** | Toggle Eco Mode (`[ HALT GFX ]`) |
| **`A`** | Toggle Right Panel (`[ MUSEUM ]` / `[ SPLIT ]`) |
| **`L`** | Toggle Chip Logic HUD |
| **`Esc`** | Close Calibration Deck / Exit Eco Mode / Exit Pseudo-Fullscreen |

---

## 📚 Technical Documentation & Book

*   **Technical Biography & Hardware Manual (`doc/books/Der-SID-singt-zweimal.md`):** *Buchausgabe v2.0 — Three Pillars Edition* covering **MOS 6581/8580 SID**, **MOS 8364 Paula**, and **Yamaha YM2149F** with historical context, signal-flow diagrams, DIP-28/DIP-48/DIP-40 pinouts, complete register maps, and practical `6502`/`6510` & `68000` assembler guides.
*   **Engineering Deep Dives & Verification:** Detailed subsystem specifications and regression/browser reports under `doc/specs/emulation/` (including `doc/specs/emulation/atari/technical-deep-dive-atari.md`), track provenance under `doc/museum/` and `tracks/atari/SOURCES.md`, and acceptance artifacts under `doc/verification/`.

---

## 🛠️ Local Playback & Testing

Run via a local web server (required by ES6 Modules and `AudioWorklet` CORS rules):

~~~bash
# Using Node.js:
npx serve .

# Using Python:
python3 -m http.server 8080

# Run A/V sync, Scene-DJ & DSE rule suites (incl. v1.7.2 SidSiliconBg rules):
node --test \
  test/ym-transport.test.mjs test/ym-visualizer.test.mjs \
  test/graded-beat-routing.test.mjs test/scene-dj-integration.test.mjs \
  test/dse-audible-reaction.test.mjs test/amiga-rotozoomer.test.mjs \
  test/sid-silicon-bg.rules.test.mjs \
  test/pauls-silicon-bg.test.mjs test/ym-silicon-bg.test.mjs \
  test/atari-flat-shaded-trio.test.mjs

# Run Atari / YM / SNDH suites (after STF calibration, review & re-pin baseline hashes as needed):
node --test \
  test/ym-core.test.mjs test/ym-parser.test.mjs test/ym6-effects.test.mjs \
  test/ymt-player.test.mjs test/ym-exact.test.mjs \
  test/m68k.test.mjs test/sndh-parser.test.mjs test/sndh-ice-depack.test.mjs \
  test/sndh-stage0-baseline.test.mjs test/sndh-stage2-machine.test.mjs test/sndh-stage3-playback.test.mjs \
  test/sndh-corpus-audit.test.mjs test/atari-playlist.test.mjs

# Run C64 SID/CPU & curation suites:
node --test \
  test/sid-digital.test.mjs test/sid-cpu-timing.test.mjs test/step1-fixes.test.mjs \
  test/step2-clock.test.mjs test/c64-curation.test.mjs tools/amiga-curation.test.mjs

# Run bounded native SNDH corpus audit:
node tools/sndh-corpus-audit.mjs --corpus tracks/atari --all-subtunes 1 --max-subtune-runs 100 --max-total-cycles 500000000
~~~