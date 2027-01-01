# 💾 TECHNICAL DEEP-DIVE: THE C64 MOS 6581 / CSG 8580 SID EMULATION ENGINE (v1.8.9)
> **"Von Nerds für Nerds" — Cycle-Exact 1MHz Lockstep, NMOS Silicon Physics & Zero-Allocation DSP**

This document provides a bare-metal engineering breakdown of the Commodore 64 sound emulation architecture in **Chiptunes Fantasy (v1.8.9)**. Rather than relying on frame-based approximations or pre-baked wavetables, our engine executes genuine 6502/6510 machine code in **1:1 cycle-exact lockstep** at the PAL master clock frequency (**985,248 Hz**) inside an asynchronous, zero-allocation Web Audio `AudioWorkletProcessor`.

---

## 1. High-Level Signal & Execution Pipeline

This is the signal path of `sid-exact`. The other three cores share CPU, CIAs, VIC-II timing and driver (`c64-machine.js`) but compute the sound in larger steps; see `sid-cores.md`.

Every single PAL clock cycle ($\approx 1.015\ \mu\text{s}$), the system advances the CPU, dual CIA 6526 timers, VIC-II raster line counters, and the MOS 6581 sound chip in lockstep before folding the 1MHz analog stream down to the host sample rate (48 kHz):

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                        1 MHz PAL LOCKSTEP DOMAIN (985,248 Hz)                │
│                                                                              │
│  ┌─────────────────────┐   Sub-Cycle Bus   ┌──────────────────────────────┐  │
│  │  MOS 6510 CPU Core  │ ───(4th Cycle /──►│   MOS 6581 / 8580 SID Core   │  │
│  │  + Phantom KERNAL   │    RMW Dummy)     │  - 3 Oscillators, Noise LFSR │  │
│  │  + Re-Entrant $FFD0 │                   │  - 15-Bit ADSR, Cycle-Exact  │  │
│  └──────────┬──────────┘                   │  - Measured Combined Waves   │  │
│             ▲                              │  - NMOS Filter, Mixer, VCA   │  │
│             │ IRQ / NMI / RDY              │  - Output Stage of the Board │  │
│  ┌──────────┴──────────┐                   └──────────────┬───────────────┘  │
│  │  VIC-II + 2x CIA    │                                  │ 985.248 kHz      │
│  │  + PlaySID DMA Trap │                                  ▼                  │
│  └─────────────────────┘                   ┌──────────────────────────────┐  │
│                                            │  Mean of Two Cycles          │  │
│                                            └──────────────┬───────────────┘  │
└───────────────────────────────────────────────────────────┼──────────────────┘
                                                            │
┌───────────────────────────────────────────────────────────┼──────────────────┐
│                        48 kHz HOST AUDIO DOMAIN           ▼                  │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │ Two-Stage Kaiser-Sinc Resampler (20kHz Passband, 96dB Design)          │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. MOS 6510 CPU, Bus Timing & Interrupt Architecture (`cpu6502.js`)

Sample-heavy C64 soundtracks (Martin Galway, Chris Hülsbeck, Jeroen Tel, Tim Follin) abuse the 6510 CPU, CIA timers, and VIC-II raster interrupts at the sub-instruction level. A simple instruction-level emulator fails on these tracks.

