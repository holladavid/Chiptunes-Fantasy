# TECHNICAL DEEP-DIVE: THE ATARI ST YM2149F & NATIVE SNDH ENGINES
> **"Von Nerds für Nerds" — Register-Dump Playback, Weighted 68000 Replay, Nonlinear 32³ ST Mixing, STF `C10` RC Stage & Two-Stage Polyphase DSP**

This document describes both Atari ST sound paths implemented in **Chiptunes Fantasy**. YM2!/YM3!/YM3b/YM5!/YM6!/YMT1/YMT2 files use the `ym-exact` worklet. Native SNDH files instead execute their original MC68000 init, play, exit and declared or runtime-routed interrupt routines in the bounded `sndh-exact` environment. Both YM2149 paths share the digital `YM2149Core`, the nonlinear `32×32×32` ST node mixer, the 2 MHz `StfOutputRC` (`C10`) filter, the two-stage polyphase resampler and the downstream output filter, without sharing a parser or transport model.

The scope is deliberately precise: neither processor is a complete Atari ST emulator. `ym-exact` remains a cycle-stepped YM register-dump player (plus host-rate `YMT1`/`YMT2` sample playback) and never executes SNDH machine code. `sndh-exact` supplies only the RAM, MC68000 subset, MFP 68901 channels, VBL and video/bus state required by the supported replay files. Its instruction-weighted scheduler accounts for handbook-level 68000 cycle costs in 4-clock bus quanta, but it is **not prefetch- or waitstate-cycle-accurate MC68000 timing**. The registry names identify hardware-oriented software profiles; they are not proof of physical-chip or per-mainboard equivalence.

## 1. High-Level Signal & Execution Pipeline

The two production entry paths are selected from the parsed track type. They converge at the shared YM2149, STF analog stages and downstream DSP, not at the CPU or frame scheduler:

```text
YM2! / YM3! / YM3b / YM5! / YM6! ─► parseYM() ───► ym-exact (2 MHz / masterClock)
YMT1 / YMT2 ──────────────────────► parseYM() ───► ym-exact (host-rate YMTPlayer) ─────────┐
SNDH ─────────────────────────────► parseSNDH() ─► sndh-exact ─► bounded 68000 + ST bus/MFP │
                                                                    │                       │
                         both YM2149 paths ─────────────────────────┴─► YM2149Core (32³ mix)│
                                                                      ► StfOutputRC (C10)   │
                                                                      ► polyphase resampler │
                                                                      ► AtariAnalogFilter ◄─┘
                                                                      ► mono host output
```

For the YM branch, parsing produces register frames (or `YMT1`/`YMT2` tracker pattern rows and samples), optional Digidrum samples and timing metadata. During register-dump playback, register frames are applied at the file's `playerRate` while the digital chip, nonlinear mixing, STF `C10` RC node and YM6 effects advance in lockstep at the track's `masterClock` (default `2,000,000 Hz`). The register-dump branch expands as follows:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ FILE & TRANSPORT DOMAIN                                                      │
│                                                                              │
│  YM2! / YM3! / YM3b / YM5! / YM6!                                            │
│           │                                                                  │
│           ▼                                                                  │
│  parseYM() ───────────────► 16-byte register frames                          │
│           │                 optional Digidrum Float32Arrays                  │
│           │                 masterClock + playerRate + loopFrame + metadata  │
│           ▼                                                                  │
│  PLAY_TRACK ──────────────► reset (or reconfigure on masterClock change)     │
│           │                                                                  │
│           ▼                                                                  │
│  sampleRate / playerRate frame scheduler                                     │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    │ one complete register frame per player tick
┌───────────────────────────────────▼──────────────────────────────────────────┐
│ YM MASTER-CLOCK LOCKSTEP DOMAIN (default 2 MHz)                              │
│                                                                              │
│  YM6Effects.applyFrame() ─────► two effect slots / MFP-derived timing        │
│           │                                                                  │
│           │                    for every required YM cycle:                  │
│           │                                                                  │
│           └──────────────► YM6Effects.clockCycle()                           │
│                                      │ effect levels, gate mask & R13 writes │
│                                      ▼                                       │
│                            YM2149Core.clockCycle()                           │
│                             ├─ free-running /8 prescaler (250 kHz)           │
│                             ├─ three 250 kHz up-counting tone dividers       │
│                             ├─ shared 125 kHz 17-bit noise LFSR              │
│                             ├─ 250 kHz 5-bit hardware envelope               │
│                             ├─ active-low tone/noise mixer                   │
│                             └─ 32x32x32 ST node LUT (1 kOhm pull-down)       │
│                                      │                                       │
│                                      ▼                                       │
│                            StfOutputRC: asymmetric C10 = 0.1 uF RC stage     │
│                                      │ one analog-shaped sample per YM cycle │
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
│  AtariAnalogFilter: linear 15.9 kHz LP + 25 Hz AC-coupling HP                │
│           │                                                                  │
│           ▼                                                                  │
│  play/pause fade ──────────────► mono sample copied to left and right        │
│                                                                              │
│  YMVisualizer receives register, envelope, noise and 1.5 dB/step telemetry   │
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
                           declared VBL or MFP replay route + valid IRQ handlers
                                                  │
                       every 2 MHz YM slot: 4 CPU clocks at 8 MHz;
                       instructions consume weighted CPU cycle debts
                                                  │
                           YM2149 writes at $FF8800/$FF8802 and mirrors
                                                  │
                                                  ▼
             shared YM2149Core (32³) → StfOutputRC → resampler → AtariAnalogFilter
