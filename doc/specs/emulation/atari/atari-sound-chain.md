# The Atari ST Sound Chain

```
YM2–YM6 ──► register sets + MFP timers ─┐
VGM/VGZ ──► recorded writes ────────────┼─► write queue ─► YM2149 ─► core ─► master stage
SNDH ─────► 68000 + MFP + bus ──────────┘
YMT1/2 ───► sample voices ────────────────────────────────► core ↗
```

Every format ends as writes to the registers of one chip, each with the chip clock at which it arrives. All three cores share everything up to there (`js/worklets/lib/atari-processor.js`: messages, fades, seeking, telemetry, display). A core only supplies the sound, and every core plays every format.

| Core | What it computes | Load¹ | Before¹ |
| :--- | :--- | ---: | ---: |
| `ym-exact` | chip and output circuit of a 1040 STF | 2 % | YM 22 %, VGM 14 %, SNDH 30 % |
| `ym-fantasy` | the same chip in a studio, each voice on its own channel | 4 % | 3 % |
| `ym-bladerunner` | analog synthesizers that follow the registers | 6 % | 4 % |

¹ `node tools/core-load.mjs --seconds 15`, one core of a 2.6 GHz Xeon, 48 kHz, both versions directly one after the other, *Xenon* (YM). SNDH tunes that compute samples on the 68000 need more: *Turrican (digital)* 9 to 12 %.

The former light core `ym-standard` is gone. It needed less than 1 % but played neither SID voices nor the buzzer timers; at 2 % the exact core now does its job.

## Clocks (`atari-timing.js`)

| Clock | Value | From |
| :--- | ---: | :--- |
| 68000 | 8,021,247 Hz | 32.084988 MHz / 4 |
| YM2149 | 2,005,311.75 Hz | 32.084988 MHz / 16 |
| MFP timers | 2,457,600 Hz | own crystal |
| PAL picture | 313 × 512 CPU clocks | 50.05 Hz |
| NTSC picture | 263 × 512 CPU clocks | 60.04 Hz |

Music files write "2,000,000 Hz, 50 Hz" and mean this machine, so they get the real values: 5 cents higher and 0.1 % faster than before. Files with another clock (Spectrum, CPC) keep theirs.

## YM2149 (`ym2149.js`, `ym-levels.js`)

Nothing inside the chip changes more often than every eight clocks, so the chip is computed in steps of eight clocks, 250,664 per second. A write may fall into the middle of a step; the step is then split at that clock.

- Tone: three 12-bit dividers that count up. A shorter period takes effect within the running half wave. Period 0 counts as 1.
- Noise: 17-bit shift register, `s(n+17) = s(n) ⊕ s(n+3)`, clocked at half the tone rate.
- Envelope: 32 steps, sixteen shapes, restarted by every write to R13.
- Levels: 16 volumes measured with an oscilloscope on a Mega ST 2 and published in the disk magazine *Alive 9*. The envelope's steps in between are their geometric means.

## The output of the ST (`st-output.js`)

The three outputs meet at one resistor. Each voice pulls the node up through its own resistance, so loud voices squeeze each other: one loud voice reaches 52 %, two 81 %, three 100 %. One number, the open-circuit voltage, was fitted so that the sums follow a published measurement of all 816 volume combinations (0.3 dB on average, 0.5 dB at most).

The capacitor C10 (0.1 µF) sits at the same node:

| Edge | Charged or discharged through | Corner |
| :--- | :--- | ---: |
| falling | R8 ∥ R9 ∥ R10 ∥ input of Q1 = 759 Ω | 2.1 kHz |
| rising, one loud voice | the same in parallel with the voice | 2.9 kHz |
| rising, three loud voices | the same in parallel with three voices | 4.5 kHz |

These corners follow from the same resistances that explain the levels. An often quoted estimate of 7.7 kHz for rising edges does not fit them: a voice that strong would reach 73 % of the supply alone. The old 15.9 kHz low-pass had no source and is gone.

After that only a high-pass at 16 Hz (coupling capacitors, an assumption) and a soft limit above 95 % of full scale follow. The result is resampled without aliasing (`polyphase-resampler.js`, then `half-band.js`).

## Players

### YM files (`ym-file-player.js`)

Each register set is written once per picture. The effects are what the replay code on the ST did with an MFP timer, written to the chip at the timer's times:

- **SID voice:** volume and silence in turn. The timer runs on when volume or pitch change; a new period counts from the next interrupt.
- **Digidrum:** tone and noise of the voice off, then for each sample the volume whose voltage comes closest. Silence (128) is volume 13. Files that already contain volumes are taken as they are.
- **Sinus SID, sync buzzer:** eight volumes of a sine; R13 rewritten at the timer's rate.

YM5 and YM6 name effects differently, `readEffect()` knows both. Seeking starts 1.5 s earlier, silently, and restores the last envelope.

### VGM (`vgm-player.js`)

Writes at their recorded times, in 1/44,100 s. Seeking reads from the beginning to the target and hands over the last value of each register.

### SNDH (`sndh-player.js`, `sndh-machine.js`, `atari-st-bus.js`, `mfp68901.js`, `m68k.js`)

The original 68000 program runs on a small ST: CPU, 4 MB RAM, MFP, video address counter and the port of the YM2149.

- Instructions take the handbook's time, rounded up to four clocks, plus four clocks for each access to the MFP and for each instruction that touches the sound chip. Multiplications and divisions take as long as their operands demand.
- While the program waits, time jumps to the next interrupt.
- The host calls the music from the timer named in the header. 50 Hz comes out exactly because the MFP runs at a multiple and the host passes on every second, third or fourth interrupt.
- All other timers, vectors and interrupt modes stay as the program's init routine left them. Empty vectors lead to an empty routine.

The program is foreign code, so it has limits: 3 MB file size, 20 million instructions for init, 250,000 for each call of the music, 2 million for exit, and controlled errors for everything the small ST does not have (STE sound, DMA, blitter, 68020, DSP, unknown TOS calls). *Captain Blood* declares an STE but does not use it; exactly this file is let through. SNDH tunes cannot be searched, because their state is that of a running program.

### YMT (`ymt-player.js`)

Tracker rows with up to four voices and 8-bit samples, interpolated linearly. The chip rests.

## Chiptunes Fantasy

- **One channel per voice:** no common resistor, no C10. A stands left, B in the middle, C right.
- **Treble stays open:** only a gentle low-pass at 9 kHz takes the edge off the square waves.
- **Digidrums with all eight bits:** the sample itself is played, at the timer's rate, smoothed at 5.2 kHz.
- **Samples spread over several voices** are still mixed as on the ST. They were computed for that curve.
- **Studio bus** (`studio-bus.js`) as on C64 and Amiga: mono below 170 Hz, +2 dB at 95 Hz, a small room, a soft limit.

## Blade Runner

`VoiceReader` turns registers into what a musician would do: tone period to pitch, repeating envelopes to a sawtooth or triangle at their own pitch, SID voices to a held note, a rising volume or a new pitch after a long note to a new attack. The synthesizers (`analog-synth.js`) and the space (`film-space.js`: ensemble, tape echo, hall) are those of the C64. The chip stays audible underneath at 45 %, samples at 80 %.

## Limits

- The reference is another emulator, not a recording of an ST. See [measurement](atari-measurement-tools.md).
- The levels come from one Mega ST 2. Other chips may differ.
- The output is that of an STF. An STE sounds brighter.
- After power-on the phase between the three tones is undefined on real hardware; here they start together.
- If a program changes the prescaler of a running timer, the length of the current period is undefined in the data sheet. Here the counter runs on.
