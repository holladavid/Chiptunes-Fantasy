# 💾 Chiptunes Fantasy

**C64, Amiga and Atari ST. Not quite as they were, but exactly as you remember them.**

A music disk for your browser: more than 250 tunes from games and demos, soundchips emulated live, and demo effects that move to the music. *Von Nerds für Nerds.*

### ▶ [Insert disk and play](https://holladavid.github.io/Chiptunes-Fantasy/)

<p align="center">
  <img src="doc/screenshots/scene-c64.png" width="32%" alt="C64 scene: moonlit castle, fireworks, dance floor and sine scroller">
  <img src="doc/screenshots/scene-amiga.png" width="32%" alt="Amiga scene: Boing Ball in front of the castle, fireworks mirrored in the lake">
  <img src="doc/screenshots/scene-atari.png" width="32%" alt="Atari ST scene: flat-shaded crystals, YM2149 scopes and laser grid">
  <br>
  <sub>C64 · Amiga · Atari ST, straight from the canvas. The C64 shot has exactly 16 colors. Go on, count them.</sub>
</p>

```text
LOAD "CHILDHOOD",8,1

SEARCHING FOR CHILDHOOD
LOADING
READY.
RUN
```

## Why “Fantasy”?

No real C64, Amiga 500 or ST could ever have done all of this at once: play a tune cycle by cycle, spin a 3D vector star, churn out a plasma and run a logic analyzer on its own soundchip. The CPU would have melted before the first chorus.

But that isn’t how we remember it, is it? In our heads every demo had one more layer, every scroller greeted more friends, and every tune hit harder than it ever did through the family TV’s speaker. Memory paints the past grander than it ever was.

**This is our Fantasy.** Each effect on its own plays by the old rules: the machine’s palette, chunky pixels, no anti-aliasing, PAL 50 Hz. Then the **Scene-DJ** does what no real machine could. It listens to the music, stacks the effects and builds the demo you always *thought* you saw.

## Visit the Demo Museum

Twelve tricks that made people stare at screens, from the stars of Star Trek to a rotozoomer written in 24 hours. Each one runs live, to music that fits, and hangs on the wall in the order of its oldest trace.

<p align="center">
  <a href="https://holladavid.github.io/Chiptunes-Fantasy/#/museum"><img src="doc/screenshots/museum-hall.png" width="98%" alt="The hall of the Demo Museum: twelve small monitors on a timeline from 1967 to 1990, each running a demo effect"></a>
  <br>
  <img src="doc/screenshots/museum-boing-ball.png" width="32%" alt="Boing Ball under the x-ray: the ball rests in memory, an orange frame shows the part the Amiga displays">
  <img src="doc/screenshots/museum-tech-tech.png" width="32%" alt="Tech-tech under the x-ray: the logo is straight in memory, only the orange window is bent">
  <img src="doc/screenshots/museum-unlimited-bobs.png" width="32%" alt="Unlimited bobs under the x-ray: eight pictures in memory, shown in turn">
</p>

- **Pull the slider.** On the left our rose-tinted version, on the right the one the real machine could have shown.
- **Press `X` for the x-ray.** Now the slider uncovers what is really in memory. The Boing Ball never moves. The wobbling logo is perfectly straight. The raster bars are not there at all.
- **Read the plate.** What you see, how it works, who did it first, and how sure we are about that. (In German for now.)
- **Or sit back.** The guided tour takes ten minutes, tells the whole story in subtitles and looks best in fullscreen.