```

For the YM branch, two different time grids matter:

1. **Player-frame time:** complete register dumps arrive at `playerRate`, normally 50 Hz in the curated corpus.
2. **Chip-cycle time:** tone, noise, envelope, YM6 effects, nonlinear mixing and `StfOutputRC` advance once per master-clock YM cycle between those dumps.

The SNDH branch adds an instruction-driven machine timeline; it does not timestamp YM register writes from a prerecorded dump.

The offline measurement harness additionally accepts arbitrary cycle-stamped register events. That is a test interface; it does not mean the production YM format contains per-cycle write timestamps.

## 2. YM Parsing, Metadata & Transport (`ym-parser.js`, `app.js`, `ym-exact.js`)

### 2.1. Supported containers

`parseYM(input)` accepts a `Uint8Array` or `ArrayBuffer`; `loadYmFile(url)` retrieves bytes with `fetch` and calls the same parser. Unsupported signatures and truncated structures are rejected rather than partially played.

| Format | Implemented interpretation |
|---|---|
| **YM2!** | Interleaved 14-register frames, fixed 2 MHz / 50 Hz metadata, loop frame 0, fixed envelope shape 10 and zero fine envelope period when R13 ≠ `$FF`. Rejects files referencing StSound's external Mad Max digidrum bank (`frame[10] & 0x80`). |
| **YM3!** | Interleaved 14-register frames, fixed 2 MHz / 50 Hz metadata, loop frame 0. |
| **YM3b** | YM3 layout plus a trailing big-endian loop-frame DWORD. |
| **YM5! / YM6!** | `LeOnArD!` header, 16-register frames, optional Digidrums, metadata strings, clock/rate/loop fields and `End!` marker. |
| **YMT1 / YMT2** | `LeOnArD!` tracker container (1–4 sample voices, pattern rows, sample bank with repeat lengths in YMT2 and frequency shift nibble). Handled at host `sampleRate` by `YMTPlayer` rather than `YM2149Core`. |

YM5/YM6 attribute bit 0 selects interleaved versus frame-serial register storage. Sample attributes distinguish signed 8-bit PCM, unsigned offset-binary PCM and already-4-bit data. Parser checks cover lengths, terminated strings, loop range, sample bounds and the final marker.

LH5/LH0-compressed input is deliberately rejected. Such files must be unpacked before they enter the player; decompression is not hidden inside the emulation loop.

### 2.2. Metadata versus the production clock contract

YM5/YM6 parsing exposes `masterClock`, `playerRate`, `loopFrame`, Digidrum counts and sample attributes. `PLAY_TRACK` forwards `masterClock`, `playerRate` and `loopFrame` to the worklet.

On `PLAY_TRACK`, `ym-exact` reads `msg.masterClock` and accepts finite clocks within **250 kHz to 8 MHz** (falling back to `2,000,000 Hz` otherwise). When `nextClock` differs from the active `this.clock`, the processor reconfigures `YM2149Core`, `YM6Effects`, `StfOutputRC` and `TwoStagePolyphaseResampler` for that chip rate; consecutive 2 MHz ST tracks reuse the existing instances without reallocation.

SNDH is deliberately outside this register-dump path. `createSndhTrackData()` retains the parsed SNDH structure and selected subtune, while `compatibleAtariCoreEntries()` exposes only `sndh-exact` for native SNDH and excludes that processor for ordinary YM tracks. `preferredAtariCoreIndex()` restores the last compatible YM choice when the user returns to a YM file. Thus native replay does not silently turn `ym-exact` into a 68000 player, and ordinary YM files do not inherit the SNDH engine.

### 2.3. Frame advance and loops

For each host output sample, the worklet decrements `sampleCounter`. When it reaches zero or below, it adds:

\[
\Delta\text{counter}=\frac{\text{sampleRate}}{\text{playerRate}}
\]

It then writes all 16 registers from the current frame (skipping `R13 = $FF` before calling `YM2149Core`), applies the YM6 effect descriptors (or updates `YMTPlayer` for `YMT1`/`YMT2`), advances `currentFrame`, and jumps to `loopFrame` after the final frame. Invalid or absent loop metadata falls back to frame 0.

The UI, seek slider and Media Session convert frames to seconds with the same player-rate contract. A stored loop to frame 0 remains a loop; it is not confused with an automatic next-track request.

### 2.4. Reset, pause and seek semantics

- **`PLAY_TRACK`** resets (or clock-reconfigures) the digital core, effects, `StfOutputRC`, resampler, output filter, `YMTPlayer` (when applicable), frame counter, fade and displayed channel levels. Restarting a track is therefore bit-identical to starting it in a fresh processor.
- **`STOP_TRACK` / `RESUME_TRACK`** change only the playing state. Digital, effect and transport state remain intact while the output fade and `AtariAnalogFilter` decay run.
- **`SEEK_TRACK`** changes the frame index and resets YM6 effect progress, `StfOutputRC` and the resampler (and `YMTPlayer` if active). It does not reset or fast-forward the YM core or output filter. Seeking is consequently a frame jump, not a reconstruction of every hardware state that arbitrary historical playback might have produced.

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
| Scheduler quantum | 4 CPU clocks at 8 MHz = 1 YM clock at 2 MHz; instructions advance `cpuWaitCycles` by weighted 68000 cycle counts |

Init, play and exit run to a return sentinel with instruction and stack-balance checks. Interrupt handlers are bounded by the playback budget as well; there is no unbounded init, play, exit or interrupt loop and no blocking audio-worklet fast-forward. The limited GEMDOS `Malloc`/`Mfree` shim allocates only inside the same protected RAM region. Unsupported instructions, traps or invalid machine state produce controlled playback errors.

`M68000` tracks zero-allocation instruction cycle weights (`lastCycles` / `eaCycles`, with `44` clocks on interrupt service), swaps `A7` and `USP` on Supervisor-mode transitions (`enterException`, `RTE` and `SR` writes) and leaves `An` intact when `MOVEM (An)+` restores into `An` itself. `SndhMachine.clockCycle()` paces CPU instruction steps against `cpuWaitCycles` while advancing the ST bus by 4 CPU clocks per 2 MHz YM cycle, keeping `DBF` delay loops and sub-frame interrupts in realistic proportion to the YM and MFP clocks.

`AtariStBus` exposes a 24-bit big-endian bus with bounded RAM, the YM2149, MFP and the video/VBL state used by the supported drivers. `$FF8800` selects a YM register or reads back hardware-masked register bits (`readRegister()`); `$FF8802` writes data with native `$FF` R13 envelope execution (`writeRegister(..., true)`), and mirrors such as `$FF8880`/`$FF8882` follow the same address decode. Multi-byte writes transfer the most-significant byte first in increasing address order, so a YM long write selects its register before writing data. Read-only Shifter video counters (`$FF8205`/`$FF8207`/`$FF8209`) advance dynamically across active PAL/NTSC scanlines while `$FF8201`/`$FF8203` hold the base address.

The MFP model supplies timers A/B/C/D at the 2.4576 MHz peripheral clock. Their interrupt channels are 13, 8, 5 and 4, producing vectors `$4D`, `$48`, `$45` and `$44` at vector base `$40`. The host owns the file's declared main replay timer. `activeAuxiliaryTimers()` preserves both declared `FLAG` timers and any undeclared timer validly routed into `[SNDH_LOAD_ADDRESS .. USER_STACK)` during `init()`, while `silenceMfp()` preserves any software-EOI bit (`$08` in `$FFFA17`) configured by the driver. Running handlers are validated immediately; a routed but stopped timer is checked before its first actual interrupt, because some drivers install the vector during play. Every auxiliary handler must be even and lie between the load address and the protected user stack. This includes legitimate driver-generated stubs in BSS beyond the file bytes without opening execution to arbitrary host memory.

For `!V` files, VBL replay is limited to PAL 50 Hz or NTSC 60 Hz. MFP-timed files still receive the machine's periodic VBL; a driver-installed VBL routine is preserved, otherwise a host `RTE` prevents a null autovector call. The scheduler is deterministic at instruction/bus-quantum granularity, but it does not model 68000 bus prefetch or RAM waitstates and must not be described as cycle accurate.

SNDH transport also differs from YM frames. Known finite `TIME`/`FRMS` durations drive the subtune length and automatic loop. Unknown or endless durations remain transport length zero and are displayed as `--:--` or `∞`; no exact duration is invented. `SEEK_TRACK` reports `SEEK_UNSUPPORTED` instead of attempting an unbounded historical fast-forward. On auto-loop, `SndhMachine.restart()` clears and re-initializes the existing 4 MiB RAM and machine state in-place rather than allocating a fresh 4 MiB buffer on the audio thread. On pause (`STOP_TRACK`), `sndh-exact` freezes machine/CPU state immediately while letting `renderIdleSample()` decay cleanly through `AtariAnalogFilter` and the 10 ms fade ramp.

Finally, `SndhRenderer` feeds the resulting 2 MHz YM writes through `YM2149Core`, `StfOutputRC`, `TwoStagePolyphaseResampler` and `AtariAnalogFilter`. There is no second YM emulation. The worklet reports real register/core telemetry and presents the same mono output on both channels.

## 3. The Digital YM2149 Core (`ym2149-core.js`)

`YM2149Core` owns 16 byte registers and the complete digital state advanced by `clockCycle()`. Periods, fixed 5-bit volume levels and register masks (`R1/R3/R5/R13 & $0F`, `R6/R8..R10 & $1F`) are applied on register writes so the 2 MHz loop never repeatedly reassembles them and `$FF8800` readbacks observe physical register widths.

### 3.1. Three square-wave tone generators

A free-running `/8` master prescaler (`prescaler8`) produces the 250 kHz clock from the 2 MHz input. Each voice has a 12-bit period assembled from its register pair (`period === 0` treated as `1`). On each 250 kHz tick, each voice's up-counter increments and reloads to `0` while toggling `toneOut` when `++toneDiv >= period`.

Because the dividers count up against the current period rather than waiting for an old down-counter reload to expire, mid-wave period updates take effect within at most 8 YM cycles (one 250 kHz tick), matching physical YM2149F counter behavior.

A full square-wave cycle contains two toggles:

\[
f_\text{tone}=\frac{f_\text{clock}}{16\,\max(TP,1)}
\]

There are no wavetable oscillators or host-rate phase increments in the Exact path. The square wave exists as a digital gate on the native YM timeline before nonlinear mixing, RC shaping and resampling.

### 3.2. Shared 17-bit noise generator

`noiseHalf` divides the 250 kHz tick to **125 kHz** (16 YM cycles per step). The noise period uses the low five bits of R6, again with zero treated as one. Its up-counter increments at 125 kHz and resets when `++noiseDiv >= periodN`. At each noise step, the core shifts the 17-bit LFSR right, feeds `bit0 XOR bit3` into bit 16, and exposes the old bit 0 as `noiseOut`.

All three voices share this single generator. R7 decides independently for each voice whether tone and/or noise reach its amplitude gate.

### 3.3. Active-low mixer logic

R7 disable bits are active low. In Boolean terms, the implemented gate for each voice is:

\[
\text{gate}=(\text{toneDisable}\lor\text{toneOut})\land
            (\text{noiseDisable}\lor\text{noiseOut})
\]

A passing gate selects the voice's 5-bit DAC level; a blocked gate selects `0`. This is a unipolar amplitude model, not a bipolar `+1/-1` square wave.

### 3.4. The 5-bit hardware envelope

R11/R12 form the 16-bit envelope period (`0` treated as `1`), R13 selects its shape, and R8–R10 bit 4 routes a voice to the envelope instead of fixed volume. The envelope has 32 amplitude levels, not merely the 16 fixed-volume positions, and its divider (`envDiv`) counts **up** against `periodE` at the 250 kHz prescaled clock (`8 * periodE` YM cycles per step, `256 * periodE` cycles per 32-step ramp).

For `.ym` register-dump streams and `YMOfflineHarness`, writing `R13 = $FF` is ignored (`allowEnv255 = false`), whereas native 68000 bus writes (`AtariStBus`) pass `allowEnv255 = true` so writing `$FF` to `$FF8802` executes shape 15 as on hardware. Any executed R13 write immediately:

- masks the shape to four bits;
- resets `envPos = 0` and `envDiv = 0` (leaving `prescaler8` free-running);
- selects level 31 for falling shapes or level 0 for rising shapes.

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

This describes the implemented state machine and its tests; it is not an assertion that every sub-step hardware edge case has been measured on physical silicon by this project.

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

On every YM cycle, an event consumes `timerThreshold` when due, and the slot then adds `MFP_CLOCK` (2,457,600) to its phase. Initializing the phase to the threshold makes the first event occur at the next YM cycle.

This integer ratio avoids accumulated floating-point timer-rate error and automatically adapts when `ym-exact` reconfigures `ymClock` from `masterClock`. Unchanged continuous commands retain phase across register frames; every active Digidrum command retriggers its sample. The engine models the timing required by YM6 effect descriptors, not the entire physical MFP peripheral.

### 4.3. Four effect types

| Effect | Implemented behavior at timer events |
|---|---|
| **Digidrum** | Converts the normalized sample to a 4-bit amplitude nibble, maps it to a 5-bit DAC level, and overrides the selected voice (`voiceForceGate = 1` forces the voice's mixer gate open). The final sample remains for a full timer step before the register-controlled level returns. |
| **SID-Voice** | Alternates the selected voice's 5-bit amplitude level between zero and its programmed maximum level while keeping `R7` mixer gating active (`voiceForceGate = 0`), preserving YM tone/noise × SID modulation. |
| **Sinus-SID** | Cycles through eight 5-bit levels derived from `round(VMAX * (1 + sin(position * π/4)) / 2)` while keeping `R7` mixer gating active. |
| **Sync-Buzzer** | Writes the encoded shape to R13 at timer events, restarting the hardware envelope state machine. |

These effects therefore reuse the YM volume/DAC path; they are not presented as an additional native PCM channel inside a YM2149.

## 5. DAC Mapping, Nonlinear 32³ ST Node Mixing & STF `C10` RC Stage (`dsp-utils.js`)

Fixed volume register value 0 is silent. Nonzero fixed values use:

\[
L_5=2V_4+1
\]

Envelope-controlled voices use the 5-bit envelope level directly. Digidrums and the other level-based YM6 effects enter the same 32-position domain.

For per-voice telemetry (`volA`, `volB`, `volC`), `YM2149_DAC32` uses the normalized 32-level ~1.5 dB/step YM2149 curve (`ymout1c5bit / 65535`). For the audio signal itself, `YM2149Core` models the Atari ST motherboard's shorted three-voice output node feeding the shared 1 kΩ pull-down resistor (`R8`) and `2N3904` emitter follower (`Q1`). At module initialization, `YM2149_MIX32` precomputes a 32,768-entry `Float32Array` across all `(effA << 10) | (effB << 5) | effC` combinations from the conductance divider (`FOURTH2 = 1.19`, `WARP = 5/3`), scaled by `YM2149_FULL_SCALE = 3 * (0.42 / (1 + 0.22 * 3))` (`≈ 0.759`) to preserve the project's full-scale headroom calibration:

- Single max voice `(31, 0, 0)` outputs `5/9` of full scale;
- Two max voices `(31, 31, 0)` output `5/6` of full scale;
- Three max voices `(31, 31, 31)` output `1.0` of full scale (`0.759`);
- Loud channels naturally shift the common node and compress quieter channels as on ST hardware.

Immediately after `YM2149Core.clockCycle()` and before resampling, both `ym-exact` and `SndhRenderer` run the 2 MHz stream through `StfOutputRC`. Derived from the December 1986 Atari 1040STF schematic (`C10 = 0.1 µF` across the output node), it applies an asymmetric single-pole RC filter at chip rate:

- Rising edges (YM driving high, `R_eq ≈ 206.9 Ω`): **fc = 7,693.7 Hz**;
- Falling edges (`R8 = 1 kΩ` pulling low, `R_eq ≈ 759.1 Ω`): **fc = 2,096.6 Hz**.

Running `C10` at the 2 MHz domain keeps its transient slew behavior identical across 44.1, 48 and 96 kHz hosts. Both `YM2149_MIX32` and `StfOutputRC` represent published circuit/analytical models (`Hatari` / Savinkoff / Simoes) rather than oscilloscope measurements collected directly by this project.

## 6. Two-Stage Polyphase Resampling (`polyphase-resampler.js`)

The core and `StfOutputRC` produce one sample per master-clock YM cycle. Sending that stream directly to a 44.1/48/96 kHz audio device would alias its high-frequency content, so both exact paths use a two-stage, band-limited cascade:

```text
masterClock (default 2 MHz) ──► 4 × output rate ──► output rate
                                intermediate rate
