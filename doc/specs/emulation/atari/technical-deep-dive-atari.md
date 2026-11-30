# TECHNICAL DEEP-DIVE: THE ATARI ST YM2149F & NATIVE SNDH ENGINES
> **"Von Nerds für Nerds" — Register-Dump Playback, Bounded 68000 Replay, MFP Timing & Two-Stage Polyphase DSP**

This document describes both Atari ST sound paths implemented in **Chiptunes Fantasy**. YM3!/YM3b/YM5!/YM6! files use the `ym-exact` register-dump worklet. Native SNDH files instead execute their original MC68000 init, play, exit and declared interrupt routines in the bounded `sndh-exact` environment. Both paths reuse the same digital `YM2149Core`, polyphase resampler and output filter, but they do not share a parser or transport model.

The scope is deliberately precise: neither processor is a complete Atari ST emulator. `ym-exact` remains a cycle-stepped YM register-dump player and never executes SNDH machine code. `sndh-exact` supplies only the RAM, MC68000 subset, MFP 68901 channels, VBL and video/bus state required by the supported replay files. Its deterministic instruction-slot scheduler is **not cycle-accurate MC68000 timing**. The registry names identify hardware-oriented software profiles; they are not proof of physical-chip or mainboard equivalence.

## 1. High-Level Signal & Execution Pipeline

The two production entry paths are selected from the parsed track type. They converge at the shared YM2149 and downstream DSP, not at the CPU or frame scheduler:

```text
YM3! / YM3b / YM5! / YM6! ─► parseYM() ───► ym-exact ───► register frames
SNDH ───────────────────────► parseSNDH() ─► sndh-exact ─► bounded 68000 + ST bus/MFP
                                                           │
                         both paths ───────────────────────┴─► YM2149Core
                                                               ► polyphase resampler
                                                               ► AtariAnalogFilter
                                                               ► mono host output
```

For the YM branch, parsing produces register frames, optional Digidrum samples and timing metadata. During playback, register frames are applied at the file's player rate while the digital chip and YM6 effects advance on a fixed 2 MHz timeline. The register-dump branch expands as follows:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ FILE & TRANSPORT DOMAIN                                                      │
│                                                                              │
│  YM3! / YM3b / YM5! / YM6!                                                   │
│           │                                                                  │
│           ▼                                                                  │
│  parseYM() ───────────────► 16-byte register frames                          │
│           │                 optional Digidrum Float32Arrays                  │
│           │                 playerRate + loopFrame + metadata                │
│           ▼                                                                  │
│  PLAY_TRACK ──────────────► reset digital/effect/filter/transport state      │
│           │                                                                  │
│           ▼                                                                  │
│  sampleRate / playerRate frame scheduler                                     │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │ one complete register frame per player tick
┌───────────────────────────────────▼──────────────────────────────────────────┐
│ 2 MHz YM LOCKSTEP DOMAIN                                                     │
│                                                                              │
│  YM6Effects.applyFrame() ─────► two effect slots / MFP-derived timing        │
│           │                                                                  │
│           │                    for every required YM cycle:                  │
│           │                                                                  │
│           └──────────────► YM6Effects.clockCycle()                           │
│                                      │ effect levels or R13 writes           │
│                                      ▼                                       │
│                            YM2149Core.clockCycle()                           │
│                             ├─ three tone dividers                            │
│                             ├─ shared 17-bit noise LFSR                       │
│                             ├─ 5-bit hardware envelope                        │
│                             ├─ active-low tone/noise mixer                    │
│                             └─ 32-level DAC + linear three-voice sum          │
│                                      │ one native sample per YM cycle         │
│                                      ▼                                       │
│                            TwoStagePolyphaseResampler.write()                │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼──────────────────────────────────────────┐
│ HOST AUDIO DOMAIN                                                            │
│                                                                              │
│  TwoStagePolyphaseResampler.process()                                        │
│           │                                                                  │
│           ▼                                                                  │
│  AtariAnalogFilter: linear 15.9 kHz LP + 25 Hz HP                            │
│           │                                                                  │
│           ▼                                                                  │
│  play/pause fade ──────────────► mono sample copied to left and right        │
│                                                                              │
│  YMVisualizer receives register, envelope, noise and channel telemetry       │
└──────────────────────────────────────────────────────────────────────────────┘
```

For native SNDH, the execution branch is deliberately different:

```text
SNDH bytes ─► header/branch/flag validation ─► load at $010000 in 4 MiB bounded RAM
                                                  │
                                                  ▼
                                      original 68000 INIT (bounded)
                                                  │
                                                  ▼
                           declared VBL or MFP replay route + original handlers
                                                  │
                       every scheduler slot: one 68000 instruction,
                       four 8 MHz CPU clocks and one 2 MHz YM clock
                                                  │
                           YM2149 writes at $FF8800/$FF8802 and mirrors
                                                  │
                                                  ▼
                           shared YM2149Core → resampler → output filter
