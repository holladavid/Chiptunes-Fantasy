# C64-Trackkuration: Abnahmebericht

## Umfang

Die Bibliothek enthält 66 Titel: 50 Games, zwei Musicdisks, 13 Demoscene-Produktionen und einen Emulationstest. Die zweite Erweiterungswelle ergänzt neun unveränderte SID-Dateien aus HVSC #85: International Karate, Mutants, Deflektor, Cybernoid, R-Type, The Alibi, 2nd Reality (part 1), Fanta in Space und A Mind Is Born. Alle 66 Titel besitzen individuelle Museumstexte; mit Ausnahme des bewusst ohne HVSC-Längeneintrag geführten Transcend the Game sind die offiziellen Subsonglängen hinterlegt.

Die vier Wurzelgruppen `games`, `musicdisks`, `demoscene` und `tests` sind über die echte Ordnernavigation erreichbar. `doc/museum/c64-track-sources.md` dokumentiert alle 66 Pfade einschließlich Herkunft, SHA-256 und Rechtehinweis.

## Konsistenz und Provenienz

`node --test test/c64-curation.test.mjs` prüft:

- 66 eindeutige Playlist-Pfade und die korrekte Gruppenverteilung,
- sichtbare Titel, Autoren, Header und Subsongzahlen der neun Wave-2-Dateien,
- 66 unterschiedliche, strukturierte Museumstexte mit sicheren Quellenlinks,
- exakte Songlength-Listen einschließlich R-Types 14 und Rambos 23 Subsongs,
- verschachtelte Tracklist-Navigation,
- Quellgebundenheit der Offline-, Stress- und Browserabnahmen.

Fanta in Space ist korrekt Alexander Rotzsch zugeordnet. Der Museumstext zu A Mind Is Born beschreibt das tatsächlich instrumentiert nachgewiesene Ende: Nach Takt `$40` schaltet der Code Bildschirm und SID-Lautstärke ab und verharrt in `JMP $0048`; ein System-Reset wird nicht behauptet.

## Allgemeine Emulator-Korrekturen

Für die beiden RSID-Stressfälle wurden keine tunespezifischen Sprung- oder Speicher-Hacks eingesetzt. Die produktiven CPU-/SID-Pfade erhielten stattdessen allgemein gültige Korrekturen:

- NMOS-BRK-Sequenz mit NMI-Hijacking beim PCL-Push,
- verzögerte und nur einmal verbrauchte CIA2-NMI-Auslösung,
- undokumentierter Opcode `LAX #imm` (`$AB`),
- RSID-spezifischer CIA1-Resetzustand mit Timer-A-Latch `$4025`,
- Weitergabe des tatsächlichen PSID-/RSID-Formats aus Parser und Offline-Harness an alle drei SID-Engines.

`test/sid-cpu-timing.test.mjs` und `test/step1-fixes.test.mjs` sichern diese Verhalten zusammen mit den bestehenden Timing- und Opcodetests ab.

## Offline-Wiedergabe aller 66 Titel

Der Bericht `curation-library-corpus.json` wurde mit dem produktiven `sid-exact-processor` bei 48 kHz erzeugt. Jeder Titel wurde viermal gerendert: zweimal mit Standardblöcken, einmal mit unregelmäßigen Blockgrößen und einmal nach einem Neustart. Nach einer verworfenen Einblendphase von 0,25 Sekunden wurden jeweils drei Sekunden ausgewertet.

Ergebnis des finalen Laufs:

- **66/66 bestanden**, keine stillen Titel und keine nicht-finiten Samples,
- bitidentische Wiederholungs-, Blockgrößen- und Neustartvergleiche,
- Formatverteilung: 57 × PSID v2 und 9 × RSID v2,
- minimaler RMS: 0,00911184107652057,
- maximaler Peak: 0,8345441222190857,
- schlechtestes Offline-Echtzeitverhältnis: 0,24220775723076748.

Das Echtzeitverhältnis ist eine Offline-Messung einschließlich Analyseaufwand, kein Beweis gegen browser- oder gerätespezifische Audioaussetzer.

## Wave-2-Langzeit-Stressfälle

`curation-wave2-stress.json` bindet die Ergebnisse an die Hashes des produktiven SID-Worklets und der 6510-CPU.

- **Fanta in Space:** zwölf Sekunden mit 93.800 NMIs, 381.907 SID-Register-Schreibzugriffen, 731 instrumentiert erfassten `$D418`-Schreibzugriffen und 87 unterschiedlichen Pitchwerten. Das `$D418`-Histogramm `{15: 679, 31: 52}` belegt die wechselnde Lautstärken-/Digi-Aktivität.
- **A Mind Is Born:** 142 Sekunden mit vollständigem 64-Takt-Verlauf, 8.177 produktiven 60-Hz-IRQs, 204.777 SID-Register-Schreibzugriffen, 1.058 unterschiedlichen Pitchwerten und 128 Sidechain-Absenkungen. Der direkte Endsprung nach `$0048` erfolgt bei 136,288 Sekunden. Im anschließend gemessenen Nachlauf treten keine weiteren IRQs oder SID-Schreibzugriffe auf.

Diese Werte sind Produktions-Worklet-Messungen, keine Behauptung vollständiger Cycle Accuracy oder einer Abnahme an Originalhardware.

## Echte Browserabnahme

`curation-browser.json` dokumentiert die Produktionsoberfläche in headless Chromium 151 auf Desktop und Mobil. Auf beiden Ansichten wurden geprüft:

- die vier Wurzelordner sowie 50 Games und 13 Demoscene-Titel,
- Museumsdarstellung, aktiver Titel und sichere Quellenlinks,
- laufender AudioContext und verbundenes AudioWorklet,
- hörbare, finite Wiedergabe von Ocean Loader 2, Comaland 100% – FaceTime, Commando, Fanta in Space und A Mind Is Born,
- Master-Peaks innerhalb des Produktionslimits,
- keine Konsolenfehler, Dialogfehler, fehlgeschlagenen Requests oder HTTP-Fehler,
- kein horizontaler Dokumentüberlauf in den beiden getesteten Viewports.

Alle zehn Wiedergaben bestanden. Die Screenshots `curation-desktop.png` und `curation-mobile.png` zeigen Fanta in Space mit Museumsinhalt und Binäranalyse. Headless Chromium ersetzt keine Abnahme auf physischen Zielgeräten und beweist keine allgemeine Dropout-Freiheit.

## Gesamtsuite

Die fokussierte Suite aus C64-Kuration, Amiga-Kuration, `sid-cpu-timing` und `step1-fixes` besteht mit **75/75 Tests**.

Die projektweite `node --test`-Suite umfasst abschließend 666 Tests: 564 bestanden, 99 nicht bestanden und drei übersprungen. Zum Vergleich wurde dasselbe Kommando auch im unveränderten Ausgangs-ZIP ausgeführt: 659 Tests, 543 bestanden, 113 nicht bestanden und drei übersprungen. Der Namensvergleich der Fehler ergibt **keinen neu eingeführten Fehler**; die Reduktion um 14 Fehler stammt aus den zuvor veralteten C64- und Amiga-Kurationstests. Die verbleibenden 99 Fehler betreffen bereits vorhandene historische Hash-/Baseline-Abweichungen, fehlende beziehungsweise zwischenzeitlich verschobene alte Fixture-Pfade und andere Bestandstests außerhalb dieser Wave-2-Erweiterung. Keine historische Baseline wurde überschrieben.
