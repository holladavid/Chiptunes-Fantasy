# Hippel-COSO (`.hipc`) und HIP: Format und Player

COSO ist das gepackte Musikformat von Jochen Hippel auf dem Amiga. Die Datei enthält nur Daten; den Player haben wir nachgebaut (`js/worklets/lib/coso-replayer.js`, `coso-vm.js`). Unkomprimierte Dateien bringen ihren Player mit; dort läuft dessen 68000-Code (Abschnitt 12).

**Stand v1.8.12:** In allen 54 Songs der Bibliothek schreibt unsere Wiedergabe Tick für Tick dieselben Werte in die Paula-Register wie der Original-Code in UADE, über die ganze Länge und ein Viertel der Wiederholung, zusammen 484 928 Ticks (Abschnitt 10). Alles, was hier ohne Zusatz steht, ist so geprüft. Was in keinem Stück vorkommt, ist als *ungeprüft* markiert.

Die Byte-Angaben unten stammen aus Level 1 (L1) und Level 2 (L2) von *Wings of Death*. Ausgangspunkt war die Beschreibung von Pyrdacor (`FileSpecs/Hippel-CoSo.md` im Projekt Pyrdacor/Amberstar); wo der Player etwas anderes tut, steht es dabei.

---

## 1. Header (`$0000`–`$0033`), alles Big-Endian

| Offset | Feld | L1 | L2 |
|---|---|---|---|
| `$00` | `"COSO"` | ✓ | ✓ |
| `$04` | `pos_instruments` | `$0040` | `$0040` |
| `$08` | `pos_timbres` | `$02E4` | `$01CE` |
| `$0C` | `pos_monopatterns` | `$03E4` | `$02F6` |
| `$10` | `pos_divisions` | `$09EE` | `$0796` |
| `$14` | `pos_songs` | `$11FE` | `$0D72` |
| `$18` | `pos_samples` | `$1210` | `$0D7E` |
| `$1C` | `total_length` (= Beginn PCM-Bank) | `$136E` | `$0EDC` |
| `$20` | `"TFMX"` | ✓ | ✓ |
| `$24` | `num_instruments - 1` | 21 → 22 | 14 → 15 |
| `$26` | `num_timbres - 1` | 11 → 12 | 15 → 16 |
| `$28` | `num_monopatterns - 1` | 88 → 89 | 56 → 57 |
| `$2A` | `num_divisions - 1` | 171 → 172 | 124 → 125 |
| `$2C` | `$0040` (unbekannt, vermutlich Bytes je Instrument im unkomprimierten Format) | | |
| `$2E` | `$0002` (in Wings of Death und Dragonflight gleich dem Tempo des ersten Songs) | | |
| `$30` | `num_songs` (**direkt**, nicht −1) | 2 | 1 |
| `$32` | `num_samples` (**direkt**, nicht −1) | 34 | 34 |

Konsistenzbeweise (beide Dateien exakt):

* Instrument-, Timbre- und Monopattern-Indextabellen: `index[0] == pos + 2·n`, streng monoton, letzte Grenze = Beginn des Folgeabschnitts.
* `(pos_songs − pos_divisions) / 12 == num_divisions`.
* Songs belegen `(num_songs + 1) · 6` Byte, Samples `(num_samples + 1) · 10` Byte. Der jeweils letzte Slot ist **Terminator/Müll** (Songs: 6 Null-Bytes; Samples: 10 Byte, in L1 beginnend mit `"SPC\0"`). Parser muss ihn ignorieren.
* Alle `pos_*` sind relativ zum Header-Beginn (hier Dateianfang).

## 2. Dateilayout

```text
$0000  Header (52 B + Padding bis $0040)
pos_instruments   u16-Indextabelle + Instrument-Programme
pos_timbres       u16-Indextabelle + Timbre-Elemente
pos_monopatterns  u16-Indextabelle + Monopatterns
pos_divisions     num_divisions × 12 B
pos_songs         (num_songs+1) × 6 B   (letzter = Terminator)
pos_samples       (num_samples+1) × 10 B (letzter = Müll)
total_length      PCM-Bank (13308 B = $33FC), danach EOF
```

