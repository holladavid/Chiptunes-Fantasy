# Implementation Plan: Library-Wunschliste (Wave 3)

Stand: 13.12.2026. **Erst die Dateien ablegen, dann die Einträge übernehmen**, sonst zeigt die Jukebox Titel, die sie nicht laden kann. Was sich nicht prüfen ließ, ist mit `PRÜFEN` markiert (im Museumstext als unsichtbarer HTML-Kommentar).

## 1. Überblick

| Block | Titel | Stand |
| :--- | ---: | :--- |
| Amiga: zehn aus Welle 2 | 10 | liegt schon im Repo, zwei Korrekturen (Abschnitt 4) |
| C64 | 15 | 13 HVSC-Pfade geprüft, 2 offen |
| Atari ST mit nachgewiesener Datei | 2 | übernahmebereit |
| Atari ST ohne nachgewiesene Datei | 3 | im SNDH-Archiv suchen |

Bezugsquellen:

- **C64:** HVSC, <https://www.hvsc.c64.org/downloads>. Pfade unten relativ zu `C64Music/MUSICIANS/`.
- **Atari ST:** SNDH-Archiv, <https://sndh.atari.org/download.php> (`sndh2026_lf.zip`, Aufbau `Komponist/Titel.sndh`).
- **Amiga:** Modland und ModArchive. URLs und SHA-256 stehen in `doc/museum/amiga-track-sources.md`.

Diese Archive sind keine Lizenzgeber. Die Rechte bleiben bei den Inhabern.

---

## 2. Commodore 64

### 2.1 Ablage

| Ziel in `tracks/c64/` | HVSC-Pfad | Pfad |
| :--- | :--- | :--- |
| `games/forbidden-forest.sid` | `N/Norman_Paul/Forbidden_Forest.sid` | geprüft |
| `games/thing-on-a-spring.sid` | `H/Hubbard_Rob/Thing_on_a_Spring.sid` | geprüft |
| `games/yie-ar-kung-fu.sid` | `G/Galway_Martin/Yie_Ar_Kung_Fu.sid` | geprüft |
| `games/green-beret.sid` | `G/Galway_Martin/Green_Beret.sid` | geprüft |
| `games/spellbound.sid` | `H/Hubbard_Rob/Spellbound.sid` | geprüft |
| `games/warhawk.sid` | `H/Hubbard_Rob/Warhawk.sid` | geprüft |
| `games/knucklebusters.sid` | `H/Hubbard_Rob/Knucklebusters.sid` | geprüft |
| `games/trap.sid` | `D/Daglish_Ben/Trap.sid` | **PRÜFEN** |
| `games/driller.sid` | `G/Gray_Matt/Driller.sid` | geprüft |
| `games/krakout.sid` | `D/Daglish_Ben/Krakout.sid` | geprüft |
| `games/auf-wiedersehen-monty.sid` | `H/Hubbard_Rob/Auf_Wiedersehen_Monty.sid` | geprüft |
| `games/barbarian.sid` | `J/Joseph_Richard/Barbarian.sid` | **PRÜFEN** |
| `games/skate-or-die-intro.sid` | `H/Hubbard_Rob/Skate_or_Die_intro.sid` | geprüft |
| `games/times-of-lore.sid` | `G/Galway_Martin/Times_of_Lore.sid` | geprüft |
| `games/tetris.sid` | `B/Beben_Wally/Tetris.sid` | geprüft |

### 2.2 `tracks/c64/playlist.js`

```js
    { path: 'games/forbidden-forest.sid',      category: 'games', listTitle: 'Forbidden Forest' },
    { path: 'games/thing-on-a-spring.sid',     category: 'games', listTitle: 'Thing on a Spring' },
    { path: 'games/yie-ar-kung-fu.sid',        category: 'games', listTitle: 'Yie Ar Kung-Fu' },
    { path: 'games/green-beret.sid',           category: 'games', listTitle: 'Green Beret' },
    { path: 'games/spellbound.sid',            category: 'games', listTitle: 'Spellbound' },
    { path: 'games/warhawk.sid',               category: 'games', listTitle: 'Warhawk' },
    { path: 'games/knucklebusters.sid',        category: 'games', listTitle: 'Knucklebusters' },
    { path: 'games/trap.sid',                  category: 'games', listTitle: 'Trap' },
    { path: 'games/driller.sid',               category: 'games', listTitle: 'Driller' },
    { path: 'games/krakout.sid',               category: 'games', listTitle: 'Krakout' },
    { path: 'games/auf-wiedersehen-monty.sid', category: 'games', listTitle: 'Auf Wiedersehen Monty' },
    { path: 'games/barbarian.sid',             category: 'games', listTitle: 'Barbarian' },
    { path: 'games/skate-or-die-intro.sid',    category: 'games', listTitle: 'Skate or Die – Intro' },
    { path: 'games/times-of-lore.sid',         category: 'games', listTitle: 'Times of Lore' },
    { path: 'games/tetris.sid',                category: 'games', listTitle: 'Tetris' },
```