```

Both stages are causal, odd-tap, linear-phase Kaiser-windowed-sinc polyphase filters. Each stage has 256 fractional phases plus an explicit endpoint and linearly interpolates adjacent kernels at runtime.

- Requested passband: 20 kHz, limited internally to `0.45 * stageOutputRate`.
- Design attenuation: 96 dB.
- First-stage maximum stopband: intermediate Nyquist.
- Final-stage stopband: output Nyquist.
- Ring buffers and coefficient tables: allocated during setup/reset (or when a YM file changes `masterClock`), not per output sample.
- Streaming output: independent of AudioWorklet block partitioning in the regression tests.

At 44.1 kHz, the `0.45 * rate` bound makes the effective per-stage passband limit 19.845 kHz. The archived 20 kHz response is still measured and reported separately rather than replaced by the requested design label.

### 6.1. Measured digital-filter properties (at 2 MHz input)

These figures describe the implemented software cascade, not an Atari analogue circuit:

| Output rate | Taps, stage 1 + 2 | Constant group delay | Worst 20 kHz passband response | Worst response at stopband start |
|---:|---:|---:|---:|---:|
| 44.1 kHz | 181 + 493 | 1.439558 ms | −0.010446 dB | −99.463 dB |
| 48 kHz | 163 + 297 | 0.811333 ms | −0.000101 dB | −102.999 dB |
| 96 kHz | 73 + 87 | 0.129979 ms | −0.000079 dB | −98.939 dB |

All 256 phases of both stages are checked for finite coefficients, normalized DC gain and impulse position. Streamed tests additionally cover passband gain, above-Nyquist rejection, declared group delay and block-size independence.

The delay is explicit and constant; it is not hidden or described as zero latency.

## 7. Output Filter, Fade & Mono Presentation (`dsp-utils.js`, `ym-exact.js`, `sndh-exact.js`)

After resampling, `AtariAnalogFilter` applies two linear one-pole stages:

1. a declared 15.9 kHz low-pass;
2. a declared 25 Hz AC-coupling high-pass (which also removes the DC offset from the unipolar YM node and asymmetric `StfOutputRC`).

Tests at 44.1, 48 and 96 kHz place both measured corner regions within 0.05 dB of −3 dB. The filter is resettable and linear in the tested sense: doubling its input doubles its output when starting from identical state.

A per-output-sample fade moves by 0.002 (`~10 ms`) toward 1 while playing and toward 0 while stopped. On pause (`STOP_TRACK`), both `ym-exact` and `sndh-exact` freeze their digital/machine state immediately while feeding `analogOut.process(0) * fadeVol` (`renderIdleSample()` in `SndhRenderer`) to prevent an instantaneous step click. The final mono sample is copied to both output channels; neither Exact worklet invents stereo panning for the three YM voices.

Visualizer telemetry is derived from actual registers and core state. `js/audio/chip-details.js` documents the packet that every core sends about 94 times per second. Besides registers, noise output and envelope level it carries, for each voice:

- the **peak** `YM2149_DAC32` amplitude since the last packet (the momentary value of a square wave is zero half of the time);
- 74 measured points for the mini oscilloscope, starting on a rising edge;
- the MFP timer effect on that voice with its timer rate and parameter. YM5/YM6 files name it in the register frame (`YM6Effects.describeEffects()`). SNDH drivers and VGM logs do not, so `YmWriteMeter` recognizes it by the writes to `R8`–`R10` and `R13`: writes from an auxiliary timer interrupt always count, others only above 500 per second. Up to four different levels mean SID-Voice, more mean samples.

`R14`/`R15` are shown as I/O ports for SNDH and VGM only. In YM5/YM6 files they hold timer counts.

The display shows a packet when its sound reaches the output device, not when it is computed (`js/visuals/audible-chip-state.js`).

## 8. Offline Measurement, Performance & Regression Evidence

### 8.1. Raw-chip measurement harness

`YMOfflineHarness` separates the digital core from browser audio. Setup accepts events such as:

```js
{ cycle: 40000, register: 13, value: 0x0A }
```

Events are stably sorted by cycle, all writes for a cycle are applied first (with `allowEnv255 = false` matching `.ym` dumps), and exactly one `YM2149Core.clockCycle()` follows. The harness exposes:

- one raw `Float32Array` value per YM cycle;
- preallocated register/divider/LFSR/envelope/volume traces;
- deterministic mono IEEE-float32 WAV export;
- CSV state-trace export.

The raw tap includes the implemented `YM2149_MIX32` nonlinear summing and 250 kHz up-counters, while bypassing `StfOutputRC`, resampling, `AtariAnalogFilter` and master DSP. Production YM6 effects are tested separately and injected in the worklet between effect timing and the core clock.

### 8.2. Hot-path structure

The production implementation preserves bounded zero-allocation audio loops:

- 128 KB `YM2149_MIX32` table precomputed once at module load;
- tone, noise and envelope periods cached on register writes;
- fixed 5-bit levels cached on volume writes;
- preallocated `voiceLevels` and `voiceForceGate` buffers;
- four-coefficient mono FIR loop unrolling without changing accumulation order;
- zero-allocation `M68000` `lastCycles`/`eaCycles` weights and in-place `SndhMachine.restart()` avoiding 4 MiB RAM reallocations on auto-loop.

Visualizer storage is preallocated.

### 8.3. Measured production behavior (historical pre-STF-calibration snapshot)

Prior to the STF calibration update (`YM2149_MIX32`, `YM2149_DAC32` correction, 250 kHz up-counters, `StfOutputRC`, `SID_VOICE`/`R7` fix, variable `masterClock`, live Shifter counter and weighted 68k cycles), sixty-second production renders of `WINGLEV1.YM`, `Turrican2_TheDesertRocks.YM` and `GOLDRUN.YM` were deterministic and finite in the supplied Linux sandbox at ~25–28% of rendered audio duration, and Chromium `AudioContext`/`AudioWorkletNode` checks passed at 44.1 and 48 kHz. Reproduction commands are in:

- `doc/specs/emulation/atari/ym-measurement-harness.md`
- `doc/specs/emulation/atari/ym-performance-browser.md`

### 8.4. What the hashes mean

The synthetic raw/trace/WAV hashes (`test/fixtures/ym-baseline.json`) and production-worklet hashes (`test/fixtures/ym-production-baseline.json`) are **self-generated regression anchors**. They detect unintended changes in deterministic software output. They are not captured hardware truth and must not be used to claim physical YM2149F or Atari ST agreement.

After the STF calibration changes documented above, baselines must be reviewed and re-pinned once the digital, streaming, transport and SNDH corpus audit tests pass.

### 8.5. Curated native-SNDH evidence

The Atari playlist contains **115 entries**: 81 games and 34 demoscene entries, backed by 100 physical YM files and 15 physical native SNDH files (with 265 total library entries). Prior to the weighted 68000 timing, `YM2149_MIX32`, `StfOutputRC` and Shifter updates, all **92 selected SNDH subtunes** completed init, 200 play calls and exit with finite, non-silent deterministic PCM output, and the newest 43 subtunes passed headless Chromium desktop/mobile UI verification (86/86 captures) alongside the 19-file ICE corpus checks.

These remain bounded software regression results and require re-verification via the test suite and `tools/sndh-corpus-audit.mjs` after the STF calibration update. They do not establish universal SNDH support, physical-hardware equivalence or underrun-free playback on every device. Exact source paths, IDs, byte sizes and hashes are recorded in `tracks/atari/SOURCES.md`.

## 9. Exact Versus the Artistic Atari Cores

The Atari registry contains five separate processors:

| Registry ID | Role in this architecture |
|---|---|
| `ym-exact` | The cycle-stepped YM register-dump (plus `YMT1`/`YMT2`) path documented here; never an SNDH machine-code player. |
| `ym-fantasy` | An artistic synthesis/staging engine with additional waveforms, filters and effects. |
| `ym-bladerunner` | An artistic cinematic stereo interpretation with modulation, filters and effects. |
| `ym-standard` | A lighter host-rate digital approximation with a separate Digidrum path. |
| `sndh-exact` | Bounded original 68000 SNDH replay through the minimal ST bus/MFP and the shared YM2149 + STF analog chain. |

Features of the artistic processors—additional oscillators, stereo detuning, random-noise processing, synthesizer filters, delays or sidechain behavior—must not be attributed to `ym-exact`, `sndh-exact` or a physical YM2149F. Keeping these engines separate allows creative DSP to evolve without silently changing either hardware-oriented baseline.

## 10. Evidence Boundary & Implementation Map

The current code implements deterministic execution of the documented parsers, 250/125 kHz up-counting digital state machines, YM6 timing rules, nonlinear `32×32×32` ST node mixing, asymmetric `C10` RC shaping, bounded instruction-weighted 68000 replay, resampling and output filters. It does **not** complete:

- controlled listening tests or per-unit oscilloscope captures comparing this implementation against physical Atari 1040STF hardware;
- cycle-accurate 68000 prefetch/bus-waitstate execution, a complete MFP or a complete Atari ST chipset;
- universal SNDH compatibility, every historical header variant, legacy `Ice!` unpacking or unsupported STE/DMA/Falcon/other hardware declarations;
- exact PAL/NTSC motherboard crystal drift (`32.084988 MHz`) in the SNDH bus (`ATARI_CPU_CLOCK` remains nominal `8 MHz` unless supplied via YM5/YM6 `masterClock`);
- post-STF-calibration re-pinning of `ym-baseline.json` / `ym-production-baseline.json` and re-execution of the full test and SNDH corpus audit suites;
- universal claims for every YM encoder, malformed dump or undocumented effect convention.

### Primary implementation files

| Area | Source |
|---|---|
| YM container parsing (`YM2!`..`YM6!`, `YMT1`/`YMT2`) | `js/parsers/ym-parser.js` |
| SNDH v2.2 header parsing, bounded ICE! 2.4 depacking and controlled format rejection | `js/parsers/sndh-parser.js` |
| SNDH transport metadata and YM/SNDH core selection | `js/audio/sndh-track.js` |
| Browser transport messages | `js/app.js` |
| Production YM Exact worklet | `js/worklets/atari/ym-exact.js` |
| Production native SNDH worklet | `js/worklets/atari/sndh-exact.js` |
| YMT1/YMT2 tracker sample mixer | `js/worklets/lib/ymt-player.js` |
| Instruction-weighted 68000 implementation | `js/worklets/lib/m68k.js` |
| Bounded 24-bit ST bus, Shifter counter and YM/video/VBL routing | `js/worklets/lib/atari-st-bus.js` |
| MFP 68901 timer and interrupt model | `js/worklets/lib/mfp68901.js` |
| SNDH machine limits, replay routing and renderer | `js/worklets/lib/sndh-replay.js` |
| Digital YM state machines shared by both exact paths | `js/worklets/lib/ym2149-core.js` |
| YM6 effects and timer phase | `js/worklets/lib/ym6-effects.js` |
| DAC table, 32³ ST node mixer, `StfOutputRC` and `AtariAnalogFilter` | `js/worklets/lib/dsp-utils.js` |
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

The result is two intentionally bounded Atari paths rather than a purported full-machine emulator: register dumps remain register dumps, selected native SNDH drivers execute under explicit memory/instruction/hardware limits, and both feed the same deterministic 2 MHz (or declared `masterClock`) YM state evolution, nonlinear 32³ ST node mixing, asymmetric STF `C10` stage and measured band-limited host-rate audio chain.
```