Indextabellen enthalten u16-Offsets relativ zum Header. Ein Element endet beim nächsten **größeren** Eintrag oder am Ende des Abschnitts. Zwei gleiche Einträge teilen sich ein Element: Das Original legt gleiche Elemente nur einmal ab.

## 3. PCM-Bank & Sample-Header

* PCM-Bank beginnt bei `total_length`. **L1 und L2 enthalten eine byte-identische Bank** (13308 B).
* Sample-Header (10 B): `u32 pos` (**relativ zur PCM-Bank**), `u16 len>>1`, `u16 pos_loop` (Bytes), `u16 repeat>>1`.
  Beweis: Ende des letzten Samples == Bankgröße (`$33FC`) in beiden Dateien.
* `repeat` = 1 Wort heißt: keine Schleife. Paula wiederholt danach das erste Wort der Welle, der Ton bleibt also auf dessen Wert stehen.
* Die Stücke aus Amberstar haben keine eigene Bank; sie teilen sich `hipc.samp` (57576 Byte).

| Sample | Länge | Loop | Bedeutung |
|---|---|---|---|
| 0–15 | 32 B | ganz | 16 Synth-Wellenformen |
| 16 | 16 B | ganz | Mini-Welle |
| 17 | 482 B | – | One-Shot |
| 18 | 6552 B | `$1028`, 1208 B | langes Sample mit Loop |
| 19, 20 | 692 B, 512 B | – | One-Shots |
| 21–28 | 16 B | ganz | Mini-Wellen |
| 29–33 | 720 / 2100 / 472 / 498 / 624 B | – | One-Shots |

## 4. Songs und Divisions

**Song** (6 B): `u16 start`, `u16 end`, `u16 speed`. `start` und `end` sind Nummern von Divisions, `end` gehört dazu.

| Datei | Song 0 | Song 1 |
|---|---|---|
| L1 | Division 0–167, Tempo 2 | Division 168–171, Tempo 3 |
| L2 | Division 0–124, Tempo 2 | – |

**Division** (12 B): je Stimme `u8 pattern`, `i8 transpose`, `u8 effect`.

| Effekt | Wirkung |
|---|---|
| `$00`–`$7F` | wird zu jeder Timbre-Nummer addiert |
| `$8x` | Ende des Songs (*ungeprüft*) |
| `$Ex` | **keine.** Steht in *Fanfares* und *Minor Quarrels*. Die Beschreibung von Pyrdacor nennt es das Tempo der Stimme; damit liefe das Schlagzeug in *Minor Quarrels* nach 2:21 aus dem Takt. |
| `$Fx` | Lautstärke der Stimme: `$F0` = 100 %, sonst (16 − x) · 6 % |

Nach `end` beginnt der Song von vorn. Hüllkurven, Instrumente und Wellen laufen dabei weiter.

## 5. Patterns

Eine Zeile dauert `Patterntempo · Songtempo` Ticks. Jede Stimme zählt für sich.

| Byte | Folge | Bedeutung |
|---|---|---|
| `$FF` | – | Ende, weiter mit der nächsten Division |
| `$FE` | `n` | Patterntempo = n + 1 |
| `$FD` | `n` | dasselbe, danach eine Zeile Pause |
| Note | `info`, `extra` nur wenn `info & $E0` | Note |

* `info` Bit 0–4: Timbre. Bit 5 (`$20`): Gleiten mit der Steigung `extra` (mit Vorzeichen). Bit 6 (`$40`): `extra` ist das Instrument statt dem des Timbres.
* Note 0 oder mit Bit 7: nur die Tonhöhe ändert sich, Instrument und Hüllkurve laufen weiter. Auch eine solche Note kann gleiten.

## 6. Instrumente

Ein Instrument ist ein kleines Programm. Je Tick läuft es bis zur nächsten Tonhöhe.

