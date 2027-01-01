// === tracks/atari/museum.js ===
// Kuratierte Museumstexte für die Atari-ST-Playlist von Chiptunes Fantasy.
// Fokus: YM2149-Hardwaretricks, MFP-Timer-Digidrums, ST-Sound-Archivierung & Demoscene-History.

function museum(title, history, replay, ...sources) {
    const links = sources
        .map(source => `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.label}</a>`)
        .join(' · ');
    return `
        <h3>[ MUSEUM: ${title} ]</h3>
        <p><strong>Historie:</strong> ${history}</p>
        <p><strong>YM2149 &amp; Replay:</strong> ${replay}</p>
        <p class="museum-sources"><strong>Quellen:</strong> ${links}</p>
    `;
}

const wiki = (slug, label) => ({ label: `Wikipedia: ${label}`, url: `https://en.wikipedia.org/wiki/${slug}` });
const exotica = (slug, label = slug) => ({ label: `ExoticA: ${label}`, url: `https://www.exotica.org.uk/wiki/${slug}` });
const hol = (id, label) => ({ label: `Hall of Light: ${label}`, url: `https://amiga.abime.net/${id}` });
const demozoo = (id, label) => ({ label: `Demozoo: ${label}`, url: `https://demozoo.org/productions/${id}/` });
const demozooMusic = (id, label) => ({ label: `Demozoo: ${label}`, url: `https://demozoo.org/music/${id}/` });
const atarilegend = (slug, label) => ({ label: `Atari Legend: ${label}`, url: `https://www.atarilegend.com/games/${slug}` });
const sndh = (id, label) => ({ label: `SNDH Archive: ${label}`, url: `https://sndh.atari.org/dl.php?ID=${id}&t=l` });
const ST_SOUND = { label: 'GitHub: Leonard / ST-Sound YM', url: 'https://github.com/arnaud-carre/StSound' };
const ATARI_SOURCES = { label: 'Lokal: tracks/atari/SOURCES.md', url: './tracks/atari/SOURCES.md' };
const ROB_TARI = { label: 'C64 Audio: Rob-tari', url: 'https://c64audio.com/blogs/news/rob-tari-rob-hubbard-on-the-atari-8-bit-and-st-platforms' };
const COUNT_ZERO_INTERVIEW = { label: 'RockABIT: Count-Zero-Interview', url: 'http://rockabit.weebly.com/count-zero.html' };

const amberstarHighlights = [
    // Archivnummer #1 (amber-20.ym) bis #20 (amber-01.ym)
    [1, '20', 'Der Auftakt der zwanzigteiligen <em>Amberstar</em>-YM-Sammlung von 1992. Nach dem Rollenspiel-Debüt <em>Dragonflight</em> legte Thalion in Gütersloh dieses riesige Epos in nur zwölf Monaten vor (u. a. Design von Karsten Köper, Coding von Jurie Horneman und 3D-Dungeons von Michael Bittner). Während Amiga-Spieler dank Shared-Samplebank PCM-Klänge hörten, musste <strong>Jochen Hippel (Mad Max)</strong> auf dem Atari ST den gesamten Soundtrack aus dem nackten YM2149 pressen.', 'Dumped mit <strong>SainT</strong> (Arnaud Carré &amp; James Boulton). Beachte die Archivnummerierung: Im ST-Archiv laufen die Dateinamen rückwärts – <code>AMBER20.YM</code> enthält die eingebettete Sequenz <code>Amberstar #1</code>.'],
    [2, '19', 'Zweiter Baustein aus <strong>Jochen Hippels</strong> ST-Score zu Thalions Rollenspiel <em>Amberstar</em> (1992). Auf dem Atari ST bedeutete ein gewaltiges Open-World-RPG wie <em>Amberstar</em> kompromisslose Klangökonomie ohne DMA-Soundhardware.', '<strong>SainT-Dump (<code>Amberstar #2</code>)</strong>. Drei reine Rechteckwellen-Oszillatoren plus ein gemeinsam genutzter 17-Bit-LFSR-Rauschgenerator (mit 5-Bit-Periodenteiler in <code>R6</code>) und eine globale 5-Bit-Hardware-Hüllkurve liefern das komplette Arrangement.'],
    [3, '18', 'Einer der atmosphärischen Wander- und Schauplatz-Bausteine aus <em>Amberstar</em> (1992). Anders als bei den betitelten Amiga-COSO-Dateien speicherten die ST-Registerdumps keine Ortsnamen wie <em>Twinlake</em> oder <em>Dreamcave</em>.', '<strong>SainT-Dump (<code>Amberstar #3</code>)</strong>. Hippel nutzt extrem schnelle 50-Hz-Arpeggios auf einer Stimme, um auf nur drei Rechteckkanälen volle Fantasy-Akkorde vorzutäuschen.'],
    [4, '17', 'Viertes Stück aus der 20-teiligen <em>Amberstar</em>-Reihe (1992). Auf dem ST zeigt sich Hippels Herkunft aus der Atari-Demoszene besonders deutlich: knackige Bass-Oktaven, glasklare Leads und federnde Pseudo-Perkussion.', '<strong>SainT-Dump (<code>Amberstar #4</code>)</strong>. Ohne Amiga-Filter klingt die YM2149-Fassung trockener, kantiger und überraschend druckvoll – fast wie ein eigenständiger 8-Bit-Chiptune-Soundtrack.'],
    [5, '16', 'Mitten im gewaltigen <em>Amberstar</em>-Paket von 1992 demonstriert <strong>Mad Max</strong>, wie abwechslungsreich man zwanzig RPG-Stimmungen auf identischer Chip-Architektur anlegen kann.', '<strong>SainT-Dump (<code>Amberstar #5</code>)</strong>. Durch raffiniertes Mischen von Rechteckton und Rauschbit in Register <code>R7</code> innerhalb eines einzelnen Kanals entstehen zischende Hi-Hats und Snare-Impulse, ohne eine ganze Melodie-Stimme zu opfern.'],
    [6, '15', 'Sechste Archivsequenz aus Thalions Kult-RPG <em>Amberstar</em> (1992), konzipiert von Karsten Köper, geschrieben mit Jurie Horneman und grafisch geprägt von Monika Krawinkel und Thorsten Mutschall.', '<strong>SainT-Dump (<code>Amberstar #6</code>)</strong>. Die im Container festgehaltenen 50-Hz-Registerdaten frieren jeden einzelnen Schreibzugriff der originalen 68000-Musikroutine punktgenau ein.'],
    [7, '14', 'Siebter Baustein der <em>Amberstar</em>-Suite (1992). Während die Amiga-Version fast zwanzig Stücke über eine 57,5-KB-Samplebank speiste, verließ sich die ST-Fassung ganz auf Hippels ultra-kompakten COSO-Chip-Code.', '<strong>SainT-Dump (<code>Amberstar #7</code>)</strong>. Durch gezieltes Umschalten der 5-Bit-YM2149-Hardware-Hüllkurve (Dreieck/Sägezahn bei hohen Audiofrequenzen) formt Hippel seinen berühmten brummenden <em>Sync-Buzzer</em>-Bass.'],
    [8, '13', 'Achter Track aus der 1992er Rollenspiel-Sammlung <em>Amberstar</em>. Im Vergleich zum Vorgänger <em>Dragonflight</em> verfeinerte Hippel seine ST-Instrumententabellen noch einmal spürbar in Richtung fließender Phrasierungen.', '<strong>SainT-Dump (<code>Amberstar #8</code>)</strong>. Kompakter Registerstrom unter Autor-Tag <code>Mad Max</code> – ein Direktvergleich mit unseren Amiga-<code>.hipc</code>-Versionen lohnt sich bei jedem Takt.'],
    [9, '12', 'Neunte Archivnummer aus Thalions zweitem großen Rollenspiel-Meilenstein <em>Amberstar</em> (1992). Jeder Ton zeigt Hippels Gespür für eingängige, beinahe folkloristische Melodiebögen jenseits reiner Action-Musik.', '<strong>SainT-Dump (<code>Amberstar #9</code>)</strong>. Saubere 50-Hz-Emulation der drei Yamaha-Rechteckkanäle (A, B, C) ohne externe Sample-Unterstützung.'],
    [10, '11', 'Halbzeit in der zwanzigteiligen <em>Amberstar</em>-Serie (1992): Genau wie bei anderen Thalion-Klassikern blieb diese Musik bis zur Einführung moderner ST-Sound-Dumps untrennbar mit der Erinnerung an Disketten-Wechselorgien verbunden.', '<strong>SainT-Dump (<code>Amberstar #10</code>)</strong>. Konserviert über den Emulator <em>SainT</em>, der speziell für exaktes Atari-ST-Chip- und MFP-Timing entwickelt wurde.'],
    [11, '10', 'Elfte Sequenz von <strong>Jochen Hippel</strong> für <em>Amberstar</em> (1992). Ein gutes Beispiel dafür, wie stark der Yamaha YM2149F – technologisch eine aufgewertete Weiterentwicklung des GI AY-3-8910 aus ZX Spectrum 128 und CPC – unter Hippels Fingern aufblühte.', '<strong>SainT-Dump (<code>Amberstar #11</code>)</strong>. Durch fein gestufte Lautstärke-Hüllkurven pro 20-ms-VBL-Tick täuschen die statischen Rechteckwellen erstaunlich lebendige Flöten- und Zupfklänge vor.'],
    [12, '09', 'Zwölfte Nummer aus <em>Amberstar</em> (1992). Wer beide Versionen kennt, entdeckt hier reizvolle Unterschiede: Manche Takte wirken durch das Fehlen von Amiga-Samples plötzlich viel rhythmischer und pointierter.', '<strong>SainT-Dump (<code>Amberstar #12</code>)</strong>. Der reine YM-Datenstrom zeigt, wie diszipliniert Hippel auf 68000-Ebene arbeitete – der Replay kostete im Spiel kaum mehr als wenige Prozent CPU-Zeit.'],
    [13, '08', 'Dreizehntes Stück des 1992er <em>Amberstar</em>-Scores. Inmitten der riesigen Welt von Lyramion sorgte Hippels Musik dafür, dass selbst textlastige Dungeons und Städte auf dem monochromen SM124- oder Farb-ST lebendig wirkten.', '<strong>SainT-Dump (<code>Amberstar #13</code>)</strong>. Konserviert die exakte Registerfolge für Kanal-Frequenzen, Rauschperiode, Mixer-Maske (<code>R7</code>) und Lautstärketabellen.'],
    [14, '07', 'Vierzehnter Track aus <em>Amberstar</em> (1992). Wie beim Vorgänger <em>Dragonflight</em> steckt im Inneren dieser ST-Fassung dieselbe kompositorische Handschrift, die kurz darauf (dort allerdings rein auf Amiga) das Nachfolgeprojekt <em>Ambermoon</em> prägen sollte.', '<strong>SainT-Dump (<code>Amberstar #14</code>)</strong>. Sauberer Register-Capture ohne zusätzliche Digidrum-Timer-Hacks – pures YM2149-Handwerk.'],
    [15, '06', 'Fünfzehnte Archivnummer der <em>Amberstar</em>-Reihe (1992). Gerade im direkten Wechsel zwischen kurzen Stimmungsstücken und längeren Themen zeigt sich die enorme Bandbreite des Gütersloher Thalion-Teams.', '<strong>SainT-Dump (<code>Amberstar #15</code>)</strong>. Dumped via <em>SainT</em> mit expliziter <code>Mad Max</code>-Autorenkennung im YM-Header.'],
    [16, '05', 'Sechzehnte Komposition aus <strong>Jochen Hippels</strong> gewaltigem 1992er RPG-Marathon für Thalion.', '<strong>SainT-Dump (<code>Amberstar #16</code>)</strong>. Nutzt fein gestufte Tonhöhen-Vibratos und schnelle Kanal-Alternierung für dichte Gegenmelodien auf nur drei Tongeneratoren.'],
    [17, '04', 'Siebzehnte Nummer aus der <em>Amberstar</em>-Sammlung (1992). Die späten Archivnummern beweisen, dass Thalion selbst für Nebenorte und Spezialereignisse vollwertige Kompositionen statt Zweizeiler spendierte.', '<strong>SainT-Dump (<code>Amberstar #17</code>)</strong>. Alle drei Oszillatoren und der gemeinsame Rauschkanal greifen im 50-Hz-Takt nahtlos ineinander.'],
    [18, '03', 'Achtzehnter Track von <strong>Mad Max</strong> für <em>Amberstar</em> (1992). Ein weiteres Puzzleteil aus jenem Jahr, in dem Thalion mit <em>Amberstar</em> Maßstäbe für deutsche Computer-Rollenspiele setzte.', '<strong>SainT-Dump (<code>Amberstar #18</code>)</strong>. Rekonstruiert den originalen 68000-COSO-Registerfluss über den SainT-Export.'],
    [19, '02', 'Vorletztes Stück der zwanzigteiligen <em>Amberstar</em>-Reihe (1992). Während sich der Spielemarkt langsam vom klassischen ST verabschiedete, feuerte Hippel hier noch einmal ein ganzes Musikalbum auf dem Yamaha-Chip ab.', '<strong>SainT-Dump (<code>Amberstar #19</code>)</strong>. Im Dateisystem als <code>amber-02.ym</code> abgelegt – direkt vor dem umgekehrten Schlusslicht der SainT-Serie.'],
    [20, '01', 'Zwanzigste und letzte Archivnummer aus Thalions Rollenspiel <em>Amberstar</em> (1992). Zusammen mit dem fast parallelen Amiga-Paket zeigt diese Suite wie kaum eine zweite Produktion, wie unterschiedlich derselbe Komponist denselben Soundtrack für Paula und YM2149 dachte.', '<strong>SainT-Dump (<code>Amberstar #20</code>)</strong>. Eingebetteter Name <code>Amberstar #20</code> in Datei <code>amber-01.ym</code>; sauberer Abschluss des zwanzigteiligen Atari-ST-Archivs.']
];