### 2.3 `tracks/c64/museum.js`

In `c64MuseumMetadata` einfügen. Den HVSC-Link ergänzt `museum()` selbst.

```js
    "games/forbidden-forest.sid": museum(
        'PAUL NORMAN — FORBIDDEN FOREST (1983)',
        `Ein Wald voller Monster, ein Bogenschütze und Musik, die dem frühen C64 Horrorfilm-Gänsehaut beibrachte. <strong>Paul Norman</strong> lieferte sie für Cosmi, zwei Jahre bevor Rob Hubbard sein erstes Spiel vertonte.`,
        `<strong>18 Subsongs · MOS 6581 · NTSC</strong>. Der Header meldet NTSC, der Player schaltet entsprechend den Takt um.`,
        deepsid('/MUSICIANS/N/Norman_Paul/Forbidden_Forest.sid'),
        csdbSid(21777, 'Forbidden Forest')
    ),
    "games/thing-on-a-spring.sid": museum(
        'ROB HUBBARD — THING ON A SPRING (1985)',
        `Hier beginnt die Legende: Die Titelmusik zu Gremlins Hüpf-Abenteuer war <strong>Rob Hubbards</strong> erstes Spielthema. Noch im selben Jahr folgten <em>Monty on the Run</em> und <em>Commando</em>.`,
        `<strong>17 Subsongs · Hauptstück ca. 3:38</strong> in Hubbards eigenem Replay. Wer seinen Werdegang hören will, fängt hier an. <!-- PRÜFEN: Subsongzahl am SID-Header -->`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Thing_on_a_Spring.sid'),
        { label: 'Wikipedia: Rob Hubbard', url: 'https://en.wikipedia.org/wiki/Rob_Hubbard' }
    ),
    "games/yie-ar-kung-fu.sid": museum(
        'MARTIN GALWAY — YIE AR KUNG-FU (1985)',
        `Imagine brachte Konamis Prügel-Automaten auf den C64, und <strong>Martin Galway</strong> übersetzte die Automatenmusik von <strong>Miki Higashino</strong> in SID-Sprache. In der Fan-Abstimmung zu den HVSC-Top-100 (2000) ist das Stück vertreten.`,
        `<strong>19 Subsongs · Hauptstück ca. 9:00</strong>. Ein ganzer Automatenabend in einer Datei: Gegnerwechsel und Game Over haben eigene Nummern. <!-- PRÜFEN: Subsongzahl am SID-Header -->`,
        deepsid('/MUSICIANS/G/Galway_Martin/Yie_Ar_Kung_Fu.sid'),
        { label: 'SLAY Radio: Yie Ar Kung-Fu', url: 'https://www.slayradio.org/songinfo/2756' }
    ),
    "games/green-beret.sid": museum(
        'MARTIN GALWAY — GREEN BERET (1986)',
        `Die C64-Fassung von Konamis Kommando-Automaten lebt zu einem guten Teil von <strong>Martin Galways</strong> Musik. In der Fan-Abstimmung zu den HVSC-Top-100 (2000) landete sie auf Platz 22.`,
        `<strong>21 Subsongs (Start 1) · MOS 6581 · PAL</strong> in rund 12 KB. Galway ist dafür bekannt, SID-Register mitten in der Note zu verändern, daher sein typischer Echo-Klang.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Green_Beret.sid'),
        csdbSid(13271, 'Green Beret')
    ),
    "games/spellbound.sid": museum(
        'ROB HUBBARD — SPELLBOUND (1986)',
        `Magic Knight in einem verzauberten Schloss, erschienen auf Mastertronics Budget-Label MAD. <strong>Rob Hubbard</strong> lieferte zum kleinen Preis Musik im großen Format.`,
        `<strong>13 Subsongs · Hauptstück ca. 5:41</strong>. Langes Titelstück, daneben Jingles und Effekte. <!-- PRÜFEN: Subsongzahl am SID-Header -->`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Spellbound.sid')
    ),
    "games/warhawk.sid": museum(
        'ROB HUBBARD — WARHAWK (1986)',
        `Firebirds Shooter bekam eines der treibendsten <strong>Hubbard</strong>-Stücke. Der STIL-Kommentar der HVSC verrät: Es ist eine erweiterte Fassung seiner Nummer <em>Proteus</em>, ab Sekunde 18 identisch.`,
        `<strong>PSID v2 · 18 Subsongs (Start 1) · MOS 6581 · PAL</strong>. Hauptstück 4:24, dazu viele kurze Jingles.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Warhawk.sid'),
        { label: '6581.nl: STIL zu Warhawk', url: 'https://6581.nl/?info=please&path=C64Music%2FMUSICIANS%2FH%2FHubbard_Rob%2FWarhawk.sid' }
    ),
    "games/knucklebusters.sid": museum(
        'ROB HUBBARD — KNUCKLEBUSTERS (1986)',
        `Ein Melbourne-House-Actionspiel, das Musikfans aus einem Grund kennen: Hier steckt <strong>Rob Hubbards</strong> längste Komposition, rund 17 Minuten. Bitte Sitzfleisch mitbringen.`,
        `<strong>11 Subsongs</strong> in Hubbards Replay. <!-- PRÜFEN: welcher Subsong das 17-Minuten-Stück ist -->`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Knucklebusters.sid'),
        { label: 'Wikipedia: Rob Hubbard', url: 'https://en.wikipedia.org/wiki/Rob_Hubbard' }
    ),
    "games/trap.sid": museum(
        'BEN DAGLISH — TRAP (1986)',
        `Alligatas <em>Trap</em> gehört zu den Stücken, für die man <strong>Ben Daglish</strong> (1966–2018) bis heute kennt, neben <em>The Last Ninja</em> und <em>Deflektor</em>.`,
        `<strong>2 Subsongs · MOS 6581 · PAL</strong> in gut 4 KB. <!-- PRÜFEN: HVSC-Pfad -->`,
        deepsid('/MUSICIANS/D/Daglish_Ben/Trap.sid'),
        csdbSid(10359, 'Trap'),
        { label: 'Wikipedia: Ben Daglish', url: 'https://en.wikipedia.org/wiki/Ben_Daglish' }
    ),
    "games/driller.sid": museum(
        'MATT GRAY — DRILLER (1987)',
        `Incentives <em>Driller</em> führte die Freescape-Engine ein: begehbares 3D auf einem 8-Bitter. <strong>Matt Grays</strong> Titelstück wurde selbst ein Klassiker und erreichte in der HVSC-Fan-Abstimmung 2000 Platz 54.`,
        `<strong>MOS 6581</strong>. Ein langes, düsteres Stück, das Geduld belohnt. <!-- PRÜFEN: Subsongzahl und Länge -->`,
        deepsid('/MUSICIANS/G/Gray_Matt/Driller.sid'),
        csdb(138196, 'Music from Driller')
    ),
    "games/krakout.sid": museum(
        'BEN DAGLISH — KRAKOUT (1987)',
        `Gremlins Antwort auf <em>Arkanoid</em>, um 90 Grad gedreht: Der Schläger sitzt an der Seite. <strong>Ben Daglish</strong> sorgt dafür, dass das Steineklopfen Tempo hat.`,
        `<strong>22 Subsongs (Start 1) · MOS 6581 · PAL</strong> in rund 6 KB: viel Material auf wenig Platz.`,
        deepsid('/MUSICIANS/D/Daglish_Ben/Krakout.sid'),
        csdbSid(10335, 'Krakout')
    ),
    "games/auf-wiedersehen-monty.sid": museum(
        'ROB HUBBARD & BEN DAGLISH — AUF WIEDERSEHEN MONTY (1987)',
        `Gipfeltreffen bei Gremlin: <strong>Hubbard</strong> besuchte für zwei Tage <strong>Daglish</strong>, heraus kam ein dramatisches Titelstück von rund sechs Minuten mit jaulender SID-„Gitarre“. Maulwurf Monty reist derweil durch Europa, um sich die griechische Insel Montos zu kaufen.`,
        `<strong>13 Subsongs · MOS 6581 · PAL</strong>. Laut STIL ist Subsong 1 das Gemeinschaftswerk; den Rest schrieb Hubbard, einiges davon von Daglish zu Papier gebracht. An den Grenzen erklingen kurze Nationalhymnen.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Auf_Wiedersehen_Monty.sid'),
        csdbSid(14283, 'Auf Wiedersehen Monty'),
        { label: 'C64-Wiki', url: 'https://www.c64-wiki.com/wiki/Auf_Wiedersehen_Monty' }
    ),
    "games/barbarian.sid": museum(
        'RICHARD JOSEPH — BARBARIAN (1987)',
        `Palace verkaufte <em>Barbarian</em> mit viel Haut auf dem Cover (Maria Whittaker und Michael Van Wijk posierten) und mit rollenden Köpfen im Spiel. <strong>Richard Joseph</strong> gab dem Gemetzel eine fast feierliche Titelmusik.`,
        `Drei SID-Stimmen mit Orchester-Ambitionen. <!-- PRÜFEN: HVSC-Pfad, Subsongzahl und Länge -->`,
        deepsid('/MUSICIANS/J/Joseph_Richard/Barbarian.sid'),
        { label: 'Wikipedia: Barbarian', url: 'https://en.wikipedia.org/wiki/Barbarian:_The_Ultimate_Warrior' }
    ),
    "games/skate-or-die-intro.sid": museum(
        'ROB HUBBARD — SKATE OR DIE, INTRO (1987)',
        `Electronic Arts holte <strong>Hubbard</strong> aus England, damit er die Titelmusik schreibt, und bekam eine verzerrte E-Gitarre aus dem C64: Rock-Samples auf einem Chip, der dafür nie gedacht war.`,
        `<strong>1 Subsong · Samples über das Lautstärkeregister</strong>. Der Trick lebt von einer Eigenheit des 6581, auf einem unmodifizierten 8580 geht er weitgehend verloren. Für NTSC geschrieben, Header „PAL &amp; NTSC“: Der Player spielt PAL, also etwas langsamer. <!-- PRÜFEN: Play-Adresse $0000 (eigener Interrupt) auf dem Exact-Core testen -->`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Skate_or_Die_intro.sid'),
        csdbSid(14349, 'Skate or Die (intro)'),
        { label: 'C64-Wiki', url: 'https://www.c64-wiki.com/wiki/Skate_or_Die!' }
    ),
    "games/times-of-lore.sid": museum(
        'MARTIN GALWAY — TIMES OF LORE (1988)',
        `Für Origins Rollenspiel-Abenteuer tauschte <strong>Martin Galway</strong> Arcade-Krawall gegen Mittelalter: Stücke, die nach Lagerfeuer und Landstraße klingen.`,
        `<strong>11 Subsongs · Titel ca. 7:40</strong>. Dichter, mehrstimmig wirkender Satz aus nur drei Stimmen. <!-- PRÜFEN: Subsongzahl am SID-Header -->`,
        deepsid('/MUSICIANS/G/Galway_Martin/Times_of_Lore.sid')
    ),
    "games/tetris.sid": museum(
        'WALLY BEBEN — TETRIS (1988)',
        `Während die Steine fallen, spielt <strong>Wally Beben</strong> etwas ganz anderes als den späteren Game-Boy-Ohrwurm: ein düsteres, langsam wachsendes Epos von rund 26 Minuten, eine der längsten SID-Kompositionen. Die SID-Fans wählten es 2000 in die HVSC-Top-100.`,
        `<strong>1 Subsong · MOS 6581</strong>. Ein einziger langer Durchlauf, ein Härtetest für jeden Player. <!-- PRÜFEN: Dateiformat (laut HVSC-Mirror RSID) -->`,
        deepsid('/MUSICIANS/B/Beben_Wally/Tetris.sid'),
        { label: 'C64-Wiki: Tetris', url: 'https://www.c64-wiki.com/wiki/Tetris' }
    ),