### 2.1. Sub-Cycle Write Pipelining & 6510 RMW Dummy-Writes
On real 6502/6510 silicon, an instruction like `STA $D418` takes 4 clock cycles, but the actual hardware bus write occurs **exclusively on the final 4th cycle**.
* **Deferred Final-Cycle Commit:** Store instructions (`STA`, `STX`, `STY`) stage their target address and value during instruction decoding and commit the physical write to the SID/CIA/VIC registers strictly when `cpuCyclesRemaining === 0`. This eliminates sub-instruction sample jitter on tight Galway digi loops.
* **Penultimate-Cycle RMW Dummy-Writes:** On an NMOS 6510, Read-Modify-Write instructions (`ASL`, `LSR`, `ROL`, `ROR`, `INC`, `DEC`, plus illegal opcodes `SLO`, `RLA`, `SRE`, `RRA`, `DCP`, `ISB`) perform **two consecutive bus writes**:
  1. At `cpuCyclesRemaining === 1` (penultimate cycle), the CPU writes the **unmodified original byte** back to the hardware bus (`commitDummyWrite()`).
  2. At `cpuCyclesRemaining === 0` (final cycle), the CPU writes the **modified byte** (`commitPendingWrite()`).
  * *Why it matters:* Dozens of C64 routines acknowledge VIC-II raster interrupts via `ASL $D019` or `INC $D019`, relying on the dummy write to clear the IRQ flag, or trigger 1-cycle SID register glitches via RMW opcodes.

### 2.2. Re-Entrant 50Hz Play-IRQ Dispatcher (`$FFD0–$FFDD`) — The *Arkanoid* Fix
In Martin Galway's *Arkanoid*, the drum synthesizer does not use NMI interrupts; instead, inside the `play` routine, it clears the Interrupt Disable flag (`CLI`) and enters a **procedural foreground synthesis loop** (`SBC #$01 / BNE ... ADC #$65 / AND #$0F / STA $D418`) that runs across **multiple 50Hz frames** (up to 60,000 cycles).
* If the emulator waits for `PC` to return to the idle loop (`$FFE0`) before firing the next 50Hz `play` call, all music frames during a drum hit are dropped and the melody freezes.
* **Our Solution:** We inject a hardware-accurate **14-byte Re-Entrant Play-IRQ Wrapper** at `$FFD0–$FFDD` alongside a `CLI` idle stub at `$FFE0`:
  ```assembly
  ; === $FFD0: Re-Entrant Play-IRQ Wrapper ===
  $FFD0: PHA            ; $48 - Save Accumulator
  $FFD1: TXA            ; $8A
  $FFD2: PHA            ; $48 - Save X Register
  $FFD3: TYA            ; $98
  $FFD4: PHA            ; $48 - Save Y Register
  $FFD5: JSR playAddr   ; $20 <lo> <hi> - Execute 50Hz Voice Update
  $FFD8: PLA            ; $68
  $FFD9: TAY            ; $A8 - Restore Y Register
  $FFDA: PLA            ; $68
  $FFDB: TAX            ; $AA - Restore X Register
  $FFDC: PLA            ; $68 - Restore Accumulator
  $FFDD: RTI            ; $40 - Restore Status Flags (P) & resume Digi Loop PC!

  ; === $FFE0: Idle Loop Stub ===
  $FFE0: CLI            ; $58 - Clear Interrupt Disable after SEI Play frame
  $FFE1: JMP $FFE0      ; $4C $E0 $FF
  ```
* When a 50Hz frame tick (`playPending`) arrives while the CPU is spinning inside Galway's foreground drum loop with interrupts enabled (`I == 0`), the CPU pushes `PC` and `P`, sets `I = 1` (`SEI`), and vectors to `$FFD0`. The 3 SID voices are updated for the new 50Hz frame, and `RTI` returns the CPU **to the exact cycle and register state** of the ongoing drum synthesis loop.

### 2.3. Phase 4 Interrupt Polling & Final-Cycle ICR Reads
All C64 cores share the CPU scheduler primitives (used by `c64-machine.js`) `beginInstruction()`, `pollInterrupts()`, `canAdvanceCycle()` and `advanceCycle()`:
* **Penultimate-cycle polling:** Longer instructions poll IRQ/NMI at `cyclesRemaining === 2`; a new IRQ after that poll waits through the following instruction. `beginInstruction()` also pre-polls so two-cycle CLI/SEI retain their delayed mask behavior.
* **CLI/SEI pipeline:** CLI delays recognition through one following instruction, while SEI does not cancel an IRQ already accepted with I clear.
* **Targeted final ICR read:** `LDA $DC0D` samples the ICR value, acknowledges it and updates A/N/Z on the final read cycle. This prevents a newly raised timer flag from being skipped by an early instruction-level read. It is not a general conversion of all ALU/RMW reads to a complete bus-cycle model.
* **Bounded scope:** Branch-specific interrupt quirks and every interrupt stack cycle are not newly modeled. The Phase 4 tests establish deterministic behavior and bounded agreement with an external implementation, not complete physical-hardware equivalence.