const wingsLevelDetails = [
    [1, 4, 'Erster Level-Dump des 1990er Eclipse/Thalion-Vertikalshooters <strong>Wings of Death</strong>. Während Programmierer und Designer <strong>Marc Rosocha</strong> rund 90 Objekte bei butterweichen 50 Frames über Erik Simons Grafiken schob, trieb <strong>Jochen Hippel</strong> die Action nicht nur mit Chip-Melodien an: Die berühmte ST-<strong>Digisynth</strong>-Engine für Sprachausgabe und Digidrums (sogar mit Unterstützung für externe Centronics-D/A-Wandler!) programmierte <strong>Tim Moss (Manikin / The Lost Boys)</strong>.', '<strong>YM6! · 4 Digidrum-Blöcke</strong>. Ein technischer Meilenstein auf dem ST: Per <strong>MFP-68901-Timer-Interrupt</strong> kappt die Routine Ton &amp; Noise auf einem Kanal (konstantes logisches HIGH) und hämmert 4-Bit-Sampledaten tausende Male pro Sekunde direkt in das Lautstärkeregister des YM2149!'],
    [2, 2, 'Zweiter Level-Dump aus Eclipse Softwares und Thalions <strong>Wings of Death</strong> (1990). Anders als die mit großen Sprachsamples bestückte Titelmusik liefen die Ingame-Stages in einem hochoptimierten Korsett, um mitten im Kugelhagel noch Platz für Digital-SFX zu lassen.', '<strong>YM6! · 2 Digidrum-Blöcke</strong>. Das kompakte Digidrum-Set (nur zwei eingebettete Drum-Samples) entlastet die ST-CPU während intensiver Sprite-Wellen, liefert aber trotzdem unverwechselbaren 16-Bit-Schlagzeug-Punch.'],
    [3, 2, 'Dritter Level-Dump aus <strong>Wings of Death</strong> (1990). Genau wie beim Amiga-Pendant decken die durchnummerierten Dumps die sieben atmosphärischen Welten des Shooters vom Wald bis zur Lavahölle ab.', '<strong>YM6! · 2 Digidrum-Blöcke</strong>. Ohne einen modernen Container wie <strong>YM6!</strong> wären diese Timer-getriggerten Drum-Samples bei einer reinen 50-Hz-Aufnahme völlig verloren gegangen – erst Leonards ST-Sound-Format rettete die speziellen Digidrum-Blöcke.'],
    [4, 3, 'Vierter Level-Dump zu Thalions <strong>Wings of Death</strong> (1990). Die Musik vereint Hippels knackige Atari-ST-Synthese mit druckvollen, leicht rauen 4-Bit-Drums.', '<strong>YM6! · 3 Digidrum-Blöcke</strong>. Drei separate Sample-Blöcke sorgen im Container für abwechslungsreiche Snare-, Kick- und Tom-Akzente über die drei laufenden YM-Tongeneratoren.'],
    [5, 3, 'Fünfter Level-Dump aus dem 1990er Kult-Shooter <strong>Wings of Death</strong>. Auf einem normalen ST ohne DMA-Audio galt diese Kombination aus voller Chip-Musik plus gleichzeitig laufenden Digital-Drums und Explosionen als kleines Wunderwerk.', '<strong>YM6! · 3 Digidrum-Blöcke</strong>. Das YM6!-Format bettet neben den drei Digidrum-Samples exakt ein, mit welcher Timer-Frequenz der MC68901-MFP-Baustein sie auf dem originalen Atari ST abfeuerte.'],
    [6, 2, 'Sechster Level-Dump aus <strong>Wings of Death</strong> (1990). Während auf der Amiga-Version alle sieben Levels eine schlanke gemeinsame 13-KB-Samplebank nutzten, schnürte Hippel für den ST eigene COSO- und Timer-Pakete.', '<strong>YM6! · 2 Digidrum-Blöcke</strong>. Klassisches ST-Duell: Zwei YM-Kanäle liefern schneidende Arpeggio- und Bass-Arbeit, während der dritte Kanal abwechselnd Leads und Timer-Drums schultert.'],
    [7, 3, 'Siebter Level-Dump aus Eclipse/Thalions <strong>Wings of Death</strong> (1990). Die gesamte Musik entsteht aus einem einzigen Soundchip, den Atari 1985 eigentlich nur für schlichte System-Pieptöne und Floppy-I/O verbaut hatte.', '<strong>YM6! · 3 Digidrum-Blöcke</strong>. Ein Paradebeispiel für Hippels Kunst, die logarithmische 32-Step-Lautstärketabelle des YM2149 für saubere Drum-Transienten auszurechnen.'],
    [8, 4, 'Achter Level-Dump aus <strong>Wings of Death</strong> (1990) – gemeinsam mit Dump 01 die drum-reichste Stufe unter den neun archivierten Level-Dumps.', '<strong>YM6! · 4 Digidrum-Blöcke</strong>. Vier eingebettete Digidrum-Blöcke geben den treibenden Boss- und Spät-Stage-Grooves besonders viel Abwechslung und Nachdruck.'],
    [9, 3, 'Neunter und letzter Level-Dump der <em>Wings-of-Death</em>-Suite (1990). Ob Intro, Boss oder Abspann – Hippel und Tim Moss verwandelten den unterschätzten ST-Chip hier in eine echte Arcade-Maschine.', '<strong>YM6! · 3 Digidrum-Blöcke</strong>. Alle neun Dumps teilen intern den generischen Headernamen <code>Wing of Death Level</code> und bewahren die komplette Ingame-Palette im YM6!-Container.']
];

const lethalXcessDetails = [
    [1, '1991 legten die Programmierer <strong>Claus Frein (Sunnyboy)</strong> und <strong>Heinz Rudolf (Cyclone / X-Troll)</strong> mit Eclipse/Thalion und Producer Marc Rosocha bei <strong>Lethal Xcess: Wings of Death II</strong> noch eine gewaltige Schippe drauf (Michael Bittner steuerte den Kopierschutz bei). Auf dem Standard-ST sprengte das Spiel den oberen und unteren Monitorrand für echtes 50-Hz-Fullscreen-Scrolling, während Besitzer eines <strong>Atari STE</strong> zusätzlich Blitter-Speed und 8-Bit-DMA-Soundeffekte zu <strong>Mad Max’</strong> knallender YM2149-Musik bekamen!', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 1</code>)</strong>. Wie beim Vorgänger stützt sich Hippels Score auf eine Kombination aus treibenden YM-Melodien und 4 eingebetteten MFP-Timer-Digidrum-Blöcken.'],
    [2, 'Zweiter Musikdump aus <strong>Lethal Xcess</strong> (1991). Das Spiel war einer der wenigen deutschen Shooter, die auf Atari ST <em>und</em> STE maßgeschneiderte Hardware-Extras ausreizten – und durch seinen gnadenlosen Schwierigkeitsgrad wie seinen Soundtrack Kultstatus erlangte.', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 2</code>)</strong>. Der YM5!-Container speichert neben den 16 Chip-Registern auch die speziellen Drum-Samples, ohne auf externe Dateien angewiesen zu sein.'],
    [3, 'Drittes Stück der siebenteiligen <strong>Lethal-Xcess</strong>-Sammlung (1991). Hippel zeigte hier auf dem Höhepunkt seiner ST-Jahre noch einmal, wie wuchtig selbst ein sechster oder siebter Arcade-Track auf drei Rechteck-Oszillatoren klingen kann.', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 3</code>)</strong>. Alle sieben Musikdumps setzen auf reines Mono-YM-plus-Digidrum-Timing am 50-Hz-VBL-Takt.'],
    [4, 'Vierter Dump aus Eclipse/Thalions <strong>Lethal Xcess</strong> (1991). Während die Musik spielte, schob der Code von Claus Frein und Heinz Rudolf im Hintergrund gigantische 16-Bit-Overscan-Bitmaps bei voller Bildrate über den ST-Schirm.', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 4</code>)</strong>. Bemerkenswert ist die enge Verzahnung aus scharfer Rechteck-Bassline, Hardware-Hüllkurve und kurzen 4-Bit-Drum-Schlägen.'],
    [5, 'Fünfter Track des 1991er <strong>Lethal-Xcess</strong>-Soundtracks. Eine der letzten großen ST-Action-Produktionen von Jochen Hippel, bevor sich Thalion immer stärker auf Amiga und PC konzentrierte.', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 5</code>)</strong>. Eingebetteter Name <code>Lethal XCess Music 5</code> mit <code>Mad Max</code> im Autorenfeld.'],
    [6, 'Sechster Dump aus <strong>Lethal Xcess</strong> (1991). Hippels typische Wechsel zwischen heroischen Fanfaren und gehetzten Moll-Arpeggios verleihen auch den späteren Spielabschnitten enormen Zug.', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 6</code>)</strong>. Der YM5!-Container erhält sowohl die regulären Registeränderungen als auch die timer-basierten Digidrum-Blöcke sauber abspielbar.'],
    [7, 'Siebter und letzter Musikdump aus <strong>Lethal Xcess</strong> (1991) – dem großen Finale von Thalions hauseigener Shooter-Dilogie.', '<strong>YM5! · 4 Digidrum-Blöcke (<code>Lethal XCess Music 7</code>)</strong>. Schließt das siebenstufige Shooter-Paket mit voller 4-Digidrum-Unterstützung ab.']
];

