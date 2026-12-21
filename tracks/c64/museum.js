// === tracks/c64/museum.js ===
// Kuratierte Museumstexte für die C64-Playlist von Chiptunes Fantasy.
// Fokus: SID-Hardwaretricks, Player-Technik, Komponisten-Anekdoten & Demoscene-History.

const HVSC_SOURCE = {
    label: 'HVSC #85',
    url: 'https://www.hvsc.c64.org/downloads'
};

function renderMuseum(title, history, replay, sources) {
    const links = sources
        .map(source => `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.label}</a>`)
        .join(' · ');
    return `
        <h3>[ MUSEUM: ${title} ]</h3>
        <p><strong>Historie:</strong> ${history}</p>
        <p><strong>SID &amp; Replay:</strong> ${replay}</p>
        <p class="museum-sources"><strong>Quellen:</strong> ${links}</p>
    `;
}

function museum(title, history, replay, ...sources) {
    return renderMuseum(title, history, replay, [HVSC_SOURCE, ...sources]);
}

function museumCustom(title, history, replay, ...sources) {
    return renderMuseum(title, history, replay, sources);
}

const deepsid = hvscPath => ({
    label: 'DeepSID',
    url: `https://deepsid.chordian.net/?file=${hvscPath}`
});
const csdb = (id, label) => ({ label: `CSDb: ${label}`, url: `https://csdb.dk/release/?id=${id}` });
const csdbSid = (id, label) => ({ label: `CSDb SID: ${label}`, url: `https://csdb.dk/sid/?id=${id}` });
const demozoo = (id, label) => ({ label: `Demozoo: ${label}`, url: `https://demozoo.org/productions/${id}/` });

