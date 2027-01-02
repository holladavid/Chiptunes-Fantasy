# Das Effekte-Museum

Ziel: Jeder Demo-Effekt ist ein Exponat, das man auswählen, ansehen und verstehen kann. Seit `v2.0.0` steht dafür das *Demo Museum* mit zwölf Exponaten, `#/museum`. Alle anderen Effekte liegen im Depot, dem Reiter `EFFECTS` im Archiv.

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
| Wer damit anfing, mit Quellen | `js/content/histories.js`, gezeichnet von `js/app/effect-history.js` |
| Was wir dafür gelesen und weggelassen haben | [effect-sources.md](../museum/effect-sources.md) |
| Dieselben Geschichten als Erzählung | Kapitel 12c in [Der SID singt zweimal](../books/Der-SID-singt-zweimal.md), Bilder aus `tools/book-screenshots.mjs` |
| Rechnung und Quellen zu den Urteilen | [dse_hardware_feasibility.md](dse_hardware_feasibility.md) |
| Exact-Fassungen und die Modelle der Grafikchips | `exact/` unter `js/visuals/dse/c64/`, `amiga/` und `atari/`, angemeldet mit `exact()` in der Registry |
| Welche Besetzung auf die Bühne kommt | `js/visuals/dse/casts.js` |
| Schilder auf der Bühne, Reiter `EFFECTS` | `js/app/stage-labels.js`, `js/app/effect-guide.js` |
| Die zwölf Exponate: Effekt, Rechner, Musik und Texte | `js/content/exhibits.js` |
| Vergleich am Schieber, Röntgenblick, Monitore der Halle | `js/visuals/museum/` |
| Halle, Tafel, Rundgang und Adressen | `js/app/museum.js`, `museum-view.js`, `museum-tour.js`, `css/museum.css` |

`test/effect-guide.test.mjs` prüft, dass kein Effekt ohne Urteil, Technik und Text bleibt und dass App und Bewertung dasselbe sagen.

## Die drei Urteile

| Schild | Bedeutung |
| :--- | :--- |
| `REAL` | Der Originalrechner könnte den Effekt fast so zeigen, mit 50 oder 25 Bildern je Sekunde |
| `NEAR` | Er ginge gröber, langsamer oder mit weniger Farben |
| `FANTASY` | In dieser Form ginge er nicht, nur als viel einfacherer Verwandter |

Sie gelten der Fassung „Chiptunes Fantasy“. `EXACT` ist kein Urteil, sondern eine Herkunft: Das Wort bleibt den Fassungen vorbehalten, die wirklich mit den Mitteln des Originals gebaut sind.

## Die Exact-Fassungen

Der Schalter `EXACT` auf der Bühne, die Taste `X` und die Auswahl im Reiter `EFFECTS` tauschen die Fassung. Der vorderste Effekt macht in der anderen weiter, so lassen sich beide vergleichen. Im Rundgang bleibt derselbe Effekt stehen. Wer die Demo stoppt und neu startet, bekommt wieder die Show von Chiptunes Fantasy.

**Ein Effekt nach dem anderen.** Exact-Parts stapeln sich nicht, sie laufen nacheinander wie in einer echten Demo. Jeder kommt einmal dran, bevor sich einer wiederholt. Gewechselt wird auf der Eins, und ein neues Stück beginnt mit seiner Ansage.

**Der Chip setzt die Grenzen, nicht die Disziplin.** Ein Exact-Effekt malt keine Pixel. Er schreibt in Bildspeicher und Register eines kleinen Modells, und nur das malt. Was der Chip nicht kann, kann deshalb auch kein Effekt. Die Bildrate kommt aus der Rechnung in [dse_hardware_feasibility.md](dse_hardware_feasibility.md).

