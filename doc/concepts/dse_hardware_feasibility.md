# Ginge das auf der echten Maschine?

Bewertung aller Demo-Effekte (DSEs), Stand `v1.9.4`. Die Frage: Könnte ein Coder jeden Effekt für sich, ohne die anderen Ebenen, auf dem Originalrechner zeigen, während die Musik spielt?

## Kurzfassung

| Rechner | ✅ Ja | 🟡 Mit Abstrichen | ❌ Nicht in dieser Form |
| :--- | ---: | ---: | ---: |
| C64 (11 Effekte) | 3 | 5 | 3 |
| Amiga 500 (12 Effekte) | 7 | 5 | 0 |
| Atari ST (12 Effekte) | 7 | 4 | 1 |
| `Starfield`, `Copperbars`, `TrackPresenter` auf allen drei Rechnern | 9 | 0 | 0 |

- **Alles, was von der Palette, von Rasterzeilen oder von fertigen Bildern lebt, geht.** Dafür sind diese Maschinen gebaut.
- **Was jede Zelle des Bildes in jedem Bild neu rechnet, geht nicht.** Der C64 hat je Bild etwa einen Taktzyklus pro Zelle, Plasma, Feuer und Tunnel brauchen 20 bis 45. Die Julia-Mengen bräuchten auf dem ST drei Sekunden je Bild.
- **Dazwischen fehlt meist der Faktor 2 bis 10.** Das holt man mit größeren Zellen, 17 statt 50 Bildern je Sekunde oder weniger Farben herein.

Die Urteile sind gerechnet und nicht auf echter Hardware ausprobiert. Für den C64 gibt es seit `v1.9.2` zu jedem Effekt eine Exact-Fassung, die nach der Spalte „So ginge es“ gebaut ist. Beim Bauen haben sich drei Bildraten geklärt: Stern 12,5, Tunnel 17 und Feuer 25 Bilder je Sekunde. Seit `v1.9.3` gilt dasselbe für den Amiga. Dort schaffen das Innere von Paula und der Parallax-Boden 50 Bilder, weil der Copper nur Zeiger und Farben setzt, und der Höhenflug 17. Mit `v1.9.4` ist der Atari ST dazugekommen. Seine Burg läuft mit 25 Bildern, nur ihr Licht mit 50, und die Bobs bleiben auch im Climax bei 25, denn dort zeigen sie den Trick der „unbegrenzten Bobs“.

Seit `v1.9.0` stehen sie auch in der App, auf den Schildern der Bühne und im Reiter `EFFECTS`. Urteil und Bildrate kommen aus `js/visuals/dse/registry.js`, die Sätze aus `js/content/effects.js`. `npm test` prüft, dass beide mit den Tabellen hier übereinstimmen.

| Hier | In der App |
| :--- | :--- |
| ✅ | `REAL` |
| 🟡 | `NEAR` |
| ❌ | `FANTASY` |

## Was die Urteile bedeuten

- ✅ **Ja:** Bild und Bewegung bleiben, mit 50 oder 25 Bildern je Sekunde. Höchstens Kleinigkeiten fallen weg. 25 Bilder gelten als volle Leistung, damit läuft auch „State of the Art“ von Spaceballs [1].
- 🟡 **Mit Abstrichen:** Der Effekt bleibt klar erkennbar, wird aber gröber, langsamer, kleiner oder ärmer an Farben.
- ❌ **Nicht in dieser Form:** Selbst mit viermal so großen Zellen und nur 17 Bildern je Sekunde passt die Rechnung nicht in die Zeit. Das ist der Fall, sobald sie mehr als zwölf Bildzeiten dauert. Es bleibt ein viel gröberer Verwandter oder ein vorgerechneter Film.

## Wie gemessen und gerechnet wurde

Angenommen sind Serienmaschinen mit PAL-Bild und eine Bühne von 320 Pixeln Breite. Im Browser ist sie oft breiter, das zählt hier nicht.

| | C64 | Amiga 500 | Atari 1040 STFM |
| :--- | :--- | :--- | :--- |
| Prozessor | 6510, 0,985 MHz | 68000, 7,09 MHz | 68000, 8 MHz |
| Taktzyklen je Bild | 19 656 [2] | rund 142 000 | 160 256 [3] |
| Davon frei | rund 17 000 nach Bad Lines [4] und Musik | je nach Bitplanes, dazu der Blitter | rund 150 000 nach Musik |
| Hilfe | 8 Sprites je Zeile [5], Zeichensätze, Rasterinterrupt | Blitter, Copper, 8 Sprites, freies Scrolling | Timer B, sonst nichts |
| Farben | 16 feste, je Feld 2 bis 4 | 32 je Zeile, 64 mit EHB, aus 4096 | 16 je Zeile aus 512, mit Tricks 48 [6] |
| Speicher | 64 KB | 1 MB | 1 MB |

