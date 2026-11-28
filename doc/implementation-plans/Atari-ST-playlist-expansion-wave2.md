# Implementation Plan: Atari ST Playlist Expansion (Wave 2)

## 1. Überblick & Kurationsziel

Ausbau der Atari-ST-Playlist von **86 auf 100 Tracks** (+14 Meilensteine: **+7 Games**, **+7 Demoscene**), um die größte Schieflage von Wave 1 zu beheben – aktuell stammen über 80 % der Tracks von Jochen Hippel – und fehlende Komponisten, Länder sowie Epochen abzudecken:

- **Spiele-Kanon (`games/`):** Einführung von sechs bisher komplett fehlenden ST-Soundtrack-Größen – **Dave Lowe (`Uncle Art`)** (*IK+*), **Jason C. Brooke** (*Out Run*), **Jonathan Dunn** (*RoboCop*), **Ben Daglish** (*Lotus Esprit Turbo Challenge*), **Jean Baudlot** (*Future Wars*, erster französischer ST-Spiele-Score von Delphine Software) und **Count Zero** (*Awesome*, Psygnosis) – plus **Big Alec** auf der Spiele-Seite mit Thalions spätem 3D-Polygonepos *No Second Prize* (das im Museumstext zu *Punish Your Machine* bereits angeteasert wird).
- **Demoscene (`demoscene/`):** Schließen der **Vor-1989-Lücke** (*The B.I.G. Demo*, Jan. 1988), Ergänzung der fehlenden europäischen Szenen aus **Schweden** (**AN Cool / The CareBears** – *SoWatt*, 1989), **Großbritannien** (**Count Zero / Electronic Images** – *Decade Demo*, 1991) und **Frankreich** (**Lap / NeXT** – *Phaleon GigaDemo*, 1992; **Jess / The Overlanders** – *A Sixties Slow*, 1992/93), sowie Durchbrechen der **1993er Zeitgrenze** bis in die **Sync-Buzzer-/YM-Rockerz-Ära** (**Tao / Cream** & **505 / Checkpoint**).

### Wichtige Erkenntnisse aus dem Archiv- & Format-Check vorab

1. **`.ym`-Registerdump vs. `.sndh` (68000-Code) & Quartet-Soundtracks (warum z. B. *Shadow of the Beast* fehlt):**
   - Klassiker wie **Shadow of the Beast** oder **Speedball 2** liefen auf dem Atari ST über **Quartet** (4-Kanal-Software-Sample-Mixing) und nicht als reguläres YM2149-Register-Sequencing. Ebenso benötigen späte **STE-DMA-/MS3-Demos** echte 68000-/MFP-Emulation im **`.sndh`**-Format, während `tracks/atari/playlist.js` aktuell rein über `loadYmFile` (`.ym`-Frames) abspielt.
   - **Lösung:** Das in `tracks/atari/SOURCES.md` genutzte Referenzarchiv **`nguillaumin/ym-jukebox`** (Commit `a0acaa0867cd5473e679b8c952393128e24b7948`) enthält echte `.ym`-Captures von **Tao** (`/Tao (Frank Seemann)/Songs That Makes You Go Hmm 1/Ace 2.ym`), **505** (6 Einträge unter `505` / `505 (Nils Feske)` / `505/Checkpoint`), **Jess**, **Lap**, **Count Zero**, **Jean Baudlot**, **Ben Daglish** und **Dave Lowe**.
   - **Direktes Klangduell in der Jukebox:** Weil sowohl **Mad Max’ *Ace II Digital* (1988)** als auch **Taos *Ace II* (1991)** verifiziert in `ym-jukebox` vorliegen, stehen sich derselbe Rob-Hubbard-Klassiker in zwei grundverschiedenen ST-Technikgenerationen gegenüber.

2. **Achtung vor „falschen Freunden“ in `ym-jukebox` (Spectrum AY & Amstrad CPC statt Atari ST):**
   - Da `ym-jukebox` auch Modland `/pub/modules/YM/` einbindet, liegen dort zahlreiche `.ym`-Dateien anderer AY/YM-Rechner – z. B. **Amstrad CPC** oder **ZX Spectrum 128K**.
   - **Pflichtcheck beim Entpacken:** Im YM5!/YM6!-Header muss der Master-Takt **`2000000` Hz (2 MHz = Atari ST)** stehen (nicht `1773400` Hz = ZX Spectrum oder `1000000` Hz = Amstrad CPC).

3. **YM6!-Spezialeffekte als Emulator-Stresstest (`SID voice` & `Sync Buzzer`):**
   - Während Wave 1 primär reine 50-Hz-Dumps und `Digidrums` (*Wings of Death*, *Lethal Xcess*, *Punish Your Machine*) nutzt, kodiert **YM6!** bis zu zwei Timer-Effekte pro Frame (`SID voice`, `Digidrum`, `Sinus SID`, `Sync Buzzer`). Die Tracks von **Tao**, **505** und **The B.I.G. Demo (`Ace 2 Digital`)** dienen gezielt als Emulator-Stresstest.

