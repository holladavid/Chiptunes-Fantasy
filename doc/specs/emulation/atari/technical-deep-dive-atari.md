Hier ist die komplett überarbeitete Doku im Stil eures bestehenden Deep-Dives (auf Englisch wie das Original, inklusive `YM2!`/`YMT1`/`YMT2` und allen Strategie-B-Änderungen – ohne Behauptungen über Tests, die erst nach dem Re-Baseline-Lauf neu bestätigt werden) sowie direkt darunter die passende Conventional Commit Message für **Code + Doku**.

---

### Vollständige angepasste Doku (`doc/specs/...`)

```markdown
# TECHNICAL DEEP-DIVE: THE ATARI ST YM2149F & NATIVE SNDH ENGINES
> **"Von Nerds für Nerds" — Register-Dump Playback, Bounded 68000 Replay, MFP Timing, Nonlinear ST Mixing & Two-Stage Polyphase DSP**

This document describes both Atari ST sound paths implemented in **Chiptunes Fantasy**. YM2!/YM3!/YM3b/YM5!/YM6! register dumps and YMT1/YMT2 tracker files use the `ym-exact` worklet. Native SNDH files instead execute their original MC68000 init, play, exit and declared or runtime-installed interrupt routines in the bounded `sndh-exact` environment. Both PSG paths reuse the same digital `YM2149Core`, nonlinear 32³ ST node mixing, asymmetric STF `C10` output RC stage, two-stage polyphase resampler and output filter, while keeping separate parsers and transport models.

The scope is deliberately precise: neither processor is a complete Atari ST emulator. `ym-exact` remains a cycle-stepped YM register-dump player (plus host-rate sample mixing for `YMT1`/`YMT2`) and never executes SNDH machine code. `sndh-exact` supplies only the RAM, MC68000 subset, MFP 68901 channels, VBL and video/bus state required by the supported replay files. Its instruction-weighted `cpuWaitCycles` scheduler models Motorola 68000 instruction durations in 4-clock bus quanta, which is **not cycle-accurate MC68000 bus or prefetch timing**. The registry names identify hardware-oriented software profiles; they are not proof of physical unit-by-unit mainboard equivalence.

## 1. High-Level Signal & Execution Pipeline

The two production entry paths are selected from the parsed track type. They converge at the shared YM2149 and downstream DSP, not at the CPU or frame scheduler:

```text
YM2!/YM3!/YM3b/YM5!/YM6!/YMT1/YMT2 ─► parseYM()   ─► ym-exact   ─► register frames (or YMT mixer)
SNDH ───────────────────────────────► parseSNDH() ─► sndh-exact ─► bounded 68000 + ST bus/MFP
                                                                     │
  PSG paths ─────────────────────────────────────────────────────────┴─► YM2149Core (32³ ST mix)
                                                                         ► StfOutputRC (2 MHz C10)
                                                                         ► polyphase resampler
  YMT1/YMT2 host-rate PCM ───────────────────────────────────────────────┴─► AtariAnalogFilter
                                                                         ► mono host output
