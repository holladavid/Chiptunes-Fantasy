# Der SID singt zweimal

## Und mit ihm Paula und der Yamaha: Die drei Stimmen der Heimcomputer-Ära von der Hauptplatine bis zur Echtzeit-Emulation in Chiptunes Fantasy

*Eine technische und musikalische Biographie der drei prägenden Heimcomputer-Soundchips — **MOS 6581/8580 SID** (Commodore 64), **MOS 8364 Paula** (Amiga) und **Yamaha YM2149F** (Atari ST): über die Ingenieure und Komponisten der 80er Jahre, über Registerkarten und Maschinensprache-Programmierung, über sterbende Halbleiter und moderne Ersatzschaltungen — und über ihre Echtzeit-Rekonstruktion samt visueller Messbank in Chiptunes Fantasy.*

> **Chiptunes Fantasy v2.0.0 (Buchausgabe v2.3 — Three Pillars Edition + Historisches Vorspiel, Komponisten-Zugaben & Geschichte der Demo-Effekte) · „Von Nerds für Nerds“**  
> Auf dem Stand von v2.0.0 sind Zugabe 12c, Kapitel 26 und Anhang D. Die übrigen Kapitel über *Chiptunes Fantasy* beschreiben v1.6.9. Seit v1.8.9 rechnen die C64-Kerne anders, seit v1.8.10 auch die Amiga-Kerne und seit v1.8.11 die Atari-Kerne; was heute gilt, steht in `doc/specs/emulation/c64/`, `amiga/` und `atari/`.  
> Dieses Buch erzählt zwei Geschichten, die untrennbar miteinander verwoben sind: die historische Entstehung der drei prägenden Soundchips der Heimcomputer-Ära samt den Programmierer-Komponisten, die ihnen durch Maschinencode Kunst entlockten, und die ingenieurwissenschaftliche Rekonstruktion aller drei Systeme im modernen Webbrowser. Historische Berichte, persönliche Erinnerungen der Pioniere und eigene Messungen werden bewusst unterschieden. „Exact“ bezeichnet in diesem Projekt das Ziel und die klar benannten Modellgrenzen eines spezifischen Nachbaus — nicht die vermessene Behauptung vollkommener Übereinstimmung mit jedem jemals gefertigten Exemplar aus Silizium.

---

## Prolog: Drei Dateien, die kein Klang sind

Wer klassische Heimcomputer-Musik auf seiner Festplatte betrachtet, sieht zunächst drei Rätsel der Sparsamkeit. Öffnet man eine Commodore-64-Datei wie Rob Hubbards `commando.sid` (`4,1 KB`), ein Amiga-Modul wie Jesters `elysium.mod` (`127 KB`) oder Jochen Hippels `level-1.hipc` (`18 KB`) und einen Atari-ST-Dump wie `level-1.ym` aus *Wings of Death* (`195 KB`) in einem Hexadezimal-Editor, blickt man nicht auf fertige MP3- oder WAV-Konserven. Stattdessen erscheinen kryptische Kopfzeilen und stille Kolonnen aus Zahlen:

```text
C64 (.sid):     0000: 50 53 49 44  00 02 00 7C ...  "PSID" -> 6502/6510-Maschinencode ($D400)
Amiga (.mod):   0438: 4D 2E 4B 2E ...               "M.K." -> 8-Bit-PCM-Samples + 4-Spur-Patterns
Amiga (.hipc):  0000: 43 4F 53 4F  00 00 00 40 ...  "COSO" -> Komprimierter 68000-Treiber + PCM
Atari ST (.ym): 0000: 59 4D 36 21  4C 65 4F 6E ...  "YM6!LeOnArD!" -> Interleaved 2-MHz-Registerstrom
```

Jedes dieser Formate verkörpert eine völlig eigene Antwort auf die Frage, **wie man Musik in winzige Speicher zwingt**:

| System & Chip | Typische Formate | Was tatsächlich in der Datei steckt | Wie daraus Klang entsteht |
|---|---|---|---|
| **Commodore 64** (`MOS 6581/8580 SID`) | `.sid` (`PSID`, `RSID`) | Ausführbarer 6510-Maschinencode plus Treiberdaten | Virtuelle CPU + CIA-Timer schreiben 50–400×/s in Hardware-Register `$D400–$D418` (plus PlaySID `$D41D+`) |
| **Commodore Amiga** (`MOS 8364 Paula`) | `.mod`, `.xm`, `.hipc`, `.hip` | 8-Bit-PCM-Samplebank + Pattern-Tabellen oder 68000-Treiber | Agnus-DMA holt Sample-Wörter aus dem Chip-RAM und füttert Paulas 4 Stereo-Kanäle (`L-R-R-L`) |
| **Atari ST** (`Yamaha YM2149F`) | `.ym` (`YM2!`–`YM6!`, `YMT1`/`YMT2`) | Bildweise aufgezeichnete 16-Byte-Registerströme + Digidrums | Register-Player + MFP-68901-Timer-Slots takten 3 Rechteckkanäle, Rausch-LFSR & 5-Bit-Hüllkurve |

Wenn *Chiptunes Fantasy* eine dieser Dateien im Browser lädt, wird deshalb nirgends ein vorgerenderter Audiostream abgespielt. Im Arbeitsspeicher entsteht für die Dauer des Stücks eine präzise getaktete Mikrowelt: Beim C64 arbeitet ein emulierter 6510-Prozessor im 985.248-Hz-PAL-Lockstep mit CIA-Timern und VIC-II-Badlines; beim Amiga füttert eine Agnus-Paula-DMA-Zustandsmaschine vier 16-Bit-Wortkanäle über das physische L-R-R-L-Routing und schaltet auf Wunsch die A500-Power-LED als Tiefpassfilter; beim Atari ST marschieren alle drei Tongeneratoren und MFP-Effektslots durch den 2-MHz-Takt eines Yamaha-PSG.

Die großen Durchbrüche der Computergeschichte ereignen sich fast immer dort, wo technische Strenge und künstlerische Vorstellungskraft aufeinanderprallen. Im Handbuch der schwedischen *Elektron SidStation* — eines Ende der neunziger Jahre gebauten MIDI-Synthesizers, in dessen Innerem ein echter alter C64-Soundchip arbeitete — fand sich dafür ein poetischer Satz: *„Der SID ist der klassische Synthesizer, um den herum niemals ein Gehäuse gebaut wurde.“* [[14]](#quellen) [[15]](#quellen)

Dieses fehlende Gehäuse schufen erst die Musiker mit ihrem Programmcode — und später die Entwickler von Emulatoren mit ihrer Mathematik. Doch mit Amiga und Atari ST tritt zu dieser Längsachse zwischen den 1980er Jahren und dem heutigen Browser eine faszinierende **zweite Achse**: drei völlig gegensätzliche Klangphilosophien an der historischen Schwelle von 8 zu 16 Bit.

* Der **C64 (SID)** ist ein echter **subtraktiver Analog-Hybrid-Synthesizer** auf Silizium.
* Der **Amiga (Paula)** bricht radikal mit der Wellenform-Synthese und setzt auf **4-kanaliges PCM-Sample-DMA** im Duett mit dem Coprozessor-Bus.
* Der **Atari ST (YM2149F)** wirkt auf dem Papier wie ein Anachronismus — ein klassischer **taktgetriebener 8-Bit-PSG** neben einer schnellen 68000-CPU —, den erst die Demoszene mit Timer-Interrupts zum Sprechen, Dröhnen und Flüstern brachte.

Darum singen nicht nur der SID, sondern mit ihm auch Paula und der Yamaha **zweimal**: das erste Mal auf den warm werdenden Hauptplatinen der achtziger Jahre, das zweite Mal als Echtzeit-Rekonstruktion im Browser. Zuvor spannen wir jedoch im folgenden **Vorspiel** den großen Stammbaum auf — von australischen Elektronenröhren über Spielhallen, japanische PCs und PC-Steckplätze bis an die Schwelle der 32-Bit-Ära.

---

# Vorspiel: Der Stammbaum des Siliziums — Von Röhrenpulsen zur Echtzeit-Synthese (1951–1996+)

*Warum ein Rechner von 1985 wie eine Rockgitarre schreien, ein zweiter wie eine Heimorgel quäken und ein dritter wie ein ganzes Orchester atmen konnte — ein Streifzug durch viereinhalb Jahrzehnte Soundchip-Geschichte, von australischen Elektronenröhren über Spielhallen, japanische Wohnzimmercomputer und PC-Steckplätze bis zur Rückkehr der alten Chips auf die moderne Bühne.*

---

Wer zum ersten Mal die Musik der achtziger und frühen neunziger Jahre im direkten Vergleich hört, begegnet einem merkwürdigen Rätsel. Warum klingt ein **Commodore 64** (1982) wie ein knurrender Analog-Synthesizer, ein **ZX Spectrum** aus demselben Jahr wie ein gezähmter Rasierapparat, ein **Nintendo NES** (1983) wie eine knackige Pop-Combo, ein **Sega Mega Drive** (1988) wie eine metallische Techno-Maschine und ein **IBM PC** von 1986 noch immer wie eine verirrte Eieruhr — obwohl sie alle mit nahezu identischer Halbleiter-Physik arbeiteten?

Die Antwort liegt nicht im Talent der Komponisten, sondern in einem stillen Wettrüsten auf den Hauptplatinen: **Speicherpreis pro Kilobyte, Busbreite, Taktquelle — und die Frage, ob ein Musiker oder ein I/O-Ingenieur den Zeichenstift hielt.** Bevor im Ersten Teil dieses Buches unsere drei Hauptdarsteller — **MOS 6581/8580 SID**, **MOS 8364 Paula** und **Yamaha YM2149F** — auf die Bühne treten, lohnt ein weiter Blick nach links und rechts. Denn keiner von ihnen fiel vom Himmel. Jeder sitzt auf einem Ast eines verzweigten Stammbaums, in dem sich Biographien, Zufälle, verweigerte Professuren, abgeschliffene Chip-Beschriftungen und gebrochene Firmenbündnisse auf verblüffende Weise kreuzen.

```mermaid
flowchart TD
    A["1951: CSIRAC (Röhren-Pulse, kein DAC)"] --> B["1957: Bell Labs MUSIC I (Erster DAC)"]
    B --> C["1972-1975: Pong & Gun Fight (TTL / Logik)"]
    C --> D["1978: Space Invaders (Diskret + TI SN76477)"]

    D --> P1["PSG & 1-BIT-FAMILIE"]
    D --> H1["HYBRID & SUBTRAKTIV"]
    D --> W1["WAVETABLE & PCM-DMA"]
    D --> F1["FM-SYNTHESE"]

    P1 --> P2["1977: Atari TIA (J. Miner)"]
    P2 --> P3["1978: GI AY-3-8910 / 1979: TI SN76489 & Atari POKEY"]
    P3 --> P4["1982: ZX Spectrum 1-Bit / IBM 8253 / RealSound"]
    P3 --> P5["1984: MOS TED (C16/+4) · 1985: Yamaha YM2149F ★"]
    P3 --> P6["1998: Neo Geo Pocket T6W28 (Stereo-SN76489)"]

    H1 --> H2["1981: MOS 6581 SID ★ (B. Yannes, C64 & C128)"]
    H2 --> H3["1986: Ensoniq ES5503 DOC (Apple IIGS)"]
    H3 --> H4["1992: Gravis UltraSound GF1 (OTTO-Linie)"]

    W1 --> W2["1980: Namco WSG (Pac-Man / Rally-X)"]
    W2 --> W3["1983: Ricoh 2A03 (NES) · 1987: Konami SCC / HuC6280"]
    W2 --> W4["1985: MOS 8364 Paula ★ (Miner & Keller, Amiga)"]
    W3 --> W5["1989: Game Boy DMG APU · 1990: Sony SPC700 (SNES)"]
    W4 --> W6["1992: Capcom QSound · 1994: Saturn SCSP / PS1 SPU / AWE32"]
    W5 --> W7["1996: N64 RCP/RSP (Software-Audio, Factor 5)"]

    F1 --> F2["1967/73: Chowning → Yamaha · 1983: DX7 / YM2151 (OPM)"]
    F2 --> F3["1984: Sharp X1 (CZ-8BS1) · 1986: Out Run · 1987: X68000"]
    F2 --> F4["OPN: YM2203 (PC-88) → YM2608 → YM2610 → YM2612 (MD)"]
    F2 --> F5["OPL: YM3812 (AdLib / SB) → YMF262 (OPL3)"]

    style H2 fill:#2c3e50,stroke:#f39c12,stroke-width:3px,color:#fff
    style W4 fill:#2c3e50,stroke:#f39c12,stroke-width:3px,color:#fff
    style P5 fill:#2c3e50,stroke:#f39c12,stroke-width:3px,color:#fff
```

Die drei mit einem Stern (`★`) markierten Stationen sind die Helden dieses Buches — doch die Reise zu ihnen (und weit über sie hinaus) zeigt, dass jede Generation dieselbe Frage neu erfand: **Wie verwandelt man Strom, Takt und endlichen Speicher in Gefühl?**

---

## V.1 Bevor es Soundchips gab: Röhrenpulse, diskrete Logik & sprechendes Silizium (1951–1978)

### Das absolute Gehör vor der Elektronenröhre (`CSIRAC`, 1951)

Am Anfang stand kein Synthesizer, sondern ein Fehlermelde-Lautsprecher. Im Radiophysics Laboratory im australischen Sydney hatten **Trevor Pearcey** und **Maston Beard** ab Ende der vierziger Jahre den **CSIR Mk1** (später **CSIRAC**) gebaut — einen raumfüllenden Röhrenrechner, den vierten speicherprogrammierbaren Computer der Welt. Direkt in die Bedienkonsole war ein simpler **Rola-5C-Lautsprecher** geschraubt, eigentlich nur dazu gedacht, die Operatoren durch ein kurzes Knacken zu warnen, wenn ein Programm endete oder in eine Schleife geriet. [[43]](#quellen)

Dass diese Maschine überhaupt sang, verdankt die Musikgeschichte einem glücklichen Zufall: **Geoff Hill**, der erste Programmierer des CSIRAC, kam aus einer zutiefst musikalischen Familie — Mutter Musiklehrerin, Schwester Musikerin — und besaß das **absolute Gehör**. Hill schickte keine Audiodaten an einen Wandler (einen solchen gab es noch gar nicht), sondern feuerte rohe Taktpulse direkt vom Datenbus der Maschine auf den Lautsprecher. Wenn die Programmschleifen schlampig getaktet waren, röchelte der Apparat nur zufälliges Geblubber; Hill hingegen zählte die Instruktionszyklen von Hand ab, bis ein sauberer Ton stand. Auf Australiens erster Computertagung im Sommer 1951 spielte der kolossale Doppelgaragen-Koloss live vor staunendem Publikum den Regimentsmarsch ***„Colonel Bogey“*** — gefolgt von Melodien wie *„The Bonnie Banks o’ Loch Lomond“* und *„Auld Lang Syne“*. Es hat keine originale Aufnahme überlebt, doch **Paul Doornbusch** rekonstruierte die Lochstreifenmusik Jahrzehnte später exakt — und kurz darauf nahm die BBC in Manchester bereits den britischen *Ferranti Mark 1* auf Tonband auf, die älteste erhaltene Aufnahme eines musizierenden Computers. [[43]](#quellen)

Den eigentlichen ingenieurwissenschaftlichen Urknall aber setzte 1957 **Max Mathews** in den Bell Laboratories: Auf einem Großrechner vom Typ `IBM 704` schrieb er **`MUSIC I`** und speiste Zahlenfolgen erstmals durch einen echten **Digital-Analog-Wandler (DAC)** in einen Lautsprecher. [[43]](#quellen) Zwischen diesem Moment und dem ersten Heimcomputer-Soundchip lagen kaum zwanzig Jahre.

### Die diskrete Spielhalle und das UFO auf dem `SN76477` (1972–1978)

In den frühen Spielhallen der siebziger Jahre kostete ein eigener Soundprozessor zu viel. *Pong* (1972) besaß keinen Soundchip — seine drei charakteristischen „Bips“ entstanden aus schlichten Spannungsspitzen seiner TTL-Logik. **Tomohiro Nishikados** *Western Gun* (1975; von Midway in den USA unter Verwendung eines Intel-8080-Mikroprozessors als ***Gun Fight*** adaptiert) gilt als Wegbereiter dieser neuen Software-Ära: *Gun Fight* inspirierte Nishikado direkt dazu, für sein nächstes Spiel eine eigene Intel-8080-Hardware samt Entwicklungswerkzeugen zu entwerfen. [[44]](#quellen)

Das Ergebnis erschien 1978 und fegte durch Japan wie ein Orkan: ***Space Invaders***. Sein unerbittlich pulsierender, immer schneller werdender Vier-Ton-Marsch — vielleicht das erste berühmte Beispiel *adaptiver* Videospielmusik — veranlasst bis heute unzählige Rückblicke, *Space Invaders* den „ersten Soundchip“ zuzuschreiben. Ein Blick auf die echte Platine korrigiert das Bild: [[44]](#quellen)

```text
  Intel 8080 CPU
    ├──► Latch OUT 3 (Bit-Schalter) ──► [Diskrete Analogschaltung]  ──► Marsch, Schuss, Explosion
    └──► Latch OUT 5 (Bit-Schalter) ──► [TI SN76477 Hybrid-Chip]    ──► Fliegende Untertasse (UFO)
```

Bis heute ist auf den originalen Taito-Platinen die diskrete Analogsektion für Bassmarsch, Laserschuss und Treffer identisch ausgeführt; Texas Instruments’ komplexer Analog-/Logik-Hybrid **`SN76477`** — eigentlich ein halber Analog-Synthesizer in einem 28-Pin-Gehäuse, dessen Klang per externen Widerständen und Kondensatoren „verdrahtet“ wurde — erlebte hier seinen ersten großen Mainstream-Einsatz vor allem für den schwirrenden Ton der roten **fliegenden Untertasse**. [[44]](#quellen)

Fast zeitgleich, ebenfalls 1978 bei Texas Instruments, betrat eine völlig andere Silizium-Art die Bühne: **`TMC0280` / `TMS5100`**, der erste in sich geschlossene **LPC-Sprachsynthesizer-Chip** für das Lernspielzeug *Speak & Spell*. Das kleine Team um **Larry Brantingham, Paul S. Breedlove, Richard H. Wiggins und Gene A. Frantz** goss ein zehnstufiges Gitterfilter (*Linear Predictive Coding*) auf einen einzigen Baustein — plötzlich konnte ein Taschenrechner mit rauer Roboterstimme buchstabieren, und seine Nachfolger (`TMS5220`) brachten kurz darauf Spielhallen-Automaten und Flipper zum Sprechen. [[46]](#quellen)

---

## V.2 Die Pionier-Konsolen, der Krieg der PSGs & die Kunst des Nichts (1977–1988)

### Jay Miner übt in Sunnyvale: `TIA` (1977) und `POKEY` (1979)

Wer die Vorgeschichte des Amiga-Chips *Paula* (Kapitel 4) verstehen will, muss acht Jahre zurück nach Kalifornien blicken. 1977 entwarf **Jay Miner** (gemeinsam mit **Steve Mayer, Ron Milner und Joe Decuir**) für die Spielekonsole **Atari 2600 (VCS)** den Grafik- und Soundbaustein **`TIA`** (*Television Interface Adaptor*). Weil **null Byte Video-RAM** in der Konsole steckten, musste der Programmierer jedes einzelne Fernsehbild Zeile für Zeile in Echtzeit zeichnen — und die zwei Tonkanäle des TIA mussten sich zwischen diesen knappen Pausen mit einer winzigen Auswahl an schiefen Polynom-Frequenzteilern begnügen. Manche Töne der zwölfstufigen Tonleiter existierten schlicht nicht; ganze Spielesoundtracks klangen charmant „verstimmt“, weil der Chip zwischen zwei benachbarten Teilerwerten wählen musste. [[45]](#quellen)

Nur zwei Jahre später, für die Heimcomputer **Atari 400 und 800** (1979), übernahm **Doug Neubauer** die Rolle des Klangarchitekten — und schuf den legendären **`POKEY`** (*„POts and KEYs“*), ein 40-poliges Multifunktionswunder, das Tastaturabfrage, Poti-Eingänge, serielle Ein-/Ausgabe und Zufallszahlen in einem Baustein bündelte. „Nebenbei“ besaß er vier Timer, die *„im Rückwärtsgang“* als **vier unabhängige Audiokanäle** arbeiteten: Sie ließen sich zu hochpräzisen **16-Bit-Tonhöhen** oder knarzenden **Hochpassfiltern** koppeln, und in doppelter oder vierfacher Bestückung donnerten sie bald in Stereo durch Ataris Vektor-Spielhallen wie ***Tempest*** und ***Star Wars***. Das Schönste an der POKEY-Geschichte aber ist Neubauer selbst: Im selben Halbjahr 1979, während die Hardware gerade zusammenlief, programmierte der Chip-Entwerfer im Alleingang in **8 KB ROM und 8 KB RAM** ein echtes 3D-Weltraumspiel, das seinem Chip alles entlockte — ***Star Raiders***, den Urahn aller Weltraum-Simulationen. [[45]](#quellen) Und **Roy Glover** setzte dem Baustein 1983 mit dem beschwingten *M.U.L.E.*-Thema (das später auch auf den C64 portiert wurde) ein Ohrwurm-Denkmal. [[45]](#quellen)

### Die beiden Volksempfänger: `GI AY-3-8910` (1978) & `TI SN76489` (1979)

Auf der Weltbühne der frühen achtziger Jahre teilten sich zwei spottbillige **PSG-Chips (*Programmable Sound Generators*)** fast den gesamten Markt auf:

1. **General Instrument `AY-3-8910` / `-8912` (1978):** Eigentlich als Begleitbaustein für GIs 16-Bit-Prozessor `CP1610` oder die `PIC1650`-Familie erdacht, eroberte dieser 3-Stimmen-Chip mit seinem Rauschkanal, seiner *einen* gemeinsamen 16-Stufen-Hüllkurve und zwei 8-Bit-I/O-Ports eine schier unglaubliche Geräteparade: die Konsolen **Intellivision** und **Vectrex**, die Heimcomputer **Amstrad CPC**, **Oric-1**, **MSX**, **ZX Spectrum 128** sowie die **Mockingboard**-Erweiterungskarte für den **Apple II** — und Bally-Flipper! In den Spielhallen setzte Konami 1983 bei ***Gyruss*** (gestaltet von Yoshiki Okamoto, der kurz darauf zu Capcom wechselte, um *1942* und *Street Fighter II* zu prägen) dem Chip ein irrwitziges Denkmal: Gleich **fünf `AY-3-8910` plus ein DAC**, zwei Z80, ein 6809 und ein 8039 donnerten in echtem diskreten Stereo eine rasende Rock-Bearbeitung von **Johann Sebastian Bachs *Toccata und Fuge in d-Moll* (`BWV 565`)** durch den Raum! [[46]](#quellen) Und genau diesen `AY-3-8910` lizenzierte **Yamaha** wenig später mit schaltbarem Taktteiler und doppelt so feiner **32-Stufen-Hüllkurve** als **`YM2149F`** — den dritten Hauptdarsteller unseres Buches im Atari ST (Kapitel 5 & 17). [[29]](#quellen)
2. **Texas Instruments `SN76489` (1979):** Ursprünglich für den eigenen `TI-99/4A` entworfen (`TMS9919` / `SN94624`), wanderte der schlichte 16-Pin-PSG (3 Rechteckstimmen, 1 Rauschkanal, 16 Lautstärkestufen, keinerlei Hardware-Hüllkurve) in den britischen **BBC Micro**, die **ColecoVision**, den **IBM PCjr** und **Tandy 1000** sowie als integrierter VDP-Klon ins **Sega Master System** (etwa **Tokuhiko „Bo“ Uwabos** *Phantasy Star*, 1987), den **Game Gear** (mit Stereo-Schaltregister!) und als sekundärer Begleitchip sogar ins **Sega Mega Drive**. [[46]](#quellen)

### Commodores Seitensprünge: `VIC`, `TED` — und der vergessene `Commodore 128`

Selbst innerhalb von Commodore blieb der `6581` nicht allein. Im Vorgänger **VIC-20** steckte der Video-und-Audio-Kombi-Chip **`VIC` (`6560/6561`)** mit drei Tonstimmen und Rauschen; und 1984 setzte Commodore bei den glücklosen Büro-Ablegern **C16 und Plus/4** auf den Sparkommissar **`TED` (`7360/8360`)** — nur zwei dürre Rechteckkanäle (einer wahlweise Rauschen) und ein herber Rückschritt gegenüber dem Brotkasten. [[46]](#quellen)

Umso tragikomischer wirkt Commodores letzter 8-Bit-Rechner, der **Commodore 128** (1985, maßgeblich entworfen von Bil Herd, Dave Haynie und Frank Palaia). Er schleppte zwei CPUs (`MOS 8502` mit 1–2 MHz und `Zilog Z80` mit 4 MHz), 128 KB RAM und einen 80-Zeichen-RGBI-Chip mit sich herum — und bekam endlich jenes **`BASIC 7.0`**, nach dem sich C64-Käufer seit 1982 die Finger geleckt hatten: mit den eingebauten Befehlen **`SOUND`, `ENVELOPE`, `VOL`, `TEMPO`, `PLAY` und `FILTER`**! Nur kam dieses Geschenk drei Jahre zu spät: Die Spielemacher schalteten die Maschine fast immer sofort in den C64-Kompatibilitätsmodus, und im Inneren saß weiterhin **ein einziger SID** — ein `6581` in den Kunststoff-Modellen (`C128` / `C128D`) bzw. ein nicht direkt austauschbarer `+9V`-`8580` im späteren Metallgehäuse des **`C128DCR`**. [[46]](#quellen) Ein einziges Rollenspiel zeigte, was der C128 im Hintergrund wirklich hätte leisten können: **Origin Systems’ *Ultima V: Warriors of Destiny* (1988)** — auf dem C64 aus Speichermangel komplett stumm, schaltete es im nativen **Commodore-128-Modus** den gesamten SID-Soundtrack von **Kenneth W. Arnold** frei! [[46]](#quellen)

### Die Kunst des Nichts: `ZX Spectrum` 1-Bit & `Access RealSound` (1982–1988)

Dass Musik zur Not überhaupt keinen Soundchip braucht, bewiesen zwei radikale Minimal-Welten:

* **Der `ZX Spectrum 48K` (1982):** Besaß exakt **einen einzigen 1-Bit-Piezo-Ausgang** — nur Strom an oder Strom aus, kein Lautstärkeregister, keine zweite Stimme. Trotzdem machte ein blutjunger Brite namens **Tim Follin** genau daraus ein Wunder: In den Titelmusiken zu ***Chronos*** (1987) und ***Agent X II*** (1987) mischte seine Z80-Routine mehrere virtuelle Stimmen in Software zu rasenden Impulsfolgen zusammen — auf einem nackten Spectrum 48K erklingen schwebende Mehrstimmigkeit, Schlagzeug und sogar scheinbare Lautstärkefades! (Auf dem `ZX Spectrum 128` reichte Follin in *Agent X II* sogar lässig die Snare-Drums an den eingebauten `AY`-Chip weiter.) [[48]](#quellen)
* **Der IBM PC (`Intel 8253`) & `Access RealSound` (1988):** Auch der Ur-PC von 1981 konnte nur über seinen Systemtimer (`Intel 8253`) piepsen. Ende der achtziger Jahre reichte das **Steve Witzel** bei **Access Software** — er meldete eine verblüffend elegante **6-Bit-PCM-Technik per Pulsweitenmodulation** zum US-Patent (`US5054086 A`) an: **`RealSound`**! Statt auf teure Soundkarten zu warten, ließ der Treiber Kanal 0 des Timerchips (`PIT 0`) im gewünschten Sample-Takt feuern und lud bei jedem Interrupt den aktuellen 6-Bit-Lautstärkewert in den **One-Shot-Modus von `PIT 2`**, der direkt am Lautsprecher-Gatter hing. Je höher der Samplewert, desto länger blieb die Membran unter Spannung: [[47]](#quellen)

```text
  PIT 0 (Sample-Takt, z.B. 8 kHz):   │       │       │       │       │
                                     ▼       ▼       ▼       ▼       ▼
  PIT 2 (One-Shot PWM -> Speaker):  ┌───┐   ┌─┐     ┌─────┐ ┌──┐    ┌────┐
                                    │   │   │ │     │     │ │  │    │    │
                                  ──┘   └───┘ └─────┘     └─┘  └────┘    └──
  Träge Lautsprechermembran glättet:  ~~~~ mittlerer ~~~ kleiner ~~~~ großer Pegel
                                          Hub             Hub         Hub
```

In ***World Class Leader Board*** (1988), ***Echelon*** (1988), ***Mean Streets*** (1989), ***Links*** (1990) sowie lizenziert in Legend Entertainments *Spellcasting 101–301* und *Companions of Xanth* (1993) sprachen und sangen PCs plötzlich aus dem blanken Gehäuseblech — bis fallende Soundkartenpreise das Kunststück überflüssig machten. [[47]](#quellen)

---

## V.3 Jenseits der Rechteckwelle: 32-Byte-Wavetables, Modul-Cheating & Bob Yannes’ zweiter Streich (1980–1989)

Während europäische Heimcomputer noch um Rechteckwellen feilschten, schlugen japanische Arcade- und Konsolen-Ingenieure ab 1980 eine ganz andere Abkürzung ein: Statt teure analoge Filter zu bauen, legten sie **winzige 32-Sample-Wellenformen in kleinen Speichern (`Wavetable`)** ab und tasteten sie variabel ab.

### Von `Namco WSG` (1980) zum `Ricoh 2A03` im NES (1983)

Den Auftakt machten **Namco**-Automaten mit dem **`WSG`** (*Waveform Sound Generator*): In ***Pac-Man*** (1980), ***Rally-X*** (1980, von **Toshio Kai**) und ***Galaga*** (1981) lasen drei Kanäle frei wählbare 4-Bit-Wellenformen aus PROM-Speicher aus — weicher, runder und melodischer als jeder starre Rechteck-Piepser. 1984 setzte **Junko Ozawa** diesem Baustein mit ***The Tower of Druaga*** ein Denkmal, bei dem Designer Masanobu Endo nach eigener Darstellung sogar ein Spiel erst um ihr Musikstück herum entwarf. [[52]](#quellen)

1983 goss Nintendo dann zusammen mit Ricoh das wohl einflussreichste 8-Bit-Audio-Paket der Weltgeschichte ins **Famicom / NES**: den **`Ricoh 2A03`** (NTSC) bzw. **`2A07`** (PAL). Direkt neben einem abgewandelten 6502-Prozessorkern saßen fünf eigenwillige Stimmen: **zwei Pulskanäle** (vier schaltbare Tastverhältnisse), **ein gestufter Dreieckskanal** (als satter Bass ohne Lautstärkeregister!), **ein Rauschkanal** — und **ein 1-Bit-DPCM-Samplekanal** (Delta-Modulation auf einem 7-Bit-DAC). Selbst die Spielhalle borgte sich diesen Chip aus: *Donkey Kong 3* (1983) verbaute kurzerhand *zwei* `2A03`-CPUs. Komponisten wie **Yukio Kaneoka**, **Koji Kondo** (*Super Mario Bros.*, 1985), **Hirokazu „Hip“ Tanaka** (der in *Metroid* von 1986 keine fröhlichen Jingles, sondern bedrohliche Alien-Minimalmusik komponierte), **Naoki Kodaka** (der in Sunsofts *Journey to Silius* von 1990 — einem geplatzten *Terminator*-Lizenzspiel — knallende DPCM-Bässe zündete) und **Tim Follin** (*Solstice*, 1990, *Silver Surfer*) formten daraus ein klangliches Weltkulturerbe. [[48]](#quellen)

### Der Trick im Steckmodul: `Konami SCC` (MSX) und `VRC6` (Famicom)

Weil die japanischen Steckmodulschächte des **MSX** und des **Famicom (60 Pins)** analoge Audio-Rückführleitungen besaßen, kamen die Entwickler auf eine hinreißend freche Idee: **Reicht der Soundchip im Rechner nicht, löten wir einfach einen neuen *ins Spielmodul*!**

* **MSX — `Konami SCC` (`K051649` / `SCC+ K052539`):** Konamis *Sound Creative Chip* schenkte dem ohnehin musikalischen MSX (der schon einen `AY-3-8910` trug) **fünf zusätzliche 32-Byte-/8-Bit-Wavetable-Kanäle** — direkt aus dem Cartridge-Slot! (Beim Ur-`SCC` teilten sich Kanal 4 und 5 ein Wellenform-RAM; erst `SCC+` trennte sie vollständig.) Legendäre Soundtracks wie ***Nemesis 2 / Gradius 2***, ***Salamander***, ***Space Manbow*** (1989; u. a. Tsuyoshi Sekito, Yuji Takenouchi, Michiru Yamane und Yuko Kurahashi), ***Snatcher*** (1988) und ***Metal Gear 2: Solid Snake*** (1990; *„Theme of Solid Snake“*, *„Frequency 140.85“*, *„Zanzibar Breeze“*) verwandelten den 8-Bit-Rechner in eine kleine Fusion-Band. [[48]](#quellen)
* **Famicom vs. NES — Der tragische 72-Pin-Schnitt (`Konami VRC6`):** Das japanische Original von *Castlevania III*, ***Akumajou Densetsu*** (1989; u. a. Hidenori Maezawa, Yoshinori Sasaki, Jun Funahashi und Yukie Morimoto), brachte im Modul den **`Konami VRC6`** mit: zwei zusätzliche Pulskanäle (8 Tastverhältnisse) und eine **schneidende Sägezahnwelle**! Doch als Nintendo das westliche NES auf **72 Pins** (samt `10NES`-Kopierschutzchip) umbaute, **strich Nintendo die analogen Audio-Pins aus dem Modulschacht** und verbannte sie an den kaum genutzten Expansion-Port am Geräteboden. Die Folge: Konami baute die westliche Version auf Nintendos `MMC5`-Mapper um, und westliche Spieler hörten jahrelang eine spürbar abgespeckte Fassung — während Sammler heute mit umgelöteten Adaptern den verlorenen Sägezahn retten! [[48]](#quellen)

Ähnlich konsequent setzte 1987 **Hudson Softs `HuC6280`** in der **PC Engine / TurboGrafx-16** gleich auf **sechs 5-Bit-Wavetable-Kanäle**, während Nintendos tragbarer Megahit **Game Boy (`DMG-CPU B`, 1989)** vier Kanäle inklusive eines frei programmierbaren Wave-RAM-Kanals (Kanal 3) mit Hirokazu Tanakas kompaktem Soundtreiber ins Kinderzimmer brachte. Selbst hier verbarg sich ein berühmter Silizium-Kobold: Auf dem klassischen `DMG`-Game-Boy **beschädigt ein erneutes Antriggern von Kanal 3 genau einen Takt vor dem Auslesen die ersten vier Bytes des Wave-RAMs** — ein Hardware-Bug, der erst im *Game Boy Color* verschwand und heute Emulatoren wie *SameBoy* bis aufs Einzelbit beschäftigt! [[49]](#quellen)

### Bob Yannes’ zweiter Streich: `Ensoniq ES5503 DOC` (*Apple IIGS*, 1986)

Und was machte eigentlich **Bob Yannes**, nachdem er Commodore und seinen `6581` verlassen hatte? Gemeinsam mit Albert Charpentier, Charles Winterble und Bruce Crockett gründete er **Ensoniq** — und konstruierte ohne den fünfmonatigen C64-Zeitdruck seinen lang erträumten polyphonen Traumchip: den **`ES5503 DOC` (*Digital Oscillator Chip*)**. [[50]](#quellen)

Er trieb die legendären Sampler-Synthesizer ***Mirage***, ***ESQ-1*** und ***SQ-80*** an — und ab dem **15. September 1986** auch einen Heimcomputer, der in Europa oft im Schatten von Amiga und Atari ST übersehen wurde: den **Apple IIGS** (*„Graphics and Sound“*)! Der `ES5503` arbeitete mit **32 zeitgemultiplexten Phasenakkumulator-Oszillatoren** und **`64 KB` eigenem Sound-RAM**; Apples Systemsoftware paarte sie zu **16 Stimmen** (wovon ein Paar fest als Interrupt-Taktgeber reserviert blieb, also **15 echte Stereo-Stimmen** — *MIDISynth* bündelte sogar vier Oszillatoren pro Note für sieben überfette Stimmen!). [[50]](#quellen) In Spielen wie Doug Fultons ***Zany Golf*** (1988) klang dieser Außenseiter schon 1986 verblüffend rund — und ein ferner Enkel dieser Ensoniq-Linie sollte sechs Jahre später die PC-Demoszene sprengen.

---

## V.4 Das Yamaha-FM-Imperium: Vom verweigerten Professorenstuhl ins Mega Drive (1967–1992)

### Der Mann, den Stanford nicht behalten wollte (John Chowning)

Eine der schönsten Anekdoten der gesamten Musiktechnik beginnt im Herbst **1967** im *Artificial Intelligence Laboratory* der Universität Stanford. Inspiriert von einem *Science*-Artikel von Max Mathews aus dem November 1963 — der ihn noch lachend warnte, bloß *„nicht die Lochkarten fallen zu lassen“* — spielte der junge Musik-Doktorand **John Chowning** mit digitalem Vibrato herum. Als er Geschwindigkeit und Tiefe der Tonhöhenschwankung weit über 20 Hertz in den hörbaren Bereich schob, verschwand das Wackeln: Stattdessen entstanden schimmernde Glocken, drahtige Blechbläser und glasige E-Pianos aus nur **zwei simplen Sinuswellen** — die **Frequenzmodulations-Synthese (FM)**. [[51]](#quellen)

Stanford hielt Chownings Computermusik 1972 für *„zu abgedreht“* (*too out there*) und **verweigerte ihm die Lebenszeit-Professur (*Tenure*)**. Zum Glück reichte er sein Patent ein, das die Universität ab 1973 an **Yamaha** lizenzierte. Chownings „zu abgedrehte“ Gleichung spülte Stanford über **22 Millionen US-Dollar** in die Kasse, verwandelte Yamaha in einen Halbleiter-Giganten — und schenkte der Welt 1983 den **`DX7`** sowie eine ganze Armada bezahlbarer FM-Soundchips! Im März **2026**, im Alter von 91 Jahren, nahm Chowning dafür einen **Technical Grammy** entgegen. [[51]](#quellen)

### `YM2151 OPM` (1983): *Out Run*, *Sharp X1* und die kaputte Produktions-ROM

Noch im selben Jahr wie der `DX7` lieferte Yamaha mit dem **`YM2151` (`OPM`)** den ersten großen Ein-Chip-Stereo-FM-Synthesizer für Spielhallen und japanische Computer: **8 Kanäle × 4 Operatoren** (gepaart mit einem externen `YM3012`-DAC). [[52]](#quellen)

* **Sega *Out Run* (1986):** Yu Suzukis sonniges *„Driving Game“* koppelte den `YM2151` mit **`SegaPCM` (`15,625 kHz`)**. **Hiroshi Kawaguchi** schrieb dazu drei Titel, die der Spieler vor Fahrtantritt wie im **Autoradio** wählen durfte — ***„Magical Sound Shower“***, ***„Passing Breeze“*** und ***„Splash Wave“*** (plus ***„Last Wave“*** für die Highscore-Liste). Eine wunderbare Nerd-Enthüllung lieferte Jahre später die Aufnahme der *20th-Anniversary*-CD direkt vom echten Spielhallen-Board: Komponist **Manabu Namiki** und Kawaguchi stutzten, weil irgendetwas „schräg“ klang — bis sich herausstellte, dass **eines der Serien-ROMs des originalen *Out Run*-Automaten tatsächlich defekte Wellendaten** ausgeliefert hatte! [[52]](#quellen)
* **Japanische Traumrechner — `Sharp X1` (`CZ-8BS1`) & `X68000`:** In Japan wurde der `YM2151` sogar zum Schreibtisch-Klangstandard. Der feine **Sharp `X1` / `X1 turbo`** kombinierte seinen internen `AY-3-8910` über die FM-Steckkarte **`CZ-8BS1`** direkt mit einem **`YM2151`** — und der legendäre **`Sharp X68000`** (1987) setzte neben denselben `YM2151` noch einen ADPCM-Sprach-/Samplebaustein (`OKIM6258`), sodass Arcade-Konvertierungen im Kinderzimmer wie das Münzgerät klangen. [[52]](#quellen)

### Die `OPN`-Dynastie: Wie Yuzo Koshiro mit einem Walkman Geschichte schrieb

Besonders genial verband Yamaha in der **`OPN`-Serie** seine 4-Operator-FM-Kanäle einfach mit einem eingebauten **`YM2149`/SSG-Kern** — der Geist unseres Atari-ST-Chips lebte hier mitten in Japan weiter!

* **`YM2203` (`OPN`, NEC `PC-8801mkIISR`):** 3× 4-Op-FM + 3 SSG-Kanäle. Ein gewisser **Yuzo Koshiro** — geboren 1967, seit dem dritten Lebensjahr von seiner Mutter Tomo am Klavier trainiert und als Kind drei Jahre lang in Improvisation unterrichtet von einem damals noch unbekannten Filmkomponisten namens **Joe Hisaishi** (später weltberühmt durch *Studio Ghibli*!) — besaß anfangs nur einen stummen Ur-`PC-88`, weil der neue `mkIISR` unerschwingliche **`250.000 Yen`** kostete. Also schlich sich der Schüler mit einem **Walkman** in die Spielhalle, nahm Junko Ozawas Musik von *The Tower of Druaga* direkt vom Lautsprecher ab und tippte sie bei einem Klassenkameraden auf dessen `88SR` nach! Unter dem Pseudonym **`YK-2`** veröffentlichte er seine Songs im *Microcomputer Basic Magazine*, wo ihn die Leser ehrfurchtsvoll den **„PSG God“** tauften, schrieb seinen eigenen FM-Treiber **`MUCOM88`** — und wurde mit 18 Jahren bei **Nihon Falcom** eingestellt, wo er mit **Mieko Ishikawa** den unsterblichen Soundtrack zu ***Ys: Ancient Ys Vanished Omen*** (1987; *„First Step Towards Wars“*, *„Beat of the Terror“*) erschuf! [[52]](#quellen)
* **`YM2608` (`OPNA`) & `YM2610` (`OPNB`, SNK *Neo Geo*, 1990):** Die großen Brüder wuchsen auf 6 FM-Kanäle + ADPCM an. Im **Neo Geo** (`YM2610`, betrieben an `8 MHz` mit externem `YM3016`-DAC und einer eigenen `Z80`-Sound-CPU) vereinte Yamaha **4 FM-Kanäle + 3 SSG + 6 feste `18,5-kHz`-ADPCM-A-Kanäle (12 Bit aus 4 Bit) + 1 variablen `ADPCM-B`-Kanal (16 Bit bis `55,5 kHz`)** — genug Feuerkraft für **Takushi Hiyamutas** jazzig-explosives ***Metal Slug*** (1996) und *The King of Fighters*! (Die Taito-Variante `YM2610B` legte sogar noch zwei FM-Kanäle auf 6 drauf.) [[53]](#quellen)
* **`YM2612` (`OPN2`, Sega *Mega Drive / Genesis*, 1988):** Um Kosten zu sparen, strich Sega beim `OPNA` das SSG (im Videochip `VDP` saß ohnehin ein `SN76489`-Klon für Master-System-Abwärtskompatibilität!) und das ADPCM (Kanal 6 ließ sich stattdessen manuell als 8-Bit-PCM-DAC füttern). Vor allem aber sparte Yamaha den externen DAC ein und integrierte eine eigene Wandlerstufe — deren **9-Bit-Quantisierung (die oberen 9 Bit der 14-Bit-Operatoren) und markanter Spannungssprung zwischen `-1` und `0` („Ladder Effect“)** bei leisen Pegeln und Ausklängen eine raue, metallische Übernahmeverzerrung erzeugte! [[53]](#quellen) Genau diese „Unsauberkeit“ verlieh **Masato Nakamuras** *Sonic the Hedgehog* (*„Green Hill Zone“*, 1991; Nakamura schrieb die Melodien parallel zu einem Album seiner J-Pop-Band *Dreams Come True*!) und **Yuzo Koshiros & Motohiro Kawashimas** von Tokios Nachtclubs inspiriertem ***Streets of Rage 2*** (1992; *„Go Straight“* — Detroit-Techno und House aus einer Konsole!) ihren unverwechselbaren Biss. [[53]](#quellen)

---

## V.5 Die großen PC-Soundkriege: Abgeschliffene Chip-Namen, *iMUSE* & der Kampf um den ISA-Slot (1987–1994)

Auf dem IBM PC tobte ab 1987 innerhalb von nur sieben Jahren ein gnadenloser Formatkrieg um die freien 8- und 16-Bit-ISA-Steckplätze:

```mermaid
timeline
    title Die 7-jährigen PC-Soundkriege (1987–1994)
    1987 : AdLib (YM3812 OPL2, Mono, $388/$389)
         : Creative Game Blaster (2× Philips SAA1099)
         : Roland MT-32 (LA-Synthese, Luxus-MIDI)
    1988 : Access RealSound (6-Bit PWM auf PC-Speaker)
         : Sierra King's Quest IV (AdLib-Durchbruch!)
    1989 : Sound Blaster 1.0 (OPL2 + 8-Bit PCM + Gameport)
    1991 : LucasArts iMUSE (Monkey Island 2)
    1992 : YMF262 OPL3 (SB Pro 2.0 / SB16)
         : Gravis UltraSound GF1 (32-Ch RAM, Ensoniq OTTO)
    1993 : Doom (SC-55 MIDI vs. OPL2) · Second Reality (GUS)
    1994 : Sound Blaster AWE32 (E-mu EMU8000, SoundFont, SIMMs)
```

### Der kanadische Professor und die abgeschliffene Chip-Nummer (`AdLib`, 1987)

Die Rettung des stummen IBM PC begann in Quebec: **Martin Prevel**, ein ehemaliger Musikprofessor und Vize-Dekan der Université Laval, gründete **Ad Lib, Inc.** und brachte 1987 die **`AdLib Music Synthesizer Card`** auf den Markt — im Kern kaum mehr als ein **`Yamaha YM3812` (`OPL2`, 9× 2-Op-FM oder 6 Melodie + 5 Rhythmus, Mono, Ports `$388/$389`)** mit Standard-Logik für den 8-Bit-ISA-Bus. Ein köstliches Detail auf frühen Revisionen: **Ad Lib schliff die Yamaha-Beschriftung auf dem `YM3812` schlicht ab**, damit die Konkurrenz nicht einfach abschaute — ein Trick, der bald aufflog, weil die Karte ohnehin nur aus Katalogbauteilen bestand! [[54]](#quellen) Den Durchbruch erkämpfte 1988 **Sierra On-Lines *King’s Quest IV: The Perils of Rosella*** (mit rund 40 Minuten Musik von Filmkomponist **William Goldstein**). [[54]](#quellen)

**Creative Labs** hatte zunächst mit dem **`Game Blaster` (`C/MS`)** auf zwei **`Philips SAA1099`** (Stereo-Rechteckwellen — denselben Chip nutzte auch das britische **`SAM Coupé`**) gesetzt und gegen AdLibs FM verloren. Im November 1989 schlug Creative mit der **`Sound Blaster 1.0`** (`CT1320`, Codename *Killer Card*) vernichtend zurück: Sie war **100 % AdLib-kompatibel** (derselbe `YM3812`), ergänzte aber **einen eigenen 8-Bit-PCM-Kanal** für echte Sprache und Explosionen sowie einen **Joystick-/MIDI-Port**, der auf PCs einen knappen ISA-Steckplatz sparte! [[54]](#quellen) AdLibs verspätete Antwort — die edle `AdLib Gold 1000` mit **`YMF262 OPL3`** und 12-Bit-PCM, aber *ohne* Sound-Blaster-Kompatibilität — riss die Firma 1992 in die Insolvenz. Der `OPL3` (18× 2-Op oder 6× 4-Op + 6× 2-Op, 8 Wellenformen, LCR-Stereo) setzte sich dennoch durch — in der `Sound Blaster Pro 2.0` und `Sound Blaster 16`, auch wenn viele Spiele weiter für die neun Stimmen des alten `OPL2` schrieben. [[54]](#quellen)

### Luxus-Klasse `MT-32`, LucasArts’ *iMUSE* und der große *Doom*-Irrtum

Während die Masse auf `OPL2` lauschte, träumten PC-Spieler mit großem Geldbeutel von Rolands externem MIDI-Modul **`MT-32`** (`LA-Synthese`, kombiniert mit kurzen Anschlag-Samples) — veredelt 1990/91 durch LucasArts: Aus Ärger darüber, wie starr die Musik in *The Secret of Monkey Island* lief, erfanden die Komponisten **Michael Land** und **Peter McConnell** (im Verbund mit **Clint Bajakian**) für ***Monkey Island 2: LeChuck’s Revenge*** (1991) die patentierte Engine **`iMUSE` (*Interactive Music Streaming Engine*)**. McConnell verglich sie treffend mit einem **Orchestergraben (*„pit orchestra“*)**: Sie passt Übergänge live an die Geschwindigkeit des jeweiligen PCs an. Spaziert Guybrush Threepwood in ***Woodtick*** von einem Haus ins nächste, schaltet `iMUSE` taktsynchron ganze Instrumentengruppen um und blendet nahtlos zwischen Variationen desselben Themas! [[54]](#quellen) Und ein Jahr später demonstrierten **Frank Klepacki, Paul Mudra und Dwight Okahara** in Westwood Studios’ Echtzeitstrategie-Urknall ***Dune II*** (1992) den riesigen Klangspagat zwischen `AdLib`, `MT-32` und `SC-55`. [[54]](#quellen)

Und hier wartet einer der größten Irrtümer der Spielegeschichte: Wer 1993 ***Doom*** spielte, prägte sich **Bobby Princes** Heavy-Metal-Riffs (*„At Doom’s Gate“*) meist über den kratzigen `OPL2`-Synthesizer seiner Sound Blaster ein. In Wahrheit aber **komponierte Prince den Soundtrack auf einem General-MIDI-Modul, dem `Roland Sound Canvas SC-55`** — die `DMX`-Soundbibliothek rechnete die Noten für den Großteil der DOS-Spieler erst zur Laufzeit notdürftig auf FM herunter! [[54]](#quellen)

### Die Enkel des SID auf der ISA-Karte: `Gravis UltraSound` (1992) & `AWE32` (1994)

1992 geschah schließlich das Unglaubliche — **Amiga-Denken zog in den PC ein**. Die kanadische Firma **Advanced Gravis** entwickelte mit **Forte Technologies** den **`GF1`** (gefertigt von ICS als `ICS11614`): ein direkter Abkömmling von **Ensoniqs `OTTO` (`ES5506`)** und damit ein geistiger Nachfahre von Bob Yannes’ C64- und Apple-IIGS-Architektur! [[54]](#quellen) Auf der **`Gravis UltraSound` (`GUS`)** landeten Samples direkt in eigenem Karten-RAM und wurden von bis zu **32 Hardware-Stimmen** ohne CPU-Last zusammengemischt (**14 Stimmen bei `44,1 kHz` bis 32 Stimmen bei `19,2 kHz`**)! Zwar verpasste die `GUS` mangels nativer Spieleunterstützung den kommerziellen Sieg über Creative — doch die **PC-Demoszene** erhob sie in den Olymp, angeführt von **Future Crews *Second Reality*** (*Assembly ’93*, **Purple Motion & Skaven** in *Scream Tracker 3*)! [[54]](#quellen)

Creatives finale Antwort im März **1994** war ein 356 mm langer Koloss: die **`Sound Blaster AWE32`**, ausgerüstet mit dem **`EMU8000`** — entworfen vom legendären Sampler-Pionier **Dave Rossum** bei **E-mu Systems** (mit `1 MB` General-MIDI-ROM, `0,5 MB` Onboard-DRAM, erweiterbar über 30-Pin-SIMMs, 32 Sample-Kanälen und **`SoundFont`**-Unterstützung). [[54]](#quellen) Danach hatten CD-ROMs bald genug Platz für fertige WAV- und MP3-Aufnahmen: Der alte Traum der Echtzeit-Synthesekarte starb langsam am eigenen Überfluss.

---

## V.6 Die Reifeprüfung des Samplings & der programmierbare Abschied vom Soundchip (1990–1999)

### Der Opernbariton rettet einen Rebellen: `Sony SPC700` (SNES, 1990) & `PlayStation SPU` (1994)

Die dramatischste Personalgeschichte der Konsolen-Ära begann im Kinderzimmer eines Sony-Ingenieurs namens **Ken Kutaragi**: Als er seine Tochter auf einem Nintendo *Famicom* spielen hörte, fand er den Klang furchtbar. Ohne offiziellen Auftrag seiner Vorgesetzten entwarf Kutaragi im Geheimen für Nintendo den revolutionären Sound-Coprozessor des **Super Nintendo (`SNES`)**: den **`SPC700` / `S-SMP` + `S-DSP`** — ein komplett von der Haupt-CPU entkoppeltes System mit **8 ADPCM/BRR-Kanälen (`32 kHz`), 16-Bit-DSP, Hardware-Echo und exakt `64 KB` Sound-RAM**. Als Sonys Führungsetage die geheime Arbeit entdeckte, wollte sie Kutaragi auf der Stelle feuern — doch **Sony-Präsident Norio Ohga, ein ausgebildeter ehemaliger Opernbariton**, hörte sich den Klang des `SPC700` an, erkannte sofort das Genie und nahm Kutaragi unter seinen persönlichen Schutz! [[55]](#quellen) Mit Komponisten wie **Koji Kondo** (*Super Mario World*), **Kenji Yamamoto & Minako Hamano** (*Super Metroid*, 1994; *„Lower Norfair“*, *„Lower Brinstar“*), **David Wise** (*Donkey Kong Country*) und einmal mehr **Tim & Geoff Follin** (*Plok!*, 1993; *„Beach / A Line in the Sand“*) bewies der Chip, was aus winzigen 64 KB komprimierten BRR-Samples und einem edlen Echo-Puffer herauszuholen war. [[55]](#quellen)

Und als Nintendo im **Juni 1991 auf der CES in Chicago** Sony öffentlich düpierte — Stunden nach Sonys Präsentation des gemeinsamen CD-Add-ons *„Play Station“* verkündete Nintendo einen Konkurrenzdeal mit Philips —, gab Ohga Kutaragi freie Hand für eine eigene Konsole: die **Sony PlayStation (1994)**! Ihr Herzstück im Tonbereich war die **`SPU` (*Sound Processing Unit*)** mit **24 ADPCM-Kanälen bei `44,1 kHz`, `512 KB` RAM und Hardware-Hall**. Und ihr berühmtester Ton? Der legendäre **Start-Akkord von Takafumi Fujisawa** (Frühling 1994) ist *keine* CD-Aufnahme — er wird **bei jedem Einschalten live im Firmware-Sequencer auf allen 24 SPU-Stimmen gleichzeitig** aus nur **drei winzigen ADPCM-Samples** zusammengemischt! [[55]](#quellen)

### Spielhallen-3D & zwei gegensätzliche 32-Bit-Philosophien: `QSound` vs. `Sega Saturn SCSP`

Kurz vor der PlayStation hatte **Capcom** in der Spielhalle (`CPS-1.5` 1992 / `CPS-2` 1993, u. a. *Super Street Fighter II* und *Turbo*, mit Musik von **Yoko Shimomura, Isao Abe und Syun Nishigaki**) mit **`QSound` (`DL-1425`)** gezeigt, was ein schneller DSP leisten kann: Ein **`AT&T DSP16A`**, gepaart mit einem `TDA1543`-Dual-16-Bit-I2S-DAC und einem `TC9185P`-Lautstärkeregler, mischte **16 PCM-Kanäle** in patentiertem 3D-Stereo-Raumklang. [[55]](#quellen)

Und Sega setzte im **Sega Saturn (1994)** — sowie seinen engen Arcade-Verwandten **`ST-V`, `Model 2` und `Model 3`** — auf ein echtes Monster aus dem Hause Yamaha: den **`SCSP` (`YMF292-F`, `22,58 MHz`)**, dirigiert von einem eigenen **`Motorola 68EC000`**! Ein kurzer Strukturvergleich zeigt, wie grundverschieden Saturn (etwa **Yoshitaka Azumas** *Panzer Dragoon: „Flight“*, 1995) und PlayStation denselben `512 KB`-RAM nutzten: [[55]](#quellen)

```text
  SEGA SATURN — Yamaha SCSP (YMF292-F)           SONY PLAYSTATION — SPU
  ─────────────────────────────────────          ───────────────────────────
  32 Generatoren (frei konfigurierbar:           24 feste ADPCM-Kanäle
     8-/16-Bit PCM ODER FM — sogar alle 32          (Hardware-Dekompression,
     verkoppelt zu 1 Mega-FM-Stimme!)                44,1 kHz, 16 Bit)
  512 KB RAM — KEINE ADPCM-Kompression!          512 KB RAM — komprimiertes ADPCM!
  FH-1 DSP (128 Schritte, 16 Presets)            Integrierter Hardware-Reverb
  Steuer-CPU: eigener 68EC000                    Gesteuert vom R3000A-Bus
```

### Der Kreis schließt sich: `Nintendo 64 RSP` & Factor 5 (1996–1999)

Mit dem **Nintendo 64 (1996)** endete die klassische Geschichte dedizierter Soundchips auf dramatische Weise: Das N64 **besaß überhaupt keinen eigenen Soundchip mehr**! Stattdessen entwarf **Silicon Graphics (SGI)** im *Reality Coprocessor (`RCP`)* den frei programmierbaren Vektor-Prozessor **`RSP` (*Reality Signal Processor*)** — **acht 16-Bit-Rechenspuren, nur `4 KB` Programmspeicher und `4 KB` Datenspeicher** —, der per austauschbarem **Microcode** abwechselnd 3D-Geometrie *und* Audio berechnete. [[55]](#quellen)

Und wer schrieb für diese gesperrte, kaum dokumentierte SGI-Maschine einige der raffiniertesten Audio-Microcodes der Welt? **Genau unsere deutschen Amiga- und C64-Veteranen aus Kapitel 9!** Das Kölner Studio **Factor 5** — mit **Chris Hülsbeck, Thomas Engel und Rudolf Stember** — schuf das Werkzeugsystem **`MusyX`**, entwickelte mit LucasArts die Sprachkompression **`MORT`**, trieb *Star Wars: Rogue Squadron* zu unmöglicher Audio-/Grafikpracht und half den Angel Studios 1999 dabei, **zwei komplette PlayStation-CDs von *Resident Evil 2* auf ein einziges `64 MB`-N64-Modul zu pressen** — inklusive aller Videosequenzen und **eines kompletten Soundtracks in Dolby Surround**, konvertiert von **Hülsbeck, Stember und Engel**! [[55]](#quellen) Vom C64-*Soundmonitor* (1986) über Amiga-*TFMX* (1990) bis zu Dolby-Surround-Microcode auf einem SGI-Vektorprozessor (1999): selten zog sich ein Lebenswerk geradliniger durch die Siliziumgeschichte.

### Das letzte Aufbäumen des alten PSG: `Neo Geo Pocket` (`T6W28`, 1998/1999)

Als eigentlich schon überall 32-Bit-CDs rotierten, verabschiedete sich die klassische PSG-Ära mit einem liebenswerten Exoten: SNK startete 1998/99 den **Neo Geo Pocket / Color** mit dem frechen Werbespruch *„I am not BOY“*. Im Inneren steuerte ein `Z80` (`3,072 MHz`) Toshibas **`T6W28`** an: im Kern **zwei partielle `SN76489A`-PSGs in Stereo** mit getrennten linken/rechten Lautstärke-Abschwächern je Kanal plus **zwei direkten 6-Bit-DACs** — gekrönt 1999 von Sacnoths Taktik-RPG ***Faselei!*** (*Yoshitaka Hirota & Kazumi Mitome*), dessen Hauptthema sogar mit echtem **Gesang** aus dem winzigen Handheld erklang! [[55]](#quellen)

---

## V.7 Die späte Renaissance: Ein Game Boy auf der Bühne & 60 Chips unter einem Dach (2000–heute)

Eigentlich hätten all diese Chips um die Jahrtausendwende im Elektroschrott landen müssen. Doch das Gegenteil geschah — genau wie im Vierten Teil dieses Buches für SID, Paula und YM2149 beschrieben:

* **2000 — `Little Sound Dj` (`LSDj`):** Am **6. Juli 2000** veröffentlichte der Schwede **Johan Kotlinski** (*Role Model*) — aufgewachsen, wie so viele in diesem Buch, mit **C64 und Amiga `ProTracker`** — seinen ersten großen Assembler-Wurf: **`LSDj`**, einen Live-Tracker, der aus dem klobigen Vier-Kanal-Game-Boy per Flash-Modul einen Bühnen-Synthesizer mit Dual-Sample-Wiedergabe, Wellenform-Synthesizer, Sprache und MIDI-Sync machte. [[56]](#quellen)
* **Ab 2021 — `Furnace`:** Und mit dem offenen Multi-System-Tracker **`Furnace`** (gestartet von **`tildearrow`** und einer internationalen Community, DefleMask-kompatibel) schloss sich auch auf der Werkzeugseite der Kreis: **Über 60 historische Soundchips** — vom `Atari 2600 TIA` über `C64 SID`, `NES 2A03`, `SNES SPC700`, `Mega Drive YM2612`, `OPL3`, `SAA1099` bis zu `SN76489` und `YM2149F` — laufen hier Seite an Seite auf modernen High-Accuracy-Kernen (`Nuked`, `reSID`, `SameBoy`, `ymfm`, `MAME`, `SAASound` u. a.), sogar wild kombinierbar! [[56]](#quellen)

Was *Furnace* für das **Komponieren** ist, will *Chiptunes Fantasy* im Browser für das **Hören, Vergleichen und Verstehen** sein.

---

## V.8 Die große Vergleichsmatrix, fünf entzauberte Mythen & die Übergabe an drei Legenden

### 24 Meilensteine auf einen Blick

| Jahr | Chip / Verfahren | System(e) | Stimmen & Prinzip | Berühmter Track / Einsatz |
|---:|---|---|---|---|
| **1951** | `CSIRAC` (Bus-Pulse) | CSIR Mk1 | 1-Bit-Rohpulse (kein DAC) | *Colonel Bogey* (Geoff Hill) |
| **1977** | `Atari TIA` | Atari 2600 | 2 Ch, schiefe Polynom-Teiler | Pionier ohne VRAM (Jay Miner) |
| **1978** | Diskret + `SN76477` | *Space Invaders* | Analoge Effekte + Hybrid-UFO | Adaptiver 4-Ton-Marsch |
| **1978** | `GI AY-3-8910` | CPC, MSX, ZX128 | 3 Rechteck + Noise + 16-Stufen-Env | *Gyruss* (5× AY, Bach BWV 565!) |
| **1979** | `TI SN76489` | TI-99/4, BBC, SMS | 3 Rechteck + Noise, keine Hüllkurve | *Phantasy Star*, *PCjr / Tandy* |
| **1979** | `Atari POKEY` | Atari 8-Bit, Arcade | 4 Ch, 16-Bit-Paarung & HP-Filter | *Star Raiders*, *M.U.L.E.* |
| **1980** | `Namco WSG` | Arcade | 3× 32-Byte-PROM-Wavetable | *Pac-Man*, *Rally-X*, *Tower of Druaga* |
| **1981** | **`MOS 6581 SID` ★** | **C64, C128** | **3× Hybrid + Analogfilter (B. Yannes)** | ***Commando*, *Wizball*, *Ultima V* (C128)** |
| **1982** | `1-Bit`-Beeper / `PIT` | ZX Spectrum, PC | 1-Bit-Software-PWM (*RealSound*) | *Chronos*, *Agent X II*, *Mean Streets* |
| **1983** | `Ricoh 2A03 / 2A07` | Famicom / NES | 2 Puls, 1 Tri, Noise, 1 DPCM | *Metroid*, *Journey to Silius*, *Solstice* |
| **1983** | `Yamaha YM2151 OPM` | Arcade, X1, X68k | 8× 4-Op-FM Stereo (`YM3012`) | *Out Run* (*Magical Sound Shower*) |
| **1985** | **`MOS 8364 Paula` ★** | **Amiga 1000–4000** | **4× 8-Bit-PCM-DMA (`L-R-R-L`)** | ***Turrican II*, *Elysium*, *Hardwired*** |
| **1985** | **`YM2149F` ★** | **Atari ST** | **3× Rechteck + 32-Stufen-HEG** | ***Wings of Death*, *Union Demo*** |
| **1986** | `Ensoniq ES5503 DOC` | Apple IIGS, Mirage | 32 Wavetable-Osz. (B. Yannes) | *Zany Golf* (15 Stereo-Stimmen) |
| **1987** | `Konami SCC` / `VRC6` | MSX / Famicom | 5× Wave / 2 Puls + Sägezahn | *Metal Gear 2* / *Akumajou Densetsu* |
| **1987** | `YM3812` → `YMF262` | AdLib, SB, SB16 | 9× 2-Op → 18× 2-Op / 6× 4-Op FM | *King’s Quest IV*, *Doom* (Fallback) |
| **1988** | `YM2612 OPN2` | Mega Drive | 6× 4-Op-FM / DAC (*Ladder Effect*) | *Sonic*, *Streets of Rage 2* |
| **1989** | `DMG-CPU B` APU | Game Boy | 2 Puls, Wave-RAM, Noise | *Tetris*, *LSDj* (2000) |
| **1990** | `Sony SPC700 / S-DSP` | SNES | 8× BRR-ADPCM + Echo (`64 KB`) | *Plok!*, *Super Metroid* |
| **1992** | `QSound` (`DL-1425`) | CPS-1.5 / CPS-2 | 16 PCM-Kanäle + 3D-Stereo-DSP | *Super Street Fighter II Turbo* |
| **1992** | `GF1` / `EMU8000` (94) | GUS / AWE32 | 14–32 Hardware-PCM-Stimmen im RAM | *Second Reality* (1993) |
| **1994** | `SCSP` / `PS1 SPU` | Saturn / PS1 | 32 PCM/FM / 24 ADPCM (`512 KB`) | *Panzer Dragoon* / Boot-Akkord |
| **1996** | `SGI RCP / RSP` | Nintendo 64 | Programmierbarer Vektor-Microcode | *Resident Evil 2* Dolby Surround |
| **1998** | `Toshiba T6W28` | Neo Geo Pocket | Dual-`SN76489A` Stereo + 2× 6-Bit-DAC | *Faselei!* (1999) |

### Fünf Nerd-Mythen, die dieses Vorspiel entzaubert

1. ***„Space Invaders hatte den ersten vollwertigen Soundchip.“*** → Der legendäre Marsch lief noch über **diskrete Analogschaltungen**; der **`TI SN76477`** lieferte primär das UFO. [[44]](#quellen)
2. ***„Castlevania III klang überall gleich.“*** → Nur das japanische *Akumajou Densetsu* enthielt den **`VRC6`** mit Sägezahn; Nintendo ließ im **72-Pin-NES** die Audio-Rückführung aus dem Modul weg. [[48]](#quellen)
3. ***„Doom wurde für AdLib/OPL2 komponiert.“*** → Bobby Prince schrieb die Musik in General MIDI auf einem **`Roland Sound Canvas SC-55`**; die `DMX`-Engine rechnete sie für die breite Masse live auf FM herunter. [[54]](#quellen)
4. ***„Das Mega Drive klingt nur in schlechten Emulatoren so rau.“*** → Nein: Die **9-Bit-Quantisierung plus Übernahme-Sprung („Ladder Effect“)** steckte direkt im integrierten Wandler des echten **`YM2612`**. [[53]](#quellen)
5. ***„Der PlayStation-Startsound ist eine kurze WAV-Datei.“*** → Er wird bei jedem Einschalten in Echtzeit aus **drei winzigen ADPCM-Samples über alle 24 SPU-Stimmen** gespielt. [[55]](#quellen)

---

### Übergabe an unsere drei Legenden

Erst vor diesem gewaltigen Panorama zeigt sich die wahre Größe der drei Heimcomputer-Chips, denen der Rest dieses Buches gewidmet ist. **Keiner** von ihnen war „der objektiv beste Chip der Welt“ — aber jeder stand exakt im Brennpunkt einer unvergleichlichen Revolution:

* Der **MOS 6581/8580 SID** (Kapitel 1) war nicht bloß besser als `TIA`, `AY` oder `SN76489` — er war ein echter **subtraktiver Analog-Synthesizer**, geschmiedet aus Musiker-Instinkt.
* **MOS 8364 Paula** (Kapitel 4) nahm die **DMA-Sample-Zukunft** um sieben Jahre vorweg — als der PC noch auf `AdLib` wartete und noch keine *Gravis UltraSound* oder *AWE32* kannte.
* Und der **Yamaha YM2149F** (Kapitel 5) hielt die stolze Flagge des klassischen `AY-3-8910`-PSGs bis weit in die 16-Bit-Ära hoch — bis junge Coder ihn mit Timern so hart trieben, dass er fast wie seine beiden berühmten Rivalen klang.

Zeit, das Gehäuse zu öffnen und in **Norristown im Frühsommer 1981** anzufangen.

---

# Erster Teil: Drei Klang-Philosophien — Die Chips und ihre Väter

## 1. Fünf Monate in Norristown — Bob Yannes, Charles Winterble und das Wunder von 1981

Im Frühsommer des Jahres 1981 herrschte in den Laboren von MOS Technology in Norristown, Pennsylvania, eine Atmosphäre zwischen Aufbruch und Belagerungszustand. Commodore-Gründer Jack Tramiel — ein Mann, der den Markt für Heimcomputer wie einen Kriegsschauplatz betrachtete und nach der Maxime *„Business is war“* handelte — hatte die Losung ausgegeben, dass bis zur Consumer Electronics Show (CES) im Januar 1982 ein neuer Rechner fertig sein musste. Nicht irgendein Nachfolger des erfolgreichen VIC-20, sondern eine Maschine mit 64 Kilobyte Speicher, deren Grafik und Klang alles in den Schatten stellen sollten, was Atari, Apple oder Texas Instruments zu bieten hatten.

Für den Klang dieses geplanten Rechners war ein vierundzwanzigjähriger Ingenieur namens **Robert „Bob“ Yannes** verantwortlich.

Yannes war kein gewöhnlicher Schaltkreis-Entwerfer. Er hatte an der Villanova University Elektrotechnik studiert, nebenbei Philosophiekurse belegt und verbrachte seine Freizeit damit, eigene analoge Synthesizer zu löten und elektronische Musik von Kraftwerk, Tangerine Dream oder Wendy Carlos zu analysieren. Als MOS Technology ihn einstellte, geschah das nicht zuletzt deshalb, weil er verstand, wie musikalische Klänge physikalisch entstehen. [[1]](#quellen)

Als Yannes sich die Soundchips ansah, die Anfang der achtziger Jahre in Heimcomputern und Spielautomaten steckten — etwa Ataris TIA, den Texas Instruments SN76489 oder den General Instrument AY-3-8910 —, empfand er als Musiker fast körperliches Unbehagen. „Ich hielt die vorhandenen Soundchips für primitiv“, erinnerte er sich später. „Sie waren offensichtlich von Leuten entworfen worden, die nichts von Musik verstanden.“ [[1]](#quellen) Jene Bausteine waren bessere Signalgeber: Sie konnten starre Rechteckwellen piepsen lassen und ein wenig Rauschen für Explosionen beimischen, doch es fehlte ihnen alles, was einem Ton Ausdruck, Wärme und zeitliche Form verleiht (wie im **Vorspiel** am Beispiel von `TIA`, `SN76489`, `AY-3-8910` und `POKEY` beschrieben).

Yannes wollte keinen Computer-Piepser bauen. Er wollte einen echten, subtraktiven Synthesizer auf ein einziges Stück Silizium bannen — ein Instrument in der Tradition von Bob Moog und Dave Smith (*Sequential Circuits*), nur geschrumpft auf die Fläche eines Fingernagels. [[11]](#quellen) [[12]](#quellen)

Gemeinsam mit **Albert Charpentier**, der parallel den neuen Grafikchip VIC-II entwarf, und unter der Rückendeckung des MOS-Entwicklungsleiters **Charles Winterble** genoss Yannes eine Freiheit, die in großen Konzernen selten ist. Es gab keine endlosen Gremiensitzungen, keine Marketing-Abteilungen, die ihm vorschrieben, wie viele Register ein Chip haben durfte. Als Winterble sah, was Yannes auf dem Reißbrett entwarf, sagte er trocken: *„Dieses Ding ist jetzt schon zehnmal besser als alles andere da draußen — und zwanzigmal besser, als es eigentlich sein müsste.“* [[14]](#quellen) Es gab nur eine unerbittliche Bedingung: Das Design musste im Herbst 1981 stehen, damit die ersten Prototypen rechtzeitig zur Messe im Januar 1982 aus der Fertigung kamen.

In knapp fünf Monaten zeichnete Yannes die Architektur des **MOS 6581** (dokumentiert auch in seinem 1983 eingereichten und 1987 erteilten US-Patent 4,677,890). [[10]](#quellen) Statt simpler Frequenzteiler spendierte er dem Chip drei unabhängige Stimmen mit hochauflösenden 24-Bit-Phasenakkumulatoren. Jede Stimme erhielt vier wählbare Grundwellenformen — Dreieck, Sägezahn, eine in 4.096 Stufen regelbare Pulswelle und Rauschen —, dazu einen eigenen Hüllkurvengenerator mit Attack, Decay, Sustain und Release (ADSR). Man konnte die Oszillatoren über *Hard Sync* hart miteinander verkoppeln oder über *Ringmodulation* metallische Glockenspektren erzeugen. Und am Ende der Kette saß der eigentliche Geniestreich: ein echtes, analoges Multimode-Filter mit einstellbarer Resonanz, das über zwei externe Kondensatoren an den Gehäuse-Pins 1 bis 4 beschaltet wurde und dem digitalen Oszillatorsignal jene organische Wärme verlieh, die man sonst nur von großen Tasteninstrumenten kannte. [[2]](#quellen)

Eigentlich träumte Yannes davon, dass sein Chip weit über den Heimcomputer hinaus Karriere machen würde. Er hatte das Bauteil so ausgelegt, dass mehrere Exemplare kaskadiert werden konnten, um einen professionellen polyphonen Synthesizer mit acht oder sechzehn Stimmen anzutreiben. Tatsächlich zeigte Dave Smiths Firma Sequential Circuits — damals berühmt für den *Prophet-5* — Interesse an dem Baustein. Doch der ungeheure Verkaufserfolg des Commodore 64 (mit rund 17 Millionen verkauften Geräten das meistverkaufte Einzelmodell der PC-Geschichte) machte diese Pläne zunichte: Commodore benötigte jedes einzelne produzierte Exemplar für die eigene Rechnerfertigung. [[1]](#quellen) [[14]](#quellen)

So geschah etwas Ironisches: Der Chip kam nicht zu den Synthesizer-Spielern in die großen Studios — stattdessen verwandelte er Millionen von Kinder- und Jugendzimmern in Studios. Als Yannes Commodore 1984 verließ, um gemeinsam mit Charpentier und Winterble den Synthesizer-Hersteller **Ensoniq** zu gründen (dessen *Mirage*-Sampler die Musikwelt revolutionieren sollte), hatte sein Erstlingswerk bereits begonnen, eine eigene Musikkultur zu prägen.

## 2. Die Schönheit eines unvollkommenen Bauteils — NMOS, Silizium-Launen und der Übergang zum 8580/6582

Der kanadische DSP-Entwickler David Viens, der für seine Instrumentensammlung *chipsounds* dutzende historische Soundchips untersuchte, brachte das Wesen des SID auf eine knappe Formel: *„Dieser Chip bedarf keiner Vorstellung. Er ist mit Abstand der berühmteste Musikchip der Welt. Und er ist zugleich mit Abstand der komplexeste analog-hybride Chip von allen — und dementsprechend der am schwersten zu emulierende.“* [[15]](#quellen)

Wer verstehen will, warum gerade der frühe SID — der **MOS 6581** — bis heute wie ein lebendiges Wesen verehrt wird, muss sich von der Vorstellung verabschieden, ein Computerchip sei ein fehlerfreies Uhrwerk.

Der 6581 war ein **Hybrid-Chip**. Während seine Zähler, Register und Hüllkurven digital arbeiteten (`+5V` Versorgungsspannung), bestanden seine Digital-Analog-Wandler (DACs), sein Multimode-Filter und seine Ausgangsverstärker aus analogen Schaltungen, die eine zusätzliche **`+12V`-Spannung (`VDD` an Pin 28)** benötigten. Und beide Welten mussten im selben, damals bei MOS üblichen **NMOS-Halbleiterprozess** (mit Strukturbreiten von 6 bis 7 Mikrometern) gefertigt werden — einem Verfahren, das für digitale Logikgatter gedacht war, sich für präzise analoge Verstärker jedoch als ausgesprochen widerspenstig erwies. [[1]](#quellen) [[10]](#quellen)

Yannes musste improvisieren. Die Operationsverstärker im Inneren des Chips besaßen nur eine begrenzte Verstärkung; die Feldeffekttransistoren (FETs), die im Filter als spannungsgesteuerte Widerstände dienten, streuten von Produktionslauf zu Produktionslauf erheblich. Selbst das offizielle Datenblatt des 6581 enthielt einen fast entschuldigenden Hinweis darauf, dass die Filterkennlinie erheblichen Fertigungsschwankungen unterliege. [[2]](#quellen)

Aus genau diesen physikalischen Unzulänglichkeiten entstand jedoch der unverwechselbare Charakter des 6581:

* **Nichtlineare Widerstandsleitern (R-2R-DACs):** Auf dem Silizium des 6581 stimmten die geometrischen Verhältnisse der Transistoren in den 8-Bit-Wandlern nicht exakt mit dem idealen Zweierpotenz-Verhältnis überein, und die Leitungen waren am unteren Ende nicht perfekt abgeschlossen. Das führte zu kleinen Spannungssprüngen („Kinks“) in der Kennlinie — eine subtile harmonische Rauheit, die jedem Sägezahn und jeder Dreieckswelle eine warme, leicht körnige Textur gab. [[11]](#quellen)
* **Analoge Sättigung und Filter-Drift:** Wenn man mehrere Stimmen mit hoher Resonanz in das 6581-Filter schickte, gerieten die internen Transistorstufen in eine sanfte, asymmetrische Übersteuerung. Zudem war das Filter thermisch empfindlich: Ein frisch eingeschalteter, „kalter“ Brotkasten klang in den ersten Minuten oft heller und schärfer als derselbe Rechner nach einer Stunde Spielbetrieb, wenn sich das Silizium auf über 55 Grad Celsius erwärmt hatte.
* **Leckströme und Gleichspannungsversatz (DC-Offset):** Zwischen den Stufen des 6581 sickerten winzige Gleichspannungen hindurch. Wenn man das Master-Lautstärkeregister `$D418` veränderte, verschob sich nicht nur die Lautstärke der Oszillatoren, sondern auch dieser Gleichspannungs-Ruhepegel mit einem hörbaren Knacken. Was auf dem Papier ein Schaltungsfehler war, sollte wenige Jahre später zur Geburtsstunde der digitalen Sprach- und Schlagzeugwiedergabe auf dem C64 werden.

Sogar das Zeitgefühl der Hüllkurven trug Yannes’ persönliche Handschrift. Er berechnete die sechzehn Attack-, Decay- und Release-Raten nicht nach einer sterilen mathematischen Reihe, sondern setzte sich an einen *Sequential Circuits Pro-One*-Synthesizer, drehte an den Reglern und wählte die Teilerwerte für den Chip nach seinem eigenen musikalischen Gehör aus. [[1]](#quellen)

Im Laufe der Produktionsjahre durchlief der Chip mehrere Revisionen, die unter Sammlern und Musikern wie Jahrgänge eines Weins gehandelt werden [[10]](#quellen) [[15]](#quellen):

1. **MOS 6581 (R1, R2, R3 und R4AR):** Die klassische NMOS-Familie im „Brotkasten“ (mit externen `470 pF` Filterkondensatoren). Während frühe R2- und R3-Exemplare für ihren rauen, mittigen Charakter und laute `$D418`-Samples berühmt sind, bot die späte Revision **R4AR** (*Advanced Resonance*) eine ausgeprägtere Filterresonanz und tiefere Grenzfrequenzen.
2. **MOS/CSG 8580 (R5) und MOS 6582:** Als Commodore ab 1987 den flacheren C64C (Platine ASSY 250469) einführte, wurde der Chip im moderneren **HMOS-II-Prozess** neu aufgelegt (mit `+9V` statt `+12V` an Pin 28 und `22 nF` Filterkondensatoren; der elektrisch baugleiche **MOS 6582** kam unter anderem in Spezialanwendungen und späteren Synthesizern zum Einsatz). [[10]](#quellen)

Beim Übergang vom 6581 zum 8580 veränderte sich das Klangbild dramatisch [[15]](#quellen): Die D/A-Wandler des 8580 waren nahezu linear, das Filter rauschte weniger und gehorchte einer weiten, gleichmäßigen Kennlinie, und das `$D418`-Lautstärkeknacken war fast verschwunden — wodurch alte Sample-Spiele auf dem neuen C64C plötzlich flüsterleise wurden, bis Programmierer lernten, die Samples über andere Registertricks anzuheben. Gleichzeitig wurden auf dem 8580 die **kombinierten Wellenformen** (wie Dreieck+Puls `$50` oder Sägezahn+Puls `$60`), die auf dem alten 6581 wegen der schwachen Pull-down-Transistoren oft am Rande des Abreißens schwebten, kräftig, stabil und vorhersagbar. [[15]](#quellen)

## 3. Das Trauma von `POKE 54272` und das 15-Rasterzeilen-Budget — Warum der SID den Maschinencode brauchte

Als die ersten Käufer 1982 ihren Commodore 64 auspackten und das Handbuch aufschlugen, erlebten viele eine herbe Enttäuschung. Zwar prahlte die Verpackung mit einem dreistimmigen Musiksynthesizer, doch das eingebaute **Commodore BASIC V2** kannte keinen einzigen Musikbefehl. Es gab kein `SOUND`, kein `PLAY`, kein `ENVELOPE`.

Wer in BASIC einen einzigen Ton erzeugen wollte, musste dutzende Speicherstellen ab Adresse `54272` (hexadezimal `$D400`) einzeln per `POKE`-Befehl beschreiben — ein mühsamer Vorgang, den schon das Computermagazin *COMPUTE!* im Oktober 1983 in seinem Grundlagenartikel *„Working with SID“* als größte Hürde für Einsteiger beschrieb. [[16]](#quellen) Schlimmer noch: Weil der BASIC-Interpreter Zeilen im Schneckentempo abarbeitete, klangen selbst abgetippte BASIC-Melodien wie eine träge Heimorgel. Für ein schnelles Arpeggio oder ein lebendiges Vibrato war BASIC um Größenordnungen zu langsam.

Die wahre Geburtsstunde der C64-Musik schlug erst, als Programmierer das Betriebssystem beiseiteschoben und ihre eigenen **Musiktreiber in 6502-Maschinensprache** direkt an den **50-Hertz-Bildwechsel-Interrupt** (beim europäischen PAL-Fernsehbild alle 20 Millisekunden, beim amerikanischen NTSC-Bild alle 16,7 Millisekunden) hängten. [[14]](#quellen) [[16]](#quellen)

James Newman hat in seiner medienwissenschaftlichen Studie *„Driving the SID chip“* gezeigt, dass erst dieser maßgeschneiderte Treibercode den nackten Chip zu einem spielbaren Instrument machte: Jeder Komponist baute mit seiner Software ein eigenes „Gehäuse“ um das Silizium. [[14]](#quellen)

Dabei arbeiteten die Musiker unter einem eisernen Zeitdiktat. In einem Computerspiel musste derselbe 1-MHz-Prozessor, der die Musik berechnete, gleichzeitig Dutzende Sprites bewegen, Kollisionen prüfen und den Bildschirm scrollen. Um zu messen, wie viel Rechenzeit ihr Musiktreiber verbrauchte, nutzten die Programmierer einen sichtbaren Trick: Zu Beginn der Musikroutine schalteten sie per `INC $D020` die Rahmenfarbe des Fernsehbildschirms um, und am Ende der Routine setzten sie sie per `DEC $D020` wieder zurück. An der Dicke des farbigen Streifens im Bildschirmrahmen ließ sich die Prozessorlast direkt in **Rasterzeilen** ablesen. Ein guter Spieletreiber durfte oft nicht mehr als **10 bis 15 Rasterzeilen** (rund 600 bis 900 Taktzyklen — weniger als 5 Prozent eines Bilddurchlaufs!) verbrauchen und nicht mehr als zwei bis vier Kilobyte Speicher belegen. [[14]](#quellen)

Aus diesem extremen Spardruck entstanden die raffiniertesten Algorithmen der 8-Bit-Geschichte.

## 4. Viermal acht Bit durch den Bus — Jay Miner, Glenn Keller und Paula 8364 (Amiga, 1982–1987)

Während Bob Yannes in Pennsylvania einen kompletten Analog-Synthesizer in 6581-Silizium goss, reifte gut viertausend Kilometer weiter westlich, im kalifornischen Los Gatos, eine völlig andere Idee vom Computerklang.

Ende 1982 hatte sich eine kleine, eingeschworene Firma namens *Hi-Toro* (bald umbenannt in **Amiga Corporation**) zusammengefunden, um eigentlich eine neuartige Spielekonsole zu entwickeln — getarnt unter dem unverfänglichen Projektnamen **„Lorraine“** [[26]](#quellen) [[27]](#quellen). Ihr geistiger Vater war **Jay Miner**, der bereits am `Atari TIA` (siehe **Vorspiel**) sowie an Ataris gefeierten Heimcomputern der 400/800-Familie mitgearbeitet hatte. Miners Grundprinzip war Arbeitsteilung: Statt eine teure CPU alles selbst schuften zu lassen, sollten maßgeschneiderte Coprozessoren (*Custom Chips*) Grafik, Speicherverkehr und Ton per **Direct Memory Access (DMA)** im Hintergrund erledigen. Und weil im Silicon Valley die Angst vor Industriespionage umging, erhielten die geplanten Bausteine unverdächtige Frauennamen: *Agnus* (Adress- und DMA-Zentrale), *Daphne* bzw. *Denise* (Videodarstellung) und *Portia* — die schließlich zur weltberühmten **Paula** wurde [[27]](#quellen).

Offiziell stand **Paula** (*MOS 8364*) für **P**orts, **A**udio, **U**ART und **L**ogic (auch wenn die Legende nicht vergaß, dass die Freundin ihres Schöpfers ebenfalls Paula hieß). Entworfen wurde der Baustein von einem jungen Ingenieur namens **Glenn Keller** unter Jay Miners Mentorschaft — und das Verblüffende ist bis heute: **Paula war Glenn Kellers allererstes eigenes Chip-Design überhaupt.** [[27]](#quellen) Bevor auch nur eine Belichtungsmaske belichtet wurde, musste Keller die komplette Logik auf riesigen *Labdec*-Steckplatinen aus rund **250 einzelnen Standard-TTL-Bauteilen** aufbauen — ein rauschendes Drahtlabyrinth, das zusammen über **300 Watt** Abwärme in das Labor von Los Gatos blies. Als Commodore 1984 Amiga Corp. übernahm und die Maschine aus der Konsolen-Wiege zum 16/32-Bit-Personalcomputer umbaute (1985 als *Amiga 1000*, ab 1987 als Millionen-Bestseller *Amiga 500*), war Kellers Erstlingswerk bereits in 48-poliges Silizium gegossen.

Technisch bedeutete Paula einen radikalen Bruch mit dem SID. Sie besaß **keinen einzigen Wellenform-Oszillator**, keinen Phasenakkumulator für Sägezahn oder Dreieck, keinen ADSR-Hüllkurven-Automatismus und kein resonantes Multimode-Filter. Stattdessen dachte Glenn Keller den Ton konsequent als **digitalen Speicherstrom**:

* **Vier identische 8-Bit-PCM-DMA-Kanäle:** Jeder Kanal liest über die gemeinsame DMA-Leitung `DMAL` 16-Bit-Wörter (jeweils zwei vorzeichenbehaftete 8-Bit-Samples im Zweierkomplement) direkt aus dem gemeinsamen **Chip-RAM** — gesteuert von Partnerchip **Fat Agnus**, der im strengen Takt der horizontalen Video-Rasterzeilen arbeitet [[26]](#quellen).
* **Physisches Hard-Panning (`L-R-R-L`):** Kanal `0` und `3` sind fest auf den linken Cinch-Ausgang verdrahtet, Kanal `1` und `2` auf den rechten — im echten Amiga getrennt durch kaum mehr als 3 bis 4 Prozent Platinen-Übersprechen. Jeder Kanal multipliziert sein 8-Bit-Sample mit einer eigenen **6-Bit-PWM-Lautstärkestufe (`0` bis `64`)**, was rechnerisch einer **14-Bit-Multiplying-DAC-Auflösung** entspricht [[26]](#quellen).
* **Taktgrenze aus dem Fernsehbild:** Weil Agnus pro PAL-Rasterzeile (`15,625 kHz`) jedem der vier Kanäle genau einen 16-Bit-Wort-Slot zuteilt, liegt die kürzeste reguläre Periodenzeit bei rund `123–124` Farbtakten — entsprechend etwa **28,87 kHz** maximaler Sample-Rate im regulären TV-Modus (und erst in späteren ECS/AGA-VGA-Modi mit doppelter Horizontalfrequenz bei rund **57 kHz**).
* **Die Power-LED als Klangregler:** Am Ausgang des Amiga 500 sitzt hinter jedem Kanal ein fester RC-Tiefpass (rund `4,42 kHz`), gefolgt von einem zweiten, schaltbaren `12-dB/Okt`-Butterworth-Tiefpass (rund `3,09 kHz`), um harsche Treppenstufen (*Zero-Order Hold*) zu glätten. Aus reiner Sparsamkeit legte Commodore dessen Schaltleitung auf denselben Pin (`CIA-A`, `$BFE001` Bit 1), der auch die Helligkeit der Gehäuse-**Power-LED** regelt! Wer in seiner Musikroutine die Höhen dämpfte, schaltete für jedermann sichtbar das rote oder grüne Lämpchen am Amiga hell — und umgekehrt [[27]](#quellen).

Dass Glenn Kellers Entwurf auf Anhieb ein Geniestreich war, zeigt seine beispiellose Lebensdauer: Während Grafik- und DMA-Chips im Laufe eines Jahrzehnts mehrfach umgebaut wurden (von *OCS* über *ECS* bis *AGA* mit *Alice* und *Lisa*), blieb der `MOS 8364 Paula` vom *Amiga 1000* (1985) über den *Amiga 500* bis zum *Amiga 1200* und *Amiga 4000* funktional praktisch unverändert.

## 5. Der vergessene PSG im 16-Bit-Korsett — Jack Tramiel, Shiraz Shivji und der Yamaha YM2149F (Atari ST, 1985)

Die Entstehung des dritten großen Heimcomputer-Klangs beginnt mit einem dramatischen Machtkampf. Im Januar 1984 verließ Commodore-Gründer Jack Tramiel nach einem Zerwürfnis mit Großaktionär Irving Gould sein eigenes Unternehmen — und kaufte wenige Monate später Warner Communications die schwer angeschlagene Consumer-Sparte von **Atari** ab [[28]](#quellen).

Mit nach Sunnyvale zog Tramiel ein kleines Team loyaler Commodore-Veteranen, allen voran den brillanten Chefentwickler **Shiraz Shivji**, der zuvor bereits am C64 mitgearbeitet hatte. Der Auftrag war ebenso brutal wie einfach: Unter dem sprechenden Codenamen **„RBP“ (*Rock Bottom Price*)** sollte Shivji binnen kaum fünf Monaten einen leistungsfähigen 16/32-Bit-Rechner mit Motorola-68000-Prozessor und grafischer Oberfläche bauen, der Apples teuren Macintosh leistungsmäßig herausforderte, aber nur einen Bruchteil kostete — weshalb die Fachpresse das Gerät bald spöttisch **„Jackintosh“** taufte [[28]](#quellen). Auf der Winter-CES im Januar 1985 feierte der Atari ST Premiere.

Unter diesem eisernen Preisdiktat war an einen maßgeschneiderten Custom-Soundchip à la SID oder Paula nicht zu denken. Jeder Cent auf der Hauptplatine zählte. Während Shivji dem Atari ST als historischen Geniestreich **eingebaute MIDI-In/Out-Buchsen** spendierte — und den Rechner damit über Nacht zum unverzichtbaren Steuerpult unzähliger Tonstudios von Depeche Mode bis Jean-Michel Jarre machte —, griff er für die eigene interne Klangerzeugung des Computers in die Schublade bewährter Standardware: den **Yamaha YM2149F SSG** (*Software-Controlled Sound Generator*) [[28]](#quellen) [[29]](#quellen).

Auf den ersten Blick wirkte diese Wahl wie ein Rückschritt ins Jahr 1978: Der YM2149F war Yamahas lizenzierte, pinkompatible Weiterentwicklung des alten **General Instrument AY-3-8910** (siehe **Vorspiel**), wie er schon in *MSX*-Rechnern, dem *Amstrad CPC* und dem *ZX Spectrum 128* steckte [[29]](#quellen). Drei einfache Rechteck-Oszillatoren, ein einzelner gemeinsamer Rauschgenerator, keine analogen Filter, keine Pulsweitenmodulation, keine DMA-Samples. Und doch gab es zwei entscheidende Gründe, warum exakt dieser Chip im Atari ST landete:

1. **Der doppelte Nutzen als System-Steuerbaustein:** Der 40-polige YM2149F brachte zwei vollständige 8-Bit-Ein-/Ausgabeports (`IOA` und `IOB`) mit. Shivji sparte sich dadurch teure Zusatzbausteine und hängte zentrale PC-Schnittstellen einfach an den Soundchip: **Port A (`R14`)** steuerte fortan die Auswahl von Diskettenlaufwerk A/B und Diskettenseite, serielle RS-232-Signale (`RTS`/`DTR`) sowie den Drucker-`/STROBE`, während **Port B (`R15`)** direkt die acht Datenleitungen (`D0–D7`) des Centronics-Druckerports bediente!
2. **Yamahas versteckte Aufwertung gegenüber GI:** Obwohl pinkompatibel zum AY-3-8910, hatte Yamaha dem YM2149F neben einem schaltbaren Eingangs-Taktteiler (Pin 26 `/SEL`) eine deutlich feinere **5-Bit-Hardware-Hüllkurve (32 Stufen statt 16 beim GI-Original)** bei doppelter Taktung spendiert [[29]](#quellen).

Aus dieser scheinbaren Not wurde die stolzeste Ehrenaufgabe der europäischen Demoszene. Während Amiga-Komponisten einfach eine gesampelte Snare oder eine echte Gitarrenaufnahme ins Chip-RAM luden, standen Atari-ST-Musiker vor drei nackten, unipolaren Rechteckwellen. Genau dieser Gegensatz prägte den Ehrgeiz einer ganzen Generation: Mit dem schnellen `8-MHz`-Motorola-68000 und dem programmierbaren Timer-Baustein **MFP MC68901** im Rücken brachten Programmierer und Komponisten dem alten PSG Dinge bei, die nie im Yamaha-Datenblatt gestanden hatten — von schreienden *SID-Voice*-Pulsen über knarzende *Sync-Buzzer*-Bässe bis hin zu 4-Bit-*Digidrums* mitten durch das Lautstärkeregister, lange bevor Atari 1989 dem **Atari STE** schließlich echte 8-Bit-Stereo-DMA-Hardware schenkte.

---

# Zweiter Teil: Die Virtuosen des Maschinencodes

## 6. Was drei Stimmen aus Komponisten machen — Wavetables, der ADSR-Bug und der „Hard Restart“

Wie gelingt es, auf nur drei Stimmen gleichzeitig Schlagzeug, Bass, Akkorde und eine Solomelodie erklingen zu lassen? Wer moderne C64-Editoren wie *SID Factory II*, *GoatTracker* oder die klassischen Treiber von Jens-Christian Huus (*JCH / Chordian*) und Thomas E. Petersen (*Laxity*) untersucht, stößt auf zwei fundamentale Werkzeuge der SID-Kunst: **Tabellen-Multiplexing** und den **Hard Restart**. [[17]](#quellen)

### Die 20-Millisekunden-Illusion (Wave-, Pulse- und Filter-Tabellen)

In der C64-Musik ist ein „Instrument“ keine gespeicherte Tonaufnahme, sondern eine kleine Liste von Befehlen, die im 50-Hertz-Raster (alle 20 Millisekunden) Schritt für Schritt abgearbeitet wird [[17]](#quellen):

```text
Frame 0 (0–20 ms):   Wellenform $81 (Rauschen + Gate), feste Tonhöhe $D8
                     ──► Erzeugt den kurzen, scharfen Anschlagsklick einer Snare oder Kick!
Frame 1 (20–40 ms):  Wellenform $41 (Puls + Gate), Tonhöhe der gespielten Note
                     ──► Sofortiger Wechsel auf den eigentlichen, melodischen Basston!
Frame 2..n:          Pulsbreiten-Tabelle verschiebt PW in jedem Frame um +$040
                     ──► Der Basston beginnt breit und lebendig zu schweben!
```

Weil der Wechsel zwischen Geräusch-Attack und harmonischem Ton schneller erfolgt als das zeitliche Auflösungsvermögen unseres Gehörs, nimmt das Gehirn nicht einen umgeschalteten Oszillator wahr, sondern **zwei gleichzeitige Instrumente**: ein Schlagzeug und einen E-Bass auf derselben Spur! [[14]](#quellen) [[17]](#quellen)

### Die Zähmung des widerspenstigen Zählers: Der „ADSR-Bug“ und der „Hard Restart“

Doch wer versuchte, auf dem SID schnelle Sechzehntelnoten abzufeuern, stieß bald auf eine tückische Eigenheit der Hardware, die unter Musikern als **ADSR Delay Bug** berüchtigt wurde. [[17]](#quellen)

Wie im Dritten Teil bei der digitalen SID-Hüllkurve näher beschrieben wird, steuert der SID die Geschwindigkeit seiner Hüllkurven über einen internen 15-Bit-Zähler, der fortlaufend hochzählt und bei Erreichen eines Zielwerts zurückgesetzt wird. Spielt eine Stimme bereits eine Note und wird für die nächste Note neu angeschlagen, während die alte Hüllkurve noch nicht ganz auf null abgeklungen ist oder gerade die Ratenregister gewechselt werden, kann der interne Zähler über seinen neuen, kleineren Zielwert hinausschießen. Er muss dann erst alle **32.768 Takte** bis zum Überlauf durchzählen — was eine unvorhersehbare Verzögerung von bis zu **33 Millisekunden** verursacht! Die neue Note kommt zu spät, klingt verschluckt oder verliert ihren knackigen Anschlag.

Um diesen Hardware-Fehler zu überlisten, entwickelten Programmierer wie JCH und Laxity die Technik des **Hard Restart (`HR`)** [[17]](#quellen):
Exakt ein bis zwei Frames (20 bis 40 Millisekunden) *bevor* eine neue Note angeschlagen wird, schaltet der Musiktreiber das Gate-Bit der laufenden Note auf `0` und zwingt die ADSR-Register kurzzeitig auf Werte wie `$0000` oder `$0F00`. Dadurch wird die Hüllkurve rechtzeitig vor dem neuen Notenstart kontrolliert auf exakt null entladen. Wenn zwei Frames später die neue Note mit Gate `1` beginnt, startet ihr Anschlag jedes einzelne Mal mit mikrosekundengenauer Präzision. Erst dieser Kniff gab den späten C64-Stücken ab 1987 ihren unerbittlichen, maschinenhaft präzisen Groove.

## 7. Rob Hubbard — Der Jazz-Musiker, der in Hexadezimal dachte

Als **Rob Hubbard** Anfang der achtziger Jahre zum ersten Mal einem Commodore 64 begegnete, war er kein Teenager mehr, sondern Ende zwanzig — ein ausgebildeter Berufsmusiker aus dem nordenglischen Hull und später Newcastle, der in Tanzkapellen, Jazz-Combos und Tonstudios gespielt hatte. Er kannte Harmonielehre, Kontrapunkt und Studiotechnik, doch als Studiomusiker war das Geld knapp. Also brachte er sich selbst bei, den 6502-Prozessor in Maschinensprache zu programmieren. [[6]](#quellen) [[7]](#quellen)

Diese Kombination aus reifer musikalischer Ausbildung und kompromissloser Assembler-Programmierung machte Hubbard zur prägenden Gestalt der goldenen C64-Ära. Wo frühere Spielmusiken oft wie abgehackte Kinderlieder klangen, schrieb Hubbard seinen eigenen, hochkompakten Musiktreiber, der ihm erlaubte, Phrasierung, Portamento (stufenloses Gleiten zwischen Tönen), Vibrato und komplexe Trommel-Hüllkurven direkt im Maschinencode auszudrücken. [[14]](#quellen)

Seine Werke zwischen 1985 und 1987 lesen sich wie ein Kanon der elektronischen Computermusik:

* ***Monty on the Run* (1985):** Inspiriert von *The Devil’s Galop*, schuf Hubbard hier ein treibendes Meisterwerk, dessen Herzstück ein virtuoses, rasend schnelles „E-Geigen“-Solo ist. Hubbard programmierte dafür eigenen Pitch-Bend-Code, der das Anreißen und Gleiten auf einem Griffbrett mit einer Ausdruckskraft nachbildete, die niemand zuvor aus einem 8-Bit-Rechner gehört hatte. [[7]](#quellen)
* ***Commando* (1985):** Nach einer vielfach überlieferten Erinnerung entstand dieses Stück in einer einzigen nächtlichen Sitzung in den Büros des Publishers Elite Systems. [[6]](#quellen) *Commando* nutzt *Hard Sync* (die harte Phasensynchronisation zweier Oszillatoren) für einen schneidenden, fast wie eine übersteuerte E-Gitarre schreienden Lead-Sound, während der Bass in unaufhaltsamen Achtelnoten nach vorne peitscht.
* ***Crazy Comets* (1985) & *Lightforce* (1986):** In *Crazy Comets* legte Hubbard über eine synkopierte Funk-Basslinie perkussive Geräusche und eine fast sprachähnliche Roboter-Modulation; in *Lightforce* entwarf er eine getragene, fast neunminütige Weltraum-Hymne voller dramatischer Spannungsbögen.
* ***Sanxion* (1986) & *Delta* (1987):** Für die Lademusik von *Sanxion* (*Thalamusik*) ließ sich Hubbard von Jean-Michel Jarres Album *Zoolook* inspirieren, während er in *Delta* minimalistische Sequenzen im Stil von Philip Glass und Pink Floyds *On the Run* mit dem analogen Filter des SID verschmolz.

Hubbard bewies, dass drei Stimmen auf einem Mikrochip ausreichten, um die Energie einer kompletten Rockband oder die Weite eines elektronischen Konzeptalbums zu entfesseln.

## 8. Martin Galway — Der Klangmaler und der Puls im Lautstärkeregister

Wenn Rob Hubbard der virtuose Jazz- und Prog-Rock-Solist des C64 war, dann war **Martin Galway** sein großer Klangmaler und Studio-Alchemist. Aufgewachsen in Nordirland und später im Umfeld von Ocean Software in Manchester tätig, betrachtete Galway den SID weniger als Notenabspielgerät denn als akustisches Labor. [[4]](#quellen) [[5]](#quellen)

Galway hörte sich Hubbards Treiber genau an — beide verband eine Mischung aus kollegialer Freundschaft und sportlicher Rivalität — und suchte nach Wegen, den Chip noch breiter, noch sphärischer und zugleich noch perkussiver klingen zu lassen. Er liebte langsame, gegeneinander verschobene Pulsbreiten-Modulationen (PWM), die einer einzelnen Stimme den breiten Schwebeklang eines mehrstimmigen Chorus-Effekts gaben, und er meisterte das analoge Filter des 6581 wie kaum ein Zweiter:

* ***Comic Bakery* (1985) & *Rambo: First Blood Part II* (1985):** Schon hier zeigte sich Galways Gespür für eingängige, hymnenhafte Melodien, die von rastlosen Arpeggio-Teppichen und warmen, pulsierenden Bassfiguren getragen wurden.
* ***Wizball* (1987):** Ein Meilenstein atmosphärischer Klangkunst. Im Titelstück ließ Galway das analoge Filter des 6581 mit hoher Resonanz über Minuten hinweg wie einen langsamen Atemzug über die Obertöne streichen. Zudem nutzte er eine Eigenheit des Chips aus: Wenn man im Steuerregister alle Wellenform-Bits auf null setzte (`$00`), fiel die Spannung am D/A-Wandler wegen der winzigen Kapazität der Datenleitungen nicht sofort ab, sondern hielt ihren Pegel bzw. „blutete“ weich aus — was seinen Melodien ein seltsam organisches Nachschwingen verlieh. Im Highscore-Thema (*Subsong 7*) wiederum trieb er schnelle 50-Hz-Arpeggios so dicht aneinander, dass jeder Emulator, dessen ADSR-Ratenzähler beim Gate-Wechsel falsch reagiert, ins Stolpern gerät.
* ***Arkanoid* (1987) und die Geburt des `$D418`-Digidrums in der Spielmusik:** In den Credits von *Arkanoid* schrieb Galway den berühmten Satz: *„Wait a minute… There’s a drumkit inside my C64!“* Später stellte Galway in Interviews bescheiden klar, dass er die Sample-Wiedergabe über das Lautstärkeregister `$D418` nicht im Alleingang erfunden hatte — er hatte bestehende Sprach- und Sample-Routinen (unter anderem aus dem Umfeld früher *Digidrum*-Experimente) studiert und in seinen Musiktreiber integriert. [[4]](#quellen) Doch in *Arkanoid* ging er noch einen Schritt weiter: Statt bloß fertige Sample-Tabellen aus dem Speicher abzuspielen, ließ er den 6510-Prozessor die Trommelklänge zur Laufzeit über kleine mathematische Schleifen (`ADC #$65 / AND #$0F / STA $D418`) berechnen, während im Hintergrund die dreistimmige Musik weiterlief. Über das klangliche Resultat spottete er später selbstironisch als „farts and burps“ [[4]](#quellen) — technisch gesehen war es jedoch ein Bravourstück nebenläufiger Programmierung.

## 9. Chris Hülsbeck — Von „Shades“ und dem *Soundmonitor* zu *TFMX* und *Turrican*

Während in England Hubbard und Galway den Ton angaben, reifte in Deutschland ein siebzehnjähriger Schüler heran, der nicht nur unsterbliche Melodien schreiben, sondern nebenbei das Werkzeug erfinden sollte, das die gesamte europäische Demoszene veränderte: **Chris Hülsbeck**.

Im Frühjahr 1986 rief das deutsche Computermagazin *64’er* zu einem großen Musikwettbewerb auf. Hülsbeck, der in Gießen lebte und sich das Programmieren des 6510-Prozessors im Selbststudium beigebracht hatte, reichte ein Stück namens ***Shades*** ein. Als die Jury das Stück hörte, traute sie ihren Ohren kaum: *Shades* klang nicht nach drei getrennten Computerstimmen. Es besaß einen butterweichen, fast melancholisch singenden Lead-Synthesizer, einen federnden Bass, knackige Schlagzeug-Illusionen und einen strukturellen Aufbau wie ein großer Synthpop-Hit. *Shades* gewann den ersten Preis mit überwältigendem Vorsprung. [[6]](#quellen)

Doch noch folgenreicher war das Programm, mit dem Hülsbeck *Shades* geschrieben hatte. Im Oktober 1986 veröffentlichte die *64’er* Hülsbecks Editor als mehrseitiges Abtipp-Listing unter dem Namen **„Soundmonitor“**. [[6]](#quellen) Zum ersten Mal wurden Noten, Instrumenten-Nummern und Steuerbefehle auf dem Bildschirm in vertikal ablaufenden Textspuren (Patterns) dargestellt. Es war die Urform des **Trackers** — jenes Prinzips, das Karsten Obarski ein Jahr später auf dem Amiga zum *Ultimate Soundtracker* inspirierte und auf dem die gesamte spätere `.mod`- und `.xm`-Kultur aufbaute.

Auf dem C64 und kurz darauf auf dem Amiga (bei Rainbow Arts und Factor 5) schuf Hülsbeck Werke, die bis heute als Prüfsteine für jede Emulation gelten:

* ***The Great Giana Sisters* (1987):** Das Titelstück begrüßt den Hörer mit glockigen Ringmodulations-Klängen und einem erdigen 4-Bit-Digidrum-Beat, während ein schmatzender, resonanter Filter-Bass das Fundament legt. Im zweiten Stück — der unvergesslichen In-Game- und Highscore-Melodie — nutzt Hülsbeck für die Hauptstimme ab Takt 3 eine „illegale“ Wellenformkombination: **`$50` (Dreieck und Puls gleichzeitig)**. Auf dem 6581-Silizium führt diese gleichzeitige Anwahl zu einem Zusammenspiel der offenen Transistor-Ausgänge (*Wired-AND*), woraus jene gläsern-perlende, leicht gehauchte „Engelsstimme“ entsteht, die zum Markenzeichen von *Giana Sisters* wurde.
* ***To Be On Top* (1987) & *Katakis* (1988):** In *To Be On Top* machte Hülsbeck das Komponieren von Computermusik selbst zum Spielinhalt und feuerte ein Feuerwerk aus Sample-Drums, Filterfahrten und treibenden CIA-Timer-Routinen ab; in *Katakis* lieferte er eine brachiale elektronische Kampfmusik ab.
* ***TFMX*, *Turrican* (1990) & *Turrican II: The Final Fight* (1991):** Auf dem Amiga begnügte sich Hülsbeck nicht mit dem starren Vier-Spur-Raster früher Tracker. Gemeinsam mit Programmierer **Peter Thierolf** schuf er **TFMX (*The Final Musicsystem eXtended*)** [[31]](#quellen): Musikdaten (`.mdat`) und Samplebank (`.smpl`) wurden sauber getrennt, während mächtige Makros und Sequenzen Instrumente ähnlich flexibel formten wie einst die Wavetables auf dem C64. Den Gipfel erreichte diese Technik im legendären **TFMX-7-Voice-Modus** von *Turrican II*: Inspiriert vom Software-Mischer seines Freundes Jochen Hippel berechnete der 68000-Prozessor bis zu vier virtuelle Stimmen (mit rund `11–14 kHz`) in Echtzeit auf einen einzigen Paula-DMA-Kanal, sodass die übrigen drei Hardware-Kanäle frei für wuchtige Drums, Bässe und Melodie-Leads blieben (`3 + 4 = 7` Stimmen!). So entstand jenes monumentale *Turrican-II*-Titelthema, das später sogar von großen Symphonieorchestern aufgeführt wurde — während auf dem C64 Ramiro Vaca die SID-Fassung von *Turrican* und Jochen Hippel die Atari-ST-Umsetzung stemmten [[18]](#quellen) [[31]](#quellen).

## 10. Die zweite Welle der Hexenmeister — Ben Daglish, Jeroen Tel, Tim Follin und Matt Gray

In der zweiten Hälfte der achtziger Jahre verwandelte sich die C64-Musik in ein hochspezialisiertes Feld, in dem eine neue Generation von Komponisten und Gruppen die Grenzen des Chips immer weiter hinausschob:

* **Ben Daglish (*The Last Ninja*, 1987):** Ein klassisch geschulter Multiinstrumentalist aus Sheffield, der gemeinsam mit Anthony Lees den Soundtrack zu *The Last Ninja* schrieb. Daglish verstand es, asiatisch anmutende Pentatonik mit extrem zupackenden, trockenen Schlagzeug-Hüllkurven zu verbinden, die genau auf den Eigenheiten des 15-Bit-ADSR-Zählers des SID aufbauten.
* **Matt Gray (*Last Ninja 2*, 1988):** Erst siebzehn Jahre alt, trat Gray bei *Last Ninja 2* in riesige Fußstapfen — und schuf mit Stücken wie *Central Park* und *The Office* einige der meistgehörten Elektro-Funk-Hymnen der 8-Bit-Geschichte, getragen von messerscharfen Pulsbreiten-Sweeps und flötenartigen Dreiecks-Leads.
* **Jeroen Tel & Maniacs of Noise (*Cybernoid II*, *Supremacy*, *Myth*, *Turbo Outrun*, 1988–1989):** Der Niederländer Jeroen Tel und seine Gruppe *Maniacs of Noise* definierten den „schweren“, hochmodernen C64-Sound der späten achtziger Jahre. Tel nutzte kombinierte Wellenformen (`$60` Sägezahn+Puls, `$70` Dreieck+Sägezahn+Puls) für wuchtige Bässe und metallisch knallende Snares. In *Turbo Outrun* (1989) setzte er zudem eine Zero-Page-NMI-Routine ein, die mit minimaler Prozessorlast kristallklare 4-Bit-Drums und Sprachsamples mitten ins laufende Rennen feuerte.
* **Tim Follin (*Bionic Commando*, *Ghouls ’n Ghosts*, 1988–1989):** Der vielleicht radikalste Klang-Exzentriker der 8-Bit-Ära. Follin schrieb progressive, rhythmisch vertrackte Rock- und Fusion-Kompositionen direkt im Assembler-Code und trieb Phasenverschiebungen, schnelle Filter-Umschaltungen und kombinierte Wellenformen in eine Komplexität, bei der man kaum glauben konnte, dass im Inneren des Rechners immer noch derselbe kleine Chip aus dem Jahr 1981 arbeitete.

## 11. Tracker, Samples und 4-Spur-Ekstase — Die Amiga-Pioniere

Mit dem Commodore Amiga änderte sich 1987 das Handwerk des Computermusikers von Grund auf. Wer bislang in Hexadezimalwerten für Phasenakkumulatoren und Filterresonanzen dachte, bekam plötzlich **vier digitale Tonbandspuren aus Chip-RAM**. Doch erst ein deutsches Werkzeug machte aus der Sample-Hardware eine globale Volksbewegung.

### Karsten Obarski, *Ultimate Soundtracker* und die Geburt des `.mod`-Standards

1987 programmierte der deutsche Entwickler und Musiker **Karsten Obarski** für seine eigenen Spiele (*Amegas*, *Crystal Hammer*) das Programm ***The Ultimate Soundtracker*** (veröffentlicht über Reline Software) [[30]](#quellen). Angelehnt an Hülsbecks vertikale Notendarstellung im C64-*Soundmonitor* ordnete Obarski die vier Hardware-Kanäle von Paula nebeneinander in 64-zeiligen **Patterns** an: Jede Zeile enthielt Note, Sample-Nummer und einen zweistelligen Effektbefehl — darunter etwa `0xy` für blitzschnelle C64-artige Arpeggios oder `3xx` für gleitendes Portamento.

Obwohl Obarskis Urprogramm anfangs nur 15 Instrumente kannte und recht eigenwillig mit Disketten und Effekt-Timings umging, gaben ihm Hacker und Demoscener den letzten Schliff: Über *NoiseTracker* (Pex „Mahoney“ Tufvesson & Anders „Kaktus“ Berkeman) entstand Anfang der neunziger Jahre **ProTracker** (`M.K.`-Kennung an Byte-Offset `$0438`) mit 31 Sample-Slots, exakteren Effektbefehlen wie `9xx` (*Sample Offset*) und dem schaltbaren `E00`/`E01`-LED-Filter [[26]](#quellen) [[30]](#quellen). Das `.mod`-Format wurde zur universellen *Lingua franca* einer ganzen Generation.

### Chip-RAM-Ökonomie: Zwischen 383 KB Studio-Samples und einem einzigen 24-KB-Sample

Weil sich Paula den knappen **Chip-RAM** (`512 KB` auf einem Standard-Amiga-500!) mit Grafiken, Bitplanes und Sprites teilen musste, spaltete sich die Amiga-Musikszene in zwei ebenso faszinierende Schulen:

* **Die Studio-Sample-Maximalisten:** Bei großen Titelbildschirmen durfte ein Modul auch einmal mehrere hundert Kilobyte fressen. **Richard Joseph** presste für The Bitmap Brothers zusammen mit dem Projekt **Nation 12** (*John Foxx* & *Tim Simenon*) in *Speedball 2: Brutal Deluxe* (1990, `201 KB`, 30 von 31 Slots belegt) und *Gods* (1991, `320 KB`) ganze Club-Produktionen in vier Paula-Kanäle; für Sensible Softwares *Cannon Fodder* (1993) schnitt er mit **Jon Hare** über `228 KB` digitalisierte Gesangs- und Band-Samples zusammen.
* **Die Minimalisten der Wellenform- und Offset-Akrobatik:** Im laufenden Spiel oder in knappen Cracktros zählte jedes Byte. **Thomas Lopatic** programmierte 1988 für die Amiga-Umsetzung von *The Great Giana Sisters* seinen diskettensparenden *Beathoven Synthesizer* aus winzigen synthetischen Klängen; **Jogeir Liljedahl** rekonstruierte **David Whittakers** *Shadow of the Beast* (1989, berühmt für seine atmosphärischen Korg-M1-Klänge) in nur **3 Samples** (`56,8 KB`); der Franzose **Moby** (*Frédéric Motte / Sanity*) zauberte 1992 in *Sanctuary* aus gerade einmal **6 Samples** (`34,9 KB` Rohdaten) und elf Patterns einen dichten Studio-Sound; und 1996 trieb der Finne **Dizzy** (*Carillon & Cyberiad*) das Prinzip in *Carillon* auf die Spitze — mit genau **einem einzigen Sample**, in das er per Effektbefehl `9xx` (*Sample Offset*) mitten hineinsprang, um Bass, Glocken, Akkorde und Echo gleichzeitig zu formen!

### Die prägenden Stimmen der Amiga-Ära

Zwischen Großbritannien, Deutschland und Skandinavien wuchs eine Garde von Komponisten heran, die Paula zur unvergleichlichen Klangbühne machte:

* **David Whittaker & Ray Norrish:** Bevor `.mod`-Tracker dominierten, baute David Whittaker eigene kompakte 68000-Treiber (`.dw`) und bewies mit *Shadow of the Beast* (1989), wie filmisch Korg-M1-Samples auf dem Amiga schweben konnten — flankiert von frühen Psygnosis-Wuchtbrummen wie Ray Norrishs *Blood Money* (1989).
* **Allister Brimble:** Als Hauskomponist von Team17 (*Project-X*, *Alien Breed*, *Superfrog*, 1992–1993) verschmolz Brimble britische Rave-Pianos, schneidende Synth-Stabs und knackige Breakbeats zu hochgradig eingängigen Arcade-Hymnen.
* **Olof Gustafsson (*Blaizer / The Silents*):** Aus der schwedischen Elite-Demogruppe *The Silents* (die kurz darauf *Digital Illusions* / **DICE** gründete) stammte Gustafssons bahnbrechender Soundtrack zu *Pinball Dreams* (*Beat Box*, 1992) und *Pinball Fantasies* (*Party Land*, 1992). Statt endlose Schleifen zu recyceln, komponierte er `49` bis `64` einzigartige Patterns am Stück — echter Club- und Flipper-Druck auf vier Spuren.
* **Jesper Kyd (*The Silents*):** Der Däne **Jesper Kyd** begann wie so viele am C64, bevor er auf dem Amiga mit *Sound of Silents* (1990) und vor allem dem epochalen Megademo ***Hardwired*** (1991, *The Silents & Crionics*, 1. Platz auf *The Party ’91*) Maßstäbe für düstere, filmreife Elektronik setzte — das direkte Sprungbrett zu seiner späteren Hollywood- und AAA-Karriere (*Hitman*, *Assassin’s Creed*) [[34]](#quellen).
* **Die Demo-Superstars der ProTracker-Generation:** Der Brite **4-Mat** (*Matthew Simmonds / Anarchy*) kreuzte im *Red Sector Theme* (1990) rasende C64-`0xy`-Arpeggios mit satten Amiga-Drums; der Deutsche **Jester** (*Volker Tripp / Sanity*) zeigte in *Elysium* (1991) gleich im ersten Pattern, wie `E01` das 3,09-kHz-LED-Filter löst und Akkorde kristallklar öffnet; der Norweger **Jogeir Liljedahl** brachte 1993 mit *Guitar Slinger* (31 exakt geschnittene Gitarren-Artikulationen) auf der Party *Rendezvous* die Szene zum Staunen; der Schwede **Lizardking** (*Gustaf Grefberg / Alcatraz*) definierte mit *Trans Atlantic* (1993) den glasklaren Synth-Trackmo-Stil; und **Markus „Captain“ Kaarlonen** schuf 1991 mit *Space Debris* (geschichtete Akkord-Samples, Crossfade-Loops, später als Keyboarder von *Poets of the Fall* bekannt) einen der meistgehörten Tracker-Klassiker aller Zeiten — bis Stücke wie **Elwoods** 24-spuriges *Dead Lock* (1995) im PC-*FastTracker 2* (`.xm`) die Vier-Kanal-Grenze endgültig verabschiedeten.

## 12. Mad Max und die Timer-Akrobaten — Der Atari-ST-Sound und der Brückenschlag zum Amiga

Während auf dem Amiga Samples und Tracker florierten, kämpften die Musiker auf dem Atari ST gegen eine ganz andere Herausforderung: Wie zwingt man den nackten Yamaha YM2149F dazu, gegen Paula nicht wie ein Spielzeug zu klingen? Die Antwort kam aus Deutschland, Großbritannien und Frankreich — und verbindet beide 16-Bit-Welten untrennbar miteinander.

### Jochen Hippel (*Mad Max*) — Der Brückenbauer zwischen Atari ST und Amiga

Kein Name steht so sinnbildlich für die Geschichte des Atari-ST-Sounds wie **Jochen Hippel** alias **Mad Max** [[32]](#quellen). Als Mitglied der deutschen ST-Pioniergruppe **The Exceptions (`TEX`)** und späterer Mitgründer des Gütersloher Kultstudios **Thalion** (gemeinsam mit Erik Simon, Holger Flöttmann und Marc Rosocha) beherrschte Hippel sowohl das bare Metall des Yamaha-PSG als auch die Paula-DMA-Kanäle des Amiga wie kaum ein zweiter.

Schon im Januar 1988 sorgte Hippel in der *B.I.G. Demo* (`TEX`) mit *Ace II Digital* für Aufsehen, indem er Rob Hubbards C64-Klassiker per mehrstimmigem Software-Sample-Mixing auf dem Standard-ST abfeuerte (`YMT2`). Und als am **7. Januar 1989** das bahnbrechende Gemeinschaftswerk ***The Union Demo*** unter dem Kampfmotto *„…needs no customchips!!“* den Amiga herausforderte, stammte fast der gesamte Soundtrack von Mad Max — kongeniale YM2149-Adaptionen von Rob Hubbard, Martin Galway, Fred Gray und Jeroen Tel neben extrem CPU-schonenden Eigenkompositionen wie dem *L16 Fullscreen*, bei dem der 68000er fast alle Takte für das randlose Vollbild-Overscan benötigte!

Kurz darauf zündete Hippel gemeinsam mit Programmierer **Tim Moss (*Manikin / The Lost Boys*)**, dessen *Digisynth*-Engine über **MFP-68901-Timer** 4-Bit-Trommeln mitten in das YM2149-Lautstärkeregister hämmerte, eine beispiellose Serie kommerzieller ST-Meisterwerke: *Chambers of Shaolin* (1989, achteinhalb Minuten Titelmusik mit ersten Digidrums), *Wings of Death* (1990), die ST-Portierungen von Chris Hülsbecks *Turrican* und *Turrican II* (bis zu zehn eingebettete Digidrum-Blöcke in *The Desert Rocks*, 1991), *Lethal Xcess* (1991) und die zwanzigteilige Suite zu *Amberstar* (1992).

Gleichzeitig übertrug Hippel Hülsbecks TFMX-Idee auf den Amiga und schuf sein eigenes Format **COSO (*Compressed Song*, `.hipc`)** sowie native 68000-Maschinencode-Module (**`HIP68K`**, `.hip`) [[32]](#quellen). Während *Wings of Death* auf dem Amiga ein über 200 KB großes Titelstück abfeuerte und die sieben Level-Module sich schlanke `13,3 KB` PCM teilten, komprimierte Hippel in *Dragonflight* (1990) alle vier *Town*-Melodien auf sagenhafte **724 Bytes** reine Wellenformdaten — und im 19-teiligen Amiga-Score zu *Amberstar* (1992) teilten sich alle Stücke eine gemeinsame `57,5-KB`-Samplebank (`hipc.samp`). Chip-Denken aus der Atari-ST-Schule machte auf dem Amiga plötzlich gewaltige Rollenspiele möglich!

### Die britische Avantgarde auf dem ST: Hubbard, Whittaker, Daglish und Follin

Auch aus Großbritannien kamen frühe Glanzpunkte für den ST-Yamaha:
* **Rob Hubbard** hasste den schlichten YM2149 zunächst im Vergleich zum C64-SID, ließ sich 1987 aber von Programmierer Steve Bak überreden, auf Basis von David Whittakers Treiber den treibenden Soundtrack zu *Goldrunner* zu schreiben.
* **David Whittaker** lieferte 1988 mit *Xenon* (über vier Minuten Ingame-Chipmusik ohne jedes Sample!) und *Speedball* für The Bitmap Brothers sowie 1989 mit seiner YM2149-Fassung von Bomb the Bass’ *Xenon 2: Megablast* das kantig-trockene Rückgrat der frühen ST-Spiele. **Dave Lowe (*Uncle Art*)** setzte 1988 *IK+* für den ST um, und **Ben Daglish** schrieb 1990 für *Lotus Esprit Turbo Challenge* eine eigenständige ST-Chip-Fassung.
* **Tim Follin** übertrug ab 1988 gemeinsam mit seinem Bruder **Mike Follin** als 68000-Treiberprogrammierer seine kompromisslosen Rock- und Fusionsstrukturen auf den Yamaha (*Bionic Commando*, *Ghouls ’n Ghosts*, *LED Storm*) und täuschte durch feine Schwebungen zwischen zwei minimal gegeneinander verstimmten Kanälen einen breiten Chorus auf drei nackten Rechteckwellen vor.

### Die MFP-Zauberer: Count Zero, Big Alec, Scavenger, Tao und die Geburt von `.ym`

In den neunziger Jahren schob eine zweite Welle europäischer Demoscene-Komponisten die Grenzen des YM2149F noch weiter hinaus — mit Techniken, die tief in die Timer-Register des **MFP MC68901** griffen:

* **Count Zero (*Nic Alderton / Electronic Images*):** Schuf mit eigenem Assembler-Synthesizer und handkodierten Hex-Tabellen (*Decade Demo: Reset*, *Awesome*, 1991) ein kühles, hochpräzises britisches Gegengewicht zur deutschen Hippel-Schule.
* **Big Alec (*Gunnar Gaubatz / Delta Force*):** Feierte seinen Durchbruch am 13. November 1991 im legendären *Punish Your Machine*-Megademo (*The Best Part of the Creation* — parallel zum allerersten `800×262`-Medium-Resolution-Fullscreen auf jedem ST!) mit groovigen Basslines und knackigen 4-Bit-Timer-Drums und bearbeitete 1992 auch Matthias Steinwachs’ Musik für Thalions *No Second Prize*.
* **Scavenger (*Joris de Man / Synergy*):** Programmierte für das holländische *Synergy Megademo* (1993) nicht nur seinen eigenen Tracker **ChipMon II**, sondern zündete darauf ausgefeilte **SID-PWM-Effekte** per MFP-Timer für fließende, C64-ähnliche Schwebungen — bevor er Jahre später mit den Orchester-Soundtracks zu *Killzone* und *Horizon Zero Dawn* zwei Ivor-Novello-Preise gewann [[33]](#quellen).
* **Tao (*Frank Seemann / Cream*), Jess (*The Overlanders*), AN Cool (*TCB*), Lap (*NeXT*) & 505 (*Checkpoint*):** Perfektionierten die vier großen MFP-Künste: **Digidrums** (4-Bit-PCM ins Lautstärkeregister), **SID-Voice** & **Sinus-SID** (hochfrequentes Ein-/Ausschalten eines Kanals für echte Pulsweitenmodulation, wie in Jess’ *A Sixties Slow* mit bis zu 13 aktiven MFP-Frequenzen belegt) und **Sync-Buzzer** (periodisches Neustarten der 5-Bit-Hardware-Hüllkurve in `R13` als brummender vierter Oszillator).

Dass wir diese flüchtigen Timer-Kunstwerke heute noch in voller Pracht hören können, verdankt die Welt dem französischen Coder **Arnaud Carré (*Leonard / Oxygene*)** [[35]](#quellen). Weil bloße 50-Hz-Registerdumps wie `YM3!` alle hochfrequenten MFP-Tricks verloren hätten, entwarf Carré ab 1995 für seinen Player **ST-Sound** die erweiterten Formate **`YM5!`** und **`YM6!`**: Sie speichern neben dem 16-Byte-Registerstrom auch eingebettete Digidrum-Blöcke sowie zwei dedizierte MFP-Effektslots — und sicherten so dem unterschätzten Atari-ST-Chip sein zweites Leben im Internet-Zeitalter.

---

## 12a. Zugabe A: Die vergessenen Großmeister der drei Säulen — Vom Schlafzimmer-Porsche bis zur 256-Byte-Demo

In den Kapiteln 7 bis 12 haben die bekanntesten Stimmen von Commodore 64, Amiga und Atari ST ihren Auftritt gehabt. Doch keine Biographie der drei Heimcomputer-Chips wäre ehrlich ohne jene Virtuosen, Tüftler und Minimalisten, die oft knapp hinter den allergrößten Schlagzeilen arbeiteten — und das klangliche Gedächtnis ganzer Generationen ebenso tief prägten.

### Die sechs Wege in den Chip (Werkzeug-Landkarte)

Bevor die Porträts beginnen, lohnt ein schneller Blick auf den erstaunlich bunten Werkzeugkasten unserer Komponistinnen und Komponisten — sowohl in dieser Zugabe als auch im anschließenden Blick auf die Weltbühne:

```text
  [1] Kopf & Hex-Monitor     ──► Hubbard, Galway, Martin Walker (eigener Player!)
  [2] Klavier → Code         ──► Reyn Ouwehand, Johannes Bjerregaard, Koji Kondo
  [3] Electrosound → Tracker ──► Barry Leitch (OctaMED), Tim Wright, Purple Motion (ST3)
  [4] Hardware-Sampler → MOD ──► David Whittaker (M1), Patrick Phelan (MS-20), Uematsu (Organ)
  [5] Hex-Wave-Sequencing    ──► David Wise (Korg Wavestation -> 64 KB BRR-HEX)
  [6] Algorithmisch / Maus   ──► Laurie Spiegel (Music Mouse: Mac, Amiga, Atari ST)
```

---

### Fred Gray *(C64 · MOS 6581 SID)*

> **Steckbrief:** geboren 1957 (Großbritannien) · Imagine Software, Odin, Ocean · *Werkzeug:* eigener 6502-Musiktreiber · *Hörtipps:* ***Shadowfire***, ***Mutants***, ***Nodes of Yesod***, ***Madballs***, ***Frankie Goes to Hollywood***

Nach dem Einstieg auf dem `VIC-20` wurde **Fred Gray** bei Imagine Software praktisch zur Ein-Mann-Musikabteilung — bis zu dem Punkt, an dem die Direktoren ihre junge Belegschaft nach überlieferter Erinnerung abends zu Cocktails in schillernde Clubs ausführten. [[57]](#quellen) Nach Imagines Konkurs ging Gray zu Ocean und arbeitete eng mit Denton Designs in Liverpool zusammen. Während *Shadowfire* (1985) den rauen frühen `6581`-Dramatik-Ton prägte, zeigte ***Mutants*** (1987) seine experimentelle Seite mit *Tubular-Bells*-Anklängen; seine persönliche Lieblingsarbeit blieb jedoch das herrlich verspielte *Madballs* — und Sammler jagen noch heute der raren Audiokassette zur *Frankie-Goes-to-Hollywood*-Umsetzung hinterher. [[57]](#quellen)

Die schönste Anekdote über den Alltag der frühen Bedroom-Coder stammt von Gray selbst: *„Ich arbeitete in den frühen Morgenstunden in einem winzigen Schlafzimmer. Einmal schrieb ich ein Jazzstück namens `4am` — ja, du hast es erraten, ich schrieb es um vier Uhr morgens. Das Beste waren die schicken Autos, die vor meiner Tür vorfuhren — Porsches und ähnliches. Ich glaube, die Nachbarn dachten, ich sei ein Drogenbaron!“* [[57]](#quellen)

### Martin Walker *(C64 · MOS 6581 SID)*

> **Steckbrief:** Großbritannien · Radaringenieur → Atari UK → Thalamus · *Werkzeug:* selbst programmierter Musikplayer & Editor · *Hörtipps:* ***Hunter’s Moon*** (1987), ***Armalyte*** (1988), ***Citadel*** (1989)

**Martin Walker** brachte das perfekte Bastler-Gepäck mit: Schon als Schüler lötete er sich seine erste E-Gitarre samt Effektgeräten vom Taschengeld zusammen, studierte Elektronik, arbeitete als **Radaringenieur** und Hi-Fi-Techniker, lernte auf einem `ZX81` BASIC und auf einem `Atari 400` Assembler — bevor er als Trainer bei Atari UK entlassen wurde und sich als C64-Spieleentwickler selbstständig machte. [[58]](#quellen)

Berühmt wurde er mit einer Serie ungewöhnlicher Eigenproduktionen wie *Hunter’s Moon* (1987), dessen eigenwillige `SID`-Effekte für viele Spieler verblüffend **sprachähnlich** klangen. [[58]](#quellen) Als Thalamus ihm 1988 den Auftrag für den Shooter-Klassiker ***Armalyte*** erteilte, konnte er endlich seinen eigenen, schlanken Musikplayer samt Editor bauen — das Ergebnis war ein messerscharfer, fast technoartiger C64-Puls, der ihn nach *Citadel* (1989) für über zwanzig weitere Spiele (darunter die C64-Fassungen von *Dragon Breed*, *SWIV* und *Speedball II*) als Vollzeit-Komponist auslastete. Und noch im Frühjahr **2018** setzte sich Walker nach über 25 Jahren Pause wieder an seinen alten C64-Treiber und programmierte selbstständig neue Techniken wie *Varispeed Multiplexing* und *Sample & Hold PWM* hinein! [[58]](#quellen)

### Reyn Ouwehand & Johannes Bjerregaard *(C64 · MOS 6581/8580 SID)*

> **Steckbrief:** Katwijk aan Zee (Niederlande) / Dänemark · *Maniacs of Noise* · *Hörtipps:* ***Last Ninja 3*** (Intro), ***Flimbo’s Quest*** (1990), ***Sweet*** (1988), Album ***Nexus 6581*** (2000)

Kaum ein Duo verkörpert die *musikalische* Reife der späten C64-Jahre so schön wie der Niederländer **Reyn Ouwehand** (geb. 1973) und der Däne **Johannes Bjerregaard**:

* **Johannes Bjerregaard** war ein hochbegabter **Jazzpianist mit absolutem Gehör**, der als Teenager eine Platte von **Art Tatum** entdeckte und sich rettungslos in den Jazz verliebte. Im Oktober 1988 wurde er das erste Nicht-Gründungsmitglied der *Maniacs of Noise* — Stücke wie ***Sweet*** (1988) und ***Flimbo’s Quest*** (1990, Levels & Ending) klingen auf drei nackten SID-Stimmen federnd, harmonisch raffiniert und unverwechselbar menschlich. [[59]](#quellen)
* **Reyn Ouwehand** lernte klassisches Klavier und Studioelektronik, lieferte für *Flimbo’s Quest* den legendären Loader- und Intro-Teil sowie 1991 den filmischen Soundtrack zu ***Last Ninja 3*** — und schlug anschließend eine Traum-Brücke ins 21. Jahrhundert: Sein bahnbrechendes Remix-Album ***Nexus 6581*** (2000, mit echten Live-Bläsern und Gitarren!) würdigte erstmals auch unbekanntere Demoscene-SIDs auf CD, und heute betreibt er sein Tonstudio tatsächlich in einer **umgebauten ehemaligen Kirche**, aus der er gelegentlich *„Sunday Service“* für das Webradio SLAY Radio sendet! [[59]](#quellen)

### Linus Åkesson / *lft* *(C64 · MOS 6581/8580 — Moderne Extreme)*

> **Steckbrief:** Lund (Schweden) · 3LN / Kryo · *Werkzeug:* 6502-Assembler von Hand · *Hörtipp:* ***A Mind Is Born*** (2017, **256 Bytes**)

Manchmal entsteht der größte Beweis für die Zeitlosigkeit einer Architektur nicht 1985, sondern dreißig Jahre später. Auf der Demoparty *Revision 2017* reichte der schwedische Programmierer und Musiker **Linus Åkesson (*lft*)** in Ermangelung einer eigenen Kategorie ein C64-Intro in der *Oldskool-4K-Intro*-Konkurrenz ein — und holte den **1. Platz** mit einem Programm, das **exakt 256 Bytes** groß ist (als reine `.sid`-Datei mit Header: `325 Bytes`)! [[60]](#quellen)

Auf einem Viertel Kilobyte entfaltet ***A Mind Is Born*** über 64 Takte im 4/4-Takt bei `112,5 BPM` (gesteuert von einem `60-Hz`-Timer-Interrupt) eine komplette hypnotische Elektro-Komposition samt synchronisierter Bildschirmgrafik: **Stimme 1** wechselt zwischen Kick-Drum und Basslinie, **Stimme 2** spielt die sich schrittweise entwickelnde Melodie (von Dreieck über Sägezahn bis Hard-Sync), und **Stimme 3** erzeugt einen Drone-Teppich, der **auf jedem Schlag abgeduckt wird** — echtes *Side-Chain-Ducking* auf einem Achtbit-Rechner von 1982! Um anschaulich zu machen, wie winzig 256 Bytes wirklich sind, schenkte ein Freund Åkesson zum Geburtstag einmal genau diese Demo — **als vollständigen Hexcode aus Zuckerguss auf einem Kuchen**! [[60]](#quellen)

### Barry Leitch *(Amiga · Paula — sowie C64 & SNES)*

> **Steckbrief:** geboren 1970 in Paisley (Schottland) · Imagitec, Ocean, Origin · *Werkzeug:* *Electrosound 64* → *OctaMED* / *NoiseTracker* · *Hörtipps:* ***Lotus Turbo Challenge 2*** (1991), ***Top Gear*** (SNES), ***HeroQuest***, *Horizon Chase Turbo*

Seinen ersten C64-Soundtrack (*I.C.U.P.S.*, komponiert in *Electrosound 64*) verkaufte **Barry Leitch** mit zarten **15 Jahren** — nachdem er englische Publisher unermüdlich mit Disketten und Anrufen bombardiert hatte, bis endlich einer nachgab. [[61]](#quellen) Die Presse zerriss das Debüt prompt, doch Leitch ließ sich nicht abschütteln: Ab 1988, als die Zieltreiber mächtiger, aber unbedienbarer wurden, komponierte er auf **einem** C64 einfach weiter im vertrauten *Electrosound* und stellte sich den späteren Klang der Zielroutine bloß im Kopf vor! [[61]](#quellen)

Auf dem Amiga (mit *OctaMED* und *NoiseTracker*, gespeist aus klassischen *Soundtracker*-Samples) sowie kurz darauf auf dem SNES schuf er über 400 Soundtracks — allen voran ***Lotus Turbo Challenge 2*** (1991) und ***Top Gear*** (das besonders in Brasilien einen derartigen Kultstatus erreichte, dass das brasilianische Studio Aquiris ihn Jahrzehnte später für die Hommage *Horizon Chase* zurückholte!). Seine Erlebnisse aus der britischen Frühzeit bringen die Knappheit der Ära herrlich auf den Punkt: Bei Ocean hatte jeder Komponist kaum mehr als *einen* Synthesizer — *„also kam ich früh ins Büro und klaute die Synths der anderen Kollegen, damit ich sie für den Tag in meinem Zimmer hatte“* —, bis er in den USA bei Origin Systems ankam und plötzlich vor Gerätschaften im Wert von 30.000 bis 40.000 Dollar stand! Ab dem Jahr 2000 entwarf er zwischenzeitlich sogar Musik und Geräusche für **Fisher-Price-Spielzeug**. [[61]](#quellen)

### Tim Wright / *CoLD SToRAGE* *(Amiga · Paula — Brücke zur PlayStation)*

> **Steckbrief:** geboren 1967 (Großbritannien) · Psygnosis / SCE Studio Liverpool · *Hörtipps:* ***Shadow of the Beast II*** (1990), ***Lemmings***, ***Agony*** (1992), ***WipEout*** (1995)

Ende der achtziger Jahre programmierte **Tim Wright** tagsüber noch im Auftrag von Littlewoods/Index und schrieb nebenbei Demomusiken — bis sein Stück *„Puggs in Space“* ihn direkt auf den Radar von **Psygnosis** in Liverpool katapultierte. [[62]](#quellen) Gemeinsam mit seinem jüngeren Bruder **Lee** (der ihm viele der Amiga-Abspielroutinen programmierte) trat Wright bei ***Shadow of the Beast II*** (1990) und *III* in David Whittakers gewaltige Fußstapfen und veredelte Klassiker wie ***Lemmings*** (*Dance of the Little Swans*, *Dance of the Reed Flutes*), *Leander* und ***Agony*** (1992). [[62]](#quellen)

1995 katapultierte ihn der Wechsel in Sonys PlayStation-Ära endgültig in die Popkultur: Unter dem Namen ***CoLD SToRAGE*** verschmolz er bei ***WipEout*** (*„Cold Comfort“*) und *WipEout 2097* britischen Big Beat und Techno zu jenem Hochgeschwindigkeits-Soundtrack, der Videospiele über Nacht clubtauglich machte. Später entwickelte er für die PlayStation die Erfolgs-Baukästen *Music* und *Music 2000* — und vereinte 2009 seine beiden Leidenschaften Musik und Astronomie in einem einzigartigen Experiment: Für das Album ***Project Moonbounce 2009*** strahlte er Audiosignale ins All, ließ sie **an der Mondoberfläche reflektieren** und mischte das zurückgekehrte Echo in seine Kompositionen! [[62]](#quellen)

### Vier stille Brückenbauer zwischen Amiga und Atari ST

* **Patrick Phelan *(Amiga · Paula / Atari ST MIDI)*:** Mit elf bekam er einen `VIC-20`, mit dreizehn einen **`Korg MS-20`** samt Patchfeld, später C64 und **Atari ST** — wegen der eingebauten MIDI-Buchsen! Bei Gremlin Graphics lieferte er 1992 mit ***Lotus III: The Ultimate Challenge*** (*Breathless*, *Metal Machine*, *Space Ninja*, *Miami Ice*, *Shamrip*) eines der mitreißendsten Autoradio-Soundtracks der Amiga-Geschichte ab, gefolgt von *Zool* und *Utopia*. [[63]](#quellen)
* **Philippe Ulrich *(Atari ST · YM2149F / Exxos)*:** Als Designer und Musiker des französischen Kultstudios **ERE Informatique / Exxos** zog er sich 1987 gemeinsam mit Programmierer **Didier Bouchon** in die Wälder von *Forêt des Landes* zurück, um ***L’Arche du Captain Blood*** bis Weihnachten fertigzustellen. Die unheimliche Titelmusik ist eine reduzierte **`8-Bit-Mono-19-kHz`-Abtastung von Jean-Michel Jarres *„Ethnicolor“*** (*Zoolook*, 1984) — und nur die **Atari-ST-Originalfassung** besitzt den kompletten Satz der fremdartigen Alien-Sprachsamples! (Später wirkte Ulrich auch an Cryos *Dune* von 1992 mit.) [[64]](#quellen)
* **Matthias Steinwachs *(Amiga & Atari ST)*:** Zu seinem ersten bezahlten Spieletitel (*Window Wizard*, 1990, `1.500 DM`) kam er, weil ein Freund auf der CeBIT in Hannover damit prahlte, einen Amiga-Musiker zu kennen — *ohne dass Steinwachs davon wusste*! Bei **Thalion** konvertierte er Jochen Hippels *Amberstar* auf den Amiga und schuf mit ***Airbus A320*** (1991; auf ausdrückliche Pink-Floyd-Bestellung von Thalion-Chef Fritz Kamincke — obwohl Steinwachs stolz betont, *nie eine einzige Pink-Floyd-Platte besessen zu haben*!), ***Lionheart*** (1992), ***No Second Prize*** (1992; ST-Portierung durch **Gunnar „Big Alec“ Gaubatz**) und ***Ambermoon*** (1993, *„He is Sailing“*) einige der emotionalsten Scores der 16-Bit-Ära. [[65]](#quellen)
* **Gareth „gwEm“ Morris *(Atari ST · Modernes Werkzeug)*:** Als ab **2001** kaum noch neue Tools für den Yamaha-Chip erschienen, startete der Brite im Umfeld der *YM Rockerz* 2005 gemeinsam mit *Dma-Sc* den Tracker **`maxYMiser`** — bis heute das Maß aller Dinge für moderne Atari-ST/STE-Kompositionen (inkl. MIDI und STE-DMA-Mischung), flankiert vom `MusicMon2`-inspirierten PC-Plugin **`ymVST`** (2003, bewusst mit grob 16-stufig quantisierten Hüllkurven statt „unechter“ Drehregler) und dem DJ-Tool `STj`. [[66]](#quellen)

---

## 12b. Zugabe B: Weltbühne der Soundchips — Vom Famicom-Ohrwurm bis zur Voyager-Schallplatte

Wer im *Vorspiel* den Blick über die drei europäischen Heimcomputer hinausgeworfen hat, begegnet denselben Ur-Fragen unter völlig anderen Flaggen: **Wie presst man eine ganze Welt in winzigen Speicher, wenn man in Kyoto, Tokio, New York oder Helsinki sitzt?**

### Koji Kondo *(Ricoh 2A03 · Sony SPC700 · N64)*

> **Steckbrief:** Nintendo (ab 1984) · *Werkzeug:* kleines Keyboard, frühe Ausbildung an Yamaha *Electone* & `CS-30` · *Hörtipps:* ***Super Mario Bros.*** (*Ground Theme*, 1985), *The Legend of Zelda* (1986), *Super Mario World* (1990)

Schon in der Highschool bekam **Koji Kondo** von seinen Eltern einen halbmodularen **`Yamaha CS-30`** mit zwei VCOs, zwei resonanten Filtern und 8-Step-Sequenzer geschenkt — doch eigentlich hatte er an der *Osaka School of Arts* zunächst Soundeffekte und Tontechnik im Blick. [[67]](#quellen)

Dass er Musikgeschichte schrieb, lag an seinem eisernen Prinzip, **Musik als Teil der Spielsteuerung** zu denken. Am ***Ground Theme*** (*Welt 1-1*) von ***Super Mario Bros.*** (1985, eines von nur sechs Stücken auf dem winzigen Modul) arbeitete er nach eigener Aussage am allerlängsten: Jede Fassung wurde ins laufende Spiel eingebaut — und wenn der Rhythmus nicht exakt zu Marios Sprüngen passte oder mit den Soundeffekten kollidierte, **warf Kondo sie sofort in den Müll**. Inspiriert von **Latin-Grooves** und dem 1984er Stück *„Sister Marian“* der japanischen Fusion-Band **T-Square**, entstand eine synkopierte Swing-Melodie in C-Dur bei `100 BPM`, die am **12. April 2023** als **allererstes Videospielstück überhaupt** ins **National Recording Registry der US Library of Congress** aufgenommen wurde! [[67]](#quellen)

### Nobuo Uematsu *(2A03 · SPC700 · PlayStation SPU)*

> **Steckbrief:** geboren 1959 in Kōchi (Japan) · Square (1986–2004), *The Black Mages*, *Dog Ear Records* · *Hörtipps:* ***Final Fantasy VI — „Dancing Mad“*** (1994), *FF VII — „One-Winged Angel“* (1997)

Kaum eine Biographie räumt so charmant mit dem Mythos des Akademikers auf wie die von **Nobuo Uematsu**: Er studierte an der Kanagawa University **Englisch**, erhielt **keinen einzigen formellen Klavierunterricht** und brachte sich das Spielen ab elf oder zwölf Jahren selbst bei — mit **Elton John** und **Emerson, Lake & Palmer** als größten Vorbildern! [[68]](#quellen) Als ihn 1985 in einem **Musik-Verleihladen** eine Square-Mitarbeiterin fragte, ob er nebenbei ein paar Spielemusiken schreiben wolle, nahm er das als willkommenes Taschengeld an. Zwei Jahre später rettete ***Final Fantasy*** (1987) Square vor dem Bankrott — und Uematsu wurde für die britische *Classic FM Hall of Fame* zum „Beethoven der Videospielmusik“. [[68]](#quellen)

Seinen kühnsten Streich auf dem engen `64-KB`-`SPC700` des Super Nintendo lieferte er 1994 in ***Final Fantasy VI*** ab: ***„Dancing Mad“*** (das Finale gegen den wahnsinnigen Bösewicht Kefka) sprengte alle damaligen Speichergrenzen — ein **viersätziges Werk von fast achtzehn Minuten Gesamtlänge (`~17:41`)**, das barocke Pfeifenorgel-Fugen im Geiste Bachs mit treibendem Progressive Rock verknüpfte! Ab 2002 stellte er sich mit der Rockband ***The Black Mages*** selbst wieder an die Orgel. [[68]](#quellen)

### Yasunori Mitsuda *(Sony SPC700 · PlayStation SPU)*

> **Steckbrief:** Square (ab 1992) · *Debüt:* ***Chrono Trigger*** (SNES, 1995) · *Hörtipps:* *„Corridors of Time“*, *„Secret of the Forest“*, *„Frog’s Theme“*

Eine der dramatischsten Entstehungsgeschichten der 16-Bit-Ära begann mit einem verzweifelten Ultimatum: **Yasunori Mitsuda** hatte bei Square bis dahin nur Soundeffekte programmiert (u. a. für *Final Fantasy V* und *Secret of Mana*). Frustriert darüber, nie selbst komponieren zu dürfen — und unzufrieden mit seinem Gehalt —, drohte er Square-Chef **Hironobu Sakaguchi** mit Kündigung. Sakaguchis legendär lässige Antwort: Er gab dem Neuling die Musik zum neuen Großprojekt ***Chrono Trigger*** (*„Vielleicht steigt dann ja dein Gehalt.“*). [[69]](#quellen)

Mitsuda stürzte sich ein ganzes Jahr lang besessen in den `SPC700` — mit fatalem Preis: Erst zerstörte ein **Festplattencrash rund vierzig unfertige Stücke**, und schließlich landete Mitsuda vor lauter Überarbeitung mit **Magengeschwüren im Krankenhaus**. In der Not sprang ausgerechnet **Nobuo Uematsu** ein und steuerte **zehn Stücke** bei (plus eines von **Noriko Matsueda**, arrangiert von Uematsu). Das fertige Ergebnis füllte 1995 bei seiner CD-Veröffentlichung **drei komplette Discs mit 64 Tracks (`2:39:52`)** — und als Mitsuda kurz vor Release erstmals das fertige Spielende sah, weinte er vor Erleichterung! [[69]](#quellen)

### Pionierinnen des Siliziums: Laurie Spiegel, Kinuyo Yamashita & Manami Matsumae

Dass die Geschichte der elektronischen Computermusik von Anfang an maßgeblich von Frauen geprägt wurde, verschwand lange hinter winzigen Spielhallen-Credits, geschlechtsneutralen Pseudonymen und vergessenen Systemen:

* **Laurie Spiegel *(Bell Labs · Mac, Amiga & Atari ST — „Music Mouse“, 1986)*:** In den siebziger Jahren entwickelte sie direkt an den **Bell Laboratories** im Umfeld von **Max Mathews** (siehe *Vorspiel*) algorithmische Musiksysteme; eine ihrer Realisierungen auf dem computer-gesteuerten Modularsynthesizer (*The Expanding Universe*) flog sogar auf der **Golden Record der Voyager-Raumsonde** ins tiefe All! Im Januar **1986** veröffentlichte sie **`Music Mouse — An Intelligent Instrument`** — zuerst für den Apple Macintosh, bald darauf auch für **Atari ST und Commodore Amiga**! Eine Hand lag auf der Tastatur, die andere auf der Maus (Spiegel bevorzugte einen Trackball): Die Software übernahm komplexe Stimmführungs- und Harmonielehre in Echtzeit, sodass man mit freien Mausbewegungen sofort mehrstimmig improvisieren und komponieren konnte. Die Software lief über *Mac OS 9* hinweg bis 2021 — und feierte im Jahr **2026** durch **Eventide** eine offizielle Wiedergeburt! [[70]](#quellen)
* **Kinuyo Yamashita *(Konami · Ricoh 2A03 — „Castlevania“, 1986)*:** Als eine der ersten festangestellten Videospiel-Komponistinnen Japans schrieb sie gemeinsam mit **Satoe Terashima** den gotischen Rock-Meilenstein ***Castlevania*** (*Akumajou Dracula*, 1986; u. a. *„Wicked Child“*, *„Heart of Fire“*) — im NES-Abspann allerdings versteckt hinter dem augenzwinkernden Pseudonym **„James Banana“**, einer Verbeugung vor *James Bernard*, dem Komponisten des Hammer-*Dracula*-Films von 1958! [[71]](#quellen)
* **Manami Matsumae & Capcoms Pionier-Team *(Ricoh 2A03 & Arcade)*:** Fast das gesamte frühe Soundteam von Capcom bestand in den achtziger Jahren aus brillanten Komponistinnen — darunter **Ayako Mori** (*Ghosts ’n Goblins*, 1985), **Tamayo Kawamoto** (*Ghouls ’n Ghosts*, 1988), **Harumi Fujita**, **Yoko Shimomura** (*Street Fighter II*, 1991) und allen voran **Manami Matsumae** (*Mega Man*, 1987, oft unter *Chanchacorin Manami* gelistet). Dass viele westliche Fans erst Jahrzehnte später die wahren Namen hinter den japanischen Aliasen erfuhren, lag schlicht an den knappen Speicherplätzen für Abspannlisten und der Team-Kultur der frühen Spielhallen. [[71]](#quellen)

### David Wise *(Sony SPC700 — „Donkey Kong Country“, 1994)*

> **Steckbrief:** geboren ca. 1967 in Leicester (England) · Rare · *Hörtipps:* ***„Aquatic Ambience“*** (*Donkey Kong Country*, 1994), *Stickerbush Symphony* (*DKC 2*)

Wenn ein einzelnes Stück das Maximum aus den **`64 KB` BRR-RAM** des Super Nintendo herauspresste, dann **David Wises** Unterwasser-Meditation ***„Aquatic Ambience“*** (1994) — sein allererstes Werk als festangestellter Rare-Komponist, das er später als *„Teil eines Heilungsprozesses“* beschrieb. [[72]](#quellen) Inspiriert vom *Wave-Sequencing* des **Korg Wavestation** (der bis zu 255 Einzelwellenformen nahtlos ineinander überblenden kann), stand Wise vor einer Wand: Für lange, schwebende Filter-Flächen fehlte im SNES schlicht der Speicher. Also nahm er einzelne Wellenformen bei unterschiedlichen Frequenzen auf und **tippte die Anweisungen einzeln als HEX-Code von Hand ein** — **fünf volle Wochen** lang für ein einziges Stück! In *Donkey Kong Country 2* trieb er dasselbe Verfahren mit einem *Roland Juno-2* noch weiter auf die Spitze. [[72]](#quellen)

### Die PC-Tracker-Generation: Future Crew, Brandon & van den Bos

Und während Ende der neunziger Jahre im Mainstream längst CD-Audio lief, überlebte der Geist von Karsten Obarskis *Ultimate Soundtracker* (Kapitel 11) im PC-Format weiter:

* **Sami „Psi“ Tammilehto, Purple Motion & Skaven *(Future Crew · `Scream Tracker 3` & `GUS`)*:** Tammilehto programmierte mit **`Scream Tracker 3`** (`S3M`, bis zu 99 8-Bit-Samples und effektiv **25 Kanäle: 16 PCM + 9 OPL2/3-FM gleichzeitig!**) das Werkzeug, mit dem **Purple Motion** die beiden `S3M`-Module für das legendäre ***Second Reality*** (1993) baute — **mit einem hinterhältigen Demo-Trick:** In `MUSIC0` (*„UnreaL ][ – The 2ND Reality“*) versteckt sich hinter der offiziellen Endemarke (`255 "---"`) noch eine geheime Fortsetzungs-Sequenz, an die die Demo direkt hinspringt, während gewöhnliche Player vorher anhalten! [[73]](#quellen)
* **Alexander Brandon & Michiel van den Bos *(Impulse Tracker `.it` · Unreal & Deus Ex)*:** Noch 1998 (*Unreal*) und 2000 (***Deus Ex***, gemeinsam mit Dan Gardopee) verzichteten diese Meister der späten PC-Ära bewusst auf starre MP3-Streams und setzten auf dynamische **`Impulse-Tracker`-Module (`.it`)** — sobald der Spieler aus einem Gespräch in einen Feuerkampf geriet, sprang die Engine blitzschnell von ruhigen Ambient-Schleifen auf treibende Techno- und Jazz-Action um (*„UNATCO“*, *„The Synapse“*, *„Main Title“*)! [[73]](#quellen)

---

## 12c. Zugabe C: Was man sah, während man hörte — Kleine Geschichte der Demo-Effekte

Eine Demo hat zwei Hälften. Von der einen erzählt dieses ganze Buch: von drei Chips und den Menschen, die sie zum Singen brachten. Die andere flimmerte dazu über den Bildschirm, und sie hört auf denselben Taktgeber. Der **Raster-IRQ** aus Kapitel 14, der fünfzigmal in der Sekunde den Musik-Treiber weckt, ist auch das Werkzeug, mit dem man mitten im Bild die Farbe wechselt. Wer das eine beherrschte, hielt das andere schon in der Hand.

Zwölf Effekte bekommen hier ihre Geschichte, ungefähr in der Reihenfolge ihrer ältesten Spur. Dabei gibt es ein Problem: Die Szene hat ihre Werke liebevoll aufgehoben, aber selten notiert, wer was zuerst konnte. Vieles steht nur in Foren, aus dem Gedächtnis, zwanzig Jahre danach. Darum trägt jede Spur einen Stempel:

* **Belegt:** Die Quelle ist von damals, kommt von den Beteiligten, oder mehrere Quellen sagen dasselbe.
* **Überliefert:** Es steht nur an einer Stelle oder ist eine spätere Erinnerung.
* **Unklar:** Wir haben nichts gefunden, oder die Quellen passen nicht zusammen.

„Älteste Spur“ heißt also: die älteste, die *wir* gefunden haben. Ob es die erste der Welt war, steht auf einem anderen Blatt.

Die Bilder stammen aus *Chiptunes Fantasy*, nicht aus den alten Demos. Wo zwei nebeneinander stehen, sieht man denselben Effekt zweimal: in der großen Fassung **Chiptunes Fantasy**, die sich um Rechenzeit nicht schert, und in der Fassung **Exact**, die mit den Mitteln des Originalrechners auskommt (mehr dazu in Kapitel 26). Zu den Demos selbst führen die Links im Quellenverzeichnis. Und wer die Effekte laufen sehen will: Alle zwölf hängen im *Demo Museum* von *Chiptunes Fantasy*, in derselben Reihenfolge wie hier.

### Am Anfang stand die Unterschrift

Bevor es Demos gab, gab es geknackte Spiele. Auf dem Apple II hinterließen Cracker schon um 1981 ein *„cracked by“* in fremden Titelbildern. Die C64-Szene in Europa machte daraus um 1983 eine eigene Kunstform, zuerst in der Bundesrepublik und in den Niederlanden: Das **Crack-Intro** läuft vor dem Spiel und gehört ganz der Gruppe. 1985 war die Form gefunden, die bis heute jeder wiedererkennt: ein Logo, Musik und unten ein Lauftext. [[74]](#quellen)

Von da war es nur noch ein Schritt. Die Intros wurden aufwendiger, als ein Vorspann sein muss, und irgendwann ließ jemand das Spiel weg. Die Autoren Markku Reunanen, Patryk Wasiak und Daniel Botz nennen als Beispiel ausgerechnet die **1001 Crew**, der wir gleich am Bildschirmrahmen begegnen: Ihre Kunststücke waren so gut, dass sie für sich allein erschienen. [[74]](#quellen) Einen braven Vorläufer hatte die Demo da schon: Commodore selbst brachte 1982 eine Weihnachtsdemo für den C64 heraus. [[78]](#quellen)

### Sternenfeld

> **Älteste Spur:** Oktober 1967, *Star Trek* (überliefert) · im Heimcomputer ***Star Raiders***, 1979 oder 1980 (belegt) · **Bei uns:** *Starfield* auf allen drei Rechnern

Der älteste Effekt dieser Sammlung kommt aus dem Fernsehen. Für *Star Trek* malte man schwarze Sterne auf weißen Grund und setzte sie in der Kopiermaschine hinter das Raumschiff. Das Fachblatt *American Cinematographer* erklärte den Trick im Oktober 1967. [[75]](#quellen)

In den Heimcomputer flogen die Sterne dank eines alten Bekannten aus dem Vorspiel (V.2): **Doug Neubauer**, der am `POKEY` mitgearbeitet hatte, schrieb 1979 ***Star Raiders*** für Atari, angeregt von *Star Trek* und *Star Wars*. In der Kurve dreht sich jeder Stern mit, und für diese Drehung braucht der Code keine einzige Multiplikation. Ob das Spiel noch 1979 oder erst im März 1980 in den Handel kam, darüber sind sich die Quellen uneinig. Einig sind sie sich über die Wirkung: Auf Computermessen standen die Leute Schlange, und in den Läden lief das Sternenfeld als Blickfang. [[75]](#quellen) Ein Programm, das zeigt, was der Rechner kann: Genau genommen war das schon eine Demo.

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Lange Sternschweife wirbeln um die Bildmitte](images/sternenfeld-fantasy.png) | ![Einzelne helle Punkte fliegen aus der Bildmitte nach außen](images/sternenfeld-exact.png) |

*Amiga im Climax. Links ziehen die Sterne Schweife und geraten in einen Strudel, rechts sind es 180 Punkte mit kurzem Nachbild. So viele schafft der Amiga in jedem Bild.*

Das Rezept ist bis heute dasselbe. Jeder Stern hat eine Tiefe, und durch sie wird sein Ort geteilt: Nahe Sterne rasen nach außen, ferne stehen fast still. Weil Teilen teuer ist, steht der Kehrwert in einer Tabelle. Anfang der neunziger Jahre flogen dieselben Sterne als Bildschirmschoner von Windows durch die Büros. [[75]](#quellen) Welche Demo als erste hindurchflog, hat offenbar niemand aufgeschrieben.

### Rasterbalken

> **Älteste Spur:** Februar 1982, Magazin *COMPUTE!* (belegt) · erste Demo: unklar · **Bei uns:** *Raster Bars* auf allen drei Rechnern

Der Elektronenstrahl zeichnet das Bild Zeile für Zeile. Wer zwischen zwei Zeilen ein Farbregister ändert, bekommt einen Balken, der im Speicher kein einziges Pixel belegt. Auch Bewegung kostet fast nichts, denn es wandert nur die Startzeile.

Das wusste man schon, bevor der erste C64 im Laden stand. Im Februar 1982 druckte *COMPUTE!* ein Programm von **Fred und Doug Tedsen** für die 8-Bit-Atari: ein Regenbogen, der durchs Bild wandert, hinauf und wieder hinunter. [[76]](#quellen) Auf dem C64 stammt das früheste datierte Intro mit Rasterzeilen, das wir gefunden haben, von der *Swedish Cracking Crew*, 28. Januar 1986. [[77]](#quellen) Später im selben Jahr glänzen im Intro *Dynamic Duo* Balken, die aussehen wie Rohre aus Metall. [[74]](#quellen)

| C64: 16 feste Farben | Amiga: 4.096 Farben |
|:---:|:---:|
| ![Farbige Balken mit groben Farbstufen auf dem C64](images/rasterbalken-c64.png) | ![Balken mit weichen Verläufen wie poliertes Metall auf dem Amiga](images/rasterbalken-amiga.png) |

*Zweimal derselbe Effekt in der Exact-Fassung. Auf dem C64 muss man aus 16 Farben Helligkeitsstufen zusammensuchen, auf dem Amiga wird daraus Metall.*

Sauber waren die Balken anfangs selten. **Graham** aus der C64-Szene erinnert sich an 1987: Viele färbten damit ihre Lauftexte, aber kaum jemand verstand das Timing des VIC-II. [[77]](#quellen) Schuld sind unter anderem die **Badlines** aus Kapitel 13, die der CPU in jeder achten Zeile die Zeit stehlen. Wer gerade Kanten wollte, musste das lernen, und aus diesem Wissen entstand vieles, was danach kam. Auf dem Atari ST gilt die *Little Color Demo* von **TEX** aus dem Herbst 1987 als erste richtige Demo mit Rasterfarben, Lauftext und Musik. [[79]](#quellen) Auf dem Amiga nimmt der **Copper** der CPU fast die ganze Arbeit ab. Deshalb heißen die Balken dort *Copperbars*.

### Boing Ball

> **Älteste Spur:** Januar 1984, Messe CES (belegt) · **Bei uns:** *Boing Ball* auf dem Amiga

Die bekannteste Demo des Amiga ist älter als der Amiga. In einer Nacht auf der CES im Januar 1984 brachten **Dale Luck** und **RJ Mical** auf einem Prototyp namens *Lorraine* einen rot-weiß karierten Ball zum Springen. Zu sehen bekamen ihn nur geladene Gäste. [[80]](#quellen)

Ein halbes Jahr später, auf der Sommermesse, sprang der Ball auch seitwärts, und ein aufgenommener Schlag wanderte mit ihm von Lautsprecher zu Lautsprecher. So rekonstruiert es Jimmy Maher. Bei Dave Farquhar ist der Ton schon im Januar zu hören. [[80]](#quellen) In einem Buch über Soundchips verdient dieser Knall einen Absatz: ein Sample in Stereo, im Takt des Bildes, ein gutes Jahr vor dem Verkaufsstart. Und was kracht da? Ein Garagentor, heißt es, auf das jemand mit einem Plastikschläger haut, aufgenommen mit einem Apple II. Die Geschichte ist zu schön, um sie wegzulassen. Von den Beteiligten selbst haben wir sie aber nicht gefunden.

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Karierter Ball mit Glanzlicht und rotem Nachbild vor Schwarz](images/boing-fantasy.png) | ![Karierter Ball mit Schatten vor einem Gitterraum](images/boing-exact.png) |

*Links springt der Ball mit Nachbildern und Funken, in der Show vor anderen Effekten. Rechts hat er seinen Gitterraum für sich und kommt mit sechs Farben aus.*

Der Trick dahinter: Der Ball steht einmal im Speicher und wird nie neu gezeichnet. Es verschiebt sich nur der Ausschnitt, den der Amiga zeigt. Für die Drehung ist jede Fläche in schmale Streifen geteilt, und die Farben rücken von Streifen zu Streifen weiter. [[80]](#quellen) Unsere Exact-Fassung blättert stattdessen durch 24 fertige Bilder.

### Offener Rahmen

> **Älteste Spur:** Oktober 1985, *Flash XI* (oben und unten, belegt) · April 1986, *Border Letter 1* (Seiten, belegt und trotzdem umstritten) · **Bei uns:** *Border Rasters* auf dem C64

Um das Bild des C64 liegt ein einfarbiger Rahmen, in dem nichts zu sehen sein soll. Der VIC-II schaltet ihn ein, sobald der Strahl die letzte Bildzeile erreicht. Stellt man kurz vorher, um Rasterzeile 248, von 25 auf 24 Textzeilen um, liegt die neue Grenze schon hinter dem Strahl, und die alte gilt nicht mehr. Der Rahmen bleibt offen. [[78]](#quellen) Ein Bildspeicher gehört nicht dazu, aber Sprites laufen hindurch.

![Rasterbalken reichen bis an den Bildschirmrand, im Rahmen wandern Kugeln](images/rahmen-exact.png)

*Exact auf dem C64: acht Sprites im geöffneten Rahmen. Der schwarze Kasten ist das eigentliche Bild.*

*Flash XI* der **Flash Cracking Group** zeigte das im Oktober 1985. Ein halbes Jahr später öffnete die niederländische **1001 Crew** in *Border Letter 1* auch die Seiten. [[77]](#quellen) Das ist ungleich schwerer: Oben und unten genügt ein Griff je Bild, an den Seiten muss die CPU in jeder einzelnen Zeile auf den Takt genau zur Stelle sein. Im Dezember 1986 staunte **Julian Rignall** in *Zzap!64* über ein Bild der Gruppe, das den ganzen Schirm füllte. [[78]](#quellen)

Um kaum einen Trick wurde so gestritten. **Sodan** beansprucht die Seiten für sich, ausgetragen wurde das in Zeitschriften und auf *Compunet*, und das Magazin *Recollection* gibt der 1001 Crew vier Monate Vorsprung. [[77]](#quellen) Auf dem Atari ST begann alles von vorn: **Alyssa** von TEX fand den Weg durch den unteren Rahmen, und in *The Union Demo* vom Januar 1989 war er in Level 16 zum ersten Mal ringsum verschwunden. [[79]](#quellen) Die Musik dazu kennen wir aus Kapitel 12: Mad Max’ *L16 Fullscreen*, so sparsam geschrieben, weil der 68000 fast jeden Takt für den Rahmen brauchte.

### Sine-Scroller

> **Älteste Spur:** 27. Juni 1986, **Yip** von *Pure-Byte* (belegt) · **Bei uns:** *Sine Scroller* auf dem C64

Der Lauftext grüßt, prahlt und lästert, und seit Juni 1986 schaukelt er dabei. Jeder Buchstabe bekommt seine eigene Höhe. Die Szene nennt das **DYCP**, *Different Y Character Position*. Die Liste der *World Firsts* nennt Yip und den 27. Juni [[77]](#quellen), bei Pouët steht für denselben Monat *Fifth Dream Reprise* derselben Gruppe. [[81]](#quellen) Ein Name und sogar ein Tag, das ist in dieser Geschichte selten.

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Buchstaben, die sich weich auf einer Welle biegen](images/sine-scroller-fantasy.png) | ![Buchstaben, die in groben Stufen auf einer Welle stehen](images/sine-scroller-exact.png) |

*Links wandert jede Pixelspalte einzeln. Nach unserer Rechnung schafft der C64 das nur acht- bis zehnmal in der Sekunde. Rechts bewegt er Spalten von acht Pixeln, dafür volle fünfzigmal.*

Auf dem Atari ST trieben es die **Carebears** in *The Union Demo* so weit, dass Stefan Posthuma den Text als 3D-Sinus mit noch viel mehr darin beschreibt. Die meisten, sagt er, hielten diesen Teil für den besten, der je geschrieben wurde. [[79]](#quellen) Wer als Erster jede Pixelspalte einzeln versetzt hat, haben wir nicht herausgefunden.

### Tech-Tech

> **Älteste Spur:** November 1987, *Tech Tech* auf dem Venlo Meeting (belegt) · ob es die erste war: unklar · **Bei uns:** *Tech-Tech* auf dem Amiga

Ein Logo steht still. Dann rückt jede Zeile ein Stück weiter zur Seite als die darüber, und aus Chrom wird Gummi. Der Amiga kann eine Bildzeile um bis zu 15 Pixel verschieben, der C64 um bis zu 7. Für größere Ausschläge liest man sie zusätzlich von einer anderen Stelle im Speicher.

| Ruhig | Im Climax |
|:---:|:---:|
| ![Das Wort PAULA aus Chrom, gerade](images/tech-tech-ruhig.png) | ![Dasselbe Wort, in Wellen verbogen](images/tech-tech-climax.png) |

*Exact auf dem Amiga. Gezeichnet wird auch rechts nichts, der Copper verschiebt nur die Zeilen.*

Im November 1987 brachten **Sodan** und **Magician 42** die Amiga-Demo *Tech Tech* mit auf das Treffen in Venlo. Bei Pouët nennt sie jemand den Anfang des Wabbelns, andere halten sie für den Anfang der Demoszene überhaupt. [[82]](#quellen) Vermutlich hat der Effekt seinen Namen von ihr, beweisen können wir es nicht. Für den C64 nennt die Liste der *World Firsts* den 13. Juni 1988 und die Namen **Omega Supreme** und **Moonray**. [[77]](#quellen) Ist das derselbe Sodan wie am Bildschirmrahmen? Es spricht viel dafür. Gelesen haben wir es noch nirgends.

### Vektorbälle

> **Älteste Spur:** April 1988, *Vector Bobs* (überliefert) · **Bei uns:** *Vector Balls* auf dem Amiga

Man nehme einen Körper aus Punkten, drehe ihn und hänge an jeden Punkt einen fertig gemalten Ball. Nach jeder Drehung wird nach Tiefe sortiert und von hinten nach vorn kopiert. Auf dem Amiga kopiert der **Blitter**, und daher hat der *Bob* seinen Namen: *Blitter Object*.

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Doppelhelix aus großen, fein schattierten Kugeln](images/vektorbaelle-fantasy.png) | ![Dieselbe Doppelhelix aus kleineren Kugeln, unten gespiegelt](images/vektorbaelle-exact.png) |

*56 Kugeln in beiden Fassungen. Rechts sind sie kleiner und haben drei Farbtöne, dafür spiegeln sie sich: Unten zeigt der Amiga dieselben Zeilen noch einmal, in umgekehrter Reihenfolge.*

Bei Pouët führt *cruzer* eine Liste mit 29 Produktionen. Die älteste darin ist das Amiga-Intro *Vector Bobs* von *Bamiga Sector One* und *Quoram*. 1989 wollten es dann alle: **TomSoft** im April, *Red Sector* und *The Clumsy Creepers* mit ihrem *Megademo* im September, dazu zwei Demos auf dem C64. [[83]](#quellen) Eine zweite Quelle für den Anfang haben wir nicht.

### Unbegrenzte Bobs

> **Älteste Spur:** März 1990, *Megademo* der **Dragons** (belegt) · wer die Idee hatte: unklar · **Bei uns:** *Bob Chains* auf dem Atari ST, im Climax

Mehr Bälle, mehr Ruhm. 1989 stand die Zahl schon im Titel: *100 Bobs*, *Now 165 Bobs*, *178 Bobluni*, *216 Bobs*. [[82]](#quellen) Dann kam im März 1990 die französische Gruppe **Dragons**, und das Zählen hatte sich erledigt. Ihr *Megademo*, programmiert von **Corsair**, zeigt **unbegrenzte Bobs**. [[84]](#quellen)

Es ist ein Taschenspielertrick. Je Bild kommt nur ein einziger Bob dazu, und gelöscht wird nichts. Gezeichnet wird reihum in mehrere Bildspeicher, und genauso reihum werden sie gezeigt. Das Auge sieht Hunderte Bälle unterwegs, die Maschine zeichnet einen.

| Nach einer Sekunde | Nach vier | Nach sieben |
|:---:|:---:|:---:|
| ![Drei kurze Ketten aus Kugeln](images/bobs-1.png) | ![Die Ketten sind viel länger](images/bobs-4.png) | ![Ein dichter Knäuel aus Kugeln](images/bobs-7.png) |

*Exact auf dem Atari ST. In jedem dieser Bilder zeichnet er gleich viel: einen neuen Bob je Kette. Acht Bildspeicher wechseln sich ab.*

Der Trick machte schnell die Runde. **Equinox** baute ihn auf dem Atari ST in die *Vodka Demo* ein, mit Formeln, die Corsair ihnen gegeben hatte. Arnaud Carré nennt außerdem *Dark Side of the Spoon* von **ULM** [[84]](#quellen), erschienen um Weihnachten 1990. [[79]](#quellen) Vielleicht ist die Idee sogar älter. Unter einem Intro der Dragons vom November 1989 steht, der Effekt sei damals schon bekannt gewesen. Auf die Frage nach einem Titel hat dort niemand geantwortet. [[84]](#quellen)

### Plasma

> **Älteste Spur:** der Name 1988 auf dem PC, der Effekt im Juni 1990 in *Copper dir einen* (beides überliefert) · **Bei uns:** *Plasma* auf dem C64

Mehrere Sinuswellen werden addiert, und die Summe wählt die Farbe. Mehr ist Plasma nicht. Wer dieses Buch bis hierher gelesen hat, darf dabei an Klang denken: Genauso baut man einen Ton aus Sinuswellen auf, nur dass die Wellen hier über eine Fläche laufen.

Der Name kommt vielleicht vom PC. Dort verteilte **Bret Mulvey** 1988 über den Onlinedienst CompuServe ein Programm *Plasma*, das ein Wolkenmuster ausrechnete und dann die Farben kreisen ließ. Mit den Sinuswellen der Demos hat das rechnerisch nichts zu tun. Auf dem Amiga wurde *Copper dir einen* von **Prong** im Juni 1990 Dritter auf einer Party. Ein Kommentar bei Pouët hält das Plasma darin für eines der ersten, vielleicht das erste überhaupt. [[85]](#quellen) Auf dem Atari ST, der keinen Copper hat, folgten 1991 die **Overlanders** in *Punish Your Machine*. [[79]](#quellen) Wann das erste Plasma auf dem C64 lief, wissen wir nicht.

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Weiche Farbwolken in feinen Zellen](images/plasma-fantasy.png) | ![Dieselben Farben in groben, gerasterten Mustern](images/plasma-exact.png) |

*C64 in 16 Farben. Rechts ist jede Zelle ein ganzes Zeichen mit einem Punktmuster. So genügen 1.000 Zeichen für das Bild, und der 6510 schafft es fünfzigmal in der Sekunde.*

### Kefrens Bars

> **Älteste Spur:** 1989, *Megademo 3* von **Alcatraz** (belegt) · **Bei uns:** *Kefrens Bars* auf dem Amiga

Manchmal erbt jemand anders den Namen. Die fallenden, ineinander verschlungenen Bänder heißen überall *Kefrens Bars*. Zu sehen sind sie aber schon 1989 im *Megademo 3* von **Alcatraz**, nach einer Stimme bei Pouët geschrieben von **Metalwar**. **StingRay**, der die Demo für WHDLoad überarbeitet hat, sieht dort den Ursprung. **Detron** von Kefrens baute eine eigene Fassung, und deren Name blieb hängen. StingRay findet sie gut und wünscht sich trotzdem, man würde *Alcatraz Bars* sagen. [[86]](#quellen) Hier steht es wenigstens einmal.

![Vier leuchtende Bänder winden sich über einem Schachboden](images/kefrens-exact.png)

*Exact auf dem Amiga: vier Bänder für Paulas vier Stimmen, dahinter ein Schachboden aus dem Copper.*

Dahinter steckt ein Wettlauf mit dem Elektronenstrahl. Alle Bildzeilen zeigen denselben Zeilenspeicher. Nach jeder Zeile kommt ein Stück Balken hinein, gelöscht wird nicht, und die Reste der Zeilen darüber bilden das fallende Band. Auf dem C64 nennt *Recollection* **Glasnost** von *Camelot* und den 28. Dezember 1991. [[77]](#quellen)

### Glenz-Vektoren

> **Älteste Spur:** Februar 1990, *Megademo 8* von **Kefrens** (überliefert) · **Bei uns:** *Glenz Cube* auf dem Amiga

Bei diesem Effekt wissen wir mehr über das Wort als über den Ersten, der ihn gezeigt hat. Es stammt von **Photon** aus der Gruppe *Scoopex*: *blänk* und *gläns* sind schwedisch und beschreiben, wie Aluminium glänzt und wie ein Diamant funkelt. Sein *Stunner Dentro* erschien im Februar 1991. [[87]](#quellen)

Da war der durchsichtige Körper schon ein Jahr alt. Im Februar 1990 gewann Kefrens mit dem *Megademo 8* die Wertung auf der eigenen Party, und im Teil *Transformer* von **Promax** dreht sich ein Körper, durch den man hindurchsieht. Im Dezember mischte **Celebrandil** in *Animotion* von *Phenomena* Vorder- und Rückseite so, dass es nach Glas aussah. Gefragt, ob er der Erste gewesen sei, war er sich selbst nicht sicher. Er meinte, etwas Ähnliches schon irgendwo gesehen zu haben, wusste aber nicht mehr, wo. [[87]](#quellen)

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Durchsichtiger Kristall mit leuchtendem Kern](images/glenz-fantasy.png) | ![Derselbe Kristall mit flacheren Farben im Kern](images/glenz-exact.png) |

*Zwei Körper aus je 24 Dreiecken, einer im anderen. Rechts bleiben für den inneren kaum eigene Farben übrig.*

Gemischt wird dabei eigentlich nichts. Vorder- und Rückseiten liegen auf verschiedenen Bitplanes, und wo sie sich überlagern, ergibt die Kombination der Bits eine eigene Farbe. Das erledigt der Videochip, und niemand muss Flächen sortieren.

### Drehzoomer

> **Älteste Spur:** 16. Juni 1990, *Realtime Zoomer* auf dem Atari ST (belegt) · **Bei uns:** *Rotozoomer* auf dem Amiga

Wer auf dem Amiga nach dem Erfinder des *Rotozoomers* fragt, hört den Namen **Chaos** von **Sanity**. *World of Commodore* zeigte den Effekt im November 1992, groß und weich verwischt, und danach wollte ihn jeder haben. In *Arte* schrieb die Gruppe 1993 selbst *„Sanity invented“* darüber. [[88]](#quellen)

Auf dem Atari ST erzählt man es anders. Dort schrieb **Blue Devil** von der *Gigabyte Crew* schon im Juni 1990 den *Realtime Zoomer*, in einem Wettbewerb, der nur 24 Stunden dauerte, und mit Musik von Mad Max. Er wurde Dritter. Im Dezember steckte der Zoomer in *Syntax Terror* von *Delta Force*. *fenarinarsa* aus der Atari-Szene berichtet, Chaos habe den Effekt auf einer Atari-Party gesehen und zu Hause nachgebaut. [[88]](#quellen)

| Chiptunes Fantasy | Exact |
|:---:|:---:|
| ![Gedrehtes Muster aus violetten Kugeln und Ringen in feiner Auflösung](images/drehzoomer-fantasy.png) | ![Dasselbe Muster, näher und in groben Blöcken](images/drehzoomer-exact.png) |

*Rechts ist eine Zelle 4 × 4 Pixel groß, und der Amiga schafft 25 Bilder in der Sekunde. Mit feineren Zellen wären es nach unserer Rechnung noch etwa zehn.*

Dass so etwas in einem Tag zu schreiben ist, liegt an der Idee. Zeile für Zeile läuft ein Lesezeiger schräg durch die Textur. Von Zelle zu Zelle genügen zwei Additionen, die teure Winkelrechnung fällt nur einmal je Bild an.

### Alle zwölf auf einen Blick

| Effekt | Älteste Spur | Stufe | Rechner | Was offen ist |
|---|---|---|---|---|
| **Sternenfeld** | *Star Trek*, 1967; *Star Raiders*, 1979/80 | überliefert / belegt | Atari 400/800 | die erste Demo mit Sternen |
| **Rasterbalken** | *COMPUTE!*, Februar 1982 | belegt | Atari 400/800 | die erste Demo, die ersten Copperbars |
| **Boing Ball** | CES, Januar 1984 | belegt | Amiga (Prototyp) | woher der Knall kommt |
| **Offener Rahmen** | *Flash XI*, Oktober 1985 | belegt | C64 | der Streit um die Seiten |
| **Sine-Scroller** | Yip/*Pure-Byte*, 27. Juni 1986 | belegt | C64 | wer jede Pixelspalte einzeln bewegte |
| **Tech-Tech** | *Tech Tech*, November 1987 | belegt | Amiga | ob es Vorgänger gab |
| **Vektorbälle** | *Vector Bobs*, April 1988 | überliefert | Amiga | eine zweite Quelle |
| **Plasma** | Bret Mulvey, 1988; *Copper dir einen*, Juni 1990 | überliefert | PC, Amiga | das erste Plasma auf dem C64 |
| **Kefrens Bars** | *Megademo 3*, 1989 | belegt | Amiga | wann Kefrens sie zuerst zeigte |
| **Glenz-Vektoren** | *Megademo 8*, Februar 1990 | überliefert | Amiga | was Celebrandil gesehen hat |
| **Unbegrenzte Bobs** | *Megademo*, März 1990 | belegt | Amiga | wer die Idee hatte |
| **Drehzoomer** | *Realtime Zoomer*, 16. Juni 1990 | belegt | Atari ST | ob es ältere gibt |

### Dasselbe Handwerk

Beim Schreiben fiel uns auf, wie sehr sich die beiden Hälften einer Demo ähneln. Die Tricks wandern von Rechner zu Rechner wie Hubbards Melodien in Kapitel 12. Und fast alle beantworten dieselbe Frage, die auch die Musiker umtrieb: Was kann man weglassen, ohne dass es jemand merkt? Der Boing Ball wird nie neu gezeichnet, die unbegrenzten Bobs sind in Wahrheit einer, und für die Kefrens Bars genügt der Speicher einer einzigen Zeile. Drei Stimmen, die klingen wie fünf, und ein Ball, der aussieht wie hundert: Das ist dasselbe Handwerk.

In jeder der zwölf Geschichten steckt noch ein Loch. Feuer, Tunnel, Voxel-Landschaften und Twister haben wir noch gar nicht gesucht, und das Buch *Freax* von **Tamás Polgár**, auf das sich viele Stimmen in den Foren berufen, kennen wir nur aus Zitaten. Was wir gelesen, verworfen und berichtigt haben, steht offen im Repository ([`effect-sources.md`](../museum/effect-sources.md)). Wer damals dabei war und es besser weiß: Bitte melden. Genau dafür haben wir die Lücken stehen lassen.

---

# Dritter Teil: Die drei Soundchips — Komponenten, Schnittstellen & Programmierung

In den ersten beiden Teilen haben wir gehört, **warum** C64, Amiga und Atari ST so unterschiedlich entstanden und **wer** sie zum Singen brachte. Jetzt öffnen wir das Gehäuse und legen alle drei Soundchips unter dasselbe Mikroskop. Um den direkten Vergleich zu erleichtern, folgen die Porträts von **SID**, **Paula** und **YM2149F** exakt demselben Bauplan: interne Komponenten und Signalfluss, vollständiges Chip-Pinout samt Systemverbund, Registerkarte — und schließlich der Einstieg in die echte Maschinensprache-Programmierung auf `6502/6510` und `68000`.

## 13. MOS 6581 / CSG 8580 SID — Architektur, DIP-28-Schnittstellen & Register

### Interne Komponenten und Signalfluss

Der SID ist kein simpler Tongenerator, sondern ein kompletter dreistimmiger Analog-Hybrid-Synthesizer auf einem Stück Silizium [[2]](#quellen) [[10]](#quellen):

```text
          +-------------------------------------------------------------------+
          |                    MOS 6581 / CSG 8580 (SID)                      |
          |                                                                   |
 Ring-    |  Stimme 1..3 (jeweils eigenständig):                              |
 Bus      |  +------------+   +--------------+   +-----------+   +---------+  |
(V3->V1   |  | 24-Bit     |   | 4 Wellen-    |   | 12-Bit    |   | 8-Bit   |  |
 V1->V2   |->| Phasen-    |-->| formen +     |-->| Wave-DAC  |-->| VCA     |  |
 V2->V3)  |  | akkumulator|   | 23-Bit LFSR  |   | (R-2R /   |   | (x ADSR)|  |
          |  +------------+   | Wired-AND    |   | Interpol.)|   +----+----+  |
          |         ^         +--------------+   +-----------+        |       |
          |         |                            +-----------+        |       |
          |         +-- 15-Bit ADSR + Exp-Teiler | Env-Gen   |--------+       |
          |                                      +-----------+        |       |
          |                                                           v       |
          |  +-------------------------------------------------------------+  |
          |  | Filter-Routing-Matrix ($D417) + 3OFF-Schalter ($D418 Bit 7) |  |
          |  +---------------+------------------------------+--------------+  |
          |                  | (gefiltert)                  | (Bypass)        |
          |                  v                              |                 |
          |  Pin 26  +---------------+                      |                 |
          |  EXT IN->| Analoges 12dB | (Pins 1-4:           |                 |
          |          | State-Var VCF |  CAP1A/B, CAP2A/B)   |                 |
          |          | LP / BP / HP  |                      |                 |
          |          +-------+-------+                      |                 |
          |                  |                              |                 |
          |                  +--------------+---------------+                 |
          |                                 v                                 |
          |                       +-------------------+                       |
          |                       | 4-Bit Master VCA  |----► Pin 27 AUDIO OUT |
          |                       | ($D418 Bits 0..3) |      (-> C13 10 uF)   |
          |                       +-------------------+                       |
          +-------------------------------------------------------------------+
```

#### 1. Oszillatoren, 24-Bit-Phasenakkumulator & die vier Wellenformen

Der Ausgangspunkt jeder Stimme ist kein analoger Schwingkreis, sondern ein **24-Bit-Phasenakkumulator** (`0` bis `16.777.215`, also $2^{24} - 1$). Mit jedem Systemtakt — beim europäischen PAL-C64 genau **985.248-mal pro Sekunde** (`NTSC: 1.022.727 Hz`) — addiert der Chip den 16-Bit-Wert `Fn` aus den beiden Frequenzregistern auf diesen Zähler. Das Datenblatt fasst diesen Vorgang in einer Gleichung zusammen [[2]](#quellen):

```text
Fout = Fn × Fclk / 16777216
```

Weil der Akkumulator 24 Bit breit ist, lassen sich Tonhöhen in Schritten von rund `0,059 Hz` abstufen (`Fn = 1` entspricht `~0,0587 Hz` bei PAL; maximal bei `Fn = $FFFF` sind knapp `3.848 Hz`). Aus den oberen zwölf Bits formt jede Stimme vier Grundwellenformen:

* **Sägezahn (`$20`, Sawtooth):** Verwendet die oberen zwölf Bits (`Bits 23..12`) direkt als aufsteigende Rampe mit schlagartigem Überlauf. Obertonreich, ideal für Bässe und Brass.
* **Dreieck (`$10`, Triangle):** Sobald Bit `23` (das *Most Significant Bit*) eins wird, invertiert eine XOR-Stufe die elf Bits `22..12`. Aus der Rampe wird ein symmetrischer Berg — weich, grundtonstark und flötenartig.
* **Puls (`$40`, Variable Pulse):** Ein digitaler 12-Bit-Komparator vergleicht die oberen zwölf Phasenbits mit dem 12-Bit-Pulsbreitenregister (`PW`, `$000–$FFF`). Steht `PW = $800` (`2048`), ergibt sich eine symmetrische 50-%-Rechteckwelle; kleinere oder größere Werte formen dünne, näselnde Klangfarben, und kontinuierliches Verschieben erzeugt **PWM (Pulsweitenmodulation)**. Das `TEST`-Bit (Bit 3) hält den Oszillator an und zwingt alle zwölf Puls-Bits auf `1` (`$FFF`).
* **Rauschen (`$80`, Noise):** Ein eigenes **23-Bit-Schieberegister mit linearer Rückkopplung (LFSR)** rückt immer dann um einen Schritt vor, wenn Bit `19` (`$080000`) des Phasenakkumulators eine steigende Flanke zeigt. Acht abgegriffene LFSR-Bits (`20, 18, 14, 11, 9, 5, 2, 0`) speisen die oberen acht DAC-Bits (`11..4`). Dadurch lässt sich das Rauschen vom tiefen Grollen bis zur feinen Hi-Hat stimmen. Vorsicht auf echter Hardware vor der *Noise-Lockup*-Macke: Mischt man Noise per Bitmaske mit anderen Wellenformen, ziehen Pull-Downs das LFSR oft auf lauter Nullen fest, bis man es mit dem `TEST`-Bit kurz wieder anstößt.

Wird im Steuerregister **keine** Wellenform gewählt (`$00`), hält der Wellenform-DAC auf dem 6581 seinen letzten 12-Bit-Eingangswert über die interne Bus-Kapazität fest (worauf weiche Fades wie bei Martin Galway beruhen). Wählt man **mehrere** Wellenformen gleichzeitig (`$30`, `$50`, `$60`, `$70`), entsteht auf dem Bus eine logische **Wired-AND-Verknüpfung**, überlagert von den Pull-Down-Widerständen des jeweiligen Siliziums — genau daraus entsteht Hülsbecks perlende `$50`-„Engelsstimme“ aus *The Great Giana Sisters*. In der Exact-Implementierung von *Chiptunes Fantasy* bleiben alle Wellenformen bis zur D/A-Wandlung **12 Bit breit**, während nur das Prozessor-Ausleseregister `OSC3` (`$D41B`) wie auf dem echten Chip auf die oberen acht Bits gespiegelt wird.

#### 2. Der 15-Bit-ADSR-Hüllkurvengenerator

Jede der drei Stimmen besitzt einen eigenen 8-Bit-Hüllkurvenzähler (`0..255`), gesteuert über das **Gate-Bit** (Bit 0 des Steuerregisters):

1. **Attack:** Bei steigendem `Gate = 1` zählt die Hüllkurve linear bis `255` hoch (`2 ms` bis `8 s` je nach 4-Bit-Attack-Wert).
2. **Decay:** Ab `255` fällt der Zähler auf den programmierten 4-Bit-**Sustain-Pegel** (`$0..$F`, abgebildet auf `0..255`).
3. **Sustain:** Solange `Gate = 1` bleibt, hält der Chip diesen Pegel.
4. **Release:** Bei fallendem `Gate = 0` sinkt der Zähler vom aktuellen Stand zurück auf `0` (`6 ms` bis `24 s`).

Weil unser Gehör Lautstärke logarithmisch empfindet, baute Bob Yannes für Decay und Release einen zweistufigen Mechanismus ohne teure Multiplizierer [[10]](#quellen): Ein **15-Bit-Ratenzähler** (`0..$7FFF`) taktet mit `985.248 Hz` und löst exakt bei Periodengleichheit einen Takt aus; dahinter drosselt ein **exponentieller Teiler** das Tempo bei den Schwellenwerten **`93`, `54`, `26`, `14` und `6`** schrittweise auf die Teilerperioden **`1, 2, 4, 8, 16` und `30`**. Da der frei laufende 15-Bit-Zähler beim Verkürzen einer Rate nicht zurückgesetzt wird, überschießt er mitunter die neue Schwelle und muss erst bis `32.767` durchzählen — die Ursache des berüchtigten **ADSR Delay Bugs** (Kap. 6).

#### 3. Kreuzmodulation, Multimode-Filter & R-2R-DACs (6581 vs. 8580)

Über eine ringförmige Verschaltung (**Stimme 3 -> 1**, **Stimme 1 -> 2**, **Stimme 2 -> 3**) lassen sich zwei Effekte aktivieren:

* **Hard Sync (Bit 1):** Vollendet die modulierende Nachbarstimme ihren Phasenzyklus (steigende Flanke von MSB Bit 23), wird der eigene 24-Bit-Phasenakkumulator sofort auf `0` zurückgesetzt — das Rezept für Rob Hubbards schreiende *Commando*-Leads.
* **Ringmodulation (Bit 2):** Bei gewählter Dreieckswelle ersetzt das XOR aus eigenem MSB und Nachbar-MSB die Faltungsrichtung — Summen- und Differenzfrequenzen erzeugen metallische Glocken und Gongs.

Hinter den Stimmen wartet die **Filter-Matrix (`$D417`)** samt einem **analogen `12-dB/Okt`-State-Variable-Multimode-Filter** (`LP`, `BP`, `HP`, sowie beliebige additive Kombinationen wie `LP+HP` als *Notch*-Kerbfilter). Ein 11-Bit-Cutoff-Wert und 4-Bit-Resonanz (`0..15`) steuern die internen Transkonduktanz-Integratoren, deren Integrationskondensatoren extern zwischen Pins `1–4` liegen (`470 pF` beim 6581, `22 nF` beim 8580). Am Ende multipliziert der **4-Bit-Master-VCA (`$D418` Bits 0–3)** das Summensignal. Bit 7 von `$D418` (**`3OFF`**) trennt Stimme 3 nur vom *ungefilterten* Direktpfad — routet man sie über `$D417` ins Filter, bleibt sie hörbar (ideal für reine LFO-Modulation oder versteckte Filter-Bässe!). Beim älteren NMOS-**6581** prägen zudem nichtlineare R-2R-Leiterkinks, frühe Sättigung, thermischer Drift und deutlicher Gleichspannungsversatz (`$D418`-Digis) den Klang, während der spätere HMOS-II-**8580** mit `+9V`, linearen DACs und stabilen kombinierten Wellenformen arbeitet.

#### 4. Die vier Generationen der SID-Samples

Obwohl der SID keinen echten Sample-Kanal besitzt, schufen C64-Programmierer vier Techniken, ihn zum PCM-Spieler umzufunktionieren [[19]](#quellen):

1. **4-Bit-`$D418`-Lautstärke-Modulation:** Schnelles Umschalten der Master-Lautstärke (`0..15`) moduliert den internen 6581-DC-Offset im Rhythmus eines Samples (*Arkanoid*, *Impossible Mission*). Auf dem 8580 fehlt dieser DC-Sprung fast völlig, sofern man keine Stimme als DC-Träger aufsteuert (oder Hardware-seitig einen *DigiBoost*-Widerstand an `EXT IN` lötet).
2. **ADSR-Sustain-Digis:** Konstante DC-Spannung einer einzelnen Stimme, deren Pegel über schnelle Sustain-/Gate-Folgen kanalgebunden moduliert wird.
3. **Ultraschall-PWM (8-Bit-Digis):** Eine Stimme läuft auf maximaler Frequenz mit Rechteck/Test-Bit (`$41`/`$49`) und erhält alle wenigen Zyklen einen neuen 8-Bit-Wert im Pulsbreitenregister (`$D402/$D403`); das analoge Filter glättet die Impulse zu sauberem 8-Bit-PCM (*Cubase64*) [[19]](#quellen).
4. **Phasen- & Frequenzmodulation:** Direktes Nachführen der 24-Bit-Oszillator-Inkremente per hochfrequentem CIA-Timer.

---

### Schnittstellen, DIP-28-Pinout & Systemverbund

Der SID sitzt als 28-poliges Dual-In-Line-Gehäuse (DIP-28) direkt am Bus des Commodore 64 [[2]](#quellen):

```text
                      +-----\/-----+
  CAP1A (470pF/22nF)  | 1       28 |  VDD (+12V 6581 / +9V 8580)
  CAP1B (Filter C1)   | 2       27 |  AUDIO OUT (zu C13 10uF)
  CAP2A (470pF/22nF)  | 3       26 |  EXT IN (Audio-Eingang)
  CAP2B (Filter C2)   | 4       25 |  VCC (+5V Logik)
  /RES  (Reset)       | 5       24 |  POTX (Paddle / 1351 Maus X)
  PHI2  (985.248 Hz)  | 6       23 |  POTY (Paddle / 1351 Maus Y)
  R/W   (Read/Write)  | 7  MOS  22 |  D7 (Datenbus)
  /CS   ($D400-$D7FF) | 8  6581 21 |  D6
  A0    (Reg-Select)  | 9  8580 20 |  D5
  A1    (Reg-Select)  |10       19 |  D4
  A2    (Reg-Select)  |11       18 |  D3
  A3    (Reg-Select)  |12       17 |  D2
  A4    (Reg-Select)  |13       16 |  D1
  GND   (VSS)         |14       15 |  D0
                      +------------+
```

* **CPU-Busschnittstelle (`D0–D7`, `A0–A4`, `/CS`, `R/W`, `PHI2`, `/RES`):** Mit nur fünf Adressleitungen (`A0–A4`) spricht die CPU 32 Speicherplätze (`$00–$1F`) an; der C64-PLA-Chip aktiviert `/CS` im gesamten I/O-Bereich `$D400–$D7FF`, sodass sich die 32 SID-Register alle 32 Bytes bis `$D7FF` spiegeln. Alle Buszugriffe laufen streng synchron zur Systemtaktphase `PHI2` (`985.248 Hz` PAL).
* **Analogschnittstellen (`CAP1–2`, `EXT IN`, `AUDIO OUT`, `POTX/Y`):** Die Pins `1–4` verbinden die internen Filter-Integratoren mit den externen Polystyrol-Kondensatoren auf dem Board (`470 pF` beim 6581; `22 nF` beim 8580). `AUDIO OUT` (Pin 27) gelangt über einen Pull-Down-Widerstand (typisch `1 kΩ` beim 6581) und den `10-µF`-Koppelkondensator `C13` (≈ `16 Hz` Hochpass) zum AV-Ausgang bzw. HF-Modulator. Über `POTX/POTY` lesen zwei integrierte 8-Bit-ADCs Drehregler und die Commodore-1351-Maus aus.
* **Die unverzichtbaren Partner im C64:**
  1. **MOS 6510 CPU:** Führt den Musiktreiber aus; Schreibbefehle wie `STA $D418` legen das Byte erst im letzten Takt auf `D0–D7`, Read-Modify-Write-Befehle (`ASL $D019`) senden zuvor einen Dummy-Write.
  2. **VIC-II (6569 PAL):** Liefert einerseits über `$D012`/`$D019` den stabilen **50-Hz-Raster-IRQ**, hält den 6510 aber andererseits in jeder achten sichtbaren Rasterzeile (`$30–$F7`, **Badline**) per `RDY`-Leitung für rund `40` Takte an — was Sample-Routinen zeitlich einkalkulieren müssen!
  3. **Dual CIA 6526 (`$DC00` & `$DD00`):** Stellen zwei Paare präziser 16-Bit-Hardware-Timer für variable Abspielraten (`100 Hz`, `200 Hz`, `400 Hz`) oder hochfrequente Sample-NMI-Interrupts (`CIA-2`).

---

### Vollständige Registerkarte (`$D400–$D41C` & PlaySID)

Alle Schreibregister (`$D400–$D418`) sind im Chip *Write-Only*; ein Leseversuch liefert nur den zuletzt auf dem Datenbus verbliebenen Restwert (Kapazitäts-Latch). Erst `$D419–$D41C` sind echte *Read-Only*-Register [[2]](#quellen) [[36]](#quellen):

| Adresse | Hex (V1 / V2 / V3) | Kürzel | Zugriff | Funktion & Bitbelegung |
|---|---|---|---|---|
| **Stimmen 1–3** | `$D400` / `$D407` / `$D40E` | `FREQ LO` | W | Oszillator-Frequenz Low-Byte (Bits `0–7` von `Fn`) |
| | `$D401` / `$D408` / `$D40F` | `FREQ HI` | W | Oszillator-Frequenz High-Byte (Bits `8–15` von `Fn`) |
| | `$D402` / `$D409` / `$D410` | `PW LO` | W | Pulsbreite Low-Byte (`Bits 0–7`) |
| | `$D403` / `$D40A` / `$D411` | `PW HI` | W | Pulsbreite High-Nibble (`Bits 0–3` = Bits `8–11` der 12-Bit-PW) |
| | `$D404` / `$D40B` / `$D412` | `CTRL` | W | **7:** Noise · **6:** Pulse · **5:** Saw · **4:** Tri · **3:** Test · **2:** Ring · **1:** Sync · **0:** Gate |
| | `$D405` / `$D40C` / `$D413` | `AD` | W | **7–4:** Attack-Rate (`0..15`) · **3–0:** Decay-Rate (`0..15`) |
| | `$D406` / `$D40D` / `$D414` | `SR` | W | **7–4:** Sustain-Pegel (`0..15`) · **3–0:** Release-Rate (`0..15`) |
| **Filter & VCA** | `$D415` | `FC LO` | W | **2–0:** Filter-Cutoff Low-Bits (`0–2` der 11-Bit-Grenzfrequenz) |
| | `$D416` | `FC HI` | W | **7–0:** Filter-Cutoff High-Bits (`3–10` der 11-Bit-Grenzfrequenz) |
| | `$D417` | `RES/FILT` | W | **7–4:** Resonanz (`0..15`) · **3:** EXT IN · **2:** Filt V3 · **1:** Filt V2 · **0:** Filt V1 |
| | `$D418` | `MODE/VOL` | W | **7:** `3OFF` (V3 Direkt aus) · **6:** HP · **5:** BP · **4:** LP · **3–0:** Master-Vol (`0..15`) |
| **Auslesen** | `$D419` / `$D41A` | `POTX / Y` | R | 8-Bit A/D-Wandlerwerte für Paddles / 1351-Maus |
| | `$D41B` | `OSC3` | R | Obere 8 Bit von Oszillator 3 (oft als Zufallszahl genutzt!) |
| | `$D41C` | `ENV3` | R | Aktueller 8-Bit-Hüllkurvenpegel von Stimme 3 |
| **PlaySID** | `$D41D–$D47F` | *(Virtuell)* | W | Historische Amiga-PlaySID-Erweiterung für ausgelagerte 4-Bit-DMA-Digidrums (u. a. `$D45D/$D45E` Sample-Periode, `$D47D` Nibble-Order) |

---

## 14. SID-Programmierung in der Praxis (6502/6510-Assembler)

Theorie wird erst dann zu Musik, wenn der erste `STA`-Befehl im Speicher sitzt. Der folgende kompakte Kurs führt vom nackten ersten Ton über einen sauberen 50-Hz-Raster-IRQ bis zu den vier wichtigsten Tricks der C64-Demoszene.

### Schritt 1: Der erste saubere Ton (`Fn`, ADSR & Master-Volume)

Zunächst rechnen wir eine Zielnote für den **PAL-C64** (`985.248 Hz`) um:
$$F_n = \operatorname{round}\!\left(\frac{f_{\text{out}} \cdot 16.777.216}{985.248}\right)$$
Für ein sauberes `A-4` (`440 Hz`) ergibt sich $F_n = 7493 = \texttt{\$1D45}$ (Lo = `$45`, Hi = `$1D`); für ein tieferes `C-3` (`130,81 Hz`) folgt $F_n = \texttt{\$08B4}$, für `C-4` (`261,63 Hz`) $\texttt{\$1167}$, `E-4` $\texttt{\$15ED}$ und `G-4` $\texttt{\$1A13}$.

```asm
; === SCHRITT 1: Erster Ton auf Stimme 1 (PAL C64) ===
        LDX #$18
        LDA #$00
clear:  STA $D400,X     ; Alle 25 Schreibregister $D400..$D418 nullen
        DEX
        BPL clear

        LDA #$0F        ; Master-Volume = 15, kein Filtermodus aktiv
        STA $D418

        LDA #$45        ; Stimme 1 Frequenz Low-Byte  ($1D45 -> ~440,0 Hz A-4)
        STA $D400
        LDA #$1D        ; Stimme 1 Frequenz High-Byte
        STA $D401

        LDA #$00        ; Pulsbreite = $0800 (50 % symmetrisches Rechteck)
        STA $D402
        LDA #$08
        STA $D403

        LDA #$09        ; Attack = 0 (2 ms), Decay = 9 (750 ms)
        STA $D405
        LDA #$86        ; Sustain = 8 (~53 %), Release = 6 (300 ms)
        STA $D406

        LDA #$41        ; Wellenform: Puls ($40) + Gate AN ($01) = $41
        STA $D404
        RTS
```

Wichtig: Erst wenn Frequenz, Pulsbreite und ADSR komplett geladen sind, darf `Gate = 1` (`$41`) gesetzt werden — sonst startet die Hüllkurve mit den alten Restwerten im Register!

### Schritt 2: Der saubere 50-Hz-Raster-IRQ (ohne BASIC-Jitter)

Damit Arpeggios, Vibrato und Hüllkurven exakt im **50-Hz-PAL-Takt** (`20 ms`) laufen, koppeln wir die CPU vom ungenauen CIA-Standard-Timer-IRQ des Betriebssystems ab und binden unseren Treiber an eine feste Rasterzeile des VIC-II (und messen die verbrauchte Zeit klassisch per Rahmenfarbe `$D020`):

```asm
; === SCHRITT 2: Stabiler 50-Hz-VIC-II-Raster-IRQ ===
init_irq:
        SEI             ; Interrupts sperren
        LDA #$7F
        STA $DC0D       ; CIA-1-IRQs abschalten
        STA $DD0D       ; CIA-2-NMIs abschalten
        LDA $DC0D       ; Evtl. anstehende CIA-Flags sauber quittieren
        LDA $DD0D

        LDA #$35        ; BASIC & KERNAL ausblenden, I/O ($D000-$DFFF) aktiv lassen
        STA $01

        LDA #$32        ; Rasterzeile 50 ($32) als Taktgeber wählen
        STA $D012
        LDA $D011
        AND #$7F        ; Bit 8 des Rastervergleichs löschen (< 256)
        STA $D011

        LDA #$01
        STA $D01A       ; VIC-II Raster-Interrupt aktivieren
        ASL $D019       ; Evtl. anstehenden VIC-IRQ quittieren (RMW Dummy-Write!)

        LDA #<irq_play  ; Hardware-IRQ-Vektor ($FFFE/$FFFF) setzen
        STA $FFFE
        LDA #>irq_play
        STA $FFFF
        CLI             ; Interrupts freigeben
        RTS

irq_play:
        PHA             ; CPU-Register A, X, Y retten
        TXA
        PHA
        TYA
        PHA

        INC $D020       ; [Messbalken START] Rahmenfarbe umschalten
        JSR sid_player  ; Musiktreiber aufrufen (Ziel: <= 10-15 Rasterzeilen!)
        DEC $D020       ; [Messbalken ENDE]

        ASL $D019       ; VIC-II Raster-IRQ quittieren
        PLA
        TAY
        PLA
        TAX
        PLA
        RTI
```

### Schritt 3: Vier klassische Demoscene-Muster im Treiber

In der Praxis arbeitet `sid_player` vier bewährte Muster ab, die den unverwechselbaren C64-Sound formen:

1. **ADSR Hard Restart (`HR` — Gegen den 33-ms-ADSR-Bug):**
   Ein bis zwei Frames *vor* dem Notenanschlag nimmt der Treiber das Gate weg und erzwingt schnellste Entladung, damit der 15-Bit-Zähler beim nächsten Anschlag sauber auf Null steht:
   ```asm
   ; Frame T-2 vor neuer Note: Hard Restart auf Stimme 1
        LDA #$40        ; Gate = 0 (Wellenform bleibt stehen, kein Gate-Bit!)
        STA $D404
        LDA #$00        ; Attack=0, Decay=0
        STA $D405
        LDA #$00        ; Sustain=0, Release=0 (sofortige Entladung)
        STA $D406
   ; Frame T: Danach reguläre ADSR-Werte laden und Gate = 1 setzen!
   ```
2. **Wavetable-Multiplexing (Kick/Snare + Bass auf derselben Spur):**
   Eine kleine Pro-Voice-Zustandsmaschine schaltet Frame 0 auf Rauschen (`$81`, feste hohe Note `$D8` für den Klick), Frame 1 auf Puls (`$41`, gespielte Bassnote) und bewegt ab Frame 2 die Pulsbreite.
3. **12-Bit-Pulsbreiten-Modulation (PWM) & Filter-Sweep:**
   ```asm
   ; Langsamer PWM-LFO + Cutoff-Sweep (pro 50-Hz-Frame)
        CLC
        LDA pw_lo
        ADC #$30        ; Pulsbreite pro Frame um +$030 verschieben
        STA pw_lo
        STA $D402
        LDA pw_hi
        ADC #$00
        AND #$0F        ; Auf 12 Bit ($000..$FFF) begrenzen
        STA pw_hi
        STA $D403

        LDA filt_hi     ; Filter-Cutoff langsam nach oben ziehen
        CLC
        ADC #$02
        STA filt_hi
        STA $D416
   ```
4. **`$D418`-Digidrum-Prinzip (4-Bit-PCM über Timer/NMI):**
   Wenn ein schneller CIA-Timer (`~4–8 kHz`) ein gepacktes Sample-Byte liest, schiebt er zuerst das obere Nibble viermal nach rechts (`LSR A` × 4) bzw. maskiert das untere (`AND #$0F`), kombiniert es per `ORA filt_mode` mit den oberen Filter-Bits (`$D418` Bits `4..7`, damit die Filter-Auswahl der anderen Stimmen erhalten bleibt!) und schreibt es in `$D418` — erst auf dem vierten und letzten Takt des `STA $D418`-Befehls zuckt der Gleichspannungsversatz im 6581 hörbar durch!

---

## 15. MOS 8364 Paula — Architektur, DIP-48-Schnittstellen & Agnus-Verbund

### Interne Komponenten und Signalfluss

Im Gegensatz zum SID besitzt Paula keinerlei digitale Tongeneratoren oder Hüllkurven-Logik. Ihre Kernaufgabe ist die hochgradig effiziente, vom Prozessor entkoppelte Auslieferung von **vier PCM-Sample-Kanälen per Direct Memory Access (DMA)** [[26]](#quellen) [[37]](#quellen):

```text
          +-----------------------------------------------------------------------+
          |                         MOS 8364 PAULA                                |
          |                                                                       |
 Chip-RAM |  4x DMA-Kanäle (L-R-R-L):                                             |
 (via     |  +-------------+   +----------------+   +--------------------------+  |
  Fat     |  | AUD0..3 DAT |   | 16-Bit Period  |   | 8-Bit Signed x 6-Bit PWM |  |
  Agnus   |->| 16-Bit Word |-->| Down-Counter   |-->| Volume (0..64) MDAC      |  |
  DMAL)   |  | Hi/Lo Demux |   | (CCK 3.55 MHz) |   | [14-Bit Math / ADKCON]   |  |
          |  +-------------+   +----------------+   +------------+-------------+  |
          |         ^                                            |                |
          |         | (AM/FM: Ch n -> Ch n+1 via ADKCON)         |                |
          |         +--------------------------------------------+                |
          |                                                      |                |
          |    Kanal 0 + Kanal 3 (Links)  -----------------------+---> Pin 31 AUDA|
          |    Kanal 1 + Kanal 2 (Rechts) -----------------------+---> Pin 30 AUDB|
          +------------------------------------------------------+----------------+
                                                                 |
                                                                 v
                     [A500 Board: ~4,42 kHz RC + ~3,09 kHz CIA-A LED-Butterworth]
```

#### 1. Vier 16-Bit-Wort-Kanäle & L-R-R-L-Stereotrennung

Jeder der vier Audiokanäle (`AUD0` bis `AUD3`) arbeitet nach demselben Muster [[26]](#quellen) [[37]](#quellen):
* Die Samples liegen im **Chip-RAM** als vorzeichenbehaftete 8-Bit-Zahlen im Zweierkomplement (**`-128` bis `+127`**).
* Über den gemeinsamen **Agnus-DMA-Bus** holt Paula immer **16-Bit-Wörter (2 Samples auf einmal)** in den internen Datenpuffer `AUDxDAT`: Zuerst geht das höherwertige **High-Byte** (gerade Adresse) an den Wandler, nach Ablauf der Periodenzeit folgt das **Low-Byte** (ungerade Adresse), während Agnus im Hintergrund bereits das nächste Wort nachliefert.
* Eine klassische Stereo-Mischstufe existiert nicht: **Kanal `0` und `3`** sind physisch auf **`AUDA` (Links, Pin 31)** verdrahtet, **Kanal `1` und `2`** auf **`AUDB` (Rechts, Pin 30)** — auf echten Amiga-Platinen nur durch ein geringes Übersprechen (~3–4 %) leicht miteinander verbunden.

#### 2. Periodenzähler, 6-Bit-PWM-Lautstärke & der 14-Bit-Trick

Jeder Kanal zählt seinen 16-Bit-Periodenwert (`AUDxPER`) mit dem System-Farbtakt **`CCK`** herunter (**`3.546.895 Hz`** bei PAL, `3.579.545 Hz` bei NTSC). Fällt der Zähler auf null, gibt der DAC das nächste Byte aus — per **Zero-Order Hold (ZOH)** bleibt diese Spannung treppenförmig stehen, bis die nächste Periodendauer verstrichen ist. Da Agnus pro horizontaler PAL-Videorasterzeile (`15,625 kHz`) pro Audiokanal genau einen `16-Bit`-Wortzugriff (2 Samples) zulässt, liegt die kleinste sichere Periode im PAL-TV-Modus bei **`123–124`** (maximal **`~28,87 kHz`** Abtastrate; erst ECS/AGA-VGA-Modi verdoppeln die Zeilenfrequenz auf rund `57 kHz`). Auf echter Hardware führt `AUDxPER = 0` zu einer maximalen Pause von `65.536` Takten [[26]](#quellen).

Die Kanallautstärke (`AUDxVOL`, `0` bis `64`) steuert keinen variablen analogen Widerstand, sondern eine **6-Bit-Pulsweitenmodulation (`PWM`)**: Bei Wert `64` ist das 8-Bit-Sample über alle `64` Teilzyklen hinweg zu 100 % durchgeschaltet; bei Wert `32` nur für die Hälfte jedes Fensters. Weil diese `8-Bit`-Sampleamplitude mit einer `6-Bit`-Lautstärke multipliziert wird, entsteht mathematisch ein **14-Bit-Multiplying-DAC**. In den neunziger Jahren nutzten Software-Mixer wie *Symphonie* oder *AHI* genau diesen Aufbau für den legendären **14-Bit-Audio-Trick**: Man paarte zwei Kanäle derselben Stereoseite (`Ch 0` mit Lautstärke `64` für die oberen 8 Bit, `Ch 3` mit Lautstärke `1` für die unteren 6 Bit = `1/64` Pegel) und erhielt so ohne Zusatzhardware echte 14-Bit-CD-ähnliche Dynamik!

#### 3. Vergessene Hardware-Synthese (`ADKCON` `$DFF09E`)

Im Audio/Disk-Steuerregister `ADKCON` schlummert eine fast vergessene Fähigkeit von Paula [[37]](#quellen): Über die Bits `0–7` lässt sich jeder Kanal so schalten, dass seine gelesenen `AUDxDAT`-Wörter gar nicht als Ton ausgegeben werden, sondern direkt **Lautstärke (`USEnVn+1`, AM)** oder **Periode (`USEnPn+1`, FM)** des Nachbarkanals (`0 -> 1 -> 2 -> 3`) in Echtzeit modulieren! Kommerzielle Tracker verzichteten meist darauf, weil dabei ein Audiokanal als Modulator verloren ging — für Spezialeffekte und FM-Experimente ist diese Hardware-Kette jedoch direkt im Silizium verdrahtet.

---

### Schnittstellen, DIP-48-Pinout & Systemverbund

Anders als der SID kann Paula **nicht allein am CPU-Bus existieren**. Sie besitzt weder einen `/CS`-Chip-Select-Pin noch eine eigene `R/W`-Leitung! Stattdessen bildet sie mit **Fat Agnus** (DMA-Controller, Blitter, Copper) und **Denise** (Videodaten) ein eng verzahntes Custom-Chip-Trio im `DIP-48`-Gehäuse [[26]](#quellen):

```text
                      +------\/------+
       D8  (Datenbus) |  1        48 |  D9  (Datenbus)
       D7             |  2        47 |  D10
       D6             |  3        46 |  D11
       D5             |  4        45 |  D12
       D4             |  5        44 |  D13
       D3             |  6        43 |  D14
       D2             |  7        42 |  D15
      VSS  (GND)      |  8        41 |  RXD  (Serial UART In)
       D1             |  9        40 |  TXD  (Serial UART Out)
       D0             | 10        39 |  DKWE (Floppy Write Enable)
     /RES  (Reset)    | 11   MOS  38 |  /DKWD (Floppy Write Data)
     DMAL  (-> Agnus) | 12  8364  37 |  /DKRD (Floppy Read Data)
    /IPL0  (IRQ CPU)  | 13  PAULA 36 |  POT1Y (Port 2 Poti Y)
    /IPL1  (IRQ CPU)  | 14        35 |  POT1X (Port 2 Poti X)
    /IPL2  (IRQ CPU)  | 15        34 |  VSSANA (Analog-Masse)
    /INT2  (IRQ In)   | 16        33 |  POT0Y (Port 1 Poti Y)
    /INT3  (IRQ In)   | 17        32 |  POT0X (Port 1 Poti X)
    /INT6  (IRQ In)   | 18        31 |  AUDA  (Audio LINKS)
     RGA8  (Reg-Bus)  | 19        30 |  AUDB  (Audio RECHTS)
     RGA7             | 20        29 |  CCKQ  (Color Clock Quadrature)
     RGA6             | 21        28 |  CCK   (3,546895 MHz PAL)
     RGA5             | 22        27 |  VCC   (+5V Versorgung)
     RGA4             | 23        26 |  RGA1  (Reg-Bus)
     RGA3             | 24        25 |  RGA2  (Reg-Bus)
                      +--------------+
```

* **`RGA8–RGA1` (Pins 19–26) & `D0–D15`:** Die 68000-CPU oder der Copper legen Zieladressen im Bereich `$DFF000–$DFF1FE` an; **Agnus** decodiert diese Zugriffe und gibt sie über den 8-Bit-Registeradressbus `RGA[8:1]` an Paula und Denise weiter. Wenn Paula als Bus-Empfänger dran ist, liest oder beschreibt sie den 16-Bit-Datenbus `D0–D15`.
* **`DMAL` (Pin 12) & `CCK`/`CCKQ` (Pins 28–29):** Sobald einer der vier Audiokanäle sein aktuelles 16-Bit-Wort abgespielt hat (oder das Diskettenlaufwerk Daten braucht), meldet Paula dies über ein zeitgemultiplextes serielles Signal auf **`DMAL`** direkt an **Fat Agnus**. Agnus reserviert daraufhin die nächsten Chip-RAM-Slots am Bus, liest die Sample-Wörter und schiebt sie über `D0–D15` unter `RGA`-Adresse `AUDxDAT` zurück in Paulas Puffer!
* **Interrupt-Zentrale & Nebenjobs:** Paula bündelt sämtliche System-Interrupts (`INT2/3/6`, eigene Audio-Block-Ende-IRQs Level 4) und legt das 3-Bit-Prioritätssignal **`IPL0*–IPL2*`** (Pins `13–15`) an den Motorola `68000`. Außerdem steuert sie im selben Silizium die komplette **Floppy-Disk-Logik (`DKRD/DKWD/DKWE`)**, die serielle Schnittstelle (**UART `TXD/RXD`**) und vier analoge Potentiometer-Eingänge (`POT0X/Y, POT1X/Y`).
* **Externe Filterstufe (`AUDA`/`AUDB` & `CIA-A` `$BFE001`):** Hinter `AUDA` (Links, Pin 31) und `AUDB` (Rechts, Pin 30) liegt auf dem A500-Mainboard ein fest verdrahteter **`6-dB/Okt`-RC-Tiefpass (~`4,421 kHz`)**, gefolgt von einem schaltbaren **`12-dB/Okt`-Butterworth-Tiefpass (~`3,09 kHz`)**. Gesteuert wird letzterer über Bit 1 von `CIA-A` Port A (**`$BFE001`**, `/LED`, aktiv-low: `0` = Power-LED hell / Filter **AN**, `1` = Power-LED gedimmt / Filter **AUS**) [[27]](#quellen).

---

### Registerkarte (`$DFF096–$DFF0DF` & Bit-15 `SET/CLR`)

Alle Steuerregister im Amiga-Chipsatz nutzen den genialen **Bit-15-`SET/CLR`-Mechanismus** [[26]](#quellen) [[37]](#quellen):
* Schreibt man ein 16-Bit-Wort mit **Bit 15 = `1`** (`$8000 | mask`), werden **ausschließlich** jene Bits auf `1` gesetzt, die in `mask` gesetzt sind — alle anderen Bits bleiben unberührt!
* Schreibt man mit **Bit 15 = `0`** (`mask`), werden **ausschließlich** jene Bits auf `0` gelöscht, die in `mask` auf `1` stehen.
Damit vermeidet man jede *Read-Modify-Write*-Wettlaufsituation zwischen Hauptprogramm und Interrupts!

| Adresse (Write) | Kürzel | Bits / Aufbau | Funktion |
|---|---|---|---|
| **`$DFF096`** | `DMACON` | **15:** `SET/CLR` · **9:** `DMAEN` (Master) · **3–0:** `AUD3EN..AUD0EN` | Aktiviert/Deaktiviert Master-DMA und Audio-DMA-Kanäle `0–3` (Read: `$DFF002`) |
| **`$DFF09A`** | `INTENA` | **15:** `SET/CLR` · **14:** `INTEN` · **10–7:** `AUD3..AUD0` | Erlaubt/Sperrt Interrupts; Bits `7–10` = Audio-Kanal-Block-Ende (Read: `$DFF01C`) |
| **`$DFF09C`** | `INTREQ` | **15:** `SET/CLR` · **10–7:** `AUD3..AUD0` (Level 4 IRQ) | Interrupt-Anfrage/Quittung; Audio-IRQ feuert bei DMA-Start / Nachladen (Read: `$DFF01E`) |
| **`$DFF09E`** | `ADKCON` | **15:** `SET/CLR` · **7–4:** `USE3P–0P` (FM) · **3–0:** `USE3V–0V` (AM) | Audio-Modulation (`Ch n -> n+1`), Disk-Precomp & UART-Break (Read: `$DFF010`) |
| **`$DFF0A0`** (`+0x10` je Ch) | `AUDxLCH` | Bits `2–0` (OCS 18-Bit) / `4–0` (ECS/AGA 20/21-Bit) | High-Word der Chip-RAM-Startadresse (`x = 0..3`: `$A0, $B0, $C0, $D0`) |
| **`$DFF0A2`** (`+0x10` je Ch) | `AUDxLCL` | Bits `15–1` (Bit `0` ignoriert -> **gerade Wortadresse!**) | Low-Word der Chip-RAM-Startadresse |
| **`$DFF0A4`** (`+0x10` je Ch) | `AUDxLEN` | 16-Bit Anzahl **Wörter** (`Bytes / 2`; `0` = `65.536` Words) | Länge des Sample-Puffers in 16-Bit-Wörtern |
| **`$DFF0A6`** (`+0x10` je Ch) | `AUDxPER` | 16-Bit Periodenzähler (PAL: `3.546.895 / Hz`, min. `~123`) | Dauer pro einzelnem 8-Bit-Sample in `CCK`-Takten |
| **`$DFF0A8`** (`+0x10` je Ch) | `AUDxVOL` | Bits `6–0`: Wert **`0` bis `64`** (`$40` = 100 %) | 6-Bit-PWM-Kanallautstärke |
| **`$DFF0AA`** (`+0x10` je Ch) | `AUDxDAT` | 16-Bit Audio-Datenwort (2 × 8-Bit Signed Samples) | DMA-Wortpuffer; im CPU-Polling-Modus auch direkt beschreibbar |
| **`$BFE001`** *(CIA-A)* | `CIAA PRA` | Bit 1 (`/LED`, aktiv-low: `0` = hell / Filter AN) | Schaltet Power-LED & das `3,09-kHz`-Butterworth-Filter um |

---

## 16. Paula-Programmierung in der Praxis (68000-Assembler)

Auf dem Amiga verschiebt sich die Perspektive vom Register-Steuern einer Stimme zum **Speicher-Management für DMA**. Wer diese vier Regeln verletzt, erntet Stille, Knackser oder Guru-Meditationen.

### Schritt 1: Das Gesetz des Chip-RAMs & die Wort-Längenfalle

1. **Chip-RAM-Pflicht:** Paula (über Fat Agnus) sieht *ausschließlich* das **Chip-RAM** (die ersten `512 KB` bis `2 MB`). Liegen Samples versehentlich im *Fast-RAM*, liest Agnus fremde Speicherinhalte oder Stille. Im Assembler erzwingt man das über `SECTION audio,DATA_C`.
2. **Gerade Adressen & Wort-Längen:** `AUDxLC` ignoriert Bit 0 (muss gerade sein), und **`AUDxLEN` zählt 16-Bit-Wörter — nicht Bytes!** Ein `32`-Byte-Sample bekommt also `LEN = 16`.
3. **Vorzeichenbehaftete Samples (`-128..+127`):** Ein Amiga-Sample schwingt um `0` (`dc.b 0, 49, 90, ... -49`), nicht um `128`.
4. **Abtastrate berechnen (PAL):**
   $$\text{AUDxPER} = \operatorname{round}\!\left(\frac{3.546.895}{\text{Sample-Rate (Hz)}}\right)$$
   Für eine `32`-Byte-Sinusschwingung, die bei `440 Hz` erklingen soll, brauchen wir `32 × 440 = 14.080 Samples/s` — das ergibt `AUDxPER = round(3546895 / 14080) = 252` (`439,8 Hz`).

### Schritt 2: Eine Wellenform oder einen Sample-Loop abspielen

Im Amiga-Assembler lädt man die Basisadresse `$DFF000` traditionell in Adressregister `a6`, um alle Custom-Register mit schnellen 16-Bit-Offsets (`$A0(a6)` usw.) zu beschreiben:

```asm
; === SCHRITT 2: Endlos-Wellenform auf Kanal 0 (Links) starten ===
        lea     $dff000,a6          ; Custom-Chip-Basisadresse

        move.w  #$0001,$96(a6)      ; DMACON: Audio-Kanal 0 DMA AUS (Bit 15 = 0)
        bsr.s   wait_dma_lines      ; Sicherheits-Wartezeit (~7 Rasterzeilen)

        move.l  #sine_wave,$a0(a6)  ; AUD0LC  ($DFF0A0): 32-Bit Chip-RAM-Zeiger
        move.w  #16,$a4(a6)         ; AUD0LEN ($DFF0A4): 32 Bytes = 16 Words!
        move.w  #252,$a6(a6)        ; AUD0PER ($DFF0A6): ~14.075 Hz / ~440 Hz Ton
        move.w  #64,$a8(a6)         ; AUD0VOL ($DFF0A8): Maximale Lautstärke (64)

        move.w  #$8201,$96(a6)      ; DMACON: Bit 15 SET + Bit 9 DMAEN + Bit 0 AUD0EN
        rts

        SECTION audio,DATA_C        ; Zwingend Chip-RAM!
        EVEN                        ; Auf gerade Wortadresse ausrichten
sine_wave:                          ; 32 Bytes 8-Bit Signed Sinus
        dc.b    0,25,49,71,90,106,118,125,127,125,118,106,90,71,49,25
        dc.b    0,-25,-49,-71,-90,-106,-118,-125,-127,-125,-118,-106,-90,-71,-49,-25
```

### Schritt 3: Die goldenen DMA-Timing-Fallen & der One-Shot-Silent-Loop-Trick

Warum braucht `start_loop` oben die Warteschleife `wait_dma_lines`? Weil Agnus/Paula **Registeränderungen nicht sofort in derselben Mikrosekunde übernehmen**:

1. **Abschalt- und Reload-Verzögerung (~2 Sample-Perioden / ~7 PAL-Rasterzeilen):** Wenn ein Kanal zuvor lief, reagiert Paula auf `DMACON`-Off erst beim nächsten fälligen Perioden-Ende bzw. Raster-Slot. Überschreibt man `AUDxLC` zu früh und reaktiviert sofort DMA, liest Paula noch alte Pointer oder verschluckt das erste Wort. Eine kurze Wartezeit über das vertikale Rasterposition-Register `VHPOSR` (`$DFF006` High-Byte) von rund `7–8` Rasterzeilen (eine PAL-Zeile dauert `227` Paula-Takte ≈ `64 µs`) lässt der DMA-Maschine sicher Zeit zum Einrasten.
2. **Der berühmte One-Shot-Silent-Loop-Trick (Trommelschlag ohne Interrupt!):**
   Da Paula nach Ablauf von `AUDxLEN` **immer** automatisch von `AUDxLC`/`AUDxLEN` neu lädt und endlos weiterläuft, würde ein einzelner Trommelschlag sich endlos wiederholen. Die elegante Hardware-Lösung nutzt die **Latch-Semantik** von `AUDxLC` / `AUDxLEN` aus: Sobald Agnus den Start des Samples in die internen Arbeitszähler geladen hat, schreibt die CPU sofort ein **`1`-Word-Nullsample (`silent_word`)** in `AUD0LC`/`AUD0LEN`. Wenn die Trommel am Ende angekommen ist (`curLen == 0`), springt Agnus automatisch auf die endlose Stille!

```asm
; === SCHRITT 3: One-Shot-Drum auf Kanal 0 + Raster-Wait ===
play_oneshot_drum:
        lea     $dff000,a6
        move.w  #$0001,$96(a6)      ; Kanal-0-DMA stoppen
        bsr.s   wait_dma_lines      ; Warten bis alter DMA-Slot sicher ruht

        move.l  #kick_sample,$a0(a6); AUD0LC  = Drum-Sample im Chip-RAM
        move.w  #1024,$a4(a6)       ; AUD0LEN = 2048 Bytes = 1024 Words
        move.w  #300,$a6(a6)        ; AUD0PER = 300 (~11,8 kHz)
        move.w  #64,$a8(a6)         ; AUD0VOL = 64

        move.w  #$8201,$96(a6)      ; Kanal-0-DMA einschalten!
        bsr.s   wait_dma_lines      ; Warten bis Agnus LC/LEN gelatcht & Word 0 geholt hat

        move.l  #silent_word,$a0(a6); Latch für das ENDE vorbereiten:
        move.w  #1,$a4(a6)          ; Danach 1 Wort Stille ($0000) endlos loopen!
        rts

; Wartet 7 PAL-Rasterzeilen (~448 us) über $DFF006 (VHPOSR High-Byte)
wait_dma_lines:
        moveq   #6,d0               ; 7 Zeilenwechsel abwarten
.wait_line:
        move.b  6(a6),d1            ; Aktuelle vertikale Zeilennummer (VHPOSR)
.same_line:
        cmp.b   6(a6),d1
        beq.s   .same_line          ; Warten bis nächste Rasterzeile beginnt
        dbf     d0,.wait_line
        rts

        SECTION audio,DATA_C
        EVEN
silent_word:
        dc.w    0                   ; 2 Null-Bytes für lautlosen Loop-Anker
```

### Schritt 4: Das A500-LED-Filter umschalten (`CIA-A $BFE001`)

Schließlich besitzt jeder Amiga-Programmierer den berüchtigten „Höhen-Schalter“ direkt an der Gehäusefront:

```asm
; === SCHRITT 4: A500 3,09-kHz-LED-Filter steuern (ProTracker E00 / E01) ===
        bset    #1,$bfe001          ; LED GEDIMMT -> 3,09-kHz-Filter AUS (E01: kristallklar!)
        bclr    #1,$bfe001          ; LED HELL    -> 3,09-kHz-Filter AN  (E00: warm/weich)
```

---

## 17. Yamaha YM2149F — Architektur, DIP-40-Schnittstellen & die Atari-ST-Peripherie

### Interne Komponenten und Signalfluss

Auf dem Papier wirkt der Yamaha YM2149F SSG (*Software-Controlled Sound Generator*) wesentlich schlichter als SID oder Paula: kein analoges Filter, kein DMA-Samplebus. Seine Stärke liegt in einer glasklaren, vollständig digitalen Taktkette — plus zwei unerwarteten Eigenheiten, die im Atari ST alles verändern [[29]](#quellen) [[38]](#quellen):

```text
          +-----------------------------------------------------------------------+
          |                    YAMAHA YM2149F SSG (2,0 MHz)                       |
          |                                                                       |
 Pin 22   |  +------------+     +----------------------------------------------+  |
 CLOCK -->|->| :1 / :2    |---->| 3x 12-Bit Rechteck-Tongeneratoren (R0..R5)   |  |
 (2 MHz)  |  | (Pin26/SEL)|--+  +-----------------------+----------------------+  |
          |  +------------+  |                          |                         |
          |                  |  +-----------------------v----------------------+  |
          |                  +->| 17-Bit Rausch-LFSR (R6) -> Aktiv-Low-Mischer |  |
          |                  |  | gate = (tDis | tone) & (nDis | noise) [R7]   |  |
          |                  |  +-----------------------+----------------------+  |
          |                  |                          |                         |
          |                  |  +-------------------+   v                         |
          |                  +->| 5-Bit Hardware-   |-->+---> 3x 5-Bit Log-DAC    |
          |                     | Hüllkurve (HEG)   |         (~1,5 dB/Stufe)     |
          |                     | 32 Stufen R11-R13 |            |    |    |      |
          |                     +-------------------+            v    v    v      |
          |                                                    Pin4 Pin3 Pin38    |
          |  [IOA0..7 (R14) & IOB0..7 (R15) -> Floppy/RS232/Centronics]  A   B   C |
          +--------------------------------------------------------------+----+---+
                                                                         |    |   |
                 Atari-ST-Platine: 3x 1 kOhm Summierung (R43-R45) -------+----+---+
                                   -> 15,9 kHz LP + 25 Hz HP -> Mono-Ausgang
```

#### 1. Drei Rechteck-Tongeneratoren (`R0–R5`) & 17-Bit-Rausch-LFSR (`R6`)

* **12-Bit-Tongeneratoren (`A, B, C`):** Jeder Kanal besitzt einen 12-Bit-Periodenteiler (`1` bis `4095`; `0` wird wie `1` behandelt). Ein interner Vorteiler zählt bei jedem zweiten Halbtakt `8 × TP` Mastertakte herunter und kippt den Ausgang — ein voller Rechteckzyklus dauert somit **`16 × TP`** Zyklen (bei einem `2,0-MHz`-Eingangstakt im Atari ST ergibt sich $f_{\text{Ton}} = \frac{2.000.000}{16 \cdot \max(\text{TP}, 1)}$, also rund `30,5 Hz` bis `125 kHz`). Anders als bipolare `±1`-Synthesizer erzeugt der YM2149F **unipolare Rechteckwellen** zwischen `0` und der positiven DAC-Stufe!
* **17-Bit-Rausch-LFSR (`R6`):** Alle drei Stimmen teilen sich einen einzigen Pseudozufallsgenerator mit 5-Bit-Periode (`1..31`, alle `16 × Period_N` Takte). Bei jedem Schritt schiebt sich das 17-Bit-Register mit Rückkopplung `Bit 0 XOR Bit 3 -> Bit 16` weiter.

#### 2. Der Aktiv-Low-Mischer (`R7`) & die Geburtsstunde der Digidrums

Register `R7` birgt für Einsteiger eine klassische Stolperfalle: Die sechs Mischer-Bits (`0–2` für Ton A/B/C, `3–5` für Rauschen A/B/C) sind **aktiv-low** (`0 = AN`, `1 = AUS`). In boolescher Logik gilt pro Stimme:

$$\text{gate} = (\text{toneDisable} \lor \text{toneOut}) \land (\text{noiseDisable} \lor \text{noiseOut})$$

Aus genau dieser Formel folgt eine verblüffende Konsequenz: Schaltet man in `R7` für einen Kanal **sowohl Ton als auch Rauschen auf `1` (AUS)**, bleibt $\text{gate}$ dauerhaft auf **`1` (HIGH)** geklemmt! Statt zu verstummen, legt der Kanal die jeweils in `R8–R10` eingestellte Lautstärkestufe direkt als **konstante Gleichspannung** an den Ausgang. Genau diesen Zustand nutzen Atari-ST-Programmierer bei **Digidrums**: Sie deaktivieren Ton und Rauschen des Kanals und feuern über MFP-Timer tausende Male pro Sekunde 4-Bit-PCM-Werte ins Lautstärkeregister!

#### 3. 32-Stufen-Hardware-Hüllkurve (`R11–R13`) & 5-Bit-Log-DACs

Hier steckt Yamahas größtes stilles Upgrade gegenüber dem älteren GI AY-3-8910 [[29]](#quellen):
* Ein gemeinsamer **16-Bit-Periodenzähler (`R11/R12`)** taktet die **Hardware-Hüllkurve (`HEG`)** mit **`8 × EP`** Takten je Schritt (`256 × EP` für eine komplette `32`-Stufen-Rampe) — mit **32 feinen Stufen (`5 Bit`)** bei doppelter Schrittfrequenz statt der groben 16 Stufen beim GI-Chip!
* **Register `R13` (untere 4 Bits `0..15`)** wählt **10 eindeutige Hüllkurvenformen**:

| `R13` | Symbol | Hüllkurvenverlauf (32 Stufen pro Rampe) |
|---:|:---:|---|
| `0–3`, `9` | `\___` | Einmal fallend (`31 → 0`), dann dauerhaft auf `0` |
| `4–7`, `15` | `/___` | Einmal steigend (`0 → 31`), dann schlagartig auf `0` |
| `8` | `\\\\` | Endlos wiederholter fallender Sägezahn |
| `10` | `\/\/` | Endloses Dreieck (fallend, steigend, fallend …) |
| `11` | `\‾‾‾` | Einmal fallend (`31 → 0`), dann Sprung auf Maximum `31` |
| `12` | `////` | Endlos wiederholter steigender Sägezahn |
| `13` | `/‾‾‾` | Einmal steigend (`0 → 31`), dann dauerhaft auf `31` |
| `14` | `/\/\` | Endloses Dreieck (steigend, fallend, steigend …) |

* **Drei 5-Bit-Logarithmus-DACs:** Steuert ein Kanal feste Lautstärke (`R8–R10` Bit 4 = `0`), werden seine 4 Bits `0..15` auf jede zweite Stufe der 5-Bit-Kurve abgebildet (`0` ist stumm; sonst `2 × V4 + 1` in `YM2149Core`). Erst wenn Bit 4 (`$10`) gesetzt ist, fahren die Stufen mit voller **32-Stufen-Auflösung** durch die logarithmische Kennlinie (rund `-1,5 dB` pro 5-Bit-Stufe bzw. `-3 dB` pro 4-Bit-Stufe).

---

### Schnittstellen, DIP-40-Pinout & die Atari-ST-Peripherie

Im 40-poligen DIP-Gehäuse zeigt der YM2149F seine Wurzeln aus General Instruments CP1610-Prozessorwelt — kombiniert mit zwei im Atari ST hochkritischen I/O-Ports [[38]](#quellen) [[39]](#quellen):

```text
                      +------\/------+
       VSS  (GND)     |  1        40 |  VCC  (+5V Versorgung)
       N.C.           |  2        39 |  TEST1 (nicht beschalten)
  ANALOG B  (Kanal B) |  3        38 |  ANALOG C (Kanal C)
  ANALOG A  (Kanal A) |  4        37 |  DA0  (Multiplexed Bus)
       N.C.           |  5        36 |  DA1
      IOB7  (Centr.7) |  6        35 |  DA2
      IOB6  (Centr.6) |  7        34 |  DA3
      IOB5  (Centr.5) |  8        33 |  DA4
      IOB4  (Centr.4) |  9   YM   32 |  DA5
      IOB3  (Centr.3) | 10  2149F 31 |  DA6
      IOB2  (Centr.2) | 11   SSG  30 |  DA7
      IOB1  (Centr.1) | 12        29 |  BC1  (Bus Control 1)
      IOB0  (Centr.0) | 13        28 |  BC2  (Bus Control 2 = +5V)
      IOA7  (Reserv.) | 14        27 |  BDIR (Bus Direction)
      IOA6  (GPO/Mon) | 15        26 |  /SEL (Clock :1 / :2)
      IOA5  (/STROBE) | 16        25 |  A8   (Chip-Select Hi)
      IOA4  (RS232DTR)| 17        24 |  /A9  (Chip-Select Lo)
      IOA3  (RS232RTS)| 18        23 |  /RESET
      IOA2  (Floppy1) | 19        22 |  CLOCK (2,0 MHz im ST)
      IOA1  (Floppy0) | 20        21 |  IOA0  (Floppy Side 0/1)
                      +--------------+
```

* **Das 3-Leitungs-Busprotokoll (`DA0–7`, `BDIR`, `BC1`, `BC2`):** Weil Daten und Registeradressen über dieselben acht Pins `DA0–DA7` laufen, steuert der Atari ST über die Logik `BDIR`, `BC1` und `BC2` (im ST fest auf `+5V` gelegt) vier Buszustände [[38]](#quellen):

| `BDIR` | `BC2` | `BC1` | Modus | Funktion |
|:---:|:---:|:---:|---|---|
| `0` | `1` | `0` | **Inactive** | Bus hochohmig (Ruhezustand) |
| `0` | `1` | `1` | **Read from PSG** | Liest Daten aus aktuell gewähltem Register auf `DA0–DA7` |
| `1` | `1` | `0` | **Write to PSG** | Schreibt `DA0–DA7` in aktuell gewähltes Register |
| `1` | `1` | `1` | **Latch Address** | Übernimmt `DA0–DA7` (`0..15`) als neue Register-Adresse |

* **Taktung (`CLOCK` Pin 22 & `/SEL` Pin 26) & Analog-Summierung:** Im Atari ST liegt an Pin `22` ein **`2,0-MHz`**-Takt, während `/SEL` (Pin `26`) auf High (`+5V`) liegt (bei Low-Pegel halbiert `/SEL` den Eingangstakt intern auf 1 MHz für 4-MHz-Boards). Die drei getrennten Analog-Ausgänge (`ANALOG A` Pin 4, `ANALOG B` Pin 3, `ANALOG C` Pin 38) werden auf der ST-Platine über drei **`1-kΩ`-Widerstände (`R43–R45`)** passiv zu einem Mono-Signal summiert und tiefpassgefiltert.
* **Die versteckte Atari-ST-Schnittstelle (`IOA0–7` / `IOB0–7`) — Die Floppy-Falle!**
  Während **Port B (`R15`, `IOB0–7`)** die acht parallelen Centronics-Druckerdatenleitungen (`D0–D7`) treibt, hängen an **Port A (`R14`, `IOA0–7`)** lebenswichtige Systemsignale [[39]](#quellen):

  | Bit in `R14` | Signal | Aufgabe im Atari ST |
  |:---:|---|---|
  | `0` | `SIDE0` | Diskettenseite (`0` = Seite 0, `1` = Seite 1) |
  | `1` | `DRV0` | Floppy-Laufwerk A aktivieren (`aktiv-low`) |
  | `2` | `DRV1` | Floppy-Laufwerk B aktivieren (`aktiv-low`) |
  | `3` | `RTS` | Serielle RS-232-Flusskontrolle (`Request To Send`) |
  | `4` | `DTR` | Serielle RS-232-Bereitschaft (`Data Terminal Ready`) |
  | `5` | `/STROBE` | Centronics-Drucker-Strobe-Impuls |
  | `6` | `GPO` | Freier Ausgang / Monitor-Steuerleitung |
  | `7` | *(Reserviert)* | Systemintern (z. B. DSP-/Erweiterungsleitung je nach Modell) |

  **Warum das lebenswichtig ist:** Damit Port A und Port B auf den Bus schreiben können, müssen **Bits `6` und `7` im Mixer-Register `R7` auf `1` (Output!) stehen**. Überschreibt ein Musiktreiber `R7` blind mit `move.b #$3E,d0` (Bits `6–7` = `0` = Input!), fallen die Ausgangstreiber ab — sofort bricht der Floppy-Zugriff ab oder die Laufwerks-LEDs spielen verrückt!
* **Der unverzichtbare Partner: MFP MC68901 (`$FFFA00`):** Der Multifunktionsbaustein des Atari ST besitzt vier mit `2.457.600 Hz` gespeiste Timer (`A, B, C, D`) samt sieben Vorteiler-Stufen (`/4, /10, /16, /50, /64, /100, /200`). Darüber laufen nicht nur schnelle `200-Hz`-Musiktreiber (*Future Wars*), sondern auch **Digidrums**, **SID-Voice**, **Sinus-SID** und **Sync-Buzzer**.

---

### Registerkarte (`R0–R15`, `$FFFF8800/$FFFF8802` & YM5/YM6)

Im Speicher des Atari ST liegt der YM2149F auf geraden Byte-Adressen (`D8–D15`):
* **`$FFFF8800`** (`R/W`): **Register-Auswahl** beim Schreiben (`0..15`), bzw. **Register-Auslesen** beim Lesen.
* **`$FFFF8802`** (`W`): **Daten-Schreiben** in das zuvor gewählte Register (gespiegelt alle 4 Bytes auf `$FFFF8804/$FFFF8806` usw.; saubere 32-Bit-Adressen `$FFFF88xx` vermeiden Bus-Errors auf 68030-Atari-TT/Falcon!).

| Reg | Kürzel | Bits | Funktion |
|:---:|---|---|---|
| `R0 / R1` | `TONE A LO/HI` | `R0[7:0]`, `R1[3:0]` | 12-Bit-Tonperiode Kanal A *(YM5/YM6: `R1[7:4]` = Effekt-Slot 0 Typ & Stimme)* |
| `R2 / R3` | `TONE B LO/HI` | `R2[7:0]`, `R3[3:0]` | 12-Bit-Tonperiode Kanal B *(YM5/YM6: `R3[7:4]` = Effekt-Slot 1 Typ & Stimme)* |
| `R4 / R5` | `TONE C LO/HI` | `R4[7:0]`, `R5[3:0]` | 12-Bit-Tonperiode Kanal C |
| `R6` | `NOISE PER` | `Bits 4..0` (`1..31`) | 5-Bit-Rauschperiode *(YM5/YM6: `R6[7:5]` = MFP-Vorteiler Slot 0)* |
| `R7` | `MIXER` | `7:IOB` `6:IOA` `5..3:NC..NA` `2..0:TC..TA` | **Bits 0–5 aktiv-low (`0=AN`)!** · **Bits 6–7 immer `1` (Output!) halten** |
| `R8` | `VOL A` | `Bit 4: HEG`, `Bits 3..0: Pegel` | Kanal-A-Pegel (`0–15` oder `16`=HEG) *(YM5/YM6: `R8[7:5]` = Vorteiler Slot 1)* |
| `R9 / R10` | `VOL B / C` | `Bit 4: HEG`, `Bits 3..0: Pegel` | Kanal-B/C-Pegel (`0–15` oder `16`=HEG) |
| `R11 / R12` | `ENV LO/HI` | 16-Bit `EP` | 16-Bit-Periode der 5-Bit-Hardware-Hüllkurve (`256 × EP` Takte/Rampe) |
| `R13` | `ENV SHAPE` | `Bits 3..0` | Kurvenform `0..15` **& sofortiger Reset!** *(YM-Container: `$FF` = nicht schreiben)* |
| `R14` | `IO PORT A` | `Bits 0..7` | Floppy-Steuerung, RS-232, Strobe *(YM5/YM6: Timer-Count Slot 0)* |
| `R15` | `IO PORT B` | `Bits 0..7` | Centronics-Daten `D0–D7` *(YM5/YM6: Timer-Count Slot 1)* |

---

## 18. YM2149-Programmierung in der Praxis (68000-Assembler & MFP-Tricks)

### Schritt 1: Supervisor-Modus & der legendäre `movep`-Trick

Auf dem Atari ST liegen alle Hardware-Register im geschützten Bereich — ohne Supervisor-Modus löst jeder Zugriff auf `$FFFF8800` sofort zwei oder drei Bomben (*Bus Error*) aus. Danach folgt das legendäre ST-Idiom **`movep`** (*Move Peripheral Data*): Weil die Select- (`$FFFF8800`) und Data-Adresse (`$FFFF8802`) genau `2` Bytes auseinanderliegen und der Bus alle `4` Bytes spiegelt, überträgt **`movep.w`** ein komplettes `(Reg, Wert)`-Paar — und **`movep.l`** sogar **zwei komplette Register auf einen Schlag**!

```asm
; === SCHRITT 1: Supervisor-Modus betreten & Register schnell beschreiben ===
        clr.l   -(sp)               ; GEMDOS Super(0): Supervisor-Modus anfordern
        move.w  #$20,-(sp)
        trap    #1
        addq.l  #6,sp
        move.l  d0,old_ssp          ; Alten User-Stack sichern

        lea     $ffff8800.w,a0      ; YM2149-Basis (32-Bit-sicher für ST/STE/TT)
        move.l  #$001c0101,d0       ; R0 = $1C, R1 = $01 -> TP = $011C (284 = 440,1 Hz A-4!)
        movep.l d0,(a0)             ; Schreibt R0->$FF8800/02 UND R1->$FF8804/06 in 1 Befehl!
```

### Schritt 2: Die goldene Regel für Register 7 (`MIXER`) & erster Ton

Bevor wir Kanal A auf den Ausgang schalten, retten wir zwingend die oberen beiden I/O-Bits (`6` und `7`) von `R7`, damit Floppy- und Drucker-Steuerung intakt bleiben:

```asm
; === SCHRITT 2: R7-Floppy-Bits schützen & ersten A-4-Ton ausgeben ===
        lea     $ffff8800.w,a0
        move.b  #7,(a0)             ; Register R7 auswählen
        move.b  (a0),d0             ; Aktuellen R7-Wert auslesen
        andi.b  #$c0,d0             ; NUR Bits 6 & 7 (Port A/B Out!) behalten
        ori.b   #$3e,d0             ; %00_111_110 -> Noise A/B/C AUS, Ton B/C AUS, Ton A AN!
        move.b  #$07,(a0)
        move.b  d0,2(a0)            ; Sicher in R7 ($FFFF8802) schreiben

        move.w  #$080f,d0           ; R8 = $0F -> Kanal A maximale feste Lautstärke (15)
        movep.w d0,(a0)             ; Select R8 + Write $0F in einem Rutsch!
```

### Schritt 3: Hardware-Hüllkurven ohne die `R13`-Falle

Soll statt konstanter Lautstärke die 32-stufige Hardware-Hüllkurve übernehmen, setzt man Bit 4 von `R8` (`$10`) und lädt die 16-Bit-Periode in `R11/R12`. Dabei gilt eine eiserne Regel: **Schreibe `R13` ausschließlich dann, wenn die Hüllkurve wirklich neu gestartet werden soll!** Jeder Schreibzugriff auf `R13` setzt den internen `32`-Schritt-Zähler hart an den Anfang zurück — würde ein 50-Hz-Treiber `R13` in jedem Frame erneut beschreiben, bliebe die Hüllkurve in einer endlosen Neustart-Schleife hängen und würde nie ausklingen. Genau deshalb speichern `.ym`-Container im Frame den Sonderwert `$FF` als Signal: *„`R13` in diesem Tick nicht anfassen!“*

### Schritt 4: Prinzipskizze eines MFP-Timer-A-Interrupts (`$134`) für Digidrums & Sync-Buzzer

Um auf dem Atari ST echte 4-Bit-**Digidrums** (~`8 kHz`) oder einen knarzenden **Sync-Buzzer** abzuspielen, übernimmt **MFP Timer A** (Vektor **`$134`**, Vorteiler `/4` auf `2.457.600 Hz`, Zähler `77` ≈ `7.979 Hz`):

```asm
; === SCHRITT 4: MFP Timer A ($134) für Digidrum / Sync-Buzzer einrichten ===
setup_timer_a:
        move.w  #$2700,sr           ; Alle CPU-Interrupts sperren
        clr.b   $fffffa19.w         ; TACR: Timer A zunächst anhalten
        move.l  #timer_a_isr,$134.w ; Interrupt-Vektor für MFP Timer A ($134) setzen
        bset    #5,$fffffa07.w      ; IERA Bit 5: Timer A aktivieren
        bset    #5,$fffffa13.w      ; IMRA Bit 5: Timer A demaskieren
        move.b  #77,$fffffa1f.w     ; TADR: 2.457.600 / (4 * 77) = ~7.979 Hz
        move.b  #1,$fffffa19.w      ; TACR: Delay-Mode, Vorteiler /4 -> START!
        move.w  #$2300,sr           ; Interrupts wieder freigeben
        rts

; Schnelle Timer-A-Interrupt-Routine (Variante A: Digidrum auf Kanal A)
; Vorab muss in R7 Ton A & Noise A AUS sein (Bit 0=1, Bit 3=1 -> Gate dauerhaft HIGH!)
timer_a_isr:
        movem.l d0/a0-a1,-(sp)
        movea.l digi_ptr(pc),a0     ; Aktuelle Sample-Position (0..15 vorab über Log-DAC-LUT)
        move.b  (a0)+,d0            ; 4-Bit-Lautstärkewert (0..15) holen
        move.l  a0,digi_ptr
        lea     $ffff8800.w,a1
        move.b  #8,(a1)             ; R8 (Vol A) wählen -> direkte DC-Modulation im Log-DAC!
        move.b  d0,2(a1)            ; (Variante Sync-Buzzer: stattdessen #13 & Shape -> R13!)
        subq.l  #1,digi_len
        bne.s   .done
        clr.b   $fffffa19.w         ; Sample zu Ende -> Timer A stoppen
.done:  bclr    #5,$fffffa0f.w      ; ISRA Bit 5: Software-EOI im MFP quittieren
        movem.l (sp)+,d0/a0-a1
        rte
```

Ein entscheidendes Detail aus der Praxis: Da der YM2149-DAC logarithmisch gestuft ist, klingt ein lineares 4-Bit-PCM-Sample ohne Korrektur stark verzerrt. Darum rechnet der Treiber (oder Konverter) die linearen `8`-Bit-Samples vorab über eine nichtlineare **Log-DAC-Lookup-Tabelle** auf die `0..15`-Stufen von `R8–R10` um — genau so klingen *Wings of Death*, *Turrican II* und *Punish Your Machine* auf dem Atari ST druckvoll und präzise.

---

# Vierter Teil: Sterbendes Silizium, Hardware-Retter & die Geburt der Software-Emulation

## 19. „When the SID hits the fan“ — Alternde Hardware & moderne Nachbauten über alle drei Systeme

Während die Musik der achtziger Jahre zeitlos blieb, erwies sich das physische Silizium aus den Fabriken jener Ära als verwundbar. Nicht nur beim C64, sondern über alle drei Säulen der Heimcomputer-Ära hinweg kämpfen Techniker, Musiker und Bewahrer heute gegen Elektromigration, auslaufende Kondensatoren und endliche Restbestände.

### Commodore 64: Hitze, ESD und die Renaissance des MOS 6581/8580

In Werkstätten und Foren der C64-Szene — treffend zusammengefasst unter dem Schlagwort *„When the SID hits the fan“* — gehört der Ausfall des Soundchips zu den häufigsten Todesursachen alter Platinen. [[20]](#quellen) [[21]](#quellen) Dafür gibt es drei physikalische Gründe:

1. **Die thermische Last der 12-Volt-Schiene:** Der MOS 6581 benötigt neben den `+5V` für die Logik satte **`+12V`** für seine analogen Verstärker- und Filterstufen. In dem engen, kaum belüfteten Kunststoffgehäuse des C64 heizt sich der Chip im Dauerbetrieb auf 60 bis über 70 Grad Celsius auf. Über Jahrzehnte beschleunigt diese Hitze die Elektromigration in den feinen Leiterbahnen: Oft fällt zuerst das analoge Filter aus, dann verstummt eine einzelne Stimme, bis schließlich nur noch ein leises Brummen übrig bleibt.
2. **Ungeschützte Eingangs-Pins (ESD):** Die Anschlüsse für die analogen Paddles (`POTX`/`POTY`) und die Audio-Buchse führen fast ungeschützt auf empfindliche NMOS-Transistoren im Chip. Ein einziger statischer Funke beim Umstecken eines Joysticks oder Audiokabels bei eingeschaltetem Rechner reicht aus, um Teile des Chips dauerhaft zu zerstören. [[20]](#quellen)
3. **Endliche Bestände:** Seit Commodore 1994 Insolvenz anmeldete, wurde kein einziger originaler 6581 oder 8580 mehr in einer Halbleiterfabrik gefertigt.

Aus dieser Not entstand ab Ende der neunziger Jahre eine faszinierende Parallelwelt: Wenn es keine neuen Originalchips mehr gab, musste man entweder die letzten Überlebenden in eigene Musikinstrumente retten — oder den SID auf moderner Hardware neu erschaffen. [[22]](#quellen) [[23]](#quellen)

* **Vom Sammlerstück zum Studio-Synthesizer (*SidStation* & *HardSID*, 1999):** Das schwedische Unternehmen Elektron baute 1999 restliche Originalbestände des 6581 in die **SidStation** ein — einen ausgewachsenen MIDI-Synthesizer, mit dem Bands und Produzenten von Machinae Supremacy bis Daft Punk und Timbaland den echten C64-Klang ins moderne Tonstudio holten; parallel erlaubten PCI- und USB-Karten wie der *HardSID*, echte Chips direkt vom PC aus anzusteuern. [[10]](#quellen) [[14]](#quellen)
* **Die erste Generation der Mikrocontroller-Ersatzchips (*SwinSID*):** Als erschwinglicher Ersatz für defekte C64-Platinen entstand zunächst der auf einem kleinen AVR-Mikrocontroller basierende *SwinSID* (von Swinkels). Er hielt tausende C64 am Leben, musste aber wegen der knappen Rechenleistung des 8-Bit-Controllers bei Filterkurven, kombinierten Wellenformen und den Paddle-Eingängen deutliche Kompromisse eingehen. [[22]](#quellen) [[23]](#quellen)
* **Präzision in Logikgattern und ARM-Kernen (*FPGASID*, *ARMSID*, *BackSID*, *UltiSID*):** In den folgenden Jahren erreichte die Hardware-Nachbildung ein völlig neues Niveau. Projekte wie der **FPGASID** (der die digitale und analoge Schaltung in einem programmierbaren FPGA nachbildet) sowie schnelle ARM-basierte Drop-in-Ersatzchips wie **ARMSID** und **BackSID** passten exakt in den 28-poligen Sockel des C64, unterstützen sogar die analogen Maus-/Paddle-Eingänge und lassen sich per Software zwischen 6581- und 8580-Charakteristik umschalten. [[22]](#quellen) [[23]](#quellen)
* **Die Open-Source-Revolution mit dem Raspberry Pi RP2040 (*SIDKick Pico* & *USBSID-Pico*):** Ab 2023/2024 zeigte der Entwickler **Frenetic** mit dem **SIDKick Pico** (und der kompakten Einzelplatinen-Variante *SKPico2040DAC*), was moderne Mikrocontroller leisten können: Auf einer winzigen Platine von der Größe des alten DIP-28-Chips taktet ein zweikerniger RP2040-Prozessor, der den Datenbus des C64 in Echtzeit belauscht und eine hochpräzise `reSID`/`reSIDfp`-Emulation — auf Wunsch sogar als **Dual-Stereo-SID** samt zusätzlicher FM-Klangerzeugung — direkt im echten C64 ausführt. [[23]](#quellen) [[24]](#quellen) Und Projekte wie **USBSID-Pico** schlagen heute den Bogen zurück zum PC und Browser, indem sie echte oder emulierte SID-Chips über WebUSB direkt aus Webanwendungen wie *DeepSID* ansprechbar machen.

### Commodore Amiga: Auslaufende SMD-Kondensatoren & FPGA-Wiedergeburt (Minimig bis MiSTer)

Auf den ersten Blick alterte **MOS 8364 Paula** im Amiga weniger spektakulär als der heiße 6581-Chip — auf den zweiten Blick tickte auf den Hauptplatinen eine noch heimtückischere chemische Zeitbombe:

1. **Die SMD-Kondensator-Seuche auf A600, A1200 und A4000:** Während der frühe Amiga 500 noch robuste bedrahtete Elektrolytkondensatoren (THT) trug — und dort vor allem ausgelaufene Varta-NiCd-Uhrbatterien auf Speichererweiterungen die Leiterbahnen zerfraßen —, stellte Commodore ab 1992 auf oberflächenmontierte **SMD-Elkos** um. Nach zwei bis drei Jahrzehnten tritt aus fast jedem dieser SMD-Becher korrosives Elektrolyt aus. Die Lauge frisst genau im Analogbereich rund um Paula, den Dual-OpAmp und die Filterstufen Kupferbahnen und Lötaugen weg: Leiser, kratziger oder komplett verstummter Ton ist auf einem unservicierten A1200 oder A600 fast unvermeidlich. Ein **komplettes Recapping** mit modernen Polymer-, Keramik- oder langlebigen Radialkondensatoren ist heute die Überlebenspflicht für jeden Amiga.
2. **Kein Nachschub für DIP-48 und PLCC-52:** Genau wie beim SID produziert seit 1994 keine Fabrik mehr originale 8364-Chips (weder in DIP-48 für A500/A2000 noch in PLCC-52 für A600/A1200).
3. **Von *Minimig* (2005) bis *MiSTer FPGA* und *Apollo Vampire*:** Weil Paulas DMA- und Interrupt-Logik untrennbar mit Agnus, Denise und dem 68000-Bus verflochten ist, ersetzt man selten einen einzelnen Chip, sondern gießt gleich das gesamte *Original Chip Set (OCS/AGA)* in programmierbare Logikgatter. Den historischen Durchbruch lieferte der niederländische Ingenieur **Dennis van Weeren**, der ab Januar **2005** mit **Minimig** (*Mini Amiga*) das OCS auf einem Xilinx-Spartan-3-FPGA neu entwarf. Aus dieser Saat wuchs das heutige **MiSTer-FPGA-Projekt** mit dem hochpräzisen **`Minimig-AGA`-Kern**, während Beschleuniger- und Standalone-Systeme wie die **Apollo Vampire V4** (mit 68080-CPU) eine erweiterte Paula-Architektur direkt per FPGA und HDMI ins Wohnzimmer bringen. [[41]](#quellen)

### Atari ST: Interne Netzteile, Analogpflege & Stereo-YM-Umbauten

Beim Atari ST droht die größte Gefahr für das historische Silizium selten vom Yamaha **YM2149F** selbst, sondern von der Stromversorgung direkt daneben:

1. **Schaltnetzteile im Bauch des Rechners:** Anders als der C64 oder Amiga 500 — deren Trafos in schweren externen Ziegelsteinen lagen — verbauten die 520STFM- und 1040STF-Gehäuse das Schaltnetzteil (häufig von Mitsumi) direkt über der Platine unter der Tastatur. Eingetrocknete Elkos lassen nach über 35 Jahren die `+5V`- und `+12V`-Schienen driften oder streuen 50/100-Hz-Restwelligkeit direkt auf den Audio-Summenknoten. Ein **PSU-Recap** (oder ein moderner Drop-in-Ersatz wie ein abgestimmtes MeanWell-Netzteil) schützt nicht nur CPU und MMU vor Überspannung, sondern gibt dem YM2149F seine saubere Null-Linie zurück.
2. **Bessere Ersatzteil-Lage, empfindliche Analog-Peripherie:** Weil Yamaha die AY/YM2149-Familie in Millionenauflage für Spielautomaten, MSX, Amstrad CPC und Soundmodule fertigte, lassen sich funktionstüchtige DIP-40-Bausteine bis heute deutlich leichter bergen als ein unbeschädigter 6581 R3. Doch der charakteristische **STF-Klang** entsteht erst außerhalb des Chips durch das Zusammenspiel des `1-kΩ`-Pulldown-Widerstands `R8` mit dem Kondensator `C10` (`0,1 µF`) und dem Analogpuffer — gealterte Bauteile und oxidierte Monitorbuchsen verfärben genau dieses asymmetrische Höhenbild.
3. **Stereo-YM-Mods & FPGA-STs:** Wie beim Dual-SID entstanden in der Atari-Hardware-Szene **Dual-YM2149-Stereo-Erweiterungen** (für sechsfache Rechteck-Polyphonie) sowie FPGA-Nachbauten auf MiST und MiSTer, die selbst knifflige MFP-Timer-Kombinationen taktgenau reproduzieren.

## 20. Von PlaySID & UADE bis ST-Sound — Wie Software-Pioniere drei Systeme bewahrten

Parallel zu den Lötkolben in den Hardware-Werkstätten schrieben Software-Ingenieure jene Pionierwerkzeuge, ohne die weder die großen Online-Archive noch eine Browser-Emulation wie *Chiptunes Fantasy* existieren würden:

### C64: Von *PlaySID* (1990) zu *reSID* und *reSIDfp*

1. **Die Pionierzeit auf dem Amiga — *PlaySID* (1990):** Als Ende der achtziger Jahre viele C64-Szener auf den 16-Bit-Amiga wechselten, schrieben die Schweden **Per Håkan Sundell** und **Ron Birk** das Programm *PlaySID*. [[10]](#quellen) Sie emulierten den 6510-Prozessor und bildeten die drei SID-Stimmen auf den vier DMA-Kanälen des Amiga-Paula-Chips nach. Für Sample-Stücke wie *The Great Giana Sisters* führten sie **erweiterte virtuelle Register ab `$D41D`** ein, über die der vierte Amiga-Kanal direkt 4-Bit-Samples abspielen konnte. Aus dieser Zeit stammt das **PSID-Format**, das bis heute das Rückgrat der **High Voltage SID Collection (HVSC)** (über 58.000 archivierte Stücke) und moderner Web-Archive wie **DeepSID** bildet. [[10]](#quellen) [[25]](#quellen)
2. **Die wissenschaftliche Wende — Dag Lems *reSID* (1998–2004):** 1998 veröffentlichte der Norweger **Dag Lem** die Bibliothek **reSID**. [[8]](#quellen) Lem verließ die ungenaue Methode, den Chip nur im 44,1-kHz-Raster der Soundkarte zu berechnen: Er ließ Phasenakkumulatoren, LFSR-Schieberegister und den 15-Bit-ADSR-Zähler exakt im **1-Megahertz-Takt** des C64 laufen und untersuchte geöffnete 6581- und 8580-Chips unter dem Mikroskop (*Die-Shots*).
3. **Die Entschlüsselung der analogen Nichtlinearität — *reSIDfp*:** Ab Mitte der 2000er Jahre modellierten **Antti S. Lankila** und später **Leandro Nini** (*libsidplayfp* / *reSIDfp*) die nichtlinearen Kennlinien der FET-Schalter im 6581-Filter und die Verzerrungen der analogen Stufen mit Fließkomma-Präzision. [[9]](#quellen)

### Amiga: *DeliTracker*, *UADE* und die Rettung der 68000-Replayer

Auf dem Amiga reichten reine Tabellen-Abspieler nur für einen Teil des Erbes. Zwar bewahrten **ProTracker** (1990/91 von Amiga Freelancers / Lars „ZAP“ Hamre u. a.) und zahllose PC-MOD-Player die `.mod`-Welt, doch gerade frühe PC-Player verzichteten oft auf das schaltbare 3,09-kHz-LED-Filter oder verwechselten Amigas harte L-R-R-L-Kanalaufteilung mit einem beliebigen Mischer. Und noch schwerer wog: Gerade die eindrucksvollsten Spielemusiken — *TFMX*, *Future Composer*, *COSO/HIPC*, *SoundMon* oder *David Whittaker* — bestanden überhaupt nicht aus reinen Notendaten, sondern aus **kompiliertem 68000-Maschinencode**!

1. ***DeliTracker* (Frank Riffel & Peter Kunath, Anfang der 1990er):** Die deutschen Entwickler Frank Riffel und Peter Kunath lösten dieses Problem auf dem echten Amiga durch eine geniale Plugin-Architektur. Ihr *DeliTracker* lud für über 150 exotische Formate den passenden **`DeliPlayer`** (oder Eagleplayer) nach, der den ursprünglichen 68000-Treiber systemkonform ausführte. [[40]](#quellen)
2. ***UADE* (*Unix Amiga Delitracker Emulator*):** Um diese gewaltige Bibliothek auf Linux, macOS und Windows zu retten, koppelte das UADE-Team um **Heikki Orsila** einen entschlackten UAE-68000-Emulator mitsamt emulierter Amiga-CIA-Timer- und Paula-Hardware direkt an die alten Amiga-`DeliPlayers`. So spielt UADE zehntausende Stücke aus Großarchiven wie **Modland** exakt mit ihren historischen Originalroutinen ab — und diente auch *Chiptunes Fantasy* als verifizierter Maßstab (etwa für das `50-Hz`-CIA-Timing von `14.188` Takten = `49,9985 Hz` in unserer `hipc/coso`-Prüfung). [[40]](#quellen)

### Atari ST: *ST-Sound* (`.ym`), *SNDH* und *Hatari*

Auf dem Atari ST lag das Problem ganz ähnlich: Die berühmtesten Chip-Hits steckten tief vergraben in gepackten Demos, Intros und Spielen, oft verwoben mit VBL-Tricks und undokumentierten MFP-Timer-Interrupts.

1. **Arnaud Carrés *ST-Sound* (`.ym`, ab Ende der 1990er):** Der Franzose Arnaud Carré (*Leonard / Oxygene*) trennte die Registergeschichte vom 68000-Code. Seine Formate **YM3**, **YM5** und **YM6** protokollierten alle 14 bis 16 YM2149-Register mit `50 Hz` (später auch beliebigem VBL-Takt) in blockweise verschränkter (*interleaved*) Reihenfolge für beste LHA-Kompression. Noch wichtiger: In freien Bits von `R1`, `R3` und `R5` kodierten `YM5/YM6` Metadaten für **Digidrums**, **SID-Voice**, **Sinus-SID** und **Sync-Buzzer** — die ganze wilde MFP-Zauberei überlebte damit portabel in einer kleinen Registerdatei. [[34]](#quellen)
2. **Das *SNDH*-Format (*YesCREW*, *gwEm* / Gareth Morris):** Um auch echte 68000-Replayer (inklusive frei programmierter DMA- oder STE-Routinen) standardisiert abzuspielen, definierte die Szene ab etwa **1998** das **SNDH**-Containerformat. Ein `.sndh`-File ist ein direkt auf dem echten Atari ST ausführbarer, verschiebbarer 68000-Maschinencode mit festen Sprungvektoren (`Init`, `Exit`, `Play` bei `+0/+4/+8`) und selbstbeschreibenden Text-Tags (`TITL`, `COMM`, `RIPP`, `CONV`, `TC`/`TIME`, `#!SN`). Tools wie *maxYMizer* und *STj* von **gwEm (Gareth Morris)** sowie das große SNDH-Archiv machten tausende originale ST-Treiber auf einen Klick abspielbar. [[39]](#quellen)
3. **Zyklusgenaue Maschinen-Emulation (*Hatari*):** Parallel perfektionierte das Open-Source-Projekt **Hatari** die vollständige System-Emulation von ST, STE, TT und Falcon bis hinunter zu Rasterzeilen-Timing, MFP-Timern und 2-MHz-YM2149-Zyklusgenauigkeit — unverzichtbar als forensisches Referenzlabor für *Chiptunes Fantasy*. [[42]](#quellen)

---

# Fünfter Teil: Das zweite Singen in *Chiptunes Fantasy* (v1.6.9)

## 21. Die Bühne im Browser — Zero-Allocation AudioWorklets & Drei Taktdomänen

Als *Chiptunes Fantasy* antrat, alle drei Heimcomputer-Legenden gleichzeitig in einen einzigen Webbrowser zu holen, galt ein kompromissloses Architekturgesetz: **Kein einziger Ton darf vorgerendert sein, und kein externes Audio-Framework darf zwischen unserem Code und der Soundkarte stehen.**

Im Inneren der Anwendung arbeiten heute zehn spezialisierte ES6-`AudioWorkletProcessor`-Kerne (`js/worklets/registry.js`) auf dem dedizierten Echtzeit-Audio-Thread des Browsers — verteilt auf **drei physisch unterschiedliche Hardware-Taktdomänen**:

```text
  ┌───────────────────────────┐   ┌──────────────────────────┐   ┌─────────────────────────────┐
  │ C64 (.sid / PSID, RSID)   │   │ Amiga (.mod,.xm,.hipc,   │   │ Atari ST (.ym,.ymt,.sndh)   │
  │ 6510 + CIA 1/2 + VIC-II   │   │        .coso,.hip)       │   │ Registerstream / 68000 CPU  │
  │ Lockstep: 985.248 Hz PAL  │   │ PAL-Farbtakt CCK:        │   │ PSG-Takt: 2.000.000 Hz      │
  │      oder 1.022.727 NTSC  │   │ 3.546.895 Hz (4x Overs.) │   │ MFP-Timer: 2.457.600 Hz     │
  └─────────────┬─────────────┘   └────────────┬─────────────┘   └──────────────┬──────────────┘
                │                              │                                │
                ▼                              ▼                                ▼
  ┌───────────────────────────┐   ┌──────────────────────────┐   ┌─────────────────────────────┐
  │ sid-exact | sid-fantasy   │   │ paula-exact              │   │ ym-exact | sndh-exact       │
  │ | sid-bladerunner         │   │ | paula-fantasy          │   │ | ym-fantasy|ym-bladerunner │
  └─────────────┬─────────────┘   └────────────┬─────────────┘   └──────────────┬──────────────┘
                │                              │                                │
                ▼                              ▼                                ▼
  ┌───────────────────────────┐   ┌──────────────────────────┐   ┌─────────────────────────────┐
  │ Zweistufiger Kaiser-Sinc  │   │ 255-Tap Blackman         │   │ TwoStagePolyphaseResampler  │
  │ (96 dB, 20 kHz Passband)  │   │ Sinc-FIR (fc = 20 kHz)   │   │ (~99–103 dB Stopband)       │
  └─────────────┬─────────────┘   └────────────┬─────────────┘   └──────────────┬──────────────┘
                └──────────────────────────────┼────────────────────────────────┘
                                               │ 44.1 / 48 / 96 kHz Audio-Bus
                                               ▼
  ┌─────────────────────────────────────────────────────────────────────────────────────────────┐
  │ MasterDSPProcessor: bs2b Crossfeed (700 Hz/1 kHz) + 1,0-ms Lookahead Limiter (-0,35 dBFS)   │
  └─────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Drei Uhren und das Gesetz der Null-Allokation

Keine der drei alten Uhren passt glatt in das `48.000`-Hz- oder `44.100`-Hz-Raster moderner Soundkarten:
* Der C64 wechselt dynamisch je nach PSID-Header zwischen **PAL (`985.248 Hz`, `20,526` Takte pro 48-kHz-Sample)** und **NTSC (`1.022.727 Hz`)** (`applyClockSystem`).
* Amiga-Paula arbeitet in der Quadratur-Farbtaktdomäne **`3.546.895 Hz`** (`28,37516 MHz / 8`), die `paula-exact.js` mit **`4×`-Oversampling** (z. B. `192 kHz` intern bei `48 kHz` Host-Rate) abtastet, um Aliasing bei steilen Samplesprüngen und das analoge Filter vor der Dezimation sauber abzubilden.
* Der Atari ST taktet seinen YM2149 mit glatten **`2.000.000 Hz`** (`41,667` Chipschritte pro 48-kHz-Sample), während virtuelle oder 68000-gesteuerte MFP-Effekte synchron aus **`2.457.600 Hz`** abgeleitet werden.

Deshalb gilt in jedem `process()`-Aufruf aller Worklets das Gesetz der **Zero Allocation**: Innerhalb der laufenden Berechnung eines Audio-Quants (`128` Samples in unter drei Millisekunden Echtzeitbudget) darf kein einziges neues JavaScript-Objekt (`new`, `{}`, `[]`) erzeugt werden. Alle Wellenform-LUTs, `1`-kΩ-Mischtabellen, Ringpuffer und Polyphase-Koeffizienten liegen beim Start fertig alloziiert in flachen `Float32Array`- und `Uint8Array`-Blöcken, sodass der *Garbage Collector* niemals einen Klick oder Aussetzer verursacht.

### Drei Klangwelten statt eines faulen Kompromisses

Statt historische Hardware-Ehrlichkeit und modernen Studio-Luxus in einem Hybrid-Prozessor zu verwischen, trennt *Chiptunes Fantasy* die Engines konsequent in eigenständige Kerne:

| System | **Exact (Hardware-Vertrag)** | **Fantasy (Studio-Edition)** | **Blade Runner (1982 Analog-Kino)** |
|---|---|---|---|
| **C64 (SID)** | `sid-exact.js`: `MOS6581_R3`, 12-Bit-Pfade, ZDF-Filter (639-Punkt-Kalibrierung), Mono, PAL/NTSC + Multi-SID | `sid-fantasy.js`: Lineare 8580-DACs, StereoSID-Panning, 2×-Airband-ZDF (`20 kHz`), `48-Hz`-Sub-Exciter | `sid-bladerunner.js` (v1.1): CS-80 PolyBLEP-Schicht, 6502 Bus-Settle-Latch, Lexicon-224 Hadamard FDN, $C^\infty$-Tape-Sat |
| **Amiga (Paula)** | `paula-exact.js`: 4-Ch DMA (`L-R-R-L`), `3,5 %` Crosstalk, `4,421 kHz` RC + schaltbares `3,09 kHz` LED-Filter | `paula-fantasy.js`: 14-Bit 4-Punkt-Hermite-Interpolation, Constant-Power-Panning, Schroeder/Moorer-Hall, Airband-Exciter | — *(bewusst auf die Synthesizer-Chips C64 & Atari ST konzentriert)* |
| **Atari ST (YM)** | `ym-exact.js` & `sndh-exact.js`: 2-MHz-Lockstep, 32-Stufen-HEG, `YM2149_MIX32`, `StfOutputRC`, 2-Stufen-Polyphase | `ym-fantasy.js`: PolyBLEP-Oszillatoren (Detuned-Saw Stereo), Slew-geglättete Sweeps, Digidrum-Sidechain | `ym-bladerunner.js` (v2.5): CS-80 Dual-Rank, Dimension-D Chorus, Space-Echo Flutter Delay, Lexicon-224 Hadamard FDN |

*(Für besonders schlanke Vergleichstests steht auf Atari-Seite zudem `ym-standard.js` als reiner Zyklus-Referenzkern bereit.)*

## 22. Sechs Phasen für den SID — Das Ingenieurstagebuch (v1.5.0)

Wie bringt man einem komplexen Emulator Schritt für Schritt bei, verlässlich und überprüfbar zu arbeiten? Bevor Paula und YM2149 ihre endgültige Tiefe erhielten, durchlief die SID-Engine von *Chiptunes Fantasy* sechs streng voneinander abgegrenzte Entwicklungs- und Messphasen, deren Zahlenwerk noch heute als Rückgrat im Repository steht.

### Phase 0 — Erst eine Messuhr, dann ein besserer Klang

Jede seriöse Restaurierung beginnt mit einer Bestandsaufnahme. Bevor auch nur eine einzige Filterformel verändert wurde, entstand ein **Offline-Mess-Harness** (`tools/sid-render.mjs`). Zehn synthetische Register-Testfälle und reproduzierbare Referenz-Renderings legten das Verhalten des Ausgangszustands als unverrückbare Baseline fest — denn wer keine Messuhr besitzt, kann eine Verbesserung nicht von einem bloßen Zufall unterscheiden.

### Phase 1 — Der Resampler bekommt ein eigenes Gutachten

Die erste bauliche Erneuerung galt der Brücke zwischen der `985.248-Hz`-Welt des Chips und der Soundkarte. Der frühere 32-Phasen-Ansatz mit 255 Taps wich einem **polyphasischen Kaiser-gefensterten Sinc-Resampler mit 256 Phasen** (`SidResampler`):
* Bei **48 kHz** umfasst er **1.511 Koeffizienten pro Phase**,
* bei **44,1 kHz** sind es **2.741 Koeffizienten pro Phase**.

Seit `v1.7.8` arbeitet er wie bei den Atari-Kernen in **zwei Stufen** (`81 + 297` Koeffizienten bei 48 kHz, `91 + 493` bei 44,1 kHz). Durchlassbereich und Sperrdämpfung bleiben, die Rechenzeit des Resamplers sinkt auf weniger als die Hälfte.

Die Messungen (`tools/sid-resampler-measure.mjs`) weisen einen spiegelglatten Durchlassbereich bis **20 kHz** und eine Sperrdämpfung von **mindestens rund 96 dB** (`>= 96,3 dB` am Stopband-Beginn) nach; die feste Gruppenlaufzeit wird per Impulstest überwacht. Gleichzeitig konnte im Exact-Pfad die alte Höhen-Vorverzerrung (*Sinc-Droop-Equalizer*) abgeschaltet werden, da sie den neuen, bis 20 kHz linearen Resampler künstlich überbetont hätte.

### Phase 2 — Die digitale Seele des 6581 (Clean-Room)

In Phase 2 wurden die digitalen Bausteine des `MOS6581_R3`-Pfads von alten Behelfslösungen befreit:
* **Volle 12-Bit-Wellenformpfade:** Sägezahn, Dreieck, Puls und Rauschen behalten 12-Bit-Präzision bis zum Wellenform-DAC; nur `OSC3` (`$D41B`) spiegelt wie auf echter Hardware die oberen acht Bits wider.
* **Dokumentierte Wired-AND-Baseline & DAC-Latch:** Künstliche Pulsbreiten-Verschiebungen wurden aus dem Exact-Pfad entfernt. Bei Registerwert `$00` (keine Wellenform gewählt) hält der Wellenform-DAC seinen letzten Wert fest.
* **Zustandsbehaftete ADSR-Maschine:** Der 15-Bit-Ratenzähler mit Überlauf, die Zwei-Takt-Gate-Verzögerung und die exakten Schwellen des exponentiellen Teilers wurden als deterministischer Vertrag implementiert und durch Einzelzyklus-Tests (`test/sid-digital.test.mjs`) abgesichert — streng nach dem **Clean-Room-Prinzip**, also ohne fremden GPL-Code oder kopierte Tabellen aus `reSIDfp` oder `VICE`.

### Phase 3 — Das Filter wird vermessen, nicht verklärt

Für den Exact-Pfad wurden **639 Filter-Antworten über den externen Audioeingang (`EXT-IN`)** an der öffentlichen Programmierschnittstelle einer fest definierten `libresidfp`-Referenzversion gemessen. Aus diesen Black-Box-Beobachtungen generiert das Projekt eigene Kennlinien für **2.048 Grenzfrequenz-Schritte** und **16 Resonanzstufen**, ergänzt um Band-/Hochpass-Durchgriffe, additive Filterkombinationen, lineare Master-Lautstärke und die schaltplangemäße `Voice-3-OFF`-Regel.

Der direkte Vergleich mit dem damaligen Messskript (heute prüft `test/sid-filter.test.mjs`) lieferte klare, ungeschönte Kennzahlen:

| Metrik über 639 EXT-IN-Antworten | Gemessene Abweichung |
|---|---:|
| **Median des absoluten Fehlers** | **1,876 dB** |
| **95-Perzentil des absoluten Fehlers** | **6,737 dB** |
| **RMS-Fehler (Quadratisches Mittel)** | **3,396 dB** |

Diese Tabelle ist ein Bekenntnis zu wissenschaftlicher Redlichkeit: Ein Medianfehler unter 1,9 dB belegt hohe Modelltreue, verschweigt aber weder extreme Randabweichungen bis 6,7 dB noch die Tatsache, dass hier zwei mathematische Modelle gegeneinander vermessen wurden. Gleichzeitig wurde der Temperaturregler im Labor sauber eingeordnet: Er moduliert ausschließlich explizit explorative Drift-Parameter, ohne die kalibrierte R3-Grundkurve zu verfälschen.

### Phase 4 — Der Prozessor tritt in den Vordergrund

In der Musik des C64 ist die Zeit selbst Teil des Klangs. Ein `STA $D418` benötigt auf dem 6510 vier Takte und legt den neuen Pegel erst im **vierten und letzten Takt** auf den Bus; *Read-Modify-Write*-Befehle (`INC`, `DEC`, `ASL`, `LSR`) feuern im vorletzten Takt einen **Dummy Write** mit dem alten Wert. Phase 4 verankerte diese Präzision in CPU und CIA (`test/sid-cpu-timing.test.mjs`):
* **Final-Cycle Bus Writes & RMW Dummy Writes**,
* **Interrupt-Polling am vorletzten Takt** sowie die einzyklige Verzögerung bei `CLI`/`SEI` und `Final-Cycle-Read` bei `LDA $DC0D`,
* **Exakte CIA-6526-Timer-Pipeline** (Startverzögerung, *Force Load*, Underflow, One-Shot, Timer-B-Kaskadierung),
* **VIC-II RDY-Stalls (40-Takt-Badlines)**,
* **Der wiedereintrittsfähige Play-IRQ-Wrapper (`$FFD0`) für *Arkanoid*:** Lässt Martin Galways prozedurale `$D418`-Trommel im Vordergrund per `CLI` Interrupts zu, rettet unser 14-Byte-Wrapper alle 20 ms die Register `A`, `X`, `Y` auf den Stack, aktualisiert die drei Melodiestimmen und kehrt per `RTI` taktsynchron zurück,
* **Ergänzt für v1.6.9 (`sid-exact.js`):** Dynamische Umschaltung zwischen **PAL (`985.248 Hz` / `19.656` Takte)** und **NTSC (`1.022.727 Hz` / `17.095` Takte)** direkt aus PSID-Header-Flags (`applyClockSystem`) sowie Unterstützung zusätzlicher Multi-SID-Adressen.

### Phase 5 — Zwei Klassiker auf dem Prüfstand

Zum Abschluss bewiesen die Produktions-Worklets an je zwanzig Sekunden von Rob Hubbards ***Commando*** und Martin Galways ***Arkanoid*** mittels STFT-Kosinusähnlichkeit (`tools/sid-worklet-render.mjs`, `1,0` = identisches Spektrum) ihre musikalische Reife:

| Referenzstück (20 s, Exact-Worklet) | RMS-Pegel | Sample-Peak | Spektralform-Median | 10%-Perzentil (p10) |
|---|---:|---:|---:|---:|
| ***Commando* (Rob Hubbard)** | 0,159905 | 0,821866 | **0,887454** | 0,816106 |
| ***Arkanoid* (Martin Galway)** | 0,308768 | 0,732312 | **0,863779** | 0,659909 |

Parallel erhielt **SID Fantasy** statt eines starren Hochpasses (`0.995`) eine abtastratenunabhängige **16-Hz-Kopplung** ($\text{coeff} = e^{-2\pi \cdot 16 / f_s}$): Im Subbass-Band (`40–56 Hz`) gewannen *Commando* (**+1,533 dB**) und *Arkanoid* (**+1,623 dB**), der Hochtonbereich (`1–20 kHz`) blieb mit **−0,017 dB** bzw. **−0,152 dB** unangetastet, und die Exact-Renderings blieben **Byte für Byte zu 100 % identisch**.

## 23. Paula 8364 & YM2149F im Browser — Die anderen beiden Emulationskerne

Mit derselben Ingenieursdisziplin, die den SID geformt hatte, entstanden für **Amiga / Paula** und **Atari ST / YM2149F** eigenständige, physisch getrennte Browser-Engines.

### `paula-exact.js`: 4×-Oversampling, Agnus-Latch & A500-Butterworth-Filter

Im Amiga-Worklet [`paula-exact.js`](../../js/worklets/amiga/paula-exact.js) greifen vier exakte `PaulaChannel`-Instanzen direkt auf ein abstrahiertes Chip-RAM zu:

1. **4×-Oversampling gegen Perioden-Aliasing:** Weil jeder Amiga-Kanal mit seinem 16-Bit-Periodenwert `AUDxPER` eine eigene individuelle Abtastrate fährt (etwa `~28,6 kHz` bei Minimalperiode `124` oder variable Vibrato-Ratios), erzeugt naives Nearest-Neighbor-Resampling bei `48 kHz` harte Spiegelfrequenzen. Darum rechnet `paula-exact` intern auf der **`4×`-überabgetasteten Frequenz** (z. B. **`192 kHz`** bei `48 kHz` Ausgaberate).
2. **Agnus-Latch-on-Wrap & Modulationsbus (`ADKCON`):** Wie im echten DMA-Verbund zwischen Fat Agnus und Paula wird ein neu geschriebener Startzeiger `AUDxLCH/LCL` oder eine neue Länge `AUDxLEN` erst übernommen (*Latched*), wenn der laufende Sample-Countdown auf null springt (`loopCount` / *Retrigger* ohne Knacksen — entscheidend für Jochen Hippels `.hipc`/`.coso`-Replayer). Aktivierte Bits in `ADKCON` modulieren Amplitude oder Periode von Kanal `n` exakt auf Kanal `n+1`.
3. **Echter Amiga-500-Analogzweig (`A500ChannelFilter` & Übersprechen):**
   * Die vier Kanäle summieren phänomengetreu im harten **L-R-R-L**-Panorama (Kanäle 0 & 3 links, 1 & 2 rechts) mit einem feinen gemessenen Board-Übersprechen von **`3,5 %`** (`CROSSTALK_BLEED = 0.035`).
   * Pro Kanal sitzt dahinter das zweistufige A500-Netzwerk: zuerst der ständig aktive **feste RC-Tiefpass bei `4.421 Hz`**, danach das schaltbare **`3.090-Hz`-Butterworth-LED-Filter** (`Q = 0,707`, 2. Ordnung). Ein entscheidender Ingenieurskniff: Das LED-Filter läuft im Hintergrund **kontinuierlich weiter**, auch wenn die Power-LED (CIA-A `$BFE001` Bit 1) gerade ausgeschaltet ist, und blendet über einen weichen `ledBlend`-Übergang um — dadurch entsteht beim Schalten mitten im Musikstück keinerlei Zustandssprung.
4. **255-Tap-Blackman-Sinc-Dezimator & integrierter 68000-Replayer:** Ein 255-stufiger, Blackman-gefensterter Sinc-FIR (`fc = 20.000 Hz`) faltet den `192-kHz`-Strom phasenlinear in die Host-Abtastrate herunter. Direkt im selben Worklet leben die Replayer für **`.mod`**, **`.xm`**, **`.hipc`/`.coso`** und **`.hip` (`HIP68K` — ein 68000-Interpreter für historische Jochen-Hippel-Treiber)**, kalibriert auf UADEs gemessene `50-Hz`-CIA-Periode von `14.188` Takten (`49,9985 Hz`).

### `ym-exact.js` & `sndh-exact.js`: 2-MHz-Lockstep, Log-Summe & Polyphase-Gutachten

Für den Atari ST verfolgen [`ym-exact.js`](../../js/worklets/atari/ym-exact.js) und `sndh-exact.js` (heute [`sndh-machine.js`](../../js/worklets/lib/sndh-machine.js)) eine konsequente **2.000.000-Hz-Lockstep-Architektur**:

1. **`YM2149Core` & `YM6Effects`:** Jeder der drei Rechteck-Oszillatoren, das 17-Bit-LFSR-Rauschen und der **32-stufige Hardware-Envelope-Generator (`YM2149_DAC32`)** rechnen exakt auf Einzeltakt-Ebene. Über `MFP_CLOCK = 2.457.600 Hz` und die Original-Vorteiler (`[0, 4, 10, 16, 50, 64, 100, 200]`) erzeugt `YM6Effects` mittels Ganzzahl-Phasenakkumulatoren **Digidrums**, **SID-Voices**, **Sinus-SID** und phasenstarren **Sync-Buzzer** ohne Jitter.
2. **Nichtlineare `32×32×32`-ST-Knotenmischung & 1986er STF-RC-Filter:** Statt drei lineare Stimm-Outputs stumpf zu addieren, schlägt `YM2149Core` jede Taktkombination `(effA, effB, effC)` in **`YM2149_MIX32`** nach — einer `32 × 32 × 32` großen Leitwert-Tabelle, die exakt das nichtlineare Verhalten der drei Open-Emitter-Endstufen am gemeinsamen `1-kΩ`-Pulldown-Widerstand (`R8 / Q1`, `WARP = 5/3`) nachbildet. Direkt auf dieser `2-MHz`-Ebene greift **`StfOutputRC`**: der asymmetrische `1986er STF`-Tiefpass (`C10 = 0,1 µF` parallel zu `R8 = 1 kΩ`) mit unterschiedlicher Lade- (`7.693,7 Hz`) und Entladeflanke (`2.096,6 Hz`) — völlig unabhängig von der späteren Soundkarten-Abtastrate!
3. **`TwoStagePolyphaseResampler` (vermessen über drei Host-Raten):** Um `2.000.000 Hz` sauber herunterzurechnen, arbeitet ein kaskadierter zweistufiger Polyphase-Dezimator (gefolgt vom `AtariAnalogFilter` mit `15,9-kHz`-Tiefpass und `25-Hz`-Hochpass). Seine gemessenen Kennwerte belegen exzellente Spiegeldämpfung (`doc/specs/emulation/atari/atari-sound-chain.md`):

| Ziel-Abtastrate | Taps (Stufe 1 + Stufe 2) | Gruppenlaufzeit | Stopband-Dämpfung |
|---|---:|---:|---:|
| **44.100 Hz** | `181 + 493` | **1,439558 ms** | **−99,463 dB** |
| **48.000 Hz** | `163 + 297` | **0,811333 ms** | **−102,999 dB** |
| **96.000 Hz** | `73 + 87` | **0,129979 ms** | **−98,939 dB** |

4. **`YMTPlayer` & nativer 68000-Replay in `sndh-exact.js`:** Neben klassischen `YM3`/`YM5`/`YM6`-Streams dekodiert `ym-exact.js` auch mehrspurige **`YMT1`/`YMT2`**-Tracker-Frames mit dynamischem Master-Takt. Und mit `sndh-exact.js` (`SndhRenderer`) kam in v1.6.9 der nächste Meilenstein hinzu: Ein eigener 68000-Replayer führt echte, relokierbare **`.sndh`**-Maschinenprogramme (inklusive selbstgeschriebener MFP-Timer-Tricks und Spezialtreiber) direkt im Worklet aus und speist deren Schreibzugriffe auf `$FFFF8800/$FFFF8802` in **denselben `YM2149Core` samt `TwoStagePolyphaseResampler`** ein.

## 24. Wenn Erinnerung größer wird als Silizium — *Studio*, *Blade Runner* & Master-DSP

Wer um Mitternacht unter Kopfhörern sitzt, fragt oft zweierlei: *„Wie klang der nackte Chip wirklich?“* — und direkt danach: *„Wie klang er in meinem Kopf, als mein Jugendzimmer noch voller Kassettenrekorder und Stereoanlagen stand?“* Für diese zweite Frage stehen in *Chiptunes Fantasy* die **Fantasy-(Studio-)** und die **Blade-Runner-Kerne** bereit — ergänzt durch eine gemeinsame Master-Stufe.

### Die drei Studio-Kerne (`sid-fantasy`, `paula-fantasy`, `ym-fantasy`)

* **C64 `sid-fantasy.js` („Studio“):** Statt der rauen 6581-Verzerrung nutzt dieser Pfad die sauberen linearen **`DAC_LUT_8580`**-Tabellen mit leicht modellierter Bus-Trägheit auf kombinierten Wellenformen (`busCharge`), verteilt die drei Stimmen über **StereoSID Constant-Power-Panning** (`panL0=0,82 / panR0=0,57` etc.) im Stereofeld, treibt ein **`2×`-überabgetastetes (`1,97 MHz`) 20-kHz-Airband-ZDF-Filter** (Exponent `1,25`, sanfte `tanh`-Bandpasssättigung und dispersive Notch-Invertierung bei `LP+HP`), stützt `$D418`-Trommeln mit einem **`48-Hz`-Sub-Harmonic-Exciter** und schließt mit dem **16-Hz-AC-Blocker** ab.
* **Amiga `paula-fantasy.js` („Amiga Studio“):** Befreit Samples durch **14-Bit 4-Punkt-Hermite-Interpolation** über Schleifengrenzen hinweg (`stepHw`) von Treppenstufen, ersetzt das strenge `L-R-R-L`-Brett durch **Constant-Power-Panning** (`cos`/`sin`), bettet die Musik in ein fein abgestimmtes **`StudioStereoReverb`** (Schroeder/Moorer-Topologie aus 4 Kamm- und 2 Allpassfiltern pro Kanal), hebt Obertöne oberhalb von **`8 kHz` per Airband Presence Exciter** an und rundet Transienten über sanfte Sättigung (`Math.tanh(studio * 1.05) * 0.92`) ab.
* **Atari ST `ym-fantasy.js` („Atari ST Studio“):** Übersetzt rohe Rechteckpulse in eine lebendige Synthesizer-Bühne mit **PolyBLEP**-Oszillatoren (Puls auf Stimme A, leicht verstimmte Dual-Sägezähne mit `1,003×` Stereospreizung auf Stimme B, `1,8-Hz`-LFO-PWM auf Stimme C), einem intelligenten **`stager`** für dynamische Sub-Oktav-Stützung, dynamischen **Filter-Sweeps** aus slew-geglätteten Log-DAC-Pegeln (`smoothVolt^1.5`) sowie kubisch interpolierten Digidrums mit **`> 3,5 kHz` Harmonic-Exciter** und subtilem Sidechain-Ducking.

### Die *Blade Runner*-Kerne (`sid-bladerunner` v1.1 & `ym-bladerunner` v2.5)

Für C64 ([`sid-bladerunner.js`](../../js/worklets/c64/sid-bladerunner.js), v1.1) und Atari ST ([`ym-bladerunner.js`](../../js/worklets/atari/ym-bladerunner.js), v2.5 „Director's Cut“) geht *Chiptunes Fantasy* noch einen Schritt weiter: Beide Kerne verwandeln 8-Bit-Registerströme in einen warmen, räumlichen **1982er Analog-Synthesizer** in der Ästhetik von **Yamaha CS-80**, **Roland Dimension-D** und **Lexicon 224** — berechnet rein mathematisch und ohne eine einzige Objekt-Allokation in der Audio-Schleife (`doc/books/SID-BLADERUNNER-DSP.md`):

* **Topologie-erhaltende ZDF-SVFs (Tow-Thomas TPT):** Statt klassischer Chamberlin-Filter, die bei hohen Grenzfrequenzen instabil werden oder an Resonanz einbrechen, lösen beide Engines ein **Zero-Delay-Feedback State-Variable-Filter** mit Padé-approximierter Tangens-Vorverzerrung (Padé `[3/2]` bzw. `[5/4]` für `tanh` im Sättigungspfad) — auf C64-Seite inklusive exakter **`LP - BP + HP`-Allpass-Identität** ohne Pegelverlust.
* **C64-Spezialität *6502 Bus-Settle-Latch* & `$D418`-Transientendesigner:** Weil die 6502-CPU eine 16-Bit-Frequenz oder Wellenform oft über mehrere Taktzyklen hinweg stückweise schreibt, hält eine **64-Zyklen-Settle-Latch (`settleMax = 128`)** kurze Register-Glitches zurück, bevor sie das CS-80-Layer triggern; gleichzeitig erzeugt ein zweistufiger **`$D418`-Transientendesigner** eine von **`74 Hz` auf `45 Hz` fallende Sub-Kick** samt feinem Sidechain-Ducking.
* **Dual-Rank Yamaha CS-80 Voice (`polyBLEP` + Flöten-Dreieck):** Sowohl im C64- als auch im Atari-Blade-Runner-Kern mischt sich das echte Chip-Signal organisch mit einer dualen **CS-80-PolyBLEP-Schicht** (im C64 selektiv über das `$D417`-Filter-Routing und mit **36 % Dreiecks-Anteil** für seidige Holzbläser-Leads abgestimmt; im Atari ST ergänzt um einen anti-aliased **PolyBLEP-Sync-Buzzer** und kubische High-Pass-Luft für Digidrums).
* **Dimension-D Stereo-Chorus & Tape-Echo mit mechanischem Gleichlaufschwanken:** Speziell in `ym-bladerunner` weitet ein nach dem **Roland Dimension-D** modellierter BBD-Chorus mit `M/S`-Kreuzsubtraktion (`0,25`) das Stereobild ohne Phasenmatsch, während ein mehrstufiges Tape-Delay samt simuliertem *Tape Flutter* weiche Echos zeichnet.
* **Orthogonaler Lexicon-224 4×4-Hadamard-Hall & $C^\infty$-Bandsättigung:** Beide Kerne teilen einen **4×4-Hadamard Feedback Delay Network (FDN)** nach Vorbild des klassischen Studio-Halls (`19 ms` Pre-Delay, orthonormal entkoppelte Ausgangsprojektionen $c_L = 1{,}239\cdot(1,\;0{,}55,\;0{,}55,\;-1)$ und $c_R = 1{,}239\cdot(0{,}55,\;-1,\;1,\;0{,}55)$ im C64-Kern sowie Quadratur-Modulation gegen metallisches Klingeln im Atari-Kern). Den Abschluss bildet eine asymmetrische **$C^\infty$-Bandsättigung** ($\tanh(gx - b) + \tanh(b)$), die gerade Harmonische wie warmes Magnetband hinzufügt.

### Der letzte Türsteher — `MasterDSPProcessor` (`master-processor.js`)

Hinter sämtlichen zehn Worklets — ganz gleich ob knochentrockener 6581-Exact-Track, hartes Amiga-`L-R-R-L` oder epischer Blade-Runner-Reverb — steht gemeinsam der [`MasterDSPProcessor`](../../js/worklets/lib/master-processor.js) als zweistufiger Master-Bus:

1. **Komplementäres `bs2b`-Bauer-Crossfeed (Kopfhörer-Bühne):** Klassische Amiga-Module pannen Stimme 0 komplett nach links und Stimme 1 komplett nach rechts — großartig über Boxen im Wohnzimmer, aber unnatürlich anstrengend („In-Kopf-Lokalisation“) auf Kopfhörern. Das optionale Bauer-Crossfeed mischt unterhalb von **`700 Hz`** einen natürlichen Ohrschatten-Anteil in den Gegenkanal (`crossFeedWeight = 0,58 / 1,58 ≈ 0,3671` bzw. **`−4,73 dB`**), kompensiert den direkten Tiefpass durch ein **`1.000-Hz`-High-Shelf** (`dirLowGain = 0,6329`, `dirHighGain = 0,81` / **`−1,83 dB`**) zu konstanter Energiebilanz und blendet per **`10-ms`-Fade** klickfrei um.
2. **`1,0-ms`-Lookahead-Brickwall-Limiter:** Damit weder knallende `$D418`-Digidrums noch resonierende Filter-Sweeps oder dichte Hallfahnen jemals über `0 dBFS` zerren, überwacht ein **O(1)-Monotonic-Deque-Minimum-Filter** einen **`1,0-ms`-Vorausschau-Ringpuffer**. Überschreitet ein Spitzenwert den Schwellwert von **`0,96` (`−0,35 dBFS`)**, senkt eine mit `1,0 ms` gleitendem Mittelwert geglättete Verstärkungskurve das Signal nahtlos ab und öffnet sich innerhalb von **`45 ms`** wieder — unhörbar bei normalem Pegel, unbestechlich gegen digitales Clipping.

---

# Sechster Teil: Die v1.6.9-Maschine vor Augen — *Living Silicon*, *Scene-DJ* & *Digital Museum*

## 25. *Living Silicon* — Wenn Register, Busse und Silizium im Echtzeit-Takt leuchten

Emulation wird erst dann vollständig begreifbar, wenn man dem Silizium beim Denken zusehen kann. Genau dafür schlägt *Chiptunes Fantasy* mit **Living Silicon** ([`living-silicon.js`](../../js/ui/living-silicon.js)) eine direkte optische Brücke zwischen `AudioWorkletProcessor` und Benutzeroberfläche — über alle drei Plattformen hinweg über ein sauberes *Strategy-Pattern* (`Sid6581`, `Paula8364`, `Ym2149` auf Basis von [`BaseChip`](../../js/ui/silicon/base-chip.js)).

### Echtzeit-Synchronisation trotz Audio-Latenz (`VisualSnapshotQueue` & `playback-timing.js`)

Ein subtiler Fehler fast aller Musik-Visualisierer besteht darin, den Registerzustand im Augenblick seiner *Berechnung* anzuzeigen — also Dutzende Millisekunden bevor der Schall tatsächlich den Kopfhörer erreicht. *Chiptunes Fantasy* löst dieses Problem deterministisch über eine vorallozierte Ring-Warteschlange (`VisualSnapshotQueue`, Kapazität `32`) und präzise Hardware-Zeitstempel ([`playback-timing.js`](../../js/audio/playback-timing.js)):

1. Jeder Worklet-Block verpackt Registerwerte, Kanal-Pegel und Bus-Schreibdichte (`sidRegisterWriteRate`) gemeinsam mit der genauen **48-Bit-Audioframe-Nummer**, kodiert als High/Low-Paar aus zwei exakt darstellbaren 24-Bit-`Float32`-Werten (`writeVisualSnapshotAudioFrame`).
2. Auf dem Haupt-Thread ermittelt `getAudibleAudioTime()` über `audioContext.getOutputTimestamp()` (mit sauberem Fallback auf `outputLatency`) den in diesem Moment *am Lautsprecher hörbaren* Sample-Frame und zieht davon die exakte **`1,0-ms`-Lookahead-Verzögerung des Master-Limiters** (`MASTER_LIMITER_LOOKAHEAD_SECONDS = 0.001`) ab.
3. Erst wenn ein Snapshot fällig ist (`audioFrame <= dueAudioFrame`), entnimmt ihn `VisualSnapshotQueue.drain()` ohne Heap-Allokation und steuert damit die SVG-Glow-Filter (`STANDBY`, `DECODING`, `LIVE BUS`, `BUS HALTED`, `FAULT`).

### Drei Architekturen auf dem Prüftisch

* **C64 (`Sid6581` & `SidMeter`):** Zeigt das DIP-28-Gehäuse mit leuchtendem Daten-/Adressbus, Wellenform-, Sync-/Ringmod- und Filter-Pfaden. Daneben misst das Instrument [`SidMeter`](../../js/ui/silicon/sid-meter.js) mit drei 16-segmentigen LED-Säulen bewusst ausschließlich **Hüllkurven- und Gate-Aktivität (`ATK / DEC / REL`)** — niemals Lautstärke oder CPU-Last! Ergänzt wird es durch die `$D418`-Digi-LED, ein 48-Balken-Protokoll der **Register-Schreibdichte** auf logarithmischer Skala ($\min(1,\; \log_{10}(\text{writes/s} + 1) / 5)$) sowie in [`hud-debugger.js`](../../js/ui/hud-debugger.js) 60-Punkt-Tonhöhen-Sparklines, Pulsbreiten-Balken, ADSR-Nibbles und die berechnete Cutoff-Kurve bei der eingestellten Labor-Temperatur.
* **Amiga (`Paula8364`):** Visualisiert den DIP-48-Verbund aus Register-Adressbus (`RGA8–RGA1`), `DMAL`-Anforderungen an Agnus, die vier physischen **`L-R-R-L`-DMA-Kanäle**, ihre 6-Bit-Lautstärken (`0..64`), echte Chip-RAM-Wortlängen in Bytes (`lenWords * 2 B`), die exakte Samplefrequenz (`3.546.895 / period`) und das aktive CIA-A-`$BFE001`-LED-Filter.
* **Atari ST (`Ym2149`):** Macht den DIP-40-Baustein samt `BDIR/BC1/BC2`-Busprotokoll, IOA/IOB-Leitungen, den drei 12-Bit-Tonperioden, der 5-Bit-Rauschfrequenz-Tabelle (`NOISE_LUT_HZ` von `125.000 Hz` bis `4.032 Hz`), allen **zehn ASCII-Hüllkurvensymbolen (`YM_ENV_SHAPES`)**, aktiv-low-geschalteten Mixer-LEDs (im Ruhezustand sperrt `idleRegs[7] = 0xFF` alle sechs Gatter sauber) und Digidrum-Impulsen sichtbar.

## 26. Der *Scene-DJ* und das Effekte-Museum — 38 Demo-Effekte, zwei Fassungen und ein Regisseur mit Ohren

*Stand dieses Kapitels: v2.0.0.*

Ein Klick auf `START DEMO`, und der Analyseschirm wird zur Demo-Bühne. Regie führt der **Scene-DJ** ([`scene-dj.js`](../../js/visuals/scene-dj.js)). Er schichtet bis zu drei Effekte übereinander, Hintergrund, Boden und Vordergrund, wechselt sie aus, wenn es musikalisch passt, und treibt alles auf einen Höhepunkt zu. Sein Ensemble zählt **38 Effekte**: drei spielen auf allen Rechnern, dazu kommen elf nur für den C64, zwölf für den Amiga und zwölf für den Atari ST ([`registry.js`](../../js/visuals/dse/registry.js)). Viele ihrer Techniken kennen wir schon aus Kapitel 12c.

### Der DJ hört zu (`TrackMonitor` & `BeatClock`)

Eine Diskokugel reagiert auf Bass und pumpt bei jedem Flächenklang ziellos mit. Der Scene-DJ hat bessere Ohren. Anfangs las er nur die Chip-Register. Die sagen aber, was der Musik-Treiber verlangt, und nicht, was man davon hört. Seit v1.8.2 misst jeder Klangkern deshalb mit, wie laut jede Stimme wirklich aus dem Chip kommt, und der [`TrackMonitor`](../../js/visuals/dj/track-monitor.js) macht daraus dreierlei:

* **Anschläge:** Ein Pegel, der deutlich über seinen eigenen Nachklang steigt, ist ein neuer Ton. Jeder zählt als `SOFT`, `MEDIUM` (ab einem Drittel der vollen Stärke) oder `HARD` (ab zwei Dritteln), im Ganzen und für jede Stimme einzeln.
* **Takt:** Die [`BeatClock`](../../js/visuals/dj/beat-clock.js) findet Tempo, Schlag und Taktstrich. Bei `.mod` und `.xm` verrät ihr der Player die Zeile, die gerade spielt. Bei allen anderen Formaten sucht sie in den Anschlägen der letzten zehn Sekunden den Abstand, in dem sie sich wiederholen.
* **Lautheit:** Verglichen wird immer mit dem Stück selbst. Eine leise Aufnahme bewegt die Bühne genauso wie eine laute.

Viele Effekte ordnen ihre Teile den Stimmen des Chips zu. Man sieht dann, wer gerade spielt: drei Ketten aus Kugeln für die drei Stimmen des YM2149F, vier fallende Bänder für Paula.

### Die Dramaturgie (`TensionManager`)

Aus dem Gehörten formt der [`TensionManager`](../../js/visuals/dj/tension-manager.js) einen Spannungsbogen mit fünf Zuständen: `idle → playing → buildup → climax → afterglow`.

* **Spannung sammeln:** Lautheit, Schwung und Neuigkeit füllen einen Zähler von `0` bis `20`. Für die Neuigkeit liest der DJ weiterhin die Register: eine neue Wellenform im SID, ein Periodensprung in Paula, ein Rauschwechsel im YM2149F. Gezählt wird auf allen drei Rechnern gleich schnell, und im *Display Setup* lässt sich das Tempo halbieren oder verdoppeln (`SLOW / NORM / FAST`).
* **Auf die Eins warten:** Ist der Zähler voll, schlägt der Climax nicht irgendwo ein. Er wartet auf den nächsten Taktstrich, höchstens dreieinhalb Sekunden.
* **Ausklingen:** Die erste Hälfte der Zeit gehört dem Climax, die zweite dem `afterglow`, in dem die Spannung gleichmäßig auf null fällt.

### Farben, die es gab (`hardware-constraints.js`)

Beide Fassungen eines Effekts halten sich an die Palette ihres Rechners:

| System | Bildzeilen | Farben |
|---|---|---|
| **Commodore 64** | `200` | 16 feste Farben des VIC-II (`C64_PALETTE`) |
| **Commodore Amiga** | `256` (PAL) | 12 Bit, `4.096` Farben, dazu halbhelle im EHB-Modus (*Extra Half-Brite*) |
| **Atari ST** | `200` | 9 Bit, `512` Farben (`3` Bit je Rot, Grün und Blau) |

Halbdurchsichtige Farben gibt es nicht. Auch wer ein- oder ausblendet, rückt durch dunklere Farben derselben Palette oder löst das Bild in ein Punktmuster auf. Gezeichnet wird in ganzen Pixeln, die zusammen in einem einzigen Zug auf die Leinwand kommen ([`pixel-surface.js`](../../js/visuals/utils/pixel-surface.js)). Der [`StageManager`](../../js/visuals/dj/stage-manager.js) hält dazu den **50-Hz-Takt** eines PAL-Fernsehers, auch wenn der Monitor mit `60`, `120` oder `144 Hz` arbeitet. Wer mag, drosselt auf `25`, `16,7` oder `12,5 Hz`. Ein Schlag, der dabei zwischen zwei Bilder fällt, wird gemerkt und im nächsten nachgeliefert.

### Hätte das die alte Kiste geschafft?

Die richtige Palette macht noch keinen C64. Also haben wir nachgerechnet, für jeden Effekt und jeden Rechner, auf dem er spielt: Takte je Bild, Speicher, Sprites, Blitterzeit. Im Museum steht das Ergebnis als Schild daneben.

| Urteil | Bedeutung | C64 | Amiga | Atari ST |
|---|---|:---:|:---:|:---:|
| **`REAL`** | Der Originalrechner könnte es fast so zeigen | 6 | 10 | 10 |
| **`NEAR`** | Es ginge gröber, langsamer oder mit weniger Farben | 5 | 5 | 4 |
| **`FANTASY`** | So ginge es nicht, nur als viel einfacherer Verwandter | 3 | 0 | 1 |

Die ganze Rechnung samt Quellen steht in [`dse_hardware_feasibility.md`](../concepts/dse_hardware_feasibility.md). Sie ist überschlagen und nicht auf echten Maschinen gemessen.

### `EXACT`: dieselbe Idee mit den Mitteln von damals

Zu jedem Effekt gibt es eine zweite Fassung, **44** insgesamt, denn ein Effekt für alle drei Rechner braucht drei. Ein Exact-Effekt malt keine Pixel. Er schreibt in Bildspeicher und Register eines kleinen Modells, und nur dieses Modell malt: [`vic-screen.js`](../../js/visuals/dse/c64/exact/vic-screen.js) mit Farb-RAM, Zeichensatz und acht Sprites, [`ocs-screen.js`](../../js/visuals/dse/amiga/exact/ocs-screen.js) mit Bitplanes und Copperliste, [`shifter-screen.js`](../../js/visuals/dse/atari/exact/shifter-screen.js) mit 16 Farbregistern und Timer B. Was der Chip nicht kann, kann deshalb auch der Effekt nicht. Tests zählen nach, ob die Änderungen je Bild in die Rechenzeit gepasst hätten.

Die Taste `X` oder der Schalter `EXACT` auf der Bühne tauscht die Fassungen mitten im Stück. Exact-Effekte stapeln sich nicht, sie laufen nacheinander wie die Parts einer echten Demo. Ein Programm für den Originalrechner ist eine Exact-Fassung trotzdem nicht. Sie zeigt, wie eines aussehen könnte.

### Das Depot: jeder Effekt mit Schild

![Chiptunes Fantasy auf dem C64: oben die Border Rasters auf der Bühne, unten rechts der Reiter EFFECTS mit Erklärung, Fassung und Urteil](images/museum-effekte.png)

*Der Reiter `EFFECTS`: oben läuft der Effekt allein, darunter steht, wie er gemacht ist und was dem C64 dabei schwerfällt.*

Im Reiter **`EFFECTS`** des Archivs steht zu allem, was gerade läuft, eine Erklärung. `SHOW ALONE` oder die Taste `S` holt einen Effekt allein auf die Bühne, `<` und `>` führen zum nächsten, und unter **`STORIES`** warten die zwölf Geschichten aus Kapitel 12c, jede mit ihren Quellen. Wer genug gesehen hat, kommt mit `BACK TO SHOW` zurück. Denn der Normalfall bleibt die Show: drei Effekte übereinander, in voller Pracht, zur Musik.

### Das *Demo Museum*: dem Rechner in den Speicher schauen

Zwölf Effekte haben einen Ehrenplatz bekommen. Hinter der Taste **`MUSEUM`** liegt eine Halle mit zwölf kleinen Monitoren, aufgehängt an einer Zeitleiste von 1967 bis 1990. Auf jedem läuft sein Effekt, und zwar zu der Musik, die gerade spielt.

![Die Halle des Demo Museums: zwölf Monitore in zwei Reihen, darüber die Jahreszahlen von 1967 bis 1990](../screenshots/museum-hall.png)

Wer vor ein Exponat tritt, sieht es zweimal: links in der Fassung von *Chiptunes Fantasy*, rechts als *Exact*, dazwischen ein Schieber. Beim Boing Ball geht die Trennlinie mitten durch den Ball, und er passt trotzdem zusammen.

Der schönste Knopf ist der **Röntgenblick**. Weil jeder Exact-Effekt in das Modell eines Grafikchips schreibt, können wir zeigen, was dort wirklich steht: in Blau der Bildspeicher, in Orange die Sprites und der Ausschnitt, den der Amiga gerade anzeigt, am Rand die Farbregister, Zeile für Zeile. Plötzlich sieht man, wovon Kapitel 12c nur erzählt hat. Der Speicher unter den Rasterbalken ist leer. Das wabernde Logo steht kerzengerade. Die Kefrens Bars sind ein einziger Streifen.

![Der Boing Ball unter dem Röntgenblick: Der Ball steht still im Speicher, ein oranger Rahmen zeigt den sichtbaren Ausschnitt](../screenshots/museum-boing-ball.png)

*Der Ball bewegt sich gar nicht. Was springt, ist der orange Rahmen.*

Wer die Musik anhält, hält auch das Bild an und kann in Ruhe nachsehen. Und wer sich lieber führen lässt, startet den **Rundgang**: zehn Minuten, zwölf Exponate, mit Untertiteln, am besten im Vollbild. Zu jedem Exponat spielt ein Stück, das zu ihm gehört. Zum Drehzoomer ist es *Elekfunk* aus *Arte*, jener Demo, in der *„Sanity invented“* steht.

Eine alte Bekannte haben wir unterwegs in den Ruhestand geschickt. Die **`LimitBar`** ([`limit-bar.js`](../../js/visuals/dse/universal/limit-bar.js)), die in früheren Ausgaben dieses Buches am Bildrand die Spannung anzeigte, ist ab Werk aus. Im *Display Setup* lässt sie sich wieder einschalten.

## 27. Elektronenstrahl und Kalibrierungsdeck — *CRT Shadow Mask*, `100-Hz`-Oszilloskop & `4096-Punkt`-FFT

Im Labor-Modus (bevor der Scene-DJ startet) arbeiten hinter einer gemeinsam genutzten WebGL-Röhrenfront zwei klassische Messinstrumente Hand in Hand:

### WebGL-1 *CRT Shadow Mask* in linearem Licht (`crt-shadow-mask.js`)

Die Röhrensimulation ([`crt-shadow-mask.js`](../../js/visuals/components/crt-shadow-mask.js)) arbeitet durchgängig im **linearen Lichtraum (`Gamma 2.0`)**, damit Phosphor-Additionen und Strahlüberblendungen physikalisch stimmen:

1. **Geometrie & Videobandbreite:** Ein leichter Barrel-Shader rundet Ecken und Röhrenfläche; je Farbkanal simuliert ein 3-Tap-Gauß-Filter (zwei bilineare Texturzugriffe) die horizontale Bandbreitenbegrenzung alter Monitore, während eine **radiale R/B-Konvergenzdrift** die Farbränder echt verschiebt statt zu verwischen.
2. **Halation ohne Ring-Geister:** In Qualitätsstufe `HIGH` speist ein verkleinerter **4:1-Box-FBO-Pass** das echte Glas-Streulicht (*Halation*) zurück in den Hauptpass.
3. **Spot-Blooming & subpixel-gerastete Masken:** Bei hoher Strahlstrom-Energie laufen Stege (`MASK_DEPTH_AT_FULL_BEAM = 0,17`) und Zeilenlücken (`SCAN_DEPTH_AT_FULL_BEAM = 0,18`) realistisch zu; drei exakt auf volle Gerätepixel gerastete Maskentypen stehen bereit — **Staggered Slot** (Schlitzmaske), **Delta** (Hex-Lochmaske) und **Aperture Grille** (Streifenmaske im Trinitron-Stil) — jeweils analytisch geglättet und energieerhaltend auf Mittelwert `1` normiert, abgeschlossen von einer `cos^4`-Vignette, leichtem Glasschimmer und `±0,5-LSB`-Dithering.

Im Kalibrierungsmenü wählt der Nutzer zwischen **vier GPU-Stufen (`OFF`, `LOW`, `MED`, `HIGH`)** (oder automatischem CSS-Fallback) sowie werkseitigen Monitorprofilen (`AUTO SYS` ordnet dem C64 den **`1702 COMP`**-Look, dem Amiga den **`1084S RGB`**-Monitor und dem Atari ST den scharfen **`TRINITRON`**-Raster zu). Gleichzeitig deckelt [`visualizer.js`](../../js/visuals/visualizer.js) die HiDPI-Zeichenfläche auf maximal `2×` und **`1.920 px`** Breite, während der `EcoMode` im Hintergrund Ressourcen schont.

### `100-Hz`-Phosphor-Oszilloskop & `4096-Punkt`-VFD-Spektrumanalyzer

* **PCM-Phosphor-Oszilloskop ([`oscilloscope.js`](../../js/visuals/components/oscilloscope.js)):** Zeichnet keinen sterilen 60-Hz-Polylinienzug, sondern einen echten Kathodenstrahl mit **Z-Achsen-Geschwindigkeitsmodulation** (*Dwell-Time*: Langsame Flanken brennen heller in den Phosphor als schnelle Sprünge), zweistufigem Nachleuchten (**`P31`-Grün**, **`P11`-Cyan**, **`AMBER`** oder Systemfarbe) mit bildratenunabhängigen Abklingkurven, Glas-Bloom, geätztem Raster (*Graticule*), Kathodenfunken (`SPARKS`/`SPOT`) und einem **64-Punkt-MSE-Korrelations-Trigger** (`AUTO`/`FREE`, Hysterese `0,0008` bzw. `8 %` Spitzenpegel). Durch `MIN_STEP_SECONDS = 0,01` aktualisiert sich der Sweep mit bis zu **`100 Hz`** (alle `10 ms`) — sauber entkoppelt von der Bildwiederholrate des Monitors!
* **`4096-Punkt`-FFT-Analyzer ([`fft-analyzer.js`](../../js/visuals/components/fft-analyzer.js)):** Ab Bin 1 (ohne DC-Verfälschung) interpoliert ein `Web Audio AnalyserNode` mit **`fftSize = 4096`** ([`audio-controller.js`](../../js/audio/audio-controller.js)) den Bereich von **`45 Hz` bis `12.000 Hz`** logarithmisch exakt auf **`48` segmentierte VFD/CRT-Anodensäulen** (`30-Hz`-Abtastrate) samt nachleuchtenden Trails und Peak-Hold-Retikeln.

### Das Kalibrierungsdeck (`DisplaySetupDialog` & `DisplaySettings`)

Über [`display-setup-dialog.js`](../../js/ui/display-setup-dialog.js) und [`display-settings.js`](../../js/visuals/display-settings.js) wandern alle Einstellungen geclampt und persistent in `localStorage` (`chiptunes-fantasy.display-settings.v1`) über drei Registerkarten:
* **CRT:** `MASK`, `SCAN (1X/2X)`, `GPU (OFF..HIGH)`, Presets & 9 kalibrierte Fader (`Pitch`, `Depth`, `Scanlines`, `Beam Blur`, `Halation`, `R/B Drift`, `Tube Curve`, `Vignette`, `Contrast`).
* **OSZILLOSKOP:** `V/DIV GAIN (0,50–2,50×)`, `TIMEBASE (8–36 ms)`, `PERSISTENCE`, `PHOSPHOR GLOW`, `GRATICULE`, `BEAM FX`, `TRIGGER` und `PHOSPHOR`.
* **EMULATION & TIMING:** `DSE RATE (50 / 25 / 16,7 / 12,5 Hz)`, `TENSION (SLOW / NORM / FAST)`, `LIMIT BAR (ON / OFF)` sowie den ausdrücklich als explorativ geführten Regler **`SID TEMP (15–75 °C)`**, der exklusiv im C64-Modus die experimentelle Halbleiter-Temperaturdrift steuert.

## 28. Das *Digital Museum* — 255 historische Exponate zwischen Konzerthalle und forensischem Archiv

Technik ohne Repertoire bleibt ein lebloser Schaltplan. Über [`tracks/index.js`](../../tracks/index.js) und [`js/content/museum.js`](../../js/content/museum.js) verwandelt *Chiptunes Fantasy* (Stand v1.6.9 / Dezember 2026) die drei Browser-Emulatoren in ein kuratiertes **Digital Museum** mit insgesamt **255 einzeln kommentierten Stücken** über alle drei Heimcomputer hinweg:

| System | Kuratierte Exponate | Unterstützte Echtzeit-Formate | Klangmischpult-Pegel (`audio-controller.js`) |
|---|---:|---|---|
| **Commodore 64 (SID)** | **67** | `.sid` (`PSID`, `RSID`, Multi-SID, PAL/NTSC) | `sidGain = 0,90` (auf `masterGain = 0,85`) |
| **Commodore Amiga (Paula)** | **73** | `.mod`, `.xm`, `.hipc`, `.coso`, `.hip` (`HIP68K`) | `paulaGain = 0,85` |
| **Atari ST (YM2149F)** | **115** | `.ym` (`YM3/5/6`, `YMT1/2`), `.sndh` (68000-Replay) | `ymGain = 0,88` |
| **Gesamtkatalog** | **255** | **100 % Echtzeit-Synthese** | Über `MasterDSPProcessor` (`−0,35 dBFS` Limiter) |

Jeder Eintrag verbindet das ausführbare Binär- oder Registerfile mit einer eigenen **Museums-Akte** (Komponist, Erscheinungsjahr, Herkunfts-Spiel oder Demo, technische Eigenheiten wie Jochen Hippels `COSO`-Trick, Hubbard-Wavetables oder `MFP`-Sync-Buzzer) und transparenten Quellennachweisen (z. B. [`tracks/atari/SOURCES.md`](../../tracks/atari/SOURCES.md)). Eine gewichtete Echtzeit-Suche (`searchTracks` mit Diakritika-Normalisierung über Titel, Pfad und Komponisten-Metadaten) sowie eine Ordnernavigation (`getTracklistEntries`) machen den gesamten Katalog zwischen klassischer Jukebox, DJ-Showcase und forensischem Klanglabor jederzeit blitzschnell zugänglich.

---

# Siebter Teil: Was wir heute wissen — und was nicht

## 29. Drei Arten von Wahrheit

Wer über historische Computer-Emulation schreibt, tut gut daran, über alle drei Säulen hinweg drei Ebenen von „Richtigkeit“ sauber auseinanderzuhalten:

1. **Digitale Vertragswahrheit:** Zählt der SID-Phasenakkumulator mit 24 Bit und greift `STA $D418` wirklich erst im vierten Takt? Übernimmt Amiga-Paula einen neuen Startzeiger (`AUDxLCH/LCL`) erst beim Nulldurchgang des Wortzählers `AUDxLEN` mit dem kalibrierten `50-Hz`-CIA-Takt (`14.188`)? Takten im YM2149F der `/8`-Prescaler, das 17-Bit-LFSR und der 32-Stufen-HEG synchron zum 2-MHz-Bus (`$FFFF8800/$FFFF8802`)? Solche Regeln lassen sich durch deterministische Einheitstests zweifelsfrei beweisen.
2. **Referenzmodell- & Messkurven-Übereinstimmung:** Wie nah liegen unsere Filter-, Resampler- und Analogmodelle an etablierten externen Referenzen? Beim C64 ergibt das reproduzierbare Dezibel- und STFT-Werte gegen `libresidfp` (`1,876 dB` Medianfehler über 639 `EXT-IN`-Punkte; *Commando* `0,887454` und *Arkanoid* `0,863779`), beim Amiga die spektrale und bitgenaue Prüfung gegen **UADE** sowie das vermessene A500-Butterworth-Modell (`4.421 Hz` / `3.090 Hz`), und beim Atari ST die Charakterisierung gegen **ST-Sound**, **Hatari** und die zweistufige Polyphase-Dämpfung (`−98,9` bis `−103,0 dB`) inklusive `YM2149_MIX32` und `StfOutputRC`. Dennoch vergleicht jede Software-Referenz immer nur **ein mathematisches Modell mit einem anderen**.
3. **Physische Hardware-Wahrheit:** Wie verhalten sich unsere WebAudio-Worklets im Vergleich zu einer repräsentativen Stichprobe realer, unterschiedlich gealterter Mainboards — etwa C64 `ASSY 250407` vs. `250469` (6581 R2/R3/R4AR vs. 8580), Amiga 500 vs. gerecaptes A1200 unter voller Blitter-/Chip-RAM-Buslast oder Atari 520STFM/1040STF nach einem Mitsumi-Netzteil-Recap samt Streuung von `R8`/`C10`?

Die Emulations-Spezifikationen in *Chiptunes Fantasy* liefern starke, nachprüfbare Belege auf den ersten beiden Ebenen — und benennen offen, wo die dritte Ebene beginnt.

## 30. Die offenen Kapitel der Forschung

Eine ehrliche technische Biographie verschweigt nicht, welche Fragen noch auf künftige Forscher und Releases warten:

* **MOS 6581 / 6510 (Commodore 64):**
  * **Analoge Physik kombinierter Wellenformen:** Die Wired-AND-Baseline im Exact-Pfad ist klar dokumentiert; die komplexe, frequenz- und exemplarabhängige Ladungsverteilung auf dem realen NMOS-Wellenformbus erfordert systematische Oszilloskop-Messreihen an physischen ICs.
  * **Mehrstufige DAC- und VCA-Nichtlinearitäten & ein Exact-8580-Pfad:** Gleichspannungsversatz, R-2R-Leiterfehler auf 6581 R2/R3/R4AR sowie ein eigenständiger, ebenso streng gegen reale Chips vermessener `Exact-8580`-Pfad (getrennt vom künstlerischen `sid-fantasy`-Studio-Kern) bleiben eigene Forschungsfelder.
  * **Lückenlose 6510-Grenz-Opcodes:** Neben allen verifizierten DMA-/RMW-/Illegal-Timing-Fällen für Musiktreiber stellt die vollständige Zyklus-Simulation sämtlicher instabiler Opcodes (`ANE`/`LXA` usw.) eine eigenständige CPU-Disziplin dar.
* **MOS 8364 Paula (Commodore Amiga):**
  * **Chip-RAM-DMA-Buskonkurrenz & Analogtoleranzen:** Wenn Grafikdemos sechs Bitplanes, Copper-Listen und aktive Blitter gleichzeitig fahren, treten DMA-Stalls und Verknappungen im gleichen Speicherbus auf, die in reinen Audio-Worklets abstrahiert sind; zudem unterscheiden sich Operationsverstärker-Streuung und Kondensatoralterung zwischen A500-, A600- und A1200-Revisionen.
* **Yamaha YM2149F & 68000-Replayer (Atari ST):**
  * **Taktzyklus-exakter 68000-Prefetch & STE-DMA-Audio:** Unser begrenzter 68000-Replayer in `sndh-exact.js` taktet gewichtete Befehlszyklen in 4-Takt-Busquanten für YM2149/MFP-Kompositionen und lehnt nicht emulierte STE-DMA-/MicroWire-Hardware kontrolliert ab; ein kompletter Bus-Prefetch mit Video-Waitstates sowie reale Bauteil-Streuungen von `Q1`/`C10` auf der Atari-STF-Platine bleiben spannende Ausbaustufen.

## 31. Das Fundament steht

Vom ersten C64-Meilenstein in Version **1.5.0** — damals **50 automatisierte SID-Tests** ohne einen einzigen Fehler — ist *Chiptunes Fantasy* bis zur Drei-Säulen-Ausgabe (**v1.6.9** bis **v1.7.3**) zu einem ausgewachsenen Labor herangewachsen:

* **Drei eigenständige Echtzeit-Taktdomänen** (`985.248 / 1.022.727 Hz`, `3.546.895 Hz`, `2.000.000 / 2.457.600 Hz`) in zehn Zero-Allocation-`AudioWorkletProcessor`-Kernen (`sid-*`, `paula-*`, `ym-*`, `sndh-exact`) hinter einem gemeinsamen Master-DSP (`bs2b`-Crossfeed + `1,0-ms`-Lookahead-Limiter).
* **Über hundert automatisierte Testdateien (`test/*.test.mjs`)** plus Prüf- und Renderwerkzeuge (`tools/*.mjs`, `tools/*.py`), die digitale Verträge, Resampler, CPU/CIA/68k-Logik, DSE-Regelkonformität, CRT-Shader und Oszilloskop automatisch überwachen. Dabei gilt das ehrliche Prinzip der **Hash-Verankerung**: Verändern physische Kalibrierungsschritte (wie `v1.7.2` mit `YM2149_MIX32` und `StfOutputRC` oder erweiterte `v1.7.3`-Telemetry und In-Place-SNDH-Loops) gewollte Wellenformen, schlagen historische Hash-Anker bewusst so lange Alarm, bis die neuen Referenzartefakte geprüft und neu festgeschrieben (*re-pinned*) wurden — lieber ein ehrlicher Alarm als ein schweigender Selbstbetrug.
* **Ein lebendiges Labor im Browser:** Wer heute auf *Living Silicon*, die Live-`TRACK_TELEMETRY`-Badges, die 38 palettenreinen Demo-Effekte mit ihren Exact-Fassungen oder das `100-Hz`-Phosphor-Oszilloskop blickt, hört drei Computer-Generationen nicht nur — er sieht jedem einzelnen Register bei der Arbeit zu.

---

# Epilog: Warum das alte Silizium immer noch singt

Vielleicht liegt das Geheimnis dieser Ära genau darin, dass keiner dieser drei Soundchips jemals ein steriles, vollkommenes Bauteil war.

Der MOS 6581 war das Werk eines vierundzwanzigjährigen Musikers und Ingenieurs, der innerhalb von fünf Monaten in Norristown versuchte, seine Liebe zu analogen Synthesizern auf ein Stück ungebändigtes NMOS-Silizium zu retten. Paula trug Jay Miners und Glenn Kellers radikalen Traum aus Los Gatos in sich, aus knapper Speicherbandbreite über vier DMA-Kanäle echte akustische Luft schöpfen zu lassen. Und der Yamaha YM2149F war eigentlich nur ein bescheidener dreistimmiger Rechteck- und Hüllkurvenbaustein aus einer früheren Computergeneration — bis junge Coder in Europa ihn mit MFP-Timern so hart an seine Grenzen zwangen, dass er Schlagzeug spielte, Akkorde sang und wie ein analoger Synthesizer knurrte.

Weil das Silizium Ecken, Kanten und harte Grenzen hatte, schuf es einen unverwechselbaren Charakter. Und weil weder eine `.sid`-, noch eine `.hipc`-, `.mod`- oder `.sndh`-Datei bloße Konserven-Wellenformen sind, sondern ausführbare Partituren aus Maschinencode, Registerfolgen und Echtzeit-Ideen, altern diese Werke nicht wie ein brüchiges Magnetband.

Jedes Mal, wenn im Browser der 6510 an seiner `INIT`-Adresse erwacht, wenn Paula das erste 16-Bit-Samplewort über Fat Agnus einliest oder wenn ein 68000-Treiber auf `$FFFF8800` das erste Rechteck-Register des YM2149F beschreibt, geschieht wieder dasselbe kleine Wunder wie in den achtziger Jahren: Aus einer Handvoll Bytes, aus Takt und Zustand, wird im selben Augenblick lebendige Musik.

Der SID singt zweimal — und mit ihm singen Paula und der Yamaha YM2149F.

*Von Nerds für Nerds.*

---

# Anhang A: Die Reise eines Takts über alle drei Architekturen

Während auf den ersten Blick derselbe Web-Audio-Lautsprecher am Ende steht, nimmt ein einzelner Musikmoment bis zum Ausgang des Browsers drei völlig eigene Wege:

| Schritt | **C64 (`MOS 6581/8580 SID`)** | **Amiga (`MOS 8364 Paula`)** | **Atari ST (`Yamaha YM2149F`)** |
|---|---|---|---|
| **1. Container lesen** | `PSID`/`RSID`: Load-, Init- & Play-Adressen, PAL/NTSC-Flag (`applyClockSystem`), Multi-SID-Adressen | `.mod`/`.xm` (Patterns + Samples) oder `.hip`/`.hipc`/`.coso` (68k-Replayer + Samplebank) | `.ym` (`YM3/5/6`, `YMT1/2` inkl. MFP-Metabits) oder `.sndh` (`Init/Exit/Play`-68k-Code, ICE! 2.4) |
| **2. Taktdomäne** | **`985.248 Hz` (PAL)** oder **`1.022.727 Hz` (NTSC)** Lockstep | PAL Color-Clock **`3.546.895 Hz`** (`4×` Oversampling intern, z. B. `192 kHz`) | **`2.000.000 Hz`** PSG-Lockstep (`/8`-Prescaler `250 kHz`) + **`2.457.600 Hz`** MFP |
| **3. Steuer-Engine & Timing** | 6510 CPU + CIA 1/2 + VIC-II (`40`-Takt-Badlines, Cycle-4-Store, RMW Dummy Write, `$FFD0`-IRQ) | `.mod`/`.xm`-Sequencer, `COSO`-VM (`14.188`-CIA = `49,9985 Hz`) oder `HIP68K`-Raster-VM | `YM6Effects`-MFP-Phasenzähler, `YMTPlayer` oder bounded `SndhMachine` (68k + Bus-Quanten) |
| **4. Register- & Bus-Commit** | `$D400–$D418` (+ PlaySID DMA ab `$D41D` oder Extra-SIDs) | `AUDxLCH/LCL`, `AUDxLEN` (Wörter), `AUDxPER`, `AUDxVOL` (Latch-on-Wrap durch Agnus), `ADKCON` | Schreibzugriff auf `$FFFF8800` (Reg-Select) & `$FFFF8802` (Daten) bzw. Frame-Dump (`R13=$FF` skip) |
| **5. Klangsynthese & Analogstufe** | 24-Bit-Phase, 12-Bit-Waves + Wired-AND, 15-Bit-ADSR, 2× ZDF-Filter (639-Punkt-Fit), `16 Hz` C13 | 4× ZOH-PCM (`L-R-R-L`, `3,5 %` Crosstalk), `4.421 Hz` RC + durchlaufendes `3.090 Hz` LED-Filter | 3×12-Bit-Rechteck, `125 kHz` 17-Bit-LFSR, 32-Stufen-HEG, `YM2149_MIX32` (`1 kΩ`), `StfOutputRC` (`C10`) |
| **6. Resampling auf Host-Rate** | **Zweistufiger Kaiser-Sinc** (`81 + 297` Taps @48k / `91 + 493` @44,1k, `≥ 96 dB`) | **255-Tap Blackman-Sinc-FIR** (`fc = 20 kHz`) ab `4×`-Rate | **Zweistufiger Polyphase-Resampler** (`−98,9` bis `−103,0 dB`) + `15,9 kHz / 25 Hz`-Filter |
| **7. Charakter-Weiche** | *Exact* (Mono `6581 R3`), *Fantasy Studio* (`8580`, 20-kHz-Airband, `48 Hz` Sub), *Blade Runner v1.1* (`CS-80`, `Lexicon 224`) | *Exact* (6-Bit PWM + LED-Filter), *Fantasy Studio* (`14-Bit Hermite`, `cos/sin`, Schroeder-Hall) | *Exact* / *SNDH Exact*, *Fantasy Studio* (`PolyBLEP`, Sweeps), *Blade Runner v2.5* (`CS-80`, `Dimension-D`, `Lexicon 224`) |
| **8. Master-DSP & A/V-Sync** | Alle Worklets -> `MasterDSPProcessor` (`bs2b` `700 Hz/1 kHz` Crossfeed + `1,0-ms` Lookahead Limiter `-0,35 dBFS`) & 48-Bit-Audioframe-Sync (`VisualSnapshotQueue`) für *Living Silicon* + *Scene-DJ* | ← | ← |

---

# Anhang B: Kompakte Register- & Pinout-Spickzettel aller drei Chips

### 1. MOS 6581 / CSG 8580 SID (Commodore 64 · DIP-28)

* **Stimmen-Register (`$D400–$D406` = V1, `$D407–$D40D` = V2, `$D40E–$D414` = V3):**
  * `+0 / +1`: `FREQ LO / HI` (16-Bit-Phaseninkrement: $f_{\text{out}} = F_n \cdot f_{\text{clk}} / 2^{24}$)
  * `+2 / +3`: `PW LO / HI` (12-Bit-Pulsbreite, `0..4095`)
  * `+4`: `CONTROL` (`Bit 7` Noise, `6` Pulse, `5` Saw, `4` Tri, `3` Test, `2` RingMod, `1` Sync, `0` **Gate**)
  * `+5 / +6`: `ATTACK / DECAY` (`7:4` / `3:0`) und `SUSTAIN / RELEASE` (`7:4` / `3:0`)
* **Filter, Lautstärke & Read-Only (`$D415–$D41C`):**
  * `$D415 / $D416`: 11-Bit Filter `CUTOFF` (`$D415` Bits `2:0`, `$D416` Bits `10:3`)
  * `$D417`: `RES` (`7:4`) + Filter-Routing (`3` EXT IN, `2` V3, `1` V2, `0` V1)
  * `$D418`: Filter-Mode & Volume (`7` 3OFF, `6` HP, `5` BP, `4` LP, `3:0` Master-Volume + Digidrum)
  * `$D419–$D41C` (Read): `POTX`, `POTY`, `OSC3`, `ENV3` *(PlaySID-Erweiterung ab `$D41D`)*
* **DIP-28 Kern-Pins:** `1–4` (`CAP1A/B`, `CAP2A/B`: `470 pF` 6581 / `22 nF` 8580) · `6` `PHI2` · `7` `R/W` · `8` `/CS` · `9–13` `A0–A4` · `15–22` `D0–D7` · `23–24` `POTY/POTX` · `25` `+5V VCC` · `26` `EXT IN` · `27` `AUDIO OUT` · `28` `+12V / +9V VDD`

### 2. MOS 8364 Paula (Commodore Amiga · DIP-48)

* **Globale DMA-/Interrupt-/Modulationsregister:**
  * `$DFF096` `DMACON` (Write; Read `$DFF002`): `Bit 15` = **`SET/CLR`**, `Bit 9` = `DMAEN`, `Bits 3:0` = `AUD3..0EN`
  * `$DFF09A / $DFF09C` `INTENA / INTREQ`: `Bits 10:7` = Audio-IRQ Kanal `3..0`
  * `$DFF09E` `ADKCON`: Hardware-AM (`Bits 3:0`) & -FM (`Bits 7:4`) von Kanal `n` auf Kanal `n+1`
* **Vier PCM-Kanäle (`CH0: $DFF0A0`, `CH1: $DFF0B0`, `CH2: $DFF0C0`, `CH3: $DFF0D0` · Stereo `L-R-R-L`):**
  * `+0x00 / +0x02` `AUDxLCH / AUDxLCL`: Wortausgerichteter Startzeiger im Chip-RAM (`Latch-on-Wrap`!)
  * `+0x04` `AUDxLEN`: Sample-Länge in **16-Bit-Wörtern** (`Byte-Länge / 2`)
  * `+0x06` `AUDxPER`: 16-Bit-Periode ($f_s = 3.546.895 / \text{PER}$ PAL; DMA-Untergrenze `~124` ≈ `28,6 kHz`)
  * `+0x08` `AUDxVOL`: 6-Bit-PWM-Lautstärke (`0..64`) · `+0x0A` `AUDxDAT`: 16-Bit-DMA-Wortpuffer
* **Hardware-Filter-Switch (`CIA-A`):** `bset #1,$bfe001` (Power-LED dunkel -> `3,09 kHz` LED-Filter aus) / `bclr #1,$bfe001` (Filter aktiv)
* **DIP-48 Kern-Pins:** `12` `DMAL` (DMA-Request an Agnus) · `13–15` `IPL0–2` · `16–18` `INT2/3/6` · `19–26` `RGA8–RGA1` (Registerbus) · `28–29` `CCK / CCKQ` (`3,55 MHz`) · `30` `AUDB` (Rechts: Ch 1+2) · `31` `AUDA` (Links: Ch 0+3) · `34` `ANAGND`

### 3. Yamaha YM2149F SSG (Atari ST · DIP-40)

* **Atari-ST-Buszugriff:** `$FFFF8800` (Register-Select `0..15` schreiben / Register lesen), `$FFFF8802` (Datenwert schreiben)
* **PSG-Registerkarte (`R0–R15`):**
  * `R0–R5`: 12-Bit-Tonperioden Kanal `A (R0/1)`, `B (R2/3)`, `C (R4/5)` ($f = f_{\text{clk}} / (16 \cdot \text{TP})$, unter `/SEL = Low`: intern `Clock / 2`)
  * `R6`: 5-Bit Rauschperiode (`17-Bit LFSR`, `0..31`)
  * `R7` (`MIXER`, **Aktiv-Low**): `Bits 2:0` Tone `C..A` Aus (`1 = Aus`), `Bits 5:3` Noise `C..A` Aus, **`Bits 7:6` Port B/A Ausgang (beide auf `1` halten — schützt Floppy/I/O!)**
  * `R8–R10`: Amplitude `A / B / C` (`Bit 4` = Hardware-Hüllkurve aktiv, `Bits 3:0` = 4-Bit-Pegel; `32` HEG-Stufen)
  * `R11 / R12`: 16-Bit Hüllkurvenperiode `EP` · `R13`: Hüllkurvenform (`CONT/ATT/ALT/HOLD`; jedes Beschreiben startet die Kurve neu — `.ym` kodiert „nicht anfassen“ als `$FF`)
  * `R14 / R15` (`IOA / IOB`): Floppy Side/Drive Select, Centronics Strobe, RS232 (`RTS`/`DTR`) — im `.ym5/.ym6`-Stream als virtuelle MFP-Effektslots genutzt
* **DIP-40 Kern-Pins:** `3` `ANALOG CH B` · `4` `ANALOG CH A` · `38` `ANALOG CH C` · `6–13` `IOB7..0` · `14–21` `IOA7..0` · `22` `CLOCK (2,0 MHz)` · `26` `/SEL` · `27` `BDIR` · `28` `BC2` · `29` `BC1` · `30–37` `DA7..0`

---

# Anhang C: Erweitertes Glossar für neugierige Nerds

**ADKCON (`$DFF09E`)**  
*Audio/Disk Control*: Register des Amiga-Paula-Chips, mit dem ein Audiokanal hardwaremäßig die Lautstärke (AM) oder Periode (FM) seines Folgerkanals (`0→1→2→3`) moduliert.

**ADSR & Hard Restart (HR)**  
*Attack, Decay, Sustain, Release*: die vier zeitlichen Abschnitte der Lautstärkehüllkurve im SID. Um den 15-Bit-ADSR-Verzögerungsbug zu umgehen, entladen C64-Musiktreiber die Hüllkurve oft ein bis zwei Frames vor einer neuen Note kontrolliert auf null (*Hard Restart*).

**Agnus & `DMAL`**  
Der zentrale DMA- und Speicher-Coprozessor des Amiga. Da Paula keinen eigenen Adresszähler auf den RAM-Bus legt, fordert sie fehlende Samplewörter über den seriellen Pin `DMAL` direkt bei Agnus an.

**Arpeggio**  
Das blitzschnelle Nacheinanderspielen der Einzeltöne eines Akkords (oft im 50-Hz-Bildwechseltakt), sodass auf einer einzigen Spur der Eindruck von Mehrstimmigkeit entsteht.

**AudioWorklet**  
Moderne Web-Audio-Schnittstelle, die DSP- und Emulationscode in einem dedizierten Echtzeit-Audio-Thread unabhängig von der Benutzeroberfläche ausführt.

**Badline (RDY-Stall)**  
Jede achte Rasterzeile im sichtbaren Bildbereich des C64, in der VIC-II zusätzliche Videodaten holt und den 6510 über `RDY` für rund 40 Takte anhält.

**`BDIR / BC1 / BC2`**  
Drei aus General-Instruments CP1610-Welt stammende Bus-Kontrollpins des YM2149F, die bestimmen, ob `DA0–DA7` im Ruhemodus verharren, eine Registeradresse latchen, lesen oder schreiben.

**`bs2b` (Bauer Stereo-to-Binaural Crossfeed)**  
Nach Boris Mihailov benannte Kopfhörer-Überblendung im `MasterDSPProcessor` (`700-Hz`-Crossfeed-Tiefpass + kompensierendes `1.000-Hz`-Direct-High-Shelf), die unnatürliche Hart-Links/Hart-Rechts-Trennung z. B. bei Amiga-`L-R-R-L`-Modulen angenehm räumlich einbettet.

**CIA 6526 (C64) & 8520 (Amiga)**  
*Complex Interface Adapter*: Ein-/Ausgabe- und Timer-Baustein in beiden Commodore-Welten — beim C64 für hochfrequente Sample-/Raster-IRQs, beim Amiga unter anderem für den präzisen `50-Hz`-Musik-Takt (`14.188`) und das Schaltbit des Power-LED-Filters (`CIA-A $BFE001`).

**COSO / HIPC / HIP68K**  
Von Jochen Hippel (*Mad Max*) geschaffene kompakte Amiga-Treiberformate und 68000-Musikroutinen (bekannt aus *Dragonflight*, *Wings of Death* und *Amberstar*).

**DC-Blocker / Ausgangskopplung**  
Hochpassfilter (z. B. `16 Hz` über `C13` auf der C64-Platine bzw. `25 Hz` im Atari-Analogpfad), das Gleichspannungsversatz entfernt, ohne den musikalischen Tiefbass abzuwürgen.

**Digidrums (`$D418`, PWM & YM-Log-DAC)**  
Digitale Schlagzeugklänge auf reinen Synthesizerchips — auf dem C64 durch tausendfache `$D418`-Lautstärkesprünge oder PWM, auf dem Atari ST durch Timer-gesteuerte 4-Bit-Schreibzugriffe über eine nichtlineare Log-DAC-Lookup-Tabelle in `R8–R10`.

**DSE (Demo-Scene-Element)**  
Ein Effekt des *Scene-DJ*, gezeichnet nur mit den Farben des jeweiligen Rechners und ohne halbdurchsichtige Flächen. Jeder hat zwei Fassungen: *Chiptunes Fantasy* für die Show und *Exact* mit den Mitteln des Originals (Kapitel 26).

**DYCP**  
*Different Y Character Position*: Lauftext, in dem jeder Buchstabe seine eigene Höhe hat. Älteste Spur im Juni 1986 (Kapitel 12c).

**Hard Sync**  
Harte Phasensynchronisation im SID, bei der ein Oszillator den Phasenzähler seines Nachbarn bei jedem eigenen Umlauf auf null zwingt — berühmt für schreiende Lead-Klänge.

**HEG (`YM2149` Hardware Envelope Generator)**  
Gemeinsamer 16-Bit-Hüllkurvenzähler (`R11–R13`), der beim Yamaha YM2149F im Unterschied zum 16-stufigen GI AY-3-8910 intern volle **32 Amplitudenschritte** für seidige Dreieck- und Sägezahn-Buzzer erzeugt.

**Hot Path (Zero Allocation)**  
Der tausendfach pro Sekunde durchlaufene Kern der Audio- und Grafikberechnung, in dem keine neuen Speicherobjekte erzeugt werden dürfen, um Aussetzer durch die *Garbage Collection* zu vermeiden.

**`IOA / IOB` (YM2149-Floppy-Falle)**  
Die beiden 8-Bit-Allzweckports des Yamaha YM2149F, über die Atari im ST Systemleitungen wie Floppy-Laufwerk/Disk-Seite und serielle Handshakes verdrahtete — weshalb das unbedachte Überschreiben von `R7` (Bits 6/7) das Diskettenlaufwerk lahmlegt.

**LED-Filter (`$BFE001`)**  
Das schaltbare `~3,09-kHz`-Butterworth-Tiefpassfilter zweiter Ordnung auf frühen Amiga-Platinen, gekoppelt an die Helligkeit der grünen Power-LED (in `paula-exact.js` kontinuierlich im Hintergrund aktiv gegen Schaltknackser).

**Lexicon-224 Hadamard FDN**  
Ein in den *Blade-Runner*-DSP-Kernen verwendetes vierkanaliges *Feedback Delay Network* auf Basis einer orthonormalen 4×4-Hadamard-Matrix mit `19 ms` Pre-Delay für räumlichen Analog-Hall.

**LFSR**  
*Linear-Feedback Shift Register*: Rückgekoppeltes Schieberegister für deterministisches Pseudozufallsrauschen (`23-Bit` im SID, `17-Bit` mit `125-kHz`-Basis im YM2149F).

**MFP MC68901**  
*Multi-Function Peripheral*: Der mit `2,4576 MHz` (Timers) getaktete Zusatzbaustein des Atari ST, mit dessen Interrupts die Demoszene dem YM2149F Digidrums, SID-Voices und Sync-Buzzer entlockte.

**MOS 6581 / CSG 8580 / MOS 6582**  
Die beiden großen Baureihen des SID: der frühe `+12V`-NMOS-Chip **6581** (R1–R4AR) mit markanten Nichtlinearitäten und der ab 1987 im C64C verbaute `+9V`-HMOS-II-Chip **8580** (bzw. **6582**).

**MOS 8364 Paula**  
Der 48-polige Custom-Sound-, Floppy- und UART-Chip des Amiga mit 4 DMA-PCM-Kanälen in harter **L-R-R-L**-Stereoverteilung und Dual-8×6-Bit-(14-Bit)-Multiplikations-DACs.

**Phasenakkumulator**  
24-Bit-Zähler im SID, der in jedem Takt um das 16-Bit-Frequenzwort erhöht wird und die Position innerhalb der Wellenformperiode bestimmt.

**PolyBLEP**  
*Polynomial Bandlimited Step*: Recheneffizientes Verfahren zur Unterdrückung harter Aliasing-Treppen an Diskontinuitäten (Rechteck/Sägezahn), eingesetzt in den Studio- und *Blade-Runner*-Kernen.

**PSID / RSID**  
Standardisierte Containerformate der *High Voltage SID Collection*, die 6502-Maschinencode samt kleinem Header (Adressen, Speed-/Clock-/SID-Flags) kapseln.

**Resampling (Polyphasen-Sinc-FIR)**  
Mathematisch bandbegrenzte Umrechnung von Chip-Taktraten (`985.248 Hz` / `4×` Amiga-Rate / `2,0 MHz`) auf moderne Audio-Raten (`44,1 / 48 / 96 kHz`) mit bis zu `> 96–103 dB` Spiegeldämpfung.

**`RGA`-Bus (Amiga Register Address Bus)**  
Der 8-Bit-Adressbus (`RGA8–RGA1`), über den Agnus in synchronen DMA-Zeitfenstern direkt in die Register (`$DFF0A0+`) von Denise und Paula schreibt.

**Ringmodulation**  
Logische XOR-Verknüpfung des Dreieckswellen-Vorzeichens mit dem MSB der Nachbarstimme im SID für glockige, unharmonische Spektren.

**`SNDH` (*SNDH Archive Format*)**  
Seit Ende der neunziger Jahre verbreiteter Standard, um relokierbare 68000-Atari-ST-Musiktreiber samt `TITL`/`COMM`/`TIME`-Header unverfälscht archivieren und abspielen zu können.

**Soundmonitor / Tracker**  
Chris Hülsbecks 1986er C64-Wegbereiter (*Soundmonitor*) und Karsten Obarskis 1987er *Ultimate Soundtracker* auf dem Amiga — Ursprung der bis heute geläufigen Pattern-Spaltenschreibweise.

**Sync-Buzzer**  
Atari-ST-Demotrick, bei dem ein MFP-Timer den Hardware-Hüllkurven-Generator (`R13`) zyklisch schneller als ein 50-Hz-Frame neu startet und so obertonreiche Bass- und Synth-Buzzer erzeugt.

**Wired-AND (Kombinierte Wellenformen)**  
Gleichzeitiges Einschalten mehrerer SID-Wellenformen (z. B. `$50` = Dreieck + Puls), wodurch die Ausgangstransistoren auf dem Chip gegeneinander ziehen und charakteristische Mischspektren formen.

**Yamaha YM2149F (SSG)**  
Lizenzweiterentwicklung des General-Instrument-AY-3-8910-PSG im Atari ST (3 Rechteck-Stimmen, 17-Bit-Rauschen, 32-Stufen-HEG, 5-Bit-Log-DACs, `/SEL`-Vorteiler).

**ZDF-SVF (Zero-Delay-Feedback State-Variable-Filter)**  
Numerisch stabiles Filtermodell (*Topology-Preserving Transform*), das Verzögerungsschwächen klassischer Chamberlin-Filter vermeidet und in *Chiptunes Fantasy* sowohl die kalibrierte 6581-Filterkurve als auch die *Blade-Runner*-Filter abbildet.

---

# Anhang D: Nachprüfen statt glauben

Alle technischen Behauptungen dieses Buches verweisen auf überprüfbare Spezifikationen, Quelltexte, Messskripte und automatisierte Tests direkt im Repository:

### 1. Projektinterne Spezifikationen & Quellenarchive

```text
doc/books/SID-BLADERUNNER-DSP.md
doc/specs/emulation/c64/technical-deep-dive-c64.md
doc/specs/emulation/c64/sid-digital-model.md
doc/specs/emulation/c64/sid-analog-model.md
doc/specs/emulation/c64/sid-cpu-cia-timing.md
doc/specs/emulation/c64/sid-cores.md
doc/specs/emulation/c64/sid-measurement-harness.md
doc/specs/emulation/amiga/amiga-sound-chain.md
doc/specs/emulation/amiga/amiga-measurement-tools.md
doc/specs/emulation/atari/atari-sound-chain.md
doc/specs/emulation/atari/atari-measurement-tools.md
doc/specs/hipc-coso-verified-spec.md
doc/specs/hipc-specification.md
doc/specs/oscilloscope_deep_dive.md
doc/museum/c64-track-sources.md
doc/museum/amiga-track-sources.md
doc/museum/effect-sources.md
doc/concepts/dse_hardware_feasibility.md
tracks/atari/SOURCES.md
```

### 2. Automatisierte Testsuiten (über hundert Dateien unter `test/*.test.mjs`)

Ein repräsentativer Querschnitt über alle drei Chip-Kerne, CPU/Timer-Logik und Visuals lässt sich im Projektstamm direkt mit Node.js ausführen (`--expose-gc` schaltet die Zero-Allocation-GC-Prüfungen scharf):

```bash
# C64: SID, CPU, CIA, Resampler, Multi-SID, NTSC und PAL
node --expose-gc --test \
  test/sid-digital.test.mjs test/sid-filter.test.mjs \
  test/sid-resampler.test.mjs test/sid-cpu-timing.test.mjs \
  test/sid-reference.test.mjs test/sid-cores.test.mjs test/sid-blade-runner.test.mjs \
  test/sid-offline.test.mjs test/sid-pin-labels.test.mjs \
  test/step1-fixes.test.mjs test/step2-clock.test.mjs

# Amiga: Paula, Filter, MOD, XM und COSO
node --expose-gc --test \
  test/paula.test.mjs test/amiga-cores.test.mjs test/amiga-registers.test.mjs \
  test/protracker-player.test.mjs test/fasttracker-player.test.mjs \
  test/coso-vm.test.mjs test/coso-replayer.test.mjs

# Atari ST: YM2149F, 68000, SNDH
node --test \
  test/ym2149.test.mjs test/atari-cores.test.mjs test/atari-reference.test.mjs \
  test/ym-parser.test.mjs test/ym-file-player.test.mjs test/ymt-player.test.mjs \
  test/m68k.test.mjs test/sndh-parser.test.mjs test/sndh-ice-depack.test.mjs \
  test/sndh-machine.test.mjs

# Scene-DJ, Exact-Fassungen und die Geschichten aus Kapitel 12c
node --test \
  test/beat-clock.test.mjs test/onset-detector.test.mjs test/scene-dj-tension.test.mjs \
  test/c64-exact.test.mjs test/amiga-exact.test.mjs test/atari-exact.test.mjs \
  test/effect-guide.test.mjs test/effect-history.test.mjs test/book.test.mjs

# Living Silicon, Oszilloskop und Bildröhre
node --test \
  test/living-silicon.test.mjs test/sid-silicon-bg.rules.test.mjs \
  test/display-settings.test.mjs test/oscilloscope.test.mjs test/crt-shadow-mask.test.mjs
```

### 3. Offline-Worklet-Renderer & Messwerkzeuge (`tools/`)

Eigene, legal vorhandene Dateien aller drei Plattformen lassen sich offline ohne Browser direkt durch dieselben Produktions-Worklets rendern und spektral bzw. bitgenau vermessen:

```bash
# C64: synthetische Messfälle, Resampler und ein Stück durch das echte Worklet
node tools/sid-render.mjs --case all --check
node tools/sid-resampler-measure.mjs
node tools/sid-worklet-render.mjs --engine exact --input /pfad/zu/stueck.sid --seconds 20 --sample-rate 48000 --out exact.wav --report exact.json

# Amiga und Atari ST: Stücke aus der Bibliothek durch das echte Worklet
node tools/amiga-worklet-render.mjs --engine exact --input demoscene/elysium.mod --seconds 20 --out elysium.wav
node tools/atari-worklet-render.mjs --engine exact --input games/xenon/title.ym --seconds 20 --out xenon.wav

# Atari ST: alle SNDH-Dateien eines Ordners auf dem nachgebauten 68000 ausführen
node tools/sndh-corpus-audit.mjs --corpus tracks/atari --all-subtunes 1 --max-subtune-runs 100 --max-total-cycles 500000000

# Die Bilder in Kapitel 12c und 26
node tools/book-screenshots.mjs
```

Jede Messung gegen `libresidfp`, `UADE`, `ST-Sound` oder `Hatari` bleibt dabei genau das, was in Kapitel 29 beschrieben wurde: ein streng kontrollierter, reproduzierbarer Vergleich von Modell zu Modell — und ein dauerhaftes Versprechen, Wahrheit über Nostalgie zu stellen.

---

# Anhang E: Kompakte Hörliste zum Vorspiel & den Zugaben (1951–2017)

Wer das **Vorspiel** und die **Komponisten-Zugaben (`12a` & `12b`)** nicht nur lesen, sondern mit Kopfhörern nachvollziehen möchte, findet hier eine kuratierte Reise durch alle Epochen und Exoten — vom ersten Röhren-Marsch bis zur 256-Byte-SID-Demo. **Hörtipp für Nerds:** Am spannendsten wird die Liste, wenn man verwandte Paare direkt hintereinander anhört (z. B. *Phantasy Star* PSG vs. FM, *Akumajou Densetsu* `VRC6` vs. westliches *Castlevania III*, oder *Doom* `OPL2` vs. `Roland SC-55`).

| # | Jahr | System & Chip | Spiel / Werk & Referenztrack | Komponist(en) | Worauf beim Hören achten? |
|---:|---:|---|---|---|---|
| **1** | 1951 | `CSIRAC` (Bus-Pulse) | ***Colonel Bogey*** *(Rekonstruktion: Paul Doornbusch)* | Geoff Hill (Code) | Rohe Taktpulse ohne D/A-Wandler — der allererste singende Speicherrechner. [[43]](#quellen) |
| **2** | 1978 | Diskret + `TI SN76477` | ***Space Invaders*** — Vier-Ton-Marsch & UFO | Tomohiro Nishikado | Das diskret-analoge Tempo-Ansteigen gegen das schwirrende `SN76477`-UFO. [[44]](#quellen) |
| **3** | 1979 | `Atari POKEY` | ***Star Raiders*** & ***M.U.L.E.*** *(Title Theme, 1983)* | Doug Neubauer / Roy Glover | Wie klar die 4-Kanal-Rechteck-Architektur klingt — und wie *M.U.L.E.* später auf den C64 sprang. [[45]](#quellen) |
| **4** | 1983 | `5× GI AY-3-8910` + DAC | ***Gyruss*** — *Bach: Toccata & Fuge d-Moll (BWV 565)* | Konami Sound Team | Fünf parallele `AY`-Chips in echtem Spielhallen-Stereo: ein barockes PSG-Inferno. [[46]](#quellen) |
| **5** | 1984 | `Namco WSG` (PROM) | ***The Tower of Druaga*** — *Main Theme* | Junko Ozawa | Weichere 32-Byte-Wellenformen statt harter Rechtecke — die Melodie, um die das Spiel entstand! [[52]](#quellen) |
| **6** | 1985/88 | `Commodore 128` (`SID`) | ***Ultima V: Warriors of Destiny*** *(C128-Modus)* | Kenneth W. Arnold | Auf dem C64 aus RAM-Mangel stumm — erst der C128 schaltet den kompletten Soundtrack frei! [[46]](#quellen) |
| **7** | 1986 | `YM2151 OPM` + `SegaPCM` | ***Out Run*** — *„Magical Sound Shower“* & *„Splash Wave“* | Hiroshi Kawaguchi | Autoradio-Auswahl im Arcade-Sitzkabinett: perlende FM-Leads über sonnigem PCM-Schlagzeug. [[52]](#quellen) |
| **8** | 1986 | `Ricoh 2A03` (`NES`) | ***Metroid*** *(Title / Brinstar)* | Hirokazu „Hip“ Tanaka | Bewusster Bruch mit fröhlichen Jingles: unheimliche, reduzierte Alien-Atmosphäre. [[48]](#quellen) |
| **9** | 1987 | `ZX Spectrum 48K` (1-Bit) | ***Chronos*** & ***Agent X II*** *(Title)* | Tim Follin | Unmögliche Mehrstimmigkeit aus einem einzelnen 1-Bit-Piezo-Pin per Software-PWM. [[48]](#quellen) |
| **10** | 1987 | `TI SN76489` vs. FM-Unit | ***Phantasy Star*** — *„Palma“* *(PSG & JP-FM)* | Tokuhiko „Bo“ Uwabo | Direktvergleich: kantiger `SN76489`-Charme gegen den warmen japanischen FM-Aufsatz. [[46]](#quellen) |
| **11** | 1987 | `Yamaha YM2203 OPN` | ***Ys: Ancient Ys Vanished Omen*** — *„First Step Towards Wars“* | Yuzo Koshiro & Mieko Ishikawa | 3× FM + 3× `SSG` (Arpeggio-Akkorde): der Meilenstein japanischer `PC-88`-Musik. [[52]](#quellen) |
| **12** | 1988 | `Ensoniq ES5503 DOC` | ***Zany Golf*** *(Apple IIGS)* — *Title / Pinball* | Doug Fulton | Bob Yannes’ 32-Oszillator-Nachfolger des SID: seidige 15-Stimmen-Stereo-Wavetables. [[50]](#quellen) |
| **13** | 1988 | `AdLib` / `Roland MT-32` | ***King’s Quest IV: The Perils of Rosella*** *(Intro / Finale)* | William Goldstein | 40 Minuten PC-Durchbruchsmusik — im Direktvergleich `OPL2`-Mono vs. `MT-32`-LA-Synthese. [[54]](#quellen) |
| **14** | 1989 | `IBM PC` (`PIT 0/2` PWM) | ***Mean Streets*** *(RealSound-Intro)* | Access Software | Sprach- und Musiksamples direkt aus dem nackten Gehäuse-Lautsprecher ohne Soundkarte! [[47]](#quellen) |
| **15** | 1989 | `Konami VRC6` (Famicom) | ***Akumajou Densetsu*** — *„Beginning“* | Maezawa, Sasaki, Funahashi, Morimoto | Der ikonische **VRC6-Sägezahn**, den westliche 72-Pin-NES-Käufer nie zu hören bekamen. [[48]](#quellen) |
| **16** | 1989/90 | `Konami SCC` (`MSX2`) | ***Space Manbow*** (*Battle Ship*) & ***Metal Gear 2*** (*„Theme of Solid Snake“* / *„Frequency 140.85“*) | Sekito, Takenouchi, Yamane / Konami Kukeiha Club | 3× PSG + 5× 32-Byte-Wavetable aus dem Modulschacht: glasklarer 8-Bit-Fusion-Druck. [[48]](#quellen) |
| **17** | 1990 | `Ricoh 2A03` (`DPCM`) | ***Journey to Silius*** — *Title / Stage 1* & ***Solstice*** *(Title)* | Naoki Kodaka / Tim Follin | Sunsofts legendär wuchtige 1-Bit-DPCM-Bässe und Follins barocke Arpeggio-Akrobatik. [[48]](#quellen) |
| **18** | 1991 | `MT-32` / `AdLib` + `iMUSE` | ***Monkey Island 2: LeChuck’s Revenge*** — *„Woodtick“* | M. Land, P. McConnell, C. Bajakian | Unbedingt im Spiel selbst erleben: jede Tür schaltet die Instrumentierung taktsynchron um! [[54]](#quellen) |
| **19** | 1991/92 | `Yamaha YM2612 OPN2` | ***Sonic*** (*„Green Hill Zone“*) & ***Streets of Rage 2*** (*„Go Straight“*) | M. Nakamura / Y. Koshiro & M. Kawashima | J-Pop trifft Club-Techno — achte bei leisen Ausklängen auf die 9-Bit-Rauheit (*Ladder Effect*)! [[53]](#quellen) |
| **20** | 1992 | `OPL2` / `MT-32` / `SC-55` | ***Dune II*** *(Intro / Ingame)* & ***Doom*** (1993, *„At Doom’s Gate“*) | Klepacki, Mudra, Okahara / Bobby Prince | Bei *Doom* erst `OPL2`, dann `Roland SC-55` hören — das enthüllt den wahren Zielsynthesizer. [[54]](#quellen) |
| **21** | 1993 | `Gravis UltraSound GF1` | ***Second Reality*** *(Future Crew, Assembly ’93)* | Purple Motion & Skaven | 14–32 Hardware-PCM-Stimmen aus eigenem Karten-RAM (*Scream Tracker 3* `.S3M`). [[54]](#quellen) |
| **22** | 1993/94 | `Sony SPC700 / S-DSP` | ***Plok!*** (*„Beach / A Line in the Sand“*) & ***Super Metroid*** (*„Lower Norfair“*) | Tim & Geoff Follin / Kenji Yamamoto | Was 64 KB komprimiertes BRR-RAM und das edle Hardware-Echo im SNES vermögen. [[55]](#quellen) |
| **23** | 1993/94 | `Capcom QSound` (`DSP16A`) | ***Super Street Fighter II Turbo*** — *„Guile’s Theme“* & *„Ken’s Theme“* | Y. Shimomura, I. Abe, S. Nishigaki | Messerscharfe 16-Kanal-Samples mit patentierter 3D-Stereo-Breite auf dem CPS-2-Board. [[55]](#quellen) |
| **24** | 1994 | `Sony PlayStation SPU` | **PS1 Startup-Akkord** *(Firmware)* | Takafumi Fujisawa | Keine CD-Aufnahme: 3 winzige ADPCM-Samples, live auf 24 Stimmen + Hardware-Reverb! [[55]](#quellen) |
| **25** | 1995 | `Yamaha SCSP` (`YMF292-F`) | ***Panzer Dragoon*** (Saturn) — *„Flight“* | Yoshitaka Azuma | Segas 32-Stimmen-Synthesizer-Kraftwerk (`68EC000` + `FH-1` DSP) neben Red-Book-Audio. [[55]](#quellen) |
| **26** | 1996 | `Yamaha YM2610 OPNB` | ***Metal Slug*** — *„Main Theme (Stage 1)“* & *„Assault Theme (Stage 3)“* | Takushi Hiyamuta | 4 FM + 3 SSG + 7 ADPCM-Kanäle in der Spielhalle: orchestrale Wucht mit Saxophon-Solo. [[53]](#quellen) |
| **27** | 1999 | `SGI RCP / RSP` (`N64`) | ***Resident Evil 2*** *(N64, Dolby Surround)* | C. Hülsbeck, R. Stember, T. Engel | Zwei PlayStation-CDs per Factor-5-Microcode auf ein 64-MB-Modul — inkl. Dolby Surround! [[55]](#quellen) |
| **28** | 1999 | `Toshiba T6W28` (`NGPC`) | ***Faselei!*** — *Main Theme* | Yoshitaka Hirota & Kazumi Mitome | Stereo-Dual-`SN76489A` plus 6-Bit-DACs — sogar echter Gesang aus dem SNK-Taschenformat! [[55]](#quellen) |
| **29** | 1985–87 | `MOS 6581 SID` (`C64`) | ***Shadowfire*** & ***Mutants*** | Fred Gray | Frühe `6581`-Dramatik, *Tubular-Bells*-Atmosphäre und schräg-experimenteller Charme. [[57]](#quellen) |
| **30** | 1987/88 | `MOS 6581 SID` (`C64`) | ***Hunter’s Moon*** & ***Armalyte*** *(Title)* | Martin Walker | Sprachähnliche Jagd-Effekte und ein eigener Player, der *Armalyte* Techno-Druck verleiht. [[58]](#quellen) |
| **31** | 1988/90 | `MOS 6581 SID` (`C64`) | ***Sweet*** & ***Flimbo’s Quest*** *(Levels / Loading)* | J. Bjerregaard & R. Ouwehand | Jazzpianist-Harmonien (*Art Tatum*-Schule!) im Wechsel mit Ouwehands Loader-Ohrwurm. [[59]](#quellen) |
| **32** | 2017 | `MOS 6581/8580 SID` | ***A Mind Is Born*** *(256-Byte-Intro)* | Linus Åkesson (*lft*) | Side-Chain-Ducking, Kick, Bass, Melodie & Grafik in **exakt 256 Bytes** (`.prg`)! [[60]](#quellen) |
| **33** | 1991/92 | `MOS 8364 Paula` (`Amiga`) | ***Lotus Turbo Challenge 2*** & ***Lotus III*** (*„Miami Ice“*) | Barry Leitch / Patrick Phelan | Zwei unsterbliche *Gremlin*-Raser-Soundtracks — *OctaMED/NoiseTracker* vs. *MS-20*-Schule. [[61]](#quellen) [[63]](#quellen) |
| **34** | 1990/95 | `Paula` / `PS1` | ***Shadow of the Beast II*** & ***WipEout*** (*„Cold Comfort“*) | Tim Wright (*CoLD SToRAGE*) | Vom düsteren Amiga-Sequel bis zur Geburtsstunde des futuristischen Club-Big-Beat. [[62]](#quellen) |
| **35** | 1992/93 | `Paula` (`Amiga`) | ***Ambermoon*** — *„He is Sailing“* & ***Lionheart*** | Matthias Steinwachs | Orchestrale Pathos-Schule bei Thalion (inkl. *Amberstar*- und *No Second Prize*-Brücke zum ST). [[65]](#quellen) |
| **36** | 1986 | `Mac / Amiga / Atari ST` | ***Music Mouse*** *(Algorithmische Demo / 1987 TV-Live)* | Laurie Spiegel | Echtzeit-Komposition mit Maus und Tastatur — von Bell Labs / *Voyager* bis ins *Eventide*-Reboot 2026! [[70]](#quellen) |
| **37** | 1985–87 | `Ricoh 2A03` (`NES`) | ***Super Mario Bros.*** (*„Ground Theme“*), ***Castlevania*** & ***Mega Man*** | Koji Kondo / Kinuyo Yamashita / Manami Matsumae | Drei historische NES-Grundsteine: Latin-Swing (*Library of Congress!*), *„James Banana“*-Gothic & Capcom-Pop. [[67]](#quellen) [[71]](#quellen) |
| **38** | 1994 | `Sony SPC700` (`SNES`) | ***Final Fantasy VI*** — *„Dancing Mad“* (~17:41) | Nobuo Uematsu | Viersätzige Orgelsinfonie trifft Prog-Rock — unmögliche Großform in `64 KB` BRR-RAM. [[68]](#quellen) |
| **39** | 1994/95 | `Sony SPC700` (`SNES`) | ***Donkey Kong Country*** (*„Aquatic Ambience“*) & ***Chrono Trigger*** (*„Corridors of Time“*) | David Wise / Yasunori Mitsuda | Fünf Wochen HEX-Wave-Sequencing gegen Mitsudas unsterbliches RPG-Debüt voller Kreuzrhythmen. [[69]](#quellen) [[72]](#quellen) |
| **40** | 1998/00 | `PC` (`.S3M` / `.IT`) | ***Second Reality*** (*MUSIC0*) & ***Deus Ex*** (*„UNATCO“* / *„The Synapse“*) | Purple Motion / A. Brandon & M. van den Bos | Versteckte Tracker-Sequenz hinter `255 "---"` in `ST3` & dynamische `Impulse-Tracker`-Action. [[73]](#quellen) |

> **Kleiner Vergleichs-Tipp für das eigene Labor:** Lade nach dieser Hörliste im Museum von *Chiptunes Fantasy* direkt nacheinander **Rob Hubbards *Commando* (C64 `6581`)**, **Jesters *Elysium* (Amiga `Paula`)** und **Jochen Hippels *Wings of Death* (Atari ST `YM2149F`)** — der klangliche Sprung zwischen den drei Säulen wird dann mit einem Schlag physisch spürbar.

---

# Quellen

Die historischen und technischen Kapitel stützen sich auf die folgenden Quellen, Fachartikel und Zeitzeugen-Interviews. Persönliche Erinnerungen in Interviews werden bewusst als solche eingeordnet; die Aussagen über *Chiptunes Fantasy* beruhen auf den oben genannten Projektquellen und Messarchiven.

1. **Bob Yannes, ausführliches Interview zum Entwurf des SID und seiner späteren Arbeit bei Ensoniq.**  
   [landley.net/history/mirror/commodore/yannes.html](https://landley.net/history/mirror/commodore/yannes.html)

2. **MOS Technology: *6581 Sound Interface Device (SID)*, Original-Datenblatt (1982).**  
   [ccrma.stanford.edu/~chet/projects/tech_content/6581.pdf](https://ccrma.stanford.edu/~chet/projects/tech_content/6581.pdf)

3. **Jesper Juul: *“The History of the Commodore 64 in Twelve Objects #7: The SID chip / Commodore 64 Music”*, 13. Dezember 2024.**  
   [jesperjuul.net/ludologist/2024/12/13/the-history-of-the-commodore-64-in-twelve-objects-7-the-sid-chip-commodore-64-music/](https://www.jesperjuul.net/ludologist/2024/12/13/the-history-of-the-commodore-64-in-twelve-objects-7-the-sid-chip-commodore-64-music/)

4. **Martin Galway, Interview bei Remix64.**  
   [remix64.com/interviews/interview-martin-galway.html](https://remix64.com/interviews/interview-martin-galway.html)

5. **Martin Galway, weiterführende Interviews (SID Music / Lemon64).**  
   [sidmusic.org/sid/mgalway.html](http://www.sidmusic.org/sid/mgalway.html)  
   [lemon64.com/page/martin-galway-interview](https://www.lemon64.com/page/martin-galway-interview)

6. **C64-Wiki: *Rob Hubbard*, *Chris Hülsbeck* & *Soundmonitor*.**  
   [c64-wiki.com/wiki/Rob_Hubbard](https://www.c64-wiki.com/wiki/Rob_Hubbard)  
   [c64-wiki.de/wiki/Chris_H%C3%BClsbeck](https://www.c64-wiki.de/wiki/Chris_H%C3%BClsbeck)  
   [c64-wiki.de/wiki/Soundmonitor](https://www.c64-wiki.de/wiki/Soundmonitor)

7. **Rob Hubbard, Interview bei Karsmakers’ Metal e-zine.**  
   [karsmakers.nl/metal-e-zine/robb.htm](https://karsmakers.nl/metal-e-zine/robb.htm)

8. **Dag Lem: *reSID*.**  
   [github.com/daglem/reSID](https://github.com/daglem/reSID)

9. **libsidplayfp / Leandro Nini & Antti S. Lankila: *libresidfp*.**  
   [github.com/libsidplayfp/libresidfp](https://github.com/libsidplayfp/libresidfp)

10. **Wikipedia & Encyclopedia MDPI: *MOS Technology 6581 / 8580 / 6582* (inkl. US-Patent 4,677,890, Chip-Revisionen, SidStation und PlaySID-Historie).**  
    [en.wikipedia.org/wiki/MOS_Technology_6581](https://en.wikipedia.org/wiki/MOS_Technology_6581)  
    [encyclopedia.pub/entry/28597](https://encyclopedia.pub/entry/28597)

11. **jamesm.blog: *“The SID Chip: Engineering the Most Iconic Sound in Computing History”*.**  
    [jamesm.blog/retro-computing/sid-chip-most-iconic-sound/](https://jamesm.blog/retro-computing/sid-chip-most-iconic-sound/)

12. **Paul Scarlett: *“The SID Chip”*.**  
    [pscarlett.me.uk/post/c64/sid/sid.html](https://pscarlett.me.uk/post/c64/sid/sid.html)

13. **YouTube-Vergleichsstudie: *“Commodore 64 SID Chip showdown 6581 VS 8580”*.**  
    [youtube.com/watch?v=p8nGolisjHY](https://www.youtube.com/watch?v=p8nGolisjHY)

14. **James Newman: *“Driving the SID chip: Affordances, driver programming and the birth of chiptune”*, in: G|A|M|E – The Italian Journal of Game Studies, Issue 6 (*Hear the Music*), 2017.**  
    [gamejournal.it/wp-content/uploads/2019/08/GAME_06_HearTheMusic_Journal_Newman.pdf](https://www.gamejournal.it/wp-content/uploads/2019/08/GAME_06_HearTheMusic_Journal_Newman.pdf)

15. **David Viens / Plogue Art et Technologie: *chipsounds User’s Guide* (Abschnitt MOS 6581 / 8580 / 6582 & kombinierte Wellenformen).**  
    [s3.amazonaws.com/chipsounds/chipsounds_guide.pdf](https://s3.amazonaws.com/chipsounds/chipsounds_guide.pdf)

16. **Classic Computer Magazine Archive (*COMPUTE!* Issue 41, Oktober 1983): *“Working with SID”*.**  
    [atarimagazines.com/compute/issue41/Working_With_SID.php](https://www.atarimagazines.com/compute/issue41/Working_With_SID.php)

17. **Jens-Christian Huus (Chordian / JCH): *“Composing in SID Factory II, Part 4 – Instruments”* (Wave/Pulse/Filter-Tabellen, ADSR-Verhalten und Hard Restart).**  
    [blog.chordian.net/2022/08/27/composing-in-sid-factory-ii-part-4-instruments/](https://blog.chordian.net/2022/08/27/composing-in-sid-factory-ii-part-4-instruments/)

18. **Wikipedia & Epsilon’s World: *Turrican II: The Final Fight* & der Brückenschlag zwischen C64- und Amiga-Musikarchitekturen.**  
    [en.wikipedia.org/wiki/Turrican_II:_The_Final_Fight](https://en.wikipedia.org/wiki/Turrican_II:_The_Final_Fight)  
    [epsilonsworld.com/2026/03/enjoying-music-applications-with-amiga.html](https://www.epsilonsworld.com/2026/03/enjoying-music-applications-with-amiga.html)

19. **anarkiwi: *sid-digi — Reference for SID digi playing techniques* (`$D418`-Volume, ADSR-Modulation und 8-Bit-PWM-Samples).**  
    [github.com/anarkiwi/sid-digi](https://github.com/anarkiwi/sid-digi)

20. **AMI64.com: *“When the ‘SID’ hits the fan”* (Ausfallursachen, 12V-Thermik und ESD-Empfindlichkeit echter 6581-Chips).**  
    [ami64.com/post/when-the-sid-hits-the-fan](https://www.ami64.com/post/when-the-sid-hits-the-fan)

21. **Reddit C64-Community: *“Problems with SID replacement”*.**  
    [reddit.com/r/c64/comments/v2ih2h/problems_with_sid_replacement/](https://www.reddit.com/r/c64/comments/v2ih2h/problems_with_sid_replacement/)

22. **Davide Bucci: *“Comparison of SID replacement solutions”* (*SwinSID*, *FPGASID*, *ARMSID* u. a.).**  
    [davbucci.chez-alice.fr/index.php?argument=varie/sidcmp/sidcmp.inc](http://davbucci.chez-alice.fr/index.php?argument=varie/sidcmp/sidcmp.inc)

23. **Hackaday (23. Dezember 2025): *“Exploring Modern SID Chip Substitutes”*.**  
    [hackaday.com/2025/12/23/exploring-modern-sid-chip-substitutes/](https://hackaday.com/2025/12/23/exploring-modern-sid-chip-substitutes/)

24. **We are All Geeks! & YouTube-Testbericht: *“SidKick Pico: DIY C64 SID chip replacement – Stereophony and more”* (RP2040-basierte Dual-SID-Emulation von Frenetic).**  
    [wereallgeeks.wordpress.com/2024/09/13/sidkickpico/](https://wereallgeeks.wordpress.com/2024/09/13/sidkickpico/)  
    [youtube.com/watch?v=g3PLBo_tNEg](https://www.youtube.com/watch?v=g3PLBo_tNEg)

25. **High Voltage SID Collection (HVSC), SID-Spieler & Pouët.net Demoscene-Archiv.**  
    [hvsc.c64.org](https://www.hvsc.c64.org/)  
    [sidspieler.de/player-c64.html](http://www.sidspieler.de/player-c64.html)  
    [pouet.net/prodlist.php?type%5B0%5D=demotool&order=added&page=46](https://www.pouet.net/prodlist.php?type%5B0%5D=demotool&order=added&page=46)

26. **Commodore-Amiga, Inc.: *Amiga Hardware Reference Manual* (Chapter 5: *Audio Hardware* & *The Audio State Machine*).**  
    [amigadev.elowar.com/hard/manuals/HTML/hardmanual/node0182.html](https://amigadev.elowar.com/hard/manuals/HTML/hardmanual/node0182.html)  
    [archive.org/details/amiga-hardware-reference-manual-3rd-edition](https://archive.org/details/amiga-hardware-reference-manual-3rd-edition)

27. **Wikipedia: *Amiga Original Chip Set (Paula / MOS 8364)* — Historie von Lorraine, Jay Miner, Glenn Keller und dem schaltbaren LED-Filter.**  
    [en.wikipedia.org/wiki/Amiga_Original_Chip_Set#Paula](https://en.wikipedia.org/wiki/Amiga_Original_Chip_Set#Paula)

28. **Wikipedia: *Atari ST* & *Shiraz Shivji* — Projekt „RBP“ (Rock Bottom Price), MIDI-Integration und I/O-Kopplung.**  
    [en.wikipedia.org/wiki/Atari_ST](https://en.wikipedia.org/wiki/Atari_ST)  
    [en.wikipedia.org/wiki/Shiraz_Shivji](https://en.wikipedia.org/wiki/Shiraz_Shivji)

29. **Yamaha / MSX Wiki: *YM2149F Software-Controlled Sound Generator (SSG)* — Datenblatt und Vergleich zum GI AY-3-8910.**  
    [msx.org/wiki/Yamaha_YM2149](https://www.msx.org/wiki/Yamaha_YM2149)  
    [alldatasheet.com/datasheet-pdf/pdf/103366/ETC/YM2149.html](https://www.alldatasheet.com/datasheet-pdf/pdf/103366/ETC/YM2149.html)

30. **Wikipedia: *Music tracker* — Karsten Obarski, *The Ultimate Soundtracker* (1987), *NoiseTracker* und *ProTracker*.**  
    [en.wikipedia.org/wiki/Music_tracker](https://en.wikipedia.org/wiki/Music_tracker)

31. **Wikipedia & ExoticA: *TFMX (The Final Musicsystem eXtended)* — Chris Hülsbeck, Peter Thierolf und die 7-Voice-Routine.**  
    [en.wikipedia.org/wiki/TFMX](https://en.wikipedia.org/wiki/TFMX)  
    [exotica.org.uk/wiki/TFMX](https://www.exotica.org.uk/wiki/TFMX)

32. **ExoticA & Projekt-Spezifikation: *Jochen Hippel (Mad Max)*, *COSO / HIPC* und *HIP68K*.**  
    [exotica.org.uk/wiki/Jochen_Hippel](https://www.exotica.org.uk/wiki/Jochen_Hippel)

33. **Wikipedia: *Joris de Man (Scavenger)* — Von *ChipMon II* und dem *Synergy Megademo* zu *Killzone* und *Horizon Zero Dawn*.**  
    [en.wikipedia.org/wiki/Joris_de_Man](https://en.wikipedia.org/wiki/Joris_de_Man)

34. **Wikipedia: *Jesper Kyd* — Von *The Silents* (*Hardwired*) in der Amiga-Demoszene zu moderner Filmmusik und Spielesoundtracks.**  
    [en.wikipedia.org/wiki/Jesper_Kyd](https://en.wikipedia.org/wiki/Jesper_Kyd)

35. **Arnaud Carré (Leonard / Oxygene): *ST-Sound* & das `.ym`-Dateiformat.**  
    [github.com/arnaud-carre/StSound](https://github.com/arnaud-carre/StSound)

36. **Oxyron: *MOS 6581 Register Map & Noise/Combined Waveform Reference*.**  
    [oxyron.de/html/registers_sid.html](https://www.oxyron.de/html/registers_sid.html)

37. **Commodore-Amiga, Inc.: *Amiga Hardware Reference Manual* — *The Audio State Machine*, `ADKCON` & Paula DIP-48 Pin-Belegung.**  
    [amigadev.elowar.com/hard/manuals/HTML/hardmanual/node0190.html](https://amigadev.elowar.com/hard/manuals/HTML/hardmanual/node0190.html)

38. **Yamaha Corporation: *YM2149F Software-Controlled Sound Generator (SSG)* — DIP-40 Pinout, `BDIR/BC1/BC2`-Busprotokoll & Hüllkurvenformen.**  
    [alldatasheet.com/datasheet-pdf/pdf/103366/ETC/YM2149.html](https://www.alldatasheet.com/datasheet-pdf/pdf/103366/ETC/YM2149.html)  
    [msx.org/wiki/Yamaha_YM2149](https://www.msx.org/wiki/Yamaha_YM2149)

39. **DrCoolZic / Atari ST Hardware Documentation & Wikipedia: *YM2149F I/O Port A/B Belegung & MC68901 MFP Timer-Register*.**  
    [info-coach.fr](https://info-coach.fr/)  
    [en.wikipedia.org/wiki/Atari_ST](https://en.wikipedia.org/wiki/Atari_ST)

40. **Peter Kunath & Frank Riffel (*DeliTracker*) / UADE (*Unix Amiga Delitracker Emulator*) Team:**  
    [zakalwe.fi/uade](http://zakalwe.fi/uade/)  
    [gitlab.com/uade-music-player/uade](https://gitlab.com/uade-music-player/uade)

41. **Dennis van Weeren (*Minimig*, 2005), *MiSTer FPGA Project*, *Apollo Computer (Vampire V4)* & *The Big Book of Amiga Hardware*:**  
    [github.com/MiSTer-devel](https://github.com/MiSTer-devel)  
    [apollo-computer.com](https://www.apollo-computer.com/)  
    [amiga.resource.cx](http://amiga.resource.cx/)

42. **Hatari (*Atari ST/STE/TT/Falcon Emulator*), *SNDH Archive*, *Modland* sowie projektinterne Emulations- & DSP-Spezifikationen:**  
    [hatari-emu.org](https://www.hatari-emu.org/)  
    [sndh.atari.org](http://sndh.atari.org/)  
    [modland.com](https://modland.com/)  
    Interne Projektspezifikationen: `doc/specs/emulation/c64/technical-deep-dive-c64.md`, `doc/specs/emulation/atari/atari-sound-chain.md`, `doc/specs/hipc-coso-verified-spec.md`, `doc/books/SID-BLADERUNNER-DSP.md`.

43. **University of Melbourne / CSIRO / Pearcey Foundation:** *The Music of CSIRAC* (Trevor Pearcey, Maston Beard, Geoff Hill, 1951; Rekonstruktion durch Paul Doornbusch) & *Max Mathews: MUSIC I (Bell Labs, 1957).*

44. **MAME (`8080bw.cpp`) / emulators.org / Wikipedia:** *Space Invaders* (1978, Tomohiro Nishikado — diskrete Analogsektion + `TI SN76477` UFO) & *Gun Fight* (*Western Gun*, 1975).

45. **Games of Fame / Doug Neubauer Tribute / Carpe Ludum (Roy Glover Interview 2024) / Wikipedia:** *Atari TIA* (1977), *Atari POKEY* („POts and KEYs“), *Star Raiders* (1979, 8 KB ROM) & *M.U.L.E.* (1983).

46. **Wikipedia / VGMRips:** *General Instrument AY-3-8910*, *Gyruss* (1983, Konami, fünf `AY-3-8910`), *Texas Instruments SN76489 / TMS9919*, *TI LPC Speech Chips (`TMS5100`/`TMS5220`)*, *Phantasy Star* (Tokuhiko Uwabo, 1987), *MOS VIC/TED* & *Commodore 128* (*Ultima V*, Kenneth W. Arnold, 1988).

47. **US-Patent `US5054086 A` / Wikipedia / VOGONS:** *Access Software RealSound* (Steve Witzel, `PIT 0` / `PIT 2` One-Shot-PWM auf dem PC-Speaker, 1988; *Mean Streets*, *Links*).

48. **NESdev Wiki / VGMRips / Hackaday / Mini-Revver:** *Ricoh 2A03/2A07* (*Metroid*, *Journey to Silius* — Naoki Kodaka, 1990), *Konami VRC6* vs. 72-Pin-NES (*Akumajou Densetsu* / *Castlevania III*), *Konami SCC (`K051649` / `K052539`)* (*Space Manbow*, *Metal Gear 2: Solid Snake*), *Hudson HuC6280* & Tim Follins `ZX Spectrum`-Beeper-Routinen (*Agent X II*, *Chronos*).

49. **SameBoy (`Core/apu.c`) / NESDev Forum (`blargg dmg_sound-2`):** *Game Boy `DMG-CPU B`* Channel-3 Wave-RAM-Retrigger-Bug.

50. **buchty.net (Rainer Buchty) / VGMRips / Wikipedia:** *Bob Yannes & Ensoniq ES5503 DOC* (`Mirage`, `ESQ-1`, *Apple IIGS*, 32 Oszillatoren / 15 Stereo-Stimmen; *Zany Golf*, Doug Fulton, 1988).

51. **Stanford / Priceonomics / Medium (Technical Grammy März 2026):** *John Chowning & FM Synthesis* (1967–1975, Yamaha-Lizenz, `DX7`).

52. **VGMPF / VGMRips / KORG *opsix*-Interview / Red Bull Music Academy / Spillhistorie:** *Namco WSG* & *The Tower of Druaga* (Junko Ozawa, 1984), *Out Run* (Hiroshi Kawaguchi, `YM2151` + `SegaPCM`, Manabu Namiki zur defekten Serien-ROM), *Sharp X1 `CZ-8BS1`* & *Yuzo Koshiro* (Joe Hisaishi, `PC-8801mkIISR`, `YK-2`, `MUCOM88`, *Ys* 1987).

53. **jsgroth’s Blog (*Emulating the YM2612, Part 5*) / SpritesMind / Genesis Plus GX / NeoGeo Development Wiki:** `YM2612` 9-Bit-Quantisierung & „Ladder Effect“ (*Sonic the Hedgehog* — Masato Nakamura, 1991; *Streets of Rage 2* — Yuzo Koshiro & Motohiro Kawashima, 1992) sowie `YM2610` (*Metal Slug* — Takushi Hiyamuta, 1996).

54. **Centre for Computing History / Wikipedia / Digital Foundry / DOS Days / VGMPF / GameMusic.pl:** *AdLib* (`YM3812`, abgeschliffene Chip-Beschriftung), *King’s Quest IV* (William Goldstein, 1988), *Game Blaster (`SAA1099`)*, *Sound Blaster 1.0 & OPL3*, *iMUSE* (*Monkey Island 2*, Land/McConnell/Bajakian, 1991), *Dune II* (1992), *Doom* (Bobby Prince, `SC-55` vs. `OPL2`), *Gravis UltraSound (`GF1` / Ensoniq `OTTO` `ES5506`, Future Crew `Second Reality` 1993)* & *AWE32 (`EMU8000`, Dave Rossum, 1994)*.

55. **Wikipedia / MAME (`qsound.cpp`) / VGMRips / Game Developer Postmortem (2000) / Game Informer (2019):** *Sony SPC700* (Ken Kutaragi & Norio Ohga; *Plok!* 1993, *Super Metroid* 1994), *Capcom QSound (`DL-1425`, `DSP16A`, `TDA1543`, Super Street Fighter II Turbo)*, *PlayStation SPU* (Takafumi Fujisawas 24-Stimmen-Live-Startup), *Sega Saturn SCSP (`YMF292-F`, Panzer Dragoon — Yoshitaka Azuma, 1995)*, *N64 RSP / Factor 5 (`MusyX`, `MORT`, Resident Evil 2 Dolby Surround 1999)* & *Neo Geo Pocket `T6W28` (Faselei!, 1999)*.

56. **Johan Kotlinski (`littlesounddj.com` / Intense Tech Interview 2020) & tildearrow (`github.com/tildearrow/furnace`):** *Little Sound Dj (`LSDj`, ab 6. Juli 2000)* & *Furnace Tracker (ab 2021, 60+ Soundchips)*.

57. **Remix64 / Eurogamer / C64-Wiki / Wikipedia:** *Fred Gray* (Interview mit Neil Carr 2001, *Shadowfire*, *Mutants*, *Madballs*, `4am`-Anekdote).

58. **Commodore Format Archive / Adafruit Blog (2018):** *Martin Walker* (*Hunter’s Moon*, *Armalyte*, eigener C64-Player & 2018-Comeback mit *Varispeed Multiplexing*).

59. **VGMPF / Remix64 / TranSByte / Wikipedia:** *Johannes Bjerregaard* (*Sweet*, *Flimbo’s Quest*, Art-Tatum-Jazz, *Maniacs of Noise*) & *Reyn Ouwehand* (*Last Ninja 3*, *Nexus 6581*, *The Blithe, The Blend & The Bizarre*, Tonstudio in einer ehemaligen Kirche).

60. **Linus Åkesson (`linusakesson.net/scene/a-mind-is-born/`) / Demozoo / Hackaday:** *A Mind Is Born* (256-Byte-C64-Intro, Revision 2017, 1. Platz *Oldskool 4K Intro*, Kuchen-Hexcode-Anekdote).

61. **VGMPF / Retro Video Gamer (2019) / RETURN-Interview (2021):** *Barry Leitch* (*I.C.U.P.S.* mit 15 Jahren in *Electrosound 64*, *Lotus Turbo Challenge 2*, *Top Gear*, *Horizon Chase*, *Ocean*-Synth-Anekdote, Fisher-Price).

62. **Wikipedia / MusicBrainz / VGMdb / Culture Games:** *Tim Wright (`CoLD SToRAGE`)* (*Puggs in Space*, *Shadow of the Beast II/III*, *Lemmings*, *Agony*, *WipEout*, *Music 2000*, *Project Moonbounce 2009*).

63. **Wikipedia / VGMPF / VGMdb:** *Patrick „Pat“ Phelan* (*VIC-20*, `Korg MS-20`, *Atari ST MIDI*, *Lotus III: The Ultimate Challenge*, *Zool*, *Utopia*).

64. **Wikipedia / Den of Geek / Lilura1:** *Philippe Ulrich & Didier Bouchon (`Exxos` / ERE Informatique)* — *L’Arche du Captain Blood* (1988, *Forêt des Landes*, Jean-Michel Jarres *„Ethnicolor“* `8-Bit Mono 19 kHz`).

65. **VGMPF / Project Firestart Interview:** *Matthias Steinwachs* (*Window Wizard*, *Airbus A320* / Pink-Floyd-Wunsch, *Lionheart*, *No Second Prize*, *Amberstar*, *Ambermoon*).

66. **RockABIT Micromusic / AtariCrypt / preromanbritain.com:** *Gareth „gwEm“ Morris* (*YM Rockerz*, `maxYMiser` 2005 mit *Dma-Sc*, `ymVST` 2003, `STj`).

67. **Library of Congress (*National Recording Registry*, 12. April 2023) / Wikipedia / Equipboard (`shmuplations`):** *Koji Kondo* (`Yamaha CS-30`, *Super Mario Bros. Ground Theme*, T-Square *„Sister Marian“*).

68. **Wikipedia / The Line of Best Fit (2020):** *Nobuo Uematsu* (Kōchi, Autodidakt, Elton John & ELP, Square 1986, *Final Fantasy VI: „Dancing Mad“* 1994, *The Black Mages*).

69. **Wikipedia / The Greatest Game Music:** *Yasunori Mitsuda* (*Chrono Trigger* 1995, Ultimatum an Hironobu Sakaguchi, Festplattencrash ~40 Tracks, Magengeschwüre, 10 Tracks von Nobuo Uematsu + *Noriko Matsueda*, 3-CD-OSV).

70. **Sound On Sound / Eventide (2026) / Gearnews (Februar 2026):** *Laurie Spiegel* (*Bell Labs*, *Voyager Golden Record*, *Music Mouse* Januar 1986 für Mac, Atari ST & Amiga, Eventide-Reboot 2026).

71. **Tufts University (*Hidden Behind the Screen*) / Square Enix Interview / FUSION Magazine:** *Kinuyo Yamashita* (*Castlevania* 1986 mit Satoe Terashima als *„James Banana“*), *Manami Matsumae* (*Mega Man* 1987), *Ayako Mori*, *Tamayo Kawamoto* & Capcoms frühes Soundteam.

72. **VGMPF / Square Enix Interview (2010) / Sweetwater InSync:** *David Wise* (*Donkey Kong Country: „Aquatic Ambience“* 1994, *Korg Wavestation*, fünf Wochen HEX-Wave-Sequencing).

73. **Wikipedia / secondreality1993.com / pc2000s Interview:** *Sami „Psi“ Tammilehto* (`Scream Tracker 3`, 25 effektive Kanäle, versteckte `255 "---"`-Sequenz in *Second Reality* 1993) sowie *Alexander Brandon & Michiel van den Bos* (`Impulse Tracker`, *Unreal* 1998, *Deus Ex* 2000).

74. **Markku Reunanen, Patryk Wasiak & Daniel Botz: *Crack Intros: Piracy, Creativity, and Communication*, International Journal of Communication 9 (2015).**  
    [ijoc.org/index.php/ijoc/article/download/3731/1345/14892](https://ijoc.org/index.php/ijoc/article/download/3731/1345/14892)

75. **Zum Sternenfeld: Lorenz Wiest (*Reverse Engineering Star Raiders*, PoC\|\|GTFO 0x13), Wikipedia & Academic Kids (*Star Raiders*), Cass Mitchell / Muffinlabs (*Starfield*, mit dem Hinweis auf den *American Cinematographer* vom Oktober 1967).**  
    [mcfp.felk.cvut.cz/publicDatasets/pocorgtfo/contents/articles/13-02.pdf](https://mcfp.felk.cvut.cz/publicDatasets/pocorgtfo/contents/articles/13-02.pdf)  
    [en.wikipedia.org/wiki/Star_Raiders](https://en.wikipedia.org/wiki/Star_Raiders)  
    [academickids.com/encyclopedia/index.php/Star_Raiders](https://academickids.com/encyclopedia/index.php/Star_Raiders)  
    [muffinlabs.com/screensavers/2-stars](https://muffinlabs.com/screensavers/2-stars/)

76. **Fred & Doug Tedsen: *Put A Rainbow In Your Atari*, COMPUTE! 21, Februar 1982.**  
    [atarimagazines.com/compute/issue21/Put_A_Rainbow_In_Your_Atari.php](https://atarimagazines.com/compute/issue21/Put_A_Rainbow_In_Your_Atari.php)

77. **Chroniken der C64-Szene: Recollection (*World Firsts and Records*, *Survey*, *Cracker’s Map: The Netherlands*), C64-Wiki (*Demo*, *Timetable of C64 demos*), CSDb (*Sodan*, nur im Auszug gelesen).**  
    [atlantis-prophecy.org/recollection/?load=world_of_demos](https://www.atlantis-prophecy.org/recollection/?load=world_of_demos)  
    [atlantis-prophecy.org/recollection (Survey)](https://www.atlantis-prophecy.org/recollection/?load=online_issues&issue=1&sub=article&id=17)  
    [atlantis-prophecy.org/recollection (Niederlande)](https://www.atlantis-prophecy.org/recollection/?load=crackers_map&country=netherlands)  
    [c64-wiki.com/wiki/Demo](https://www.c64-wiki.com/wiki/Demo)  
    [c64-wiki.com/wiki/Timetable_of_C64_demos](https://www.c64-wiki.com/wiki/Timetable_of_C64_demos)  
    [csdb.dk/scener/?id=1817](https://csdb.dk/scener/?id=1817)

78. **Jesper Juul: *Too Much Fun*, Kapitel 3 (Weihnachtsdemo von 1982, offener Rahmen, Julian Rignall in *Zzap!64* vom Dezember 1986).**  
    [jesperjuul.net/c64/3](https://jesperjuul.net/c64/3/)

79. **Stefan Posthuma: *The ST Demo Scene, a History*, ST NEWS 7.3 (*Little Color Demo*, *The Union Demo*, *Punish Your Machine*).**  
    [st-news.com/issues/st-news-volume-7-issue-3/reviews/the-st-demo-scene-a-history](https://st-news.com/issues/st-news-volume-7-issue-3/reviews/the-st-demo-scene-a-history)

80. **Zum Boing Ball: Gary Oberbrunner (Mitschrift eines Vortrags von RJ Mical), Jimmy Maher (*The 68000 Wars*, Part 1 & 2), Dave Farquhar, Hacker News (Aufbau der Demo).**  
    [ftp.icm.edu.pl/packages/aminet/misc/antiq/AmigaInc.txt](https://ftp.icm.edu.pl/packages/aminet/misc/antiq/AmigaInc.txt)  
    [filfre.net/2015/03/the-68000-wars-part-1-lorraine](https://www.filfre.net/2015/03/the-68000-wars-part-1-lorraine/)  
    [filfre.net/2015/04/the-68000-wars-part-2-jack-is-back](https://www.filfre.net/2015/04/the-68000-wars-part-2-jack-is-back/)  
    [dfarq.homeip.net/amigas-debut-demonstration-at-ces-1984](https://dfarq.homeip.net/amigas-debut-demonstration-at-ces-1984/)  
    [news.ycombinator.com/item?id=12330689](https://news.ycombinator.com/item?id=12330689)

81. **Zum Sine-Scroller: Pouët (*Fifth Dream Reprise*, *Timeline of demo effects*).**  
    [pouet.net/prod.php?which=26551](https://www.pouet.net/prod.php?which=26551)  
    [pouet.net/topic.php?which=9413](https://www.pouet.net/topic.php?which=9413)

82. **Zu Tech-Tech und zum Wettlauf der Bobs: Pouët (*TechTech*), Daniel Botz (Demos zum Buch *Kunst, Code und Maschine*).**  
    [pouet.net/prod.php?which=4445](https://www.pouet.net/prod.php?which=4445)  
    [danielbotz.de/demos2.html](https://www.danielbotz.de/demos2.html)

83. **Zu den Vektorbällen: *cruzer*, Liste „Vectorballs“ bei Pouët.**  
    [pouet.net/lists.php?which=288](https://www.pouet.net/lists.php?which=288)

84. **Zu den unbegrenzten Bobs: Pouët (*Megademo* und *Nishiran Preversion* der Dragons), Arnaud Carré (*Graphics Tricks from Boomers*).**  
    [pouet.net/prod.php?which=3841](https://www.pouet.net/prod.php?which=3841)  
    [pouet.net/prod.php?which=17731](https://www.pouet.net/prod.php?which=17731)  
    [arnaud-carre.github.io/2024-09-08-4ktribute](https://arnaud-carre.github.io/2024-09-08-4ktribute/)

85. **Zum Plasma: Wikipedia (*Plasma effect*), Pouët (*Copper dir einen*).**  
    [en.wikipedia.org/wiki/Plasma_effect](https://en.wikipedia.org/wiki/Plasma_effect)  
    [pouet.net/prod.php?which=14580](https://www.pouet.net/prod.php?which=14580)

86. **Zu den Kefrens Bars: StingRay (*Megademo 3*, WHDLoad), Pouët (*A list of oldschool demoeffects*).**  
    [whdload.de/demos/Alcatraz_Megademo3.html](https://whdload.de/demos/Alcatraz_Megademo3.html)  
    [pouet.net/topic.php?which=7523&page=3](https://www.pouet.net/topic.php?which=7523&page=3)

87. **Zu Glenz: Photon / Scoopex (*Stunner Dentro*), Pouët (*Megademo 8*, *Notable Glenz*, *Noobish question* mit einem Auszug aus dem Interview mit Celebrandil in *Freax*).**  
    [scoopex1988.org/stunner-dentro.html](https://www.scoopex1988.org/stunner-dentro.html)  
    [pouet.net/prod.php?which=5088](https://www.pouet.net/prod.php?which=5088)  
    [pouet.net/topic.php?which=11829](https://www.pouet.net/topic.php?which=11829)  
    [pouet.net/topic.php?which=6723](https://www.pouet.net/topic.php?which=6723)

88. **Zum Drehzoomer: Demozoo (*Realtime Zoomer*), Pouët (*Syntax Terror*, *World of Commodore*), fenarinarsa.**  
    [demozoo.org/productions/116611](https://demozoo.org/productions/116611/)  
    [pouet.net/prod.php?which=498](https://www.pouet.net/prod.php?which=498)  
    [pouet.net/prod.php?which=2938](https://www.pouet.net/prod.php?which=2938)  
    [shelter.moe/@fenarinarsa/109426831413792185](https://shelter.moe/@fenarinarsa/109426831413792185)

---

*Stand dieses Buches: Erweiterungsausgabe v2.3 (Three Pillars Edition + Historisches Vorspiel, Komponisten-Zugaben & Geschichte der Demo-Effekte · Chiptunes Fantasy v2.0.0) — Vollständig abgeschlossen (Prolog, Vorspiel V.1–V.8, Teile 1–7 inkl. Zugaben 12a, 12b & 12c, Epilog, Anhänge A–E [40 Hörbeispiele] sowie 88 Quellen).*