4. **LH5-Entpacken & `B`–`Z`-Pfade lokal auflösen:**
   - Alle `.ym`-Dateien in `nguillaumin/ym-jukebox` sind **LH5-komprimiert** und müssen vor dem Ablegen entpackt werden.
   - Die 4 direkt verifizierten `data/...`-Pfade (`Ace 2 Digital.ym`, `Awesome 6.ym`, `A Sixties Slow.ym`, `Songs That Makes You Go Hmm 1/Ace 2.ym`) sowie verifizierte Fallbacks (`Altered Beast 1.ym`, `Artura 1.ym`) sind bereits fest hinterlegt; für die übrigen `B`–`Z`-Dateien liegt in Schritt 1 ein lokales Such-Skript bei.

---

## 2. Dateimapping & `ym-jukebox`-Quellen

| Zielpfad in `tracks/atari/` | Quelle in `nguillaumin/ym-jukebox` (`data/...`) | Jahr | Komponist | Format- & Emulations-Hinweis |
| :--- | :--- | :--- | :--- | :--- |
| `games/ik-plus.ym` | *lokal auflösen:* `Uncle Art (Dave Lowe)` / `Dave Lowe` → `*IK*` *(Fallback verifiziert: `Uncle Art (Dave Lowe)/Altered Beast 1.ym`)* | 1988 | Dave Lowe (Orig. Rob Hubbard) | 2 MHz YM2149 · 50 Hz |
| `games/out-run-magical-sound-shower.ym` | *lokal auflösen:* `Jason*Brooke*` → `*Out*Run*` / `*Magical*` | 1988 | Jason C. Brooke (Orig. Hiroshi Kawaguchi) | 2 MHz YM2149 · Arcade-Tape-Transkription |
| `games/robocop-title.ym` | *lokal auflösen:* `Jonathan Dunn` → `*Robocop*` | 1988 | Jonathan Dunn | 2 MHz YM2149 (Clock prüfen: ST vs. ZX!) |
| `games/lotus-esprit-turbo-challenge.ym` | *lokal auflösen:* `Daglish*` / `Ben Daglish` → `*Lotus*` *(Fallback verifiziert: `Daglish Ben/Artura 1.ym`)* | 1990 | Ben Daglish | 2 MHz YM2149 (Clock prüfen: ST vs. CPC/ZX!) |
| `games/future-wars.ym` | *lokal auflösen:* `Jean Baudlot` (4 Tracks im Index) → `*Future*` / `*Voyageurs*` / `*Operation*` | 1989 | Jean Baudlot | 2 MHz YM2149 · Delphine-Klassiker |
| `games/awesome.ym` | **`Count Zero (Nic Alderton)/Awesome 6.ym`** *(verifiziert)* | 1991 | Count Zero (Nic Alderton) | 2 MHz YM2149 · 02:01 Min. |
| `games/no-second-prize.ym` | *lokal auflösen:* `Big Alec*` / `Gunnar Gaubatz*` → `*No*Second*Prize*` *(oder aus `sndh.atari.org` dumpen)* | 1992/93 | Big Alec (Orig. Matthias Steinwachs) | 2 MHz YM2149 · Thalion-Spätwerk |
| `demoscene/big-demo/ace-2-digital.ym` | **`Hippel.Jochen (Mad Max)/Big Demo/Ace 2 Digital.ym`** *(verifiziert)* | 1988 | Mad Max (Orig. Rob Hubbard) | **Stresstest:** 08:00 Min. · frühe 4-Bit-DAC-Drums |
| `demoscene/sowatt/techtron.ym` | *lokal auflösen:* `AN Cool/` → `Techtron*` / `Sowatt*` *(Fallback verifiziert: `AN Cool/ancool2.ym`–`6.ym`)* | 1989 | AN Cool (Anders Nilsson / TCB) | 2 MHz YM2149 · Schwedische Demo-Schule |
| `demoscene/decade-demo/reset.ym` | *lokal auflösen:* `Count Zero*` → `*Decade*Reset*` | 1991 | Count Zero (Electronic Images) | 2 MHz YM2149 · reiner 68000-Hex-Synth |
| `demoscene/phaleon/intro.ym` | *lokal auflösen:* `Lap*` / `LAP*` → `*Phaleon*Intro*` *(30+ Lap-Tracks im Index)* | 1992 | Lap (NeXT) | 2 MHz YM2149 · 4-Disk-GigaDemo |
| `demoscene/overlanders/a-sixties-slow.ym` | **`Jess (Jean-Sebastien Gerard)/A Sixties Slow.ym`** *(verifiziert)* | 1992/93 | Jess (Overlanders) | 2 MHz YM2149 · 04:10 Min. · OVR-Kult |
| `demoscene/cream/ace-2.ym` | **`Tao (Frank Seemann)/Songs That Makes You Go Hmm 1/Ace 2.ym`** *(verifiziert)* | 1991 | Tao (Orig. Rob Hubbard) | **Stresstest:** 05:55 Min. · SID-Emulation (oder *Hmm 2* 1996) |
| `demoscene/checkpoint/505-ym-rockerz.ym` | *lokal auflösen:* `505*` (6 Einträge im Index) → besten Track auswählen (z. B. *Suretrip*, *Wave Upon Wave*, *Weird*, *YM Pop*) | ca. 1999–2003 | 505 (Nils Feske / Checkpoint) | **Stresstest:** Spät-90er/2000er YM6!-Tricks |

---

## 3. Code-Änderungen