### 2.4. VIC-II Badline DMA Stalling (`RDY` Line)
Whenever display output is enabled (`$D011` Bit 4) on raster lines `$30` through `$F7` and `(rasterCounter & 7) === ($D011 & 7)`, the VIC-II asserts a **Badline**, pulling the 6510 `RDY` line low for 40 cycles (`rasterCycles 12..51`). Timers and SID oscillators continue to run. Phase 4 distinguishes CPU read cycles from staged writes: store read cycles stall, while a final store write and NMOS RMW dummy/final writes still proceed. Coverage is limited to these existing staged paths rather than claiming a new universal RDY/bus model.

### 2.5. Dual MOS 6526 Timer Pipeline & Interrupt Output Latching
* **Start, force-load and reload pipeline:** Both CIA-1 (`$DC00`) and CIA-2 (`$DD00`) model Timer A/B start delay, pending FORCE LOAD and the skipped decrement after reload. The former `Math.max(2, latch)` clamp is removed, so short latches are no longer artificially extended.
* **Timer modes:** Underflow sets ICR, reloads and emits the Timer A pulse; one-shot clears START. Cascaded Timer B exposes zero for one input interval before reload, while Phi2 mode uses its distinct underflow boundary. BCD Time-Of-Day read latches remain supported.
* **One-clock delayed interrupt output:** Newly enabled ICR conditions activate the CIA interrupt output after one clock. Once active, IMR clearing cannot clear the CIA1 IRQ flip-flop or CIA2 NMI line state; committed ICR reads acknowledge them. CIA2 NMI remains latched until acknowledgement and can trigger again afterwards.

