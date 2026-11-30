# 💾 CHIPTUNES FANTASY (v1.7.0)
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

## 🚀 What's New in v1.7.0

Version 1.7.0 adds **bounded native Atari ST 68000 SNDH replay** (`sndh-exact`) with **Pack-Ice 2.4 (`ICE!`)** depacking, expands YM playback to **`YM2!`**, **`YMT1`/`YMT2`** tracker samples, and format-correct **`YM5!`/`YM6!`** decoding, ships **PSID v2NG PAL/NTSC switching and Step-1/RSID 6510/SID accuracy fixes** on C64, grows the curated library from **216 to 265 entries** across all three systems with full Wave-2 stress and Chromium verification, introduces **per-channel YM2149 crystal reactivity** in `AtariFlatShadedTrio`, and expands *Der SID singt zweimal* into the **v2.0 Three Pillars Edition**.

### 🕹️ Atari ST: Bounded Native SNDH 68000 Replay & YM Format Expansion
*   **Bounded Native `sndh-exact` Engine (`sndh-replay.js`, `atari-st-bus.js`, `mfp68901.js`, `m68k.js`, `sndh-exact.js`):** Executes original 68000 `init`, `play`, `exit`, and declared auxiliary MFP timer handlers (`TA/TB/TC/TD`) in a bounded 4 MiB / 24-bit ST bus + `2.4576 MHz` MFP environment with explicit file/RAM/instruction limits (`3 MiB` max file size, `2M` init/exit, `250k` play/interrupt, bounded GEMDOS `Malloc`/`Mfree`), feeding the shared `YM2149Core` → polyphase resampler → `AtariAnalogFilter` pipeline. *(Deterministic instruction-slot model; not cycle-accurate 68000.)*
*   **SNDH v2.2 Parser & Bounded `ICE!` 2.4 Unpacking (`sndh-parser.js`, `sndh-track.js`):** Validates SNDH v2.2 headers (`##`, `#!`, `#!SN`/`!#SN`, `TIME`/`FRMS`, `FLAG`, aligned `HDNS`) and unpacks Pack-Ice 2.4 (`ICE!`) backwards up to `3 MiB` while rejecting corrupt backreferences, nested containers, legacy `Ice!`, and unsupported STE/DMA/Falcon/Blitter/68020 hardware. Keeps `ym-exact` and `sndh-exact` strictly separated with automatic YM core restoration, multi-subtune stepping, `∞`/`--:--` durations, and `SEEK_UNSUPPORTED` handling.
*   **Format-Correct `YM5!`/`YM6!`, `YM2!` & `YMT1`/`YMT2` (`ym-parser.js`, `ym6-effects.js`, `ymt-player.js`, `ym-exact.js`):** Replaced `YM5!` frame mutation with dedicated `decodeYM5Effect()` / `decodeYM6Effect()` runtime decoders; added `YM2!` register-dump support (rejecting unembedded Mad Max drum banks), variable replay rates including `200 Hz` (*Future Wars*), and interpolated `YMT1`/`YMT2` sample playback via `YMTPlayer` with `frequencyShift` and end-relative loops.