```

For the YM PSG branch, parsing produces register frames, optional Digidrum samples and timing metadata. During playback, register frames are applied at the file's player rate while the digital chip and YM6 effects advance on a fixed 2 MHz timeline. The register-dump branch expands as follows:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ FILE & TRANSPORT DOMAIN                                                      │
│                                                                              │
│  YM2! / YM3! / YM3b / YM5! / YM6! / YMT1 / YMT2                              │
│           │                                                                  │
│           ▼                                                                  │
│  parseYM() ───────────────► 16-byte register frames (or YMT pattern rows)    │
│           │                 optional Digidrum / YMT Float32Arrays            │
│           │                 playerRate + loopFrame + metadata                │
│           ▼                                                                  │
│  PLAY_TRACK ──────────────► reset digital/effect/RC/filter/transport state   │
│           │                                                                  │
│           ▼                                                                  │
│  sampleRate / playerRate frame scheduler                                     │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │ one complete register frame per player tick
┌───────────────────────────────────▼──────────────────────────────────────────┐
│ 2 MHz YM LOCKSTEP DOMAIN (YM2!–YM6!)                                         │
│                                                                              │
│  YM6Effects.applyFrame() ─────► two effect slots / MFP-derived timing        │
│           │                                                                  │
│           │                    for every required YM cycle:                  │
│           │                                                                  │
│           └──────────────► YM6Effects.clockCycle()                           │
│                                      │ effect levels, R7 gate flags, R13     │
│                                      ▼                                       │
│                            YM2149Core.clockCycle()                           │
│                             ├─ free-running /8 (250 kHz) & /16 (125 kHz)     │
│                             ├─ three tone up-counters                        │
│                             ├─ shared 17-bit noise LFSR up-counter           │
│                             ├─ 5-bit hardware envelope up-counter            │
│                             ├─ active-low tone/noise mixer                   │
│                             └─ nonlinear 32³ ST node LUT (1 kΩ pull-down)    │
│                                      │ one native sample per YM cycle        │
│                                      ▼                                       │
│                            StfOutputRC.process() (C10 = 0.1 µF @ 2 MHz)      │
│                                      │                                       │
│                                      ▼                                       │
│                            TwoStagePolyphaseResampler.write()                │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼──────────────────────────────────────────┐
│ HOST AUDIO DOMAIN                                                            │
│                                                                              │
│  TwoStagePolyphaseResampler.process() (or YMTPlayer.mixSample() for YMT1/2)  │
│           │                                                                  │
│           ▼                                                                  │
│  AtariAnalogFilter: linear 15.9 kHz LP + 25 Hz HP (DC blocking)              │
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
                       every 2 MHz YM slot: instruction-weighted 68000 pacing
                       (cpuWaitCycles decremented by 4 CPU clocks = 1 YM clock)
                                                  │
                           YM2149 writes at $FF8800/$FF8802 and mirrors
                                                  │
                                                  ▼
                           shared YM2149Core → StfOutputRC → resampler → filter
```

For the YM branch, two different time grids matter:

1. **Player-frame time:** complete register dumps (or `YMT1`/`YMT2` pattern rows) arrive at `playerRate`, normally 50 Hz in the curated corpus.
2. **Chip-cycle time:** tone, noise, envelope, YM6 effects and the `C10` RC filter advance once per 2 MHz YM cycle between those dumps.

The SNDH branch adds an instruction-driven machine timeline; it does not timestamp YM register writes from a prerecorded dump.

The offline measurement harness additionally accepts arbitrary cycle-stamped register events. That is a test interface; it does not mean the production YM format contains per-cycle write timestamps.

## 2. YM Parsing, Metadata & Transport (`ym-parser.js`, `app.js`, `ym-exact.js`)

### 2.1. Supported containers

`parseYM(input)` accepts a `Uint8Array` or `ArrayBuffer`; `loadYmFile(url)` retrieves bytes with `fetch` and calls the same parser. Unsupported signatures and truncated structures are rejected rather than partially played.

| Format | Implemented interpretation |
|---|---|
| **YM2!** | Interleaved 14-register frames, fixed 2 MHz / 50 Hz metadata, loop frame 0, fixed envelope shape 10 and fine period 0 when `R13 != 0xFF`. Files addressing ST-Sound's external Mad Max drum bank (`R10 & 0x80`) are rejected. |
| **YM3!** | Interleaved 14-register frames, fixed 2 MHz / 50 Hz metadata, loop frame 0. |
| **YM3b** | YM3 layout plus a trailing big-endian loop-frame DWORD. |
| **YM5! / YM6!** | `LeOnArD!` header, 16-register frames, optional Digidrums, metadata strings, clock/rate/loop fields and `End!` marker. |
| **YMT1 / YMT2** | `LeOnArD!` header, 1–4 tracker voices, unsigned 8-bit samples (`YMT2` adds per-sample repeat lengths and `frequencyShift`), interleaved or serial 4-byte voice pattern rows. |

YM5/YM6 and YMT attribute bit 0 selects interleaved versus frame-serial storage. YM5/YM6 sample attributes distinguish signed 8-bit PCM, unsigned offset-binary PCM and already-4-bit data. Parser checks cover lengths, terminated strings, loop range, sample bounds, YMT sample indices and the final marker.

LH5/LH0-compressed input is deliberately rejected. Such files must be unpacked before they enter the player; decompression is not hidden inside the emulation loop.

### 2.2. Metadata versus the production clock contract

YM5/YM6 parsing exposes `masterClock`, `playerRate`, `loopFrame`, Digidrum counts and sample attributes. `PLAY_TRACK` forwards player rate and loop frame to the worklet.