```

For the YM branch, two different time grids matter:

1. **Player-frame time:** complete register dumps arrive at `playerRate`, normally 50 Hz in the curated corpus.
2. **Chip-cycle time:** tone, noise, envelope and YM6 effects advance once per 2 MHz YM cycle between those dumps.

The SNDH branch adds an instruction-driven machine timeline; it does not timestamp YM register writes from a prerecorded dump.

The offline measurement harness additionally accepts arbitrary cycle-stamped register events. That is a test interface; it does not mean the production YM format contains per-cycle write timestamps.

## 2. YM Parsing, Metadata & Transport (`ym-parser.js`, `app.js`, `ym-exact.js`)

### 2.1. Supported containers

`parseYM(input)` accepts a `Uint8Array` or `ArrayBuffer`; `loadYmFile(url)` retrieves bytes with `fetch` and calls the same parser. Unsupported signatures and truncated structures are rejected rather than partially played.

| Format | Implemented interpretation |
|---|---|
| **YM3!** | Interleaved 14-register frames, fixed 2 MHz / 50 Hz metadata, loop frame 0. |
| **YM3b** | YM3 layout plus a trailing big-endian loop-frame DWORD. |
| **YM5! / YM6!** | `LeOnArD!` header, 16-register frames, optional Digidrums, metadata strings, clock/rate/loop fields and `End!` marker. |

YM5/YM6 attribute bit 0 selects interleaved versus frame-serial register storage. Sample attributes distinguish signed 8-bit PCM, unsigned offset-binary PCM and already-4-bit data. Parser checks cover lengths, terminated strings, loop range, sample bounds and the final marker.

LH5/LH0-compressed input is deliberately rejected. Such files must be unpacked before they enter the player; decompression is not hidden inside the emulation loop.

### 2.2. Metadata versus the production clock contract

YM5/YM6 parsing exposes `masterClock`, `playerRate`, `loopFrame`, Digidrum counts and sample attributes. `PLAY_TRACK` forwards player rate and loop frame to the worklet.

The current production `ym-exact` processor nevertheless constructs its core and effect engine at a **fixed 2,000,000 Hz**. The forwarded `masterClock` value does not reconfigure that processor. The parser can therefore describe other clock values, but this document does not claim production support for arbitrary YM master clocks. The curated Atari playlist is tested as 2 MHz material.

SNDH is deliberately outside this register-dump path. `createSndhTrackData()` retains the parsed SNDH structure and selected subtune, while `compatibleAtariCoreEntries()` exposes only `sndh-exact` for native SNDH and excludes that processor for ordinary YM tracks. `preferredAtariCoreIndex()` restores the last compatible YM choice when the user returns to a YM file. Thus native replay does not silently turn `ym-exact` into a 68000 player, and ordinary YM files do not inherit the SNDH engine.

### 2.3. Frame advance and loops

For each host output sample, the worklet decrements `sampleCounter`. When it reaches zero or below, it adds:

\[
\Delta\text{counter}=\frac{\text{sampleRate}}{\text{playerRate}}
\]

It then writes all 16 registers from the current frame, applies the YM6 effect descriptors, advances `currentFrame`, and jumps to `loopFrame` after the final frame. Invalid or absent loop metadata falls back to frame 0.

The UI, seek slider and Media Session convert frames to seconds with the same player-rate contract. A stored loop to frame 0 remains a loop; it is not confused with an automatic next-track request.

### 2.4. Reset, pause and seek semantics

- **`PLAY_TRACK`** resets the digital core, effects, resampler, output filter, frame counter, fade and displayed channel levels. Restarting a track is therefore bit-identical to starting it in a fresh processor.
- **`STOP_TRACK` / `RESUME_TRACK`** change only the playing state. Digital, effect and transport state remain intact while the output fade runs.
- **`SEEK_TRACK`** changes the frame index and resets YM6 effect progress. It does not reset or fast-forward the YM core, resampler or output filter. Seeking is consequently a frame jump, not a reconstruction of every hardware state that arbitrary historical playback might have produced.

### 2.5. Native SNDH parsing, execution and transport

`parseSNDH()` owns an independent copy of the input bytes, validates the signature at offset 12 and resolves the three big-endian 68000 `BRA` entry points for init, exit and play. The SNDH v2.2 parser handles title/composer/ripper/converter strings, year, subtune count/default/names, `TIME`/`FRMS` durations, VBL/TA/TB/TC/TD timing, `FLAG` hardware declarations and the aligned `HDNS` header terminator. Parsing describes and validates a file; it does not imply that its hardware requirements or instruction stream are supported.

Pack-Ice 2.4 (`ICE!`) input is depacked backwards before exactly the same SNDH validation. The declared output size is checked against the production **3 MiB** ceiling before allocation. Bitstream reads and literal copies cannot cross into the ICE header, every outer iteration emits at least one byte, and an out-of-range backreference fails as `PACKED_SNDH_CORRUPT` instead of manufacturing zero bytes. Nested `ICE!` is rejected as `PACKED_SNDH_NESTED`; the older `Ice!` variant remains a controlled `PACKED_SNDH` rejection. Trailing archive padding beyond the header's packed size is permitted. Successful depacking does not relax the later header, hardware or execution checks.

The `FLAG` grammar remains strict, including its required leading `~`; malformed files fail instead of receiving a compatibility exception. Hardware declarations for STE, digital/DMA playback, HBL, LMC1992, AGA, Falcon DSP/filtering, Blitter, 68020 and DMA stereo are rejected by `sndh-exact` as `UNSUPPORTED_HARDWARE` rather than masked out.

The machine and scheduling limits are part of the security boundary because replay machine code is not trusted:

| Limit or address | Production value |
|---|---:|
| File load address | `$010000` |
| RAM | 4 MiB |
| Maximum file size | 3 MiB, and it must fit below the protected stacks |
| Init instructions | 2,000,000 |
| Play/interrupt instructions per active run | 250,000 |
| Exit instructions | 2,000,000 |
| Supervisor stack | `SNDH_RAM_SIZE - $1000` |
| User stack | supervisor stack minus `$1000` |
| Scheduler quantum | one instruction = four CPU clocks = one 2 MHz YM clock |

Init, play and exit run to a return sentinel with instruction and stack-balance checks. Interrupt handlers are bounded by the playback budget as well; there is no unbounded init, play, exit or interrupt loop and no blocking audio-worklet fast-forward. The limited GEMDOS `Malloc`/`Mfree` shim allocates only inside the same protected RAM region. Unsupported instructions, traps or invalid machine state produce controlled playback errors.

`AtariStBus` exposes a 24-bit big-endian bus with bounded RAM, the YM2149, MFP and the small amount of video/VBL state used by the supported drivers. `$FF8800` selects a YM register and `$FF8802` writes its data; mirrors such as `$FF8880`/`$FF8882` follow the same address decode. Multi-byte writes transfer the most-significant byte first in increasing address order, so a YM long write selects its register before writing data.

The MFP model supplies timers A/B/C/D at the 2.4576 MHz peripheral clock. Their interrupt channels are 13, 8, 5 and 4, producing vectors `$4D`, `$48`, `$45` and `$44` at vector base `$40`. The host owns the file's declared main replay timer. Only declared, actually routed auxiliary timers are preserved. Running handlers are validated immediately; a routed but stopped timer is checked before its first actual interrupt, because some drivers install the vector during play. Every auxiliary handler must be even and lie between the load address and the protected user stack. This includes legitimate driver-generated stubs in BSS beyond the file bytes without opening execution to arbitrary host memory.

For `!V` files, VBL replay is limited to PAL 50 Hz or NTSC 60 Hz. MFP-timed files still receive the machine's periodic VBL; a driver-installed VBL routine is preserved, otherwise a host `RTE` prevents a null autovector call. The scheduler is deterministic at instruction granularity, but it does not model individual 68000 bus cycles and must not be described as cycle accurate.

SNDH transport also differs from YM frames. Known finite `TIME`/`FRMS` durations drive the subtune length and automatic loop. Unknown or endless durations remain transport length zero and are displayed as `--:--` or `∞`; no exact duration is invented. `SEEK_TRACK` reports `SEEK_UNSUPPORTED` instead of attempting an unbounded historical fast-forward. Pause/resume retains the current machine state, while loading or looping a subtune constructs a fresh bounded run and executes the original exit/init sequence as required.

Finally, `SndhRenderer` sends the resulting writes through the existing `YM2149Core`, `TwoStagePolyphaseResampler` and `AtariAnalogFilter`. There is no second YM emulation. The worklet reports real register/core telemetry and presents the same mono output on both channels.

## 3. The Digital YM2149 Core (`ym2149-core.js`)

`YM2149Core` owns 16 byte registers and the complete digital state advanced by `clockCycle()`. Periods and fixed volume levels are cached on register writes so the 2 MHz loop does not repeatedly reassemble them.

### 3.1. Three square-wave tone generators

Each voice has a 12-bit period assembled from its register pair. Period zero is treated as one. On every YM cycle the voice divider decrements; when it expires, it reloads to `8 * period` and toggles the tone output.

A full square-wave cycle contains two toggles:

\[
f_\text{tone}=\frac{2{,}000{,}000}{16\,\max(TP,1)}
\]

There are no wavetable oscillators or host-rate phase increments in the Exact path. The square wave exists as a digital gate on the native YM timeline before resampling.

### 3.2. Shared 17-bit noise generator

The noise period uses the low five bits of R6, again with zero treated as one. Its divider reloads to `16 * periodN`. At each noise step, the core shifts the 17-bit LFSR right, feeds `bit0 XOR bit3` into bit 16, and exposes the old bit 0 as `noiseOut`.

All three voices share this single generator. R7 decides independently for each voice whether tone and/or noise reach its amplitude gate.

### 3.3. Active-low mixer logic

R7 disable bits are active low. In Boolean terms, the implemented gate for each voice is:

\[
\text{gate}=(\text{toneDisable}\lor\text{toneOut})\land
            (\text{noiseDisable}\lor\text{noiseOut})
\]

A passing gate selects the current DAC amplitude; a blocked gate contributes zero. This is a unipolar amplitude model, not a bipolar `+1/-1` square wave.

### 3.4. The 5-bit hardware envelope

R11/R12 form the envelope period, R13 selects its shape, and R8–R10 bit 4 routes a voice to the envelope instead of fixed volume. The envelope has 32 amplitude levels, not merely the 16 fixed-volume positions.

Writing R13, except for the dump convention `$FF`, immediately:

- masks the shape to four bits;
- resets the envelope position;
- selects level 31 for falling shapes or level 0 for rising shapes;
- loads the divider with `8 * max(periodE, 1)`.

Each subsequent envelope step therefore takes `8 * periodE` YM cycles, and a 32-step ramp takes `256 * periodE` cycles. `$FF` leaves both register 13 and the running envelope state untouched.

| R13 | Implemented sequence |
|---:|---|
| 0–3 | Falling ramp once, then 0 |
| 4–7 | Rising ramp once, then 0 |
| 8 | Repeated falling ramp |
| 9 | Falling ramp once, then 0 |
| 10 | Alternating falling/rising ramps |
| 11 | Falling ramp once, then hold 31 |
| 12 | Repeated rising ramp |
| 13 | Rising ramp once, then hold 31 |
| 14 | Alternating rising/falling ramps |
| 15 | Rising ramp once, then 0 |

This describes the implemented state machine and its regression tests. It is not a new claim that every envelope-start nuance has been measured on physical YM2149F silicon.

## 4. YM6 Effects & MFP-Derived Timing (`ym6-effects.js`)

YM6 packs two software-effect slots into register fields. The effect engine decodes these descriptors at player-frame boundaries but advances their timers on every YM cycle.

### 4.1. Effect-slot register map

| Field | Slot 0 | Slot 1 |
|---|---|---|
| Effect type and target voice | R1 bits 7–4 | R3 bits 7–4 |
| MFP predivisor selector | R6 bits 7–5 | R8 bits 7–5 |
| Timer count | R14 | R15 |
| Effect parameter | Target voice's volume register | Target voice's volume register |

An active command needs a nonzero voice, predivisor and timer count. R14/R15 are timer-count fields in this model, not generic standalone Digidrum triggers.

The implemented timer frequency is:

\[
f_\text{timer}=\frac{2{,}457{,}600}
                     {\text{predivisor}\times\text{timerCount}}
\]

with the selector table:

```text
[stopped, 4, 10, 16, 50, 64, 100, 200]
```

### 4.2. Integer phase accumulation on the YM timeline

A newly started slot computes:

```text
timerThreshold = ymClock * predivisor * timerCount
timerPhase     = timerThreshold
```

On every 2 MHz YM cycle, an event consumes `timerThreshold` when due, and the slot then adds `MFP_CLOCK` (2,457,600) to its phase. Initializing the phase to the threshold makes the first event occur at the next YM cycle.

This integer ratio avoids accumulated floating-point timer-rate error. Unchanged continuous commands retain phase across register frames; every active Digidrum command retriggers its sample. The engine models the timing required by YM6 effect descriptors, not the entire physical MFP peripheral.

### 4.3. Four effect types

| Effect | Implemented behavior at timer events |
|---|---|
| **Digidrum** | Converts the normalized sample to a 4-bit amplitude nibble, maps it to a 5-bit DAC level, and overrides the selected voice. The final sample remains for a full timer step before the register-controlled level returns. |
| **SID-Voice** | Alternates the selected voice between zero and its programmed maximum level. |
| **Sinus-SID** | Cycles through eight levels derived from `round(VMAX * (1 + sin(position * π/4)) / 2)`. |
| **Sync-Buzzer** | Writes the encoded shape to R13 at timer events, restarting the hardware envelope state machine. |

For Digidrum, SID-Voice and Sinus-SID, the core is also told to force the selected amplitude gate open. These effects therefore reuse the YM volume/DAC path; they are not presented as an additional native PCM channel inside a YM2149.

## 5. DAC Mapping & Linear Three-Voice Summing

Fixed volume register value 0 is silent. Nonzero fixed values use:

\[
L_5=2V_4+1
\]

Envelope-controlled voices use the 5-bit envelope level directly. Digidrums and the other level-based YM6 effects enter the same 32-position domain.

`YM2149_DAC32` maps that domain to the project's 32-level logarithmic amplitude table. Each voice contributes either zero or its selected table value, after which the core sums all three contributions linearly:

\[
y=(D_A+D_B+D_C)\times\frac{0.42}{1+0.22\times3}
\]

The output scale preserves the previous three-voice full-scale convention. It is a level-continuity choice, not a measured Atari mainboard transfer function.

The Exact path contains no additional nonlinear bus compressor and no `tanh` saturation. This makes voice addition, reset behavior and raw measurements deterministic, but it does not establish physical DAC or motherboard accuracy. Real DAC and output-stage calibration remain open evidence requirements.

## 6. Two-Stage Polyphase Resampling (`polyphase-resampler.js`)

The core produces one sample per 2 MHz YM cycle. Sending that stream directly to a 44.1/48/96 kHz audio device would alias its high-frequency content, so `ym-exact` uses a two-stage, band-limited cascade:

```text
2 MHz ──► 4 × output rate ──► output rate
          intermediate rate