| Byte | Folge | Bedeutung |
|---|---|---|
| `< $E0` | – | Tonhöhe für diesen Tick, Halbtöne über der Note; mit Bit 7 unabhängig von Note und Transpose |
| `$E0` | `pos` | weiter bei Byte `pos` |
| `$E1` | – | Ende, die letzte Tonhöhe bleibt |
| `$E2` | `sample` | Welle von vorn, **Hüllkurve von vorn** |
| `$E3` | `step`, `depth` | Vibrato ändern; es läuft von seinem Stand aus weiter |
| `$E4` | `sample` | Welle wechseln, ohne den Ton zu unterbrechen: nur Adresse und Länge, sie gelten nach dem laufenden Durchgang |
| `$E5` | `sample`, `start`, `length`, `step` (16 Bit, in Wörtern), `speed` | ein Fenster der Welle spielen, das wandert; Hüllkurve von vorn |
| `$E6` | `length`, `step` (16 Bit), `speed` | das Fenster der laufenden Welle wandern lassen (*ungeprüft*) |
| `$E7` | `sample` | Hüllkurve von vorn; die Welle nur, wenn sie eine andere ist als beim letzten `$E7` |
| `$E8` | `n` | n Ticks warten |
| `$E9` | `sample`, `?` | Welle von vorn, zweiter Wert unbekannt (*ungeprüft*) |

* `$E7` hat ein eigenes Gedächtnis. `$E2` löscht es, `$E4` und `$E5` lassen es unberührt. Nach `$E2` beginnt `$E7` deshalb auch dieselbe Welle neu.
* Das Fenster von `$E5` rückt alle `speed + 1` Ticks um `step` weiter, zum ersten Mal nach ebenso vielen Ticks. Läge es danach nicht mehr ganz in der Welle, bleibt es stehen. `$E2`, `$E4` und `$E7` halten es an, eine neue Note allein nicht.
* Ein Programm ohne `$E0` oder `$E1` am Ende läuft in die Bytes des nächsten weiter.
* Die Welle beginnt nur durch diese Befehle von vorn, nie durch die Note selbst.

## 7. Timbres

Kopf (5 B): `speed`, `instrument`, `vibrato step`, `vibrato depth`, `vibrato delay`. Danach die Hüllkurve:

| Byte | Folge | Bedeutung |
|---|---|---|
| `< $E0` | – | Lautstärke (0–64), gilt `speed` Ticks |
| `$E0` | `pos` | weiter bei Byte `pos` des Timbres, der Kopf zählt mit |
| `$E1`–`$E7` | – | Ende, der letzte Wert bleibt |
| `$E8` | `n` | n Ticks halten. Danach gilt der letzte Wert noch `speed − 1` Ticks. |

* Instrument `$80`: Das laufende Instrument bleibt, wie es ist, auch wenn die Note eines nennt. Nur Hüllkurve und Vibrato beginnen neu.
* Eine Note setzt den Zähler der Hüllkurve auf `speed`, der erste Wert kommt also `speed − 1` Ticks später. Fast alle Instrumente beginnen mit `$E2` oder `$E7`; dann gilt er sofort.
* Die Beschreibung von Pyrdacor vertauscht `$E0` und `$E8`.

Ausgabe: `Lautstärke · Stimme / 100`, abgerundet, höchstens 64.

## 8. Tonhöhe

Index = Tonhöhe des Instruments + Note + Transpose, davon 7 Bit. Die Tabelle hat 72 Einträge; darüber kommt Periode 0 heraus, der Kanal steht dann still.

**Vibrato.** Eine Zahl `p` läuft als Dreieck zwischen 0 und `depth`. Sie beginnt bei `depth` und fällt. In jedem Tick, zuerst um `step` weiter: Käme `p` unter 0 oder über `depth`, bleibt es am Rand und dreht um. Dann

```text
periode += (periode · (p − depth / 2)) >> 10
```

`depth / 2` und der Schiebebefehl runden nach unten. Während `delay` passiert nichts.

**Gleiten**, danach. Mit t = 1 im ersten Tick:

```text
periode −= (periode · t · steigung) >> 10      (Betrag, abgerundet)
```

Es gibt keine Grenze: In Level 2 läuft ein Gleiten bis 0 und darüber hinaus; das Register bekommt dann Werte um 65500, und der Ton verschwindet.

## 9. Ein Tick

Der CIA-Zeitgeber zählt 14188 Takte bei 709379 Hz, das sind 49,9985 Ticks je Sekunde. Für jede Stimme der Reihe nach: Pattern, Instrument, wanderndes Fenster, Hüllkurve, Tonhöhe.

