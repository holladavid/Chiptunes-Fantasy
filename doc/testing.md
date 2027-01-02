# Tests

Keine Abhängigkeiten, kein Build. Node 22 oder neuer.

- `npm test` führt alle Tests in `test/` und `tools/*.test.mjs` aus (auch in der CI, siehe `.github/workflows/test.yml`).
- `npm run test:release` führt zusätzlich die Release-Abnahmen aus. Sie binden Berichte in `doc/verification` an die SHA-256-Werte der Quelldateien und sind deshalb bei `npm test` übersprungen. Vor dem Tag: Abnahme-Tools unter `tools/*-acceptance.mjs` neu laufen lassen, dann `npm run precache` und `npm run test:release`.
- `npm run test:browser` bedient die App in Chromium: Start, Abspielen, Weiter, Subsongs, Lautstärke, Links, Scene-DJ, Handy-Leiste, Offline, dazu die Regeln der Oberfläche auf neun Bildschirmgrößen und allen drei Rechnern (nichts abgeschnitten, nichts verdeckt, Tasten ab 40 px). Dazu kommt das Museum: Links, Schieber, Röntgenblick, Rundgang, Zurück-Taste und die Halle auf allen Geräten (`tools/browser-museum.mjs`). Läuft ebenfalls in der CI. Lokal vorher einmal `npm install --no-save playwright && npx playwright install chromium`, oder `NODE_PATH` und `CHROMIUM_PATH` auf eine vorhandene Installation setzen.

## Offline-Cache (Service Worker)

`sw.js` cacht beim Installieren alle Dateien aus `precache-manifest.js`, Tracks erst beim Abspielen. Nach dem Hinzufügen oder Entfernen von Dateien und vor jedem Release: `npm run precache`. `npm test` prüft die Dateiliste, `npm run test:release` zusätzlich die Revision (ändert sie sich, installiert der Browser den Cache neu).

## Baselines neu pinnen

Nur nach einer gewollten DSP-Änderung und mit Verweis auf das Release, das sie eingeführt hat:

- Atari, alle Stücke auf allen drei Kernen: `node tools/atari-library-acceptance.mjs`
- SID: `node tools/rebaseline-sid.mjs --write`
- Amiga, alle Stücke auf beiden Kernen: `node tools/amiga-library-acceptance.mjs`

Das sind Anker, keine Referenzen: Sie zeigen nur, dass sich etwas geändert hat. Gegen andere Programme prüfen `test/sid-reference.test.mjs`, `test/module-reference.test.mjs` und `test/atari-reference.test.mjs`.

## CPU-Anzeige neu messen

`node tools/core-load.mjs` misst die Rechenzeit jedes Audio-Kerns und markiert Abweichungen von `cpu` in `js/worklets/registry.js` mit `!`. Nach DSP-Änderungen laufen lassen und die Stufe dort eintragen. Referenz für v1.8.11 (Xeon 2,6 GHz, 48 kHz, Anteil an einem Prozessorkern). Auf geteilten Servern schwanken die Werte von Tag zu Tag um ein Drittel. Verglichen wird deshalb immer Alt gegen Neu direkt nacheinander:

| Kern | Last | Kern | Last |
|---|---:|---|---:|
| `sid-exact` | 29 % | `paula-exact` | 1 % |
| `sid-fantasy` | 17 % | `paula-fantasy` | 3 % |
| `sid-bladerunner` | 10 % | `ym-exact` | 4 % |
| `sid-simple` | 7 % | `ym-fantasy` | 6 % |
| | | `ym-bladerunner` | 9 % |

Beim Atari ist das der Mittelwert aus vier Stücken: 2, 4 und 6 % bei YM-Dateien, am meisten bei SNDH-Programmen, die auf dem 68000 Samples mischen.

## Leistung auf echten Geräten

`[ TEST ]` neben der Kernauswahl misst in der laufenden App: Rechenzeit je Kern, Aussetzer und Bildrate. `[ COPY RESULT ]` liefert die Werte als Text für ein Issue. Live liegt die Last höher als in `core-load.mjs`, weil der Audio-Thread in kurzen Schüben arbeitet.

Aussetzer zählt nur der Browser selbst zuverlässig (`AudioContext.playbackStats`, bisher Chrome und Verwandte): Er ersetzt verspätete Puffer durch Stille, ohne dass seine Tonzeit zurückfällt. Eine Uhr im Audio-Thread sieht das nicht.

Die Bildrate liest man zusammen mit `work per frame`, der Arbeitszeit des Hauptthreads je Bild: Ist sie hoch, bremst die Seite. Ist sie niedrig und die Bildrate trotzdem schlecht, bremst die Grafikausgabe.

Demo-Effekte zeichnen über `js/visuals/utils/pixel-surface.js`. `fillRect()` mit ganzen Pixeln und Farben der Form `#rrggbb` kostet dort fast nichts; alles andere wechselt für den Rest des Bildes auf die echte Leinwand. `npm run test:browser` vergleicht beide Wege Pixel für Pixel für jeden Effekt.

## Todo-Tests

Tests mit `{ todo: '…' }` laufen weiter und erscheinen in der Ausgabe, brechen den Lauf aber nicht ab. Sie markieren offene Verdachtsfälle (Code oder Test?). Auflisten: `grep -rn "todo:" test`. Ist ein Fall geklärt, wird die Markierung entfernt.