```

Both stages are causal, odd-tap, linear-phase Kaiser-windowed-sinc polyphase filters. Each stage has 256 fractional phases plus an explicit endpoint and linearly interpolates adjacent kernels at runtime.

- Requested passband: 20 kHz, limited internally to `0.45 * stageOutputRate`.
- Design attenuation: 96 dB.
- First-stage maximum stopband: intermediate Nyquist.
- Final-stage stopband: output Nyquist.
- Ring buffers and coefficient tables: allocated during setup/reset, not per output sample.
- Streaming output: independent of AudioWorklet block partitioning in the regression tests.

At 44.1 kHz, the `0.45 * rate` bound makes the effective per-stage passband limit 19.845 kHz. The archived 20 kHz response is still measured and reported separately rather than replaced by the requested design label.

### 6.1. Measured digital-filter properties

These figures describe the implemented software cascade, not an Atari analogue circuit:

| Output rate | Taps, stage 1 + 2 | Constant group delay | Worst 20 kHz passband response | Worst response at stopband start |
|---:|---:|---:|---:|---:|
| 44.1 kHz | 181 + 493 | 1.439558 ms | −0.010446 dB | −99.463 dB |
| 48 kHz | 163 + 297 | 0.811333 ms | −0.000101 dB | −102.999 dB |
| 96 kHz | 73 + 87 | 0.129979 ms | −0.000079 dB | −98.939 dB |

All 256 phases of both stages are checked for finite coefficients, normalized DC gain and impulse position. Streamed tests additionally cover passband gain, above-Nyquist rejection, declared group delay and block-size independence.

The delay is explicit and constant; it is not hidden or described as zero latency.

## 7. Output Filter, Fade & Mono Presentation (`dsp-utils.js`, `ym-exact.js`)

After resampling, `AtariAnalogFilter` applies two linear one-pole stages:

1. a declared 15.9 kHz low-pass;
2. a declared 25 Hz high-pass.

Tests at 44.1, 48 and 96 kHz place both measured corner regions within 0.05 dB of −3 dB. The filter is resettable and linear in the tested sense: doubling its input doubles its output when starting from identical state.

These are software-model properties. No measurement of a physical Atari ST mainboard established the component values or the complete response, so the class name `AtariAnalogFilter` must not be read as a hardware-calibration claim.

A per-output-sample fade moves by 0.002 toward 1 while playing and toward 0 while stopped. It avoids an instantaneous playback-edge step. The final mono sample is copied to both output channels; the Exact worklet does not invent stereo panning for the three YM voices.

Visualizer telemetry is derived from actual registers and core state: tone periods, noise output, envelope level and current per-voice DAC amplitudes. It is not an independent random animation of the sound engine.

## 8. Offline Measurement, Performance & Regression Evidence

### 8.1. Raw-chip measurement harness

`YMOfflineHarness` separates the digital core from browser audio. Setup accepts events such as:

```js
{ cycle: 40000, register: 13, value: 0x0A }
```

Events are stably sorted by cycle, all writes for a cycle are applied first, and exactly one `YM2149Core.clockCycle()` follows. The harness exposes:

- one raw `Float32Array` value per YM cycle;
- preallocated register/divider/LFSR/envelope/volume traces;
- deterministic mono IEEE-float32 WAV export;
- CSV state-trace export.

The raw tap includes the implemented DAC and summing model but bypasses resampling, `AtariAnalogFilter` and master DSP. Production YM6 effects are tested separately and injected in the worklet between effect timing and the core clock.

### 8.2. Hot-path structure

The production review documents these bounded optimizations:

- tone, noise and envelope periods cached on register writes;
- fixed 5-bit levels cached on volume writes;
- explicit clearing of the three effect override levels;
- four-coefficient mono FIR loop unrolling without changing accumulation order.

No object or array allocation was found in the documented digital, effect, resampler and per-sample worklet hot paths. Visualizer storage is preallocated. Digidrum debug messages remain event-driven rather than being emitted per YM cycle.

### 8.3. Measured production behavior

Sixty-second production renders of `WINGLEV1.YM`, `Turrican2_TheDesertRocks.YM` and `GOLDRUN.YM` were deterministic and finite in the supplied Linux sandbox. Their measured processing budgets were approximately 25–28% of rendered audio duration. This is a local performance observation, not a guarantee for other computers or phones.

Real Chromium `AudioContext`/`AudioWorkletNode` checks covered 44.1 and 48 kHz at desktop and mobile-emulation viewports. Analyser activity confirms a running production path; it does not prove glitch-free loudspeaker output or replace controlled listening tests.

Reproduction commands and complete measurements are in:

- `doc/specs/emulation/atari/ym-measurement-harness.md`
- `doc/specs/emulation/atari/ym-performance-browser.md`

### 8.4. What the hashes mean

The synthetic raw/trace/WAV hashes and production-worklet hashes are **self-generated regression anchors**. They detect unintended changes in deterministic software output. They are not captured hardware truth and must not be used to claim physical YM2149F or Atari ST agreement.

Baselines may only be re-pinned after the relevant behavior change has been reviewed and its digital, streaming and transport tests have passed.

### 8.5. Curated native-SNDH evidence

The Atari playlist now contains **115 entries**: 81 games and 34 demoscene entries, backed by 100 physical YM files and 15 physical native SNDH files. The complete library contains 265 entries. Across the two native curation waves, all **92 selected SNDH subtunes** completed init, 200 play calls and exit with observed YM activity and finite, non-silent, deterministic PCM output. The newest five files account for 43 of these subtunes; each was independently rendered twice for two seconds at 24 kHz and compared by SHA-256.

The newest 43 subtunes additionally passed the real production UI in headless Chromium at both desktop (1440 × 1000) and mobile-emulation (390 × 844) viewports: **86/86 captures** had finite audible master-bus output, real YM telemetry and no playback, console, network or horizontal-overflow errors. Pause/resume, subtune stepping, previous/next track transport, restoration of the last selected compatible YM core and strict `ym-exact`/`sndh-exact` separation also passed.

The ICE parser suite covers literal and match streams, trailing padding, truncation, zero sentinels, invalid backreferences, zero/oversized outputs, nested containers and transparent SNDH parsing. Nineteen locally audited ICE corpus files (18 unique payloads) retained their depacked hashes after backreference hardening. A parser-conformant ICE copy of *The Seven Gates of Jambala Remix* also completed two seconds through the existing renderer with 99 play calls and finite, non-silent output. Other historical ICE files in that sample still fail their own legacy-header validation; depacking alone is not a compatibility waiver.

These are bounded software regression results for the selected files, audit windows and browser runs. They do not establish universal SNDH support, physical-hardware equivalence or underrun-free playback on every device. Exact source paths, IDs, byte sizes and hashes are recorded in `tracks/atari/SOURCES.md`.

## 9. Exact Versus the Artistic Atari Cores

The Atari registry contains five separate processors:

| Registry ID | Role in this architecture |
|---|---|
| `ym-exact` | The cycle-stepped YM register-dump path documented here; never an SNDH machine-code player. |
| `ym-fantasy` | An artistic synthesis/staging engine with additional waveforms, filters and effects. |
| `ym-bladerunner` | An artistic cinematic stereo interpretation with modulation, filters and effects. |
| `ym-standard` | A lighter host-rate digital approximation with a separate Digidrum path. |
| `sndh-exact` | Bounded original 68000 SNDH replay through the minimal ST bus/MFP and the shared YM2149 core. |

Features of the artistic processors—additional oscillators, stereo detuning, random-noise processing, synthesizer filters, delays or sidechain behavior—must not be attributed to `ym-exact`, `sndh-exact` or a physical YM2149F. Keeping these engines separate allows creative DSP to evolve without silently changing either hardware-oriented baseline.

## 10. Evidence Boundary & Implementation Map

The current evidence supports deterministic execution of the documented parsers, digital state machines, YM6 timing rules, bounded 68000 replay for the curated SNDH set, linear mixing, resampling and output filters. It does **not** complete:

- real-chip DAC linearity and level calibration;
- physical Atari ST mainboard/output-stage identification;
- controlled listening tests on reference hardware;
- cycle-accurate 68000 execution, a complete MFP or a complete Atari ST chipset;
- universal SNDH compatibility, every historical header variant, legacy `Ice!` unpacking or unsupported STE/DMA/Falcon/other hardware declarations;
- production playback at arbitrary non-2-MHz YM master clocks;
- universal claims for every YM encoder, malformed dump or undocumented effect convention.

### Primary implementation files

| Area | Source |
|---|---|
| YM container parsing | `js/parsers/ym-parser.js` |
| SNDH v2.2 header parsing, bounded ICE! 2.4 depacking and controlled format rejection | `js/parsers/sndh-parser.js` |
| SNDH transport metadata and YM/SNDH core selection | `js/audio/sndh-track.js` |
| Browser transport messages | `js/app.js` |
| Production YM Exact worklet | `js/worklets/atari/ym-exact.js` |
| Production native SNDH worklet | `js/worklets/atari/sndh-exact.js` |
| Instruction-level 68000 implementation | `js/worklets/lib/m68k.js` |
| Bounded 24-bit ST bus and YM/video/VBL routing | `js/worklets/lib/atari-st-bus.js` |
| MFP 68901 timer and interrupt model | `js/worklets/lib/mfp68901.js` |
| SNDH machine limits, replay routing and renderer | `js/worklets/lib/sndh-replay.js` |
| Digital YM state machines shared by both exact paths | `js/worklets/lib/ym2149-core.js` |
| YM6 effects and timer phase | `js/worklets/lib/ym6-effects.js` |
| DAC table and output filter | `js/worklets/lib/dsp-utils.js` |
| Two-stage resampling | `js/worklets/lib/polyphase-resampler.js` |
| Raw offline harness | `js/worklets/lib/ym-offline.js` |
| Worklet selection | `js/worklets/registry.js` |

### Focused verification

```bash
node --test \
  test/ym-parser.test.mjs \
  test/ym-transport.test.mjs \
  test/ym-core.test.mjs \
  test/ym6-effects.test.mjs \
  test/ym-resampler.test.mjs \
  test/ym-exact.test.mjs \
  test/m68k.test.mjs \
  test/sndh-parser.test.mjs \
  test/sndh-stage0-baseline.test.mjs \
  test/sndh-stage2-machine.test.mjs \
  test/sndh-stage3-playback.test.mjs \
  test/sndh-corpus-audit.test.mjs \
  test/atari-playlist.test.mjs

node tools/ym-worklet-render.mjs \
  --input tracks/atari/games/giana-sisters/title.ym \
  --seconds 10 --sample-rate 48000 --repeat 2 \
  --report /tmp/giana-report.json

node tools/sndh-corpus-audit.mjs \
  --corpus tracks/atari --all-subtunes 1 \
  --max-subtune-runs 100 --max-total-cycles 500000000
```

The result is two intentionally bounded Atari paths rather than a purported full-machine emulator: register dumps remain register dumps, selected native SNDH drivers execute under explicit memory/instruction/hardware limits, and both feed the same deterministic 2 MHz YM state evolution and measured band-limited host-rate audio chain.