### Schritt 1: Dateien aus `ym-jukebox` finden, LH5-entpacken & Header prüfen

Im Root des lokalen `nguillaumin/ym-jukebox`-Checkouts (Commit `a0acaa0867cd5473e679b8c952393128e24b7948`) zunächst die exakten Dateipfade für `B`–`Z` auflösen:

```bash
node -e '
const fs = require("fs"), path = require("path");
const patterns = [
  /ik\+|international.?karate|altered.?beast/i,
  /out.?run|magical.?sound/i,
  /robocop/i,
  /lotus|switchblade|artura/i,
  /future.?wars|voyageurs|operation.?stealth|baudlot/i,
  /no.?second.?prize/i,
  /techtron|sowatt|ancool/i,
  /decade/i,
  /phaleon/i,
  /505|suretrip|ym.?pop|hmm.?2/i
];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (patterns.some(rx => rx.test(p))) console.log(p);
  }
}
walk("data");
'
```

Anschließend alle 14 `.ym`-Dateien mit `lha` entpacken, in die Zielpfade unter `tracks/atari/` kopieren und per Header-Prüfung verifizieren (`YM3!`/`YM5!`/`YM6!` unkomprimiert, Master-Clock `2000000 Hz` = Atari ST):

```bash
# Beispiel pro Datei:
lha x "data/Count Zero (Nic Alderton)/Awesome 6.ym"

# Header + Atari-ST-Takt (Offset 22..25 bei YM5!/YM6!, Big-Endian uint32 = 2000000) prüfen:
node -e '
const fs = require("fs");
for (const f of process.argv.slice(1)) {
  const b = fs.readFileSync(f);
  const magic = b.slice(0, 4).toString("ascii");
  const clock = (magic === "YM5!" || magic === "YM6!") ? b.readUInt32BE(22) : null;
  console.log(f, "->", magic, clock ? `${clock} Hz` : "(YM3/Legacy)");
}
' tracks/atari/games/*.ym tracks/atari/demoscene/**/*.ym
```

### Schritt 2: `tracks/atari/playlist.js` erweitern

Den Header-Kommentar von `86` auf `100 Tracks` aktualisieren und die 14 neuen Einträge chronologisch (bzw. unter `1992–1993` und erweitertem Demoscene-Block `1988–2003`) in `atariTracks` einsortieren:

```javascript
// Atari ST YM2149 Jukebox Playlist Registry (100 Tracks: Games & Demoscene).

// --- GAMES: 1987–1988 ---
// ... direkt nach bionic-commando.ym (1988):
    { path: 'games/ik-plus.ym',                        category: 'games', title: 'IK+ (International Karate +)',         listTitle: 'IK+' },
    { path: 'games/out-run-magical-sound-shower.ym',   category: 'games', title: 'Out Run – Magical Sound Shower',       listTitle: 'Out Run – Magical Sound Shower' },
    { path: 'games/robocop-title.ym',                  category: 'games', title: 'RoboCop – Titel',                      listTitle: 'RoboCop – Titel' },

// --- GAMES: 1989 ---
// ... direkt nach xenon-2/megablast.ym (1989):
    { path: 'games/future-wars.ym',                    category: 'games', title: 'Future Wars – Time Travellers',        listTitle: 'Future Wars' },

// --- GAMES: 1990–1991 ---
// ... direkt nach enchanted-land-intro.ym (1990):
    { path: 'games/lotus-esprit-turbo-challenge.ym',   category: 'games', title: 'Lotus Esprit Turbo Challenge',         listTitle: 'Lotus Esprit Turbo Challenge' },
// ... nach turrican-2-desert-rocks.ym / vor lethal-xcess (1991):
    { path: 'games/awesome.ym',                        category: 'games', title: 'Awesome',                              listTitle: 'Awesome' },

// --- GAMES: 1992–1993 ---
// ... nach ...amberstarTracks (1992):
    { path: 'games/no-second-prize.ym',                category: 'games', title: 'No Second Prize',                      listTitle: 'No Second Prize' },

// --- DEMOSCENE (1988–2003) ---
// ... ganz am Anfang vor thalion-intro.ym (1988):
    { path: 'demoscene/big-demo/ace-2-digital.ym',     category: 'demoscene', title: 'The B.I.G. Demo – Ace II Digital', listTitle: 'B.I.G. Demo – Ace II Digital' },
// ... direkt nach den union-demo-Tracks (Aug. 1989):
    { path: 'demoscene/sowatt/techtron.ym',            category: 'demoscene', title: 'SoWatt – TechTron',                listTitle: 'SoWatt – TechTron' },
// ... direkt nach punish-your-machine/best-part-of-creation.ym (1991):
    { path: 'demoscene/decade-demo/reset.ym',          category: 'demoscene', title: 'Decade Demo – Reset',              listTitle: 'Decade Demo – Reset' },
    { path: 'demoscene/cream/ace-2.ym',                category: 'demoscene', title: 'Songs That Make You Go Hmm – Ace II', listTitle: 'Hmm 1 – Ace II' },
// ... ab Mai 1992 / 1992–93:
    { path: 'demoscene/phaleon/intro.ym',              category: 'demoscene', title: 'Phaleon GigaDemo – Intro',         listTitle: 'Phaleon – Intro' },
    { path: 'demoscene/overlanders/a-sixties-slow.ym', category: 'demoscene', title: 'The Overlanders – A Sixties Slow', listTitle: 'A Sixties Slow' },
// ... ganz am Ende nach shades-giana-remix.ym (ca. 1999–2003):
    { path: 'demoscene/checkpoint/505-ym-rockerz.ym',  category: 'demoscene', title: 'Checkpoint / YM Rockerz – 505',    listTitle: '505 – YM Rockerz' },
```