```

### 2.4 Songlängen nicht vergessen

`js/content/songlengths.js` braucht je Titel einen Eintrag aus der HVSC-Datei `DOCUMENTS/Songlengths.md5`. Ohne ihn gilt pauschal 3:00, *Tetris* wäre also nach drei von 26 Minuten vorbei.

Schlüssel: `forbiddenforest`, `thingonaspring`, `yiearkungfu`, `greenberet`, `spellbound`, `warhawk`, `knucklebusters`, `trap`, `driller`, `krakout`, `aufwiedersehenmonty`, `barbarian`, `skateordieintro`, `timesoflore`, `tetris`.

---

## 3. Atari ST

### 3.1 Ablage

| Ziel in `tracks/atari/` | Quelle | Stand |
| :--- | :--- | :--- |
| `demoscene/xia-gritty.sndh` | SNDH `Excellence_In_Art/Gritty.sndh`, <https://sndh.atari.org/?ID=1181> (14.614 Bytes) | nachgewiesen |
| `demoscene/dma-sc-ucm-16-intro.sndh` | <https://sndh.atari.org/sndh/sndh_lf/Dma-Sc/UCM_16_Intro.sndh> | nachgewiesen |
| `games/gods.sndh` | im SNDH-Archiv suchen | offen |
| `games/speedball-2.sndh` | im SNDH-Archiv suchen | offen |
| `games/chaos-engine.sndh` | im SNDH-Archiv suchen | offen, noch ohne Museumstext |

Suche im Archiv: `unzip -l sndh2026_lf.zip | grep -iE "gods|speedball|chaos"`

### 3.2 `tracks/atari/playlist.js`

```js
    { path: 'demoscene/xia-gritty.sndh',          category: 'demoscene', title: 'Excellence in Art – Gritty', listTitle: 'XiA – Gritty' },
    { path: 'demoscene/dma-sc-ucm-16-intro.sndh', category: 'demoscene', title: 'Dma-Sc – UCM 16 Intro',      listTitle: 'Dma-Sc – UCM 16 Intro' },
    // erst übernehmen, wenn die Datei da ist:
    // { path: 'games/gods.sndh',        category: 'games', title: 'Gods – Into the Wonderful',   listTitle: 'Gods' },
    // { path: 'games/speedball-2.sndh', category: 'games', title: 'Speedball 2 – Brutal Deluxe', listTitle: 'Speedball 2' },
