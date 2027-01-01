# SID Measurement Tools

## Two kinds of evidence

- **Reference fixtures** come from another program. `test/fixtures/sid-chip-reference.json` holds `OSC3`, `ENV3` and the output voltage of libresidfp for fixed register programs, `test/fixtures/sid-phase4-timing-reference.json` holds CPU and CIA timing of libsidplayfp.
- **Regression pins** come from this project. `test/fixtures/sid-baseline.json` holds hashes of raw output and state. They show that something changed, not that it is right.

None of this is a recording of a real chip.

## Rebuilding the reference fixture

`tools/reference/sid-reference.cpp` uses only the public API of libresidfp. It is not part of the app; a binary built from it is linked against GPL code.

```bash
g++ -O2 -std=c++17 tools/reference/sid-reference.cpp -lresidfp -o sid-reference
node tools/reference/build-sid-fixture.mjs ./sid-reference <libresidfp revision>
node --test test/sid-reference.test.mjs
```

The register programs are in `tools/reference/sid-cases.mjs`. Every program begins with 12,000 quiet cycles, so that the power-on state of the two sides does not matter. Writes take effect at the start of a cycle, then the chip advances by one. Digital cases are compared in every cycle, audio cases as means over 20 cycles without level adjustment.

## Offline harness

`js/worklets/lib/sid-offline.js` runs `SIDChip` without an `AudioWorklet`:

```js
renderSidOffline({ cycles: 65536, events: [{ cycle: 0, register: 24, value: 0x0F }], model: 'MOS8580', traceStride: 64 })
```

- `raw`: one `Float32` per cycle, the voltage at the audio output of the computer, 1.0 is full scale. No resampler, no master DSP.
- `trace`: registers, phases, waveforms, envelopes, counters, noise registers and filter voltages on a cycle grid.
- `encodeSidWav()` and `sidTraceToCsv()` write both without normalising anything.

```bash
# One case with PCM and trace
node tools/sid-render.mjs --case pulse-adsr --out artifacts/sid --raw --trace

# Check or, after a deliberate change, renew the regression pins
node tools/sid-render.mjs --case all --check
node tools/rebaseline-sid.mjs --write

# A whole tune through a real worklet: exact, fantasy, bladerunner or simple
node tools/sid-worklet-render.mjs --engine simple --input tune.sid --seconds 20 --out simple.wav

# Two renders compared by spectrum
node tools/sid-worklet-compare.mjs --reference exact.wav --candidate simple.wav --report report.json

# Load of every core
node tools/core-load.mjs
```