| | C64 | Amiga | Atari ST |
| :--- | :--- | :--- | :--- |
| Modell | `vic-screen.js`: VIC-II mit Farb-RAM, Zeichensatz und Registern je Rasterzeile | `ocs-screen.js`: Denise und Copper mit Playfields, 32 Farbregistern und Copperliste | `shifter-screen.js`: Shifter und Timer B mit 16 Farbregistern |
| Bild | 320 × 200 Pixel, zwei bis vier Farben je Feld | 320 × 256 Pixel, höchstens sechs Bitplanes, EHB oder zwei Playfields | 320 × 200 Pixel in 16 Farben, die jede Zeile neu geladen werden dürfen. Umschalten zwischen mehreren Bildern |
| Sprites | acht je Zeile | acht Kanäle mit 16 Pixeln, je zwei teilen sich drei Farben | keine, und auch kein Scrolling |
| Geprüft | geänderte Bytes je Bild gegen die Zeit des 6510 | höchstens 16 Copper-Befehle je Zeile, geänderte Worte je Bild gegen die Zeit des Blitters | geänderte Pixel und Farben kosten höchstens die halbe Zeit des 68000, die andere Hälfte bleibt zum Rechnen |

Nicht geprüft sind zyklengenaue Abläufe, der Streit um den Bus und der Platz für alle Teile zugleich. Ob die Rechenzeit auf einer echten Maschine reicht, ist überschlagen. Ein Programm für den Originalrechner ist eine Exact-Fassung also nicht. Sie zeigt, wie eines aussehen könnte.

**Dieselben Regeln.** Die meisten Fassungen für Amiga und Atari ST übernehmen Bewegung, Farbwelten und die Antwort auf die Musik von der großen Fassung. Farbe und Lage gehen beim Umschalten aber nicht mit, jede Fassung hat ihren eigenen Stand.

## Die Geschichten

Eine Geschichte ist eine kurze Zeitleiste. Sie gehört zu einer Technik und erscheint bei jedem Effekt, der diese Technik zeigt. Hat eine einzelne Demo selbst Geschichte geschrieben wie der Boing Ball, gehört sie zum Effekt. Unten im Reiter `EFFECTS` führt `STORIES` zu allen, geordnet nach ihrer ältesten Spur.

Jeder Eintrag trägt eine von drei Stufen und nennt seine Quellen:

| Stufe | Bedeutung |
| :--- | :--- |
| `BELEGT` | Die Quelle ist von damals, kommt von den Beteiligten, oder mehrere Quellen sagen dasselbe |
| `ÜBERLIEFERT` | Es steht nur an einer Stelle oder ist eine spätere Erinnerung |
| `UNKLAR` | Wir haben nichts gefunden, oder die Quellen passen nicht zusammen |

Was offen ist, gehört dazu. Ein Eintrag „Offen“ am Ende sagt, was wir nicht herausgefunden haben. Er ist zugleich eine Einladung an alle, die es besser wissen.

Wer eine Geschichte ergänzt, schreibt sie mit eigenen Worten, trägt jede Quelle in `sources` ein und hält in [effect-sources.md](../museum/effect-sources.md) fest, was sie hergibt. `test/effect-history.test.mjs` prüft, dass keine Angabe ohne Stufe und Quelle bleibt.

## Das Demo Museum

**Die Halle** (`#/museum`, Taste `E`) zeigt zwölf Monitore in der Reihenfolge ihrer ältesten Spur. Auf jedem läuft die Exact-Fassung zur Musik, die gerade spielt. Gezeichnet wird reihum und höchstens drei Millisekunden je Bild. Der Monitor, vor dem man steht, läuft mit voller Bildrate.

**Der Raum** (`#/museum/boing-ball`) hat eine Bühne und eine Tafel. Auf der Bühne stehen zwei Ansichten nebeneinander, getrennt durch einen Schieber:

| Ansicht | links | rechts |
| :--- | :--- | :--- |
| `COMPARE` | Fassung von Chiptunes Fantasy | Exact-Fassung |
| `X-RAY` | Exact-Fassung | was sie im Speicher hat |

Beide laufen zur selben Musik und in derselben Auflösung. Steht die Musik, steht das Bild. Wer schon Musik hört, behält sie. Nur wenn der Rechner wechselt oder Stille herrscht, spielt das Stück zum Exponat.

