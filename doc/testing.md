# Tests

Keine Abhängigkeiten, kein Build. Node 22 oder neuer.

- `npm test` führt alle Tests in `test/` und `tools/*.test.mjs` aus (auch in der CI, siehe `.github/workflows/test.yml`).
- `npm run test:release` führt zusätzlich die Release-Abnahmen aus. Sie binden Berichte in `doc/verification` an die SHA-256-Werte der Quelldateien und sind deshalb bei `npm test` übersprungen. Vor dem Tag: Abnahme-Tools unter `tools/*-acceptance.mjs` neu laufen lassen, dann `npm run precache` und `npm run test:release`. Die Browser-Abnahmen brauchen Zugriff auf Google Fonts, sonst zählen sie die fehlgeschlagene Anfrage als Fehler.

## Offline-Cache (Service Worker)

`sw.js` cacht beim Installieren alle Dateien aus `precache-manifest.js`, Tracks erst beim Abspielen. Nach dem Hinzufügen oder Entfernen von Dateien und vor jedem Release: `npm run precache`. `npm test` prüft die Dateiliste, `npm run test:release` zusätzlich die Revision (ändert sie sich, installiert der Browser den Cache neu).

## Baselines neu pinnen

Nur nach einer gewollten DSP-Änderung und mit Verweis auf das Release, das sie eingeführt hat:

- YM: `UPDATE_BASELINE=1 node --test test/ym-core.test.mjs test/ym-exact.test.mjs`
- Paula Exact/A500: `node tools/rebaseline-paula.mjs`

Die historischen Phasenberichte in `doc/verification` werden dabei nicht verändert.

## Todo-Tests

Tests mit `{ todo: '…' }` laufen weiter und erscheinen in der Ausgabe, brechen den Lauf aber nicht ab. Sie markieren offene Verdachtsfälle (Code oder Test?). Auflisten: `grep -rn "todo:" test`. Ist ein Fall geklärt, wird die Markierung entfernt.
