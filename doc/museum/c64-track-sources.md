# C64-Trackkuration: Quellen und redaktionelle Entscheidungen

## Umfang und Primärquellen

Die recherchierte C64-Sammlung umfasst nach Wave 3 **82 Einträge**: 81 Musikstücke und eine eigens erzeugte SID-Emulationstestdatei. Davon entfallen 65 Einträge auf Games, drei auf Musicdisks, 13 auf Demoscene und einer auf die Testsuite. Die 15 Wave-3-Neuzugänge aus der **High Voltage SID Collection #85** erweitern ausschließlich den Spielebereich. Die Testdatei ist kein historischer Soundtrack und kein HVSC-Rip.

Als Primärquellen dienten:

- die PSID-/RSID-Header der tatsächlich ausgelieferten lokalen Dateien,
- `C64Music/DOCUMENTS/STIL.txt` aus HVSC #85 für Komponistenzitate, Autorenschaft, Subsongtitel und musikalische Bezüge,
- `C64Music/DOCUMENTS/Songlengths.md5` aus HVSC #85 für sämtliche Subsonglängen,
- das offizielle HVSC-Versions-API unter <https://www.hvsc.c64.org/api/v1/version/7z>,
- die nachfolgend genannten externen Interviews und Demoscene-Datenbanken.

Die Integritätsdaten, Originalpfade und Songlängen der neun Wave-2-Neuzugänge stehen in der folgenden Tabelle. Die Museumstexte verlinken ihre Quellen direkt im Eintrag.

**Rechtehinweis:** Die öffentliche Verfügbarkeit einer SID-Datei in HVSC bedeutet weder Public Domain noch eine allgemeine Nutzungs-, Weitergabe- oder kommerzielle Lizenz. Die Rechte verbleiben bei den jeweiligen Inhabern. Die Sammlung wird hier als Provenienz- und Recherchequelle dokumentiert, nicht als pauschale Lizenzfreigabe.

## Wave 2: neun zusätzliche HVSC-Dateien

Alle Längen stammen direkt aus `C64Music/DOCUMENTS/Songlengths.md5` der HVSC #85. Die Schlüssel in `js/content/songlengths.js` folgen der Basename-Normalisierung des SID-Parsers. Bei *International Karate* beträgt die Hauptlänge damit exakt 645 Sekunden (10:45). *Fanta in Space* wurde anhand des lokalen SID-Headers und des tatsächlichen HVSC-Pfads Alexander Rotzsch (Fanta) zugeordnet, nicht Mahoney.