`node tools/dse-hardware-profile.mjs` misst jeden Effekt für sich in der Auflösung seines Rechners: belegte Fläche, geänderte Pixel je Bild, Farben je Zeile und, auf dem C64, wie viele Felder von 8 × 8 Pixeln in einen Grafikmodus passen. Dass sich alle Multicolor-Felder eine Hintergrundfarbe teilen, prüft das Werkzeug nicht.

Der Rechenbedarf ist ein Überschlag aus der Zahl der Zellen, Punkte oder Linien und den Taktzyklen einer knappen Assemblerschleife. Er kann um ein Drittel danebenliegen. An den Urteilen ändert das kaum etwas, an den Bildraten schon. Wo in der Spalte `Bilder/s` zwei Zahlen stehen, liegt der Effekt dazwischen.

| Effekt | Arbeit je Bild | Taktzyklen | Bildzeiten |
| :--- | :--- | ---: | ---: |
| `AtariJuliaCycler` | 8 000 Zellen, im Mittel 11,6 Schritte mit je drei Multiplikationen | 24 000 000 | 150 |
| `C64FireWall` | 13 440 Hitzezellen | 600 000 | 36 |
| `ChunkyPlasma` | 16 000 Zellen aus vier Wellen | 480 000 | 28 |
| `C64RasterTunnel` | 16 000 Zellen, aus Tabellen gelesen | 320 000 | 19 |
| `AtariMetaBlobs` | 25 000 Additionen, 12 000 Zellen mit Licht | 1 500 000 | 10 |
| `AtariPondRipples` | 7 168 Wasserfelder, 14 400 Bildzellen | 1 500 000 | 10 |
| `AmigaVoxelHills` | 160 Strahlen mit 105 Schritten | 840 000 | 6 |
| `C64SineScroller` | 320 Spalten mit 29 Pixeln | 93 000 | 6 |
| `AmigaRotoZoomer` | 20 480 Zellen, dazu die Umrechnung in Bitplanes | 700 000 | 5 |
| `C64VectorStar` | 14 Ecken, 24 Flächen, 9 000 Pixel | 75 000 | 4 bis 5 |
| `C64DanceFloor` | 3 600 Bytes in kurzen Stücken | 47 000 | 3 |
| `AtariDotTorus` | 1 440 Punkte | 450 000 | 3 |
| `AtariFlatShadedTrio` | 72 Ecken, 11 500 Pixel in Dither | 380 000 | 3 |
| `AtariBobs` | 48 Bobs, im Climax 94 | 190 000 bis 370 000 | 1,3 bis 2,5 |

## C64

| Effekt | Urteil | Bilder/s | So ginge es | Was fehlt oder wegfällt |
| :--- | :---: | ---: | :--- | :--- |
| `C64BorderRasters` | ✅ | 50 | Rasterbalken in jeder Zeile, acht Sprites im geöffneten Rahmen | Zyklengenau zu programmieren. Wo der Rahmen offen ist, kommen die Balken aus `$D021` statt `$D020` |
| `C64RetroSunset` | ✅ | 50 | Himmel über `$D021`, Sonne aus Sprites, Wasser über `$D016` | Die Strahlen im Climax fehlen. Die Palmen müssen Sprites sein, sonst wackeln sie mit dem Wasser |
| `C64CastleFireworks` | ✅ | 25 | Fertiges Bild, Fledermäuse als Sprites, rund 350 Funkenpunkte aus vorgerechneten Bahnen mit 25 Bildern | Ein Zehntel der Felder hat zu viele Farben und braucht einen Grafiker. Funken im selben Feld teilen sich die Farbe |
| `SidSiliconBg` | 🟡 | 25 | Messplatz auf einem Textbildschirm: Oszilloskope aus 156 eigenen Zeichen, Register als Zahlen | Der Schaltplan. Ein Fünftel seiner Felder ist selbst mit FLI zu bunt |
| `C64RasterRoad` | 🟡 | 25 | Straße Zeile für Zeile aus Tabellen, Wagen und Bäume als Sprites | 25 Bilder und weniger Dinge am Rand, weil in einer Zeile nur acht Sprites stehen |
| `C64DanceFloor` | 🟡 | 17 | Boden in Multicolor, Farben über das Farb-RAM, Lichtflecken als Sprites | Rund 17 Bilder. Ferne Platten teilen sich ein Farbfeld und leuchten nicht mehr einzeln |
| `C64VectorStar` | 🟡 | 12,5 | Gefüllte Vektoren mit Doppelpuffer, dahinter Rasterbalken | 12,5 statt 25 Bilder, drei Farben für den Körper und kein schwarzer Umriss |
| `C64SineScroller` | 🟡 | 50 | Buchstaben im Zeichensatz, in Schritten von 8 Pixeln versetzt, Farben aus Rasterzeilen | Die Welle Pixelspalte für Pixelspalte schafft nur 8 bis 10 Bilder. In 8er-Schritten sind es 50 |
| `ChunkyPlasma` | ❌ | 50 | Plasma aus 1 000 Zeichen mit geditherten Mustern, das läuft mit 50 Bildern | Die Zellen sind dann 16-mal so groß wie hier |
| `C64RasterTunnel` | ❌ | 17 | Tunnel aus einer Tabelle für 40 × 25 Felder mit 17 Bildern | Kacheln und Kurven werden grob, weiche Übergänge fehlen |
| `C64FireWall` | ❌ | 25 | Feuer auf 40 × 21 Zeichen mit 25 Bildern | Feine Zungen, Glut und Spiegelung am Boden fehlen |