### 2.6. PlaySID Extended Register Trap (`$D41D–$D47F`) — The *Giana Sisters* Engine
Vintage Amiga PlaySID rips (such as Chris Hülsbeck's *The Great Giana Sisters*) offload 4-bit digidrums to extended virtual DMA registers:
* **Mirror-Safe Address Decoding:** Intercepts strictly addresses where `(addr & 0x1F) >= 0x1D`, allowing mirrored SID writes in `$D420–$D438` to pass unhindered to the SID core.
* **3.6× Amiga-Paula Clock Auto-Conversion:** Detects Amiga Paula 3.55 MHz periods ($\ge 280$) written to `$D45D/$D45E` and scales them to C64 PAL cycles via $\text{Period}_{\text{C64}} = \text{round}\left(\text{Period}_{\text{Paula}} \times \frac{985248}{3546895}\right)$ (e.g. $907 \to 252\text{ cycles} \approx 3.91\text{ kHz}$).
* **Nibble Endianness, Loops & Volume Restore:** Supports packed 4-bit streaming (`$D45F == 0`), transposed byte-stepping (`$D45F > 0`), configurable nibble order (`$D47D`: Big-Endian vs. Little-Endian), sample looping (`$D43F`, `$D47E/$D47F`), and automatically restores the tracker's last written `$D418` master volume and filter flags (`cpuLastD418`) the instant a one-shot sample finishes.

Phase 4 timing provenance, the pinned 513-byte CIA corpus, external long-latch observations and separate self-generated regression periods are documented in `sid-cpu-cia-timing.md`. The libsidplayfp comparison uses only public API instruction traces and a SIDLite register sink; it provides no analog evidence and is not a real-chip capture.

---

## 3. Digital Part: Oscillators, Waveforms & ADSR (`sid-digital.js`, `sid-envelope.js`, `sid-combined.js`)

Both chips, 6581 and 8580, cycle by cycle. `OSC3` and `ENV3` match the reference in every cycle of every test program.

* **Oscillators:** three 24-bit accumulators, hard sync after the cycle, ring modulation with the inverted MSB of the neighbour, a pulse comparator that lags by one cycle, a noise register that shifts two cycles after bit 19.
* **Combined waveforms:** measured curves for `$30`, `$50`, `$60` and `$70` on both chips, far quieter than a logical AND. On the 6581 a sawtooth in the mix pulls the top accumulator bit down and the voice jumps an octave up.
* **Envelope:** a free-running counter with 32,767 states, compared for equality, never reset by the gate. The ADSR delay bug, the single cycle of decay period at the start of an attack and the flip from 0 to 255 after an aborted attack all follow from that. The last one is Galway's wood block in *Wizball*.

Details and delays: `sid-digital-model.md`.

---

## 4. Analogue Part: DACs, Filter, Mixer, Volume (`sid-analog.js`)

There is no `tanh` in this model. It solves the NMOS circuit in volts: triode transistors as resistors, amplifier stages with a gain of about six, integrators whose resistance follows the signal. Loud voices therefore open the 6581 filter and squeeze each other, `$D418` digis are loud on the 6581 and faint on the 8580, and the unterminated DAC ladders step back at the large carries.

Fitted against a reference emulator and compared over all 82 tunes: 33.8 dB on average, 20.7 dB at worst. Circuit, fit and limits: `sid-analog-model.md`.

---

## 5. Polyphase Decimation & C64 Mainboard Output Stage

### 5.1. 256-Phase Kaiser-Sinc Resampler (`sid-resampler.js`)
Downsampling from $985,248\text{ Hz}$ to $48,000\text{ Hz}$ involves a non-integer ratio ($20.526\text{ cycles/sample}$). `SidResampler` does this for `sid-exact`, which feeds it the mean of two cycles (492,624 Hz); the other cores compute at a multiple of the host rate and only need short half-band filters (`half-band.js`).
* A causal, odd-length **Kaiser-windowed sinc** is designed for the actual host rate. The bank contains 256 fractional phases plus an explicit interpolation endpoint; adjacent phases are interpolated per output sample.
* Since `v1.7.8` the conversion runs in **two stages** through four times the host rate, like the Atari cores (`TwoStagePolyphaseResampler`). The steep filter then only works on the slow intermediate stream. A single stage needed 1511 taps per output sample at 48 kHz and 2741 at 44.1 kHz, more than half of the computing time at 44.1 kHz.
* With the full chip rate as input the stages use 81 and 297 taps at 48 kHz, stay within $0.0001\text{ dB}$ at 20 kHz in the worst un-interpolated branch, and measure at least $102.9\text{ dB}$ attenuation at the 24 kHz stopband start. At 44.1 kHz they use 91 and 493 taps and measure at least $99.4\text{ dB}$ at 22.05 kHz.
* The linear-phase group delay is explicit: approximately $0.811\text{ ms}$ at 48 kHz, $1.440\text{ ms}$ at 44.1 kHz and $0.786\text{ ms}$ at 96 kHz. Impulse tests verify the runtime alignment.
* Ring storage and coefficient tables are allocated only during setup. Mono and stereo convolution allocate nothing in the audio hot path; stereo shares each interpolated coefficient across both channels.

### 5.2. Output Stage of the Board

The output transistor with its capacitor (low-pass at about 16 kHz) and the coupling capacitor (high-pass at about 1.2 Hz) belong to the analogue model and run at the chip clock. Before the first note both are charged, otherwise every tune would start with a thump.

Reproduce coefficient and timing measurements with `node tools/sid-resampler-measure.mjs` and streaming tests with `node --expose-gc --test test/sid-resampler.test.mjs`.

---

## 6. The Other Cores

Chiptunes Fantasy (studio stereo), Blade Runner (analogue synthesizers) and Simple (light) are described in `sid-cores.md`.
