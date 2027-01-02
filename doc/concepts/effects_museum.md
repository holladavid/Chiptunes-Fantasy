# Das Effekte-Museum

Plan für die Reihe `v1.9.x` und `v2.0.0`. Ziel: Jeder Demo-Effekt ist ein Exponat, das man auswählen, ansehen und verstehen kann.

## Was bleibt, wie es ist

**Die Show ist der Normalfall.** Der Scene DJ stapelt weiter bis zu drei Effekte in der Fassung „Chiptunes Fantasy“, und `START DEMO` startet genau das. Das Museum kommt dazu und muss immer mit einem Griff zu verlassen sein. Eine neue Einstellung darf die Show nie still ersetzen.

## Entscheidungen

1. **Die Technik ist das Exponat, der Effekt führt sie vor.** Sonnenuntergang und Burg sind unsere eigenen Szenen und haben keinen Erfinder. Sie zeigen aber Farbe je Rasterzeile, Spiegelung oder Licht aus der Palette. Deshalb gibt es eine eigene Liste der Techniken.
2. **„Exact“ ist eine zweite Fassung, kein Filter.** Blieben nur die Effekte übrig, die der Originalrechner genau so gekonnt hätte, fehlten auf dem C64 ausgerechnet Plasma, Feuer und Tunnel. Wie bei den Klangkernen bekommt derselbe Effekt deshalb eine Fassung mit den Zellen und der Bildrate des Originals. Der Bauplan steht in [dse_hardware_feasibility.md](dse_hardware_feasibility.md) in der Spalte „So ginge es“.
3. **Exact heißt auch: ein rechnender Effekt zur Zeit,** dazu höchstens reine Farbeffekte. Mehr schaffte keiner der drei Rechner.
4. **Geschichte nur mit Beleg.** Es heißt „früheste Demo, die wir belegen können“, nicht „erfunden von“. Jede Angabe ist *belegt*, *überliefert* oder *unklar* und nennt ihre Quelle. Lieber zwölf Exponate, die stimmen, als 38 dünne.

## Wo was steht

| Was | Wo |
| :--- | :--- |
| Urteil, Bildrate und Zellgröße je Rechner, Techniken je Effekt | `js/visuals/dse/registry.js`: `onHardware()`, `detail()`, `techniques()` |
| Text je Effekt, wie es ginge und was wegfällt | `js/content/effects.js` |
| Wie die Techniken funktionieren | `js/content/techniques.js` |
| Rechnung und Quellen zu den Urteilen | [dse_hardware_feasibility.md](dse_hardware_feasibility.md) |
| Exact-Fassungen und das Modell des Grafikchips | `js/visuals/dse/c64/exact/`, angemeldet mit `exact()` in der Registry |
| Welche Besetzung auf die Bühne kommt | `js/visuals/dse/casts.js` |
| Schilder auf der Bühne, Reiter `EFFECTS` | `js/app/stage-labels.js`, `js/app/effect-guide.js` |

`test/effect-guide.test.mjs` prüft, dass kein Effekt ohne Urteil, Technik und Text bleibt und dass App und Bewertung dasselbe sagen.

## Die drei Urteile

| Schild | Bedeutung |
| :--- | :--- |
| `REAL` | Der Originalrechner könnte den Effekt fast so zeigen, mit 50 oder 25 Bildern je Sekunde |
| `NEAR` | Er ginge gröber, langsamer oder mit weniger Farben |
| `FANTASY` | In dieser Form ginge er nicht, nur als viel einfacherer Verwandter |

Sie gelten der Fassung „Chiptunes Fantasy“. `EXACT` ist kein Urteil, sondern eine Herkunft: Das Wort bleibt den Fassungen vorbehalten, die wirklich mit den Mitteln des Originals gebaut sind.

## Die Exact-Fassungen

Der Schalter `EXACT` auf der Bühne, die Taste `X` und die Auswahl im Reiter `EFFECTS` tauschen die Fassung. Der vorderste Effekt macht in der anderen weiter, so lassen sich beide vergleichen. Im Rundgang bleibt derselbe Effekt stehen. Wer die Demo stoppt und neu startet, bekommt wieder die Show von Chiptunes Fantasy. Auf Maschinen ohne Exact-Fassungen gibt es den Schalter nicht.

**Ein Effekt nach dem anderen.** Exact-Parts stapeln sich nicht, sie laufen nacheinander wie in einer echten Demo. Jeder kommt einmal dran, bevor sich einer wiederholt. Gewechselt wird auf der Eins, und ein neues Stück beginnt mit seiner Ansage.

**Der Chip setzt die Grenzen, nicht die Disziplin.** Ein Exact-Effekt malt keine Pixel. Er schreibt in Bildspeicher, Farb-RAM, Zeichensatz und Register eines kleinen VIC-II, und nur der malt. Was der Chip nicht kann, kann deshalb auch kein Effekt. Die Bildrate kommt aus der Rechnung in [dse_hardware_feasibility.md](dse_hardware_feasibility.md).

| Geprüft | Nicht geprüft |
| :--- | :--- |
| 320 × 200 Pixel, zwei bis vier Farben je Feld, acht Sprites je Zeile | Zyklengenaue Abläufe und Bad Lines |
| Bildrate wie in der Registry | Ob die Rechenzeit auf einem echten C64 reicht, sie ist überschlagen |
| Je Bild nicht mehr geänderte Bytes, als der 6510 in der Zeit schreiben kann | Speicherplatz für alle Teile zugleich |

Ein C64-Programm ist eine Exact-Fassung also nicht. Sie zeigt, wie eines aussehen könnte.

## Der Rundgang

`[ SHOW ALONE ]` im Text oder die Taste `S` holt einen Effekt allein auf die Bühne. Dort bleibt er, auch über das nächste Stück hinweg. `<` und `>` gehen zum nächsten Exponat, und der Text geht mit. Zurück zur Show führen `[ BACK TO SHOW ]` und noch einmal `S`. Wer die Demo stoppt und neu startet, bekommt immer die ganze Show.

Ein Exponat von einem anderen Rechner schaltet erst die Maschine um und startet dort ein Stück, denn ohne Musik bleibt die Bühne dunkel.

## Fahrplan

| Version | Inhalt |
| :--- | :--- |
| `v1.9.0` ✓ | Urteile, Techniken, Schilder auf der Bühne, Reiter `EFFECTS` |
| `v1.9.1` ✓ | Einen Effekt auswählen, allein zeigen und festhalten, mit einem Griff zurück zur Show |
| `v1.9.2` ✓ | Exact-Fassungen der 14 Effekte, die auf dem C64 laufen, und der Umschalter |
| `v1.9.3`, `v1.9.4` | Exact-Fassungen für Amiga und Atari ST |
| ab `v1.9.5` | Geschichte der Techniken mit Quellen |
| `v2.0.0` | Rund zwölf gut belegte Exponate, der Rest mit Kurztext |
