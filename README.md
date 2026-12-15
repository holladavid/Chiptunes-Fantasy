# 💾 Chiptunes Fantasy

**C64, Amiga and Atari ST. Not quite as they were, but exactly as you remember them.**

A music disk for your browser: more than 250 tunes from games and demos, soundchips emulated live, and demo effects that move to the music. *Von Nerds für Nerds.*

### ▶ [Insert disk and play](https://holladavid.github.io/Chiptunes-Fantasy/)

<p align="center">
  <img src="doc/screenshots/scene-c64.png" width="32%" alt="C64 scene: moonlit castle, fireworks, dance floor and sine scroller">
  <img src="doc/screenshots/scene-amiga.png" width="32%" alt="Amiga scene: Boing Ball above voxel hills, with castle and fireworks">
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

## Hear it as it was, or as you remember it

Every machine comes with more than one sound core:

| Sound core | What you hear |
| :--- | :--- |
| **Exact** | The hardware’s point of view: the 6581 with its moody filter, Paula with the A500’s output filter, the YM2149 through the ST’s own output stage. |
| **Fantasy Studio** | Your memory’s mix: the same tune, wider and warmer, with room to breathe. |
| **Blade Runner** | C64 and ST only: a cinematic reinterpretation with analog synth layers and a very big reverb. |

“Exact” is the target, not a boast. No two 6581s ever sounded alike anyway.

## No MP3s. Not one.

A `.sid` file isn’t a recording. It’s a program, and Chiptunes Fantasy runs it.

- **C64:** an emulated 6510 executes the original player code, which pokes the emulated SID register by register.
- **Amiga:** ProTracker modules and Jochen Hippel’s drivers are replayed through an emulated Paula. A few XM remakes have sneaked in, too.
- **Atari ST:** SNDH files run their original 68000 replay routines. YM files play recorded register writes into an emulated YM2149, digidrums, SID voice and Sync-Buzzer included. VGM/VGZ files retain their 44.1 kHz event timing for high-rate YM2149 register streams, including the three-voice digital title theme from *Wings of Death*; no STE DMA path is used.

## On the disk

| Machine | Entries | A taste |
| :--- | ---: | :--- |
| **Commodore 64** | 82 | *Commando*, *Monty on the Run*, *Forbidden Forest*, *The Last Ninja*, *Wizball*, *Tetris*, and *A Mind Is Born* in 256 bytes |
| **Amiga** | 83 | *Shadow of the Beast*, *Lotus III*, *Space Debris*, *Stardust Memories*, *Wings of Death*, *Amberstar* |
| **Atari ST** | 121 | *Xenon 2*, *IK+*, *Captain Blood*, *Gods*, *Speedball 2*, *Gritty*, *Wings of Death* and plenty of Mad Max |

One of the C64 entries is not a tune but a SID torture test. You’re welcome.

## More than a jukebox

- **Digital Museum:** every entry comes with its story: who wrote it, for which game or demo, and what trickery it pulls. Plus dossiers on the chips and the people behind them. (Museum texts are in German for now.)
- **Living Silicon:** watch the soundchip think. Voices, envelopes, filters and DMA light up as the tune plays. In Lab Mode on the Amiga (Exact core), click the power LED to override the LED filter. Yes, *that* LED.
- **CRT & scope:** dress the picture up as a Commodore 1702, a 1084S or a Trinitron, and tune the phosphor scope to taste. There’s a SID temperature slider, too.
- **Mercy for headphones:** Stereo Blend tames the Amiga’s hard left/right panning.

## Press play

1. Click the boot screen.
2. Pick your machine: **C64**, **AMIGA** or **ATARI ST**.
3. Pick a tune and it plays. **HALT BUS** means pause, **INJECT ROM** means carry on.
4. **Click the logo.** The Scene-DJ takes over. Sit back.

| Key | Does |
| :--- | :--- |
| `/` | Search the tunes |
| `Space` | Play / pause |
| `N` / `P` | Next / previous (subsong or track) |
| `F` | Fullscreen |
| `A` | Museum full size |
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

## Where this is going

The dream: a living, playable testimony to the chiptunes *and* the demoscene of the home-computer era.

Next stop after the Museum is a **Demoscene Effects Encyclopedia**. How does a copper bar, a tech-tech or a rotozoomer work? Who pulled it off first, on which machine, and how did it get wilder over the years? Read it, then watch it run right next to the text.

## For deep divers

- [*Der SID singt zweimal*](doc/books/Der-SID-singt-zweimal.md) (“The SID sings twice”): a whole book on the three chips, their engineers and composers, registers, assembler and aging silicon. In German.
- Under the hood: [C64 SID](doc/specs/emulation/c64/technical-deep-dive-c64.md) · [Atari ST](doc/specs/emulation/atari/technical-deep-dive-atari.md) · [Hippel COSO format](doc/specs/hipc-coso-verified-spec.md) (German) · [Demo effect rulebook](doc/concepts/dse_development_rules.md) (German)
- What changed lately: [Releases](https://github.com/holladavid/Chiptunes-Fantasy/releases)

## Greetings

Respect to Rob Hubbard, Martin Galway, Ben Daglish, Jeroen Tel, Tim Follin, Matt Gray, David Whittaker, Chris Hülsbeck, Jochen “Mad Max” Hippel, Richard Joseph, Allister Brimble and everyone else who squeezed magic out of a handful of bytes.

Greetings fly out to the archivists, without whom there would be nothing to play: HVSC, DeepSID, CSDb, Demozoo, Modland, ExoticA, the SNDH Archive, ST-Sound, reSID/libresidfp, UADE and Hatari.

## Spotted a mistake?

Wrong year, wrong composer, a filter that sounds nothing like your breadbin? [Open an issue](https://github.com/holladavid/Chiptunes-Fantasy/issues). Nerds correcting nerds is a feature.

## Whose music is it?

The music belongs to its composers and rights holders. Chiptunes Fantasy is a non-commercial fan and preservation project and claims no rights to any tune. If something here is yours and you want it gone, please open an issue.

## License

The code is [MIT licensed](LICENSE): use it, fork it, learn from it, just keep the copyright notice.

The license does **not** cover:

- the music files in `tracks/`, which stay with their composers and rights holders,
- the museum texts (`tracks/*/museum.js`, `js/content/museum.js`) and the book `doc/books/Der-SID-singt-zweimal.md`, which are © 2026 holladavid, all rights reserved.

Game titles, characters and trademarks belong to their respective owners.

---

`+++ WRAP AROUND +++`
