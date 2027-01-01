# SID Digital Model (6581 and 8580)

Since `v1.8.9` every C64 core uses the same digital model: `js/worklets/lib/sid-digital.js` (registers, oscillators, noise, waveform selector), `sid-envelope.js` (envelopes) and `sid-combined.js` (combined waveforms). The chip type comes from the PSID header: flag 2 selects the 8580, everything else the 6581. Nine of the 82 tunes that ship with the app were written for the 8580; before `v1.8.9` they played on a 6581.

## Evidence

The behaviour was measured at `OSC3` and `ENV3` of libresidfp `b01667d1756def8b54723f66346ba84f7a813006`, used as a finished program through its public API. No source code or table of the reference is contained in this project. Agreement with the reference is agreement with another emulator, not proof for a particular chip.

`test/sid-reference.test.mjs` plays twenty register programs and compares `OSC3` or `ENV3` **in every cycle**. All of them match without exception: combined waveforms, ring modulation, sync and noise on both chips, a held TEST bit, a missing waveform, and four envelope programs with random gate, AD and SR writes. The programs are in `tools/reference/sid-cases.mjs`, the measuring program in `tools/reference/sid-reference.cpp`.

## Oscillators and waveforms

| Detail | Behaviour |
| :--- | :--- |
| Power-on | Accumulators `$555555`, noise register `$7FFFFE` |
| Pulse | High from `PW` upwards; the comparator sees the accumulator of the previous cycle |
| Ring modulation | Own MSB XOR **NOT** neighbour MSB; no effect together with sawtooth |
| Hard sync | Takes effect after the current cycle; lost if the source is reset in the same cycle |
| Triangle, sawtooth on the 8580 | Leave the chip one cycle later |
| Noise clock | Shifts two cycles after accumulator bit 19 rises, whatever waveform is selected |
| TEST | Clears the accumulator at once. The noise register keeps its value for 50,000 cycles (6581) or 986,000 (8580) and then fills with ones step by step. Releasing TEST shifts once; bit 0 becomes NOT bit 17 |
| No waveform | The DAC input keeps its last value for 54,000 cycles (6581) or 800,000 (8580), then fades bit by bit |
| Noise with other waveforms | Output zeros are written back; the register runs empty |

**Combined waveforms** are measured curves, one period each, stored as runs of equal values. They are far quieter than a logical AND. On the 6581 a combination that contains sawtooth also pulls down the accumulator MSB, so such a voice plays an octave higher.

## Envelope

A 15-bit counter with 32,767 states runs all the time. It is reset only when it hits the current period exactly. If the period becomes shorter than the counter, the counter has to go all the way round first: the well-known ADSR delay bug.

Delays, in cycles:

| Event | Delay |
| :--- | :--- |
| Gate on, gate off during attack | 2 |
| Gate off during decay or sustain | 1 |
| New AD or SR times | 2 |
| New sustain level | 1 |
| Counter hit to envelope step | 2, or 3 if the exponential divider is above one |

Three details that older versions did not have and that tunes depend on:

1. In the first cycle of the attack the counter is still compared with the **decay** period.
2. The exponential divider changes whenever the envelope passes 255, 93, 54, 26, 14, 6 or 0, in both directions.
3. A gate that opens and closes before the attack has made its first step unlocks the envelope at zero. In release it then counts from 0 to **255** and fades from there.

The third point is audible. Galway's wood block in the high score tune of *Wizball* almost always misses its attack and still sounds on a real C64. Up to `v1.8.8` the flip was missing, the notes stayed silent, and a profile for this one tune stopped the CPU for 47 cycles to get them back. The profile is gone: 68 of 70 notes sound without it, 66 of 70 in libsidplayfp.

`advanceSidEnvelope()` runs the same state machine in large steps for the light engine. It leaves out the delays of one to three cycles.

## Limits

- The combined waveforms of real chips differ from one chip to the next. The curves here belong to the "average" setting of the reference.
- Noise together with pulse is simplified: the register empties in the first few cycles. No tune in the library uses it.