### 🎛️ Commodore 64: PAL/NTSC Header Routing, VIC VBI & Step-1/RSID Accuracy
*   **PAL/NTSC Clock Switching & Multi-SID Guard (`sid-parser.js`, `sid-exact.js`, `sid-chip.js`, `cpu6502.js`):** Reads PSID v2NG flags (`clockFlag`, `sidModelFlag`, v3/v4 extra SID addresses at `0x7A`/`0x7B`) to switch CPU/VIC/CIA timing (`985,248 Hz` `63×312` PAL vs. `1,022,727 Hz` `65×263` NTSC), ZDF filter sub-clock, and cached `SidResampler` banks, locks host VBI play calls to the VIC raster wrap (`frameWrapped`), and prevents 2nd/3rd SID windows (`$D420+`/`$DE00+`) from mirroring into chip 1.
*   **reSID-Aligned Digital & 6510/CIA Timing (`sid-waveforms-6581.js`, `sid-combined-6581.js`, `sid-envelope.js`, `sid-luts.js`, `app.js`):** Aligned pulse comparator polarity (`(phase >> 12) >= PW`) across `pulse12Bit`, LFSR writeback, and `trianglePulse12Bit6581R3`; added the `35,000`-cycle 6581 test-bit noise LFSR reset delay; preserved free-running 15-bit ADSR `rate_counter` across `GATE` transitions (`19532`/`31251` slow rate periods); fixed `50/60 Hz` CIA1 TOD tenths dividers, illegal `NOP` cycle counts (incl. `$D4`/`$F4`), `LAX #imm` (`$AB`), NMOS `BRK` NMI-hijacking, delayed CIA2 NMI edges, RSID CIA1 `$4025` reset state (`isRsid`), and subsong length updates in `changeC64Subsong()`.

### 📚 265-Entry Wave 2 Curated Library (+49 Entries) & Verification
*   **Commodore 64 (`67` entries = `66` tracks + `1` test suite):** Added 9 HVSC #85 Wave-2 classics (*International Karate*, *Mutants*, *Deflektor*, *Cybernoid*, *R-Type*, *The Alibi*, *2nd Reality Part 1*, *Fanta in Space* [RSID], *A Mind Is Born* [RSID]) plus Chris Hülsbeck's filter-corrected *Shades* (`1986`)—verified across `67/67` corpus renders, `12 s` *Fanta in Space* & `142 s` *A Mind Is Born* RSID stress tests, and desktop/mobile Chromium runs.
*   **Amiga (`83` entries):** Added 10 4-channel ProTracker MODs (*Lotus III – Breathless*, *Jaguar XJ220 – Moody Breeze*, *Enigma – A Final Hyperbase*, *Space Debris* 4-ch MOD alongside 32-ch XM, *Global Trash 3 v2*, *Stardust Memories*, *Condom Corruption*, *Desert Dream IV*, *Elekfunk*, *Physical Presence*)—verified across `83/83` corpus renders, `210 s` *Condom Corruption* full-song stress run, and `44.1/48 kHz` Chromium master DSP runs.
*   **Atari ST (`115` entries = `100` YM + `15` native SNDH):** Added 14 Wave-2 YM tracks (incl. *IK+*, *Out Run*, *RoboCop*, *Future Wars* `200 Hz`, *B.I.G. Demo Ace II Digital* `YMT2`, *SoWatt* `YM2!`, *A Sixties Slow* `YM5 SID-Voice`, *Sure Trip 1*) and 15 native SNDH entries across `92` audited subtunes (incl. *Jupiter Probe*, *Dragonflight* 23 subtunes, *Spherical*, *Killing Game Show* 24 subtunes, *Frontier: Elite II*, *Spacedisko*, *Flash of the ROM*, *Zoomed!*).

### 🎨 Per-Channel Visual Reactivity & Book v2.0 (*Three Pillars Edition*)
*   **Isolated YM2149 Crystal Reactivity (`track-monitor.js`, `stage-manager.js`, `flat-shaded-trio.js`):** Added zero-GC per-channel beat telemetry and throttled-tick beat latching so each crystal in `AtariFlatShadedTrio` reacts independently to YM channels A, B, and C while staying within the `<= 6000 fillRect` budget.
*   ***Der SID singt zweimal* — Buchausgabe v2.0 (*Three Pillars Edition*) (`doc/books/Der-SID-singt-zweimal.md`):** Expanded into a full historical and hardware reference for **SID**, **Paula**, and **YM2149F** with signal-flow diagrams, DIP-28/DIP-48/DIP-40 pinouts, complete register maps, and `6502`/`68000` assembler guides, alongside updated `doc/specs/emulation/atari/technical-deep-dive-atari.md`.

---

