# Amiga Measurement Tools

## Three kinds of evidence

- **Reference fixture:** `test/fixtures/openmpt-reference.json` describes what libopenmpt 0.7.3 plays: playing time and song count for all MOD and XM files, and for seven tunes the level and pitch of single channels every tenth of a second. `test/module-reference.test.mjs` compares our replayers with it.
- **Register reference:** `doc/verification/amiga/registers.json` holds what 68000 players write to Paula in all 122 MOD, COSO and HIP songs, recorded with UADE. `test/amiga-registers.test.mjs` compares our players with it.
- **Regression anchors:** `doc/verification/amiga/library.json` holds a hash of every tune on both cores. It shows that something changed, not that it is right.

None of them is a recording of a real Amiga.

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

## Comparison with UADE

UADE runs 68000 players on an emulated Amiga. `tools/amiga-registers.mjs` plays every song in UADE and here and compares period, volume, restarts, address and length of all four channels in every tick, over the whole song and a quarter of its repeat.

| Format | Tunes | Songs | Ticks | Differences |
| :--- | ---: | ---: | ---: | ---: |
| MOD | 45 | 68 | 618,853 | 0, apart from the cases below |
| COSO and HIP | 35 | 54 | 485,900 | 0 |

The ticks also come at the same time, tempo changes included: over a whole MOD they stay within 0.3 ms.

### MOD: where UADE and we differ on purpose

COSO and HIP tunes meet their composer’s own code in UADE. For MODs UADE brings a player of its own, based on one for ProTracker 3.0, which we set to ProTracker 2.3. It is not the last word, so each difference was checked with libopenmpt 0.7.13 as a third opinion:

| Case | UADE | Here | libopenmpt | Tunes |
| :--- | :--- | :--- | :--- | :--- |
| Arpeggio beyond B-3 | one note further in the period table | the rows of the table end with a zero | as here | *Global Trash 3*, *Hysteria*, *Dune* |
| The first `1xx` or `2xx` of a tune | no effect for one tick | slides at once | as here | about half of them, one slide each |
| Notes above B-3 | replaced by period 802 | as written | not asked | *Giana Sisters* |
| Samples without length or loop length | length 0 or a loop of two words | silence | not asked | *Gods*, *Macrocosm* and others; inaudible |

`tools/lib/uade-protracker.mjs` adds these four to our player for the comparison. With them every register is equal, so there is no fifth.

One mistake turned up: an arpeggio with zero halftones looks up the period table too. A period between two notes, as after a slide, moves to the higher one. We left it alone, which made three ticks of *Dune* almost a semitone flat. Fixed in v1.8.13.

### COSO

Before v1.8.12 up to a third of the audible ticks of a tune had a wrong volume and up to 70 % a period that was off by a unit or two. What was wrong and how the player really works is in the [format description](../../hipc-coso-verified-spec.md) (German), together with a comparison of the waveforms.

### Building UADE

Version 3.00, from source. The option `--with-text-scope` adds `uade123 --scope`, a log of every write to the audio registers:

```bash
./configure --prefix=$HOME/uade --with-text-scope && make && make install
node tools/amiga-registers.mjs --uade $HOME/uade/bin/uade123 --report doc/verification/amiga/registers.json
```

UADE needs the library bencodetools for its RMC containers. We built it without: the functions in `src/frontends/common/rmc.c` return “not an RMC file”, which none of our tunes is.

UADE recognises a tune by the word before its name (`mod.gods`, `hipc.level-1`, `hip.title`); the tool makes such copies. In a WAV file from `uade123 -f out.wav -e wav --filter=none --panning=0` the left side holds channels 0 and 3, the right side 1 and 2.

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

# Every register of the MOD, COSO and HIP tunes against UADE
node tools/amiga-registers.mjs --uade /path/to/uade123

# The waveform against a UADE recording
python3 tools/uade_fit.py --uade level2.wav --module tracks/amiga/games/wings-of-death/level-2.hipc

# Load of every core
node tools/core-load.mjs
```

`tools/lib/amiga-harness.mjs` loads tunes and runs the worklets in Node, `tools/lib/paula-voices.mjs` renders the four channels separately and without an output stage.
