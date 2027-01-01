# The Amiga Sound Chain

```
file → parser → replayer → four Paula channels → core → master stage
        XM      FastTracker II replayer → software voices ↗
```

Both cores share everything up to the channels (`js/worklets/lib/amiga-processor.js`: messages, fades, seeking, telemetry, display). A core only supplies the sound.

| Core | What it computes | Load¹ | Before¹ |
| :--- | :--- | ---: | ---: |
| `paula-exact` | every step of the four converters on its Paula clock, then the output circuit of the Amiga 500 | 1 % | 6 % |
| `paula-fantasy` | the same notes and samples in a studio | 3 % | 2 % |

¹ `node tools/core-load.mjs --seconds 15`, one core of a 2.6 GHz Xeon, 48 kHz, both versions directly one after the other.

## Paula and its DMA (`paula-channel.js`)

A channel counts in Paula clocks (3,546,895 Hz, PAL) and does nothing between two events.

- It fetches 16-bit words from chip RAM and plays the high byte, then the low byte, each for `AUDxPER` clocks. A new period counts from the next byte on.
- `AUDxLC` and `AUDxLEN` are latches. They are copied when the DMA starts and whenever the running block ends. Loops, sample swaps without a new note and "one-shot then loop" all follow from this.
- The first byte sounds about one and a half raster lines after the DMA start.
- When the DMA goes off, the channel finishes its word; then the converter holds its last value.
- Volume is 0 to 64. It is treated as a level. The real chip chops the output at about 55 kHz instead; the average is the same.

Not modelled: one DMA slot per raster line. On a 15 kHz screen a real Amiga repeats words below period 114. Four tunes of *Giana Sisters* ask for notes above that limit; here they sound like on a machine with a 31 kHz screen.

## Steps without aliasing (`step-mixer.js`)

Paula does not interpolate: each byte is a step of the output voltage at an arbitrary moment. Every step is entered into a grid of twice the sample rate as a band-limited step (16-tap Kaiser sinc, 256 phases with interpolation). The treble of the staircase stays, the false tones of naive sampling go. Work is only done when a byte changes, which is why the exact core now needs a sixth of its former time.

## The output of the Amiga 500 (`a500-output.js`)

| Stage | Parts | Result |
| :--- | :--- | :--- |
| Fixed low-pass | 360 Ω, 100 nF | 4,421 Hz, 6 dB per octave |
| LED filter | 2 × 10 kΩ, 6.8 nF, 3.9 nF (Sallen-Key) | 3,091 Hz, 12 dB per octave, Q 0.66 |
| Coupling capacitor | 22 µF at 1.39 kΩ | 5.2 Hz high-pass |

The digital filters follow the circuit within 0.03 dB up to 20 kHz. Channels 0 and 3 go left, 1 and 2 right, without crosstalk. After this stage only a soft limit above 95 % of full scale is added.

The LED filter is off when a tune begins, as in ProTracker, and follows `E00`/`E01`. The power LED in Lab Mode overrides it: by tune, on, off. Up to v1.8.9 it was on for every MOD without an `E01`, which cost 10 to 17 dB above 8 kHz.

## Replayers

### ProTracker (`protracker-player.js`)

Writes registers only, at the moments ProTracker 2.3 writes them: channels off, periods and pointers, eight raster lines of waiting, DMA on, eight lines, loop pointers. Quirks of the original are kept because musicians heard them while composing:

- `1xx`, `2xx` and `Axx` have no memory; `3xx`, `4xx`, `7xx` and `9xx` do,
- `9xx` counts twice when the sample number stands next to it again,
- a sample number without a note swaps the sample at the end of the running loop,
- arpeggios above B-3 run on into the next row of the period table; each row ends with a zero, one semitone of silence,
- an arpeggio moves a period between two notes to the higher one, even with zero halftones,
- a new tempo counts one tick later, because the CIA timer is already loaded,
- notes outside the three octaves play at their written period.

`EFx` (invert loop) is not implemented; no tune in the library uses it.

### Songs inside a module (`protracker-songs.js`)

Game modules hold several songs; each jumps back to its own beginning. The player simulates the module silently from every position not reached so far. A position that leads into a known song is only another entrance and does not count, and neither does anything shorter than ten seconds. *Lemmings* gets its 18 songs this way, *Pinball Dreams* two and *Pinball Fantasies* six, selectable like the subsongs of a SID.

### FastTracker II (`fasttracker-player.js`, `sample-voice.js`)

XM never ran on an Amiga, so it does not pass Paula or the A500 filters. Envelopes with sustain and loop, fadeout, key-off, auto-vibrato, all volume-column commands, multi-retrigger, tremor, 16-bit samples, ping-pong loops and linear or Amiga periods are implemented. Notes fade in over five milliseconds while the old note fades out; slides and envelopes glide over the whole tick. Amiga periods start from the same rounded table as in ProTracker. Exact interpolates linearly as FastTracker II did. Fantasy uses a cubic curve and an attack of one millisecond, which gives drums their bite back.

### Jochen Hippel: COSO and HIP (`hippel-player.js`)

Compressed COSO files run in a reimplementation of the replayer, HIP files with their own 68000 code. In every tick of all 54 songs both write the same values to Paula as the original code in UADE. See [the format description](../../hipc-coso-verified-spec.md) (German). Both are driven by the CIA timer at 49.9985 Hz. The COSO player calculates the voices one after the other and switches off the DMA of a restarting one at once; about 0.6 ms after the tick began all of them start together.

## Chiptunes Fantasy

- **Curve instead of staircase:** the last four bytes define a Catmull-Rom curve. 35 % of the original step stay in, otherwise drums lose their bite.
- **Stage:** channels 0 and 1 stand at 70 %, 2 and 3 at 42 % left and right, with constant power.
- **Studio bus (`studio-bus.js`, shared with the C64 studio core):** mono below 170 Hz, +2 dB at 95 Hz, a small room (0.9 s) at 17 %, a soft limit from 80 % of full scale.
- No A500 low-pass and no LED filter. The lamp shows "no filter".

## Limits

- The reference is another program, not a recording of an Amiga. See [measurement](amiga-measurement-tools.md).
- The model is a PAL Amiga 500. Other models have other filters; the A1200 lets through much more treble.
- Converter errors, noise and the distortion of the output amplifier are not modelled.