*(Hinweis: Falls die Sidebar nach Ordnerpfaden gruppiert, können die `listTitle`-Werte bei den Unterordnern wie `demoscene/phaleon/intro.ym` optional genauso kurz gehalten werden wie bei `synergy/main-menu.ym` → `Intro`, `TechTron`, `Reset`, `Ace II`.)*

### Schritt 3: `tracks/atari/SOURCES.md` fortschreiben

Analog zur bisherigen Wave-1-Tabelle in `tracks/atari/SOURCES.md` einen Abschnitt `## Datenquelle der 14 neuen YM-Dateien (Wave 2)` anlegen:

```markdown
## Datenquelle der 14 neuen YM-Dateien (Wave 2)

Die neuen Registerdumps stammen aus dem Referenzarchiv **YM Jukebox** (`a0acaa0867cd5473e679b8c952393128e24b7948`) und wurden aus ihren LH5-Containern entpackt:

| Projektdatei | Pfad im Referenzarchiv | Innerer Dateiname |
|---|---|---|
| `games/ik-plus.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `games/out-run-magical-sound-shower.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `games/robocop-title.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `games/future-wars.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `games/lotus-esprit-turbo-challenge.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `games/awesome.ym` | `data/Count Zero (Nic Alderton)/Awesome 6.ym` | `<entpackter Dateiname>` |
| `games/no-second-prize.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `demoscene/big-demo/ace-2-digital.ym` | `data/Hippel.Jochen (Mad Max)/Big Demo/Ace 2 Digital.ym` | `<entpackter Dateiname>` |
| `demoscene/sowatt/techtron.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `demoscene/decade-demo/reset.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `demoscene/cream/ace-2.ym` | `data/Tao (Frank Seemann)/Songs That Makes You Go Hmm 1/Ace 2.ym` | `<entpackter Dateiname>` |
| `demoscene/phaleon/intro.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
| `demoscene/overlanders/a-sixties-slow.ym` | `data/Jess (Jean-Sebastien Gerard)/A Sixties Slow.ym` | `<entpackter Dateiname>` |
| `demoscene/checkpoint/505-ym-rockerz.ym` | `<lokal aufgelöster Pfad>` | `<entpackter Dateiname>` |
```

Dazu im Absatz *Redaktionelle Einordnung* vermerken, dass bei *IK+* (Dave Lowe nach Rob Hubbard), *Out Run* (Jason C. Brooke nach Hiroshi Kawaguchi), *No Second Prize* (Big Alec nach Matthias Steinwachs) und beiden *Ace II*-Stücken (Mad Max bzw. Tao nach Rob Hubbard) die Originalkomponisten sowie die ST-Arrangeure ausgewiesen sind.

### Schritt 4: Museumstexte in `tracks/atari/museum.js` einfügen

Zuerst oben bei den Link-Helfern (direkt nach `const hol = ...`) die beiden verifizierten Datenbank-Helfer ergänzen:

```javascript
const demozoo = (id, label) => ({ label: `Demozoo: ${label}`, url: `https://demozoo.org/productions/${id}/` });
const atarilegend = (slug, label) => ({ label: `Atari Legend: ${label}`, url: `https://www.atarilegend.com/games/${slug}` });
```

Anschließend die 14 neuen Museumstexte in `atariMuseumMetadata` einfügen:

```javascript
    // =========================================================================
    // WAVE 2 — GAMES
    // =========================================================================
    "games/ik-plus.ym": museum(
        'DAVE LOWE / ROB HUBBARD — IK+ (1988)',
        `Nach seinem Sensationserfolg mit <em>International Karate</em> (1986) setzte Ausnahmekönner Archer Maclean 1988 mit <strong>IK+ (International Karate +)</strong> auf Atari ST und Amiga noch einen drauf: Drei gleichzeitig prügelnde Karateka vor wechselndem Sonnenuntergang, 17 flüssig animierte Moves, Bomben-Bonusrunden und versteckte Gags von Pac-Man bis hin zu plötzlich fallenden Hosen! Während Rob Hubbard die 8-Bit-Vorlage schuf, übernahm für die 16-Bit-Fassungen von System 3 der britische Komponist und Studio-Profi <strong>Dave Lowe (Uncle Art)</strong> – bekannt für spätere Klassiker wie <em>Carrier Command</em>, <em>Beneath a Steel Sky</em> und <em>Frontier: Elite II</em>.`,
        `<strong>YM2149 · 50 Hz</strong>. Im eigentlichen Spiel prasselten auf dem ST sogar digitalisierte Kampfschreie und Schläge durch die Lautsprecher; für die Hintergrundmusik übersetzte Lowe Hubbards asiatisch-funkiges Motiv in glasklare 16-Bit-Rechteck-Grooves mit druckvollem YM-Bass.`,
        wiki('International_Karate_%2B', 'IK+'),
        ATARI_SOURCES
    ),
    "games/out-run-magical-sound-shower.ym": museum(
        'JASON C. BROOKE / HIROSHI KAWAGUCHI — OUT RUN / MAGICAL SOUND SHOWER (1988)',
        `Arcade-Flair für den heimischen Schreibtisch: 1988 brachte Probe Software (Programmierer Martin Kane und Ian Morrison) Segas kalifornischen Cabrio-Racer <strong>Out Run</strong> über U.S. Gold auf den Atari ST – und <strong>Jason C. Brooke</strong> lieferte eine der beliebtesten 80er-Chip-Adaptionen der gesamten ST-Ära. In einem Interview verriet Brooke später, wie hemdsärmelig damals gearbeitet wurde: Er bekam lediglich <strong>Kassettenmitschnitte vom Spielautomaten</strong> und transkribierte Hiroshi Kawaguchis Klassiker <em>Magical Sound Shower</em> komplett nach Gehör!`,
        `<strong>YM2149 · ca. 3:12 min</strong>. Brooke hatte zuvor seinen eigenen Multiplattform-Sounddriver (von Spectrum 128K über C64 bis 68000) geschrieben und nutzte dieselbe Architektur für den Atari ST. Die helle, sonnige Lead-Linie und die federnde Bass-Begleitung sitzen so präzise auf dem YM2149, dass Probe die Amiga-Fassung direkt von der ST-Version portierte.`,
        wiki('Out_Run', 'Out Run'),
        ATARI_SOURCES
    ),
    "games/robocop-title.ym": museum(
        'JONATHAN DUNN — ROBOCOP / TITEL (1988)',
        `Während Paul Verhoevens Kinofilm von knallharter Action lebte, überraschte Ocean Softwares <strong>Jonathan Dunn</strong> 1988 alle Spieler mit einer fast schon melancholischen, sehnsüchtigen Synth-Hymne im Titelbildschirm von <strong>RoboCop</strong>. Die Melodie brannte sich einer ganzen Generation so tief ins Gedächtnis, dass sie Anfang der 90er sogar – in Dunns späterer Game-Boy-Fassung – eine berühmt-kuriose <strong>britische Waschmaschinen-Werbung von Ariston</strong> („Ariston and on…“) untermalte!`,
        `<strong>YM2149 · Ocean-ST-Driver</strong>. Programmierer Paul Hughes schrieb den 68000-Sounddriver für Jonathan Dunns Ocean-Titel auf dem ST – trotz eigener Skepsis gegenüber dem Yamaha-Chip entstand ein enorm dichter Klangteppich aus schnellen Akkord-Arpeggios und einer weit gespannten Rechteck-Melodie.`,
        wiki('RoboCop_(1988_video_game)', 'RoboCop'),
        ATARI_SOURCES
    ),
    "games/future-wars.ym": museum(
        'JEAN BAUDLOT — FUTURE WARS: TIME TRAVELLERS (1989)',
        `Ende der 80er eroberte Frankreich die 16-Bit-Adventureszene – allen voran <strong>Delphine Software</strong> mit <strong>Les Voyageurs du Temps (Future Wars)</strong> von 1989: programmiert von Paul Cuisset auf Basis der neuen <em>Cinématique</em>-Engine und handgezeichnet von keinem Geringeren als <strong>Éric Chahi</strong> (<em>Another World</em>). Für die Musik engagierte Delphine den französischen Pop-Produzenten und Komponisten <strong>Jean Baudlot</strong> (einst Produzent hinter <em>Plastic Bertrand</em>!). Baudlots Musik galt intern als so hochwertig, dass Delphine Soundtrack-Alben sogar auf Audio-CD presste.`,
        `<strong>YM2149 · 50 Hz</strong>. Während Amiga-Spieler bei <em>Future Wars</em> 10 gesampelte 4-Kanal-MODs hörten, bot die Atari-ST-Fassung eine eigenständige, kristalline YM2149-Chipsound-Umsetzung – ein feines Stück französischer Spielekultur jenseits der typischen britischen und deutschen Arcade-Schule.`,
        wiki('Future_Wars', 'Future Wars'),
        ATARI_SOURCES
    ),
    "games/lotus-esprit-turbo-challenge.ym": museum(
        'BEN DAGLISH — LOTUS ESPRIT TURBO CHALLENGE (1990)',
        `Eines der ikonischsten Rennspiele der Heimcomputer-Geschichte – und auf dem Atari ST mit eigener musikalischer Identität! Während bei <strong>Lotus Esprit Turbo Challenge</strong> (1990, Magnetic Fields / Gremlin Graphics) auf dem Amiga Shaun Southern die Regler bediente (und später Barry Leitch für <em>Lotus II</em> berühmt wurde), verpflichtete Gremlin für die Atari-ST-Fassung seinen Hauskomponisten <strong>Ben Daglish</strong>. Selbst im ambitionierten <strong>2021er Fan-Remake für Atari STe</strong> (mit Blitter-Turbo und DMA-Effekten) blieben Daglishs kultige YM-Melodien unangetastet!`,
        `<strong>YM2149 · 50 Hz</strong>. Ben Daglish schöpft die unteren Frequenzlagen des YM2149 geschickt aus und formt knackige Synth-Bässe sowie mitreißende Race-Leads, die sich bewusst eigenständig neben Amiga und C64 behaupten.`,
        wiki('Lotus_(video_game_series)', 'Lotus'),
        atarilegend('lotus-esprit-turbo-challenge', 'Lotus Esprit Turbo Challenge')
    ),
    "games/awesome.ym": museum(
        'COUNT ZERO (NIC ALDERTON) — AWESOME (1991)',
        `Vom britischen Demoscene-Zimmer direkt in die Psygnosis-Oberliga: Nachdem <strong>Nic Alderton</strong> alias <strong>Count Zero</strong> mit seiner Crew <em>Electronic Images</em> für Aufsehen gesorgt hatte, holte ihn Publisher Psygnosis für die ST-Soundtracks der Reflections-Action-Kracher <em>The Killing Game Show</em> (1990) und <strong>Awesome</strong> (1991). Inmitten von Psygnosis’ typischen 3D-Zoom- und Rotationseffekten lieferte Count Zero einen treibenden, kühlen Sci-Fi-Chip-Score ab.`,
        `<strong>YM-Archiv · ca. 2:01 min · Eingebettet: <code>Awesome Ingame Music 2</code> (<code>Awesome 6.ym</code>)</strong>. Count Zero programmierte seine eigene YM2149-Synth-Engine direkt in 68000-Assembler und tippte Notendaten von Hand als Hexwerte ein – unverkennbar durch seine tiefen, eigenwilligen Bass-Effekte und minimalistisch-scharfen Instrumente.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "games/no-second-prize.ym": museum(
        'BIG ALEC / MATTHIAS STEINWACHS — NO SECOND PRIZE (1992/93)',
        `Thalions technisch vielleicht verblüffendstes Atari-ST-Abschiedsgeschenk: <strong>No Second Prize</strong> (1992/93, programmiert von Christian Jungen, Design von Erik Simon, Grafik von Thorsten Mutschall) jagte unvorstellbar flüssige 3D-Polygon-Motorräder per Maussteuerung bei bis zu 330 km/h über 20 Kurse. Die Musik komponierte auf dem Amiga Matthias Steinwachs – für die ST-Version erinnerte sich Erik Simon an Delta Forces <strong>ICC-#2-Party</strong> und engagierte über Flix den damals noch zur Schule gehenden <strong>Gunnar Gaubatz (Big Alec)</strong>! Kurz darauf begann Big Alec auch noch die ST-Musik zu <em>Ambermoon</em>, die wegen dessen Einstellung leider unvollendet blieb.`,
        `<strong>YM2149 · 50 Hz</strong>. Wie Gunnar Gaubatz rückblickend betonte, stammten die Kompositionen von Steinwachs, doch seine ST-Adaption übertrug die wuchtigen Amiga-Arrangements mithilfe seines eigenen, jahrelang verfeinerten YM-Drum- und Hüllkurven-Systems verblüffend druckvoll auf drei Rechteckstimmen.`,
        atarilegend('no-second-prize', 'No Second Prize'),
        wiki('No_Second_Prize_(video_game)', 'No Second Prize')
    ),

    // =========================================================================
    // WAVE 2 — DEMOSCENE
    // =========================================================================
    "demoscene/big-demo/ace-2-digital.ym": museum(
        'MAD MAX (TEX) / ROB HUBBARD — THE B.I.G. DEMO / ACE II DIGITAL (1988)',
        `Noch ein ganzes Jahr vor der <em>Union Demo</em> erschütterte <strong>The Exceptions (TEX)</strong> am <strong>24. Januar 1988</strong> die junge ST-Welt mit der <strong>B.I.G. Demo (Best In Galaxy)</strong>: <strong>113 Musikstücke</strong> mit über <strong>4,1 Stunden Laufzeit</strong> (fast alles C64-Portierungen von Rob-Hubbard-Klassikern durch <strong>Jochen Hippel / Mad Max</strong>), umgeben von Open-Lower-Border-Scrolltext von Richard Karsmakers, den man angeblich zwei Stunden lang am Stück las! Der wahre Schock wartete jedoch am Ende im Screen <strong>„The Digital Department“</strong>: Zum allerersten Mal überhaupt erklangen mehrstimmige PCM-Sample-Instrumente auf einem serienmäßigen Atari ST.`,
        `<strong>YM-Archiv · ca. 8:00 min · Eingebettet: <code>Ace II (BigDemo digital dep.)</code></strong>. Für <em>The Digital Department</em> missbrauchte Hippel alle drei YM2149-Kanäle als <strong>4-Bit-DACs</strong>, um gesampelte Instrumente und Drums über Hubbard-Kompositionen abzuspielen – so CPU-intensiv, dass danach nur noch ein einziges weiteres Stück (<em>Knuckle Busters</em> in den <em>Cuddly Demos</em>) diese Routine nutzte!`,
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/sowatt/techtron.ym": museum(
        'AN COOL / THE CAREBEARS — SOWATT / TECHTRON (1989)',
        `Während <em>The Union Demo</em> im Januar 1989 noch komplett von Mad Max vertont wurde, schlugen die schwedischen Superstars <strong>The CareBears (TCB)</strong> am <strong>4. August 1989</strong> auf ihrer eigenen <em>Carebears Convention</em> mit dem Megademo <strong>SoWatt</strong> zurück – berühmt für den damaligen Weltrekord von <strong>134 gleichzeitigen Sprites</strong>. Mastermind <strong>Anders Nilsson (AN Cool)</strong>, der später mit seinem <strong>TCB Tracker</strong> auch das Zeitalter der 4-Kanal-ST-Sample-Tracker einläutete, steuerte hier als Programmierer <em>und</em> Musiker einen eigenen Screen bei.`,
        `<strong>YM2149 · 50 Hz</strong>. Bevor AN Cool die Szene mit gesampelten TCB-Tracker-Modulen umkrempelte, demonstrierte er in <em>SoWatt</em> seine trockene, technisch präzise skandinavische YM2149-Handschrift.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/decade-demo/reset.ym": museum(
        'COUNT ZERO / ELECTRONIC IMAGES — DECADE DEMO / RESET (1991)',
        `Der britische Gegenentwurf zur deutschen Hippel-Schule: Im <strong>August 1991</strong> erschien die <strong>Decade Demo</strong> von <strong>Electronic Images / The Inner Circle</strong> – programmiert von Phantom, mit Grafiken von The Master und einem Kult-Soundtrack von <strong>Count Zero (Nic Alderton)</strong>. Auf die Frage, welches seiner vielen ST-Stücke ihm persönlich am meisten bedeute, nannte Alderton ohne Zögern genau diese <strong>Reset-Screen-Musik</strong> aus der <em>Decade Demo</em>.`,
        `<strong>YM2149 · 50 Hz</strong>. Count Zero baute nie einen grafischen Tracker: Er programmierte zuerst seinen eigenen Assembler-Synthesizer, studierte die Eigenheiten des YM2149 und tippte danach jeden einzelnen Song <strong>direkt als Hex-Daten in seinen 68000-Quellcode</strong> – inspiriert von C64-Experimenten wie <em>The Art of Noise</em>, stets auf der Suche nach knorrigen, tiefen Bass-Effekten.`,
        demozoo(8040, 'Decade Demo'),
        ST_SOUND
    ),
    "demoscene/cream/ace-2.ym": museum(
        'TAO / CREAM (ROB HUBBARD) — SONGS THAT MAKE YOU GO HMM 1 / ACE II (1991)',
        `Wie Jochen Hippel begann auch der Deutsche <strong>Frank Seemann (Tao / Cream)</strong> seine Karriere Ende 1991 damit, C64-Ohrwürmer von Rob Hubbard auf den ST zu übertragen – und doch läutete seine legendäre Musicdisk <strong>Songs That Make You Go Hmm 1</strong> (Dezember 1991) eine neue Ära ein! Tao gab sich nicht mit nackten Rechteckwellen zufrieden, tüftelte am eigenen Tracker <em>Magic Synth</em>, erfand den legendären <strong>Sync-Buzzer</strong> und wurde in der Szene schlicht <em>„Yamaha Killer“</em> genannt. Hört man diese Fassung direkt nach Mad Max’ 1988er <em>Ace II Digital</em>, erlebt man drei Jahre ST-Klangrevolution im Direktvergleich!`,
        `<strong>YM-Archiv · ca. 5:55 min · Eingebettet: <code>Ace II</code></strong>. Schon in <em>Hmm 1</em> setzte Tao von Beginn an auf simulierte <strong>C64-SID-Klänge</strong> auf dem YM2149 – indem CPU-Timer-Interrupts die Kanallautstärke oder das Hardware-Hüllkurvenregister (<code>R13</code>) im Audiobereich modulieren und so schwebende Pulsweiten und analoge Buzzer-Leads aus einem nackten 8-Bit-Chip herauskitzeln.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/phaleon/intro.ym": museum(
        'LAP / NEXT — PHALEON GIGADEMO / INTRO (1992)',
        `Vier randvolle Disketten, über 30 Musikstücke, ein interaktives <em>Shadow-of-the-Beast</em>-Laufmenü und sogar <em>The Ultimate Lamertest</em>: Als die französische Elite-Gruppe <strong>NeXT</strong> am <strong>20. Mai 1992</strong> das gewaltige <strong>Phaleon GigaDemo</strong> veröffentlichte, setzte sie den krönenden Schlusspunkt unter die klassische ST-Megademo-Ära. Das Eröffnungsthema und zentrale Screens (u. a. <em>Dungeon</em> und <em>Krom</em>) stammten von NeXT-Hausmusiker <strong>Lap</strong>.`,
        `<strong>YM2149 · 50 Hz</strong>. Lap repräsentiert perfekt die späte französische ST-Klangschule von 1992: kristalline Harmonien, präzises Arpeggio-Timing und elegante, fast schon fusionhafte Phrasierungen statt bloßer C64-Imitation.`,
        wiki('Atari_ST', 'Atari ST'),
        ATARI_SOURCES
    ),
    "demoscene/overlanders/a-sixties-slow.ym": museum(
        'JESS / THE OVERLANDERS — A SIXTIES SLOW (1992/93)',
        `Kein Panorama der Atari-ST-Demoszene wäre komplett ohne <strong>Jean-Sébastien Gérard (Jess)</strong> von den französischen Kult-Machern <strong>The Overlanders (OVR)</strong>! Von <em>European Demos</em> (1990) bis hin zum Jahrhundert-Megademo <em>Froggies Over the Fence</em> (1993, das eine eigene „Jess Greatest Hits“-Jukebox mit Tetris enthielt) prägte Jess den französischen YM2149-Sound wie kein Zweiter – und komponierte selbst 2022/23 noch für Sieger-Intros auf der Revision (<em>4K-Memory</em>) und <em>OVeRclocked remix</em>.`,
        `<strong>YM-Archiv · ca. 4:10 min · Eingebettet: <code>A Sixties Slow</code></strong>. Statt gehetzter Baller-Arpeggios zeigt Jess hier seine unverwechselbar warme, melodische Ader – mit entspanntem Swing, weichen Hüllkurven-Übergängen und seinen berühmten satten <em>Buzztone</em>-Bässen.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/checkpoint/505-ym-rockerz.ym": museum(
        '505 (NILS FESKE) — CHECKPOINT / YM ROCKERZ (CA. 1999–2003)',
        `Als die großen Spielepublisher dem Atari ST Mitte der 90er längst den Rücken gekehrt hatten, drehte eine neue Generation deutscher und französischer Chip-Enthusiasten erst richtig auf: Allen voran <strong>Nils Feske (505)</strong> von der deutschen Top-Gruppe <strong>Checkpoint</strong> (<em>Suretrip 49%</em>, <em>Posh</em>, <em>Suretrip II</em>) und Organisator von Kult-Partys wie <em>Error In Line</em> und <em>Dresden Atari Sommer</em>! Gemeinsam mit Lotek Style, Tao und DMA-SC gründete er das legendäre Chiptune-Kollektiv <strong>YM Rockerz</strong> (<em>Wave Upon Wave</em>, <em>Spinning Wheels</em>, <em>Popstars</em>) und pflegte mit <code>tracking.atari.org</code> das Gedächtnis des YM-Trackings.`,
        `<strong>YM5!/YM6!-Archiv · 2 MHz ST-Clock</strong>. Die späten 90er und frühen 2000er brachten mit Editoren wie <em>maxYMiser</em> eine Explosion aus verschachtelten Hüllkurven, schnellen Drum-Makros und Timer-Tricks (<code>SID voice</code> / <code>Sync Buzzer</code>) – ein echtes Härtetest-Exponat dafür, wie weit man den 1985er Yamaha-Chip in der Post-1993-Ära trieb.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
```

---

## 4. Test- & Verifikations-Checkliste

1. **Key-Konsistenz prüfen:** App lokal starten – `playlist.js` wirft beim Import sofort einen expliziten Error, falls ein Key in `museum.js` vom `path` in `playlist.js` abweicht.
2. **Atari-ST-Clock- & Entpack-Check:** Für alle 14 `.ym`-Dateien mit dem Node-Einzeiler aus Schritt 1 sicherstellen, dass:
   - kein unentpackter LH5-Container durchrutscht (`YM3!`, `YM5!` oder `YM6!` am Byte 0–3),
   - kein CPC- (`1000000` Hz) oder ZX-Spectrum-Dump (`1773400` Hz) hineingerutscht ist (Ziel: `2000000` Hz).
3. **Emulations-Härtetests anhören:**
   - **`big-demo/ace-2-digital.ym`:** Prüfen, ob die frühen 4-Bit-DAC-Drums (bzw. das jeweilige YM5/YM6-Capture) sauber ohne Knacken oder Clipping durchlaufen.
   - **`cream/ace-2.ym` & `checkpoint/505-ym-rockerz.ym`:** Prüfen, ob `ym-parser.js` / der WebAudio-YM2149-Emulator die YM6!-Spezialeffekte (`SID voice`, `Sinus SID`, `Sync Buzzer`) sauber dekodiert – oder ob an dieser Stelle noch gezieltes Player-Tuning nötig ist.
4. **Conventional Commit für Wave 2:**
   ```text
   feat(atari): add wave 2 game classics and demoscene benchmarks (100 tracks)
   ```

---

## 5. Offene Prüfpunkte vor der Umsetzung

- **Lokale `B`–`Z`-Pfade in `ym-jukebox`:** Per Such-Skript aus Schritt 1 gegen `a0acaa08` prüfen, welche exakte Datei jeweils gewählt wird (insbesondere welcher der 6 `505`-Tracks) und ob bei eventuellen Lücken (z. B. *No Second Prize* oder *TechTron*) ein Fallback (*Altered Beast 1*, *Artura 1*, *AN Cool ancool2–6*) oder ein frischer Register-Dump aus `sndh.atari.org` gezogen wird.
- **YM6!-Timer-Effekte in `ym-parser.js`:** Vorab prüfen, ob der WebAudio-YM2149-Player bereits `SID voice` / `Sync Buzzer` (`R1`/`R3` Bit 6–7) unterstützt oder ob späte *Tao*/*505*-Tracks dafür ein kurzes Engine-Update brauchen.
- **`SOURCES.md` vs. `sourcePath`:** Prüfen, ob neue Tracks wie gehabt direkt unter `tracks/atari/games/` und `tracks/atari/demoscene/` abgelegt werden (`sourcePath: track.path`), und `SOURCES.md` um die Tabelle aus Schritt 3 ergänzen.