| Lokaler Pfad unter `tracks/c64/` | HVSC-#85-Pfad | Bytes | SHA-256 | Songlänge(n) |
|---|---|---:|---|---|
| `games/international-karate.sid` | [`/MUSICIANS/H/Hubbard_Rob/International_Karate.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/H/Hubbard_Rob/International_Karate.sid) | 4.734 | `4f0aabdc89fa6317b080f1ed5e7af9eae1f06d3a07bd8b768a3210b5404bd456` | 10:45 |
| `games/mutants.sid` | [`/MUSICIANS/G/Gray_Fred/Mutants.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/G/Gray_Fred/Mutants.sid) | 3.892 | `0e06eff3e65b52c5c936bc0a58c6f3eef73d4c50af5578e7493928ef7479791b` | 4:10 · 2:20 |
| `games/deflektor.sid` | [`/MUSICIANS/D/Daglish_Ben/Deflektor.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/D/Daglish_Ben/Deflektor.sid) | 4.081 | `606ad4cb19e29c060bb77a9b44253dee62d3d972724acb6cddf625fc2466d44d` | 2:51 |
| `games/cybernoid.sid` | [`/MUSICIANS/T/Tel_Jeroen/Cybernoid.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/T/Tel_Jeroen/Cybernoid.sid) | 4.734 | `5f96c242e7c9c7d61d4c4c7b8c58af4bb4cfe7dedce0c37ab10f869cda2b42a1` | 6:40 · 0:12 |
| `games/r-type.sid` | [`/MUSICIANS/H/Huelsbeck_Chris/R-Type.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/H/Huelsbeck_Chris/R-Type.sid) | 40.666 | `a03665c42e2aeb1a09bfd99b0f32089f8dc48169afd8c8ecfe26e75f70132a92` | 14 Subsongs |
| `demoscene/the-alibi.sid` | [`/MUSICIANS/L/Laxity/Alibi.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/L/Laxity/Alibi.sid) | 3.603 | `cce2ec4711fcd64de862e71e7d5004e427cdecadbce36f5395909768fa8a221d` | 3:16 |
| `demoscene/second-reality-part-1.sid` | [`/MUSICIANS/K/KB/2nd_Reality_part_1.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/K/KB/2nd_Reality_part_1.sid) | 3.545 | `542f3c15db6965ce658b4628f7bb7891591f1d00614b8d6d62e7a914201211d6` | 1:37 |
| `demoscene/fanta-in-space.sid` | [`/MUSICIANS/F/Fanta/Fanta_in_Space.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/F/Fanta/Fanta_in_Space.sid) | 51.325 | `7ce529688dfee0fdac9bd8cd22161d740706a80aaba1d8a6b4f252c07c04698b` | 2:56 |
| `demoscene/a-mind-is-born.sid` | [`/MUSICIANS/L/Lft/A_Mind_Is_Born.sid`](https://hvsc.brona.dk/HVSC/C64Music/MUSICIANS/L/Lft/A_Mind_Is_Born.sid) | 380 | `6d411c5f011d9a0578b8da03d6754eb13a0f1211a42c7b6d0984e2b9dd05ced4` | 2:16.527 |

Bei *R-Type* lautet die vollständige HVSC-Längenliste in Sekunden: `131, 36, 26, 54, 36, 62, 31, 20, 41, 31, 36, 19, 6, 8`. *A Mind Is Born* verwendet den exakten Datenbankeintrag `136,527` Sekunden; die 256 Bytes des ursprünglichen Intros und die 380 Bytes des HVSC-SID-Containers werden im Museumstext bewusst unterschieden.

## Wave 3: fünfzehn zusätzliche HVSC-Spieletitel

Alle 15 Dateien wurden aus HVSC #85 übernommen. Die MD5-Werte der tatsächlich ausgelieferten Bytes wurden gegen `C64Music/DOCUMENTS/Songlengths.md5` aufgelöst; die vollständigen Subsonglisten stehen in `js/content/songlengths.js`. Die beiden zuvor offenen Pfade für *Trap* und *Barbarian* sind damit ebenfalls bestätigt.

| Lokaler Pfad unter `tracks/c64/` | HVSC-#85-Pfad | Bytes | SHA-256 | MD5 |
|---|---|---:|---|---|
| `games/forbidden-forest.sid` | `/MUSICIANS/N/Norman_Paul/Forbidden_Forest.sid` | 3.238 | `8e16dbe5c862de7712122bff4826648acc8b73305af440c38c8761e34c87f901` | `c4fbd0b9c931ad16702c9f45e8384051` |
| `games/thing-on-a-spring.sid` | `/MUSICIANS/H/Hubbard_Rob/Thing_on_a_Spring.sid` | 3.929 | `d5eba8f59b78fc6eaa2375d6ac394acada19003fbb7551a74632e885615e48b4` | `c92e7aacd54e495db81abae1622cf8ee` |
| `games/yie-ar-kung-fu.sid` | `/MUSICIANS/G/Galway_Martin/Yie_Ar_Kung_Fu.sid` | 7.934 | `72b37d156005f44d9d8bd857b2ff64e388334419cab03880795ecef006e6c411` | `7c595d35bb4c06d9878d146ff1730206` |
| `games/green-beret.sid` | `/MUSICIANS/G/Galway_Martin/Green_Beret.sid` | 12.520 | `30a4d31f638ed90e6a600e94856c1a17af1fdb5e1e71cf75bfae8bc58275d8b0` | `76d18ca5404da004b8729b06fb706cea` |
| `games/spellbound.sid` | `/MUSICIANS/H/Hubbard_Rob/Spellbound.sid` | 4.221 | `ba8a8ad47c38611b30e6fd5ef403951707801980bc1a694b269ef2b5ec68df00` | `e709562bc609ba778be82fe561c6e7d6` |
| `games/warhawk.sid` | `/MUSICIANS/H/Hubbard_Rob/Warhawk.sid` | 4.065 | `a940570a5fa1a0b58ab64b051f2b8250e39a39f4179bfffbf69c1e412cfb1c5d` | `312c4545d75f058f8cd0c846d5ee8157` |
| `games/knucklebusters.sid` | `/MUSICIANS/H/Hubbard_Rob/Knucklebusters.sid` | 7.178 | `67490d1ecfa63488879d06e3cf621600b26b27aeff5518199c0c4dcc0e61e71a` | `e7c2ee739008d3d035a20d39ceefd115` |
| `games/trap.sid` | `/MUSICIANS/D/Daglish_Ben/Trap.sid` | 4.478 | `c8954d2020bbd3b3d7dd75a6e376057e36816591042275ae864ea8ff2c034e20` | `c43379003c52b8f76fbe729b991f41e7` |
| `games/driller.sid` | `/MUSICIANS/G/Gray_Matt/Driller.sid` | 3.438 | `ee7127188e6d4acf41503075895fd83ae3e19b37d0309219d126a2878b9031ac` | `fe11fc8b96d8540f7798f6aa9869d6ce` |
| `games/krakout.sid` | `/MUSICIANS/D/Daglish_Ben/Krakout.sid` | 6.142 | `9521efa1982da3746b6e825f074ce7b41df37dd3760e0a83ed7468ec40a30d1c` | `8a839dc0e6c0ccfcdbc6567ff93f8851` |
| `games/auf-wiedersehen-monty.sid` | `/MUSICIANS/H/Hubbard_Rob/Auf_Wiedersehen_Monty.sid` | 5.544 | `ff541ff1da53484d9e4a77e13541bfa853dbf4579e92c3df17e07e203a720195` | `1887c86a8a60ddbad5b904e3c1a87818` |
| `games/barbarian.sid` | `/MUSICIANS/J/Joseph_Richard/Barbarian.sid` | 7.742 | `c4eb468aa466b34de46dedbb166a0941b10adb3f20809f7cce670ab878071e6a` | `3d9d29fcf771f605579bb4bc7bd2e799` |
| `games/skate-or-die-intro.sid` | `/MUSICIANS/H/Hubbard_Rob/Skate_or_Die_intro.sid` | 16.847 | `96e571a5eba051c52734102e0d703b0b604e51df0ee7a0819d5d71c6287acd8c` | `7be7c5afced5be3b8243da063229e25d` |
| `games/times-of-lore.sid` | `/MUSICIANS/G/Galway_Martin/Times_of_Lore.sid` | 13.319 | `838c3b9a8d5fb49f43e10960c0ae6ae5b3a41ad8143d97dd8d7f5e731581b797` | `70e8b10a466faa34f9d62cd5b24008c8` |
| `games/tetris.sid` | `/MUSICIANS/B/Beben_Wally/Tetris.sid` | 13.665 | `e7dce940e69f9b637bed0d8bb185518e115bf79098af18e6a8447c0239638dc7` | `6953d3069dc804c31ea604379dba0a96` |

Die Headerprüfung ergab unter anderem 18 Subsongs und NTSC bei *Forbidden Forest*, Start-Subsong 19 bei *Yie Ar Kung-Fu*, 16:42 für Subsong 1 von *Knucklebusters* sowie RSID v2 mit Play-Adresse `$0000` bei *Skate or Die – Intro*. *Tetris* ist ebenfalls RSID v2; seine HVSC-Länge von 1.542 Sekunden (25:42) wird vollständig übernommen. *Skate or Die* und *Tetris* werden deshalb ausdrücklich auf dem Exact-Core abgenommen, nicht nur als Playlist-Einträge gezählt.

## Shades: Wettbewerbssieg und dokumentierte Filterkorrektur

*Shades* ist ein eigenständiger C64-Wettbewerbstitel, weder Spiel-Soundtrack noch Demo. Er liegt zusammen mit den beiden Compilation-Alben im Musikbereich `musicdisks/`.

| Lokaler Pfad unter `tracks/c64/` | HVSC-#85-Pfad | Bytes | SHA-256 | MD5 | Songlänge |
|---|---|---:|---|---|---|
| `musicdisks/shades.sid` | [`/MUSICIANS/H/Huelsbeck_Chris/Shades_filter_corrected.sid`](https://deepsid.chordian.net/?file=/MUSICIANS/H/Huelsbeck_Chris/Shades_filter_corrected.sid) | 11.070 | `ac7c91d0c4fef41bbc9d9e50840492269151075727efa7182a68dc1a26f1d708` | `c0420cd35bcef4cef55bb8cb80ef1add` | 4:58,5 (298,5 s) |

Der Header der ausgelieferten Datei lautet **PSID v2**, Titel **Shades (filter corrected)**, Autor **Chris Hülsbeck**, Released **1986 Markt & Technik**. Es gibt einen Subsong mit Start-Subsong 1; die Daten laden nach `$4E40`, Init ist `$7000`, Play `$742E`. `speed = 0x00000001` kennzeichnet CIA-Timing für Subsong 1; `flags = 0x14` steht für PAL und MOS 6581. Die Länge stammt aus `C64Music/DOCUMENTS/Songlengths.md5` und ist über den MD5 der tatsächlich ausgelieferten Datei zugeordnet.

`STIL.txt` dokumentiert den Ausgangspunkt: Der 16-jährige Hülsbeck reichte *Shades* beim Musikwettbewerb der 64’er ein und belegte Platz 1. Im [CSDb-Release-Eintrag](https://csdb.dk/release/?id=20462) sind Erscheinungsjahr 1986, 64’er Music Competition und der erste Platz ebenfalls verzeichnet. In seinem [Elektron-Interview](https://www.elektron.se/kulture/chris-hulsbeck) beschreibt Hülsbeck die Eingabe als kryptische Hexadezimalwerte in einem Maschinensprachemonitor und erklärt, wie der Wunsch nach lesbaren Notennamen zum Soundmonitor führte.

Für die Playlist wurde bewusst die von Hülsbeck kommentierte filterkorrigierte Fassung gewählt. Sein STIL-Kommentar erklärt, dass der Filter seines C64 beim Komponieren leicht verstellt war, das Stück dadurch stärker bedämpft klang als beabsichtigt und er schon in der nächsten Zeitschriftenausgabe nach dem Wettbewerb ein kleines Korrekturprogramm veröffentlichte. Die korrigierte SID ist deshalb **kein Remix und keine spätere Neuaufnahme**, sondern die dokumentierte Annäherung an seine ursprüngliche Klangabsicht. Das unkorrigierte `Shades.sid` aus HVSC #85 (10.942 Bytes, SHA-256 `75f37752bdc968f8700fe3f791a9c59cae398cdc7846cfea0478460ac6567986`, MD5 `f85c3d1cbd940c06609f2e9ab19c9c2d`) wurde als Vergleichsquelle geprüft, aber nicht zusätzlich in die Playlist aufgenommen; auch seine Datenbanklänge beträgt 4:58,5.

## Auswahl der 24 Neuzugänge

| Kategorie | Lokaler Titel | Komponist / Urheber | Recherche- und Technikfokus |
|---|---|---|---|
| Spiel | Glider Rider | David Whittaker | Selbstzitate aus Lazy Jones; drei Subsongs |
| Spiel | Lazy Jones | David Whittaker | 21 Minispiel-Subsongs; Star Dust und Kernkraft 400 |
| Spiel | Ocean Loader 2 | Martin Galway | Entstehung und Ocean-weite Wiederverwendung |
| Spiel | Ocean Loader 3 | Peter Clarke | Bewusstes Galway-Zitat zu Beginn |
| Spiel | Ocean Loader 4 | Jonathan Dunn | Einsatz in Ocean-/Imagine-Spielen 1988–1989 |
| Spiel | Parallax | Martin Galway | Jarre-Bezug; 11:23-minütiger Haupt-Subsong |
| Spiel | Agent X II | Tim Follin | Sechs Subsongs; Peanuts- und Werbejingle-Bezüge |
| Spiel | L.E.D. Storm | Tim Follin | Im Originalprogramm einstellbarer Filter |
| Spiel | Ghouls ’n’ Ghosts | Tim Follin | 32 Subsongs; Zuordnung zu Tamayo Kawamoto |
| Spiel | Hawkeye | Jeroen Tel | Fünf dokumentierte Ein-Stimmen-Ingame-Stücke |
| Spiel | Eliminator | Jeroen Tel | Start-Subsong 3; Gyroscope-Zitat |
| Spiel | Katakis | Chris Hülsbeck | 34 Subsongs; spätere Verwendung in Crush |
| Spiel | Turrican | Ramiro Vaca, Chris Hülsbeck, Stefan Hartwig | Getrennte Credits je Subsong |
| Spiel | Armalyte | Martin Walker | Eigener Player/Editor; vier Subsongs |
| Spiel | Citadel | Martin Walker | Entwicklungsgeschichte und cinematicsher Ansatz |
| Spiel | Creatures 2 | Steve Rowlands | 18 situationsspezifische Subsongs |
| Spiel | Mayhem in Monsterland | Steve Rowlands | 24 Subsongs; Level- und Stimmungsmusik |
| Spiel | Flimbo’s Quest (main) | Johannes Bjerregaard | Trennung von Haupt- und Intromusik |
| Spiel | Last Ninja 3 | Reyn Ouwehand | Bestätigte Restauration der Intro-Loop-Daten |
| Spiel | Ghosts’n Goblins | Mark Cooksey | Arcade-Übertragung und eigenständiges Ingame-Stück |
| Demo | Radio Napalm | PVCF | DMC, 16 Instrumenten-Slots, 6581-/8580-Fassungen |
| Demo | Edge of Disgrace | Dane | Vollständiger Soundtrack in Subsong 1; 15 Sprungpunkte |
| Demo | Coma Light 13, Tune 1 | Fanta | Kurze musikalische Referenz auf Edge of Disgrace |
| Demo | Comaland 100%, End | Magnar Harestad | RSID; Endpart und Sprachsamples |

## Externe Vertiefungsquellen

- **C64 Audio, „Rob Hubbard – 1985 on the run“**: zeitliche Einordnung von Crazy Comets, Monty on the Run und Commando sowie Hubbards Arbeitsgeschichte. <https://c64audio.com/blogs/rob-hubbard-master-of-magic/rob-hubbard-1985-on-the-run>
- **Commodore Format Archive, Martin-Walker-Interview**: Armalyte-Auftrag, eigener Musikplayer und Editor, Citadel-Entwicklung sowie Walkers eigene Einordnung seiner Soundtracks. <https://commodoreformatarchive.com/the-martin-walker-interview/>
- **CSDb, Dutch Breeze**: Veröffentlichung 1991 und die bereits vor RoboCop 3 verwendete Musik. <https://csdb.dk/release/?id=11584>
- **CSDb, Radio Napalm**: X’95, erster Platz und Credits für PVCF/Reflex. <https://csdb.dk/release/?id=11665>
- **CSDb, Edge of Disgrace**: X’2008, erster Platz und Danes Musik-Credit. <https://csdb.dk/release/?id=72550>
- **Oxyron, Demo-Übersicht**: Coma Light 13, 28. Oktober 2012, X2012, erster Platz. <https://www.oxyron.de/html/demos.html>
- **Demozoo und CSDb, Comaland 100%**: Veröffentlichung am 20. Juni 2015 auf der Nordlicht sowie Magnars Musik- und Sample-Credits. <https://demozoo.org/productions/140070/> und <https://csdb.dk/release/?id=139278>

## Wesentliche redaktionelle Korrekturen am Bestand

- **`Delta.sid`:** Der lokale Header und STIL identifizieren Tomas Dankos 1989 entstandene Interpretation, nicht Rob Hubbards Originaldatei. Der Text nennt den Glass-/Hubbard-Bezug und belässt den bestehenden Dateipfad unverändert.
- **`Compilation_II.sid`:** Der eingebettete Titel lautet „Compilation III“. Der Bestandspfad bleibt erhalten; Überschrift und Museumstext verwenden den tatsächlichen Inhalt.
- **`Comic_Bakery.sid`:** Der lokale Header nennt 1986 Imagine. Der frühere Text datierte das Stück auf 1985 und wurde korrigiert.
- **`Arkanoid.sid`:** Galways Aussage wird differenziert wiedergegeben: erstes veröffentlichtes C64-Stück mit Samples nach seiner eigenen Einordnung, aber keine Erfindung der Sample-Wiedergabe über das Lautstärkeregister.
- **`Mega_Apocalypse.sid`:** Rob Hubbards Musik und Simon Nicols Samplearbeit werden getrennt genannt.
- **`Last_Ninja.sid`:** Die Arbeit von Ben Daglish und Anthony Lees wird anhand der einzelnen STIL-Credits dargestellt; strittige Detailfragen werden nicht glattgezogen.
- **`Turrican.sid`:** Der C64-Score wird nicht allein Chris Hülsbeck zugeschrieben. Die Museumsfassung folgt den einzelnen Credits und verweist zusätzlich auf Michael Hendriks in STIL.
- **Jeroen-Tel-Bestand:** Die früheren Aliasse von Supremacy, RoboCop 3 und Myth auf den Cybernoid-II-Text wurden durch individuelle Einträge ersetzt.
- **Generische Fallbacks:** Sämtliche 50 Titel besitzen nun eigene Historien- und Datei-/Replay-Abschnitte. Nicht belegte Interrupt-Zahlen, angebliche Wellenformen und werbliche Emulationsversprechen wurden entfernt.

## Songlength-Zuordnung

Für 43 Bestands- und Neu-Dateien erfolgt die Zuordnung direkt über den MD5 der ausgelieferten Bytes zu `Songlengths.md5`. Bei sieben abweichenden Bestands-Rips wurde der eindeutig zugeordnete HVSC-Titelpfad verwendet, ohne die lokalen Dateien zu ersetzen:

- `Wizball.sid`
- `Bionic_Commando.sid`
- `Last_Ninja.sid`
- `Rambo_First_Blood_Part_II.sid`
- `Way_of_the_Tiger.sid`
- `Compilation_I.sid`
- `Compilation_II.sid` (inhaltlich Compilation III)

Die aktuelle HVSC-Fassung von Rambo führt 24 Längen, der lokale Header dagegen 23 Subsongs. Für den Bestands-Rip werden nur die ersten 23 Längen verwendet; diese Abweichung ist auch im Kommentar der Songlength-Datei und im Museumstext vermerkt. Für alle Neuzugänge stimmt die Anzahl der Songlängen exakt mit der Subsongzahl des lokalen Headers überein.
