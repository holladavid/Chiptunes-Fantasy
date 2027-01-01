# The Four C64 Cores

All cores run the tune on the same machine (`js/worklets/lib/c64-machine.js`: 6510, both CIAs, VIC-II raster and bad lines, PSID and RSID driver) inside the same frame (`c64-processor.js`: messages, fades, telemetry, display). They differ only in the chip behind it.

| Core | Chip | Steps per second | Load¹ | Before¹ |
| :--- | :--- | ---: | ---: | ---: |
| `sid-exact` | `SIDChip`, every cycle | 985,248 | 28 % | 22 % |
| `sid-fantasy` | `SidStudio`, stereo | 192,000 | 16 % | 36 % |
| `sid-bladerunner` | `SidLight` plus analogue synthesizers | 96,000 | 11 % | 35 % |
| `sid-simple` | `SidLight` | 96,000 | 7 % | new |

¹ `node tools/core-load.mjs --seconds 15`, one core of a 2.6 GHz Xeon, 48 kHz, both versions on the same machine within an hour.

## Exact

The whole SID, cycle by cycle, 6581 or 8580 as the file header says. Two cycles are averaged and go to the two-stage Kaiser-Sinc resampler. After the output stage of the computer nothing is added except a soft limit above 95 % of full scale. The chip is deterministic: the random filter offset of earlier versions is gone.

## Simple

`SidLight` does not compute cycles but sections. Between two register writes all waveforms are known, so their mean over a section is a difference of two areas. That suppresses aliasing and ties the work to the sample rate. Envelopes (with the ADSR delay bug), noise, sync, ring modulation, combined waveforms, DAC curves, mixer and volume stages are those of the exact chip; the filter is the version for large steps. The 6510 still runs every cycle.

Two details keep high notes and digis clean. A sample usually ends in the middle of a cycle; the missing part is taken from the momentary voltage, otherwise the sampling time would wobble by one cycle (false tones at 962 Hz sawtooth in Fantasy: -45 dB without, -56 dB with). And a voice without a waveform holds the momentary DAC voltage, not the mean of the last section: digis like those in *Fanta in Space* consist of nothing else.

Octave bands stay within 1 dB of `sid-exact` up to 8 kHz and within 1.5 dB up to 14 kHz (`test/sid-reference.test.mjs`, `test/sid-cores.test.mjs`).

## Chiptunes Fantasy

`SidStudio` is the light engine at four times the sample rate with a place for every voice: voice 1 a little left, voice 2 a little right, voice 3 in the middle, with one filter per side. A single voice at the filter is placed behind it, because the sound of the filter depends on the level. Then:

- no output low-pass: +3 dB at 12 to 16 kHz compared with the computer,
- mono below 170 Hz, +2 dB at 95 Hz,
- a small room (`space-reverb.js`, 0.9 s) at 17 %,
- volume digis smoothed at 9 kHz, and on the 8580 the well-known "digiboost": a voltage at `EXT IN` that makes them audible,
- a soft limit that begins at 80 % of full scale, so that loud drums get round tops instead of hard edges.

The sum of both sides stays within 2.5 dB of `sid-exact` between 250 Hz and 4 kHz.

## Blade Runner

The registers play analogue synthesizers (`analog-synth.js`) instead of a SID:

- **Oscillators:** two per note, band-limited, about five cents apart and slowly drifting. The waveform follows the SID: sawtooth, pulse with the pulse width of the tune, or triangle. Only the bass gets a sine one octave below.
- **Chords from arpeggios:** a voice that jumps between notes keeps up to four of them. A note that came back at least once holds for 130 ms, so a 50 Hz arpeggio turns into a chord. Slides and vibrato stay one note; runs and drum sweeps do not pile up.
- **Filter:** a 24 dB transistor ladder after Moog, one per side, with a contour that opens in 70 ms and closes in 900 ms, the brass of the CS-80.
- **The SID itself** stays underneath at half level behind a 5.6 kHz low-pass. It carries attack, drums and digis.
- **Space:** ensemble chorus, crossed tape echo (383 and 511 ms) and a hall of 6.5 s.

The film score was played mainly on a Yamaha CS-80, which has its own two-pole filters. This core borrows its slow brass envelope and combines it with a Moog ladder.

The description of the previous version is in `doc/books/SID-BLADERUNNER-DSP.md`.

## Tests

```bash
node --test test/sid-reference.test.mjs test/sid-digital.test.mjs test/sid-filter.test.mjs
node --test test/sid-cores.test.mjs test/sid-blade-runner.test.mjs
```