Die drei Absagen haben denselben Grund. Dem 6510 reicht die Zeit eines Bildes nicht einmal, um den Bildspeicher zu löschen [7]. Ein volles Bild in jedem Durchlauf neu zu rechnen, bleibt ihm verschlossen.

## Amiga 500

| Effekt | Urteil | Bilder/s | So ginge es | Was fehlt oder wegfällt |
| :--- | :---: | ---: | :--- | :--- |
| `AmigaRetroSunset` | ✅ | 50 | Copper-Himmel, zwei Playfields je Bildzone, die Sonne aus sechs Sprites, Wasser mit negativem Modulo und Versatz je Zeile | Der weiche Hof um die Sonne. Die Wolken haben vier statt acht Töne |
| `AmigaCastleFireworks` | ✅ | 25 | Burg als Bild in 64 Farben mit EHB, Schein der Raketen über die Palette, rund 1 000 Funkenpunkte aus vorgerechneten Bahnen mit 25 Bildern | Wolken und Spiegelbild im See stehen still, nur die Wellen bewegen sich. Die halbe Palette ist bloß halbhell |
| `AmigaTechTech` | ✅ | 50 | Der Copper setzt Lage und Versatz je Zeile, das Chrom ist eine gedrehte Palette, der Schatten die halbhelle sechste Bitplane | 31 statt 64 Stufen im Chrom |
| `AmigaTwister` | ✅ | 50 | Vorgerechnete Zeilen für 128 Winkel, der Copper wählt je Zeile eine aus. Der Prozessor hat fast frei | Rund 300 KB Tabellen für drei Querschnitte. Die Balken atmen nicht mehr mit der Stimme |
| `AmigaBoingBall` | ✅ | 50 | Ein eigenes Playfield, das nur verschoben wird, die Drehung aus 24 fertigen Bildern | Sechs statt 28 Farben, keine Nachbilder und keine Funken. Die Bilder brauchen rund 130 KB |
| `AmigaCube` | ✅ | 25 | Der Blitter zieht Linien und füllt sechs Bitplanes mit gerade noch 25 Bildern | Mit EHB ist die sechste Plane nur halbhell: weniger eigene Farben für den Kern. Lichtverlauf und Schatten fallen weg |
| `AmigaVectorBalls` | ✅ | 25 | 56 Blitter-Objekte in 16 Farben mit 25 Bildern, ihr Spiegelbild über negatives Modulo | Drei statt zwölf Töne je Ball und kleinere Bälle. Das Spiegelbild ersetzt den Schatten |
| `PaulaSiliconBg` | 🟡 | 50 | Moiré aus zwei verschobenen Ringbildern, Spiegelboden über Modulo, Türme aus acht Sprites | Harte statt weicher Ringe. Die Türme spiegeln sich nicht |
| `KefrensCheckerboard` | 🟡 | 50 | Schachbrett aus dem Copper, Balken im Wettlauf mit dem Strahl in einen Zeilenpuffer | Vier Balken brauchen zwei Zeilen Zeit, also halbe Zeilenauflösung. Je zwei teilen sich drei Töne |
| `AmigaParallaxGround` | 🟡 | 50 | Zwei Playfields mit eigenem Versatz je Zeile, neun Streifen im Wechsel darauf, ihre Farben lädt der Copper | Jeder Streifen ragt nur über den vorigen und hat sieben Farben. Der Wind bewegt ihn nur als Ganzes |
| `AmigaRotoZoomer` | 🟡 | 25 | Drehzoomer mit Zellen von 4 × 4 Pixeln in 15 Farben und 25 Bildern | In Zellen von 2 × 2 Pixeln wären es nur etwa 10 Bilder. Das zweite Fenster im Climax fällt weg |
| `AmigaVoxelHills` | 🟡 | 17 | 80 Strahlen, rund 50 Schritte in die Tiefe, 15 Farben, jede Zeile doppelt | Grobe Zellen und 17 Bilder, drei Töne je Geländeart. Der Dunst hängt an der Bildzeile statt an der Entfernung |