```

### 3.3 `tracks/atari/museum.js`

```js
    "demoscene/xia-gritty.sndh": museum(
        'EXCELLENCE IN ART — GRITTY (1992)',
        `<strong>Excellence in Art</strong> (XiA), das ist der Schwede <strong>Per Almered</strong>: Coder, Grafiker und Musiker in einer Person. <em>Gritty</em> stammt von 1992, als der ST seine zweite Jugend in der Demoscene erlebte.`,
        `<strong>SNDH · 14.614 Bytes</strong>: originaler 68000-Replay statt Registeraufzeichnung. <!-- PRÜFEN: laut Videobeschreibung mit dem Synth „Megatizer“ für Chip-Musix-Menu #1 entstanden -->`,
        sndh(1181, 'Gritty'),
        demozooMusic(113698, 'Gritty')
    ),
    "demoscene/dma-sc-ucm-16-intro.sndh": museum(
        'DMA-SC — UCM 16 INTRO (1999)',
        `<strong>Mathieu Stempell</strong> alias <strong>Dma-Sc</strong> (Sector One, Frankreich) hält den YM2149 weit über die Spielezeit hinaus am Leben. Dieses Stück schrieb er für das Intro von <em>Undercover Magascene #16</em> der Dead Hackers Society.`,
        `<strong>SNDH</strong> für ST/E, läuft als originaler 68000-Code. <!-- PRÜFEN: nutzt die Datei STE-DMA-Sound? -->`,
        demozooMusic(66768, 'UCM 16 Intro'),
        { label: 'Demozoo: Dma-Sc', url: 'https://demozoo.org/sceners/2568/' }
    ),
    "games/gods.sndh": museum(
        'NATION 12 — GODS / INTO THE WONDERFUL (1991)',
        `Die Bitmap Brothers holten sich Pop-Prominenz ins Haus: <strong>Nation 12</strong>, das Projekt von <strong>John Foxx</strong> und <strong>Tim Simenon</strong> (Bomb the Bass), lieferte <em>Into the Wonderful</em>. Die Amiga-Fassung liegt schon in deiner Jukebox, der Vergleich lohnt.`,
        `<!-- PRÜFEN: nach dem Fund der Datei Ripper, Subtunes und Technik aus dem SNDH-Header ergänzen -->Die ST-Fassung zum Gegenhören.`,
        { label: 'Wikipedia: Gods', url: 'https://en.wikipedia.org/wiki/Gods_(video_game)' }
    ),
    "games/speedball-2.sndh": museum(
        'NATION 12 — SPEEDBALL 2: BRUTAL DELUXE (1990)',
        `Der Zukunftssport der Bitmap Brothers bekam wie <em>Gods</em> ein Thema von <strong>Nation 12</strong>. Wer vom Amiga noch den Eisverkäufer-Ruf im Ohr hat, hört hier die ST-Schwester.`,
        `<!-- PRÜFEN: nach dem Fund der Datei Technik aus dem SNDH-Header ergänzen -->Vergleichsstück zur Amiga-Fassung.`,
        { label: 'Wikipedia: Speedball 2', url: 'https://en.wikipedia.org/wiki/Speedball_2:_Brutal_Deluxe' }
    ),