The current production `ym-exact` processor nevertheless constructs its YM core, `StfOutputRC` and effect engine at a **fixed 2,000,000 Hz** (while `YMTPlayer` mixes tracker voices directly at host `sampleRate`). The forwarded `masterClock` value does not reconfigure that processor. The parser can therefore describe other clock values, but this document does not claim production support for arbitrary YM master clocks. The curated Atari playlist is tested as 2 MHz material.

SNDH is deliberately outside this register-dump path. `createSndhTrackData()` retains the parsed SNDH structure and selected subtune, while `compatibleAtariCoreEntries()` exposes only `sndh-exact` for native SNDH and excludes that processor for ordinary YM tracks. `preferredAtariCoreIndex()` restores the last compatible YM choice when the user returns to a YM file. Thus native replay does not silently turn `ym-exact` into a 68000 player, and ordinary YM files do not inherit the SNDH engine.

### 2.3. Frame advance and loops

For each host output sample, the worklet decrements `sampleCounter`. When it reaches zero or below, it adds:

\[
\Delta\text{counter}=\frac{\text{sampleRate}}{\text{playerRate}}
\]

It then writes registers `0..15` from the current frame (skipping `R13 = 0xFF` in `ym-exact` as the YM dump no-op convention) and applies the YM6 effect descriptors, or applies the tracker row in `YMTPlayer`. It advances `currentFrame` and jumps to `loopFrame` after the final frame. Invalid or absent loop metadata falls back to frame 0.

The UI, seek slider and Media Session convert frames to seconds with the same player-rate contract. A stored loop to frame 0 remains a loop; it is not confused with an automatic next-track request.

### 2.4. Reset, pause and seek semantics

- **`PLAY_TRACK`** resets the digital core, effects, `StfOutputRC`, resampler, output filter, `YMTPlayer`, frame counter, fade and displayed channel levels. Restarting a track is therefore bit-identical to starting it in a fresh processor.
- **`STOP_TRACK` / `RESUME_TRACK`** change only the playing state. Digital, effect, RC and transport state remain intact while the output fade runs.
- **`SEEK_TRACK`** changes the frame index and resets YM6 effect progress, `StfOutputRC`, the resampler and `YMTPlayer`. It does not reset or fast-forward the YM core or output filter. Seeking is consequently a frame jump, not a reconstruction of every hardware state that arbitrary historical playback might have produced.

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
| Bus quantum & CPU pacing | 4 CPU clocks (8 MHz) = 1 YM clock (2 MHz); instruction duration weighted by Motorola 68000 opcode/EA estimates (`44` clocks on interrupt entry) |

Init, play and exit run to a return sentinel with instruction and stack-balance checks. Interrupt handlers are bounded by the playback budget as well; there is no unbounded init, play, exit or interrupt loop and no blocking audio-worklet fast-forward. The limited GEMDOS `Malloc`/`Mfree` shim allocates only inside the same protected RAM region. Unsupported instructions, traps or invalid machine state produce controlled playback errors. `M68000` models Supervisor/User stack pointer swaps (`A7` ↔ `USP`) across `SR` bit-13 transitions and protects `MOVEM (An)+` destination registers listed in the restore mask.

`AtariStBus` exposes a 24-bit big-endian bus with bounded RAM, the YM2149, MFP and the small amount of video/VBL state used by the supported drivers. `$FF8800` selects a YM register on write and returns the hardware-masked register via `readRegister()` on read; `$FF8802` writes data with `allowEnv255 = true` so hardware writes of `$FF` to `R13` select envelope shape 15 and reset the envelope. Mirrors such as `$FF8880`/`$FF8882` follow the same address decode. Multi-byte writes transfer the most-significant byte first in increasing address order, so a YM long write selects its register before writing data.

The MFP model supplies timers A/B/C/D at the 2.4576 MHz peripheral clock. Their interrupt channels are 13, 8, 5 and 4, producing vectors `$4D`, `$48`, `$45` and `$44` at vector base `$40`. The host owns the file's declared main replay timer. `activeAuxiliaryTimers()` preserves both `FLAG`-declared routed timers and any auxiliary timer whose interrupt handler was validly installed into user RAM and enabled/unmasked during `init()`. Running handlers are validated immediately; a routed but stopped timer is checked before its first actual interrupt, because some drivers install the vector during play. Every auxiliary handler must be even and lie between the load address and the protected user stack. This includes legitimate driver-generated stubs in BSS beyond the file bytes without opening execution to arbitrary host memory. `silenceMfp()` preserves the software-EOI bit (`$FFFA17` bit 3) if enabled by `init()`.