## ✨ Core Features & Architecture

### 🎬 Scene-DJ & System-Accurate Demo-Scene Elements (DSEs)
*   **PAL VBL Orchestration (`50 / 25 / 16.7 / 12.5 Hz`):** Our `Scene-DJ` monitors channel energies, track novelty, global and per-channel beat strength (`soft` / `medium` / `hard` impulses vs. exact musical beat boundaries with cached-frame beat latching), and configurable macro tension buildup (`playing`, `buildup`, `climax`, `afterglow`) to choreograph layered background, floor, foreground, and presenter/limit overlays—spanning classic *Castles*, *Retro Sunsets*, *Kefrens Checkerboards*, *PETSCII Plasmas*, *C64 Raster Tunnels/Roads*, *Amiga Voxel Hills/Twisters/Vector Balls*, and *Atari ST Timer-B Laser Grids/Pond Ripples/3D Raytraced Bobs/Flat-Shaded Crystals/Julia Cyclers*.
*   **Ruthless Historical Accuracy:** All DSEs run DOM-free inside system-strict retro rasters and hardware color tables (16-color C64 Colodore, 4,096-color 12-bit Amiga OCS, 512-color 9-bit Atari ST Shifter) with Bayer 4×4 ordered dithering, zero alpha blending, and crisp `image-rendering: pixelated` scaling.
*   **Row-Batched FFT Phosphor Analyzer:** 48 logarithmic VFD/phosphor bars from `45 Hz` to `12 kHz` sampled from a 4096-point FFT with DC-offset rejection, time-based peak-hold gravity, and row-batched draw calls.

### 🎛️ Interactive CRT, Scope & Emulation Calibration Deck (`[ CRT / SCOPE ]`, Shortcut `[C]`)
*   **Live Calibration & Persistent Profiles:** Tune CRT optics, oscilloscope parameters, DSE emulation timing, and C64 SID chip temperature in real time via `DisplaySettingsStore` (`localStorage`-persisted) across **FACTORY**, **AUTO SYS** (`C64 → 1702 COMP`, `Amiga → 1084S RGB`, `Atari ST → TRINITRON`), **1084S RGB**, **1702 COMP**, **TRINITRON**, and **DELTA** profiles, with double-click per-slider reset, `[ RESET ]`, and instant **A/B live factory comparison (`[B]`)**.
*   **Linear-Light WebGL CRT Shadow Mask (`crt-shadow-mask.js`):** Gamma-2.0 linear-light pipeline on a `highp` fullscreen triangle with analytical pixel-snapped **Slot**, **Delta**, and **Aperture Grille** masks, 2-pass low-res FBO glass halation (`HIGH` tier), unimodal 3-tap beam filtering, energy-preserving scanline spot-blooming, `1×`/`2×` scanlines, R/B convergence drift, barrel curvature with rounded SDF bezel, $\cos^4$ vignette, and **`GPU: OFF`** / CSS `.scanlines` fallback.
*   **100 Hz-Capped Phosphor Oscilloscope (`oscilloscope.js`):** Decoupled `simulate()`/`compose()` architecture (`10 ms` step cap) delivering identical phosphor persistence across 60 Hz–240 Hz displays, level-normalized Schmitt + `-MSE` triggering, layer-batched drawing, and front-panel **V/DIV Gain**, **Timebase**, **Persistence**, **Phosphor Glow**, **Graticule**, **Beam FX**, **Trigger Mode**, and **Phosphor Tint** (`SYS`, `P31`, `P11`, `AMBER`) controls.
*   **Emulation & Timing (`EMULATION`):** Choose authentic PAL VBL engine refresh divisors (**50 / 25 / 16.7 / 12.5 Hz**), macro **Tension** buildup speed (**SLOW / NORM / FAST**), live **Limit Bar** toggle (**OFF / ON**), and **SID Temp** (**15–75 °C**).