```

Die beiden letzten Einträge erst zusammen mit der Datei übernehmen.

---

## 4. Amiga

### 4.1 Welle 2 übernehmen

Playlist-Zeilen und Museumstexte stehen fertig in `doc/implementation-plans/Amiga-playlist-expansion-wave2.md`. Die zehn Pfade passen zu Test, Verifikationsbericht und Quellendoku. **Vor dem Übernehmen zwei Korrekturen:**

**a) Condom Corruption: falscher Komponist.** Der Plan setzt Travolta mit Jogeir Liljedahl gleich (Tabelle und Museumstext). Travolta ist laut ExoticA **Rune Svendsen**. Ersatzeintrag:

```js
    "demoscene/condom-corruption.mod": museum(
        'TRAVOLTA / SPACEBALLS — STATE OF THE ART / CONDOM CORRUPTION (1992)',
        `Auf <strong>The Party 1992</strong> gewann die norwegische Gruppe <strong>Spaceballs</strong> mit <em>State of the Art</em> den Demo-Wettbewerb: tanzende Silhouetten zu Techno, später sogar auf MTV zu sehen. Die Musik des Hauptteils stammt von <strong>Travolta</strong> alias <strong>Rune Svendsen</strong>, das Intro-Stück schrieb <strong>Paal Granum</strong>.`,
        `<strong>4-Kanal-ProTracker-MOD (230.652 Bytes)</strong>. Die Demo lebt davon, dass jede Bewegung auf dem Takt sitzt: ein guter Prüfstein für das Timing des Paula-Cores.`,
        demozooMusic(516, 'Condom Corruption'),
        modarchive(39162, 'Condom Corruption'),
        exotica('State_of_the_Art', 'State of the Art')
    ),
