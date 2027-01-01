# Atari ST Measurement Tools

## Three kinds of evidence

- **Reference fixture:** `test/fixtures/atari-reference.json` holds what the emulator Hatari 2.4.1 does: how long 176 instructions take, and the first 400 register writes of seven SNDH tunes with their CPU clock. `test/atari-reference.test.mjs` compares our machine with it.
- **Data sheet and schematic:** `test/ym2149.test.mjs` checks the chip against formulas and the output stage against its parts.
- **Regression anchors:** `doc/verification/atari/library.json` holds a hash of every tune on all three cores. It shows that something changed, not that it is right.

None of them is a recording of a real Atari.

## Comparison with Hatari

Hatari was used as a finished program with a tiny boot ROM of our own (`tools/reference/atari-host.s`) that calls init and play like our host does. No source code or table was taken from it.

**Instructions:** all 176 agree to the clock.

**Register writes:** all 24 SNDH tunes, 20 seconds each, 2.2 million writes.

| Tunes | Result |
| :--- | :--- |
| 12 tunes, among them *Captain Blood* (768,000 writes), *Jupiter Probe*, *Frontier*, *Turrican* | every write identical in order and value, 95 % within 50 CPU clocks (6 µs)¹ |
| 12 tunes with SID voices or samples on a second timer | the same writes, but that timer started at a slightly different moment, so the two streams interleave differently; the numbers of writes differ by 0 to 1.5 % |

¹ *Captain Blood* within 700 clocks, because its samples run on a second timer, too.

**Sound:** with Hatari's own writes our chip and output usually agree with its recording within 0.5 dB from 60 Hz to 1 kHz, in thirds of an octave. Single bands differ by more where two voices share a pitch, because their phase at power-on is arbitrary. Above that Hatari uses a weaker low-pass: at 4 kHz our output is 6 dB darker, at 8 kHz 10 dB. Why we chose ours is explained in [the sound chain](atari-sound-chain.md#the-output-of-the-st-st-outputjs).

## Rebuilding the reference fixture

```bash
apt-get install hatari binutils-m68k-linux-gnu
python3 tools/reference/build-atari-fixture.py
node --test test/atari-reference.test.mjs
```

## Tools

```bash
# A tune through a real worklet: exact, fantasy or bladerunner
node tools/atari-worklet-render.mjs --engine exact --input games/xenon/title.ym --seconds 20 --out xenon.wav

# The whole library: repeatable, same after a restart, independent of the block size, audible, other sample rates
node tools/atari-library-acceptance.mjs --seconds 5 --report doc/verification/atari/library.json

# Foreign SNDH collections: what runs, what is refused and why
node tools/sndh-corpus-audit.mjs --corpus /path/to/sndh --plays 20 --out /tmp/sndh-audit.json

# Load of every core
node tools/core-load.mjs
```

`tools/lib/atari-harness.mjs` loads tunes and runs the worklets in Node.
