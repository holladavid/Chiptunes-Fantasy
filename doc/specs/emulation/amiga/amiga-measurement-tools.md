# Amiga Measurement Tools

## Two kinds of evidence

- **Reference fixture:** `test/fixtures/openmpt-reference.json` describes what libopenmpt 0.7.3 plays: playing time and song count for all MOD and XM files, and for seven tunes the level and pitch of single channels every tenth of a second. `test/module-reference.test.mjs` compares our replayers with it.
- **Regression anchors:** `doc/verification/amiga/library.json` holds a hash of every tune on both cores. It shows that something changed, not that it is right.

Neither is a recording of a real Amiga.

## Comparison with OpenMPT

Every channel of every MOD was rendered alone for 60 s by both programs, low-passed at 5 kHz and compared in windows of 20 ms with a free shift of up to 300 samples. The number is the ratio of signal to difference.

| Modules | v1.8.9 | v1.8.10 |
| :--- | ---: | ---: |
| median of 33 tunes¹ | 19.9 dB | 24.4 dB |
| *Guitar Slinger* | 6.4 dB | 24.6 dB |
| *Giana Sisters*, in-game 1 | 6.9 dB | 26.7 dB |
| *Superfrog* | 8.6 dB | 24.4 dB |
| *Lotus III* | 12.5 dB | 28.8 dB |
| *Space Debris* | 22.3 dB | 28.6 dB |

¹ Without the twelve tunes in which both programs drift apart by more than the shift allows, because libopenmpt rounds a tick to whole samples. With the same rounding on our side all 45 tunes reach a median of 25.3 dB.

Part of what remains is the wait of half a millisecond around each DMA start, which libopenmpt leaves out; without it the median rises by 1.4 dB. Five tunes score 1 to 2 dB lower than before for this reason; without the wait they too score higher.

The three XM files, with linear interpolation on both sides, reach 31.4 dB (*Turrican II*), 20.9 dB (*Deadlock*) and 33.1 dB (*Space Debris*). Without vibrato a channel usually agrees at 40 to 55 dB. *Deadlock* has long vibratos, and there the programs disagree about two details: libopenmpt moves the pitch already when a row begins and restarts the vibrato with a note that names no instrument; as far as we know FastTracker II does neither.

COSO and HIP were not compared again in this round. They play the same registers as before; the last comparison with UADE is in the [format description](../../hipc-coso-verified-spec.md).

## Rebuilding the reference fixture

`tools/reference/openmpt-reference.cpp` uses only the public API of libopenmpt and is not part of the app.

```bash
g++ -O2 -std=c++17 tools/reference/openmpt-reference.cpp -lopenmpt -o openmpt-reference
node tools/reference/build-openmpt-fixture.mjs ./openmpt-reference "libopenmpt 0.7.3"
node --test test/module-reference.test.mjs
```

## Tools

```bash
# A tune through a real worklet: exact or fantasy
node tools/amiga-worklet-render.mjs --engine exact --input games/lemmings.mod --song 3 --seconds 20 --out lemmings-3.wav

# The whole library: repeatable, same after a restart, independent of the block size, audible, other sample rates
node tools/amiga-library-acceptance.mjs --seconds 5 --report doc/verification/amiga/library.json

# COSO or HIP against a UADE recording
python3 tools/uade_fit.py --uade level2.wav --module tracks/amiga/games/wings-of-death/level-2.hipc

# Load of every core
node tools/core-load.mjs
```

`tools/lib/amiga-harness.mjs` loads tunes and runs the worklets in Node, `tools/lib/paula-voices.mjs` renders the four channels separately and without an output stage.
