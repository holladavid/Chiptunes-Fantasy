# Atari-ST-Musik: Quellen und Aufnahme

## Datenquelle der 13 YM-Dateien aus Wave 1

Die neuen Registerdumps stammen aus dem öffentlichen Referenzarchiv **YM Jukebox**:

- Projekt: <https://github.com/nguillaumin/ym-jukebox>
- Verwendeter Stand: `a0acaa0867cd5473e679b8c952393128e24b7948`
- Die Quelldateien waren LH5-komprimiert. Für die Aufnahme wurde jeweils genau der enthaltene YM-Datenstrom entpackt. Registerdaten, eingebettete Metadaten und Digidrums wurden nicht verändert.
- Das Archiv weist selbst darauf hin, dass Metadaten und Duplikate fehlerhaft sein können. Titel, Autor, Format und Szenenangaben wurden deshalb nach dem Entpacken mit dem Parser des Projekts geprüft. Die Museumstexte unterscheiden Dateimetadaten von redaktionellem Kontext.

Das Referenzarchiv enthält keine allgemeine Neulizenzierung der historischen Musikdateien. Die vorhandenen Urheber- und Konvertierungsangaben bleiben erhalten; durch die Aufnahme in dieses Projekt werden keine neuen Rechte an den Musikdateien beansprucht.

| Projektdatei | Pfad im Referenzarchiv | Innerer Dateiname |
|---|---|---|
| `ghouls-n-ghosts/Ghouls_1.YM` | `data/Follin Bros/Ghouls 1.ym` | `GNG2.YM` |
| `ghouls-n-ghosts/Ghouls_2.YM` | `data/Follin Bros/Ghouls 2.ym` | `GNG5.YM` |
| `ghouls-n-ghosts/Ghouls_3.YM` | `data/Follin Bros/Ghouls 3.ym` | `GNG6.YM` |
| `speedball/Speedball_1.YM` | `data/Whittaker David/Speedball 1.ym` | `SPEEDB~4.YM` |
| `stormlord/Stormlord_Title.YM` | `data/Mad Max (Jochen Hippel)/Stormlord 1 - title.ym` | `STORMLO2.YM` |
| `stormlord/Stormlord_Ingame.YM` | `data/Mad Max (Jochen Hippel)/Stormlord 2 - ingame.ym` | `STORML~1.YM` |
| `chambers-of-shaolin/Chambers_Title.YM` | `data/Mad Max (Jochen Hippel)/Chambers of Shaolin 2 - title.ym` | `CHAMTITL.YM` |
| `chambers-of-shaolin/Chambers_Loader.YM` | `data/Mad Max (Jochen Hippel)/Chambers of Shaolin 3 - loader.ym` | `CHAMLOAD.YM` |
| `xenon-2/Xenon_2_Megablast.YM` | `data/David Whittaker/xenon 2 megablast.ym` | `XENONII.BIN` |
| `led-storm/LED_Storm_1.YM` | `data/Follin Bros/Led Storm 1.ym` | `LED1.YM` |
| `synergy/Synergy_Main_Menu.YM` | `data/Scavenger (Joris de Man)/Synergy Main Menu.ym` | `MAIN` |
| `synergy/Synergy_Credits.YM` | `data/Scavenger (Joris de Man)/Synergy Credits.ym` | `CREDITS` |
| `punish-your-machine/PYM_Best_Part_of_Creation.YM` | `data/Big Alec (Gunnar Gaubatz)/PYM Best Part of Creation.ym` | `BESTP.BIN` |

## Redaktionelle Einordnung

Für die Museumsangaben haben die eingebetteten YM-Metadaten Vorrang vor Dateinamen. Wo ein Container nur eine Archivnummer oder einen generischen Titel enthält, wird keine konkrete Level-, Orts- oder Szenenzuordnung ergänzt.

Bei **Xenon 2 – Megablast** fehlen im YM3!-Container Titel- und Autorenmetadaten. Die redaktionelle Zuordnung zu David Whittakers Bearbeitung des Bomb-the-Bass-Stücks stützt sich auf die Spieldokumentation, unter anderem:

- <https://www.mobygames.com/game/277/xenon-2-megablast/>
- <https://vgmrips.net/packs/pack/xenon-2-megablast-atari-st>

Die physischen Pfade aller bereits vorhandenen YM-Dateien blieben unverändert. Die neue Browsing-Hierarchie verwendet `path` als logischen Anzeigepfad und `sourcePath` als Ladeort; dadurch bleiben insbesondere die vorhandenen Produktions-Baseline-Pfade stabil.


## Datenquelle der 14 YM-Dateien aus Wave 2

Zwölf Dateien stammen aus dem oben fixierten **YM-Jukebox**-Stand und wurden aus ihrem LH5-Container entpackt. Die entpackten inneren Datenströme wurden unverändert übernommen. *RoboCop* und *Future Wars* stammen dagegen aus offiziellen ST-SNDH-Dateien; die Gründe und die Konvertierung sind weiter unten dokumentiert.