export const atariMuseumMetadata = {
    // =========================================================================
    // GAMES: 1987–1988
    // =========================================================================
    "games/goldrunner.ym": museum(
        'ROB HUBBARD — GOLDRUNNER (1987)',
        `Ein historischer Meilenstein mit amüsanter Vorgeschichte: Im Frühjahr 1987 überredete Programmierer <strong>Steve Bak</strong> seinen Freund <strong>Rob Hubbard</strong>, sich endlich einen Atari ST zuzulegen – doch Hubbard hasste den schlichten YM2149-Chip im Vergleich zu seinem geliebten C64-SID zunächst! Weil Bak sich Hubbards treibende Musik aus dem C64-Spiel <em>Human Race</em> (Level 4, 1985) für seinen rasenden Vertikal-Shooter <strong>Goldrunner</strong> wünschte, nutzte Hubbard eine eigene Anpassung von David Whittakers ST-Treiber für dieses knackige Arrangement – im fertigen Spiel noch gekrönt von Richard Philipps’ digitalisierter Sprache (gesampelt via <em>ST Replay</em> von 2-Bit Systems).`,
        `<strong>YM5! · 50 Hz · 9.408 Frames (188,16 s) · keine Digidrums</strong>. Konvertiert von Oedipus. Reines, schnörkelloses 1987er-Pionierwerk: Ohne Timer-Samples oder wilde Buzzer-Hacks zeigt Hubbard allein durch messerscharfes Sequenzing, was selbst in der Frühzeit im ST-Sound steckte.`,
        wiki('Goldrunner', 'Goldrunner'),
        ST_SOUND
    ),
    "games/xenon/title.ym": museum(
        'DAVID WHITTAKER — XENON / TITEL (1988)',
        `Das allererste Spiel der legendären <strong>Bitmap Brothers</strong>! Als der Panzer- und Jet-Shooter <strong>Xenon</strong> im Januar 1988 erschien, setzte er sofort Maßstäbe für den kühl-metallischen Bitmap-Stil – und <strong>David Whittaker</strong> komponierte den krachenden Soundtrack direkt auf dem Atari ST. Erst durch den eingebetteten Headernamen <code>Xenon (Title)</code> ließ sich dieser Track sauber als das unvergessliche Titelstück identifizieren.`,
        `<strong>YM5! · 5.759 Frames · keine Digidrums · Konversion: Oedipus</strong>. Whittaker verstand den YM2149 früh wie kaum ein Zweiter: trockene, extrem schneidende Rechteck-Leads und schnelle Bass-Läufe ohne jeden Sample-Ballast.`,
        wiki('Xenon_(video_game)', 'Xenon')
    ),
    "games/xenon/ingame.ym": museum(
        'DAVID WHITTAKER — XENON / INGAME (1988)',
        `Während das Titelthema die Kassen klingeln ließ, begleitete diese knapp vierminütige Komposition (<code>Xenon (Ingame)</code>) das eigentliche Spielgeschehen zwischen Panzer- und Flugmodus – eine der längsten und ausdauerndsten frühen Atari-ST-Ingame-Kompositionen von <strong>David Whittaker</strong>.`,
        `<strong>YM5! · 12.287 Frames (ca. 4:05 min) · keine Digidrums</strong>. Reine Drei-Stimmen-Chip-Synthese bei 50 Hz, die durch geschicktes Rhythmisieren des Rauschgenerators (Kanal-Sharing zwischen Snare und Lead) auch ohne Digidrums ordentlich schiebt.`,
        wiki('Xenon_(video_game)', 'Xenon')
    ),
    "games/xenon/end-of-level-battle.ym": museum(
        'DAVID WHITTAKER — XENON / END-OF-LEVEL-BATTLE (1988)',
        `Wenn am Ende jedes Sektors die gewaltigen Endgegner von <strong>Xenon</strong> ins Bild rollten, zog <strong>David Whittaker</strong> das Tempo und die Dramatik schlagartig an. Dieser eigenständige Boss-Track (<code>Xenon (End of level battle)</code>) beweist, wie früh Multi-Track-Dynamik auf dem ST Einzug hielt.`,
        `<strong>YM5! · 3.071 Frames (ca. 61 s Loop)</strong>. Kurze, gehetzte Sequenzen mit scharfen Tonhöhensprüngen treiben die Spannung im Bosskampf in die Höhe.`,
        wiki('Xenon_(video_game)', 'Xenon')
    ),
    "games/speedball/speedball-1.ym": museum(
        'DAVID WHITTAKER — SPEEDBALL (1988)',
        `Im November 1988 schickten die Bitmap Brothers ihren futuristischen Brutalo-Sport <strong>Speedball</strong> erstmals in die stählerne Arena – natürlich wieder vertont von Hauskomponist <strong>David Whittaker</strong> (bevor <em>Speedball 2</em> zwei Jahre später auf dem Amiga mit Nation 12 Popgeschichte schrieb). Ein kraftvoller, kantiger ST-Score, der perfekt zur eisernen Sci-Fi-Optik passt.`,
        `<strong>YM5! · 50 Hz · 7.529 Frames (ca. 2:30 min)</strong>. Eingebetteter Titel <code>Speedball</code>. Whittaker entlockt dem YM2149 mit straffen Bass-Pulsen und präzisen Hüllkurven-Clicks ein trockenes, fast industrielles Sportarena-Flair.`,
        ST_SOUND
    ),
    "games/bionic-commando.ym": museum(
        'TIM FOLLIN — BIONIC COMMANDO (1988)',
        `Der 17-jährige Brite <strong>Tim Follin</strong> war dafür berüchtigt, auf jedem Heimcomputer Klänge zu erzeugen, die Hardware-Spezifikationen Lügen straften – so auch bei Software Creations’ Atari-ST-Umsetzung von Capcoms <strong>Bionic Commando</strong> (1988, programmiert von David J. Broadhurst, Grafik von Andrew R. Threlfall). Angetrieben von der 68000-Musikroutine seines Bruders <strong>Mike Follin</strong> übertrug Tim Harumi Fujitas Arcade-Motive mit verblüffender Wucht auf den simplen ST-Chip.`,
        `<strong>YM5! · 50 Hz · 4.735 Frames · keine Digidrums</strong>. Follins Geheimwaffe auf drei schlichten Rechteckwellen: extrem schnelle Arpeggios und raffinierte Schwebungen (leichte Verstimmungen zwischen zwei Kanälen), die auf dem trockenen YM2149 einen überraschend fetten Chorus-Klang erzeugen.`,
        ST_SOUND
    ),
    "games/giana-sisters/title.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — GIANA SISTERS / TITEL (1988)',
        `Eines der frühesten kommerziellen Bravourstücke von <strong>Jochen Hippel</strong>: Für Rainbow Arts’ ST-Portierung des indizierten C64-Kulthits <strong>The Great Giana Sisters</strong> übertrug Hippel Chris Hülsbecks 1987er Meisterwerk auf den Yamaha YM2149 – und schuf damit eine der beliebtesten Chip-Konvertierungen der ganzen ST-Ära.`,
        `<strong>YM-Archiv · Eingebettet: <code>Great Giana Sisters (title)</code> · Autor: Jochen Hippel</strong>. Statt der warmen SID-Filter-Leads des C64 schneidet Hülsbecks Madonna-Hommage auf dem Atari ST mit glockenklaren, präzisen Rechteckwellen-Stimmen direkt durch.`,
        exotica('The_Great_Giana_Sisters', 'The Great Giana Sisters'),
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "games/giana-sisters/ingame-1.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — GIANA SISTERS / INGAME 1 (1988)',
        `Das unsterbliche Oberwelt-Stück der Giana-Schwestern in seiner Atari-ST-Fassung (1988): Während Amiga-Spieler zur gleichen Zeit Thomas Lopatics gesampelte Beathoven-Klänge hörten, hielt <strong>Jochen Hippel</strong> auf dem ST am kristallinen 8-Bit-Chiptune-Charme des C64 fest.`,
        `<strong>YM-Archiv · Eingebettet: <code>Great Giana Sisters (ingame1)</code> · Autor: Jochen Hippel</strong>. Der Reggae-Groove sitzt auf dem YM2149 verblüffend tight: Knackige Rausch-Hi-Hats und treibende Hardware-Hüllkurven-Bässe lassen kaum vermissen, dass dem Chip echte Pulswellen-Breiten fehlen.`,
        exotica('The_Great_Giana_Sisters', 'The Great Giana Sisters')
    ),
    "games/giana-sisters/ingame-2.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — GIANA SISTERS / INGAME 2 (1988)',
        `Das zweite große Level-Thema (auf dem Amiga bekannt als <em>Cave BGM</em>) begleitet die geheimnisvollen Untergrund-Abschnitte von <strong>The Great Giana Sisters</strong>. <strong>Jochen Hippel</strong> trifft den treibenden, leicht düsteren Ton der C64-Vorlage mit chirurgischer Präzision.`,
        `<strong>YM-Archiv · Eingebettet: <code>Great Giana Sisters (ingame2)</code> · Autor: Jochen Hippel</strong>. Klassische Drei-Kanal-Aufteilung mit schneidender Lead-Melodie, flinker Akkord-Arpeggierung und markantem Rechteck-Bass.`,
        exotica('The_Great_Giana_Sisters', 'The Great Giana Sisters')
    ),
    "games/giana-sisters/ingame-3.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — GIANA SISTERS / INGAME 3 (1988)',
        `Drittes Ingame-Motiv der ST-Version von <strong>The Great Giana Sisters</strong>. Anders als in den ersten beiden Files vermerkt der Container im Autorenfeld ausdrücklich beide Köpfe: <code>Jochen Hippel (Chris Huelsbeck)</code>.`,
        `<strong>YM-Archiv · Eingebettet: <code>Great Giana Sisters</code></strong>. Dokumentiert sauber sowohl die kompositorische Urheberschaft Hülsbecks als auch Hippels eigenständige ST-YM2149-Bearbeitung.`,
        exotica('The_Great_Giana_Sisters', 'The Great Giana Sisters')
    ),
    "games/giana-sisters/bonus.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — GIANA SISTERS / BONUS STAGE (1988)',
        `Kurzes, überschäumendes Motiv für die Geheim- und Bonuspassagen von <strong>The Great Giana Sisters</strong> auf dem Atari ST, bearbeitet von <strong>Jochen Hippel</strong>.`,
        `<strong>YM-Archiv · Eingebettet: <code>Great Giana Sisters (bonus stage)</code></strong>. Ein knackiges Mini-Arrangement im 50-Hz-Registerdump, das trotz seiner Kürze eigenständig im Archiv bewahrt wird.`,
        exotica('The_Great_Giana_Sisters', 'The Great Giana Sisters')
    ),
    "games/giana-sisters/highscore.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — GIANA SISTERS / HIGHSCORE (1988)',
        `Der würdige Abschluss nach verlorenen Leben oder neuem Punkterekord in <strong>The Great Giana Sisters</strong>: Ein weiterer kleiner Chip-Ohrwurm, bei dem der Container sowohl <strong>Jochen Hippel</strong> als auch Originalkomponist <strong>Chris Hülsbeck</strong> nennt.`,
        `<strong>YM-Archiv · Eingebettet: <code>Great Giana Sisters</code></strong>. Geschlossener, sauber looperhaltender Register-Capture der ST-Highscore-Sequenz.`,
        exotica('The_Great_Giana_Sisters', 'The Great Giana Sisters')
    ),

    // =========================================================================
    // GAMES: 1989
    // =========================================================================
    "games/xenon-2/megablast.ym": museum(
        'DAVID WHITTAKER / BOMB THE BASS — XENON 2: MEGABLAST (1989)',
        `Einer der kultigsten Lizenzeinkäufe der Spielegeschichte: Für <strong>Xenon 2: Megablast</strong> (1989) engagierten die Bitmap Brothers nicht nur <strong>Tim Simenon (Bomb the Bass)</strong> – dessen Club-Hit <em>Megablast (Hip Hop on Precinct 13)</em> wiederum direkt auf John Carpenters Filmmusik zu <em>Assault – Anschlag bei Nacht</em> aufbaute! Während die Amiga-Fassung mit fetten Hip-Hop-Samples protzte, lieferte <strong>David Whittaker</strong> auf dem Atari ST das Kunststück ab, den Club-Track rein aus dem YM2149 herauszuschälen.`,
        `<strong>YM3! (ohne Header-Metadaten)</strong>. Ein frühes, rohes <strong>YM3!</strong>-Capture noch vor Leonards YM5!/YM6!-Erweiterungen: keine eingebetteten Metadaten oder Digidrum-Blöcke, sondern die nackte, kompromisslose 1989er Chip-Fassung des Beats.`,
        wiki('Xenon_2:_Megablast', 'Xenon 2: Megablast'),
        ATARI_SOURCES
    ),
    "games/chambers-of-shaolin/title.ym": museum(
        'JOCHEN HIPPEL — CHAMBERS OF SHAOLIN / TITEL (1989)',
        `Thalions großer Durchbruch von 1989! Programmiert von <strong>Marc Rosocha</strong> (mit Design von Holger Flöttmann sowie Grafiken von Günter Schmitz, Monika Krawinkel und Erik Simon), verlangt das Beat-’em-up erst sechs knallharte Trainingsprüfungen vor dem Turnier. Technisch beeindruckte die ST-Version mit per Raster-Interrupts geöffnetem unterem Bildschirmrand (+56 Zusatzzeilen!) und mehr als 16 Farben – und musikalisch setzte <strong>Jochen Hippel</strong> einen Meilenstein: Erstmals mischte er seine ST-Chipmusik mit satten, gesampelten <strong>Digidrums</strong>!`,
        `<strong>YM6! · 24.600 Frames (8:12 min!) · Konversion: Leonard</strong>. Über acht Minuten lang entfaltet sich das fernöstlich angehauchte Hauptthema (<code>Chambers of Shaolin Title Track</code>) in einem gewaltigen YM6!-Container.`,
        wiki('Chambers_of_Shaolin', 'Chambers of Shaolin'),
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "games/chambers-of-shaolin/loader.ym": museum(
        'JOCHEN HIPPEL — CHAMBERS OF SHAOLIN / LOADER (1989)',
        `Auch während <strong>Chambers of Shaolin</strong> 1989 von den Floppy-Disks nachlud, ließ Thalion die Spieler nicht im Stillen warten: <strong>Jochen Hippel</strong> spendierte eine eigene, fast dreiminütige Lademusik (im historischen Header charmant verschrieben als <code>Chambers of Shalolin Loader</code>).`,
        `<strong>YM6! · 8.550 Frames (171 s)</strong>. Deutlich kürzer und fokussierter als das achteinhalbminütige Titelthema, technisch im selben späten YM6!-Archivstandard bewahrt.`,
        wiki('Chambers_of_Shaolin', 'Chambers of Shaolin')
    ),
    "games/stormlord/title.ym": museum(
        'JOCHEN HIPPEL / MANIACS OF NOISE — STORMLORD / TITEL (1989)',
        `Hewson Consultants und Entwickler-Legende Raffaele Cecco (<em>Cybernoid</em>) brachten 1989 das Fantasy-Jump-’n’-Run <strong>Stormlord</strong> auf die 16-Bit-Rechner – berühmt für seine detaillierten Pixel-Animationen und die für damalige Verhältnisse ziemlich gewagte Feen-Grafik (die später in den USA entschärft wurde). Der eingängige Soundtrack stammte ursprünglich aus der Schmiede der niederländischen <strong>Maniacs of Noise</strong> (Johannes Bjerregaard) – und <strong>Jochen Hippel</strong> adaptierte ihn als ausdrückliche <code>MoN conversion</code> für den Atari ST!`,
        `<strong>YM5! · 18.624 Frames (ca. 6:12 min) · Konversion: Leonard</strong>. Eingebettet als <code>Stormlord: Title (MoN conversion)</code>: Hippel übersetzt die federnden Bjerregaard-Basslines souverän auf die Hüllkurven des YM2149.`,
        ST_SOUND
    ),
    "games/stormlord/ingame.ym": museum(
        'JOCHEN HIPPEL / MANIACS OF NOISE — STORMLORD / INGAME (1989)',
        `Während das Titelthema die Richtung vorgibt, legt die Ingame-Musik zu <strong>Stormlord</strong> (1989) noch einmal eine Schippe Laufzeit oben drauf – über acht Minuten durchkomponierte Abenteuer-Begleitung nach der Originalvorlage der <em>Maniacs of Noise</em>.`,
        `<strong>YM5! · 24.576 Frames (ca. 8:11 min)</strong>. Eingebettet als <code>Stormlord Ingame (MoN conversion)</code>; ein eindrucksvolles Beispiel dafür, wie stark sich deutsche ST-Komponisten und holländische C64-Künstler Ende der 80er gegenseitig inspirierten.`,
        ST_SOUND
    ),
    "games/spherical-intro.ym": museum(
        'HÜLSBECK / VACA (RAINBOW ARTS) — SPHERICAL / INTRO (1989)',
        `Ein lange falsch einsortiertes Spieljuwel, jetzt endlich am richtigen Platz! <strong>Spherical</strong> war 1989 ein cleverer Action-Puzzler von <strong>Rainbow Arts</strong> (programmiert von Jörn Galka, Grafiken u. a. von Andreas Escher, Bernd Buddrus und Thorsten Mutschall) rund um einen kleinen Zauberer und springende Kugeln. Die originale Musik des Spiels stammte von <strong>Chris Hülsbeck und Ramiro Vaca</strong> – nur weil im ST-Archiv-Header als Autor <code>unknown</code> eingetragen blieb, galt dieses über dreiminütige Intro lange irrtümlich als Demoscene-Track.`,
        `<strong>YM6! · 10.930 Frames (218,6 s) · Konversion: Jochen Knaus</strong>. Eingebettet als <code>Spherical: Spherical I (Intro)</code>. Typischer später 80er-Rainbow-Arts-Klang mit zackigen Rechteck-Arpeggios und verspielter Melodieführung.`,
        wiki('Spherical_(video_game)', 'Spherical')
    ),
    "games/spherical.sndh": museum(
        'STEFAN JEROWSKI — SPHERICAL / NATIVE SNDH (1989)',
        `Neben dem bekannten Intro-Registerdump bewahrt das SNDH-Archiv eine eigenständige native Fassung von <strong>Spherical</strong>. Ihr Composer-Feld nennt ausdrücklich <strong>Stefan Jerowski</strong>. Diese ST-Datei wird deshalb nicht mit den Credits des Intro-Dumps von Chris Hülsbeck und Ramiro Vaca vermischt: Hier ist der originale 68000-Replay mit sechs auswählbaren Musikstücken erhalten.`,
        `<strong>Native SNDH · 6 Subtunes · TC50 · reine YM2149-Ausgabe</strong>. Alle sechs Subtunes durchliefen Init, 200 Play-Aufrufe und Exit sowie zwei deterministische, nicht stille PCM-Renders. Die Suite deklariert weder zusätzliche MFP-Timer noch STE-DMA.`,
        wiki('Spherical_(video_game)', 'Spherical'),
        sndh(1669, 'Spherical'),
        ATARI_SOURCES
    ),
    "games/ghouls-n-ghosts/ghouls-1.ym": museum(
        'TIM FOLLIN — GHOULS ’N GHOSTS / FASSUNG 1 (1989)',
        `Nach seinem Meisterstreich auf dem C64 (zusammen mit Tamayo Kawamotos überragender Capcom-Arcade-Vorlage) übertrug <strong>Tim Follin</strong> den schaurigen Ritter-Score von <strong>Ghouls ’n Ghosts</strong> 1989 auch für den Atari ST – wieder auf dem 68000-Treiber seines Bruders Mike Follin. Ein wilder, virtuoser Ritt durch gotische Orgel-Läufe und rockige Bassfiguren.`,
        `<strong>YM-Archiv · Eingebettet: <code>Ghouls'n Ghosts</code> · Autor: Tim Follin</strong>. Erste von drei archivierten Fassungen aus der ST-Umsetzung – unverkennbar Follins Handschrift durch extrem straffe Harmoniewechsel auf nur drei Rechteckstimmen.`,
        ST_SOUND
    ),
    "games/ghouls-n-ghosts/ghouls-2.ym": museum(
        'TIM FOLLIN — GHOULS ’N GHOSTS / FASSUNG 2 (1989)',
        `Zweite überlieferte YM-Archivfassung aus der ST-Portierung von Capcoms Kult-Actionspiel <strong>Ghouls ’n Ghosts</strong> (1989). Während auf dem Spielautomaten noch FM-Synthese hämmerte, verwandelt <strong>Tim Follin</strong> die Motive hier in scharfe, fast barocke 16-Bit-Rechteck-Polyphonie.`,
        `<strong>YM-Archiv · Eingebettet: <code>Ghouls'n Ghosts</code> · Autor: Tim Follin</strong>. Saubere Dokumentation des zweiten archivierten Registerdumps aus dem Spiel.`,
        ST_SOUND
    ),
    "games/ghouls-n-ghosts/ghouls-3.ym": museum(
        'TIM FOLLIN — GHOULS ’N GHOSTS / FASSUNG 3 (1989)',
        `Dritte archivierte Fassung aus Software Creations’ ST-Umsetzung von <strong>Ghouls ’n Ghosts</strong> (1989). Zeigt eindrucksvoll, warum <strong>Tim Follin</strong> selbst aus dem trockenen Yamaha-Chip eine Dramatik herausholte, an der fast alle westlichen Kollegen scheiterten.`,
        `<strong>YM-Archiv · Eingebettet: <code>Ghouls'n Ghosts</code> · Autor: Tim Follin</strong>. Komplettiert die drei archivierten ST-Varianten neben Follins <em>Bionic Commando</em> und <em>LED Storm</em>.`,
        ST_SOUND
    ),
    "games/led-storm/led-storm-1.ym": museum(
        'TIM FOLLIN — LED STORM (1989)',
        `Capcoms futuristischer Überholspur-Racer <strong>LED Storm</strong> erhielt von Software Creations (Programmierer: David J. Broadhurst, Grafik: Andrew R. Threlfall) eine blitzschnelle 16-Bit-Umsetzung – und wieder saß Ausnahme-Musiker <strong>Tim Follin</strong> mit <strong>Mike Follins</strong> Sounddriver an den Reglern. Anders als beim schnöden Automaten-Gedudel liefert Follin hier pure Hochgeschwindigkeits-Ekstase ab.`,
        `<strong>YM5! · 50 Hz · 8.109 Frames (Loop bei Frame 8.099) · Konversion: Oedipus</strong>. Knapp 2:42 Minuten non-stop Adrenalin über knackig getimte Rechteck-Riffs und rasende Hüllkurven-Grooves.`,
        ST_SOUND
    ),

    // =========================================================================
    // GAMES: 1990–1991
    // =========================================================================
    "games/enchanted-land-intro.ym": museum(
        'JOCHEN HIPPEL — ENCHANTED LAND / INTRO (1990)',
        `Demo-Elite trifft kommerzielles Jump-’n’-Run: Thalion ließ das knallbunte Fantasy-Spiel <strong>Enchanted Land</strong> 1990 niemand anderem als den schwedischen Demo-Superstars <strong>The CareBears (TCB)</strong> programmieren! Die Musik schrieb natürlich <strong>Jochen Hippel</strong> – und zwar so eingängig, dass sie kurz darauf sogar in Demo-Reset-Screens wie bei Delta Forces <em>Punish Your Machine</em> wiederverwendet wurde!`,
        `<strong>YM6! · 11.650 Frames (233 s) · keine Digidrums · Konversion: Leonard</strong>. Eingebettet als <code>Enchanted Lands: Intro</code>. Fast vier Minuten lange, glasklare ST-Chip-Melodik ohne Sample-Tricks.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "games/dragonflight/title.ym": museum(
        'JOCHEN HIPPEL — DRAGONFLIGHT / TITEL (1990)',
        `1990 schlug die große Stunde des jungen Gütersloher Studios <strong>Thalion</strong>: Mit dem epischen Rollenspiel <strong>Dragonflight</strong> bewiesen die Ex-Demo-Stars von <em>The Exceptions</em>, dass sie nicht nur megacoole Cracktros, sondern ganze Fantasy-Welten bauen konnten. <strong>Jochen Hippel (Mad Max)</strong> komponierte für das Titelthema eines seiner majestätischsten Stücke auf dem Atari ST.`,
        `<strong>YM6! · 50 Hz · 21.250 Frames (7:05 min!) · Konversion: Jochen Knaus</strong>. Über sieben Minuten Laufzeit voller feierlicher Fanfaren, treibender Bässe und dramatischer Taktwechsel auf dem reinen YM2149.`,
        hol(412, 'Dragonflight'),
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "games/dragonflight/city-1.ym": museum(
        'JOCHEN HIPPEL — DRAGONFLIGHT / STADT 1 (1990)',
        `Erstes der drei archivierten Stadt-Themen aus Thalions Rollenspiel <strong>Dragonflight</strong> (1990). Während die Amiga-Version in <code>town.hipc</code> mit gerade einmal 724 Bytes PCM-Wellenformen auskam, speiste die ST-Fassung ihre charmante Tavernen- und Gassenstimmung direkt aus den reinen YM2149-Registern.`,
        `<strong>YM6! · 9.200 Frames (184 s) · Konversion: Leonard</strong>. Eingebettet als <code>Dragonflight: City</code> mit <code>Jochen Hippel</code> als Autor.`,
        hol(412, 'Dragonflight')
    ),
    "games/dragonflight/city-2.ym": museum(
        'JOCHEN HIPPEL — DRAGONFLIGHT / STADT 2 (1990)',
        `Zweite Stadt-Komposition aus Thalions <strong>Dragonflight</strong> (1990) – über vier Minuten lang und voller verträumter Mittelalter-Anklänge aus der Feder von <strong>Mad Max</strong>.`,
        `<strong>YM6! · 12.300 Frames (246 s)</strong>. Eingebettet als <code>Dragonflight: City #2</code>; nutzt fein modulierte Hardware-Hüllkurven für warme, flötenartige Oberstimmen.`,
        hol(412, 'Dragonflight')
    ),
    "games/dragonflight/city-3.ym": museum(
        'JOCHEN HIPPEL — DRAGONFLIGHT / STADT 3 (1990)',
        `Dritte Stadt-Fassung aus <strong>Dragonflight</strong> (1990) – etwas kompakter als Teil 1 und 2, aber mit derselben unverwechselbaren Gütersloher Thalion-Handschrift.`,
        `<strong>YM6! · 7.150 Frames (143 s)</strong>. Eingebettet als <code>Dragonflight: City #3</code>; das direkte Gegenstück zur Amiga-COSO-Suite.`,
        hol(412, 'Dragonflight')
    ),
    "games/dragonflight/unknown.ym": museum(
        'JOCHEN HIPPEL — DRAGONFLIGHT / SZENE UNBEKANNT (1990)',
        `Ein kleines Mysterium aus dem <strong>Dragonflight</strong>-Archiv (1990): Dieser anderthalbminütige Track von <strong>Jochen Hippel</strong> trug schon beim Rippen nur ein Fragezeichen im Titel (<code>Dragonflight: ?</code>) und ergänzt die fünf ST-Dumps des Rollenspiels.`,
        `<strong>YM6! · 4.600 Frames (92 s) · Konversion: Leonard</strong>. Zeigt auch in dieser kompakten Form Hippels sicheres Gespür für geschlossene Spannungsbögen auf drei Kanälen.`,
        hol(412, 'Dragonflight')
    ),
    "games/dragonflight-suite.sndh": museum(
        'JOCHEN HIPPEL (MAD MAX) — DRAGONFLIGHT / SNDH-SUITE (1990)',
        `Thalions Rollenspiel <strong>Dragonflight</strong> erschien 1990 mit Musik von <strong>Jochen Hippel alias Mad Max</strong>. Während die fünf YM-Einträge einzelne aufgezeichnete Registerströme bewahren, enthält diese native Archivdatei den ursprünglichen Replay als zusammenhängende Suite. Dadurch bleiben kurze Jingles und längere Stücke gemeinsam über ihre Subtune-Nummern erreichbar, statt künstlich als separate Dateien benannt zu werden.`,
        `<strong>Native SNDH · 23 Subtunes · TC50 · reine YM2149-Ausgabe</strong>. Der eingebettete Titel lautet <code>Dragon Flight</code>, der Composer <code>Mad Max</code>. Alle 23 Subtunes bestanden Init, 200 Play-Aufrufe, Exit und doppelte deterministische PCM-Renders; zusätzliche MFP-Timer und STE-DMA sind nicht deklariert.`,
        hol(412, 'Dragonflight'),
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        sndh(2189, 'Dragon Flight'),
        ATARI_SOURCES
    ),
    "games/wings-of-death/title-stfm.vgz": museum(
        'JOCHEN HIPPEL (MAD MAX) — WINGS OF DEATH / TITEL · STFM (1990)',
        `Eclipse Softwares und Thalions Vertikalshooter <strong>Wings of Death</strong> erhielt 1990 eine ausgefeilte, mehrstimmig digitale Titelmusik von <strong>Jochen Hippel</strong>. Der hier verwendete Rip ist durch seine GD3-Metadaten ausdrücklich als <code>Title Theme</code>, <code>Wings of Death</code>, <code>Atari ST</code> und <code>Jochen Hippel</code> gekennzeichnet; GTheGuardian wird als Ersteller des Rips genannt. Er bewahrt die <strong>klassische Atari-ST-/STFM-Fassung</strong>. Der zuvor geprüfte SNDH-Rip ID 2224 enthielt dieses Titelstück nicht und wird nicht mehr verwendet; auch die separate STE-Konversion ID 5521 ist nicht enthalten.`,
        `<strong>VGZ → VGM · YM2149 @ 2.005.311 Hz · 44.100-Hz-Ereignisstrom · 14.907.168 Samples (338,03 s / 5:38,03) · Loop bei Sample 1.255</strong>. Insgesamt 6.643.537 YM-Schreibzugriffe steuern alle drei Lautstärkekanäle digital an: R8 1.171.581×, R9 2.681.303× und R10 2.790.636×. Die hochfrequenten Registerzeitpunkte werden direkt wiedergegeben und nicht auf 50 Hz quantisiert. Der Strom enthält ausschließlich YM2149-Writes, Wartezeiten und Loop-/Endebefehle – <strong>keine STE-DMA-, DAC-, PCM-Block- oder Fremdchipbefehle</strong>.`,
        { label: 'VGM-Rip: 02 Title Theme.vgz', url: 'https://gifx.co/music/VGM%20Rips/Atari%20ST/Wings%20of%20Death/02%20Title%20Theme.vgz' },
        demozooMusic(114663, 'Wings Of Death (ST)'),
        { label: 'Atarimania: Wings of Death', url: 'https://www.atarimania.com/games/atari-st-games-wings-of-death-10849' },
        ATARI_SOURCES
    ),
    "games/wings-of-death/loader.ym": museum(
        'JOCHEN HIPPEL — WINGS OF DEATH / LOADER (1990)',
        `Der Startschuss zu einem der technisch beeindruckendsten Atari-ST-Spiele des Jahres 1990: Bevor <strong>Wings of Death</strong> das Feuer eröffnete, bereitete <strong>Jochen Hippels</strong> knackiger Loader die Spieler akustisch auf die kommenden Digisynth-Salven vor.`,
        `<strong>YM6! · 1.550 Frames (31 s) · 5 Digidrum-Blöcke · Konversion: Leonard</strong>. Als einziger Track der Gruppe ausdrücklich als Loader betitelt – gleich mit fünf eingebetteten MFP-Timer-Digidrums im Bauch!`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    ...Object.fromEntries(
        wingsLevelDetails.map(([level, drums, hist, tech]) => [
            `games/wings-of-death/level-${level}.ym`,
            museum(`JOCHEN HIPPEL — WINGS OF DEATH / MUSIKDUMP 0${level} (1990)`, hist, tech, exotica('Jochen_Hippel', 'Jochen Hippel'))
        ])
    ),
    "games/turrican/turrican-1-world-1-1.ym": museum(
        'CHRIS HÜLSBECK & JOCHEN HIPPEL — TURRICAN / WORLD 1-1 (1990)',
        `Manfred Trenz’ Über-Actionspiel <strong>Turrican</strong> schlug 1990 ein wie ein Meteorit – und genau für den Sound arbeiteten zwei enge Freunde aus der deutschen 16-Bit-Elite Hand in Hand: <strong>Chris Hülsbeck</strong> lieferte das epochale Original, während ST-Magier <strong>Jochen Hippel</strong> die Musik für den Atari ST auf den Yamaha YM2149 übersetzte. Schon im ersten Level (<em>World 1-1</em>) hämmerten die Drums dank Timer-Samples mit ungeahnter Kraft aus dem ST.`,
        `<strong>YM5! · 6.480 Frames (ca. 2:10 min) · 3 Digidrum-Blöcke · Konversion: Oedipus</strong>. Eingebetteter Titel <code>Turrican</code>. Drei eingebettete Digidrum-Samples fangen die Wucht von Hülsbecks Amiga-Trommeln erstaunlich druckvoll ein.`,
        wiki('Turrican', 'Turrican'),
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "games/turrican/turrican-2-desert-rocks.ym": museum(
        'CHRIS HÜLSBECK & JOCHEN HIPPEL — TURRICAN II / THE DESERT ROCKS (1991)',
        `Während Chris Hülsbeck bei <strong>Turrican II: The Final Fight</strong> (1991) auf dem Amiga seine berühmte 7-Voice-Engine zündete, setzte <strong>Jochen Hippel</strong> auf dem Atari ST noch einmal einen drauf: Für das ikonische Wüsten-Thema <strong>The Desert Rocks</strong> (Welt 1-1 / Secret Area) reizte er den ST-Timer mit gleich zehn Digidrum-Bausteinen bis an die Belastungsgrenze aus!`,
        `<strong>YM6! · 10.080 Frames (3:21,6 min) · 10 Digidrum-Blöcke</strong>. Ein absolutes Technik-Brett: Zehn eingebettete Digidrum-Blöcke befeuern das rhythmische Fundament unter Hülsbecks mitreißender Melodie – ohne zusätzliche Hardwarekanäle, rein durch hochfrequentes MFP-Timer-Timing.`,
        wiki('Turrican_II:_The_Final_Fight', 'Turrican II')
    ),
    "games/turrican/turrican-1-suite.sndh": museum(
        'JOCHEN HIPPEL (MAD MAX) — TURRICAN / 17-SUBTUNE-SUITE (1990)',
        `Diese native Archivsuite bündelt die Atari-ST-Musik zu <strong>Turrican</strong> in einem originalen 68000-Replay. <strong>Chris Hülsbeck</strong> komponierte die musikalische Vorlage; <strong>Jochen Hippel (Mad Max)</strong> erstellte die ST-Fassung. Der Header nennt Mad Max als Composer sowie Grazey als Ripper und Konverter. Die Datei enthält keine Subtune-Namen; deshalb werden die 17 Stücke ausschließlich nummeriert und nicht mit erfundenen Leveltiteln versehen.`,
        `<strong>Native SNDH · 17 Subtunes · TC50 · Timer A + YM2149 · FRMS</strong>. Subtune 1 umfasst 5.187 Frames (103,74 s). Die historische FLAG-/TIME-Mischform wird nur strukturell eindeutig gelesen; die Originalbytes bleiben unverändert. Alle 17 Subtunes bestanden Init, 200 Play-Aufrufe, Exit sowie zwei nicht stille, finite und bitidentische PCM-Renders.`,
        wiki('Turrican', 'Turrican'),
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        ATARI_SOURCES
    ),
    "games/turrican/turrican-1-digital.sndh": museum(
        'JOCHEN HIPPEL (MAD MAX) — TURRICAN / DIGITAL-SUITE (1990)',
        `Neben der 17-teiligen Standard-Suite bewahrt das SNDH-Archiv diese separate dreiteilige <strong>Turrican-Digitaldatei</strong>. Auch hier unterscheiden wir <strong>Chris Hülsbecks Originalkomposition</strong> von <strong>Jochen Hippels Atari-ST-Fassung</strong>. Der interne Titel lautet schlicht <code>Turrican</code>; weitere Stück- oder Levelnamen sind nicht eingebettet.`,
        `<strong>Native SNDH · 3 Subtunes · TC50 · Timer A + YM2149 · FRMS</strong>. Die drei exakten Längen lauten 12.051 Frames (241,02 s), 5.121 Frames (102,42 s) und 16.898 Frames (337,96 s). Trotz des Archivdateinamens wird keine STE-DMA-Hardware benötigt. Alle drei Subtunes bestanden den vollständigen Replay- und deterministischen PCM-Test.`,
        wiki('Turrican', 'Turrican'),
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        ATARI_SOURCES
    ),
    "games/turrican/turrican-2-suite.sndh": museum(
        'JOCHEN HIPPEL (MAD MAX) — TURRICAN II / 29-SUBTUNE-SUITE (1991)',
        `Die große native Suite zu <strong>Turrican II: The Final Fight</strong> versammelt 29 auswählbare Subtunes des Atari-ST-Soundtracks. <strong>Chris Hülsbeck</strong> steht für die Originalkomposition, <strong>Jochen Hippel (Mad Max)</strong> für die ST-Umsetzung; Grazey wird als Ripper und Konverter genannt. Da keine Namenstabelle vorhanden ist, bleibt die Oberfläche bei den Subtune-Nummern 1 bis 29.`,
        `<strong>Native SNDH · 29 Subtunes · TC50 · Timer A + YM2149 · FRMS</strong>. Subtune 1 ist mit 10.080 Frames (201,6 s) exakt so lang wie der bereits enthaltene Desert-Rocks-YM-Dump. Die historische FLAG-/TIME-Mischform wird eng begrenzt unterstützt, ohne die Datei zu verändern. Alle 29 Subtunes bestanden Init, 200 Play-Aufrufe, Exit und zwei deterministische, nicht stille PCM-Renders.`,
        wiki('Turrican_II:_The_Final_Fight', 'Turrican II'),
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        ATARI_SOURCES
    ),
    ...Object.fromEntries(
        lethalXcessDetails.map(([num, hist, tech]) => [
            `games/lethal-xcess/music-${num}.ym`,
            museum(`JOCHEN HIPPEL — LETHAL XCESS / MUSIK ${num} (1991)`, hist, tech, wiki('Lethal_Xcess', 'Lethal Xcess'))
        ])
    ),

    // =========================================================================
    // GAMES: 1992 — AMBERSTAR (20 ARCHIVDUMPS)
    // =========================================================================
    ...Object.fromEntries(
        amberstarHighlights.map(([archiveNum, filePad, hist, tech]) => [
            `games/amberstar/amber-${filePad}.ym`,
            museum(`JOCHEN HIPPEL — AMBERSTAR / MUSIK #${archiveNum} (1992)`, hist, tech, exotica('Amberstar', 'Amberstar'), hol(3257, 'Amberstar'))
        ])
    ),

    // =========================================================================
    // WAVE 3 — GAMES / NATIVE SNDH
    // =========================================================================
    "games/speedball-2.sndh": museum(
        'NATION 12 — SPEEDBALL 2: BRUTAL DELUXE (1990)',
        `Der Zukunftssport der Bitmap Brothers bekam wie <em>Gods</em> ein Thema von <strong>Nation 12</strong>. Wer vom Amiga noch den Eisverkäufer-Ruf im Ohr hat, hört hier die ST-Schwester. Die konkrete SNDH-Datei nennt <strong>Richard Joseph</strong> als Composer des ST-Replays.`,
        `<strong>Native SNDH · 1 Subtune · TA200 · 36.381 Frames (181,905 s)</strong>. Der 68000-Replay läuft mit 200 Hz über MFP-Timer A; die Datei deklariert keine STE-DMA-Nutzung.`,
        { label: 'Wikipedia: Speedball 2', url: 'https://en.wikipedia.org/wiki/Speedball_2:_Brutal_Deluxe' },
        ATARI_SOURCES
    ),
    "games/gods.sndh": museum(
        'NATION 12 — GODS / INTO THE WONDERFUL (1991)',
        `Die Bitmap Brothers holten sich Pop-Prominenz ins Haus: <strong>Nation 12</strong>, das Projekt von <strong>John Foxx</strong> und <strong>Tim Simenon</strong> (Bomb the Bass), lieferte <em>Into the Wonderful</em>. Die Amiga-Fassung liegt schon in der Jukebox, der Vergleich lohnt. Der Header dieser ST-Datei trägt den Titel <code>Gods Theme</code> und nennt <strong>Crawdaddy</strong> als Composer des konkreten Replays.`,
        `<strong>Native SNDH · 1 Subtune · TA50 · 7.536 Frames (150,72 s)</strong>. Der 68000-Replay läuft mit 50 Hz über MFP-Timer A und bewahrt die ST-Fassung zum direkten Gegenhören.`,
        { label: 'Wikipedia: Gods', url: 'https://en.wikipedia.org/wiki/Gods_(video_game)' },
        ATARI_SOURCES
    ),

    // =========================================================================
    // DEMOSCENE (1989–1993)
    // =========================================================================
    "demoscene/thalion-intro.ym": museum(
        'JOCHEN HIPPEL — THALION INTRO',
        `Kaum eine Melodie weckt bei alten Atari-ST-Veteranen so sofort das nostalgische Floppy-Laufwerk-Knattern wie dieses <strong>Thalion Intro</strong> von <strong>Jochen Hippel</strong>. Bevor auf dem ST überhaupt die ersten Thalion-Spiele starteten, sorgte diese federleichte, fast drei Minuten lange Intro-Hymne auf Cracktros, Vorspännen und Werbedisketten für sofortigen Wiedererkennungswert.`,
        `<strong>YM5! · 50 Hz · 8.868 Frames (Loop bei Frame 1.016) · Konversion: Oedipus</strong>. Über dreieinhalb Minuten reiner, zeitloser Mad-Max-Chip-Zauber mit sauberem Loop-Einsprung nach dem Intro-Teil.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/union-demo/loader.ym": museum(
        'MAD MAX / MANIACS OF NOISE — THE UNION DEMO / LOADER (1989)',
        `Der Startschuss zu einem Beben der 16-Bit-Szene: Am <strong>7. Januar 1989</strong> erschien <strong>The Union Demo</strong> – das bahnbrechende Gemeinschafts-Megademo des großen Atari-ST-Verbunds <em>The Union</em> (u. a. <em>The Exceptions</em>, <em>The CareBears</em>, <em>Level 16</em>, <em>Delta Force</em>, <em>TNT-Crew</em>, <em>The Replicants</em>), das direkt unter dem legendären Motto <em>„…needs no customchips!!“</em> dem Amiga den Kampf ansagte. Schon im Loader (<code>ThinkTwice</code>) schlägt <strong>Mad Max</strong> eine Brücke zur Konkurrenzplattform und adaptiert ein Stück der niederländischen C64-Größen <em>Maniacs of Noise</em>.`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 1</strong>. Eingebettet als <code>Union Demo LOADER</code> mit Credits an Mad Max und die Maniacs of Noise – knackige ST-Synthese als Einstimmung auf zwölf legendäre Demo-Screens.`,
        wiki('Atari_ST', 'Atari ST'),
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/union-demo/menu.ym": museum(
        'MAD MAX / M.O.N. — THE UNION DEMO / HAUPTMENÜ (1989)',
        `Die Schaltzentrale von <strong>The Union Demo</strong> (Januar 1989): Im berühmten Hauptmenü der Demo spaziert eine Spielfigur über ein mehrstöckiges, bunt gescrolltes Gebäude zu den einzelnen Türen der Demo-Teams. Während man zum nächsten Screen lief, spielte <strong>Mad Max’</strong> mitreißende ST-Adaption von <em>Alloy Run</em> (Maniacs of Noise).`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 1</strong>. Eingebettet als <code>Union Demo MENU</code>; im Autorenfeld stehen <code>Mad Max</code>, <code>Alloyrun</code> und <code>M.O.N.</code>. Flotte Arpeggios und helle Rechteck-Leads halten die Menü-Navigation in Schwung.`,
        ST_SOUND
    ),
    "demoscene/union-demo/copier.ym": museum(
        'MAD MAX / M.O.N. — THE UNION DEMO / COPIER (1989)',
        `Ein besonders typisches Relikt der späten 80er: In vielen Megademos dieser Ära gab es neben Grafik-Screens auch ein kleines Dienstprogramm – bei der <strong>Union Demo</strong> einen flinken Disketten-Kopierer von <strong>The Exceptions</strong> (<em>„The Copy-Programm“</em>). Musikalisch untermalt von <strong>Mad Max’</strong> ST-Umsetzung eines weiteren Stücks der <em>Maniacs of Noise</em> (<code>ThatsTheWayItIs</code>).`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 0</strong>. Eingebettet als <code>UNION DEMO Copier</code>. Gerade weil Kopierprogramme zeitkritisch auf die Floppy-Controller-Register schrieben (und der YM2149 über Port A die Laufwerksauswahl steuerte!), musste Hippels 50-Hz-Routine extrem sauber und speichersparsam bleiben.`,
        ST_SOUND
    ),
    "demoscene/union-demo/sphericool-screen.ym": museum(
        'MAD MAX / ROB HUBBARD — THE UNION DEMO / SPHERICOOL SCREEN (1989)',
        `Ein denkwürdiger Doppelschlag: In der <strong>Union Demo</strong> steuerte die Stuttgarter Kultgruppe <strong>Delta Force</strong> ihren eigenen Part <em>Spherical Demo (Sphericool Screen)</em> bei – mit einem der damals spektakulärsten Kugel- und Vector-Screens auf dem ST. Für den passenden Sound nahm <strong>Mad Max</strong> Rob Hubbards legendären <em>Mega-Apocalypse</em>-Soundtrack (1987) auseinander und bewies, wie druckvoll der YM2149 Hubbards Synth-Grooves meistern konnte.`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 1.344</strong>. Eingebettet als <code>Sphericool Screen (UNION DEMO)</code> mit Rob Hubbard als Originalkomponist. Der späte Loop-Punkt bei Frame 1.344 überspringt das dramatische Eröffnungsthema sauber.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/union-demo/l16-fullscreen.ym": museum(
        'MAD MAX — THE UNION DEMO / L16 FULLSCREEN (1989)',
        `Computer-Geschichte zum Anhören! Der Screen von <strong>Ilja / Level 16</strong> (Grafik: <strong>Don</strong> &amp; <strong>Erik Simon / TEX</strong>) in der <strong>Union Demo</strong> (Januar 1989) schrieb Hardware-Geschichte: Nach einem frühen „Fake“-Fullscreen-Trick 1988 gelang hier der <strong>allererste stabile, komplett randlose Vollbild-Overscan</strong> auf jedem regulären Atari ST! Durch zyklengenaue Auflösungsumschaltungen am Zeilenende löste der Code einen Shifter-Reset aus, damit keine Bitplanes ins nächste Scanline-Raster rutschten – und weil diese Raster-Timing-Schleifen fast die gesamte 68000-Rechenzeit fraßen, komponierte <strong>Mad Max</strong> extra eine extrem CPU-schonende, euphorische Eigenkomposition.`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 0</strong>. Eingebettet als <code>L16 FullScreen (Union Demo)</code> – anders als viele Nachbarscreens keine C64-Portierung, sondern echtes ST-Originalmaterial von Jochen Hippel.`,
        wiki('Atari_ST', 'Atari ST')
    ),
    "demoscene/union-demo/tnt-vector-screen.ym": museum(
        'MAD MAX / M.O.N. — THE UNION DEMO / TNT VECTOR SCREEN (1989)',
        `Der gefüllte 3D-Vektor-Screen der schwedischen <strong>TNT-Crew</strong> in der <strong>Union Demo</strong> (Januar 1989) brachte den 8-MHz-68000er des ST richtig ins Schwitzen – und bekam dafür <strong>Mad Max’</strong> kraftvolle ST-Bearbeitung von Maniacs of Noises treibendem <em>Last Ninja Remix</em> als akustischen Turbo verpasst.`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 0</strong>. Eingebettet als <code>TNT Vector Screen (UNION DEMO)</code>; verweist ausdrücklich auf <code>M.O.N.</code> als Originalkomponist.`,
        ST_SOUND
    ),
    "demoscene/union-demo/tcb-scroller.ym": museum(
        'MAD MAX / ROB HUBBARD — THE UNION DEMO / TCB SCROLLER (1989)',
        `<strong>The CareBears (TCB)</strong> aus Schweden – rund um Code- und Grafik-Größen wie AN Cool und Tanis – feierten mit ihrem berühmten <em>Wow!-Scroller</em> in der <strong>Union Demo</strong> (1989) rasante Schriften, Rasterbalken und Scrolling-Akrobatik. Für die musikalische Begleitung bearbeitete <strong>Mad Max</strong> Rob Hubbards unvergessliche C64-Titelmusik zum Zeichentrick-Actioner <em>ThunderCats</em> (1987).`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 384</strong>. Eingebettet als <code>TCB Scroller (UNION DEMO)</code>. Nach einem kurzen 7,7-Sekunden-Anlauf springt die Musik endlos bei Frame 384 wieder ein.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/union-demo/wobbly-sprites.ym": museum(
        'MAD MAX / JEROEN TEL — THE UNION DEMO / WOBBLY SPRITES (1989)',
        `Auch Frankreichs berühmteste ST-Cracker von <strong>The Replicants</strong> (frisch im September 1988 zu <em>The Union</em> gestoßen; Code: <strong>Excalibur</strong>, Grafik: <strong>Rank Xerox</strong>) steuerten ihren <em>Wobbly Screen</em> bei. <strong>Mad Max</strong> lieferte dazu ein charmantes ST-Cover von Jeroen Tels (<em>Maniacs of Noise</em>) verspieltem C64-Stück <em>Children’s Songs</em>.`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 0</strong>. Eingebettet als <code>Replicants Wobbly Sprites (UNION DEMO)</code> mit Nennung von <code>Children Songs</code> und <code>M.O.N.</code> im Header.`,
        ST_SOUND
    ),
    "demoscene/union-demo/starballs-screen.ym": museum(
        'MAD MAX / ROB HUBBARD — THE UNION DEMO / STARBALLS SCREEN (1989)',
        `Noch ein Highlight der schwedischen <strong>TNT-Crew</strong> aus der <strong>Union Demo</strong> (Januar 1989): Im <em>Starballs</em>-Screen rotierten funkelnde Sternenkugeln über den Schirm, angetrieben von <strong>Mad Max’</strong> energiegeladener YM2149-Bearbeitung von Rob Hubbards C64-Klassiker <em>Pandora</em> (1988).`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 1</strong>. Eingebettet als <code>Starballs Screen (UNION DEMO)</code> mit Rob Hubbard als eingetragenem Originalkomponisten.`,
        ST_SOUND
    ),
    "demoscene/union-demo/beat-dis-screen.ym": museum(
        'MAD MAX / FRED GRAY — THE UNION DEMO / BEAT DIS SCREEN (1989)',
        `In diesem wilden Screen der Schweden von <strong>The CareBears</strong> (1989) regierte purer 80er-Sampling-und-House-Geist: Der Name erinnert zwar direkt an Bomb the Bass’ Club-Hit <em>Beat Dis</em>, die musikalische Vorlage für <strong>Mad Max’</strong> ST-Umsetzung stammt laut Header aber von niemand geringerem als C64-Pionier <strong>Fred Gray</strong> (<em>Pro BMX Simulator</em>, 1988)!`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 384</strong>. Eingebettet als <code>Beat Dis Screen (Union Demo)</code> mit ausdrücklicher Nennung von Fred Gray als Originalkomponist.`,
        ST_SOUND
    ),
    "demoscene/union-demo/superscroller-screen.ym": museum(
        'MAD MAX / JEROEN TEL — THE UNION DEMO / SUPERSCROLLER SCREEN (1989)',
        `Der dritte Streich der <strong>TNT-Crew</strong> aus der <strong>Union Demo</strong> (Januar 1989) brachte den wahrscheinlich berühmtesten C64-Ohrwurm des Jahres 1988 auf den Atari ST: <strong>Mad Max</strong> portierte Jeroen Tels (<em>Maniacs of Noise</em>) überragendes <em>Cybernoid</em>-Hauptthema auf den Yamaha-Chip – ein Stück, das sofort zum ewigen ST-Demo-Standard wurde.`,
        `<strong>YM5! · PaCifiST-Dump · Loop-Frame 12</strong>. Eingebettet als <code>SuperScroller Screen (UNION DEMO)</code> mit <code>Cybernoid</code> und <code>M.O.N.</code> im Autorenfeld.`,
        ST_SOUND
    ),
    "demoscene/syntax-terror/syntax-terror.ym": museum(
        'JOCHEN HIPPEL — SYNTAX TERROR (1990)',
        `Ende 1990 präsentierte die deutsche Top-Gruppe <strong>Delta Force</strong> (auf Basis von auf der Stuttgarter ICC #1 gesammelten Screens) ihr zweites großes Megademo <strong>Syntax Terror</strong> – ein Meilenstein, der nicht nur die ersten eingebauten Demo-Minispiele (<em>Soko-Ban</em>, <em>Match It!</em>) und Chaos Inc.’ winzigen <code>96×54</code>-Big-Border einführte, sondern in einem Gastpart von <em>Blue Devil / The GigaByte Crew</em> auch schon vor Amigas <em>World of Commodore</em> einen Echtzeit-Rotozoomer auf dem ST zeigte! Den Soundtrack dieses rätselhaften <code>? screen</code> schrieb <strong>Jochen Hippel</strong> (nicht Big Alec).`,
        `<strong>YM6! · 5.350 Frames (107 s) · Konversion: Leonard</strong>. Eingebettet als <code>Syntax Terror: ? screen</code> – knackige 1990er ST-Chip-Komposition auf dem Höhepunkt der deutschen Delta-Force-Ära.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/syntax-terror/tex-24hours.ym": museum(
        'JOCHEN HIPPEL — SYNTAX TERROR / TEX 24HOURS SCREEN (1990)',
        `Legendäre Demo-Anekdote direkt im Titel: <strong>The Exceptions (TEX)</strong> – ursprünglich die Wiege von Thalion und Jochen Hippels alte Heimatgruppe – steuerten für Delta Forces <strong>Syntax Terror</strong> (Ende 1990) diesen berüchtigten Gast-Screen bei, den sie buchstäblich <strong>in einer 24-Stunden-Hauruckaktion</strong> zusammengeschraubt hatten!`,
        `<strong>YM6! · 9.248 Frames (Loop bei Frame 32) · Konversion: Jochen Knaus</strong>. Eingebettet als <code>Syntax Terror: TeX 24hours screen</code>; über drei Minuten treibende Hippel-Melodik ohne Digidrum-Krücken.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/syntax-terror/tlb-screen.ym": museum(
        'JOCHEN HIPPEL — SYNTAX TERROR / TLB SCREEN (1990)',
        `In einer großen europäischen Kooperation fehlten natürlich auch Großbritanniens ST-Könige nicht: <strong>The Lost Boys (TLB)</strong> – bekannt durch Klassiker wie <em>Mindbomb</em> und <em>Ooh Crikey Wot a Scorcher</em> – bekamen in Delta Forces <strong>Syntax Terror</strong> (1990) ebenfalls einen Gast-Screen spendiert, erneut vertont von <strong>Jochen Hippel</strong>.`,
        `<strong>YM6! · 11.150 Frames (223 s) · Konversion: Leonard</strong>. Eingebettet als <code>Syntax Terror: TLB screen</code> – fast vier Minuten lang mit satten Buzzer-Bässen und schnellen Akkordwechseln.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),
    "demoscene/punish-your-machine/best-part-of-creation.ym": museum(
        'BIG ALEC / DELTA FORCE — PUNISH YOUR MACHINE / BEST PART OF CREATION (1991)',
        `Wachablösung auf dem Atari-ST-Soundthron und ein echtes Hardware-Wunder! Am <strong>13. November 1991</strong> veröffentlichte <strong>Delta Force</strong> das monumentale Megademo <strong>Punish Your Machine</strong>. Für den Screen <em>The Best Part of the Creation</em> schaffte Coder/Grafiker <strong>Flix</strong> (mit Border-Code von New Mode und Logo von Thor) das angeblich Unmögliche – selbst Border-Asse wie Gunstick (ULM) und -ME- (TEX) hatten auf der ICC #2 abgewunken: den <strong>allerersten stabilen Medium-Resolution-Fullscreen (<code>800×262</code> Pixel in 4 Farben statt <code>640×200</code>)</strong> auf jedem Atari ST! Dazu lieferte ein neuer deutscher Chip-Virtuose seinen Durchbruch: <strong>Big Alec</strong> (Gunnar Gaubatz, der 1993 auch Thalions ST-Fassung von <em>No Second Prize</em> vertonte)!`,
        `<strong>YM5! · 9.604 Frames (ca. 3:12 min) · 2 Digidrum-Blöcke · Konversion: Leonard</strong>. Der Container kennzeichnet die eingebetteten Samples ausdrücklich als bereits im <strong>4-Bit</strong>-Zielformat vorliegend – Big Alecs charakteristische Midtempo-Bassgrooves und druckvolle Timer-Drums treffen auf extrem saubere YM2149-Arpeggios.`,
        ST_SOUND
    ),
    "demoscene/synergy/main-menu.ym": museum(
        'SCAVENGER / SYNERGY — SYNERGY MEGADEMO / MAIN MENU (1993)',
        `Wer beim Blick auf den Namen <strong>Scavenger</strong> denkt, das sei nur irgendein holländischer Demo-Musiker von 1993, staunt nicht schlecht: Hinter Scavenger – der für das <strong>Synergy Megademo</strong> (Ende 1993) nebenbei auch die Idee des <strong>rotierenden 3D-Würfel-Hauptmenüs</strong> beisteuerte und seinen eigenen ST-Tracker <strong>ChipMon II</strong> programmierte – steckt <strong>Joris de Man</strong>, heute zweifacher Ivor-Novello-Preisträger und Komponist der PlayStation-Blockbuster <em>Killzone</em> und <strong>Horizon Zero Dawn</strong>!`,
        `<strong>YM6! · 9.217 Frames (184,3 s) · Konversion: Leonard</strong>. Eingebettet als <code>Synergy MainMenu</code>. Ein Lehrstück der späten 93er ST-Schule: Mit seinem <em>ChipMon II</em> zündete Scavenger die ersten großen <strong>SID-PWM-Techniken</strong> auf dem YM2149 für butterweiche Hüllkurven und C64-nahe Schwebungen.`,
        wiki('Joris_de_Man', 'Joris de Man'),
        ST_SOUND
    ),
    "demoscene/synergy/credits.ym": museum(
        'SCAVENGER / SYNERGY — SYNERGY MEGADEMO / CREDITS (1993)',
        `Der glanzvolle Abspann aus dem späten holländischen Meisterwerk <strong>Synergy Megademo</strong> (Dezember 1993). Noch einmal zeigt der junge <strong>Joris de Man (Scavenger)</strong>, wie viel Wärme, Groove und echte Musikalität man einem acht Jahre alten 3-Kanal-Rechteckchip entlocken kann, wenn man ihm wie im hauseigenen <em>ChipMon II</em> volle Kontrolle über Timer-B-SID-Effekte und jede Hüllkurve gibt.`,
        `<strong>YM6! · 5.377 Frames (107,5 s) · Konversion: Leonard</strong>. Eingebettet als <code>Synergy Credits Screen</code> – kompakt, druckvoll und ein wunderbares Abschiedslied der späten ST-Demoszene.`,
        wiki('Joris_de_Man', 'Joris de Man')
    ),
    "demoscene/remixes/shades-giana-remix.ym": museum(
        'JOCHEN HIPPEL / CHRIS HÜLSBECK — SHADES & GIANA SISTERS REMIX (1990)',
        `Ein echtes Geschenk an alle C64- und ST-Nostalgiker: In diesem über sechsminütigen Mammut-Remix verschmilzt <strong>Jochen Hippel</strong> gleich zwei der berühmtesten frühen C64-Kompositionen seines Freundes <strong>Chris Hülsbeck</strong> – die epische 1987er C64-Musicdisk-Hymne <em>Shades</em> (einst „Listing des Monats“ im <em>64’er</em>-Magazin) und <em>The Great Giana Sisters</em> – zu einem einzigen, mitreißenden Atari-ST-Medley.`,
        `<strong>YM6! · 18.200 Frames (364 s = 6:04 min!) · Konversion: Leonard</strong>. Eingebettet als <code>Shades &amp; Giana Sisters Remix</code>. Auf über sechs Minuten Spielzeit zeigt Hippel die komplette Kunst des ST-Chipsound-Handwerks ohne jede Sample-Hilfe.`,
        exotica('Jochen_Hippel', 'Jochen Hippel')
    ),

    // =========================================================================
    // WAVE 2 — GAMES
    // =========================================================================
    "games/ik-plus.ym": museum(
        'DAVE LOWE / ROB HUBBARD — IK+ (1988)',
        `Nach <em>International Karate</em> setzte Archer Maclean 1988 mit <strong>IK+</strong> auf Atari ST und Amiga noch einen drauf: drei gleichzeitig kämpfende Karateka, flüssige Moves und Bonusrunden. Während Rob Hubbard die 8-Bit-Vorlage schuf, übernahm <strong>Dave Lowe (Uncle Art)</strong> die 16-Bit-Musik – bekannt auch für <em>Carrier Command</em>, <em>Beneath a Steel Sky</em> und <em>Frontier: Elite II</em>.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 22.943 Frames (458,86 s)</strong>. Die lange Aufnahme bewahrt Lowes ST-Bearbeitung von Hubbards Motiv als reinen dreistimmigen YM2149-Registerstrom; die Quelldatei enthält keine eingebetteten Digidrums.`,
        wiki('International_Karate_%2B', 'IK+'),
        ATARI_SOURCES
    ),
    "games/out-run-magical-sound-shower.ym": museum(
        'JASON C. BROOKE / HIROSHI KAWAGUCHI — OUT RUN / MAGICAL SOUND SHOWER (1988)',
        `Segas Cabrio-Racer <strong>Out Run</strong> erschien 1988 über U.S. Gold auf dem Atari ST. <strong>Jason C. Brooke</strong> adaptierte Hiroshi Kawaguchis <em>Magical Sound Shower</em>; der überlieferte Anekdotenschatz seiner Arbeit umfasst dabei Transkriptionen nach Gehör von Arcade-Mitschnitten. Die helle Lead-Linie und die federnde Begleitung machten die ST-Fassung zu einem eigenen Chip-Klassiker.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 9.599 Frames (191,98 s)</strong>. Eingebettet ist <code>Outrun - Magical Sound Shower</code>. Der unkomprimierte Dump stammt aus <code>Brooke Jason/Outrun 1.ym</code> und bleibt einschließlich seiner Metadaten unverändert.`,
        wiki('Out_Run', 'Out Run'),
        ATARI_SOURCES
    ),
    "games/robocop-title.ym": museum(
        'JONATHAN DUNN — ROBOCOP / TITEL (1988)',
        `Ocean Softwares <strong>RoboCop</strong> überraschte 1988 mit einer fast melancholischen Titelmelodie von <strong>Jonathan Dunn</strong>. Die ST-Datei wird im SNDH-Archiv unter Peter Johnson geführt; die redaktionelle Zuordnung der Komposition zu Dunn und die konkrete Archivgutschrift werden deshalb ausdrücklich nebeneinander ausgewiesen.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 1.776 Frames (35,52 s)</strong>. Statt des ungeeigneten 1-MHz-CPC-Dumps nutzt diese Aufnahme die offizielle ST-SNDH, Subtune 2. SC68 lieferte den Registerstrom; daraus entstand ein vollständiger, interleaveter YM5-Container ohne erfundene Digidrums.`,
        wiki('RoboCop_(1988_video_game)', 'RoboCop'),
        sndh(1730, 'RoboCop ST-SNDH'),
        ATARI_SOURCES
    ),
    "games/future-wars.ym": museum(
        'JEAN BAUDLOT — FUTURE WARS: TIME TRAVELLERS (1989)',
        `Delphine Softwares <strong>Les Voyageurs du Temps</strong> verband Paul Cuissets <em>Cinématique</em>-Engine mit Grafik von Éric Chahi und Musik des französischen Komponisten und Produzenten <strong>Jean Baudlot</strong>. Die ST-Fassung besitzt eine eigenständige YM2149-Umsetzung statt der gesampelten Amiga-Musik.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 200 Hz · 18.152 Frames (90,76 s)</strong>. Die offizielle SNDH trägt ausdrücklich <code>TC200</code>: Der Replay wird 200-mal pro Sekunde aufgerufen, nicht im üblichen 50-Hz-VBL-Raster. Subtune 1 wurde mit SC68 aufgezeichnet; die <code>FRMS</code>-Angabe begrenzt die Aufnahme exakt auf 18.152 Frames.`,
        wiki('Future_Wars', 'Future Wars'),
        sndh(3534, 'Future Wars ST-SNDH'),
        ATARI_SOURCES
    ),
    "games/lotus-esprit-turbo-challenge.ym": museum(
        'BEN DAGLISH — LOTUS ESPRIT TURBO CHALLENGE (1990)',
        `Für Magnetic Fields und Gremlin Graphics’ <strong>Lotus Esprit Turbo Challenge</strong> (1990) lieferte <strong>Ben Daglish</strong> der Atari-ST-Fassung eine eigene musikalische Identität. Knackige Synth-Bässe und treibende Race-Leads stehen bewusst neben den Fassungen für andere Heimcomputer.`,
        `<strong>YM-Archiv: YM3! · implizit 2 MHz / 50 Hz · 5.372 Frames (107,44 s)</strong>. Der historische YM3-Container besitzt weder Metadaten noch Effekt-Samplebank. Seine 14 Register pro Frame werden unverändert als Atari-ST-Stream interpretiert.`,
        wiki('Lotus_(video_game_series)', 'Lotus'),
        atarilegend('lotus-esprit-turbo-challenge', 'Lotus Esprit Turbo Challenge'),
        ATARI_SOURCES
    ),
    "games/awesome.ym": museum(
        'COUNT ZERO (NIC ALDERTON) — AWESOME (1991)',
        `Der britische Demoscener <strong>Nic Alderton alias Count Zero</strong> kam über Electronic Images zu Psygnosis und vertonte auf dem Atari ST unter anderem <em>The Killing Game Show</em> und <strong>Awesome</strong>. Sein eigener 68000-Sounddriver und seine direkt in Hexdaten geschriebenen Noten prägen den kühlen, treibenden Score.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 6.063 Frames (121,26 s)</strong>. Eingebettet als <code>Awesome Ingame Music 2</code>; ausgewählt wurde die Archivdatei <code>Awesome 6.ym</code>. Die Wiedergabe nutzt ausschließlich die aufgezeichneten YM2149-Register.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "games/no-second-prize.ym": museum(
        'BIG ALEC / MATTHIAS STEINWACHS — NO SECOND PRIZE (1992)',
        `Thalions spätes 3D-Motorradrennen <strong>No Second Prize</strong> kombinierte Maussteuerung mit schneller Polygon-Grafik. Die Kompositionen stammen von <strong>Matthias Steinwachs</strong>; für die ST-Adaption engagierte das Team den jungen <strong>Gunnar Gaubatz (Big Alec)</strong>, der bereits mit <em>Punish Your Machine</em> in der Demoscene aufgefallen war.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 6.754 Frames (135,08 s)</strong>. Eingebettet als <code>No Second Prize Intro Music</code>. Die Aufnahme bewahrt Big Alecs ST-Umsetzung als reinen YM2149-Registerstrom und macht Originalkomposition und Arrangement kenntlich.`,
        atarilegend('no-second-prize', 'No Second Prize'),
        wiki('No_Second_Prize_(video_game)', 'No Second Prize'),
        ATARI_SOURCES
    ),

    // =========================================================================
    // WAVE 2 — DEMOSCENE
    // =========================================================================
    "demoscene/big-demo/ace-2-digital.ym": museum(
        'MAD MAX (TEX) / ROB HUBBARD — THE B.I.G. DEMO / ACE II DIGITAL (1988)',
        `The Exceptions veröffentlichten die <strong>B.I.G. Demo</strong> im Januar 1988 mit einer außergewöhnlich großen Musiksammlung. Im <em>Digital Department</em> übertrug <strong>Jochen Hippel (Mad Max)</strong> Rob Hubbards <em>Ace II</em> mit mehrstimmigen Software-Samples auf den Standard-ST – ein wichtiger früher Gegenpol zu den üblichen Rechteck-Arrangements.`,
        `<strong>YM-Archiv: YMT2 · 50 Hz · 24.000 Frames (480 s) · 3 Stimmen · 7 Samples</strong>. YMT2 ist kein 16-Register-Dump: Jede Stimme speichert Sampleindex, Lautstärke/Loopflag und Frequenz. Der Player rekonstruiert die unsigned 8-Bit-Samplebank, Frequenzverschiebung, lineare Interpolation und endrelative Looplängen direkt aus dem Container.`,
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/sowatt/techtron.ym": museum(
        'AN COOL / THE CAREBEARS — SOWATT / TECHTRON (1989)',
        `Die schwedischen <strong>CareBears</strong> zeigten <strong>SoWatt</strong> 1989 auf ihrer Carebears Convention. <strong>Anders Nilsson (AN Cool)</strong>, später durch den TCB Tracker auch für ST-Samplemusik wichtig, steuerte Code und Musik bei. Die ausgewählte Archivdatei ist <code>AN Cool/ancool2.ym</code>.`,
        `<strong>YM-Archiv: YM2! · implizit 2 MHz / 50 Hz · 8.450 Frames (169 s)</strong>. Der Legacy-Replay schreibt bei einem Hüllkurven-Trigger <code>R12=0</code> und <code>R13=10</code>. Die Datei nutzt nach vollständigem Scan keine externe Mad-Max-Digidrumbank; deshalb bleibt die Wiedergabe vollständig aus dem gelieferten Datenstrom möglich.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/decade-demo/reset.ym": museum(
        'COUNT ZERO / ELECTRONIC IMAGES — DECADE DEMO / RESET (1991)',
        `Die 1991er <strong>Decade Demo</strong> von Electronic Images / The Inner Circle enthält mit <em>Reset</em> eines der persönlich besonders geschätzten Stücke von <strong>Count Zero (Nic Alderton)</strong>. Sein britischer Gegenentwurf zur deutschen Hippel-Schule entstand mit eigenem Assembler-Synthesizer und manuell notierten Hexdaten.`,
        `<strong>YM-Archiv: YM3! · implizit 2 MHz / 50 Hz · 8.450 Frames (169 s)</strong>. Der Container <code>Decade Reset</code> enthält keine Namens- oder Samplemetadaten. Die Wiedergabe verwendet die 14 interleaveten Register-Ebenen unverändert.`,
        demozoo(8040, 'Decade Demo'),
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/cream/ace-2.ym": museum(
        'TAO / CREAM / ROB HUBBARD — SONGS THAT MAKE YOU GO HMM 1 / ACE II (1991)',
        `<strong>Frank Seemann (Tao / Cream)</strong> übertrug für seine Musicdisk <strong>Songs That Make You Go Hmm 1</strong> Rob Hubbards <em>Ace II</em> auf den Atari ST. Im direkten Vergleich mit Mad Max’ YMT2-Fassung von 1988 zeigt die Auswahl, wie unterschiedlich ST-Musiker dieselbe C64-Vorlage angehen konnten.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 17.763 Frames (355,26 s)</strong>. Der Dump enthält zwar Bitmuster in den YM5-Effektfeldern, aber keine gültige MFP-Frequenz aus Predivisor und Timer-Count. Er wird deshalb als Registerstück ausgewiesen, nicht als nachgewiesener aktiver SID- oder Sync-Buzzer-Stresstest.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/phaleon/intro.ym": museum(
        'LAP / NEXT — PHALEON GIGADEMO / INTRO (1992)',
        `Die französische Gruppe <strong>NeXT</strong> veröffentlichte die mehrere Disketten umfassende <strong>Phaleon GigaDemo</strong> 1992. <strong>Lap (Emmanuel Lary)</strong> steuerte das Eröffnungsthema bei; der Dateiname und die eingebetteten Metadaten identifizieren die Aufnahme eindeutig als <code>Phaleon Intro</code>.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 5.118 Frames (102,36 s)</strong>. Die Aufnahme konzentriert sich auf den aufgezeichneten YM2149-Registerstrom ohne eingebettete Digidrums und ohne unbelegte Effektbehauptungen.`,
        wiki('Atari_ST', 'Atari ST'),
        ATARI_SOURCES
    ),
    "demoscene/overlanders/a-sixties-slow.ym": museum(
        'JESS / THE OVERLANDERS — A SIXTIES SLOW (1992/93)',
        `<strong>Jean-Sébastien Gérard (Jess)</strong> prägte mit The Overlanders die französische YM2149-Szene. <em>A Sixties Slow</em> zeigt seine melodische, entspannte Seite und ist zugleich ein technisch besonders wertvoller Beleg für timergetriebene SID-Voice-Erzeugung auf dem Atari ST.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 12.544 Frames (250,88 s)</strong>. In 11.648 Frames ist ein SID-Voice-Code auf Stimme C gesetzt; Predivisor und Count erzeugen 13 reale MFP-Frequenzen. Der Player trennt diese Befehle von den Originalregistern und moduliert die Kanallautstärke auf dem MFP-Zeitraster.`,
        ST_SOUND,
        ATARI_SOURCES
    ),
    "demoscene/checkpoint/sure-trip-1.ym": museum(
        '505 (NILS FESKE) / CHECKPOINT — SURE TRIP 1',
        `<strong>Nils Feske (505)</strong> gehörte zu Checkpoint und später zum Umfeld der YM Rockerz, die den Atari-YM-Klang weit über die kommerzielle ST-Ära hinaus pflegten. Konkret ausgewählt wurde die Archivdatei <code>505 (Nils Feske)/Sure Trip 1.ym</code>; der eingebettete Titel lautet <code>Sure Trip 1</code>.`,
        `<strong>YM-Archiv: YM5! · 2 MHz · 50 Hz · 9.024 Frames (180,48 s)</strong>. Ein vollständiger Scan findet keine gültigen YM5-SID- oder Digidrum-Kommandos. Der Track dokumentiert daher 505s Register- und Hüllkurvenarbeit, nicht einen erfundenen YM6-Timer-Stresstest.`,
        ST_SOUND,
        ATARI_SOURCES
    ),

    // =========================================================================
    // NATIVE SNDH-KURATIERUNG — GAMES
    // =========================================================================
    "games/jupiter-probe.sndh": museum(
        'ROB HUBBARD — JUPITER PROBE (1987)',
        `<strong>Jupiter Probe</strong> gehört zu Rob Hubbards frühen Atari-ST-Arbeiten für Microdeal. Während <em>Goldrunner</em> Hubbards C64-Stück aus <em>Human Race</em> weiterverwendete, war <strong>Jupiter Probe ein eigens für den ST geschriebenes Original</strong>. Das Stück zeigt seine rhythmische Bass- und Lead-Arbeit in einer deutlich anderen Klangumgebung als beim SID.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · 5.633 Frames</strong>. Die Datei enthält den originalen 68000-Replay statt eines aufgezeichneten Registerstroms. Er läuft auf einem kleinen ST aus 68000, MFP und Speicher und spielt auf demselben YM2149 wie die übrigen Atari-Titel.`,
        ROB_TARI,
        sndh(1506, 'Jupiter Probe'),
        ATARI_SOURCES
    ),
    "games/captain-blood.sndh": museum(
        'JEAN-MICHEL JARRE — DIE ARCHE DES CAPTAIN BLOOD / ETHNICOLOR (1988)',
        `ERE Informatiques und Exxos’ ungewöhnliches Science-Fiction-Abenteuer erschien zuerst auf dem Atari ST und trug in Deutschland den Titel <strong>Die Arche des Captain Blood</strong>. Seine Titelmusik ist eine reduzierte Fassung von <strong>Jean-Michel Jarres „Ethnicolor“</strong> vom Album <em>Zoolook</em> (1984), die Philippe Ulrich für das Spiel adaptierte.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · Dauer unbekannt</strong>. Grazeys Archivkonversion enthält den originalen 68000-Replay. Obwohl der Header <code>FLAG~ey</code> mit STE-Markierung trägt, greift dieser Treiber nachweislich nur auf YM2149 und MFP zu; die Ausnahme gilt ausschließlich für die unveränderte, geprüfte Archivdatei und nicht pauschal für andere STE-Titel.`,
        wiki('Captain_Blood_(1988_video_game)', 'Captain Blood'),
        wiki('Zoolook', 'Zoolook'),
        sndh(6102, 'Captain Blood'),
        ATARI_SOURCES
    ),
    "games/killing-game-show.sndh": museum(
        'COUNT ZERO / RAY NORRISH — THE KILLING GAME SHOW (1990/91)',
        `Für Psygnosis’ <strong>The Killing Game Show</strong> übertrug <strong>Nic Alderton alias Count Zero</strong> das musikalische Material von Ray Norrish auf den Atari ST. In einem RockABIT-Interview beschreibt Alderton seinen ungewöhnlichen Arbeitsweg: erst einen eigenen YM-Synthesizer programmieren, dann jede Note als Hexdaten in den Quelltext schreiben – einen Tracker baute er nie. Die ST-Veröffentlichung wird je nach Quelle mit 1990 oder 1991 datiert; die SNDH trägt <code>YEAR=1991</code>.`,
        `<strong>Native SNDH · 24 Subtunes · TC50 · reine YM2149-Ausgabe</strong>. Die Datei bündelt kurze Jingles und längere Musikstücke in einem einzigen 68000-Treiber. Alle 24 Subtunes wurden einzeln mit Init, 200 Play-Aufrufen und Exit geprüft.`,
        COUNT_ZERO_INTERVIEW,
        atarilegend('the-killing-game-show', 'The Killing Game Show'),
        sndh(774, 'Killing Game Show'),
        ATARI_SOURCES
    ),
    "games/a-prehistoric-tale.sndh": museum(
        'JOCHEN HIPPEL (MAD MAX) — A PREHISTORIC TALE / SID-SUITE',
        `The Lost Boys und Thalion veröffentlichten <strong>A Prehistoric Tale</strong> 1990 für Atari ST und Amiga; <strong>Jochen Hippel (Mad Max)</strong> schrieb die Musik. Die hier ausgewählte Archivdatei ist ausdrücklich die spätere <strong>SID-Fassung</strong>, nicht die normale Rip-Variante. Ihr <code>YEAR=2017</code> bezieht sich auf diese Archivfassung und nicht auf das Entstehungsjahr des Spiels.`,
        `<strong>Native SNDH · 14 Subtunes · TC50 · deklarierte MFP-Timer A/B/D</strong>. Die Suite enthält 14 statt der im ursprünglichen Plan angenommenen 15 Subtunes. Die Zusatzinterrupts werden zusammen mit dem Hauptaufruf im begrenzten 68000-Replay ausgeführt; STE-DMA wird nicht benötigt.`,
        wiki('A_Prehistoric_Tale', 'A Prehistoric Tale'),
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        sndh(5180, 'A Prehistoric Tale – SID'),
        ATARI_SOURCES
    ),
    "games/seven-gates-of-jambala.sndh": museum(
        'JOCHEN HIPPEL (MAD MAX) — THE SEVEN GATES OF JAMBALA / SID (1989/2017)',
        `Thalion veröffentlichte <strong>The Seven Gates of Jambala</strong> 1989; die Musik stammt von <strong>Jochen Hippel (Mad Max)</strong>. Ausgewählt ist hier ausdrücklich die spätere <strong>SID-Konversion aus dem Jahr 2017</strong>. Der Header <code>Seven Gate of Jambala - Sid</code> bleibt unverändert. Diese Fassung besitzt zwölf Subtunes und ist nicht mit der separaten 15-teiligen Original-Rip-Datei gleichzusetzen.`,
        `<strong>Native SNDH · 12 Subtunes · TC50 · deklarierte MFP-Timer A/B/D</strong>. Die zwölf Subtunes bestanden jeweils Init, 200 Play-Aufrufe, Exit und zwei deterministische, nicht stille PCM-Renders. Die Originaldatei wird wegen ihres nicht konformen FLAG-Headers nicht durch eine Parser-Ausnahme erzwungen.`,
        wiki('The_Seven_Gates_of_Jambala', 'The Seven Gates of Jambala'),
        exotica('Jochen_Hippel', 'Jochen Hippel'),
        sndh(5179, 'Seven Gate of Jambala – SID'),
        ATARI_SOURCES
    ),
    "games/frontier-elite-2.sndh": museum(
        'DAVE LOWE (UNCLE ART) — FRONTIER: ELITE II (1993)',
        `David Brabens <strong>Frontier: Elite II</strong> erschien 1993 auch für den Atari ST. <strong>Dave Lowe</strong>, bereits durch <em>Starglider</em>, <em>Carrier Command</em> und zahlreiche ST-Adaptionen bekannt, komponierte die Musik. Die archivierte SNDH trägt <code>YEAR=1994</code>; das Museum unterscheidet diesen Dateiwert vom Erscheinungsjahr des Spiels.`,
        `<strong>Native SNDH · 4 Subtunes · TC50 · reine YM2149-Ausgabe</strong>. Die vier Subtunes bleiben als gemeinsame Suite mit einem Originaltreiber erhalten. Die Wiedergabe verwendet den begrenzten 68000-/MFP-Pfad und keine Ersatzaufzeichnung.`,
        wiki('Frontier:_Elite_II', 'Frontier: Elite II'),
        wiki('David_Lowe_(video_game_composer)', 'Dave Lowe'),
        sndh(1881, 'Elite 2 – Frontier'),
        ATARI_SOURCES
    ),

    // =========================================================================
    // NATIVE SNDH-KURATIERUNG — DEMOSCENE
    // =========================================================================
    "demoscene/cuddly-demos/reset.sndh": museum(
        'MAD MAX — CUDDLY DEMOS / RESET (1989)',
        `Für den Reset-Screen der 1989er <strong>Cuddly Demos</strong> adaptierte <strong>Jochen Hippel (Mad Max)</strong> Robbie Buchanans <em>The Chosen One</em>. Die kompakte Musikdatei zeigt den frühen Thalion-/Lost-Boys-Kontext in seiner reinsten Form: ein eigenständiger 68000-Replay, ein einzelner auswählbarer Subtune und keine zusätzliche Hardware jenseits des YM2149.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · reine YM2149-Ausgabe</strong>. Gewählt wurde die normale Datei <code>Mad_Max/Demos/Cuddly_Demos/Reset.sndh</code> (ID 2125), nicht die separat archivierte SID-Fassung. Init, 200 Play-Aufrufe, Exit und beide deterministischen PCM-Renders bestanden ohne stille Ausgabe.`,
        sndh(2125, 'Cuddly Demos – Reset'),
        ATARI_SOURCES
    ),
    "demoscene/ooh-crikey/outer-mongolia.sndh": museum(
        'MAD MAX / THE LOST BOYS — OUTER MONGOLIA (1991)',
        `<strong>Ooh Crikey Wot a Scorcher</strong> war das 1991er Megademo von The Lost Boys mit Musik von <strong>Jochen Hippel (Mad Max)</strong>. Der lange Titel <em>There Aren’t Any Sheep in Outer Mongolia</em> wurde ebenso zum Szene-Ohrwurm wie sein treibendes Zusammenspiel aus Bass, Akkorden und Perkussion. Das SNDH-Archiv führt die Datei als <em>There Are No Sheep In Outer Mongolia</em>.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · 10.656 Frames</strong>. Ausgewählt ist die ursprüngliche YM2149-Fassung aus <code>Mad_Max/Demos/Ooh_Crikey</code>, nicht die separate spätere SID-Konvertierung. Der originale 68000-Replay erzeugt die Registeränderungen zur Laufzeit.`,
        demozoo(63521, 'Ooh Crikey Wot a Scorcher'),
        sndh(2153, 'There Are No Sheep'),
        ATARI_SOURCES
    ),
    "demoscene/overlanders/singing-green-frog.sndh": museum(
        'JESS / THE OVERLANDERS — THE SINGING GREEN FROG (1993)',
        `<strong>Jean-Sébastien Gérard alias Jess</strong> prägte mit The Overlanders die französische YM2149-Szene. Demozoo datiert das Einzelstück <strong>The Singing Green Frog</strong> auf den 29. September 1993. Eine konkrete Verwendung in <em>Froggies Over the Fence</em> ist für diese Datei nicht ausreichend belegt und wird deshalb nicht behauptet.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · 13.433 Frames</strong>. Der Header enthält abweichend davon <code>YEAR=1991</code>; für die historische Einordnung wird das dokumentierte Veröffentlichungsdatum verwendet. Diese reine YM-Datei deklariert keine Zusatztimer und keine STE-DMA.`,
        demozooMusic(104691, 'The Singing Green Frog'),
        sndh(1687, 'The Singing Green Frog'),
        ATARI_SOURCES
    ),
    "demoscene/cream/150-mph-sid.sndh": museum(
        'TAO / CREAM — 150 MPH / STMYGM2 (1996)',
        `<strong>Frank Seemann alias Tao</strong> gehörte mit Cream zu den wichtigen Stimmen der späteren Atari-ST-Chipmusik. <strong>150 MPH</strong> erschien 1996 im Umfeld von <em>Songs That Make U Go Mmh2</em>. Bewusst ausgewählt ist die eigenständig archivierte <strong>STMYGM2-Version</strong> – weder die Fassung aus <em>Steps</em> noch die spätere, wesentlich größere Magic-Synth-3.0-Datei.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · deklarierter MFP-Timer A</strong>. Der 50-Hz-Haupttreiber und der zusätzliche Timer-Interrupt erzeugen die SID-artige Lautstärkebearbeitung direkt auf dem YM2149. Die exakt übernommene Datei ist SNDH ID 4114; STE-DMA bleibt unbeteiligt.`,
        sndh(4114, '150 MPH – STMYGM2'),
        ATARI_SOURCES
    ),
    "demoscene/ym-rockerz/spacedisko.sndh": museum(
        '505 & XYCE — SPACEDISKO (OUTLINE 2015)',
        `<strong>Spacedisko</strong> von <strong>505 und xyce</strong> gewann am 15. Mai 2015 die Oldskool-Music-Competition der Outline in den Niederlanden. Der eingebettete Autor <code>xyce &amp; 505</code> und der Konverter <code>Music-Mon V2.5e</code> identifizieren die ausgewählte 505-Archivdatei eindeutig. Disco-Groove und melodiöse Chip-Arbeit treffen hier auf einen deutlich schnelleren Replay als im klassischen 50-Hz-Betrieb.`,
        `<strong>Native SNDH · 1 Subtune · TC200 · deklarierte MFP-Timer A/B/D</strong>. Das geerbte <code>YEAR=1991</code> ist kein plausibler Beleg für die Produktion und wird ausdrücklich nicht als Veröffentlichungsjahr verwendet. Maßgeblich sind die belegte Party-Veröffentlichung 2015 und der tatsächlich geprüfte 200-Hz-Replay.`,
        demozooMusic(138082, 'Spacedisko'),
        sndh(4755, 'Spacedisko'),
        ATARI_SOURCES
    ),
    "demoscene/ultrasyd/bouncing-banana.sndh": museum(
        'ULTRASYD — BOUNCING BANANA (2009)',
        `<strong>UltraSyd</strong> gehört zu den Komponisten, die den Atari-YM2149 auch lange nach der kommerziellen ST-Ära als eigenes Instrument weiternutzten. Die ausgewählte Arbeit stammt aus dem Jahr 2009 und trägt intern den Titel <strong>Bouncing Banana</strong>. Der Archivdateiname lautet dagegen <code>Bouncing_Bananas.sndh</code>; Museum und Playlist folgen dem eingebetteten Singular, ohne die Originaldatei umzubenennen oder ihren Inhalt zu verändern.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · deklarierte MFP-Timer A/B/D · maxYMiser-Konverter</strong>. Die aktuelle unkomprimierte Archivdatei ist 34.000 Bytes groß. Der 50-Hz-Hauptaufruf und die drei Zusatzinterrupts bestanden den begrenzten Replay-Lauf; zwei unabhängige PCM-Renders waren deterministisch, finit und nicht still.`,
        sndh(3392, 'Bouncing Banana'),
        ATARI_SOURCES
    ),
    "demoscene/stniccc-2015/flash-of-the-rom.sndh": museum(
        'GWEM — FLASH OF THE ROM (STNICCC 2015)',
        `<strong>Gareth Morris alias gwEm</strong>, Entwickler von maxYMiser, gewann mit <strong>Flash of the ROM</strong> den YM2149-Wettbewerb der STNICCC 2015. Die offizielle Ergebnisliste nennt The Mind, Mad Max und Rob Hubbard als Jury sowie Tomchis <em>Chom</em> auf Platz zwei. Der Titel verbindet dichte Akkorde und präzise Bassarbeit mit einem technisch anspruchsvollen Replay.`,
        `<strong>Native SNDH · 1 Subtune · TC59 · deklarierte MFP-Timer A/B/D</strong>. Der Hauptaufruf läuft mit 59 statt 50 Hz. Der Treiber installiert und erzeugt Interruptcode zur Laufzeit; der Player validiert diese Handler vor ihrem Einsprung im begrenzten SNDH-RAM. <code>FRMS=8430</code> bleibt unverändert.`,
        demozooMusic(151580, 'Flash of the ROM'),
        sndh(4877, 'Flash of the ROM'),
        ATARI_SOURCES
    ),
    "demoscene/effect/zoomed.sndh": museum(
        'XRWWR / EFFECT — ZOOMED! (SILLY VENTURE 2K19)',
        `<strong>Xrwwr</strong> steuerte mit <strong>Zoomed!</strong> die Musik zu Effects 96K-Intro <em>Do Old School Intros Possess Artistic Credibility</em> bei. Die Produktion erschien am 7. Dezember 2019 und gewann die Atari-ST/STE-96K-Intro-Competition der Silly Venture 2k19. Die Musikdatei bewahrt den Soundtrack als eigenständigen nativen Replay.`,
        `<strong>Native SNDH · 1 Subtune · TC200 · Music-Mon V2.5e</strong>. Der 68000-Replay wird 200-mal pro Sekunde aufgerufen; diese Datei deklariert keine zusätzlichen MFP-Kanäle. Die schnelle Hauptrate wird im selben begrenzten Ausführungsmodell wie VBL- und 50-Hz-Titel verarbeitet.`,
        demozoo(271656, 'Do Old School Intros Possess Artistic Credibility'),
        sndh(5431, 'Zoomed!'),
        ATARI_SOURCES
    ),

    // =========================================================================
    // WAVE 3 — DEMOSCENE / LEGACY-SNDH
    // =========================================================================
    "demoscene/xia-gritty.sndh": museum(
        'EXCELLENCE IN ART — GRITTY (1992)',
        `<strong>Excellence in Art</strong> (XiA), das ist der Schwede <strong>Per Almered</strong>: Coder, Grafiker und Musiker in einer Person. <em>Gritty</em> stammt von 1992, als der ST seine zweite Jugend in der Demoscene erlebte.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · 14.602 Bytes entpackt</strong>. Die Quelle war ein 3.535-Byte-ICE!-2.4-Archiv. Der originale 68000-Replay nutzt kein STE-DMA; diese frühe Datei besitzt weder <code>HDNS</code> noch eine Längentabelle. <!-- PRÜFEN: laut Videobeschreibung mit dem Synth „Megatizer“ für Chip-Musix-Menu #1 entstanden -->`,
        sndh(1181, 'Gritty'),
        demozooMusic(113698, 'Gritty'),
        ATARI_SOURCES
    ),
    "demoscene/dma-sc-ucm-16-intro.sndh": museum(
        'DMA-SC — UCM 16 INTRO (1999)',
        `<strong>Mathieu Stempell</strong> alias <strong>Dma-Sc</strong> (Sector One, Frankreich) hält den YM2149 weit über die Spielezeit hinaus am Leben. Dieses Stück schrieb er für das Intro von <em>Undercover Magascene #16</em> der Dead Hackers Society.`,
        `<strong>Native SNDH · 1 Subtune · TC50 · 45.098 Bytes</strong>. Der originale 68000-Replay nutzt kein STE-DMA. Auch diese Legacy-Datei kommt ohne <code>HDNS</code> und Längentabelle aus; der hörbare Einstieg folgt erst nach etwa 23 Sekunden.`,
        demozooMusic(66768, 'UCM 16 Intro'),
        { label: 'Demozoo: Dma-Sc', url: 'https://demozoo.org/sceners/2568/' },
        ATARI_SOURCES
    )
};