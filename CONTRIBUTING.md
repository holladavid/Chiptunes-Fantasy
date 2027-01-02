# Contributing

Thanks for looking under the hood. This page explains the house rules and where things live.

## The Boy Scout Rule (Pfadfinderregel)

> Leave the code a little cleaner than you found it.

If you notice something while working on a file, fix it. You don't need permission. To keep that pleasant for everyone:

1. **Stay on your path.** Tidy what you touch and what you trip over. A detour that needs its own plan goes to the *Known Follow-ups* of the pull request.
2. **Keep it separate.** Move code first and prove that nothing changed. Improve it afterwards, in its own commit.
3. **A bug gets a test.** Write the test that would have caught it, then fix it.
4. **Say what you did.** List every find in the pull request, so nobody is surprised by a changed line.
5. **Leave taste alone.** Sound, colours, effects and museum texts are design decisions. Correct facts, but ask before changing the style.

## Ground rules

- **No frameworks, no build step, no dependencies.** Plain HTML, CSS and ES modules. Playwright is installed only for the browser test.
- **No allocations in hot paths.** Render loops, worklet `process()` and the register messages in `js/app/telemetry.js` create no objects or arrays.
- **Nothing from third parties at runtime.** Fonts, scripts and data ship with the app.
- **Conventional commits:** `fix(paula): …`, `feat(dse): …`, `refactor(app): …`.

## Where things live

| Folder | Job |
| :--- | :--- |
| `js/app.js`, `js/app/` | Runs the app: state, playback, panels, stage. The only code that knows all the others. |
| `js/audio/` | Web Audio graph, media session, timing and navigation rules |
| `js/worklets/` | Sound cores and chip emulation |
| `js/parsers/` | Reads SID, MOD, XM, HIPC, YM, SNDH and VGM files |
| `js/visuals/` | Scope, spectrum, CRT, Scene-DJ and demo effects; `dse/c64/exact/`, `dse/amiga/exact/` and `dse/atari/exact/` hold the versions drawn by small models of the graphics chips |
| `js/ui/` | Self-contained interface parts |
| `js/content/` | Museum texts: machines, demo effects, techniques and their history |
| `tracks/` | Music, playlists and museum texts |

### Inside `js/app/`

Imports point downwards in this table, never in a circle. `npm test` checks that, along with a limit of 400 lines per module.

| Module | Job |
| :--- | :--- |
| `shortcuts.js` | All keyboard shortcuts |
| `speed-test.js` | Speed test: plays every demanding core and measures it |
| `stage-labels.js` | Labels of the running demo effects, tour buttons and the `EXACT` switch |
| `stage.js` | Pure Audio, Scene-DJ and what Escape closes |
| `museum.js` | The Demo Museum: hall, exhibits, slider, guided tour |
| `museum-view.js` | Pages of the museum |
| `museum-tour.js` | Script of the guided tour |
| `chip-zoom.js` | Full-window view of the chip |
| `system-switch.js` | Changing the machine |
| `track-loader.js` | Selecting, loading and advancing tunes and subsongs |
| `track-dossier.js` | Turns file metadata into the binary analysis and ticker text |
| `cores.js` | Sound core selection |
| `telemetry.js` | Messages from the worklets, end of track |
| `timeline.js` | Position slider and time display |
| `transport.js` | Play, pause and seek messages to the worklets |
| `address-bar.js` | Links to tunes and exhibits |
| `fullscreen.js` | Fullscreen stage, real or as a stand-in on iPhones |
| `playback-view.js` | Shows the playback state everywhere |
| `museum-panel.js` | Archive: track story, hardware dossier, effects and right-hand views |
| `effect-guide.js` | Museum text, verdict and catalogue of the demo effects |
| `effect-history.js` | History of a technique as a timeline with sources |
| `tracklist-panel.js` | Folders and search |
| `lab-panel.js` | Lab Mode, Stereo Blend, power LED |
| `media-controls.js` | Lock screen and media keys |
| `overlays.js` | Fades the controls on the stage when idle |
| `speed-test-steps.js` | Tunes and cores of the speed test |
| `wake-lock.js` | Keeps the screen on in Pure Audio and on the guided tour |
| `state.js` | Shared state and questions about it |
| `dom.js` | Small DOM helpers |

## Before you open a pull request

```bash
npm test               # unit tests, no installation needed
npm run test:browser   # clicks through the app in Chromium, see doc/testing.md
npm run precache       # after adding, removing or changing shipped files
```

Releases follow [doc/release_howto.md](doc/release_howto.md).