Alle 14 Aufnahmen verwenden den Atari-ST-Masterclock von **2.000.000 Hz**. Bei YM2!, YM3! und YMT2 ist dieser Wert formatbedingt implizit; bei den YM5!-Dateien steht er im Header. Ein zunächst geprüfter CPC-RoboCop-Dump mit 1.000.000 Hz wurde verworfen. Ebenso wurden keine ZX-Spectrum-Dateien mit 1.773.400 Hz übernommen.

| Projektdatei | Quelle im YM-Jukebox | Innerer Dateiname | Format · Frames · Rate | SHA-256 |
|---|---|---|---|---|
| `games/ik-plus.ym` | `data/Uncle Art (Dave Lowe)/Ik+.ym` | `IKP.BIN` | YM5! · 22.943 · 50 Hz | `a13a8b2161bb1c4195b195845dbff3d1e0f279d643b28824426e70331577fcab` |
| `games/out-run-magical-sound-shower.ym` | `data/Brooke Jason/Outrun 1.ym` | `OUTRUN.YM` | YM5! · 9.599 · 50 Hz | `07eb91e8cfdbae3807fd49c7c15531b0164cddfc21a378a440e97d793246505a` |
| `games/lotus-esprit-turbo-challenge.ym` | `data/Daglish Ben/Lotus Esprit 1.ym` | `YM_001.BIN` | YM3! · 5.372 · 50 Hz | `6381e0b6edb88cb178ad9ce821f416bc0e6d751678023d47ba4d5b5d8e7c08a9` |
| `games/awesome.ym` | `data/Count Zero (Nic Alderton)/Awesome 6.ym` | `COUNT_04.YMA` | YM5! · 6.063 · 50 Hz | `9842f074cba953d8e443aecc29be54c130d449c44264e290df1f870b8e792275` |
| `games/no-second-prize.ym` | `data/Big Alec (Gunnar Gaubatz)/No Second Prize 1 - intro.ym` | `NOSECO~1.YM` | YM5! · 6.754 · 50 Hz | `1293b59028061dfb1f66fc649f48910051055e9462b3ba61ce7a0548eccded33` |
| `demoscene/big-demo/ace-2-digital.ym` | `data/Hippel.Jochen (Mad Max)/Big Demo/Ace 2 Digital.ym` | `BIGTUNE1` | YMT2 · 24.000 · 50 Hz | `bce937666d9bea2594b17d3d3959e645f42cf2bf4ed3f4a816cdaf6c20ea1765` |
| `demoscene/sowatt/techtron.ym` | `data/AN Cool/ancool2.ym` | `ANCOOL2` | YM2! · 8.450 · 50 Hz | `66eae632df7bf62697ab939693e8cb23704fd784288e83e1c7cec4bdc678c04d` |
| `demoscene/decade-demo/reset.ym` | `data/Count Zero (Nic Alderton)/Decade Reset.ym` | `COUNT02` | YM3! · 8.450 · 50 Hz | `85b3737831d112ab25b38512e91cb46e2384e07f84ed92a62e559e3fc043bc2f` |
| `demoscene/phaleon/intro.ym` | `data/Lap (Emmanuel Lary)/Phaleon Intro.ym` | `PHALINT.YM` | YM5! · 5.118 · 50 Hz | `00ab5ef155ce8b3233e25a300948cf49e16a874b25dbc165884f34c30eb4fb56` |
| `demoscene/overlanders/a-sixties-slow.ym` | `data/Jess (Jean-Sebastien Gerard)/A Sixties Slow.ym` | `ASLOWS~1.YM` | YM5! · 12.544 · 50 Hz | `38ca9b644661b9ef4ea7beb5103bccda4cdf7ede4700c759d94566e954a44f1b` |
| `demoscene/cream/ace-2.ym` | `data/Tao (Frank Seemann)/Songs That Makes You Go Hmm 1/Ace 2.ym` | `ACE2.Y5` | YM5! · 17.763 · 50 Hz | `8cd271d5ebad7858af39fbe353fe1ab4d43a746ab63a52d53a774a4b89829733` |
| `demoscene/checkpoint/sure-trip-1.ym` | `data/505 (Nils Feske)/Sure Trip 1.ym` | `SONG_088.YM` | YM5! · 9.024 · 50 Hz | `f8527c5f2f4c58a6c9b94ba2e647ab1224f9c485623ee2214d5fa19172aac114` |
| `games/robocop-title.ym` | Offizielle SNDH ID 1730, Subtune 2 | ST-SNDH mit zehn Subtunes | YM5! · 1.776 · 50 Hz | `7b3fdb6cda501a94a151a02126bc1cabceed4a49392422b8bb04bb072bb50dab` |
| `games/future-wars.ym` | SNDH ID 3534, Subtune 1 | `Baudlot_Jean/Future_Wars.sndh` | YM5! · 18.152 · 200 Hz | `2b86119b7c9d19b2263e18b7e7b3c10ab5d58632592f3512195eabd4ace4447c` |

### SNDH- und SC68-Provenienz