Beginnt eine Welle von vorn, schaltet der Player ihre DMA sofort ab und schreibt Adresse und Länge der ganzen Welle und Periode 4, damit das letzte Wort schnell zu Ende geht. Sind alle vier Stimmen gerechnet, folgen: DMA ein, dann Periode und Lautstärke aller Stimmen, zuletzt Adresse und Länge der Schleifen. In UADE vergehen je Stimme rund 150 µs, bis zum Einschalten also 0,15 bis 0,6 ms. `CosoVirtualMachine` bildet das nach.

## 10. Nachweis

`tools/amiga-hippel-registers.mjs` spielt jeden Song in UADE und bei uns und vergleicht Periode, Lautstärke, Neustarts, Adresse und Länge aller vier Stimmen in jedem Tick. Der Bericht liegt in `doc/verification/amiga/hippel-registers.json`. `test/amiga-hippel-registers.test.mjs` rechnet unsere Seite bei jedem Testlauf nach und vergleicht die Prüfsummen; dafür ist UADE nicht nötig. Wie man UADE dafür baut, steht in [amiga-measurement-tools.md](emulation/amiga/amiga-measurement-tools.md).

Die Wellenform vergleicht `tools/uade_fit.py`. Es rechnet, welcher Anteil der Energie von UADE sich aus unseren Stimmen ergibt, mit fester Zeitachse und mit ±40 Samples Spielraum je Tick (je 55 s, dieselben Aufnahmen):

| Stück | v1.8.11 (fest / Spielraum) | v1.8.12 |
|---|---:|---:|
| Level 1 | 91,2 / 97,1 % | 96,4 / 98,5 % |
| Level 2 | 92,1 / 98,3 % | 92,6 / 98,7 % |
| Level 6 | 87,5 / 97,3 % | 91,1 / 97,7 % |
| Dragonflight, Titel | 92,2 / 95,2 % | 97,1 / 98,7 % |
| Wings of Death, Titel (HIP) | 92,9 / 98,5 % | 92,9 / 98,5 % |

Der Rest liegt an Dingen unterhalb eines Ticks: UADE startet die DMA erst mit der nächsten Rasterzeile und rechnet die Abtastrate anders um. Die Lautstärke passt das Werkzeug in jedem Tick neu an; falsche Werte sieht es deshalb kaum. Dafür ist der Vergleich der Register da.

**Grenzen.** UADE ist selbst ein Emulator. Geprüft ist, dass der Nachbau dasselbe tut wie der Player, den UADE mitbringt. Ob das Spiel *Amberstar* eine leicht andere Fassung benutzt, wissen wir nicht.

**Warum frühere Fassungen danebenlagen.** Bis v1.8.11 beruhten die Regeln auf Vergleichen mit Aufnahmen. Die konnten weder falsche Lautstärken zeigen noch, ob ein Vibrato anders rundet. Falsch waren unter anderem: `$E2` ließ die Hüllkurve weiterlaufen (Level 6: falsche Lautstärke in 35 % der hörbaren Ticks), das Vibrato drehte zu früh um, `$E5` spielte zuerst die ganze Welle statt des Fensters, Instrument `$80` begann das Instrument neu, `$Ex` änderte das Tempo.

## 11. Laufzeit und Spulen

* `cosoSongTicks(mod, song)` spielt einen Song ohne Ton bis zum Ende. Der Parser setzt damit `length`. Findet sich in 30 Minuten kein Ende, bleibt es bei geschätzten 3:00.
* `passTick` zählt im Durchlauf und beginnt bei jeder Wiederholung mit 1. Daran erkennt die Oberfläche das Ende des Stücks.
* `seek(n)` beginnt von vorn und spielt n Ticks ohne Ton (20 000 Ticks dauern wenige Millisekunden). Der Zustand ist danach derselbe wie beim Durchspielen. Gehaltene Wellen klingen weiter, angeschlagen wird nichts.

| Datei | Song | Ticks | Anzeige |
|---|---|---|---|
| Wings of Death, Level 1 | 0 | 10752 | 3:35 |
| Wings of Death, Level 1 | 1 | 384 | 0:07 |
| Wings of Death, Level 2 | 0 | 8000 | 2:40 |
| Dragonflight, Titel | 0 | 22880 | 7:37 |