For `!V` files, VBL replay is limited to PAL 50 Hz or NTSC 60 Hz. MFP-timed files still receive the machine's periodic VBL; a driver-installed VBL routine is preserved, otherwise a host `RTE` prevents a null autovector call. The instruction-weighted `cpuWaitCycles` scheduler keeps realistic CPU-to-YM/MFP pacing (including `DBF` delay loops and multi-register operations) without modeling individual 68000 bus cycles or instruction prefetch, and must not be described as cycle-accurate.

SNDH transport also differs from YM frames. Known finite `TIME`/`FRMS` durations drive the subtune length and automatic loop. Auto-loop calls `SndhMachine.restart()` in-place on the existing 4 MiB RAM buffer rather than reallocating 4 MiB inside the audio worklet callback. Unknown or endless durations remain transport length zero and are displayed as `--:--` or `∞`; no exact duration is invented. `SEEK_TRACK` reports `SEEK_UNSUPPORTED` instead of attempting an unbounded historical fast-forward. Pause/resume freezes the CPU/YM state immediately while fading smoothly over 10 ms via `SndhRenderer.renderIdleSample()` (`analogOut.process(0) * fadeVol`).

Finally, `SndhRenderer` sends the resulting writes through the existing `YM2149Core`, `StfOutputRC`, `TwoStagePolyphaseResampler` and `AtariAnalogFilter`. There is no second YM emulation. The worklet reports real register/core telemetry and presents the same mono output on both channels.

## 3. The Digital YM2149 Core (`ym2149-core.js`)

`YM2149Core` owns 16 byte registers masked to their hardware bit widths (`0x0F` for `R1/R3/R5/R13`, `0x1F` for `R6/R8..R10`, `0xFF` for all others) and the complete digital state advanced by `clockCycle()`. Periods and fixed volume levels are cached on register writes so the 2 MHz loop does not repeatedly reassemble them.

A free-running `/8` master prescaler (`prescaler8`) generates the 250 kHz sub-clock from the 2 MHz chip clock, and `noiseHalf` divides that by 2 to generate the 125 kHz noise clock. Tone, noise and envelope counters are implemented as **up-counters** matching real YM2149F divider behavior: lowering a period mid-half-wave triggers a rollover on the next 250/125 kHz tick whenever `counter >= period` rather than waiting for a stale large down-counter to expire.

### 3.1. Three square-wave tone generators

Each voice has a 12-bit period assembled from its masked register pair. Period zero is treated as one. On every 250 kHz prescaler tick the voice up-counter increments; when `toneDiv >= period`, it resets to 0 and toggles the tone output.

A full square-wave cycle contains two toggles:

\[
f_\text{tone}=\frac{2{,}000{,}000}{16\,\max(TP,1)}
\]

There are no wavetable oscillators or host-rate phase increments in the Exact PSG path. The square wave exists as a digital gate on the native YM timeline before nonlinear mixing, `C10` RC filtering and resampling.

### 3.2. Shared 17-bit noise generator

The noise period uses the low five bits of R6, again with zero treated as one. Its up-counter ticks at 125 kHz (`16` YM cycles per count) and resets when `noiseDiv >= periodN`. At each noise step, the core shifts the 17-bit LFSR right, feeds `bit0 XOR bit3` into bit 16, and exposes the old bit 0 as `noiseOut`.

All three voices share this single generator. R7 decides independently for each voice whether tone and/or noise reach its amplitude gate.

### 3.3. Active-low mixer logic

R7 disable bits are active low. In Boolean terms, the implemented gate for each voice is:

\[
\text{gate}=(\text{toneDisable}\lor\text{toneOut})\land
            (\text{noiseDisable}\lor\text{noiseOut})
\]

A passing gate selects the current 5-bit voice level (`1..31` or `0`); a blocked gate contributes level `0`. This is a unipolar amplitude model, not a bipolar `+1/-1` square wave.

### 3.4. The 5-bit hardware envelope

R11/R12 form the envelope period, R13 selects its shape, and R8–R10 bit 4 routes a voice to the envelope instead of fixed volume. The envelope has 32 amplitude levels, not merely the 16 fixed-volume positions.

Writing R13 (unless `value === 0xFF` with `allowEnv255 === false`, which preserves the YM register-dump no-op convention while native ST bus writes pass `allowEnv255 = true`) immediately:

- masks the shape to four bits;
- resets the envelope position `envPos = 0` and `envDiv = 0` (leaving the global `/8` prescaler untouched);
- selects level 31 for falling shapes or level 0 for rising shapes.

Each subsequent envelope step takes `8 * max(periodE, 1)` YM cycles, and a 32-step ramp takes `256 * periodE` cycles.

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

## 4. YM6 Effects & MFP-Derived Timing (`ym6-effects.js`)

YM5/YM6 packs two software-effect slots into register fields (`YM5!` uses slot 0 = SID-Voice, slot 1 = Digidrum; `YM6!` decodes all four effect types per slot). The effect engine decodes these descriptors at player-frame boundaries but advances their timers on every YM cycle.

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
| **Digidrum** | Converts the normalized sample to a 4-bit amplitude nibble, maps it to a 5-bit level (`0` or `2*n+1`), overrides the selected voice and forces its mixer gate open (`voiceForceGate = 1`). The final sample remains for a full timer step before register control returns. |
| **SID-Voice** | Alternates the selected voice between zero and its programmed maximum 5-bit level while respecting R7's tone/noise mixer gate (`voiceForceGate = 0`). |
| **Sinus-SID** | Cycles through eight levels derived from `round(VMAX * (1 + sin(position * π/4)) / 2)` while respecting R7's mixer gate (`voiceForceGate = 0`). |
| **Sync-Buzzer** | Writes the encoded shape to R13 at timer events, restarting the hardware envelope state machine. |

Because `SID-Voice` and `Sinus-SID` do not force the mixer gate open, drivers combining YM square/noise gating with timer amplitude modulation behave like the original hardware, while `Digidrum` still plays cleanly even on YM dumps whose `R7` disables that channel.

## 5. DAC Curve, Nonlinear 32³ ST Node Mixing & STF `C10` Output RC (`dsp-utils.js`, `ym2149-core.js`)

Fixed volume register value 0 maps to 5-bit level `0`. Nonzero fixed values map to:

\[
L_5=2V_4+1
\]

Envelope-controlled voices use the 5-bit envelope level (`0..31`) directly. Digidrums and level-based YM6 effects enter the same 32-level domain. Blocked gates (`out === 0`) collapse the effective voice level to `0`.

`YM2149_DAC32` stores the measured ~1.5 dB/step normalized single-channel curve (`ymout1c5bit / 65535`) used for per-voice visualizer telemetry (`volA`, `volB`, `volC`).

For audio summing, instead of adding the three voices linearly, `YM2149Core` uses the 32,768-entry `YM2149_MIX32` lookup table constructed from the Atari ST common-node conductance divider model (three open-emitter channel pins tied together across the shared `1 kΩ` pull-down `R8` and `2N3904` emitter follower `Q1`, following the Hatari / Savinkoff / Simoes reference formulation with `1.19` step factor and `WARP = 5/3`):

- Single voice at max (`31, 0, 0`): `≈ 0.556` of full scale
- Two voices at max (`31, 31, 0`): `≈ 0.833` of full scale
- Three voices at max (`31, 31, 31`): `1.000` of full scale

The table lookup is multiplied by `YM2149_FULL_SCALE = 3 * 0.42 / (1 + 0.22 * 3) ≈ 0.759` so peak full-scale headroom matches the rest of the mixer desk while reproducing real inter-channel compression and saturation when loud voices, buzzers or Digidrums share the node.

Immediately after the core clock, `ym-exact` and `sndh-replay` pass the 2 MHz chip stream through `StfOutputRC`, which models the asymmetric RC low-pass formed by `C10 = 0.1 µF` and the pull-up/pull-down impedances in the December 1986 Atari 1040STF schematic:

- Rising edges (`input >= voltage`, YM driving high, `R_eq ≈ 206.9 Ω`): `fc = 7693.7 Hz`
- Falling edges (`input < voltage`, `R8` pull-down, `R_eq ≈ 759.1 Ω`): `fc = 2096.6 Hz`

Running `C10` in the 2 MHz domain keeps its nonlinear transient behavior independent of the host audio rate (`44.1 / 48 / 96 kHz`). These circuit parameters come from published Atari 1040STF schematics and reference emulator measurements (Hatari / Simoes / Savinkoff) rather than personal oscilloscope captures of a single local unit.