- **RoboCop:** <https://sndh.atari.org/dl.php?ID=1730&t=l>, Subtune 2. Die SNDH-Datei enthält zehn Subtunes und das Timing-Kennzeichen `TC50`; `FRMS=1776` ergibt 35,52 Sekunden. Das Archiv führt Peter Johnson, während die Komposition des bekannten Titels Jonathan Dunn zugeordnet wird. Beide Ebenen werden im Museumstext unterschieden. Der zuvor im Implementierungsplan genannte Jukebox-Pfad `data/Jonathan Dunn/robocop.ym` enthielt dagegen einen CPC-Dump mit 1 MHz und wurde nicht verwendet.
- **Future Wars:** <https://sndh.atari.org/dl.php?ID=3534&t=l>, Subtune 1. Die Datei `Baudlot_Jean/Future_Wars.sndh` enthält zehn Subtunes, `TC200` und für Subtune 1 `FRMS=18152`; das ergibt 90,76 Sekunden bei 200 Hz. Im fixierten Jukebox-Archiv lag kein verwendbarer Future-Wars-Dump vor.
- **Aufzeichnung:** SC68 3.0.0.20261128 wurde mit `--ym-engine=dump --ym-clean-dump` verwendet. Die gemessenen konstanten Dump-Abstände betrugen 40.064 YM-Cycles bei RoboCop und 10.016 YM-Cycles bei Future Wars. Diese Werte wurden als Konsistenzprüfung akzeptiert und nicht auf angenommene Idealwerte geändert.
- **YM5-Erzeugung:** Die Dumps wurden in interleavete 16-Register-YM5!-Streams mit 2 MHz, 50 beziehungsweise 200 Hz und Loop-Frame 0 überführt. Nicht geschriebene Register behalten ihren Zustand; `R13` wird ohne expliziten Schreibzugriff pro Frame auf `0xFF` gesetzt. Es wurden keine Digidrums ergänzt. Ein regulärer `End!`-Marker schließt beide erzeugten Container ab.

### Formatspezifische Prüfung und Abweichungen vom ursprünglichen Plan

- `demoscene/big-demo/ace-2-digital.ym` ist **YMT2**, nicht YM5/YM6. Der Container besitzt drei Stimmen, sieben Samples, Frequenzverschiebung 3 und plane-weise Interleaving. Die Patternlänge beträgt strukturell 24.000 Frames beziehungsweise 288.000 Bytes.
- `demoscene/sowatt/techtron.ym` ist **YM2!**. Ein vollständiger Scan fand kein `R10 & 0x80`; die nicht eingebettete Mad-Max-Digidrumbank wird daher nicht benötigt.
- `demoscene/overlanders/a-sixties-slow.ym` ist der nachgewiesene **YM5-SID-Voice-Stresstest**: 11.648 Frames mit Voicecode 3 und 13 reale MFP-Frequenzen aus gültigen Predivisor-/Count-Kombinationen.
- Bei `demoscene/cream/ace-2.ym` kommen Effekt-Bitmuster vor, aber Predivisor × Count ist jeweils null. Bei `demoscene/checkpoint/sure-trip-1.ym` wurden keine YM5-SID-/Digidrum-Kommandos gefunden. Beide Titel werden deshalb nicht als aktive YM6-/Timer-Effekt-Benchmarks bezeichnet.
- Für 505 wurde konkret **Sure Trip 1** ausgewählt. Für SoWatt stammt der gewählte Track aus `AN Cool/ancool2.ym`; die Archivdatei trägt keinen eigenen Titel „TechTron“ im YM2-Header, weil YM2 keine Metadaten speichert.

Die redaktionelle Zuordnung trennt bei **IK+** (Dave Lowe nach Rob Hubbard), **Out Run** (Jason C. Brooke nach Hiroshi Kawaguchi), **No Second Prize** (Big Alec nach Matthias Steinwachs) und beiden **Ace-II**-Stücken (Mad Max beziehungsweise Tao nach Rob Hubbard) Originalkomposition und ST-Arrangement.


## Datenquelle der zehn nativen SNDH-Dateien

Die Dateien stammen aus dem offiziellen Gesamtarchiv <https://sndh.atari.org/files/sndh2026_lf.zip> (ZIP-SHA-256 `98dd26e672ab9ccfe47eb9779b2c292276c798ef89be943ea92552f9a4691127`). Alle zehn sind bereits ungepackt, besitzen das SNDH-Magic an Offset 12 und wurden byteweise unverändert übernommen. Es wurde weder ein ICE-Depacker hinzugefügt noch die Parsergrammatik gelockert. Die numerischen IDs wurden zusätzlich über die jeweiligen Original-Downloads des SNDH-Archivs geprüft.