export const c64MuseumMetadata = {
    // =========================================================================
    // GAMES: 1984–1986 (Die frühen SID-Pioniere)
    // =========================================================================
    "games/lazy-jones.sid": museum(
        'DAVID WHITTAKER — LAZY JONES (1984)',
        `Bevor <strong>David Whittaker</strong> hauptberuflich Spielmusik schrieb, spielte er in der New-Romantic-Band <em>Beu Leisure</em>. Für Terminal Software entwickelte er <strong>Lazy Jones</strong> im Alleingang – inklusive aller 14 enthaltenen Minispiele, die er zuerst komplett in BASIC prototypisierte und dann Zeile für Zeile in 6502-Maschinensprache übersetzte. Der Soundtrack zitiert fröhlich quer durch die frühen 80er (u. a. Nenas <em>99 Luftballons</em>, Visages <em>Fade to Grey</em>, Blancmange und die Tonfolge aus <em>Unheimliche Begegnung der dritten Art</em>). Weltberühmt wurde Subsong 21 (<em>Star Dust</em>): 1999 baute das Techno-Projekt Zombie Nation daraus den Stadion-Hit <em>Kernkraft 400</em> – und musste sich mit Whittaker später außergerichtlich finanziell einigen.`,
        `<strong>PSID v2 · 21 Subsongs (Start 1)</strong>. 1984 gab es noch kaum komfortable C64-Musikeditoren: Whittaker hackte seine Musikdaten direkt über einen Maschinensprache-Monitor bzw. Assembler in den Speicher. Jeder der 21 Subsongs versorgt einen anderen Raum oder ein Minispiel des Hotel-Settings – roher, ungeschliffener <strong>MOS-6581</strong>-Sound der allerersten Stunde.`,
        deepsid('/MUSICIANS/W/Whittaker_David/Lazy_Jones.sid')
    ),
    "games/commando.sid": museum(
        'ROB HUBBARD — COMMANDO (1985)',
        `Der Urknall der modernen C64-Musik: <strong>Rob Hubbard</strong>, eigentlich gelernter Studiomusiker, bekam von Elite Systems 1985 einen Arcade-Automaten von <em>Commando</em> ins Büro gestellt – und legte eine einzige legendäre Nachtschicht hin. Statt Tamayo Kawamotos knappe Arcade-Schleife brav nachzuklimpern, komponierte er ein fast siebenminütiges Synth-Epos, das die Automatenvorlage in Grund und Boden spielte. Damit bewies Hubbard der Spielebranche, dass der C64 kein piepsendes Spielzeug war, sondern ein vollwertiges elektronisches Instrument.`,
        `<strong>PSID v2 · 19 Subsongs (Start 1)</strong>. Technisch ist <em>Commando</em> ein Lehrstück im <strong>Channel-Multiplexing</strong>: Weil der SID nur drei Stimmen hat, quetscht Hubbard Kick-Drums, treibende Bassline und 1-Frame-Noise-Snares abwechselnd auf einen einzigen Kanal, während Stimme 2 rasende Dreiklang-Arpeggios abfeuert und Stimme 3 die schneidende Lead-Melodie trägt – perfekt zugeschnitten auf den frühen <strong>MOS 6581</strong>.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Commando.sid'),
        { label: 'C64 Audio: Rob Hubbard 1985', url: 'https://c64audio.com/blogs/rob-hubbard-master-of-magic/rob-hubbard-1985-on-the-run' }
    ),
    "games/monty-on-the-run.sid": museum(
        'ROB HUBBARD — MONTY ON THE RUN (1985)',
        `Gremlin Graphics suchte für den Flucht-Platformer rund um Maulwurf Monty Mole einen gehetzten, atemlosen Soundtrack. <strong>Rob Hubbard</strong> nahm sich Charles Williams’ <em>The Devil’s Gallop</em> – die Titelmelodie der alten britischen Detektiv-Radioserie <em>Dick Barton</em> – als Sprungbrett und verwandelte sie in eine knapp sechsminütige Adrenalin-Achterbahn. Noch Jahrzehnte später gehört das Stück zu den meistgecoverten Chiptunes überhaupt, vom Symphonieorchester bis zur Metal-Band.`,
        `<strong>PSID v2 · 19 Subsongs (Start 1)</strong>. Der berühmte, dramatisch anschwellende Mittelteil diente Hubbard ganz pragmatisch als Prüfstand: Er hatte für das Projekt gerade eine brandneue <strong>Pitch-Bend-Routine</strong> in seinen 6502-Player programmiert und wollte testen, wie weit man stufenlose Tonhöhen-Slides auf dem <strong>6581</strong> treiben kann. Dazu gesellen sich eine Alternativfassung und knackige Event-Jingles.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Monty_on_the_Run.sid'),
        { label: 'C64 Audio: Rob Hubbard 1985', url: 'https://c64audio.com/blogs/rob-hubbard-master-of-magic/rob-hubbard-1985-on-the-run' }
    ),
    "games/crazy-comets.sid": museum(
        'ROB HUBBARD — CRAZY COMETS (1985)',
        `Martechs Weltraum-Shooter <strong>Crazy Comets</strong> wurde nicht wegen des Gameplays unsterblich, sondern wegen seines Soundtracks: <strong>Rob Hubbard</strong> lieferte eine knackige Space-Funk-Nummer, die sich so tief ins kollektive Gedächtnis brannte, dass er selbst sie später sogar dem bekannteren Nachfolger <em>Mega Apocalypse</em> vorzog. Ohne Sprachsamples, ohne Effekthascherei – pure Melodie und Rhythmus auf dem nackten Chip.`,
        `<strong>PSID v2 · 17 Subsongs (Start 1)</strong>. Ein Paradebeispiel für Hubbards frühes „Channel-Packing“: Auf den Zählzeiten 1 und 3 sitzen Bassnoten und Kick auf demselben Kanal, auf 2 und 4 schaltet die Routine blitzschnell auf kurzes weißes Rauschen (Noise) als Snare um – so bleibt dem SID trotz Schlagzeug volle Luft für Arpeggios und Melodie (Hauptstück 4:36 min, gefolgt von 16 Jingles/SFX).`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Crazy_Comets.sid'),
        { label: 'C64 Audio: Rob Hubbard 1985', url: 'https://c64audio.com/blogs/rob-hubbard-master-of-magic/rob-hubbard-1985-on-the-run' }
    ),
    "games/ocean-loader-1.sid": museum(
        'MARTIN GALWAY — OCEAN LOADER 1 (1985)',
        `Wer in den 80ern ein C64-Spiel von Datasette lud, starrte fünf bis zehn Minuten auf flackernde Ladebalken. Ocean machte aus der Not eine Tugend und zeigte während des Ladevorgangs ein Vollbild samt Musik – den legendären <strong>Ocean Loader</strong> (früh betreut von Techniker Bill Barna, ab 1987 abgelöst durch Paul Hughes’ <em>Freeload</em>). Nach einem ersten Vorläufer bei <em>Daley Thompson’s Decathlon</em> (1984) ging Version 1 erstmals 1985 mit Konamis <strong>Hyper Sports</strong> in Serie. <strong>Martin Galway</strong> schuf damit einen der meistgehörten Tracks der C64-Ära. Kurioses Detail bei <strong>2:03</strong>: Galway baute absichtlich eine 4-Takt-Lücke auf einer Spur ein – so viele Fans hielten das für einen Kassetten-Bug, dass er die Nummer kurz darauf neu abmischte.`,
        `<strong>PSID v2 · 1 Subsong</strong>. Weil die reguläre C64-Kernal-Bandroutine beim Laden alle Interrupts abwürgt, musste der Custom-Loader eigene Raster-/CIA-Interrupts offenhalten, damit Datenstrom und Galways schlanke 6502-Routine gleichzeitig stabil im Speicher liefen. Aus dieser Ur-Fassung entwickelte Galway direkt seinen noch berühmteren Remix <em>Ocean Loader 2</em>.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Ocean_Loader_1.sid')
    ),
    "games/ocean-loader-2.sid": museum(
        'MARTIN GALWAY — OCEAN LOADER 2 (1985)',
        `Eigentlich wollte <strong>Martin Galway</strong> für jedes Ocean-Spiel eine eigene Lademusik schreiben – doch bei der schieren Release-Flut in Manchester ging ihm schlicht die Zeit aus. Also schraubte er Ende 1985 (erstmals gehört auf <em>Comic Bakery</em>) aus seiner <em>Ocean-Loader-1</em>-Melodie eine etwas ruhigere, tiefere Überarbeitung – und entfernte dabei auch die rätselhafte 4-Takt-Pause aus dem Original. Bis Mitte 1987 begleitete <strong>Ocean Loader 2</strong> fast jede Ocean- und Imagine-Kassette.`,
        `<strong>PSID v2 · 1 Subsong · Länge 4:13</strong>. Galways frühe „1st-Generation“-Bytecode-Routine nutzt subtile Pulsweitenmodulation und weich gestaffelte Hüllkurven, um aus drei Stimmen maximale Wärme zu holen. Wie fast alle seiner 1985er/86er Stücke entfaltet der Track seine volle Gänsehaut auf einem originalen <strong>MOS 6581</strong>.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Ocean_Loader_2.sid')
    ),
    "games/sanxion.sid": museum(
        'ROB HUBBARD — SANXION (1986)',
        `Als der junge Finne Stavros Fasoulas 1986 das erste Spiel des neuen Kultlabels <strong>Thalamus</strong> ablieferte, sorgte nicht nur das zweigeteilte Radar-Scrolling für offene Münder: Beim Laden griff John Twiddys neues Schnellladesystem <em>Cyberload</em> (mit der berüchtigten versteckten Botschaft <em>„hackers screw off and die“</em> im Speicher) – untermalt von <strong>Thalamusik</strong>, laut zahllosen Fans <strong>Rob Hubbards</strong> beste Lademusik aller Zeiten. Inspiriert von Jean-Michel Jarres <em>Zoolook</em> schraubte Hubbard fünf Minuten reinen Synth-Wahnsinn zusammen; im Spielmenü selbst adaptiert Subsong 2 Prokofjews <em>Tanz der Ritter</em>.`,
        `<strong>PSID v2 · 2 Subsongs (Start 1)</strong>. Während <em>Thalamusik</em> (5:34) mit pulsierenden Sequenzen hypnotisiert, dreht Subsong 2 (3:06) technisch voll auf: Hubbard kombiniert hier <strong>Hard Sync</strong>, bissige Filter-Sweeps und Pulsweitenmodulation (PWM), sodass der <strong>6581</strong> fast wie ein ausgewachsener Analog-Synthesizer klingt.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Sanxion.sid')
    ),
    "games/lightforce.sid": museum(
        'ROB HUBBARD — LIGHTFORCE (1986)',
        `Faster Than Light schickte 1986 den Vertikal-Shooter <strong>Lightforce</strong> ins Rennen, und natürlich saß <strong>Rob Hubbard</strong> am SID. Spannender Kontrast zur Fan-Liebe: Während <em>Lightforce</em> bis heute zu den beliebtesten Remix-Vorlagen der Szene gehört, ging Hubbard später selbstkritisch mit dem Stück ins Gericht – den treibenden Rhythmus fand er stark, den Rest eher mittelmäßig. Für C64-Fans bleibt die über siebenminütige Weltraum-Odyssee dennoch ein Pflichtkapitel.`,
        `<strong>PSID v2 · 1 Subsong · Länge 7:13,481</strong>. Ein gewaltiges Monolith-File: Komplette 6510-Replay-Routine und Sequenzdaten stecken zusammen in einem über sieben Minuten laufenden Arrangement, das stark von straffen Bass-Grooves und scharfen Sync-/Filterwechseln lebt.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Lightforce.sid')
    ),
    "games/comic-bakery.sid": museum(
        'MARTIN GALWAY — COMIC BAKERY (1986)',
        `Was als Auftragsversion von Level 42s Funk-Hit <em>Hot Water</em> begann, mutierte unter den Fingern von <strong>Martin Galway</strong> zu einer der fröhlichsten Eigenkompositionen der 8-Bit-Ära. Imagine Software veröffentlichte das hektische Bäckerei-Spiel <strong>Comic Bakery</strong> 1986, und Galways schwebendes Hauptthema wurde prompt in zahllosen Demos, Cracktros und Musicdisks recycelt. Subsong 6 schmuggelt zudem das Jazz-Standard-Stück <em>Tea for Two</em> ins Backhaus.`,
        `<strong>PSID v2 · 14 Subsongs (Start 1)</strong>. Galways „1st-Generation“-Bytecode-Player erlaubte es, während eines bereits laufenden Tons dynamisch in die Instrumenten- und Pulsweiten-Register einzugreifen, statt nur starre Presets abzuspielen. Im 3:09-minütigen Hauptthema sorgt genau das für den schwebenden Pseudo-Echo-Glanz – komplett aus drei Stimmen ohne digitale Samples.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Comic_Bakery.sid')
    ),
    "games/miami-vice.sid": museum(
        'MARTIN GALWAY — MIAMI VICE (1986)',
        `Ocean kaufte 1986 teure TV-Lizenzen – und lieferte bei <strong>Miami Vice</strong> ein berüchtigt katastrophales Spiel mit explodierenden Autos am laufenden Band ab. Gerettet wurde die Ehre allein durch <strong>Martin Galway</strong>: Neben Jan Hammers <em>Miami Vice Theme</em> (Subsong 2) wollte er auch dessen Instrumental <em>Evan</em> umsetzen. Statt einer knappen TV-Adaption verlor sich Galway in den schwebenden Filterflächen und dehnte das Stück zu einem epischen elfeinhalbminütigen Ambient-Trip aus.`,
        `<strong>PSID v2 · 2 Subsongs (Start 1)</strong>. Ein absolutes Paradebeispiel für das <strong>analoge Filterverhalten des MOS 6581</strong>: Der berühmte, 11:29,503 Minuten lange erste Track lebt von langsamen, organischen Tiefpass-/Bandpass-Verläufen – auf dem späteren, weitgehend linearen 8580-Chip bricht genau diese Wärme weg und viele leise Filterpassagen klingen spürbar dünner.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Miami_Vice.sid')
    ),
    "games/rambo-first-blood-part-ii.sid": museum(
        'MARTIN GALWAY — RAMBO: FIRST BLOOD PART II (1986)',
        `<strong>Rambo</strong> war eines der ganz wenigen Ocean-Spiele der mittleren 80er, die statt des Standard-Loaders eine eigene Lademusik bekamen – und was für eine! Für das eigentliche Spiel arrangierte <strong>Martin Galway</strong> Jerry Goldsmiths Filmthema (plus Richard Wagners <em>Ritt der Walküren</em> in Subsong 22), doch für den Loader schrieb er eine Eigenkomposition über das Soldatenleben. Der Clou gleich zu Beginn in Stimme 1: ein von Galway selbst programmierter <strong>Morsecode-Parser</strong>, der im Rhythmus der Musik die Namen der Entwickler funkt – <em>BELL BARNA</em> (Bill Barna), <em>DAVED COLLEER</em> (David Collier), <em>MARTEN GALWAY</em>, <em>TONY POMFRET</em> und <em>STEVE WAHED</em> (durch einen kleinen Software-Dreher wurde jedes „I“ als „E“ gemorst)!`,
        `<strong>PSID v2 · 23/24 Subsongs (Start 1)</strong>. Galways Makro-Sprache im Driver nutzt hier den Opcode <code>EXEC</code>, um direkt aus dem Musik-Datenstrom 6502-Code für das Morse-Easter-Egg aufzurufen, während der Titeltrack tiefe 6581-Sägezahn-Bässe und schneidende Filterkurven auffährt.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Rambo_First_Blood_Part_II.sid')
    ),
    "games/parallax.sid": museum(
        'MARTIN GALWAY — PARALLAX (1986)',
        `Sensible Softwares Sci-Fi-Epos <strong>Parallax</strong> (später berühmt für <em>Wizball</em> und <em>Sensible Soccer</em>) sollte sich riesig und isoliert anfühlen – also schrieb <strong>Martin Galway</strong> ein passendes Monsterstück. Zwei Wochen feilte er allein am Hauptthema; die ersten zwei Drittel bestehen nur aus dem sich langsam aufbauenden Intro! Während der Arbeit lief bei Galway täglich Jean-Michel Jarres Album <em>Rendez-Vous</em> im Hintergrund – erst nach Release merkte er, wie tief sich Jarre in die Melodielinien eingeschlichen hatte. Berüchtigt ist auch das völlig schräge, experimentelle Ende der Highscore-Musik.`,
        `<strong>PSID v2 · 5 Subsongs (Start 1)</strong>. Subsong 1 erstreckt sich über monumentale <strong>11:23,2 Minuten</strong> und nutzt Galways 1st-Gen-Interpreter (mit geschachtelten Unterprogramm-Sprüngen pro Stimme) für schillernde Pulsweiten-Flächen und verhallte Lead-Linien, wie man sie 1986 auf keinem Konkurrenz-Homecomputer gehört hatte.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Parallax.sid')
    ),
    "games/way-of-the-tiger.sid": museum(
        'BEN DAGLISH — WAY OF THE TIGER (1986)',
        `Lange bevor <em>The Last Ninja</em> alles überstrahlte, vertonte <strong>Ben Daglish</strong> für Gremlin Graphics dieses fernöstliche Beat-’em-up nach den berühmten Spielbüchern von Mark Smith und Jamie Thomson. Statt generischem „Asien-Gedudel“ griff Daglish tief in seine Plattensammlung und arrangierte den Klassiker <em>Firecracker</em> – ursprünglich 1959 von Exotica-Pionier Martin Denny komponiert, aber vor allem durch die legendäre Synth-Pop-Fassung des <strong>Yellow Magic Orchestra (YMO)</strong> (1978) weltberühmt.`,
        `<strong>PSID v2 · 1 Subsong · Länge 2:49</strong>. Daglish – selbst klassisch ausgebildeter Schlagzeuger im <em>Sheffield Youth Orchestra</em> – zeigt hier früh sein feines Gespür für knackige Noise-Perkussion und straffe Bass-Oktaven, die den YMO-Electro-Groove druckvoll in drei 6581-Kanäle pressen.`
    ),
    "games/ghosts-n-goblins.sid": museum(
        'MARK COOKSEY — GHOSTS’N GOBLINS (1986)',
        `Capcoms Münzschlucker-Automat bekam 1986 von Elite Systems eine knallharte C64-Portierung – und <strong>Mark Cooksey</strong> tat etwas Mutiges: Während der Highscore (Subsong 1, 2:27) noch Ayako Moris knackige Arcade-Vorlage zitiert, warf er für das eigentliche Spiel das Original komplett über Bord und komponierte stattdessen eine schaurig-hypnotische Eigenkreation. Kenner hören darin Anklänge an Chopins düsteres <em>Prélude op. 28 Nr. 20</em> sowie Klaus Wunderlichs Orgel-Fassung von <em>Dangerous Dreams</em>.`,
        `<strong>PSID v2 · 2 Subsongs (Start 2)</strong>. Der Start liegt bewusst auf Subsong 2 (3:50): Cooksey setzt auf kühle, hallige Arpeggios und langsame Akkordwechsel, die die Friedhofsatmosphäre des Spiels auf dem 6581 weit intensiver einfangen als die heitere Marschmelodie des Spielautomaten.`,
        deepsid('/MUSICIANS/C/Cooksey_Mark/Ghosts_n_Goblins.sid')
    ),
    "games/glider-rider.sid": museum(
        'DAVID WHITTAKER — GLIDER RIDER (1986)',
        `Bei Quicksilvas 3D-Gleiter-Actioner <strong>Glider Rider</strong> zeigte <strong>David Whittaker</strong> (inzwischen als reiner Hauskomponist bei Binary Design statt als Einzelkämpfer wie bei <em>Lazy Jones</em>), wie weit sich sein Stil binnen zwei Jahren entwickelt hatte: Treibende, fast tranceartige Synth-Linien statt simplen Arcade-Gepieps. Für treue Fans baute er im ersten Subsong ab 1:13 und 1:26 ein schönes Easter Egg ein – zwei direkte Selbstzitate aus seinen eigenen <em>Lazy-Jones</em>-Stücken.`,
        `<strong>PSID v2 · 3 Subsongs (Start 1)</strong>. Alle drei offiziellen Tracks laufen jeweils 1:40 Minuten. Whittakers Player setzt stark auf knackige, fast Hubbard-ähnliche Hüllkurven-Instrumente und schnelle Arpeggio-Teppiche, die dem 6581 eine überraschend dichte Atmosphäre entlocken.`,
        deepsid('/MUSICIANS/W/Whittaker_David/Glider_Rider.sid')
    ),

    // =========================================================================
    // GAMES: 1987–1989 (Das goldene Zeitalter & Digi-Samples)
    // =========================================================================
    "games/delta.sid": museum(
        'ROB HUBBARD — DELTA (1987)',
        `Nach <em>Sanxion</em> legten Programmierer Stavros Fasoulas und Thalamus 1987 mit dem knüppelharten Horizontal-Shooter <strong>Delta</strong> nach – und lieferten gleich eine echte C64-Weltneuheit mit: <strong>Mix-E-Load</strong>! Während das Spiel lud, konnte man mit den Tasten live Drums, Bass und Melodiespuren von <strong>Rob Hubbards</strong> Musik ein- und ausblenden. Im Titelthema verbeugte sich Hubbard tief vor Philip Glass’ hypnotischem Minimalismus aus <em>Koyaanisqatsi</em> (<em>Pruit Igoe</em>), während der ewig lange Ingame-Trip auf Wunsch von Thalamus’ Gary Liddon nach Pink Floyds <em>On the Run</em> klingen sollte.`,
        `<strong>PSID v2 · Original-Thalamus-Rip</strong>. Ein Meilenstein des <strong>6581-Sounddesigns</strong>: Vom minimalistischen Einzelkanal-Einstieg des Titelthemas über die schneidenden Filter-Sequenzen bis hin zu Subsong 12 (der später zahllose Demoscene-Musiker wie Tomas Danko zu Cover-Versionen inspirierte) und versteckten <em>Thalamusik</em>-Zitaten im Code steckt hier alles drin, was Hubbard legendär machte.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Delta.sid')
    ),
    "games/wizball.sid": museum(
        'MARTIN GALWAY — WIZBALL (1987)',
        `Sensible Softwares surreales Meisterwerk <strong>Wizball</strong> (96 % in der <em>ZZAP!64</em>!) war spielerisch wie musikalisch ein Ausnahmezustand. <strong>Martin Galway</strong> verließ sich nicht auf schnelle Beats, sondern auf schwebendes Klangdesign: Das Bonusstück steuerte Sensible-Gründer <strong>John Hare</strong> am Bass bei, das legendäre wimmernde Game-over-Riff spielte Co-Entwickler <strong>Chris Yates</strong> auf der Gitarre vor. Jahrzehnte später, im April 2026, stellte Galway sogar seinen originalen 6502-Assembler-Quellcode zu <em>Wizball</em> (<code>wizball.asm</code>, abgeschlossen am 23. April 1987) für alle Fans auf GitHub.`,
        `<strong>PSID v2 · 9 Subsongs (Start 4)</strong>. Der Blick in Galways Original-Quellcode enthüllt ein technisches Glanzstück in weniger als <strong>7,5 KB RAM</strong>: Seine „1st-Generation“-Routine lief im Titel und Bonus-Screen nicht mit 50 Hz, sondern über vier verteilte Raster-Interrupts (<code>Y = 32, 110, 188, 266</code> auf PAL) mit <strong>200 Hz</strong> (4× Multispeed)! Dadurch konnte sein Bytecode-Interpreter Stimmen minimal versetzt in andere Kanäle springen lassen und echte Studio-Echo-Delays auf dem 6581 formen.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Wizball.sid')
    ),
    "games/arkanoid.sid": museum(
        'MARTIN GALWAY — ARKANOID (1987)',
        `Musikgeschichte auf 8 Bit (Februar 1987): <strong>Arkanoid</strong> ist das erste veröffentlichte C64-Spiel, das <strong>digitalisierte Drums mitten in einem Musikstück</strong> einsetzt. <strong>Martin Galway</strong> gab freimütig zu, die Technik nicht selbst erfunden zu haben: Er disassemblierte ein amerikanisches Drum-Paket namens <em>Digidrums</em>, um zu verstehen, wie man über das Master-Volume-Register einen vierten Kanal erzwingt. Da er damals aber noch keinen eigenen Sampler besaß, berechnete sein Code die Trommeln rein mathematisch in Echtzeit – Galways eigene Beschreibung dafür: <em>„eine Collage aus Fürzen und Rülpsern“</em>. Das Titelthema rettete er übrigens aus seiner ZX-Spectrum-Musik zu <em>Cobra</em>; erst bei <em>Game Over</em> später im Jahr konnte er echte gesampelte Trommeln nachschieben.`,
        `<strong>RSID v2 · 20 Subsongs (Start 1)</strong>. Der Container-Typ <strong>RSID</strong> ist hier Pflicht: Damit das berühmte <strong><code>$D418</code>-Digi-Verfahren</strong> (das den DC-Offset des 6581-Ausgangsverstärkers als 4-Bit-PCM-Kanal missbraucht) und die über den Bytecode-Opcode <code>EXCT</code> eingestreuten Filterwechsel sauber laufen, verlangt der Code exaktes C64-CPU-/CIA-Timing statt einer simplen PSID-Schleife.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Arkanoid.sid')
    ),
    "games/ocean-loader-3.sid": museum(
        'PETER CLARKE — OCEAN LOADER 3 (1987)',
        `1987 erbte <strong>Peter Clarke</strong> (<em>Bubble Bobble</em>, <em>Head Over Heels</em>) die wohl undankbarste Aufgabe bei Ocean: einen Nachfolger für Martin Galways übermächtigen <em>Ocean Loader 2</em> zu schreiben (erstmals auf <em>Slap Fight</em>). Clarke löste das Problem mit einem genialen Twist – intern nannte er das Stück scherzhaft <em>„Ocean Dries Up“</em>. Die ersten Takte täuschen den Hörer mit Galways vertrautem Eröffnungsmotiv, bevor der Track plötzlich ausbricht und in ein völlig eigenes, treibendes High-Energy-Thema explodiert.`,
        `<strong>PSID v2 · 1 Subsong · Länge 2:47</strong>. Technisch ist <em>Ocean Loader 3</em> berüchtigt für seinen massiven Einsatz des <strong>6581-Resonanzfilters</strong>: Auf echter 6581-Hardware beißt und sägt die Lead-Stimme geradezu, während ein linearerer 8580 den Klang deutlich zahmer macht. Bis heute einer der meistgeliebten Loader der C64-Historie.`,
        deepsid('/MUSICIANS/C/Clarke_Peter/Ocean_Loader_3.sid')
    ),
    "games/mega-apocalypse.sid": museum(
        'ROB HUBBARD & SIMON NICOL — MEGA APOCALYPSE (1987)',
        `Die Fortsetzung von <em>Crazy Comets</em> schob die Messlatte noch einmal höher: Martech-Programmierer <strong>Simon Nicol</strong> entwickelte mithilfe eines <em>Commodore Sound Samplers</em> und pfiffiger Datenkompression eine Routine, die sechs volle Sekunden Sprachsamples (<em>„Fire!“</em>, <em>„Prepare to die!“</em>) in winzige <strong>18 KB RAM</strong> – ein Viertel der Rohgröße – quetschte, während <strong>Rob Hubbard</strong> parallel alle drei regulären SID-Stimmen für ein über siebenminütiges Synth-Feuerwerk (inkl. Rückgriff auf <em>Crazy Comets</em>) ausfuhr.`,
        `<strong>RSID v2 · 11 Subsongs (Start 1)</strong>. Genau wie <em>Arkanoid</em> steckt der Rip im echten C64-Umfeld eines <strong>RSID-Containers</strong>, weil die <code>$D418</code>-Sprachausgabe exaktes CPU-/CIA-Timing verlangt. Auf das 7:21 Minuten lange Hauptstück folgen zehn kurze Ingame-Signale und Effekte.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Mega_Apocalypse.sid')
    ),
    "games/last-ninja.sid": museum(
        'BEN DAGLISH & ANTHONY LEES — THE LAST NINJA (1987)',
        `Hinter einem der größten C64-Bestseller steckt eine der skurrilsten Entdeckungsgeschichten der 80er: 1986 veranstaltete das Kultmagazin <em>ZZAP!64</em> einen <strong>Aprilscherz-Wettbewerb</strong> für ein gar nicht existierendes Spiel namens <em>Mindsmear</em>. Ein junger Klarinettist und Fagottist namens <strong>Anthony Lees</strong> gewann mit einer selbst gecodeten SID-Routine (vor Mitbewerbern wie Barry Leitch!) – und erregte damit sofort die Aufmerksamkeit von System-3-Chef Mark Cale. Cale teilte die zwölf Stücke für <strong>The Last Ninja</strong> auf: Der etablierte Profi <strong>Ben Daglish</strong> schrieb sechs Tracks (darunter <em>The Wastelands</em>), Newcomer Lees die anderen sechs (darunter die von <em>Apocalypse Now</em> inspirierten Dschungelklänge des <em>Wilderness</em>-Loaders sowie die schaurigen <em>Dungeons</em>).`,
        `<strong>PSID v2 · 11 Subsongs (Start 3)</strong>. Der Start liegt auf Subsong 3 (<em>The Wastelands</em> Loader), einem der ewigen Nummer-1-Kandidaten sämtlicher HVSC-Umfragen. Jede Spielwelt besitzt ein eigenes atmosphärisches Lade- und ein separates Ingame-Stück – abgestimmt auf den charaktervollen Filter des <strong>6581</strong>.`,
        deepsid('/MUSICIANS/D/Daglish_Ben/Last_Ninja.sid')
    ),
    "games/great-giana-sisters.sid": museum(
        'CHRIS HÜLSBECK — THE GREAT GIANA SISTERS (1987)',
        `Programmiert von Armin Gessert und gepixelt von Manfred Trenz, wurde Rainbow Arts’ Jump-’n’-Run 1987 weltberühmt – auch weil Level 1 so dreist an <em>Super Mario Bros.</em> erinnerte (und der UK-Packungsspruch <em>„The Brothers are history!“</em> noch Öl ins Feuer goss), dass Nintendo Tage nach dem Release per <strong>Abmahnung</strong> einen außergerichtlichen Rückruf aus dem Handel erwirkte. Was auf Schulhöfen und Diskettenboxen überlebte, war der unsterbliche Soundtrack des 19-jährigen <strong>Chris Hülsbeck</strong> (vorgehört auf seinem von Rainbow Arts gesponserten <strong>Ensoniq ESQ-1</strong> – dem Synthesizer von SID-Vater Bob Yannes!): eine rockig-melancholische Hommage an Madonnas <em>True Blue</em> im Titel und ein ohrwurmiger Reggae-Groove im ersten Level.`,
        `<strong>RSID v2 · 23 Subsongs (Start 1)</strong>. Hülsbeck nutzte als Unterbau seinen selbst entwickelten <strong>Soundmonitor</strong> (mit dem er 1986 das „Listing des Monats“ im deutschen <em>64’er</em>-Magazin gewonnen hatte), erweitert um eigene Raster-Tricks sowie mit einem selbst gebauten C64-Hardware-Sampler aufgenommene Drums. Der RSID-Header garantiert originalgetreues Timing über alle 23 Subsongs.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/Great_Giana_Sisters.sid')
    ),
    "games/to-be-on-top.sid": museum(
        'CHRIS HÜLSBECK — TO BE ON TOP (1987)',
        `Ein echtes Passion-Project: <strong>Chris Hülsbeck</strong> war bei <strong>To Be on Top</strong> nicht nur Komponist, sondern gleich Konzept-Autor, Hauptprogrammierer und Teil-Grafiker eines der allerersten kommerziellen Musik-Adventures überhaupt! Man sammelt auf der Straße musikalische Ideen (Bass, Begleitung, Melodie) ein, weicht Ghettoblaster-Dieben aus und mixt am Synthesizer seinen eigenen Chart-Hit zusammen – inklusive des berühmten digitalen Sprachsamples <em>„Nineteen!“</em> (gesprochen von Hülsbeck selbst über seinen DIY-Sampler, angelehnt an Paul Hardcastles 80er-Hit).`,
        `<strong>RSID v2 · 19 Subsongs (Start 1)</strong>. Technisch ist der SID ein kurioses Archivstück: Hülsbecks <strong>Soundmonitor</strong> trifft hier auf seine eigene Sample-Routine, und <strong>Subsong 12</strong> bündelt die modularen musikalischen Bausteine, aus denen sich der Spieler im Game seinen eigenen Song live zusammenklicken kann.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/To_be_on_Top.sid')
    ),
    "games/agent-x-ii.sid": museum(
        'TIM FOLLIN — AGENT X II (1987)',
        `Mastertronics Budget-Titel für 1,99 Pfund – und plötzlich klingt aus den Fernsehlautsprechern eine Klangwand, die Vollpreisspiele in den Schatten stellt: <strong>Tim Follin</strong> liefert mit gerade einmal 16 Jahren eines seiner frühesten C64-Meisterwerke ab. Mitten in seinen halsbrecherischen Prog-Rock- und Synth-Läufen schmuggelt er mit typisch britischem Humor das <em>Peanuts</em>-Thema (Subsongs 2 &amp; 6) sowie in Subsong 3 den Werbejingle des Teppichreinigers <em>Shake ’n’ Vac</em>.`,
        `<strong>PSID v2 · 6 Subsongs (Start 2)</strong>. Follin besaß privat gar keinen C64, sondern tippte seine Musik am Computer <em>Tatung Einstein</em> als rohe Zahlenpaare (Tonhöhe und Frame-Länge) direkt in den Assembler von Programmierer <strong>Stephen Ruddy</strong> (Stage 1 entstand über <em>Ubik’s Musik</em>). Bereits hier hört man seinen Markenzeichen-Trick: extrem schnelle Arpeggios und messerscharfe Pulsweiten-Wechsel für mehrstimmig klingende Gitarren-Riffs.`
    ),
    "games/ocean-loader-4.sid": museum(
        'JONATHAN DUNN — OCEAN LOADER 4 (1988)',
        `Als Martin Galway Ocean Software verließ, schickte ein junger Musiker namens <strong>Jonathan Dunn</strong> – der gerade noch als Ferienjobber in einem <em>Argos</em>-Warenlager Kisten schleppte – sein Demo-Tape an Ocean und bekam sofort den Job. Für <strong>Ocean Loader 4</strong> (im Einsatz auf zahlreichen Ocean- und Imagine-Hits von 1988/89, etwa <em>RoboCop</em>) verabschiedete er sich vom elegischen Synth-Pop seiner Vorgänger und brachte klirrende, kristalline Melodien im neuen Ocean-Sound auf das Kassettenband.`,
        `<strong>PSID v2 · 1 Subsong · Länge 3:12</strong>. Während Dunn auf seinen allerersten Spielen noch Galways Treiber nutzte, liefen seine späteren Ocean-Werke über die hausinterne Musikroutine von <em>Freeload</em>-Erfinder <strong>Paul Hughes</strong>, die Dunn selbst laufend erweiterte – so intensiv, dass Hughes später staunte, welche Klänge Dunn aus seinem Code herauskitzelte. Charakteristisch sind hier kombinierte Wellenformen für glockige Leads.`,
        deepsid('/MUSICIANS/D/Dunn_Jonathan/Ocean_Loader_4.sid')
    ),
    "games/platoon.sid": museum(
        'JONATHAN DUNN — PLATOON (1988)',
        `Mit Oceans Filmumsetzung <strong>Platoon</strong> lieferte <strong>Jonathan Dunn</strong> seinen wohl gefeiertsten C64-Score ab – atmosphärisch, düster und weit weg von fröhlichem Arcade-Gedudel. In einem späteren Rückblick verriet er, dass er die Stücke im Restaurant seiner Mutter an freien Abenden auf dem Klavier vorarbeitete, bevor er sie in Assembler goss. Subsong 2 trägt den Titel <em>Sigh of the Eye</em> und ist ein Remix einer früheren eigenen Komposition.`,
        `<strong>PSID v2 · 9 Subsongs (Start 1)</strong>. Alle neun Subsongs sind voll ausarrangierte Stücke zwischen einer und über vier Minuten – ein kompletter Soundtrack für Dschungel-Patrouille, Bunkerkampf und Finale, gespielt über Dunns präzise weiterentwickelte Ocean-Routine.`,
        deepsid('/MUSICIANS/D/Dunn_Jonathan/Platoon.sid')
    ),
    "games/bionic-commando.sid": museum(
        'TIM FOLLIN — BIONIC COMMANDO (1988)',
        `Als Software Creations für Go!/Capcom die europäische C64-Fassung von <strong>Bionic Commando</strong> baute (nicht zu verwechseln mit der lahmen US-C64-Fassung mit „Fahrstuhlmusik“!), warfen <strong>Tim Follin</strong> und Programmierer Stephen Ruddy gleich jede falsche Bescheidenheit über Bord: Follin begann mit einer Umsetzung von Harumi Fujitas Arcade-Melodie, ließ die Stücke dann aber immer weiter in epische, treibende Progressive-Synth-Kompositionen ausufern – inklusive eines kurzen <em>Star-Wars</em>-Zitats (<em>Binary Sunset</em>) in Subsong 6.`,
        `<strong>PSID v2 · 10 Subsongs (Start 1)</strong>. Besonders die eigenständigen Stücke 1 und 10 zeigen Follins unnachahmliche Arbeit mit Stephen Ruddys 6502-Driver: Knackig schneidende Bässe, rasende 50-Hz-Drum-Simulationen und glockenklare Harmonien, die weit mehr als drei Stimmen vorgaukeln.`,
        deepsid('/MUSICIANS/F/Follin_Tim/Bionic_Commando.sid')
    ),
    "games/last-ninja-2.sid": museum(
        'MATT GRAY — LAST NINJA 2 (1988)',
        `Ninja Armakuni per Zeitsprung im modernen New York – und <strong>Matt Gray</strong> (der Anthony Lees’ verworfene Entwürfe für den Nachfolger ersetzte) lieferte einen Soundtrack ab, der bis heute zu den härtesten und ikonischsten Rock-/Electro-Alben auf 8 Bit zählt. Gray begann mit dem <em>Central Park</em>-Thema, um den Grundton zu setzen, und packte in die Großstadt-Level geschickt Anleihen bei <em>Bomb the Bass</em>, <em>Tangerine Dream</em> und Rob Hubbard. Später startete Gray eine erfolgreiche Karriere als UK-Dance-Produzent (u. a. Remixe für die <em>Pet Shop Boys</em>) und kehrte mit seinem Album <em>Reformation</em> triumphal zu <em>Last Ninja 2</em> zurück.`,
        `<strong>PSID v2 · 13 Subsongs (Start 1)</strong>. Technisch markiert <em>Last Ninja 2</em> den Einstand von <strong>Matt Grays brandneuem eigenem SID-Player</strong>. Die 13 Subsongs trennen exakt die treibenden Lade-Tracks von den düsteren Ingame-Themes für <em>Central Park</em>, <em>The Street</em>, <em>The Sewers</em>, <em>The Basement</em>, <em>The Office</em> und <em>The Mansion</em>.`,
        deepsid('/MUSICIANS/G/Gray_Matt/Last_Ninja_2.sid')
    ),
    "games/cybernoid-ii.sid": museum(
        'JEROEN TEL — CYBERNOID II (1988)',
        `Der 16-jährige Niederländer <strong>Jeroen Tel</strong> hatte 1987 zusammen mit Charles Deenen auf den legendären monatlichen Computer-Treffen in Venlo die Audio-Schmiede <strong>Maniacs of Noise (MoN)</strong> gegründet. Mit <strong>Cybernoid II</strong> für Hewson Consultants zementierte Tel ein Jahr später seinen Legendenstatus: Die Titelmusik gilt bei zahllosen Szenegängern als eine der emotionalsten, melancholisch-elektronischsten Kompositionen, die jemals aus einem C64 gekitzelt wurden.`,
        `<strong>PSID v2 · 2 Subsongs (Start 1)</strong>. Angetrieben vom frühen <strong>Maniacs-of-Noise-Player</strong> (entwickelt von Deenen und Tel), kombiniert das 5:46 Minuten lange Titelstück wuchtige Bässe, weinende Lead-Glides und blitzschnelle Arpeggio-Fills, während Subsong 2 ein kurzes 8-Sekunden-Game-over liefert. Puristischer <strong>6581</strong>-Sound ohne Digi-Tricks.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Cybernoid_II.sid')
    ),
    "games/hawkeye.sid": museum(
        'JEROEN TEL — HAWKEYE (1988)',
        `Thalamus holte für das Action-Spektakel <strong>Hawkeye</strong> (entwickelt u. a. von Boys Without Brains) wieder <strong>Jeroen Tel</strong> ins Boot – natürlich inklusive der Rückkehr von Thalamus’ berühmtem <em>Mix-E-Load</em>-Ladesystem. Doch das heimliche Highlight des Soundtracks ist kein Sound-Overkill, sondern das krasse Gegenteil: Weil während der Ballerei auf dem Bildschirm noch zwei Stimmen für knallige Soundeffekte frei bleiben mussten, komponierte Tel fünf Ingame-Tracks für eine <strong>einzige SID-Stimme</strong>!`,
        `<strong>PSID v2 · 12 Subsongs (Start 1)</strong>. Während das 6:25-minütige Titelstück im <strong>Future-Composer-v3.x</strong>-Player alle Register zieht, vollbringen die <strong>Subsongs 7–11</strong> echte Chiptune-Akrobatik: Bass, Kick, Snare und Melodie wechseln sich innerhalb von Millisekunden auf einem einzigen Kanal so geschickt ab, dass das Ohr einen kompletten Beat hört.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Hawkeye.sid')
    ),
    "games/katakis.sid": museum(
        'CHRIS HÜLSBECK — KATAKIS (1988)',
        `Manfred Trenz und Andreas Escher erschufen mit <strong>Katakis</strong> Rainbow Arts’ Antwort auf <em>R-Type</em> – so verblüffend nah am Automaten, dass Rechteinhaber Activision die Entwickler später sogar direkt für die offizielle <em>R-Type</em>-Portierung anheuerte. <strong>Chris Hülsbeck</strong> steuerte einen wuchtigen, von Spacesynth-Größen wie <em>Laserdance</em> und Filmkomponist Alan Silvestri inspirierten Action-Score bei. Die ersten beiden Stücke feierten 1999 in <em>Crush</em> noch einmal ein offizielles Comeback.`,
        `<strong>PSID v2 · 34 Subsongs (Start 1)</strong>. Vom 5:33 Minuten langen Titelthema über treibende Level-Loops bis hin zu kurzen Boss- und Event-Signalen deckt die 34-Subsong-Architektur das komplette Audio-Gerüst des Shooters ab.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/Katakis.sid')
    ),
    "games/armalyte.sid": museum(
        'MARTIN WALKER — ARMALYTE (1988)',
        `<strong>Martin Walker</strong> – gelernter Radar- und Hi-Fi-Ingenieur, der schon in der Schule eigene E-Gitarren und Effektgeräte baute – war bereits als Programmierer und Musiker hinter Thalamus’ Geheimtipp <em>Hunter’s Moon</em> bekannt. Als Cyberdyne Systems 1988 mit <strong>Armalyte</strong> den geistigen <em>Delta</em>-Nachfolger bauten, beauftragten sie Walker mit Musik und SFX. Walker nutzte das Projekt, um seinen eigenen <strong>C64-Player und Editor</strong> von Grund auf zu perfektionieren – in Interviews nannte er <em>Armalyte</em> stets eines seiner liebsten Werke.`,
        `<strong>PSID v2 · 4 Subsongs (Start 1)</strong>. Walker verfolgte einen betont cineastischen Ansatz: komplexe, sich organisch entwickelnde Akkordfolgen, extrem tiefe Bass-Fundamente und eigenwillige Perkussion aus seiner maßgeschneiderten Sound-Engine.`,
        deepsid('/MUSICIANS/W/Walker_Martin/Armalyte.sid'),
        { label: 'Commodore Format: Martin Walker', url: 'https://commodoreformatarchive.com/the-martin-walker-interview/' }
    ),
    "games/turbo-outrun.sid": museum(
        'JEROEN TEL — TURBO OUTRUN (1989)',
        `Wie kriegt man Segas Arcade-Klassiker auf den C64? Indem man <strong>Jeroen Tel</strong> an einem Freitagabend inspiriert nach Hause schickt! Tel berichtete später, er habe viele der <strong>Turbo-OutRun</strong>-Stücke bis zu dreimal komplett neu geschrieben, bis am nächsten Morgen alles saß – darunter mitreißende Adaptionen von Hiroshi Kawaguchis <em>Magical Sound Shower</em> und Yasuhiro Takagis <em>OutRun</em>-Motiven. Als Kickstart brüllt im Intro sogar Tels eigene digitalisierte Stimme aus dem Rechner.`,
        `<strong>RSID v2 · 12 Subsongs (Start 1)</strong>. Der Container läuft zwingend als <strong>RSID</strong>, damit die gesampelte Intro-Stimme vor dem nahtlosen Übergang in die krachenden Arcade-Arrangements (Titel, Level 1–4, Tune-up, Finale) exakt im Takt sitzt.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Turbo_Outrun.sid')
    ),
    "games/myth.sid": museum(
        'JEROEN TEL — MYTH (1989)',
        `System 3s Edel-Platformer <strong>Myth: History in the Making</strong> schickt den Helden quer durch griechische Sagenwelten, Wikinger-Schiffe und das alte Ägypten – mit butterweichen Animationen und einem der beliebtesten <strong>Jeroen-Tel</strong>-Titelthemes überhaupt. Während im eigentlichen Spiel nur knackige Soundeffekte laufen, zündet das Titelmenü ein mitreißendes Synth-Feuerwerk. Programmierer Peter Baron erzählte später, wie Grafiker Bob Stevenson quasi in letzter Sekunde vor Release noch ein aufgenommenes Sprachsample zulieferte.`,
        `<strong>RSID v2 · 3 Subsongs (Start 1)</strong>. Ein klassischer <strong>RSID</strong>-Kandidat: Zwei vollwertige Musikstücke plus das kurze Event mit Stevensons Sprachsample in Subsong 2 – ein eindrucksvolles Beispiel für die Spät-80er-High-End-Produktionen von Maniacs of Noise.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Myth.sid')
    ),
    "games/eliminator.sid": museum(
        'JEROEN TEL — ELIMINATOR (1989)',
        `Hewson Consultants lieferte mit <strong>Eliminator</strong> einen schnellen 3D-Tunnel-Shooter, und <strong>Jeroen Tel</strong> steuerte dafür eine seiner energiegeladensten 1989er Kompositionen bei – inklusive einer über siebenminütigen Ingame-Dauerbeschallung! Wer genau hinhört, entdeckt in der Highscore-Musik ein augenzwinkerndes elfsekündiges Zitat: <em>Gyroscope</em> aus einer britischen TV-Werbung von Graham Jarvis und Rob Hartshorne.`,
        `<strong>PSID v2 · 4 Subsongs (Start 3)</strong>. Der Player springt direkt auf Subsong 3 (das 2:55-minütige Titelthema); auf Subsong 1 wartet das epische 7:18-Minuten-Ingame-Stück, das Tels typischen Hex-Assembler-Stil mit treibenden MoN-Grooves verbindet.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Eliminator.sid')
    ),
    "games/led-storm.sid": museum(
        'TIM FOLLIN — L.E.D. STORM (1989)',
        `Capcoms futuristischer Rallye-Racer <strong>L.E.D. Storm</strong> bekam von Software Creations eine bärenstarke Umsetzung – für die Musik vergab die knallharte <em>ZZAP!64</em> satte <strong>94 %</strong>! Ursprünglich fürs Titelthema von <em>Ghouls ’n Ghosts</em> gedacht, zimmerte <strong>Tim Follin</strong> hier einen eigenen High-Speed-Rock-Soundtrack samt Grüßen an Deep Purple und Yello (Subsong 1). Dabei machte er am Studio-C64 eine Schlüsselerfindung: Wenn er zwei SID-Kanäle auf ganz bestimmte, minimal gegeneinander verstimmte Frequenzen legte, verzerrten sich die Wellenformen wie eine <strong>echte E-Gitarre</strong>! Und weil jeder 6581-Filter anders klang, konnte der Spieler im Titelmenü per <code>+</code> und <code>−</code> den <strong>SID-Filter live nach Gehör nachjustieren</strong>.`,
        `<strong>PSID v2 · 7 Subsongs (Start 1)</strong>. Auch hier hackte Follin am Tatung Einstein Zahlenpaare direkt in <strong>Stephen Ruddys Sound-Driver</strong> – inklusive extrem schneller Kanal-Umschaltungen, um Snare-Drum, Arpeggio und Lead auf drei Stimmen unterzubringen.`,
        deepsid('/MUSICIANS/F/Follin_Tim/LED_Storm.sid')
    ),
    "games/ghouls-n-ghosts.sid": museum(
        'TIM FOLLIN — GHOULS ’N’ GHOSTS (1989)',
        `Während Mark Cooksey bei <em>Ghosts ’n Goblins</em> noch eigene Wege ging, setzte <strong>Tim Follin</strong> beim Nachfolger <strong>Ghouls ’n’ Ghosts</strong> Tamayo Kawamotos legendäre Arcade-Kompositionen für den C64 um – allerdings mit voller Follin-Wucht. Besonders die Themen aus Stage 2 (Subsong 8) und Stage 4 (Subsong 10) zeigen, wie perfekt der SID zwischen schauriger Orgel-Dramatik und hartem Metal-Riffing umschalten kann.`,
        `<strong>PSID v2 · 32 Subsongs (Start 1)</strong>. Wieder im Gespann mit <strong>Stephen Ruddys Musik-Driver</strong> entstanden, trennt die Datei die langen Level-Themen sauber von dutzenden kurzen Übergangs- und Ereignissignalen.`,
        deepsid('/MUSICIANS/F/Follin_Tim/Ghouls_n_Ghosts.sid')
    ),
    "games/citadel.sid": museum(
        'MARTIN WALKER — CITADEL (1989)',
        `Nach <em>Armalyte</em> erschien 1989 <strong>Martin Walkers</strong> letztes Komplett-Projekt als Programmierer und Musiker bei Electric Dreams, bevor er sich komplett auf Game-Audio (u. a. <em>SWIV</em>, <em>Speedball II</em>) konzentrierte. Im Rückblick stellte Walker <strong>Citadel</strong> direkt neben <em>Armalyte</em>: Beide entstanden auf seinem eigenen Musikplayer mit betont <strong>cinematischem Anspruch</strong> – getragen von satten Bässen, perkussiver Wucht und ungewöhnlichen, sich langsam verschiebenden Akkordfolgen.`,
        `<strong>PSID v2 · 4 Subsongs (Start 1)</strong>. Die vier Stücke (4:02, 2:08, 0:42 und 2:56) nutzen Walkers hauseigene Engine ohne fremde Tracker-Schablonen – perfekt für Freunde dunkler, komplex harmonisierter Spät-80er-SIDs.`,
        { label: 'Commodore Format: Martin Walker', url: 'https://commodoreformatarchive.com/the-martin-walker-interview/' }
    ),

    // =========================================================================
    // GAMES: 1990–1993 (Die C64-Spätphase)
    // =========================================================================
    "games/turrican.sid": museum(
        'VACA, HÜLSBECK & HARTWIG — TURRICAN (1990)',
        `Viele schreiben den C64-Soundtrack zu Manfred Trenz’ Über-Actionspiel reflexartig allein Chris Hülsbeck zu – dabei ist der C64-SID von <strong>Turrican</strong> eine echte deutsche Teamarbeit! Auf Trenz’ ausdrücklichen Wunsch baute <strong>Ramiro Vaca</strong> neben Hülsbecks Amiga-Thema auch zwei Stücke aus Vince DiColas Soundtrack zu <em>The Transformers: The Movie</em> (1986) ein (<em>Escape</em> als Titelthema und <em>The Death of Optimus Prime</em> im Abspann). Dazu steuerte <strong>Stefan Hartwig</strong> das Intro (Subsong 1, ursprünglich für den <em>X-ample Intro Architect</em> komponiert) bei, <strong>Michael Hendriks</strong> lieferte Subsong 4 (Stage 3-3), und <strong>Chris Hülsbeck</strong> selbst ist mit seinem bereits 1988 entstandenen <em>The Deep</em> (Subsong 3) vertreten.`,
        `<strong>PSID v2 · 6 Subsongs (Start 1)</strong>. Durch die vier beteiligten Demo- und Spiele-Veteranen zeigt das SID-File einen spannenden Stilmix aus klassischem Rainbow-Arts-Pathos und moderneren Spät-80er-Treibertricks – ein Brückenschlag zwischen C64 und Amiga.`
    ),
    "games/flimbos-quest.sid": museum(
        'JOHANNES BJERREGAARD — FLIMBO’S QUEST (1990)',
        `Niederländische Demoscene-Power für System 3: Programmiert wurde <strong>Flimbo’s Quest</strong> (später eines der vier Pack-In-Module für die gefloppte Spielkonsole C64GS!) von Laurens van der Donk aus den Gruppen <em>Boys Without Brains</em> und <em>Hotline</em>. Die Audio-Betreuung übernahmen die <strong>Maniacs of Noise</strong>: Der Däne <strong>Johannes Bjerregaard</strong> schrieb den verspielten Haupt-Soundtrack, während ein weiterer Ladevorschlag von ihm abgelehnt wurde – Entwickler van der Donk zog stattdessen Reyn Ouwehands berühmtes Intro vor. Bjerregaards ungenutzter Loader überlebte trotzdem versteckt in der Musikdatei!`,
        `<strong>PSID v2 · 8 Subsongs (Start 1)</strong>. Diese Hauptmusik-Datei bündelt Bjerregaards vier längere Level- und Weltenthemen samt kurzen Spielereignissen – butterweiche Arpeggios und federnde MoN-Bässe in Reinkultur.`,
        deepsid('/MUSICIANS/B/Bjerregaard_Johannes/Flimbos_Quest_main.sid')
    ),
    "games/last-ninja-3.sid": museum(
        'REYN OUWEHAND — LAST NINJA 3 (1991)',
        `Für den dritten Teil der Ninja-Saga engagierte System 3 den jungen Niederländer <strong>Reyn Ouwehand</strong>, der in der späten C64-Demoscene gerade zum Superstar aufstieg. Nach Ben Daglish (Teil 1) und Matt Gray (Teil 2) drückte Ouwehand der Serie seinen ganz eigenen, technisch extrem ausgefeilten Stempel auf und vertonte die fünf Element-Tempel (Mountains, Wind, Water, Fire, Void) mit verblüffender Detailverliebtheit.`,
        `<strong>PSID v2 · 10 Subsongs (Start 3)</strong>. Direkt beim Start läuft das 4:47 Minuten lange Intro (in früheren Rips hatte der Loop einen kleinen Fehler, der später mithilfe von Ouwehands eigenen Originaldaten restauriert wurde). Ouwehand reizt hier das Timing und die Hüllkurven-Präzision seines Players bis aufs Letzte aus.`,
        deepsid('/MUSICIANS/O/Ouwehand_Reyn/Last_Ninja_3.sid')
    ),
    "games/supremacy.sid": museum(
        'JEROEN TEL — SUPREMACY / OVERLORD (1991)',
        `Weltraum-Globalstrategie für den C64: Virgins <strong>Supremacy</strong> (in den USA als <em>Overlord</em> veröffentlicht) erhielt von <strong>Jeroen Tel</strong> einen bemerkenswert düsteren, beinahe industriellen Sci-Fi-Soundtrack, der hervorragend zur kalten Planeten-Eroberung passt und weit entfernt ist von seinen verspielteren Hewson-Jahren.`,
        `<strong>PSID v2 · 3 Subsongs (Start 1)</strong>. Drei straff aufgebaute Kompositionen (3:51, 0:39 und 2:31), die mit kalten, metallischen Klangfarben, langsamen Spannungsbögen und satten Basspulsen ein eigenes akustisches Universum erschaffen.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Supremacy.sid')
    ),
    "games/robocop-3.sid": museum(
        'JEROEN TEL — ROBOCOP 3 (1992)',
        `Ein perfektes Beispiel für die enge Verzahnung von Demoscene und kommerzieller Spieleindustrie Anfang der 90er: Bevor Oceans C64-Fassung von <strong>RoboCop 3</strong> überhaupt erschien, feierte <strong>Jeroen Tels</strong> gewaltiger erster Track bereits im Dezember 1991 Premiere in der legendären C64-Demo <em>Dutch Breeze</em>! Und noch ein verblüffendes Detail zur Entstehung: Tel verriet später, dass er zunächst in einer einzigen Nacht im Londoner Büro von Probe Software die <strong>NES-Fassung</strong> komponierte und die Ideen erst danach für den C64 ausbaute.`,
        `<strong>PSID v2 · 20 Subsongs (Start 1)</strong>. Neben dem wuchtigen Hauptthema steckt ein technisches Gustostückerl in der Datei: Laut Tel selbst verwenden die <strong>Subsongs 4 und 5 jeweils nur eine einzige SID-Stimme</strong> – dank ultraschneller 50-Hz-Wellenform- und Frequenzsprünge zwischen Kick-Sweep, Noise-Snare und Arpeggio-Bass klingen sie dennoch fast wie ein ganzes Trio.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Robocop_3.sid'),
        csdb(11584, 'Dutch Breeze')
    ),
    "games/creatures-2.sid": museum(
        'STEVE ROWLANDS — CREATURES 2 (1992)',
        `Die Brüder John und <strong>Steve Rowlands</strong> (Apex Computer Productions) trieben den alten Brotkasten 1992 zu Höchstleistungen, die kaum jemand noch für möglich hielt. Für das Kultspiel <strong>Creatures 2</strong> rund um Held Clyde Radcliffe lieferte Steve Rowlands einen extrem abwechslungsreichen Score, der jede Spielsituation – inklusive sechs berüchtigter <em>Torture Screens</em> (Folterkammern!) und versteckter Räume – musikalisch untermalt. Subsong 16 ist zudem ein Self-Remix seines Stücks <em>Funky Music B</em>.`,
        `<strong>PSID v2 · 18 Subsongs (Start 2)</strong>. Der Start auf Subsong 2 führt direkt in das 3:46 Minuten lange Hauptthema. Die 18 kurzen und langen Tracks machen hörbar, wie stark Spätphase-Spiele auf dynamische, szenenbezogene Musikwechsel setzten.`
    ),
    "games/mayhem-in-monsterland.sid": museum(
        'STEVE ROWLANDS — MAYHEM IN MONSTERLAND (1993)',
        `1993 – als die Welt längst auf 16 Bit und Konsolen schaute – veröffentlichten die Rowlands-Brüder das vielleicht farbenfrohste und technisch beeindruckendste Jump-’n’-Run der gesamten C64-Geschichte (erste 100-%-Wertung überhaupt in der <em>Commodore Format</em>!). Genial war das dynamische Audio-Konzept von <strong>Steve Rowlands</strong>: Jede der fünf Welten (<em>Jellyland</em>, <em>Pipeland</em>, <em>Spottyland</em>, <em>Cherryland</em>, <em>Rockland</em>) beginnt im düsteren „Sad Mode“ – sobald Dinosaurier Mayhem genug Magie einsammelt und die Welt fröhlich wird, schaltet nicht nur die Grafik in bunte Farben um, sondern auch die Musik sofort in eine ausgelassene, jazzige „Happy“-Variante! Subsong 3 orientiert sich dabei augenzwinkernd an Bruce Broughtons <em>Tiny Toons</em>-Melodie.`,
        `<strong>PSID v2 · 24 Subsongs (Start 2)</strong>. Mit Subsong 2 beginnt das Intro (statt des kurzen Mayhem-TV-Signals). Ein spätes Meisterwerk der C64-Spielmusik, das volle Spielegrafik-Rastertricks und interaktive Soundtrack-Übergänge unter einen Hut bringt.`,
        deepsid('/MUSICIANS/R/Rowlands_Steve/Mayhem_In_Monsterland.sid')
    ),

    // =========================================================================
    // MUSICDISKS & EIGENSTÄNDIGE MUSIK (1986–1989)
    // =========================================================================
    "musicdisks/shades.sid": museum(
        'CHRIS HÜLSBECK — SHADES (1986)',
        `Was 1986 als Beitrag eines 16-Jährigen zum Musikwettbewerb der <strong>64’er</strong> begann, wurde <strong>Chris Hülsbecks</strong> erster großer Erfolg: <strong>Shades</strong> belegte <strong>Platz 1</strong>. Noch bemerkenswerter ist die Arbeitsweise dahinter. Hülsbeck tippte das Stück nicht in einen komfortablen Tracker, sondern als kryptische Hexadezimalwerte in einen <strong>Maschinensprachemonitor</strong>. Nach dem Wettbewerb ersetzte er diese Zahlen durch lesbare Notennamen und entwickelte daraus seinen <strong>Soundmonitor</strong>. Shades markiert deshalb doppelt einen Anfang: als eigenständige C64-Komposition und als Auslöser des Musikwerkzeugs, mit dem Hülsbecks Arbeitsweise für den SID entscheidend einfacher wurde.`,
        `<strong>PSID v2 · 1 Subsong · PAL · MOS 6581 · CIA-Timing · 4:58,5 min</strong>. Init <code>$7000</code>, Play <code>$742E</code>. Diese Playlist nutzt <em>Shades_filter_corrected.sid</em>. Hülsbeck erklärte später, dass der Filter seines C64 während der Komposition leicht danebenlag und ihm ein Vergleich mit anderen Geräten fehlte; Shades klang dadurch stärker bedämpft als beabsichtigt. Schon in der nächsten 64’er-Ausgabe nach dem Wettbewerb lieferte er ein kleines Korrekturprogramm nach. Die korrigierte HVSC-Fassung folgt seiner ursprünglichen Klangabsicht enger – <strong>kein Remix und keine spätere Neuaufnahme</strong>, sondern eine historisch dokumentierte Filterkorrektur desselben Stücks.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/Shades_filter_corrected.sid'),
        csdb(20462, 'Shades / 64’er Music Competition'),
        { label: 'Elektron: Chris-Hülsbeck-Interview', url: 'https://www.elektron.se/kulture/chris-hulsbeck' }
    ),
    "musicdisks/compilation-i.sid": museum(
        'CHRIS HÜLSBECK — COMPILATION I (1988/89)',
        `Ende der 80er begann die Ära der kommerziellen und halb-offiziellen C64-Musicdisks – Alben direkt für den Heimcomputer. In <strong>Compilation I</strong> versammelte <strong>Chris Hülsbeck</strong> vier eigenständige Kompositionen ohne Spielzwang: <em>Elladita</em>, <em>Time</em>, <em>Old Imagines</em> und <em>Trioly</em> (eine Anspielung auf die markanten Triolen-Läufe). Obwohl im Header 1989 steht, entstanden die Stücke laut Hülsbeck bereits im September und Oktober 1988.`,
        `<strong>PSID v2 · 4 Subsongs (Start 3)</strong>. Da Start-Subsong 3 aktiv ist, öffnet die Sammlung direkt mit <em>Old Imagines</em>. Alle vier Tracks zeigen Hülsbecks gereiften späten C64-Stil kurz vor seinem endgültigen Wechsel zum Amiga.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/Compilation_I.sid')
    ),
    "musicdisks/compilation-iii.sid": museum(
        'CHRIS HÜLSBECK — COMPILATION III (1988/89)',
        `1989 über A.U.D.I.O.S.-Entertainment erschienen, entstand <strong>Compilation III</strong> laut <strong>Chris Hülsbeck</strong> ebenfalls bereits im August und September 1988 – und beherbergt einen echten C64-Mythos: Die vier Stücke heißen <em>Moodolo</em>, <em>Try It Hard</em>, <em>Dreamlights</em> (das mit dem alten Arbeitstitel „Hurrican“ verknüpft ist) und <strong><em>The Deep</em></strong>. Letzteres wurde zwei Jahre später weltberühmt, als es als Highscore-Musik in Manfred Trenz’ <em>Turrican</em> landete!`,
        `<strong>PSID v2 · 4 Subsongs (Start 3)</strong>. Der Player startet auf Subsong 3 (<em>Dreamlights</em>), Subsong 4 liefert das berühmte <em>The Deep</em> in der ursprünglichen Musicdisk-Fassung.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/Compilation_III.sid'),
        csdbSid(13988, 'Compilation III')
    ),

    // =========================================================================
    // DEMOSCENE (1989–2024)
    // =========================================================================
    "demoscene/delta-tomas-danko.sid": museum(
        'TOMAS DANKO — DELTA REINTERPRETATION (1989)',
        `In den späten 80ern war es unter jungen schwedischen und europäischen Demoscene-Musikern ein beliebter Ritterschlag, die großen Vorbilder von Rob Hubbard neu zu interpretieren. <strong>Tomas Danko</strong> veröffentlichte 1989 diese knappe, druckvolle Hommage an Hubbards <em>Delta</em>: Der Einstieg zitiert direkt den Anfang von Philip Glass’ <em>Koyaanisqatsi</em>, bevor ab Sekunde 0:52 Dankos eigenes Cover des berühmten Abschnitts aus Hubbards Subsong 12 einsetzt.`,
        `<strong>PSID v2 · 1 Subsong · Länge 1:17</strong>. Ein wunderbares Zeitdokument dafür, wie Demoscene-Musiker Ende der 80er aus den großen kommerziellen C64-Vorbildern eigene Tracker- und Filter-Experimente formten.`
    ),
    "demoscene/radio-napalm.sid": museum(
        'PVCF — RADIO NAPALM (1995)',
        `Willkommen in der goldenen Mitte der 90er-Trackmo-Ära: Die niederländische C64-Party <strong>X’95</strong> gilt als Geburtsstunde der modernen Party-Kultur rund um die holländische Top-Gruppe Reflex – deren gleichnamige Trackmo <strong>Radio Napalm</strong> prompt den Demo-Wettbewerb gewann. <strong>Kai Walter (PVCF)</strong> lieferte dazu einen kühl-hypnotischen Techno-Soundtrack mit extrem markanten Filterfahrten, der perfekt zu den endlosen, rastergenauen Code-Effekten passte.`,
        `<strong>PSID v2 · 1 Subsong · Länge 4:28,098</strong>. Ein Lehrstück in <strong>Hardware-Limitierungen</strong>: PVCF komponierte im beliebten Demo-Tool <strong>DMC (Demo Music Creator)</strong>, das jedoch auf nur 16 Instrumenten-Slots beschränkt war – die charakteristisch „stufigen“ Filterbewegungen im ersten Part sind eine direkte Folge dieses Limits! Zudem entstand das Stück ursprünglich für den neueren <strong>MOS 8580</strong> (später erschien zusätzlich eine auf den 6581 abgestimmte Version).`,
        csdb(11665, 'Radio Napalm'),
        csdbSid(23582, 'Radio Napalm')
    ),
    "demoscene/edge-of-disgrace.sid": museum(
        'DANE — EDGE OF DISGRACE (2008)',
        `Einer der größten Donnerschläge der modernen C64-Demoscene: Auf der <strong>X’2008</strong> fegte Booze Design mit <strong>Edge of Disgrace</strong> alles vom Tisch und holte Platz 1 im Demo-Wettbewerb. Das Verrückteste daran: <strong>Stellan Andersson (Dane)</strong> stemmte nicht nur Code und Grafik mit, sondern komponierte im Alleingang auch den fast viertelstündigen, nahtlos durchlaufenden Demo-Soundtrack! Sogar Brad Fiedels <em>Terminator-2</em>-Motiv blitzt darin kurz auf.`,
        `<strong>PSID v2 · 16 Subsongs (Start 1)</strong>. Technisch ist dies ein echtes <strong>8580-R5-Meisterwerk</strong>: Subsong 1 spielt den kompletten, <strong>14:34 Minuten</strong> langen Trackmo-Score am Stück, während die Subsongs 2–16 als direkte Sprungmarken in die einzelnen Demo-Parts dienen. Volle Filter-Präzision, glasklare Drums und ein Groove, der jeden Effekt exakt auf den Frame trifft.`,
        csdb(72550, 'Edge of Disgrace')
    ),
    "demoscene/coma-light-13-tune-1.sid": museum(
        'FANTA — COMA LIGHT 13 / TUNE 1 (2012)',
        `Vier Jahre nach <em>Edge of Disgrace</em> folgte der nächste legendäre X-Party-Triumph: Die deutsche Gruppe Oxyron gewann am 28. Oktober 2012 auf der <strong>X’2012</strong> mit <strong>Coma Light 13</strong> (nach langer Serie kultiger <em>Coma-Light</em>-Teile) den ersten Platz. <strong>Alexander Rotzsch (Fanta)</strong> eröffnete die fünfteilige Demo-Musik mit diesem augenzwinkernden 38-Sekunden-Opener – einer direkten musikalischen Verneigung vor Danes erstem <em>Edge-of-Disgrace</em>-Part.`,
        `<strong>PSID v2 · 1 Subsong · Länge 0:38</strong>. Abgestimmt auf den kristallklaren <strong>MOS 8580</strong>, funktioniert Tune 1 als kurzes musikalisches „Hallo“ zwischen zwei der einflussreichsten C64-Demos des 21. Jahrhunderts.`,
        deepsid('/MUSICIANS/F/Fanta/Coma_Light_13_tune_1.sid'),
        { label: 'Oxyron: Coma Light 13', url: 'https://www.oxyron.de/html/demos.html' },
        csdb(112378, 'Coma Light 13')
    ),
    "demoscene/playhorse.sid": museum(
        'ASSEMBLY 2012 — CONSERVATIVE MEGADEMO / PLAYHORSE',
        `Finnischer Szenewitz in Höchstform: Pers’ Wastaiset Produktiot (PWP) traten auf der riesigen <strong>Assembly Summer 2012</strong> in der plattformübergreifenden <em>Oldskool Demo Competition</em> an – und holten mit ihrer lediglich <strong>9.367 Bytes</strong> großen Polit-Satire <strong>Conservative Megademo</strong> sensationell Platz 1! Code und Design stammten von <strong>Viznut</strong>, die Grafik teilten sich ccr, parkitus und Viznut, und die treibende Musik <strong>Playhorse</strong> kam von <strong>Paavo Pessi (Ilmarque)</strong>. Der Gag der Demo: absichtlich eingebaute Grafik- und Sound-Glitches als bissiger Kommentar.`,
        `<strong>PSID v2 · 2 Subsongs (PAL/6581, Start 1)</strong>. Genau die Glitch-Geschichte erklärt die zwei Subsongs: Subsong 1 (1:58) ist die hochgepitchte, schnellere Demo-Fassung, während Subsong 2 (2:33) Ilmarques unberührtes, langsameres Original bewahrt. Load und Init sitzen bei <code>$3FF0</code>, Replay bei <code>$4003</code>.`,
        csdb(110508, 'Conservative Megademo'),
        csdbSid(47820, 'Playhorse')
    ),
    "demoscene/comaland-100-facetime.sid": museum(
        'MAGNAR HARESTAD — COMALAND 100% / FACETIME (2015)',
        `Als sich die schwedischen Legenden Censor Design und die deutschen Hardware-Magier von Oxyron zusammentaten, entstand <strong>Comaland</strong>: Sieger der X’2014 und am 20. Juni 2015 auf der Nordlicht als gefixte Finalversion <strong>Comaland 100%</strong> veröffentlicht. Neben Tracks von dEViLOCk und Fanta steuerte der Norweger <strong>Magnar Harestad</strong> den unvergesslichen Endpart <strong>FaceTime (v.0.2.7)</strong> bei – komplett mit glasklar abgemischten Sprachsamples über treibendem SID-Groove.`,
        `<strong>RSID v2 · 1 Subsong · Länge 6:02,201</strong>. Der <strong>RSID-Container</strong> garantiert exaktes Interrupt- und CIA-Timing, damit die eingebetteten Sprachsamples synchron über alle drei laufenden Musikstimmen geschoben werden können.`,
        demozoo(140070, 'Comaland 100%'),
        csdb(139278, 'Comaland 100%')
    ),
    "demoscene/nine-nights-from-the-black-moon.sid": museum(
        'ASSEMBLY 2020 — FANTOMAS / NINE NIGHTS FROM THE BLACK MOON',
        `Entstanden an einem finnischen Sommerabend 2020 auf der Veranda von Musiker <strong>Jani Joeli (Jojeli)</strong>, als Coder <strong>Adder</strong> kurzentschlossen per Nachricht vorschlug, doch schnell eine neue Demo für die Assembly Online 2020 zu bauen: Mit Grafiker <strong>Aomeba</strong> im Boot gewannen Siesta prompt die <em>Oldskool Demo Competition</em>! Der poetische Titel <strong>Nine Nights from the Black Moon</strong> stammt aus alter finnischer Folklore: Birkenzweige für den Saunabesen (<em>Vihta</em>) schneidet man demnach genau neun Nächte nach Neumond, damit die Blätter beim Saunieren nicht abfallen.`,
        `<strong>PSID v2 · 1 Subsong · PAL/8580 · Länge 4:38,985</strong>. Ein moderner, straff durchproduzierter Demo-Track (<code>$1000</code> Init/Load, <code>$1003</code> Play), der zeigt, wie warm und druckvoll zeitgenössische Tracker-Kompositionen auf dem <strong>MOS 8580</strong> klingen.`,
        csdb(196684, 'Fantomas'),
        csdbSid(58136, 'Nine Nights from the Black Moon')
    ),
    "demoscene/scroll-of-antonius.sid": museum(
        'ASSEMBLY 2023 — THE SCROLL OF ANTONIUS',
        `Ein augenzwinkernder Szenegruß mit ordentlich Verspätung: Fairlight-Coder <strong>Trident</strong> erklärte die Story hinter <strong>The Scroll of Antonius</strong> damit, dass die befreundete Gruppe <em>Padua</em> in früheren Demos versehentlich vergessen worden war – also spann er um sie gleich ein ganzes Fantasie-Epos rund um eine Schriftrolle aus dem 13. Jahrhundert und eine geheimnisvolle Flüssigkeit voller Demoscene-Energie. Zusammen mit Grafiker <strong>Soya</strong>, <strong>tNG</strong> (Charset/DirArt) und SID-Musiker <strong>Figge Wasberger (Fegolhuzz)</strong> reichte das auf der Assembly Summer 2023 souverän für Platz 1 der <em>Oldskool Demo Competition</em>.`,
        `<strong>PSID v2 · 1 Subsong · PAL/8580 · Länge 3:04,940</strong>. Klassisches Standard-Layout (Load/Init <code>$1000</code>, Play <code>$1003</code>) für den <strong>MOS 8580</strong> mit modernen Demo-Arpeggios, straffer Lead-Führung und breiten Akkorden.`,
        csdb(234200, 'The Scroll of Antonius'),
        csdbSid(62736, 'The Scroll of Antonius')
    ),
    "demoscene/transcend-the-game.sid": museum(
        'ASSEMBLY 2024 — TRANSCEND THE GAME',
        `Die finnische One-Man-Show der Assembly Summer 2024: <strong>Ville-Matias Heikkilä (Viznut)</strong> – in der Computerkunstszene berühmt als Erfinder von <strong>Bytebeat</strong> (Musik aus winzigen mathematischen C-Einzeilern) sowie für seine extrem minimalistischen VIC-20-Demos – gewann mit <strong>Transcend the Game</strong> für Pers’ Wastaiset Produktiot (PWP) die <em>Oldskool Demo Competition</em> im Alleingang (Code, Grafik und Musik aus einer Hand, unter 32 KB als C64-Onefiler!). Damit ist es der jüngste C64-Gesamtsieg in der Assembly-Oldskool-Reihe.`,
        `<strong>PSID v2 · 1 Subsong · PAL/6581</strong>. Ein handgefertigter Direct-Rip direkt aus dem Original-Onefiler: Load und Init sitzen unkonventionell weit unten im RAM bei <code>$0400</code>, der 6510-Replay bei <code>$0403</code> (Musikdaten von <code>$0400–$0AFF</code>). Minimalistischer, kantiger 6581-Eigenbau ohne dicken Tracker-Overhead.`,
        demozoo(354251, 'Transcend the Game'),
        csdb(244634, 'Transcend the Game'),
        { label: 'Pouët: Transcend the Game', url: 'https://www.pouet.net/prod.php?which=97441' }
    ),

    // =========================================================================
    // WAVE 3 — GAMES
    // =========================================================================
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
        `<strong>17 Subsongs · Hauptstück ca. 3:38</strong> in Hubbards eigenem Replay. Wer seinen Werdegang hören will, fängt hier an.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Thing_on_a_Spring.sid'),
        { label: 'Wikipedia: Rob Hubbard', url: 'https://en.wikipedia.org/wiki/Rob_Hubbard' }
    ),
    "games/yie-ar-kung-fu.sid": museum(
        'MARTIN GALWAY — YIE AR KUNG-FU (1985)',
        `Imagine brachte Konamis Prügel-Automaten auf den C64, und <strong>Martin Galway</strong> übersetzte die Automatenmusik von <strong>Miki Higashino</strong> in SID-Sprache. In der Fan-Abstimmung zu den HVSC-Top-100 (2000) ist das Stück vertreten.`,
        `<strong>19 Subsongs (Start 19) · Hauptstück 9:00</strong>. Ein ganzer Automatenabend in einer Datei: Gegnerwechsel und Game Over haben eigene Nummern.`,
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
        `<strong>13 Subsongs · Hauptstück 5:41</strong>. Langes Titelstück, daneben Jingles und Effekte.`,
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
        `<strong>11 Subsongs (Start 2) · Subsong 1: 16:42</strong> in Hubbards Replay. Das lange Stück ist der erste Subsong; die Datei startet mit dem kürzeren Titelthema auf Subsong 2.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Knucklebusters.sid'),
        { label: 'Wikipedia: Rob Hubbard', url: 'https://en.wikipedia.org/wiki/Rob_Hubbard' }
    ),
    "games/trap.sid": museum(
        'BEN DAGLISH — TRAP (1986)',
        `Alligatas <em>Trap</em> gehört zu den Stücken, für die man <strong>Ben Daglish</strong> (1966–2018) bis heute kennt, neben <em>The Last Ninja</em> und <em>Deflektor</em>.`,
        `<strong>2 Subsongs · 9:46 / 0:11 · MOS 6581 · PAL</strong> in gut 4 KB.`,
        deepsid('/MUSICIANS/D/Daglish_Ben/Trap.sid'),
        csdbSid(10359, 'Trap'),
        { label: 'Wikipedia: Ben Daglish', url: 'https://en.wikipedia.org/wiki/Ben_Daglish' }
    ),
    "games/driller.sid": museum(
        'MATT GRAY — DRILLER (1987)',
        `Incentives <em>Driller</em> führte die Freescape-Engine ein: begehbares 3D auf einem 8-Bitter. <strong>Matt Grays</strong> Titelstück wurde selbst ein Klassiker und erreichte in der HVSC-Fan-Abstimmung 2000 Platz 54.`,
        `<strong>2 Subsongs · 8:41 / 10:21 · MOS 6581</strong>. Zwei lange, düstere Stücke, die Geduld belohnen.`,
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
        `<strong>12 Subsongs · Hauptstück 6:17 · MOS 6581 · PAL</strong>. Drei SID-Stimmen mit Orchester-Ambitionen, dazu kurze Jingles und Effekte.`,
        deepsid('/MUSICIANS/J/Joseph_Richard/Barbarian.sid'),
        { label: 'Wikipedia: Barbarian', url: 'https://en.wikipedia.org/wiki/Barbarian:_The_Ultimate_Warrior' }
    ),
    "games/skate-or-die-intro.sid": museum(
        'ROB HUBBARD — SKATE OR DIE, INTRO (1987)',
        `Electronic Arts holte <strong>Hubbard</strong> aus England, damit er die Titelmusik schreibt, und bekam eine verzerrte E-Gitarre aus dem C64: Rock-Samples auf einem Chip, der dafür nie gedacht war.`,
        `<strong>1 Subsong · RSID v2 · Play $0000 · Samples über das Lautstärkeregister</strong>. Der Trick lebt von einer Eigenheit des 6581, auf einem unmodifizierten 8580 geht er weitgehend verloren. Für NTSC geschrieben, Header „PAL &amp; NTSC“: Der Player spielt PAL, also etwas langsamer; den eigenen Interrupt übernimmt der Exact-Core.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/Skate_or_Die_intro.sid'),
        csdbSid(14349, 'Skate or Die (intro)'),
        { label: 'C64-Wiki', url: 'https://www.c64-wiki.com/wiki/Skate_or_Die!' }
    ),
    "games/times-of-lore.sid": museum(
        'MARTIN GALWAY — TIMES OF LORE (1988)',
        `Für Origins Rollenspiel-Abenteuer tauschte <strong>Martin Galway</strong> Arcade-Krawall gegen Mittelalter: Stücke, die nach Lagerfeuer und Landstraße klingen.`,
        `<strong>11 Subsongs · Titel 7:40</strong>. Dichter, mehrstimmig wirkender Satz aus nur drei Stimmen.`,
        deepsid('/MUSICIANS/G/Galway_Martin/Times_of_Lore.sid')
    ),
    "games/tetris.sid": museum(
        'WALLY BEBEN — TETRIS (1988)',
        `Während die Steine fallen, spielt <strong>Wally Beben</strong> etwas ganz anderes als den späteren Game-Boy-Ohrwurm: ein düsteres, langsam wachsendes Epos von rund 26 Minuten, eine der längsten SID-Kompositionen. Die SID-Fans wählten es 2000 in die HVSC-Top-100.`,
        `<strong>RSID v2 · 1 Subsong · 25:42 · MOS 6581</strong>. Ein einziger langer Durchlauf, ein Härtetest für jeden Player.`,
        deepsid('/MUSICIANS/B/Beben_Wally/Tetris.sid'),
        { label: 'C64-Wiki: Tetris', url: 'https://www.c64-wiki.com/wiki/Tetris' }
    ),

    // =========================================================================
    // WAVE 2 — GAMES
    // =========================================================================
    "games/international-karate.sid": museum(
        'ROB HUBBARD — INTERNATIONAL KARATE (1986)',
        `Bevor System 3 mit <em>The Last Ninja</em> und <em>IK+</em> Weltgeschichte schrieb, landete Programmierer Archer Maclean 1986 mit <strong>International Karate</strong> den großen Durchbruch – auch dank <strong>Rob Hubbard</strong>. Statt kurzer Kampf-Jingles legte Hubbard ein fast elfminütiges, meditatives Fernost-Epos vor, das sich immer wieder neu aufbaut. Im Zentrum zitiert er berührend Ryuichi Sakamotos berühmtes Klaviermotiv aus <em>Merry Christmas, Mr. Lawrence</em>, verwebt es aber nahtlos mit eigenen, geheimnisvollen Synth-Passagen.`,
        `<strong>1 Subsong · 10:45 Minuten · MOS 6581</strong>. Ein Meisterstück der Dynamik auf drei Kanälen: Statt permanent Vollgas zu geben, lässt Hubbard bewusst Luft zwischen den Tönen. Weiche Dreieck- und Puls-Koto-Klänge wechseln sich mit trockenen Noise-Perkussion-Einwürfen und schneidenden 6581-Filterbögen ab – ein Track, der beweist, wie filmisch ein 8-Bit-Chip ohne Samples klingen kann.`,
        deepsid('/MUSICIANS/H/Hubbard_Rob/International_Karate.sid')
    ),
    "games/mutants.sid": museum(
        'FRED GRAY — MUTANTS (1987)',
        `Neben Rob Hubbard und Martin Galway gehört <strong>Fred Gray</strong> zu den prägendsten britischen SID-Pionieren der 80er – berühmt für seine Arbeit bei Imagine und Denton Designs. Bei Oceans abstraktem Sci-Fi-Shooter <strong>Mutants</strong> verhalf Gray einem eher minimalistischen Pixel-Spiel zu einer gigantischen akustischen Bühne: Das Hauptstück beginnt mit einem lässigen, fast schwerelosen Groove, bevor es nach rund einer Minute plötzlich in eine breite, elegische Weltraum-Hymne explodiert – nicht umsonst Platz 13 in der großen HVSC-Top-100.`,
        `<strong>2 Subsongs · MOS 6581</strong>. Fred Gray selbst bezeichnete <strong>Mutants</strong> rückblickend augenzwinkernd als Teil seiner <em>„Ringmodulatorphase“</em>: Durch gezielte <strong>Ringmodulation</strong> und fein modulierte Pulsweiten erschafft er schimmernde, leicht metallische Sternennebel-Flächen, die sich markant vom typischen Arpeggio-Brei vieler Zeitgenossen abheben.`,
        deepsid('/MUSICIANS/G/Gray_Fred/Mutants.sid')
    ),
    "games/deflektor.sid": museum(
        'BEN DAGLISH — DEFLEKTOR (1987)',
        `Vortex Softwares Laser-Spiegel-Knobelei <strong>Deflektor</strong> (veröffentlicht über Gremlin Graphics) bekam von <strong>Ben Daglish</strong> einen der eingängigsten Ohrwürmer seiner gesamten Karriere – und die Entstehungsgeschichte ist pure Nerd-Folklore: Daglish verriet in einem Interview, dass der komplette Track eigentlich nur aus einem einzigen Grund existiert: <em>„Weil ich endlich herausgefunden hatte, wie man auf dem SID einen richtig guten Cowbell-Sound programmiert – also habe ich das ganze Stück rund um diese Cowbell herumgeschrieben!“</em>`,
        `<strong>MOS 6581</strong>. Bemerkenswert ist auch Daglishs Arbeitsweise: Selbst als längst komfortable Tracker aufkamen, nutzte er am liebsten einen schlichten <strong>Texteditor</strong>, um Notendaten direkt für seinen Maschinensprache-Driver einzutippen – für maximale Kontrolle über jede einzelne Frame-Veränderung, Hüllkurve und eben jene unvergleichliche 6581-Kuhglocke.`,
        deepsid('/MUSICIANS/D/Daglish_Ben/Deflektor.sid')
    ),
    "games/cybernoid.sid": museum(
        'JEROEN TEL — CYBERNOID (1988)',
        `Bevor <em>Cybernoid II</em> erschien, setzte Hewson Consultants mit <strong>Cybernoid: The Fighting Machine</strong> (programmiert von Raffaele Cecco) Anfang 1988 einen visuellen und musikalischen Meilenstein. Der damals 16-jährige <strong>Jeroen Tel</strong> lieferte einen fast siebenminütigen Soundtrack ab, der die perfekte Balance aus heroischer Arcade-Action und niederländischer Elektronik-Kühle traf – Platz 9 der großen HVSC-Allzeit-Charts und später sogar in Orchester-Fassungen wie <em>RUN 10</em> (Ricciotti Ensemble) verewigt.`,
        `<strong>MOS 6581</strong>. Im frühen <strong>Maniacs-of-Noise-Player</strong> demonstriert Tel sein Gespür für druckvolle Synth-Bässe, präzise abgestimmte Noise-Snares und langgezogene, singende Lead-Linien mit punktgenauem Portamento und Vibrato.`,
        deepsid('/MUSICIANS/T/Tel_Jeroen/Cybernoid.sid')
    ),
    "games/r-type.sid": museum(
        'CHRIS HÜLSBECK & RAMIRO VACA — R-TYPE (1988)',
        `Nachdem Manfred Trenz und Andreas Escher mit <em>Katakis</em> bewiesen hatten, dass sie Irem’s Arcade-Überhit <em>R-Type</em> technisch auf den C64 stemmen können, engagierte Publisher Activision das deutsche Duo kurzerhand für die offizielle Portierung. Auch musikalisch entstand ein deutsches Dream-Team: <strong>Chris Hülsbeck</strong> steuerte ein komplett eigenes, hymnisches Titelthema bei, während <strong>Ramiro Vaca</strong> und Hülsbeck Masato Ishizakis düstere Arcade-Stage-Themes (darunter <em>Battle Theme</em> und <em>Monster Beat</em>) meisterhaft auf den SID übertrugen.`,
        `<strong>14 Subsongs · MOS 6581</strong>. Vom treibenden Titelthema über die atmosphärischen Stage-1- bis Stage-7-Loops bis hin zum Siegesstück <em>Like a Hero</em> zeigt der 14-Subsong-Score das ganze Repertoire des späten 80er-Rainbow-Arts-Sounds – straffe Arpeggio-Akkorde, schneidende Leads und wuchtige Filter-Bässe.`,
        deepsid('/MUSICIANS/H/Huelsbeck_Chris/R-Type.sid')
    ),

    // =========================================================================
    // WAVE 2 — DEMOSCENE
    // =========================================================================
    "demoscene/the-alibi.sid": museum(
        'LAXITY — THE ALIBI (1989/90)',
        `Kaum ein Name steht so sehr für die dänische Demoscene-Goldära rund um <em>Vibrants</em> und die <em>Maniacs of Noise</em> wie <strong>Thomas Egeskov Petersen (Laxity)</strong>. <strong>The Alibi</strong> gehört zu den legendärsten Demo-SIDs der Jahrhundertwende 1989/90 – berühmt für seinen unwiderstehlichen Funk-Groove und einen herrlich schrägen Zufall der Musikgeschichte: Fast zeitgleich komponierte der Niederländer Ronny (<em>Audial Arts</em>) sein Stück <em>Wave Goodbye</em> mit verblüffend ähnlichem Klang und identischem Melodie-Einstieg, obwohl keiner der beiden den Track des anderen kannte. Später schuf JCH (Jens-Christian Huus) davon sogar eine Kult-Umsetzung für AdLib/SoundBlaster.`,
        `<strong>MOS 6581</strong>. Ein Lehrstück in dänischer <strong>6581-Klangästhetik</strong>: knackigste Slap-Synth-Bässe, extrem geschmeidige Pulsweiten-Leads und genau das richtige Maß an schwingenden Arpeggios, das bis heute in „Best-of-SID“-Listen ganz oben steht.`,
        deepsid('/MUSICIANS/L/Laxity/Alibi.sid')
    ),
    "demoscene/second-reality-part-1.sid": museum(
        'KB / SMASH DESIGNS — SECOND REALITY 64 / PART 1 (1997)',
        `1993 erschütterte Future Crews MS-DOS-Demo <em>Second Reality</em> die PC-Welt – vier Jahre später wagten die deutschen Gruppen <strong>Smash Designs</strong> und <strong>The Obsessed Maniacs</strong> das scheinbar Unmögliche: eine liebevolle, technisch irrwitzige <strong>C64-Portierung auf zwei Diskettenseiten</strong>! Auf <strong>The Party 1997</strong> räumte das Werk von AEG, DCP, Idefix und Musiker <strong>Tammo Hinrichs (kb)</strong> souverän Platz 1 im C64-Demo-Wettbewerb ab. kb – später Mitbegründer der PC-Demo-Legende <em>Farbrausch</em> – fängt die Seele von Purple Motions und Skavens PC-Soundtrack erstaunlich präzise auf drei Stimmen ein.`,
        `<strong>Teil 1 von 4</strong>. Während HVSC den gesamten Soundtrack in vier separate Parts aufteilt (die Teile 2 und 3 existieren dort wegen komplexer Demo-Timing-Tricks zusätzlich als spezielle <code>_PSID</code>-Anpassungen), liefert Part 1 den ikonischen Einstieg zwischen treibendem Techno-Drive und kühler Demo-Atmosphäre.`,
        deepsid('/MUSICIANS/K/KB/2nd_Reality_part_1.sid'),
        csdb(908, 'Second Reality 64')
    ),
    "demoscene/fanta-in-space.sid": museum(
        'FANTA — FANTA IN SPACE (2008)',
        `2008 sorgte <strong>Alexander Rotzsch (Fanta)</strong> mit <strong>Fanta in Space</strong> für ein besonders extremes C64-Klangexperiment. Das Stück nutzt <strong>SounDemoNs</strong> revolutionäre 8-Bit-Digi-Routine aus <em>Vicious SID</em>. Dieselbe Technik bildete auch eine wichtige Grundlage für spätere Arbeiten wie Mahoneys <em>c64mp3</em> und das Echtzeit-Effekt-Monster <strong>Cubase64</strong> (X’2010).`,
        `<strong>RSID v2 · Hardcore-Emulations-Stresstest!</strong> Statt des klassischen verrauschten 4-Bit-<code>$D418</code>-Tricks kombiniert diese Technik präzise getimte <strong>Frequenzmodulations- und Pulsweiten-Tricks</strong>: Gleichzeitig laufen <strong>vier 8-Bit-Sample-Kanäle plus zwei reguläre SID-Synth-Kanäle</strong> – und sowohl Samples als auch Synth-Stimmen lassen sich durch den analogen SID-Filter schicken.`,
        deepsid('/MUSICIANS/F/Fanta/Fanta_in_Space.sid'),
        { label: 'Mahoney: Cubase64 White Paper', url: 'https://www.livet.se/mahoney/cubase64' }
    ),
    "demoscene/a-mind-is-born.sid": museum(
        'LINUS ÅKESSON (LFT) — A MIND IS BORN (2017)',
        `Das vielleicht faszinierendste Exponat dieses Museums: Auf der <strong>Revision 2017</strong> trat der schwedische Hardware-Künstler und Demoscener <strong>Linus Åkesson (lft)</strong> mangels eigener 256-Byte-Kategorie einfach im <em>Oldskool-4K-Intro</em>-Wettbewerb an – und schlug mit einem ausführbaren C64-Programm von exakt <strong>256 Bytes</strong> die gesamte Konkurrenz auf Platz 1! Aus weniger Maschinencode, als dieser Absatz Buchstaben hat, generiert der C64 in Echtzeit Grafik <em>und</em> einen kompletten 64-taktigen Techno-/Ambient-Track.`,
        `<strong>380 Bytes (HVSC-SID) · 112,5 BPM · 60-Hz-Timer-Interrupt</strong>. Die 3 SID-Stimmen sind genial verteilt: <strong>Stimme 1</strong> übernimmt Kick und Bass, <strong>Stimme 2</strong> erzeugt die sich entwickelnde Melodie per <strong>Linear-Feedback-Shift-Register (LFSR)</strong>, und <strong>Stimme 3</strong> spielt eine Fläche, die auf jedem Viertelschlag abgesenkt wird und so echte <strong>Side-Chain-Kompression</strong> imitiert! Nach Takt <code>$40</code> schaltet der Code Bildschirm und SID-Lautstärke ab und verharrt anschließend absichtlich in der Endlosschleife <code>JMP $0048</code>; die HVSC-Länge umfasst noch den kurzen analogen Ausklang.`,
        deepsid('/MUSICIANS/L/Lft/A_Mind_Is_Born.sid'),
        { label: 'Linus Åkesson: A Mind Is Born', url: 'https://www.linusakesson.net/scene/a-mind-is-born/' }
    ),

    // =========================================================================
    // TECHNIK / TESTSUITE
    // =========================================================================
    "tests/sid-emulation-test.sid": museumCustom(
        'CHIPTUNES FANTASY — SID EMULATION TEST SUITE',
        `Kein Spiel, keine Demo – sondern das Stethoskop für den Emulator: Diese speziell für <em>Chiptunes Fantasy</em> gebaute <strong>PSID-v2-Diagnosedatei</strong> macht auf einen Durchgang hör- und messbar, wie sauber ein Web-Audio- oder JavaScript-SID-Kern arbeitet.`,
        `<strong>PSID v2 · 1 Subsong · 91,72 Sekunden Loop</strong>. Die Testsuite feuert gezielte Register-Stresstests ab: 8 Wellenform- und Wire-AND-Kombinationen über 5 Frequenzstufen, 5 ADSR-Hüllkurven-Profile inklusive Release-Phase, Filter-Modi (Lowpass/Bandpass/Highpass) mit variierender Cutoff- und Resonanz-Steilheit sowie Zwei-Oszillator-Tests für <strong>Hard Sync</strong> und <strong>Ringmodulation</strong>.`
    )
};