## 12. HIP: unkomprimierte Dateien mit eigenem Player

### 12.1 Warum kein Nachbau

Die Datei beginnt mit `BRA.W init` (Datei+0) und `BRA.W play` (Datei+4), danach folgt der **Original-Replay-Code** des Komponisten. Die Lektüre dieses Codes (68k-Disassembler `tools/m68k/disasm.mjs`) zeigt, dass es eine andere Fassung ist als der COSO-Player:

| | COSO-Player (Abschnitt 8) | HIP-Player (`title.hip`) |
|---|---|---|
| Portamento | proportional `period·t·slope>>10` | additiv `period -= (t·slope)>>5` (Akkumulator `+= slope<<11`, oberes Wort abgezogen) |
| Vibrato | Start `p = depth`, proportional `>>10`, Mitte `depth/2` | Start `pos = depth` (Offset 0), additiv in rohen Einheiten, Offset `pos - depth` zwischen `-depth` und `+depth` |

Eine Konvertierung in das COSO-Modell wäre deshalb nicht klanggleich. Statt die Semantik nachzubauen, wird der echte Code in einem M68000-Interpreter ausgeführt, wie UADE es tut.

### 12.2 Layout

Hinter der Signatur `TFMX` (hier `$0A94`) steht derselbe Zählerblock wie im COSO-Header (Zähler + 1 für Instrumente, Timbres, Patterns, Divisions; Songs und Samples direkt, dazu Bytes pro Pattern `$40`). Der Player berechnet die Abschnitte selbst:

| Abschnitt | Berechnung | Title.hip |
|---|---|---|
| Instrumente | `header + 32`, je 64 Byte | `$0AB4`, 39 |
| Timbres | + Instrumente, je 64 Byte | `$1474`, 48 |
| Patterns | + Timbres, je `patBytes` (64) | `$2074`, 153 |
| Divisions | + Patterns, je 12 Byte | `$46B4`, 132 |
| Songs | + Divisions, `(n+1)` × 6 Byte | `$4CE4`, 3 |
| Sample-Tabelle | + Songs, je **30 Byte** (Name, Startoffset, Länge in Words, Loop-Start, Loop-Länge) | `$4CFC`, 21 |
| PCM | + Sample-Tabelle | `$4F72` |

Subsongs sind für `init` **1-basiert** (`D0 = 0` setzt ein Stopp-Flag und schaltet alle Kanäle stumm).

### 12.3 Aus dem Original-Code gelesene Semantik

* **Takt:** Pro Tick wird ein Zähler heruntergezählt; bei 0 (alle `speed` Ticks, hier 4) läuft der Pattern-Schritt für alle vier Stimmen.
* **Pattern:** 32 Einheiten zu je 2 Byte (Note, Info), jede dauert `speed` Ticks. **Das Extra-Byte einer Note ist das Info-Byte der vorherigen Einheit** (`move.b -2(a3),76(a0)`), bei der ersten Einheit das letzte Byte des Patterns. Das Pattern endet bei Notenwert `1` oder Offset 64. Bit 7 der Note = Legato (kein Trigger). Division und Effekt wie in COSO (`$80` = Stopp).
* **Instrument-Opcodes** (Tabelle bei `$42C`): `E0` Loop auf absolute Position; `E1` Ende; `E2` Sample, **stoppt die DMA und merkt den Neustart vor**; `E3` Vibrato (Slope, Tiefe); `E4` Sample **ohne** DMA-Stopp, schreibt nur `AUDxLC`/`AUDxLEN` (Latch); `E5` Sample + Slide (9 Byte); `E6` Slide (6 Byte); `E7` Neustart **nur wenn das Sample wechselt**, die Hüllkurve wird **immer** zurückgesetzt; `E8` Instrument-Verzögerung in Ticks; `E9` Sample mit Offset (erzwungener Neustart).
* **Hüllkurve:** `E8` = **SUSTAIN(ticks)** (Zähler `71(a0)`), `E0` = **LOOP** auf `Operand - 5` (der Operand zählt den 5-Byte-Header mit), `E1`..`E7` halten, sonst Lautstärke.
* **DMA-Protokoll:** Neustart = `DMACON` löschen, `LC/LEN/PER/VOL` schreiben, drei Rasterzeilen warten, `DMACON` setzen, eine Zeile warten, danach `LC/LEN` der **Loop-Zeiger** schreiben. Die Wartezeiten sind Rasterzeilen-Schleifen auf `VHPOSR`.
* **Periodentabelle:** 72 Einträge ab `$A04`, dieselben wie in COSO; höhere Notenwerte lesen hinter die Tabelle.