```

**b) Enigma: falsche Quelle.** Den Aufruf `modarchive(42146, …)` durch die folgende Zeile ersetzen. Der Test `amiga-curation` verlangt die Modland-Datei und verbietet die ID 42146.

```js
        { label: 'Modland: the final hyperbase.mod', url: 'https://modland.com/pub/modules/Protracker/Firefox/coop-Tip/the%20final%20hyperbase.mod' }
```

Der Helfer `modarchive` fehlt noch in `museum.js`; der Plan bringt ihn mit. Die übrigen Texte aus dem Plan habe ich nicht Satz für Satz geprüft.

### 4.2 Blockiert oder offen

| Wunschtitel | Komponist | Hindernis |
| :--- | :--- | :--- |
| *Turrican II* (Original), *Apidya* | Chris Hülsbeck | TFMX, Player fehlt |
| *Amegas* (1987) | Karsten Obarski | 15-Instrumente-Soundtracker; der MOD-Parser nimmt nur 31 |
| *Battle Squadron* | Ron Klaren | eigener Treiber |
| *Lionheart*, *Ambermoon* | Matthias Steinwachs | Format noch nicht geprüft |

Offen bleiben auch die C64-Szenemusiker JCH, Drax, Jeff und Jammer: Dafür sind noch keine konkreten Stücke ausgewählt.

---

## 5. Abnahme

- **Zählstände in den Tests anpassen:** `test/c64-curation.test.mjs` 67 → 82 (Games 50 → 65). `test/atari-playlist.test.mjs` 115 → 117, Demoscene 34 → 36, SNDH 15 → 17 (mit Gods und Speedball 2: 119, Games 81 → 83, SNDH 19).
- **Amiga:** `tools/amiga-curation.test.mjs` erwartet bereits 83. Die gepinnten Prüfsummen im Verifikationsbericht müssen neu erzeugt werden.
- **README:** Tabelle „On the disk“ auf C64 82, Amiga 83, Atari ST 117 setzen.
- **Im Player:** jeden neuen Titel anspielen, vor allem *Skate or Die*, *Tetris*, *Forbidden Forest* und die SNDH-Dateien.

Commit-Vorschlag für den Import:

```
feat(library): add wave 3 tracks with museum entries

- add C64 classics by Hubbard, Galway, Daglish, Gray and others
- add the ten Amiga wave 2 modules and fix two museum sources
- add Atari ST demoscene tunes by XiA and Dma-Sc
- update song lengths, test counts and README table
```