## 6. Two-Stage Polyphase Resampling (`polyphase-resampler.js`)

The PSG chain produces one sample per 2 MHz YM cycle. Sending that stream directly to a 44.1/48/96 kHz audio device would alias its high-frequency content, so `ym-exact` and `sndh-exact` use a two-stage, band-limited cascade:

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

## 7. Output Filter, Fade & Mono Presentation (`dsp-utils.js`, `ym-exact.js`, `sndh-exact.js`, `ymt-player.js`)

After resampling (or directly after host-rate sample interpolation for `YMT1`/`YMT2`), `AtariAnalogFilter` applies two linear one-pole stages:

1. a declared 15.9 kHz low-pass (modeling follow-on monitor/line roll-off);
2. a declared 25 Hz high-pass (removing the unipolar DC bias from the YM/STF node).

Tests at 44.1, 48 and 96 kHz place both measured corner regions within 0.05 dB of −3 dB. The filter is resettable and linear: doubling its input doubles its output when starting from identical state.

A per-output-sample fade moves by `1 / round(0.010 * sampleRate)` toward 1 while playing and toward 0 while stopped, avoiding instantaneous playback-edge clicks. In `sndh-exact`, pausing freezes the 68000 machine immediately while `SndhRenderer.renderIdleSample()` feeds `0` through `AtariAnalogFilter` over the 10 ms decay ramp. The final mono sample is copied to both output channels; neither exact worklet invents stereo panning for the three YM voices.

Visualizer telemetry is derived from actual masked registers and core state: tone periods, noise output, envelope level and current per-voice `YM2149_DAC32` amplitudes. It is not an independent random animation of the sound engine.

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

The raw tap includes `YM2149_MIX32` nonlinear summing, `YM2149_DAC32` telemetry and `YM2149_FULL_SCALE`, but bypasses `StfOutputRC`, resampling, `AtariAnalogFilter` and master DSP. Production YM6 effects are tested separately and injected in the worklet between effect timing and the core clock.

### 8.2. Hot-path structure

The production implementation maintains zero-allocation execution inside its audio loops:

- tone, noise and envelope periods cached on register writes;
- fixed 5-bit levels cached on volume writes;
- precomputed `YM2149_MIX32` (`32³`) lookup table;
- explicit clearing of the three effect override levels and `voiceForceGate` flags;
- zero-allocation `lastCycles` / `eaCycles` tracking in `M68000` and in-place `SndhMachine.restart()` on auto-loop;
- four-coefficient mono FIR loop unrolling without changing accumulation order.

No object or array allocation occurs in the digital, effect, RC, resampler or per-sample worklet hot paths. Visualizer storage is preallocated. Digidrum debug messages remain event-driven rather than being emitted per YM cycle.

### 8.3. Prior reference-model benchmarks & browser checks

During the earlier Phase 4/5 reference-model verification, 60-second production renders of `WINGLEV1.YM`, `Turrican2_TheDesertRocks.YM` and `GOLDRUN.YM` were deterministic and finite in the supplied Linux sandbox (~25–28% of rendered audio duration), and Chromium `AudioContext`/`AudioWorkletNode` checks covered 44.1 and 48 kHz at desktop and mobile-emulation viewports. Reproduction commands and baseline procedures are documented in:

- `doc/specs/emulation/atari/ym-measurement-harness.md`
- `doc/specs/emulation/atari/ym-performance-browser.md`

### 8.4. What the hashes mean

The synthetic raw/trace/WAV hashes (`test/fixtures/ym-baseline.json`) and production-worklet hashes (`test/fixtures/ym-production-baseline.json`) are **self-generated regression anchors**. They detect unintended changes in deterministic software output. They are not captured hardware truth and must not be used to claim physical YM2149F or Atari ST agreement.

Following the transition from the linear Phase 4/5 reference model to the 1986 1040STF circuit model (`YM2149_DAC32`, `YM2149_MIX32`, `StfOutputRC`, 250/125 kHz up-counters and `SID_VOICE`/`R7` handling), those baseline JSON fixtures require controlled re-pinning after full suite verification.

### 8.5. Curated native-SNDH evidence