### 🧬 Interactive "Living Silicon" Die & Motherboard Telemetry
Each soundchip pillar drives a real-time SVG silicon die and external motherboard circuit model directly from emulator telemetry:
*   **MOS 6581 SID (C64):** Live 12-bit PWM duty-cycle bars, `TEST`-bit DC lock & `W&` (NMOS Wire-AND) indicators, Hard-Sync (`SY`) and Ring-Mod (`RM`) pathways, register-driven ADSR graphs with live phase/level tracer dots, logarithmic 6581 ZDF VCF response curve (`LP`/`BP`/`HP`/`NOTCH`), `3OFF` direct routing, `$D418` digi detection, active DIP-28 pins (`A0–A4`, `D0–D7`, `/CS`, `PHI2`), and a 48-column bus history meter.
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
*   **2 MHz Cycle-Stepped Digital Core:** Three tone generators, shared 17-bit noise LFSR, 5-bit hardware envelope, active-low mixer gates, and 32-level logarithmic DAC summing.
*   **YM2/YM3/YM5/YM6, YMT1/YMT2 & MFP-Timer Effects:** Format-correct YM5/YM6 decoding without register normalization, two MFP-clocked effect slots for Digidrum, SID-Voice, Sinus-SID and Sync-Buzzer, variable replay rates including 200 Hz, plus interpolated YMT sample voices with end-relative loops.
*   **Bounded Native SNDH Replay:** Selected YM2149/MFP SNDH files execute their original 68000 init, play, exit and auxiliary timer handlers in a memory- and instruction-bounded ST environment with multi-subtune support. This deterministic instruction-slot model is not a cycle-accurate 68000 claim. Bounded ICE! 2.4 unpacking enforces the same 3 MiB output ceiling and rejects corrupt backreferences; legacy `Ice!` and unsupported DMA hardware remain controlled rejections, while `ym-exact` stays a register-dump player.
*   **Two-Stage 256-Phase Kaiser-Sinc Resampler & Blade Runner v2.5:** Converts 2 MHz output to 44.1/48/96 kHz (`>98 dB` stopband attenuation) with linear `15.9 kHz` LP / `25 Hz` HP filtering, alongside the *YM Blade Runner v2.5* CS-80 ZDF-SVF + Dimension-D + Lexicon 224 core.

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
*   **Engineering Deep Dives & Verification:** Detailed subsystem specifications and hash-bound regression/browser reports under `doc/specs/emulation/` (including `doc/specs/emulation/atari/technical-deep-dive-atari.md`), track provenance under `doc/museum/` and `tracks/atari/SOURCES.md`, and acceptance artifacts under `doc/verification/`.

---

## 🛠️ Local Playback & Testing

Run via a local web server (required by ES6 Modules and `AudioWorklet` CORS rules):

~~~bash
# Using Node.js:
npx serve .

# Using Python:
python3 -m http.server 8080

# Run verified Atari / SNDH / YM & DSE suites:
node --test \
  test/ym-parser.test.mjs test/ym6-effects.test.mjs test/ymt-player.test.mjs test/ym-exact.test.mjs \
  test/m68k.test.mjs test/sndh-parser.test.mjs test/sndh-ice-depack.test.mjs \
  test/sndh-stage0-baseline.test.mjs test/sndh-stage2-machine.test.mjs test/sndh-stage3-playback.test.mjs \
  test/sndh-corpus-audit.test.mjs test/atari-playlist.test.mjs test/atari-flat-shaded-trio.test.mjs

# Run verified C64 SID/CPU & curation suites:
node --test \
  test/sid-digital.test.mjs test/sid-cpu-timing.test.mjs test/step1-fixes.test.mjs \
  test/step2-clock.test.mjs test/c64-curation.test.mjs tools/amiga-curation.test.mjs

# Run bounded native SNDH corpus audit:
node tools/sndh-corpus-audit.mjs --corpus tracks/atari --all-subtunes 1 --max-subtune-runs 100 --max-total-cycles 500000000
~~~