| Projektdatei | Pfad im Gesamtarchiv (`sndh_lf/`) | ID | Subtunes · Timing | SHA-256 |
|---|---|---:|---|---|
| `games/jupiter-probe.sndh` | `Hubbard_Rob/Jupiter_Probe.sndh` | [1506](https://sndh.atari.org/dl.php?ID=1506&t=l) | 1 · TC50 | `617d7a4a67c67fc9dd92296dd73c5aceee61637b2a0b8cc35b5d223a899d382e` |
| `games/killing-game-show.sndh` | `Count_Zero/Killing_Game_Show.sndh` | [774](https://sndh.atari.org/dl.php?ID=774&t=l) | 24 · TC50 | `4e3aef537f45ae91cb031767660e04babcf057eb98396925b33652d4c382e289` |
| `games/a-prehistoric-tale.sndh` | `Mad_Max/Games/SID/A_Prehistoric_Tale.sndh` | [5180](https://sndh.atari.org/dl.php?ID=5180&t=l) | 14 · TC50 + A/B/D | `3119b15244d0c663f576e392eb6863166ac1359ddb0d7ed81f936eca7b8d49e5` |
| `games/frontier-elite-2.sndh` | `Lowe_Dave/Elite_2-Frontier.sndh` | [1881](https://sndh.atari.org/dl.php?ID=1881&t=l) | 4 · TC50 | `434b55e2ed9ecf320ae572bd9d0607b139055aed4cdcab98a9a3e2880c7b95a4` |
| `demoscene/ooh-crikey/outer-mongolia.sndh` | `Mad_Max/Demos/Ooh_Crikey/There_Are_No_Sheep.sndh` | [2153](https://sndh.atari.org/dl.php?ID=2153&t=l) | 1 · TC50 | `4aed8bd9bc4b28d5769af1a8b34c0b86f1774a64e252310b37d6469ac47de19b` |
| `demoscene/overlanders/singing-green-frog.sndh` | `Jess/The_Singing_Green_Frog.sndh` | [1687](https://sndh.atari.org/dl.php?ID=1687&t=l) | 1 · TC50 | `8fcba3f41ba1d04fbc102af39456bc97f3b54d6a61725dc8b659f66158045ec7` |
| `demoscene/cream/150-mph-sid.sndh` | `Tao/Songs_That_Make_U_Go_Mmh2/150_mph.sndh` | [4114](https://sndh.atari.org/dl.php?ID=4114&t=l) | 1 · TC50 + A | `109bb08cc3a9088717f109eb50bd122f8e60c67a7bf0322dda8687e21d8599bc` |
| `demoscene/ym-rockerz/spacedisko.sndh` | `505/Spacedisko.sndh` | [4755](https://sndh.atari.org/dl.php?ID=4755&t=l) | 1 · TC200 + A/B/D | `ddd56bb58637a9abc4d645aef8395a8548cb9ff115731bffd6d0fb942d54a7e3` |
| `demoscene/stniccc-2015/flash-of-the-rom.sndh` | `gwEm/Flash_of_the_Rom.sndh` | [4877](https://sndh.atari.org/dl.php?ID=4877&t=l) | 1 · TC59 + A/B/D | `14dcc7f4f5a98ae5b17c1e07f8512c0636c800973db2f3efd274e4961c9cceea` |
| `demoscene/effect/zoomed.sndh` | `Xrwwr/Zoomed.sndh` | [5431](https://sndh.atari.org/dl.php?ID=5431&t=l) | 1 · TC200 | `da0416244b337f51206d000bdfd616dda5e596b0803f2ed82d3c67f7a4dc7aa8` |

### Prüfumfang und redaktionelle Korrekturen

- Alle **49 Subtunes** der Auswahl bestanden Init, 200 Play-Aufrufe und Exit; alle 49 erzeugten nicht stille, endliche und in zwei Läufen bitidentische PCM-Ausgaben. Der bisherige Update-Korpus erreichte anschließend erneut 220 vollständig ausgeführte Subtunes. Das ist keine Kompatibilitätszusage für das gesamte SNDH-Archiv.
- Die ursprünglich geplanten 15 Subtunes von *A Prehistoric Tale* wurden auf die tatsächlich enthaltenen **14**, *The Killing Game Show* auf **24** und *Frontier: Elite II* auf **4** korrigiert.
- *150 MPH* ist exakt die **STMYGM2-Fassung, ID 4114**. ID 2248 und die Magic-Synth-3.0-Fassung ID 4160 sind andere Dateien und wurden nicht übernommen.
- SNDH-`YEAR` ist nicht automatisch das Produktionsjahr. Auffällige Werte wie 2017 bei der Prehistoric-SID-Fassung, 1991 bei *Spacedisko* und 1991 bei *The Singing Green Frog* werden im Museum ausdrücklich vom belegten historischen Kontext getrennt.
- Für *The Singing Green Frog* ist der 29. September 1993 über [Demozoo](https://demozoo.org/music/104691/) belegt; die im Plan vorgeschlagene konkrete Zuordnung zu *Froggies Over the Fence* wurde mangels ausreichender Belege nicht übernommen.

Weitere redaktionelle Referenzen: [Rob-tari / C64 Audio](https://c64audio.com/blogs/news/rob-tari-rob-hubbard-on-the-atari-8-bit-and-st-platforms), [Count-Zero-Interview / RockABIT](http://rockabit.weebly.com/count-zero.html), [Ooh Crikey / Demozoo](https://demozoo.org/productions/63521/), [Spacedisko / Demozoo](https://demozoo.org/music/138082/), [STNICCC-2015-Ergebnisse](https://files.scene.org/get:se2-http/parties/2015/stniccc15/results.txt), [Zoomed-Produktion / Demozoo](https://demozoo.org/productions/271656/).

## Datenquelle der fünf weiteren nativen SNDH-Dateien

Auch diese fünf Dateien stammen unverändert aus dem oben fixierten offiziellen Gesamtarchiv `sndh2026_lf.zip`. Ihre Bytes, Metadaten, Subtune-Reihenfolge und deklarierten Timer wurden nicht verändert. Die Zielpfade benennen lediglich die Projektdateien; insbesondere bleibt der interne Titel *Bouncing Banana* singular, obwohl die Archivdatei *Bouncing_Bananas.sndh* heißt.

| Projektdatei | Pfad im Gesamtarchiv (`sndh_lf/`) | ID | Bytes | Subtunes · Timing | SHA-256 |
|---|---|---:|---:|---|---|
| `games/dragonflight-suite.sndh` | `Mad_Max/Games/Dragon_Flight.sndh` | [2189](https://sndh.atari.org/dl.php?ID=2189&t=l) | 31.742 | 23 · TC50 | `0e0fc931c50370aa8102b3b1926c1ca07359a93f7b04316e6b2a47ccccb8039a` |
| `games/spherical.sndh` | `Jerowski_Stefan/Spherical.sndh` | [1669](https://sndh.atari.org/dl.php?ID=1669&t=l) | 33.146 | 6 · TC50 | `8d04d66d7878ba1702b6ae21391bf44b4a8ff5882bcce85f0f51d9d4248561d7` |
| `games/seven-gates-of-jambala.sndh` | `Mad_Max/Games/SID/The_Seven_Gates_Of_Jambala.sndh` | [5179](https://sndh.atari.org/dl.php?ID=5179&t=l) | 19.850 | 12 · TC50 + A/B/D | `9ab2bd9cbaa25325c2f8dbb5ede9c4f0f863dca24f5d4a757fc5c4743aad305f` |
| `demoscene/cuddly-demos/reset.sndh` | `Mad_Max/Demos/Cuddly_Demos/Reset.sndh` | [2125](https://sndh.atari.org/dl.php?ID=2125&t=l) | 4.806 | 1 · TC50 | `8f66bbaf2b6147d679b139fba3d0c15b9eab2a1890f838c54480f51ba3e8265c` |
| `demoscene/ultrasyd/bouncing-banana.sndh` | `Ultrasyd/Bouncing_Bananas.sndh` | [3392](https://sndh.atari.org/dl.php?ID=3392&t=l) | 34.000 | 1 · TC50 + A/B/D | `6a3cf96354bb2ca1e19b182c6d0c9ce1113b18ef451f2e220cdb529c5ded6343` |

### Prüfumfang und kontrollierte Nichtübernahme

- Alle **43 Subtunes** der fünf Dateien bestanden Init, 200 Play-Aufrufe und Exit. Jeder Subtune erzeugte in zwei unabhängigen, jeweils zwei Sekunden langen Renders bei 24.000 Hz nicht stille, finite und per SHA-256 bitidentische PCM-Ausgaben; alle 43 zeigten YM-Aktivität. In der echten Produktionsoberfläche mit AudioWorklets bestanden außerdem **43/43 Subtunes auf Desktop und 43/43 auf Mobile**, jeweils mit nicht stiller Masterbusausgabe, YM-Telemetrie und ohne Wiedergabe- oder Browserfehler. Das begrenzte Audit und die Browserabnahme ersetzen weder Hörtests noch eine pauschale Kompatibilitätszusage für das SNDH-Archiv.
- *Dragonflight* enthält tatsächlich **23 Subtunes** von Mad Max. *Spherical* enthält **sechs Subtunes**; das Composer-Feld dieser nativen ST-Datei nennt **Stefan Jerowski**, nicht die Credits des separaten Intro-YM-Dumps.
- Bei *The Seven Gates of Jambala* wurde die **SID-Konversion von 2017 mit zwölf Subtunes** (ID 5179) ausgewählt. Die normale 15-teilige Originaldatei (ID 2201) wird wegen `BAD_FLAG` nicht durch eine gelockerte FLAG-Grammatik aufgenommen.
- *Cuddly Demos – Reset* ist die normale Datei ID 2125; die separate SID-Datei ID 5199 wurde nicht mit ihr vermischt. *Bouncing Banana* verwendet die aktuelle unkomprimierte **34.000-Byte**-Datei von 2009 mit maxYMiser-Konverter. Eine gezielt geprüfte 2025er Alternative war dagegen ICE-gepackt und wurde nicht verwendet.
- **Goldrunner-Digi/Speech** (ID 1505) bleibt wegen `BAD_FLAG` außen vor. Der **Wings-of-Death-Titeltrack** verwendet den unten dokumentierten, vollständigen VGZ-/VGM-Rip der klassischen Atari-ST-Fassung. Die unvollständige STFM-Datei ID 2224 wird nicht mehr als Titeltrack eingesetzt; die STE-Datei ID 5521 wurde nicht übernommen.
- Die gezielt geprüften 2025er Alternativen der betroffenen Kandidaten waren ICE-gepackt und wurden in dieser Auswahlphase nicht übernommen. Der Parser unterstützt inzwischen begrenztes ICE! 2.4 mit maximal 3 MiB Zielgröße und strikten Rückverweisprüfungen; das allein macht historische Header oder nicht unterstützte Hardware nicht kompatibel. Weder die FLAG-Grammatik noch 68000-, MFP-, Bus- oder Worklet-Grenzen wurden zur Aufnahme dieser Dateien gelockert.

## Datenquelle der vier nativen SNDH-Dateien aus Wave 3

Alle vier Dateien stammen aus dem oben fixierten offiziellen Gesamtarchiv `sndh2026_lf.zip`. *Gods* und *Speedball 2* wurden byteweise unverändert übernommen. Die beiden Demoscene-Dateien lagen als ICE!-2.4-Archive vor und wurden mit dem projekteigenen Depacker in ihren ursprünglichen SNDH-Datenstrom entpackt; nur diese entpackte Form wird ausgeliefert.

| Projektdatei | Pfad im Gesamtarchiv (`sndh_lf/`) | Bytes | Subtunes · Timing · Länge | SHA-256 der Projektdatei |
|---|---|---:|---|---|
| `games/gods.sndh` | `Crawdaddy/Gods_Theme.sndh` | 30.310 | 1 · TA50 · FRMS 7536 | `a13684f44746857b3c3e1cd2895bf23ac563a0fbded017a21b76e94538286f6e` |
| `games/speedball-2.sndh` | `Joseph_Richard/Speedball_2.sndh` | 224.814 | 1 · TA200 · FRMS 36381 | `dd8aa93f99441b94cff2566cffa9260a67abaf5960bb84c54c7771ca1944840f` |
| `demoscene/xia-gritty.sndh` | `Excellence_In_Art/Gritty.sndh` ([ID 1181](https://sndh.atari.org/dl.php?ID=1181&t=l)) | 14.602 entpackt, 3.535 gepackt | 1 · TC50 · ohne Längentabelle | `7e8e22fd141ae6fa44a83a7ed3698abf314b554512e7cabe529cc70764413c4c` |
| `demoscene/dma-sc-ucm-16-intro.sndh` | `Dma-Sc/UCM_16_Intro.sndh` | 45.098 entpackt, 11.676 gepackt | 1 · TC50 · ohne Längentabelle | `1f325e93bb5a5cefe9fbe80a43254759caf22d3d21c2cb5eee622367920d0f7e` |

### Legacy-Header und Prüfumfang

- Bei *Gritty* und *UCM 16 Intro* folgt der 68000-Treiber direkt auf die Metadaten; ein `HDNS`-Headerende fehlt. Der Parser akzeptiert diese historische Form nur nach einer gültigen expliziten Subtune-Deklaration und Timer-Angabe und prüft alle drei Einsprünge gegen die Treibergrenze. Zufällige unbekannte Tags sowie abgeschnittene Header-only-Dateien werden weiterhin abgelehnt. Fehlende `TIME`-/`FRMS`-Werte werden nicht erfunden.
- Alle vier Dateien bestanden Init, 200 Play-Aufrufe und Exit mit YM-Aktivität. *Gods*, *Speedball 2* und *Gritty* erzeugten in zwei unabhängigen Renders nicht stille, finite und bitidentische PCM-Ausgaben. *UCM 16 Intro* beginnt erst nach etwa 23,09 Sekunden hörbar; ein längerer Offline-Lauf über 120 Sekunden bestätigte anschließend nicht stille Ausgabe. Die kurzen zwei- und zehnsekündigen PCM-Fenster dieses einen Titels sind deshalb bewusst kein Nichtbestehen.
- Die Museumstexte trennen Originalkomposition und konkrete Datei: Das *Gods*-SNDH nennt `Gods Theme` und `Crawdaddy`, das *Speedball-2*-SNDH nennt `Richard Joseph`. Die Nation-12-Bezüge beschreiben die jeweiligen Originalthemen und werden nicht als aus dem SNDH-Header gelesene Credits ausgegeben.
- `Joseph_Richard/Chaos_Engine.sndh` ist im selben Archiv vorhanden, wurde aber noch nicht aufgenommen, weil der kuratierte Museumstext fehlt.

## Captain Blood / Die Arche des Captain Blood

| Projektdatei | Pfad im Gesamtarchiv (`sndh_lf/`) | ID | Bytes | Subtunes · Timing · Länge | SHA-256 |
|---|---|---:|---:|---|---|
| `games/captain-blood.sndh` | `Jarre_Jean_Michel/Captain_Blood.sndh` | [6102](https://sndh.atari.org/?ID=6102) | 186.906 | 1 · TC50 · unbekannt | `2390fab34f9359f632f35cb8a057d63f1a43c729f363aa4b5c17ca5120683440` |

- Die unveränderte Datei nennt `Captain Blood`, `Jean-Michel Jarre`, `YEAR=1988` sowie Grazey als Ripper und Konverter. Die Titelmelodie ist die reduzierte Spiel-Fassung von **Ethnicolor** aus Jarres Album *Zoolook* (1984), adaptiert von Philippe Ulrich; die deutsche Spielbezeichnung lautet *Die Arche des Captain Blood*. Belege: [SNDH-Archiv](https://sndh.atari.org/?ID=6102), [Radio Nova zur Entstehung](https://www.nova.fr/news/un-morceau-de-jean-michel-jarre-deterre-dans-un-vieux-jeu-video-13629-02-11-2016), [MobyGames-Credits](https://www.mobygames.com/game/134/captain-blood/credits/amiga/).
- Der frühere Ausschluss beruhte allein auf `FLAG~ey` beziehungsweise `flags.ste=true`. Ein vollständiger Lauf mit Instrumentierung der Buszugriffe fand ausschließlich YM2149 (`$FF8800`–`$FF8806`) und MFP (`$FFFAxx`), jedoch keine STE-DMA-, LMC1992-, Blitter- oder Falcon-Zugriffe. Der Treiber nutzt Timer A zusätzlich zum 50-Hz-Hauptaufruf; die neue Timer-B-Display-Enable-Funktion und das erhöhte Init-Limit werden von dieser Datei nicht benötigt. Auch mit dem früheren Limit von zwei Millionen Init-Instruktionen besteht die Initialisierung.
- Init, vier Sekunden Maschinenausführung und Exit bestanden ohne kontrollierte Ablehnung. Fünf Sekunden PCM bei 48.000 Hz waren endlich und nicht stumm (Peak 0,152287; RMS 0,028190; 239.980 von 240.000 Samples ungleich null). Das STE-Flag bleibt in der Datei und im Parser erhalten. Die Wiedergabe gibt ausschließlich die per CRC32 `BAA33DF7` und Metadaten identifizierte Originaldatei für das STF-Subset frei; jede andere STE-Deklaration wird weiterhin mit `UNSUPPORTED_HARDWARE` abgelehnt.

## Wings of Death / vollständiger digitaler Titeltrack STFM

| Projektdatei | Öffentliche Quelle | GD3-Identität | Bytes | Zeitbasis · Länge | SHA-256 |
|---|---|---|---:|---|---|
| `games/wings-of-death/title-stfm.vgz` | [`02 Title Theme.vgz`](https://gifx.co/music/VGM%20Rips/Atari%20ST/Wings%20of%20Death/02%20Title%20Theme.vgz) | `Title Theme` · `Wings of Death` · `Atari ST` · `Jochen Hippel` · 1990 · Rip: GTheGuardian | 6.141.061 gepackt | 44.100 Hz · 14.907.168 Samples · 338,031020408 s | `ac858c968b77f85f45262d8dbd0db955b5bd5ed782f8647c743b289f99e15fb8` |

- Der VGZ-Container wurde unverändert übernommen. Der entpackte VGM-Datenstrom ist 24.087.560 Bytes groß und besitzt SHA-256 `00fb23fa7f2ad4c6ba335bb6c48d638881b045e5997a132b6b557b9d0d48920b`, VGM-Version `0x151`, YM2149-Takt **2.005.311 Hz**, Datenanfang `0x80` und Loop-Offset `0xC0`.
- Die Titelidentität folgt aus den eingebetteten GD3-Feldern und dem Spielekontext, nicht aus PCM-Verlauf, Subtune-Nummer oder Dateiname allein. Die Dauer beträgt **338,031020408 Sekunden (5:38,03)**. Der Loop umfasst 14.905.913 Samples beziehungsweise 338,002562358 Sekunden und beginnt bei **Sample 1.255**.
- Der vollständige Scan zählt **6.643.537 YM2149-Schreibzugriffe**. Davon entfallen 1.171.581 auf R8, 2.681.303 auf R9 und 2.790.636 auf R10: Alle drei Lautstärkekanäle tragen die mehrstimmige Digitalisierung. R0–R5 werden jeweils zweimal, R6, R7, R11, R12 und R13 jeweils einmal geschrieben.
- Der Befehlsstrom enthält ausschließlich `0xA0` (YM2149-Write), `0x61`, `0x62`, `0x63`, Kurzwaits `0x70`–`0x7F` und `0x66` (Ende). Es gibt **keine STE-DMA-, DAC-, PCM-Block- oder Fremdchipbefehle**. Die Wiedergabe übernimmt die 44.100-Hz-Zeitstempel direkt auf den YM2149-Core; eine verlustbehaftete 50-Hz-Quantisierung oder ein MP3-/FLAC-Ersatz findet nicht statt.
- Die zuvor integrierte SNDH-Datei **ID 2224** (`Wings of Death STFM`, neun Subtunes) enthielt den gesuchten Title-Song nicht. Ihre technische Abspielbarkeit war daher kein Identitätsnachweis; die Datei und alle Metadaten, die Subtune 1 als Titeltrack bezeichneten, wurden entfernt. Auch **ID 5521**, die separate STE-Datei, wurde weder kopiert noch aufgenommen.
- Weitere redaktionelle Referenzen: [Demozoo zur ST-Musik](https://demozoo.org/music/114663/) und [Atarimania](https://www.atarimania.com/games/atari-st-games-wings-of-death-10849).

## Turrican und Turrican II / vollständige native ST-Suiten

Die drei Dateien stammen unverändert aus dem oben fixierten offiziellen Gesamtarchiv `sndh2026_lf.zip`. Die beiden bereits vorhandenen YM-Titel `turrican-1-world-1-1.ym` und `turrican-2-desert-rocks.ym` bleiben zusätzlich erhalten; sie wurden nicht ersetzt oder neu kodiert.

| Projektdatei | Pfad im Gesamtarchiv (`sndh_lf/`) | Bytes | Subtunes · Timing · Hardwareflags | SHA-256 |
|---|---|---:|---|---|
| `games/turrican/turrican-1-suite.sndh` | `Mad_Max/Games/Turrican.sndh` | 34.088 | 17 · TC50 · Timer A + YM2149 | `61683033f917049a2dc510c921b3a0c7669dd65763584be0b66e527c431c8366` |
| `games/turrican/turrican-1-digital.sndh` | `Mad_Max/Games/Turrican_Digital.sndh` | 99.388 | 3 · TC50 · Timer A + YM2149 | `31f0882663d8c7317d93f1514ce8fe2a57832b92e830e7ee11be983eea76c94e` |
| `games/turrican/turrican-2-suite.sndh` | `Mad_Max/Games/Turrican_2.sndh` | 49.816 | 29 · TC50 · Timer A + YM2149 | `6e5dd3af09050b63c544cccd458c57f0ab58a5f21b697625f688851f0c3d66c3` |

Alle drei Header nennen `Mad Max`, `YEAR=1990` beziehungsweise `1991` sowie Grazey als Ripper und Konverter. Die Museumstexte trennen diese Datei-Credits von Chris Hülsbecks Originalkomposition und Jochen Hippels Atari-ST-Fassung. Keine der Dateien enthält eine Subtune-Namenstabelle; die Oberfläche verwendet deshalb nur Nummern und keine vermuteten Levelnamen.

### Exakte Längentabellen

Bei TC50 entsprechen 50 Frames einer Sekunde. Die folgenden Werte sind die unveränderten `FRMS`-Tabellen in Subtune-Reihenfolge:

- **Turrican, 17 Subtunes:** `5187, 4352, 960, 103, 6480, 6656, 6740, 1409, 84, 2592, 5376, 7520, 7488, 4176, 1760, 94, 7424`.
- **Turrican Digital, 3 Subtunes:** `12051, 5121, 16898`; das entspricht **241,02 s**, **102,42 s** und **337,96 s**.
- **Turrican 2, 29 Subtunes:** `10080, 1536, 10624, 2048, 1152, 157, 157, 9728, 2496, 9216, 1152, 2688, 178, 512, 6456, 1536, 5568, 1440, 1920, 1885, 10496, 2402, 6144, 15600, 2816, 1081, 2816, 5472, 2560`.

### Historische FLAG-/TIME-Mischform und Prüfumfang

- Bei `Turrican.sndh` und `Turrican_2.sndh` folgen auf `FLAG` zunächst genau 17 beziehungsweise 29 Big-Endian-Worte mit Sekundenwerten, danach die kompakten, NUL-terminierten Flags `ay`, optionales Even-Padding und anschließend `FRMS`. Der Parser akzeptiert diese Mischform nur nach einer expliziten `##`-Subtune-Deklaration, bei gerader und vollständiger Worttabelle, ausschließlich bekannten Flagzeichen und einem bekannten Folge-Tag. Unbekannte Flags, abgeschnittene Tabellen, fehlende Folge-Strukturen sowie weiterhin jede beliebige Form wie `FLAGy\0` werden abgelehnt. `FRMS` hat wie bisher Vorrang vor den zusätzlich bewahrten TIME-Sekunden.
- Alle **49 Subtunes** bestanden Parser, originalen 68000-Init, **200 Play-Aufrufe**, Exit und YM-Aktivität ohne kontrollierte Ablehnung. Für jeden Subtune erzeugten zwei unabhängige, jeweils zwei Sekunden lange Renders bei 24.000 Hz nicht stille, finite und per SHA-256 bitidentische PCM-Ausgaben. Das Audit benötigte 392.483.442 Playback-Instruktionsslots und meldete keine übersprungenen Läufe oder Fehler. Diese Prüfung ist weder ein subjektiver Hörtest noch eine Zusage für das gesamte SNDH-Archiv.
- Zusätzlich bestanden alle **49 Subtunes** in realem headless Chromium bei **48.000 Hz** jeweils ein 900-ms-Lauf über den produktiven `sndh-exact`-AudioWorklet: finite, nicht stille Master-PCM-Ausgabe, aktive YM-Snapshots und TC50-Telemetrie ohne Wiedergabe- oder Browserfehler. Die Produktionsoberfläche lud `turrican-1-suite.sndh`, wechselte über ihre Next-Steuerung von **Subtune 1 auf 2** und zeigte `[SUB 2/17]`, eine sich verändernde PCM-Oszilloskopdarstellung sowie aktive YM2149-Kanal-, Summen- und Ausgangsstufen in Living Silicon. Der Desktop-Screenshot wurde zusätzlich sicht geprüft; es traten keine 404er auf. Auch dies ist kein Test auf physischer ST-Hardware, kein Nachweis gegen jeden möglichen Audio-Underrun und kein subjektiver Hörtest.
- Nicht aufgenommen wurden die eigenständigen Remix-/Demoarbeiten `Cube/Super_Mega_Ultra_Turrican_Digi.sndh`, `Cube/Super_Mega_Ultra_Turrican.sndh`, `Marcer/Turricana.sndh`, `Black/Turrican_2_final_release.sndh` und `Black/Turrican_2_final_sid.sndh`. Sie werden nicht als fehlende originale Spieltracks ausgegeben.

Die Archivverfügbarkeit ist keine Neulizenzierung. Urheber- und Konvertierungsangaben bleiben erhalten; an den historischen Musikdateien werden keine neuen Rechte beansprucht.