## Atari ST

| Effekt | Urteil | Bilder/s | So ginge es | Was fehlt oder wegfällt |
| :--- | :---: | ---: | :--- | :--- |
| `AtariRetroSunset` | ✅ | 50 | Vier Farbzonen über den Timer B. Je Bild ändert sich nur 1 % der Pixel | Nichts Wesentliches |
| `AtariEnchantedCastle` | ✅ | 25 | Fertiges Bild in 16 Farben, das Licht darin kommt mit 50 Bildern aus der Palette. Gezeichnet werden nur Wolken, Polarlicht, Funken und Schnee | 25 statt 50 Bilder für alles Gezeichnete |
| `AtariLaserGrid` | ✅ | 50 | Nur Spalten im Speicher, 16 neue Farben je Zeile machen die Fahrt | In Kurven müssen Zeilen seitlich versetzt werden, dafür liegen sie in 16 Lagen bereit: rund 300 KB |
| `YmSiliconBg` | ✅ | 25 | Kurven aus den Registern des YM2149, die man auf dem ST zurücklesen kann. Impulse nur über die Palette | 25 statt 50 Bilder für die Kurven |
| `AtariLineRibbons` | ✅ | 50 | Neue Linie ziehen, älteste löschen, der Rest ist Farbwechsel | Wo sich Bänder kreuzen, reißt das Löschen kleine Lücken. Ein Beat hellt das ganze Band auf, statt hindurchzulaufen |
| `WireframeMorph` | ✅ | 25 | 144 Kanten mit 25 Bildern, gezogen in ein zweites Bild, während das erste zu sehen ist | Der Draht ist überall nur einen Pixel dick. Mit dem inneren Gitter wird es trotzdem knapp |
| `AtariBobs` | ✅ | 25 | Fertige Bobs in allen Größen und Lagen, rund 160 KB, 25 Bilder. Im Climax der Trick der „unbegrenzten Bobs“: acht Bilder im Wechsel, je Kette nur ein neuer Bob | Beim Trick liegt der neuste Bob immer vorn, auch wenn er hinten fliegt. Die Ketten wachsen und werden alle sieben Sekunden wieder kurz |
| `AtariDotTorus` | 🟡 | 17 | 1 440 Punkte aus Tabellen. Die hellere Farbnummer gewinnt, das spart das Sortieren | 17 statt 50 Bilder. Mit 50 wären es rund 500 Punkte |
| `AtariFlatShadedTrio` | 🟡 | 17 | Gefüllte Vektoren ohne Blitter, Himmel und Boden aus einem einzigen Farbregister | 17 statt 50 Bilder, oder kleinere Körper mit 25 |
| `AtariMetaBlobs` | 🟡 | 17 | Zellen von 4 × 4 Pixeln mit fertigen Rastermustern, 16 neue Farben alle zwei Zeilen | 17 Bilder und ein grober Rand |
| `AtariPondRipples` | 🟡 | 17 | Wasser auf 64 × 28 Feldern, Bildzellen von 4 × 2 Pixeln | 17 Bilder und weniger kleine Wellen |
| `AtariJuliaCycler` | ❌ | 25 | Ein Film aus 200 fertigen Bildern. Jede Menge ist punktsymmetrisch, es reicht also die obere Hälfte, zusammen knapp 800 KB. Dazu die Farbkreise in voller Geschwindigkeit | Etwa acht Sekunden Rundreise, danach geht es zurück. Eine ganze Runde dauert im Browser 40 bis 60 Sekunden |