The Atari playlist contains **115 entries**: 81 games and 34 demoscene entries, backed by 100 physical YM files and 15 physical native SNDH files (complete library: 265 entries). Under the baseline Phase 5/vertical-slice audits, all **92 selected SNDH subtunes** completed init, 200 play calls and exit with observed YM activity and finite, non-silent, deterministic PCM output, and the newest 43 subtunes passed headless Chromium desktop/mobile UI verification (86/86 captures). Nineteen locally audited ICE corpus files retained their depacked hashes after backreference hardening. After updating `M68000` cycle pacing and `YM2149Core`/`StfOutputRC`, these suites and `tools/sndh-corpus-audit.mjs` must be re-run to confirm parity under the weighted scheduler. Exact source paths, IDs, byte sizes and hashes are recorded in `tracks/atari/SOURCES.md`.

## 9. Exact Versus the Artistic Atari Cores

The Atari registry contains five separate processors:

| Registry ID | Role in this architecture |
|---|---|
| `ym-exact` | The cycle-stepped YM register-dump (and YMT tracker) path documented here; never an SNDH machine-code player. |
| `ym-fantasy` | An artistic synthesis/staging engine with additional waveforms, filters and effects. |
| `ym-bladerunner` | An artistic cinematic stereo interpretation with modulation, filters and effects. |
| `ym-standard` | A lighter host-rate digital approximation with a separate Digidrum path. |
| `sndh-exact` | Bounded original 68000 SNDH replay through the minimal ST bus/MFP and the shared YM2149/STF chain. |

Features of the artistic processors—additional oscillators, stereo detuning, random-noise processing, synthesizer filters, delays or sidechain behavior—must not be attributed to `ym-exact`, `sndh-exact` or a physical YM2149F. Keeping these engines separate allows creative DSP to evolve without silently changing either hardware-oriented baseline.

## 10. Evidence Boundary & Implementation Map

The current implementation models deterministic execution of the documented parsers, 250/125 kHz YM up-counters, YM6 timing rules, circuit-derived 1040STF `R8` mixing and `C10` RC filtering from published schematics and reference analyses, bounded 68000 replay for the curated SNDH set, resampling and output filters. It does **not** complete:

- controlled oscilloscope or listening verification against a physical reference Atari ST unit;
- cycle-accurate 68000 bus/prefetch timing, a complete MFP (USART/GPIO/HBL event pulsing) or a complete Atari ST chipset;
- universal SNDH compatibility, every historical header variant, legacy `Ice!` unpacking or unsupported STE/DMA/Falcon/other hardware declarations;
- production playback at arbitrary non-2-MHz YM master clocks (or PAL 2.005312 MHz crystal offset);
- universal claims for every YM encoder, malformed dump or undocumented effect convention.

### Primary implementation files

| Area | Source |
|---|---|
| YM container parsing (`YM2!`, `YM3!`, `YM3b`, `YM5!`, `YM6!`, `YMT1`, `YMT2`) | `js/parsers/ym-parser.js` |
| SNDH v2.2 header parsing, bounded ICE! 2.4 depacking and controlled format rejection | `js/parsers/sndh-parser.js` |
| SNDH transport metadata and YM/SNDH core selection | `js/audio/sndh-track.js` |
| Browser transport messages | `js/app.js` |
| Production YM Exact worklet | `js/worklets/atari/ym-exact.js` |
| Production native SNDH worklet | `js/worklets/atari/sndh-exact.js` |
| Instruction-level 68000 implementation with cycle weights | `js/worklets/lib/m68k.js` |
| Bounded 24-bit ST bus and YM/video/VBL routing | `js/worklets/lib/atari-st-bus.js` |
| MFP 68901 timer and interrupt model | `js/worklets/lib/mfp68901.js` |
| SNDH machine limits, replay routing and renderer | `js/worklets/lib/sndh-replay.js` |
| Digital YM state machines & 32³ ST node mix shared by both exact paths | `js/worklets/lib/ym2149-core.js` |
| YM6 effects and timer phase | `js/worklets/lib/ym6-effects.js` |
| YMT1/YMT2 tracker sample mixer | `js/worklets/lib/ymt-player.js` |
| 5-bit DAC table, 32³ mix LUT, STF `C10` RC and output filter | `js/worklets/lib/dsp-utils.js` |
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

The result is two intentionally bounded Atari paths rather than a purported full-machine emulator: register dumps remain register dumps, selected native SNDH drivers execute under explicit memory/instruction/hardware limits, and both PSG paths feed the same deterministic 2 MHz YM state evolution, 1986 STF nonlinear node/RC model and measured band-limited host-rate audio chain.
```
