# SID Analogue Model (6581 and 8580)

`js/worklets/lib/sid-analog.js` computes what happens after the digital part: DACs, filter, mixer, volume and the output stage of the computer. Its values are in `sid-analog-parameters.js`.

## Circuit

The SID has no linear resistors and no ideal amplifiers. Every resistor is an NMOS transistor in its triode region, every amplifier a simple inverting NMOS stage with a gain of about six. The current through such a transistor is

```text
I = K · ((VG − V1)² − (VG − V2)²)
```

so the output of a stage depends only on a sum of squares. The model works in volts and uses this three times:

1. **Stages as tables.** For every number of inputs, every resonance and every volume, the output voltage is solved once at start-up as a function of that sum. This covers the summer, the resonance stage, the mixer and the volume stage. Saturation and the way loud voices squeeze each other come from the circuit, not from an added `tanh`.
2. **Integrators.** The current of the filter resistor charges a capacitor between input and output of a stage, once per cycle. On the 6581 the resistor is a transistor whose gate follows the cutoff DAC and the input signal, in parallel with a narrow one that always conducts. It is described from cut-off to strong inversion. On the 8580 it is a switched row of fixed resistors.
3. **DACs.** The ladders of the 6581 have a ratio of 2.2 and no termination resistor, so the voltage steps **back** at the large carries. The 8580 is linear.

The output stage is a low-pass at about 16 kHz and a coupling capacitor at about 1.2 Hz.

What follows from this without any special case:

- A loud voice opens the 6581 filter. At `FC=300` a full-scale sawtooth has 15 dB more at its 20th harmonic than the linear filter predicts.
- `$D418` digis are loud on the 6581 (a step from 0 to 15 is 35 % of full scale) and nearly silent on the 8580 (6 %).
- Resonance gets softer with level.

## Fit

43 values of the 6581 and 33 of the 8580 were fitted with Levenberg-Marquardt against the output of libresidfp `b01667d1756def8b54723f66346ba84f7a813006`, cycle by cycle: random register programs and, for the 6581, 2-second cuts from four tunes. They are effective values of this simplified model, not measurements of a chip and not numbers from the reference.

Error against the reference, both fed with the same register log, 15 Hz to 25 kHz:

| | Mean over 82 tunes | Median | Worst tune |
| :--- | ---: | ---: | ---: |
| `v1.8.9`, no level adjustment | 31.8 dB | | |
| `v1.8.9`, level adjusted | 33.8 dB | 34.8 dB | 20.7 dB (*Katakis*) |
| `v1.8.8`, level adjusted | 8.3 dB | 8.9 dB | 0 dB |

30 dB means that the deviation has about 3 % of the amplitude of the sound. The `v1.8.8` values are partly unfair, because a different phase counts as an error even where nobody would hear it.

`test/sid-reference.test.mjs` checks eight register programs, four per chip: 27 to 44 dB. The limit is 26 dB.

## Small-signal view

`linearFilter(model, cutoff, resonance)` returns frequency, damping and tap levels at the operating point. Living Silicon shows its frequency.

| `FC` | 0 | 256 | 512 | 768 | 1024 | 1536 | 2047 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6581 | 238 Hz | 311 Hz | 2.1 kHz | 6.4 kHz | 9.3 kHz | 17.4 kHz | 26 kHz |
| 8580 | 0 Hz | 1.8 kHz | 3.6 kHz | 5.3 kHz | 7.1 kHz | 10.7 kHz | 14.3 kHz |

## Large steps

`sid-fast-filter.js` solves the same equations with steps of about ten cycles. In every step they are linearised at the present voltages and integrated with the trapezoidal rule (a Rosenbrock method), which stays stable even when the cutoff is near the sample rate. The light core, the studio core and Blade Runner use it. In the eight register programs of the test the octave bands from 60 Hz to 16 kHz differ from the cycle-exact chip by at most 0.6 dB.

## Temperature

The temperature control scales the filter current with the power −3/2 of the absolute temperature, the textbook law for the mobility of warm silicon. 55 °C is neutral. This is not measured on a chip.

## Limits

- Real 6581 chips differ widely, above all in their filters. This model has one filter curve, the default of the reference.
- The model was fitted to an emulator. Where the reference is wrong, this model is wrong too.
- Gain and offset of the two input groups of the resonance stage are effective values; they have no one-to-one counterpart in the schematic.