**Der Röntgenblick** (`js/visuals/museum/xray.js`) liest die Modelle der Grafikchips und kann deshalb jede Exact-Fassung durchleuchten, nicht nur die zwölf. Blau ist der Bildspeicher, violett das hintere Playfield, orange sind Sprites und der Ausschnitt, den der Amiga zeigt. Am Rand stehen die Farbregister Zeile für Zeile. Vier Ansichten gibt es: `memory`, `codes` für Zeichen auf dem C64, `planes` für Bitplanes und `pages` für Effekte mit mehreren Bildern im Speicher. Was er zeigt, ist unser Modell und kein Abbild eines echten Speichers: Ein Playfield steht dort mit einem Byte je Pixel, und die Zahl der Registerzugriffe zählt nur, was während des Bildaufbaus geschieht.

**Der Rundgang** führt in zehn Minuten durch alle zwölf. Das Drehbuch steht in `museum-tour.js`, die Untertitel sind die Texte der Tafel. Deshalb hat keiner mehr als 190 Zeichen. Steht die Musik, wartet der Rundgang.

**Ein neues Exponat** braucht eine Geschichte in `histories.js`, einen Effekt mit Exact-Fassung und einen Eintrag in `exhibits.js`, einsortiert nach dem Jahr. `test/museum.test.mjs` sagt, was noch fehlt.

## Ein Effekt allein auf der Bühne

`[ SHOW ALONE ]` im Text oder die Taste `S` holt einen Effekt allein auf die Bühne. Dort bleibt er, auch über das nächste Stück hinweg. `<` und `>` gehen zum nächsten Exponat, und der Text geht mit. Zurück zur Show führen `[ BACK TO SHOW ]` und noch einmal `S`. Wer die Demo stoppt und neu startet, bekommt immer die ganze Show.

Ein Exponat von einem anderen Rechner schaltet erst die Maschine um und startet dort ein Stück, denn ohne Musik bleibt die Bühne dunkel.

## Fahrplan

| Version | Inhalt |
| :--- | :--- |
| `v1.9.0` ✓ | Urteile, Techniken, Schilder auf der Bühne, Reiter `EFFECTS` |
| `v1.9.1` ✓ | Einen Effekt auswählen, allein zeigen und festhalten, mit einem Griff zurück zur Show |
| `v1.9.2` ✓ | Exact-Fassungen der 14 Effekte, die auf dem C64 laufen, und der Umschalter |
| `v1.9.3` ✓ | Exact-Fassungen der 15 Effekte, die auf dem Amiga laufen |
| `v1.9.4` ✓ | Exact-Fassungen der 15 Effekte, die auf dem Atari ST laufen. Damit ist die Sammlung vollständig |
| `v1.9.5` ✓ | Die ersten vier Geschichten: Rasterbalken, Sine-Scroller, Boing Ball, unbegrenzte Bobs |
| `v1.9.6` ✓ | Drei weitere Geschichten: offener Rahmen, Tech-Tech, Kefrens Bars. Die Quellen aus `v1.9.5` nachgelesen und die Texte berichtigt |
| `v1.9.7` ✓ | Fünf weitere Geschichten: Sternenfeld, Vektorbälle, Plasma, Glenz, Drehzoomer. Damit sind es zwölf |
| `v1.9.8` ✓ | Kapitel 12c zur Geschichte der Demo-Effekte im Buch, auf Grundlage dieser zwölf und mit Bildern aus unseren Fassungen. Sechs Quellen nachgelesen |
| `v2.0.0` ✓ | Das Demo Museum: Halle, zwölf Räume mit Vergleich und Röntgenblick, Adressen, geführter Rundgang |

Was danach kommen könnte, noch ohne Reihenfolge:

- Weitere Exponate: Feuer, Tunnel, Voxel-Landschaft, Twister. Die Effekte und Exact-Fassungen gibt es, die Geschichten fehlen.
- Die Tafeln auf Englisch.
- Dieselbe Technik auf einem anderen Rechner, mit einem Griff: Rasterbalken auf dem C64, dem Amiga und dem ST.
- Der Röntgenblick auch im Depot, für alle 44 Exact-Fassungen.
- Zum Selbermachen: Regler für Balkenzahl, Wellen oder Bobs und die Rechenzeit, die es kostet.