### 12.4 Architektur

* `js/worklets/lib/m68k.js`: M68000-Interpreter (Integer-Befehlssatz, ohne Zyklen/Exceptions, ca. 75 Mio. Instruktionen/s, allokationsfrei im Betrieb). Nicht implementiert (meldet einen Fehler mit PC): BCD, TRAP, RTE/STOP/RESET, Line-A/F, MOVEP.
* `js/worklets/lib/hip-vm.js`: `HipVirtualMachine` ruft `init` und danach `play` pro Tick und übersetzt jeden Schreibzugriff auf `AUDx`/`DMACON` in die Hardware-API der Kanäle (`writeLC`, `writeLEN`, `writePER`, `writeVOL`, `startDMA`, `stopDMA`). Der Chip-RAM der Kanäle ist **derselbe Speicher**, in dem der Code läuft, absolute Sample-Adressen stimmen automatisch.
* `js/parsers/hip-parser.js`: prüft Einsprung und Layout und ermittelt die Original-Laufzeit; `parseCoso()` und damit `loadHipcFile()` delegieren bei `BRA.W` am Dateianfang dorthin. `hippel-player.js` wählt für `format === 'HIP68K'` die 68k-VM, sonst die `CosoVirtualMachine`, und ruft beide im Takt des CIA-Zeitgebers.
* **Loop und Laufzeit:** Die Stimmen-Struktur im Zustandsbereich wird über die vier Division-Zeiger im Abstand `$52` gefunden; das Zurücksetzen des Division-Offsets (`58(a0)` auf 0) markiert den Loop. Title.hip: 16896 Ticks = 5:37 (= 132 Divisions × 32 Einheiten × Speed 4).
* **Spulen:** Neustart des Players und Vorlauf ohne Ausgabe (der ganze Song in etwa 75 ms), danach werden die Kanäle aus den Schattenregistern neu aufgebaut.
* **Fehler im Player** (Instruktionslimit, unbekannter Opcode): die VM wird stumm und blockiert nicht.

### 12.5 Verifikation und Stand

* Interpreter: 19 Tests mit handassembliertem Code (Flags, Randfälle, Adressierungsarten, MOVEM, Schiebebefehle, MUL/DIV).
* Register-Übersetzung: Gegenprobe gegen die unabhängige Dekodierung des Orakels (`tools/m68k/hip-oracle.mjs`) über 600 Ticks: Periode, Lautstärke, `LC`, `LEN` und DMA-Zustand aller vier Kanäle stimmen in jedem Tick.
* Struktur: Die vom Interpreter gelaufene Songlänge (16896 Ticks) entspricht der aus den Daten berechneten (132 × 32 × 4).
* Loop: zwischen erstem und zweitem Durchlauf unterscheiden sich von 135168 Registerwerten nur 3, alle in den ersten Ticks.
* Spulen: bitgleich zu einem durchgehenden Lauf (Speicherabbild, Register, Position), auch aus dem laufenden Stück.
* Gegen UADE (Abschnitt 10): `title.hip` und `end.hipc` schreiben über die ganze Länge dieselben Register. Hinter dem ersten Song stehen Platzhalter aus einer einzigen Division. UADE zählt sie anders, sie sind nicht verglichen.
* **Rasterwartezeiten:** Der Player fragt `VHPOSR` ab; die Schreibzugriffe dahinter kommen um so viele Rasterzeilen später (`rasterTiming`, 227 Paula-Takte je Zeile).
* **Offen:** andere `.hip`-Dateien mit weiteren Befehlen (die VM meldet den ersten fehlenden Opcode mit PC).