## Universelle Effekte

| Effekt | C64 | Amiga | Atari ST | Anmerkung |
| :--- | :---: | :---: | :---: | :--- |
| `Starfield` | ✅ | ✅ | ✅ | 72 Sterne auf dem C64, 180 auf dem Amiga und 120 auf dem ST passen in eine Bildzeit. Die Schweife brauchen zwei, nur der Amiga bekommt sie mit getauschten Bitplanes geschenkt |
| `Copperbars` | ✅ | ✅ | ✅ | Eine Farbe je Zeile, dafür gibt es Rasterinterrupt, Copper und Timer B. Das seitliche Zittern der Balken auf C64 und Amiga verschwindet im Rahmen |
| `TrackPresenter` | ✅ | ✅ | ✅ | Fertige Buchstaben, Pegel und Farbbalken, das schafft jeder der drei Rechner nebenbei |

`LimitBar` ist abgeschaltet, `VoidElement` zeichnet nichts.

## Woher der Effekt die Musik kennt

Im Browser meldet die Emulation den Pegel jeder Stimme. Auf der echten Maschine muss das die Abspielroutine leisten:

- **C64:** Die Register des SID lassen sich nicht zurücklesen, nur Welle und Hüllkurve der dritten Stimme (`$D41B`, `$D41C`). Der Player führt also Schattenregister und rechnet die Hüllkurven der anderen Stimmen mit.
- **Amiga:** Auch Paula verrät nichts. Der Player kennt aber Sample, Tempo und Lautstärke und kann den Pegel aus einer Tabelle holen.
- **Atari ST:** Die Register des YM2149 sind lesbar. Lautstärke und Ton stehen dort im Klartext.

Das kostet wenig, muss aber eingeplant sein.

## Warum das nur für einzelne Effekte gilt

Der Scene DJ legt Hintergrund, Boden und Vordergrund übereinander. Auf der echten Maschine teilen sie sich eine Bildzeit und eine Palette. Drei Ebenen, die jede für sich 16 Farben je Zeile brauchen, zeigt kein ST in Bewegung. Zwei rechnende Effekte zugleich schafft keiner der drei Rechner.

Zusammen gehen am ehesten Effekte, die fast nur Farben laden, mit einem, der rechnet. Das `AtariLaserGrid` etwa verträgt sich mit dem `Starfield`.

## Quellen

Gemessen ist nur der Effekt im Browser. Die Taktzyklen der Schleifen sind eigene Schätzungen. Hardwarewerte ohne Nummer stehen in den Handbüchern der Rechner, die Zeiten von [Copper](https://discmaster.textfiles.com/file/18/Amiga%20Developer%20CD%20v2.1.iso/Reference/HTML/Hardware_Manual_guide/node0049.html?html=true), [Bitplanes](https://discmaster.textfiles.com/file/18/Amiga%20Developer%20CD%20v2.1.iso/Reference/HTML/Hardware_Manual_guide/node012B.html?html=true) und [Blitter](https://amigadev.grimore.org/Hardware_Manual_guide/node012a.html) zum Beispiel im Amiga Hardware Reference Manual. Wie „unbegrenzte Bobs“ auf dem ST funktionieren, beschreibt [Arnaud Carré](https://arnaud-carre.github.io/2024-09-08-4ktribute).

1. [State of the Art, Demo Profile](https://marincomics.com/sota/): Ziel war ein neues Bild in jedem zweiten Halbbild, also 25 je Sekunde.
2. [C64-Wiki, Raster time](https://www.c64-wiki.com/wiki/raster_time): 63 Zyklen mal 312 Zeilen.
3. [Atari-Forum](https://www.atari-forum.com/viewtopic.php?p=80702): Zyklen je Bild bei 50 Hz.
4. [Dustlayer, Hardware Basics Part 2](https://dustlayer.squarespace.com/c64-architecture/2013/5/7/hardware-basics-part-2-a-complicated-relationship): Jede achte Zeile verliert 40 ihrer 63 Zyklen an den VIC-II.
5. [Christian Bauer, VIC-Article](https://cebix.net/VIC-Article.txt).
6. [AtariAge, 16 color limitations and tricks](https://forums.atariage.com/topic/289844-atari-st-16-color-limitations-and-tricks/): Spectrum 512 wechselt die Palette mitten in der Zeile.
7. [Linus Åkesson, Perpetual Fragility](https://www.linusakesson.net/scene/perpetual-fragility/index.php).