Every exhibit has its own address: [`#/museum/boing-ball`](https://holladavid.github.io/Chiptunes-Fantasy/#/museum/boing-ball).

## Hear it as it was, or as you remember it

Every machine comes with more than one sound core:

| Sound core | What you hear |
| :--- | :--- |
| **Exact** | The hardware’s point of view: a 6581 with its moody filter or an 8580 with its clean one, Paula with the A500’s output filter, the YM2149 through the ST’s own output stage. |
| **Fantasy Studio** | Your memory’s mix: the same tune, wider and warmer, with room to breathe. |
| **Blade Runner** | C64 and ST only: the same score on analog synthesizers, arpeggios melted into chords, and a very big reverb. |
| **Simple** | C64 only: almost the Exact sound for a fraction of the power. For phones and laptops that have earned a rest. Amiga and ST don’t need one; their Exact cores sip 1 to 2 % of a processor. |

“Exact” is the target, not a boast. No two 6581s ever sounded alike anyway.

## No MP3s. Not one.

A `.sid` file isn’t a recording. It’s a program, and Chiptunes Fantasy runs it.

- **C64:** an emulated 6510 executes the original player code, which pokes the emulated SID register by register.
- **Amiga:** ProTracker modules and Jochen Hippel’s drivers are replayed through an emulated Paula. A few XM remakes have sneaked in, too.
- **Atari ST:** SNDH files run their original 68000 replay routines. YM files play recorded register writes into an emulated YM2149, digidrums, SID voices and sync buzzer included. VGM/VGZ recordings keep the time of every single write, which the three-voice digital title theme from *Wings of Death* badly needs.

Once visited, the player also works offline: the app is cached right away, every tune after you have played it once. Nothing is loaded from third parties, fonts included.

## On the disk

| Machine | Entries | A taste |
| :--- | ---: | :--- |
| **Commodore 64** | 82 | *Commando*, *Monty on the Run*, *Forbidden Forest*, *The Last Ninja*, *Wizball*, *Tetris*, and *A Mind Is Born* in 256 bytes |
| **Amiga** | 83 | *Shadow of the Beast*, *Lotus III*, *Space Debris*, *Stardust Memories*, *Wings of Death*, *Amberstar* |
| **Atari ST** | 124 | *Xenon 2*, *IK+*, *Captain Blood*, *Gods*, *Speedball 2*, *Gritty*, *Wings of Death* and plenty of Mad Max |

One of the C64 entries is not a tune but a SID torture test. You’re welcome.

## More than a jukebox

- **The archive:** every tune comes with its story: who wrote it, for which game or demo, and what trickery it pulls. Plus dossiers on the chips and the people behind them. (Texts are in German for now.)
- **Labels on the stage:** while the demo runs, every effect wears a small label like in a gallery. `REAL`: the original machine could have shown it. `NEAR`: only coarser or slower. `FANTASY`: not in this form. Click it to read how the trick works and what a C64, an Amiga 500 or an ST would have made of it. (German as well.) **SHOW ALONE** keeps that one effect on stage, `<` and `>` walk you through the whole collection.
- **Two versions of every effect:** the show is our rose-tinted memory. Press `X` and the same effect returns the way the real machine could draw it. On the C64 that means eight sprites per line, a plasma made of characters and a vector star at 12.5 frames per second. On the Amiga a Copper list does most of the work, with 32 colours, two playfields and a Blitter that has to keep up. On the Atari ST there is nothing but 16 colours, a timer that swaps them on every line, and a 68000 doing the rest by hand. One part after the other, like in a real demo.
- **Living Silicon:** watch the soundchip think. Voices, envelopes, filters, DMA channels and board output stages light up in lockstep with the audio. Click the chip (or press `Z`) and it fills the whole window. In Lab Mode on the Amiga (Exact core), click the power LED to override the LED filter. Yes, *that* LED.
- **CRT & scope:** dress the picture up as a Commodore 1702, a 1084S or a Trinitron, and tune the phosphor scope to taste, down to the number of sparks its beam throws. There’s a SID temperature slider, too.
- **Mercy for headphones:** Stereo Blend tames the Amiga’s hard left/right panning.

### Inside the bench: scope, Living Silicon & archive

Before you hit **START DEMO** and let the Scene-DJ loose, the player doubles as a live hardware bench—themed per machine, with a phosphor oscilloscope and 48-band FFT spectrum analyzer running across the top (50 Hz–12 kHz), the file browser and core picker on the left, **Living Silicon** in the middle, and the **archive** on the right:

<p align="center">
  <img src="doc/screenshots/ui-c64.png" width="32%" alt="C64 UI with phosphor oscilloscope, FFT analyzer, Living Silicon MOS 6581 view, SID Activity meter and the story of Commando">
  <img src="doc/screenshots/ui-amiga.png" width="32%" alt="Amiga UI with phosphor oscilloscope, FFT analyzer, Living Silicon MOS 8364 Paula DMA view, A500 analog stage and the story of Shadow of the Beast">
  <img src="doc/screenshots/ui-atari.png" width="32%" alt="Atari ST UI with phosphor oscilloscope, FFT analyzer, Living Silicon YM2149F PSG view, ST mix-node board model and the story of Captain Blood">
  <br>
  <sub>The bench in <b>Split</b> view: C64 <i>Commando</i> (SID Exact) · Amiga <i>Shadow of the Beast</i> (Paula 8364 Exact / A500) · Atari ST <i>Captain Blood</i> (YM2149 Exact). Click any shot to inspect the pins up close.</sub>
</p>

- **C64 (`SID 6581/8580 Exact`):** The DIP-28 die tracks all three voices’ live frequencies, envelopes, multimode filter (`FC`, `LP/BP/HP`) and simulated chip temperature (`55°C`), paired with a separate **SID Activity** meter for envelope/gate motion and live register write rate (up to about `1000` writes/s during *Commando*’s intro).
- **Amiga (`Paula 8364 Exact / A500`):** All four chip-RAM DMA channels appear in their physical **`L-R-R-L`** wiring with live sample rate, period and 6-bit volume, feeding the **A500 board analog stage** (`4.421 kHz` low-pass and the switchable LED filter).
- **Atari ST (`YM2149 Exact`):** The DIP-40 PSG exposes all three tone dividers, mixer gates, the 17-bit noise LFSR, the 5-bit hardware envelope (`HEG`) and the `R14`/`R15` I/O ports—routed into the ST’s shared `1 kΩ` mix node (`R8`) and its capacitor (`C10`). MFP timer tricks (digidrums, SID-voices, sync-buzzer) show up with the voice they sit on and their real timer rate.
- **Built to inspect:** Switch freely between `[ SPLIT ]`, `[ ARCHIVE ]` and `[ CHIP ]` views, toggle `[ STORY ]`, `[ HARDWARE ]` and `[ EFFECTS ]`, or hit `HALT BUS` to freeze playback right in the middle of a riff. Even the ticker at the bottom is an adaptive liner reading the active tune’s telemetry.

## Press play

1. Click the boot screen.
2. Pick your machine: **C64**, **AMIGA** or **ATARI ST**.
3. Pick a tune and it plays. **HALT BUS** means pause, **RESUME BUS** means carry on.
4. **Hit START DEMO** (or click the logo). The Scene-DJ takes over. Sit back.

Found a favourite? The address bar always points at the current tune, down to the subsong. **COPY LINK** in the archive hands it to a friend, and their boot screen greets them with `LOAD "COMMANDO",8,1`.

| Key | Does |
| :--- | :--- |
| `/` | Search the tunes |
| `Space` | Play / pause |
| `N` / `P` | Next / previous tune |
| `.` / `,` | Next / previous subsong |
| `D` | Scene-DJ: start / stop the demo |
| `E` | Demo Museum |
| `←` / `→` | In the museum: previous / next exhibit |
| `S` | One effect alone on stage / back to the show |
| `X` | Effects as the real machine could draw them / as we remember them. In the museum: x-ray |
| `F` | Fullscreen |
| `A` | Archive full size |
| `Z` | Chip full window |
| `L` | Lab Mode (register view) |
| `C` | CRT & scope setup (`B` compares with factory settings) |
| `M` | Halt the graphics, keep the music |
| `Esc` | Back out |

## Run it at home

```bash
git clone https://github.com/holladavid/Chiptunes-Fantasy.git
cd Chiptunes-Fantasy
python3 -m http.server 8080      # or: npx serve .
```

Then open `http://localhost:8080`. Plain JavaScript, no frameworks, no build step. The local server is a must: browsers won’t load the modules and AudioWorklets from `file://`.

## How accurate is it?

On the C64 you choose the sound. **Exact** computes a whole 6581 or 8580, whichever the tune was written for, cycle by cycle. Oscillators and envelopes match the reference emulator libresidfp in every cycle we tested; the analogue output follows it at 34 dB on average over all 82 tunes. That is a comparison with another emulator, not with your particular chip: no two 6581 sound alike. **Chiptunes Fantasy** is the same SID in a studio, in stereo. **Blade Runner** hands the score to analog synthesizers in the rain. **Simple** sounds almost like Exact and needs a fraction of the power.

On the Amiga, **Exact** places every step of Paula’s converters on its clock cycle and sends it through the output circuit of an Amiga 500, computed from the parts on the schematic. The MOD player keeps the quirks of ProTracker 2.3; channel by channel it follows OpenMPT at 25 dB in the median of all 45 modules. In the emulator UADE we compared every command that reaches Paula. Jochen Hippel’s 54 songs send exactly the same ones as his own code, from the first note to the last, and the 68 songs in our MODs match UADE’s player except for [four details](doc/specs/emulation/amiga/amiga-measurement-tools.md#mod-where-uade-and-we-differ-on-purpose) in which we follow ProTracker. Again, these are comparisons with other programs, not with a real Amiga. **Chiptunes Fantasy** plays the same notes in a studio: smooth curves instead of steps, and a stage instead of hard left and right.

On the Atari ST, **Exact** is the sound chip and the output circuit of a 1040 STF, and SNDH tunes run on a small ST around it. We let the emulator Hatari play the same 24 tunes: half of them send exactly the same 890,000 commands to the sound chip, in the same order and within millionths of a second. The other half agree except for the moment a second timer starts. Once more: another emulator, not a real ST. **Chiptunes Fantasy** gives each voice its own channel and the drums their full eight bits. **Blade Runner** plays the ST on the same synthesizers as the C64.

Accuracy costs cycles. The `CPU` meter next to each sound core shows its share of one processor core on our reference machine. Press `[ TEST ]` beside it to find out what your own phone or laptop can handle: in about 90 seconds the speed test plays every demanding core, counts dropouts and gives you a result to copy.

## Where this is going

The dream: a living, playable testimony to the chiptunes *and* the demoscene of the home-computer era.

With version 2.0 the **Demo Museum** has opened its doors. Twelve exhibits are a foundation, not a collection: fire, tunnels, voxel landscapes and twisters are still in the cellar, waiting for somebody to find out who did them first. The plates should speak English. And every story ends with a question we could not answer. If you were there, please tell us ([the plan](doc/concepts/effects_museum.md), German).

## For deep divers

- [*Der SID singt zweimal*](doc/books/Der-SID-singt-zweimal.md) (“The SID sings twice”): a whole book on the three chips, their engineers and composers, registers, assembler and aging silicon. With an illustrated history of twelve demo effects. In German.
- Under the hood: [C64 SID](doc/specs/emulation/c64/technical-deep-dive-c64.md) · [Amiga Paula](doc/specs/emulation/amiga/amiga-sound-chain.md) · [Atari ST](doc/specs/emulation/atari/atari-sound-chain.md) · [Hippel COSO format](doc/specs/hipc-coso-verified-spec.md) (German) · [Demo effect rulebook](doc/concepts/dse_development_rules.md) (German) · [Could the demo effects run on the real machines?](doc/concepts/dse_hardware_feasibility.md) (German)
- What changed lately: [Releases](https://github.com/holladavid/Chiptunes-Fantasy/releases)

## Greetings

Respect to Rob Hubbard, Martin Galway, Ben Daglish, Jeroen Tel, Tim Follin, Matt Gray, David Whittaker, Chris Hülsbeck, Jochen “Mad Max” Hippel, Richard Joseph, Allister Brimble and everyone else who squeezed magic out of a handful of bytes.

Greetings fly out to the archivists, without whom there would be nothing to play: HVSC, DeepSID, CSDb, Demozoo, Modland, ExoticA, the SNDH Archive, ST-Sound, reSID/libresidfp, OpenMPT, UADE and Hatari.

## Spotted a mistake?

Wrong year, wrong composer, a filter that sounds nothing like your breadbin? [Open an issue](https://github.com/holladavid/Chiptunes-Fantasy/issues). Nerds correcting nerds is a feature.

Want to fix it yourself? [CONTRIBUTING.md](CONTRIBUTING.md) has the map of the code and the house rules, first of all the Boy Scout Rule: leave the code a little cleaner than you found it.

## Whose music is it?

The music belongs to its composers and rights holders. Chiptunes Fantasy is a non-commercial fan and preservation project and claims no rights to any tune. If something here is yours and you want it gone, please open an issue.

## License

The code is [MIT licensed](LICENSE): use it, fork it, learn from it, just keep the copyright notice.

The license does **not** cover:

- the music files in `tracks/`, which stay with their composers and rights holders,
- the museum texts (`tracks/*/museum.js`, `js/content/museum.js`, `js/content/effects.js`, `js/content/techniques.js`, `js/content/histories.js`, `js/content/exhibits.js`) and the book `doc/books/Der-SID-singt-zweimal.md`, which are © 2026 holladavid, all rights reserved,
- the fonts *Press Start 2P* and *VT323* in `assets/fonts/`, which are licensed under the SIL Open Font License (texts included there).

Game titles, characters and trademarks belong to their respective owners.

---

`+++ WRAP AROUND +++`
