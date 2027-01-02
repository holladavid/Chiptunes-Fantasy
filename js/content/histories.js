// === js/content/histories.js ===
// Die Geschichten hinter den Techniken. Der Schlüssel ist eine Technik aus techniques.js oder, wenn eine
// einzelne Demo selbst Geschichte schrieb, ein Effekt aus effects.js.
//
// Jede Angabe sagt, wie sicher sie ist (die drei Stufen erklärt js/app/effect-history.js), und nennt ihre
// Quellen. Nur „open“ darf ohne auskommen, denn dort steht, was wir nicht gefunden haben. Was wir dafür
// gelesen und was wir weggelassen haben, steht in doc/museum/effect-sources.md. Die Geschichten stehen in der
// Reihenfolge ihrer ältesten Spur.

export const sources = {
    amigaInc: { title: 'Gary Oberbrunner: Mitschrift des Vortrags von RJ Mical', url: 'https://ftp.icm.edu.pl/packages/aminet/misc/antiq/AmigaInc.txt' },
    boingTrick: { title: 'Hacker News: Wie die Boing-Demo funktioniert', url: 'https://news.ycombinator.com/item?id=12330689' },
    botz: { title: 'Daniel Botz: Demos zum Buch „Kunst, Code und Maschine“', url: 'https://www.danielbotz.de/demos2.html' },
    bouma: { title: 'Frans Bouma: C# Rotozoomer', url: 'https://github.com/FransBouma/CSRotoZoomer' },
    c64WikiDemo: { title: 'C64-Wiki: Demo', url: 'https://www.c64-wiki.com/wiki/Demo' },
    c64WikiTimetable: { title: 'C64-Wiki: Timetable of C64 demos', url: 'https://www.c64-wiki.com/wiki/Timetable_of_C64_demos' },
    carre: { title: 'Arnaud Carré: Graphics Tricks from Boomers', url: 'https://arnaud-carre.github.io/2024-09-08-4ktribute/' },
    compute: { title: 'COMPUTE! 21, Februar 1982: Put A Rainbow In Your Atari', url: 'https://atarimagazines.com/compute/issue21/Put_A_Rainbow_In_Your_Atari.php' },
    copperDirEinen: { title: 'Pouët: Copper dir einen', url: 'https://www.pouet.net/prod.php?which=14580' },
    crackIntros: { title: 'Reunanen, Wasiak, Botz: Crack Intros, 2015', url: 'https://ijoc.org/index.php/ijoc/article/download/3731/1345/14892' },
    csdbSodan: { title: 'CSDb: Sodan', url: 'https://csdb.dk/scener/?id=1817' },
    farquhar: { title: 'Dave Farquhar: Amiga’s debut demonstration at CES, 1984', url: 'https://dfarq.homeip.net/amigas-debut-demonstration-at-ces-1984/' },
    fenarinarsa: { title: 'fenarinarsa: Zur Geschichte des Rotozoomers', url: 'https://shelter.moe/@fenarinarsa/109426831413792185' },
    fifthDream: { title: 'Pouët: Fifth Dream Reprise', url: 'https://www.pouet.net/prod.php?which=26551' },
    filfreJune: { title: 'Jimmy Maher: The 68000 Wars, Part 2', url: 'https://www.filfre.net/2015/04/the-68000-wars-part-2-jack-is-back/' },
    filfreLorraine: { title: 'Jimmy Maher: The 68000 Wars, Part 1', url: 'https://www.filfre.net/2015/03/the-68000-wars-part-1-lorraine/' },
    glenzName: { title: 'Pouët: Noobish question', url: 'https://www.pouet.net/topic.php?which=6723' },
    intuition: { title: 'Demozoo: Intuition', url: 'https://demozoo.org/groups/11451/' },
    juul: { title: 'Jesper Juul: Too Much Fun, Kapitel 3', url: 'https://jesperjuul.net/c64/3/' },
    megademo: { title: 'Pouët: Megademo von Dragons', url: 'https://www.pouet.net/prod.php?which=3841' },
    megademo3: { title: 'WHDLoad: Megademo 3 von Alcatraz', url: 'https://whdload.de/demos/Alcatraz_Megademo3.html' },
    megademo8: { title: 'Pouët: Megademo 8 von Kefrens', url: 'https://www.pouet.net/prod.php?which=5088' },
    muffinlabs: { title: 'Muffinlabs: Starfield', url: 'https://muffinlabs.com/screensavers/2-stars/' },
    nishiran: { title: 'Pouët: Nishiran Preversion', url: 'https://www.pouet.net/prod.php?which=17731' },
    notableGlenz: { title: 'Pouët: Notable Glenz', url: 'https://www.pouet.net/topic.php?which=11829' },
    pouetEffects: { title: 'Pouët: A list of oldschool demoeffects', url: 'https://www.pouet.net/topic.php?which=7523&page=3' },
    pouetTimeline: { title: 'Pouët: Timeline of demo effects', url: 'https://www.pouet.net/topic.php?which=9413' },
    radwar: { title: 'Demozoo: Radwar Enterprises', url: 'https://demozoo.org/groups/6158/' },
    realtimeZoomer: { title: 'Demozoo: Realtime Zoomer', url: 'https://demozoo.org/productions/116611/' },
    recollectionFirsts: { title: 'Recollection: World Firsts and Records', url: 'https://www.atlantis-prophecy.org/recollection/?load=world_of_demos' },
    recollectionNetherlands: { title: 'Recollection: Cracker’s Map, The Netherlands', url: 'https://www.atlantis-prophecy.org/recollection/?load=crackers_map&country=netherlands' },
    recollectionSurvey: { title: 'Recollection: Survey', url: 'https://www.atlantis-prophecy.org/recollection/?load=online_issues&issue=1&sub=article&id=17' },
    starRaiders: { title: 'Wikipedia: Star Raiders', url: 'https://en.wikipedia.org/wiki/Star_Raiders' },
    starRaidersCode: { title: 'Lorenz Wiest: Reverse Engineering Star Raiders', url: 'https://mcfp.felk.cvut.cz/publicDatasets/pocorgtfo/contents/articles/13-02.pdf' },
    starRaidersStores: { title: 'Academic Kids: Star Raiders', url: 'https://academickids.com/encyclopedia/index.php/Star_Raiders' },
    stNews: { title: 'ST NEWS: The history of demo programming on the ST', url: 'https://st-news.com/issues/st-news-volume-7-issue-3/reviews/the-st-demo-scene-a-history' },
    stunner: { title: 'Scoopex: Stunner Dentro', url: 'https://www.scoopex1988.org/stunner-dentro.html' },
    syntaxTerror: { title: 'Pouët: Syntax Terror', url: 'https://www.pouet.net/prod.php?which=498' },
    techTech: { title: 'Pouët: TechTech', url: 'https://www.pouet.net/prod.php?which=4445' },
    unlimitedBobs: { title: 'Pouët: Unlimited Bobs', url: 'https://www.pouet.net/prod.php?which=107244' },
    vectorballs: { title: 'Pouët: Liste „Vectorballs“', url: 'https://www.pouet.net/lists.php?which=288' },
    wikipediaPlasma: { title: 'Wikipedia: Plasma effect', url: 'https://en.wikipedia.org/wiki/Plasma_effect' },
    worldOfCommodore: { title: 'Pouët: World of Commodore', url: 'https://www.pouet.net/prod.php?which=2938' }
};

export const histories = {
    starfield: {
        lead: 'Der älteste Effekt in diesem Museum kommt nicht aus einer Demo, sondern aus dem Fernsehen.',
        entries: [
            {
                when: '1967',
                certainty: 'told',
                text: 'Für die Serie Star Trek malt man schwarze Sterne auf weißen Grund und setzt sie in der Kopiermaschine hinter das Raumschiff. Das Magazin American Cinematographer erklärt den Trick im Oktober 1967.',
                sources: ['muffinlabs']
            },
            {
                when: '1979 oder 1980',
                certainty: 'proven',
                text: 'In „Star Raiders“ für die neuen Heimcomputer von Atari fliegen einem die Sterne räumlich entgegen. Doug Neubauer schreibt es 1979, angeregt von Star Trek und Star Wars. In der Kurve dreht sich jeder Stern mit, und für diese Drehung braucht er keine einzige Multiplikation. In den Handel kommt das Spiel je nach Quelle noch 1979 oder erst im März 1980.',
                sources: ['starRaidersCode', 'starRaiders']
            },
            {
                when: 'Anfang der 80er',
                certainty: 'told',
                text: 'Auf Messen stehen die Leute Schlange, und in den Läden läuft das Sternenfeld des Spiels als Blickfang. Es zeigt, was der Rechner kann. Genau genommen ist das schon eine Demo.',
                sources: ['starRaiders', 'starRaidersStores']
            },
            {
                when: 'Anfang der 90er',
                certainty: 'told',
                text: 'Als Bildschirmschoner von Windows fliegen die Sterne durch Büros in aller Welt. Microsoft nennt das eine „Simulation“.',
                sources: ['muffinlabs']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Welche Demo der Szene als erste durch die Sterne flog. Der Effekt war wohl so selbstverständlich, dass es niemand aufgeschrieben hat.',
                sources: []
            }
        ]
    },
    'raster-bars': {
        lead: 'Die Idee ist älter als die Demoszene. Wer sie als Erster in eine Demo gesteckt hat, ist offen.',
        entries: [
            {
                when: 'Februar 1982',
                certainty: 'proven',
                text: 'Fred und Doug Tedsen zeigen im Magazin COMPUTE!, wie ein Heimcomputer von Atari in jeder Rasterzeile die Farbe wechselt. Ihr Regenbogen wandert durchs Bild, hinauf und wieder hinunter.',
                sources: ['compute']
            },
            {
                when: '1986',
                certainty: 'proven',
                text: 'Das früheste datierte Intro mit Rasterzeilen, das wir gefunden haben, stammt vom 28. Januar, von der Swedish Cracking Crew auf dem C64. Später im Jahr zeigt das Intro „Dynamic Duo“ Balken, die wie Rohre aus Metall aussehen.',
                sources: ['c64WikiDemo', 'crackIntros']
            },
            {
                when: '1987',
                certainty: 'told',
                text: 'Graham aus der C64-Szene erinnert sich: Viele färbten damit jetzt ihre Lauftexte, aber es sah unsauber aus, weil kaum jemand das Timing des VIC-II verstand. Wer saubere Balken wollte, musste es lernen, und aus diesem Wissen entstand vieles, was danach kam.',
                sources: ['recollectionSurvey']
            },
            {
                when: 'Herbst 1987',
                certainty: 'told',
                text: 'Auf dem Atari ST gilt die „Little Color Demo“ von TEX als erste richtige Demo mit Rasterfarben, Lauftext und Musik. So schreibt es Stefan Posthuma, der damals selbst Demos für den ST schrieb.',
                sources: ['stNews']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Wer die ersten Balken in einer Demo zeigte. Die Liste der World Firsts im Magazin Recollection führt sie gar nicht auf, und für die ersten Copperbars auf dem Amiga haben wir keinen Beleg gefunden.',
                sources: ['recollectionFirsts']
            }
        ]
    },
    AmigaBoingBall: {
        lead: 'Die bekannteste Demo des Amiga entstand, bevor es einen Amiga zu kaufen gab.',
        entries: [
            {
                when: 'Januar 1984',
                certainty: 'proven',
                text: 'In einer Nacht auf der Messe CES bringen Dale Luck und RJ Mical den Ball zum Springen, auf einem Prototyp namens Lorraine. Zu sehen bekommen ihn nur geladene Gäste. Mical erzählte die Geschichte später selbst, in einem Vortrag vor der Boston Computer Society, vermutlich 1987.',
                sources: ['amigaInc', 'filfreLorraine']
            },
            {
                when: 'Juni 1984',
                certainty: 'told',
                text: 'Erst auf der nächsten CES springt der Ball auch seitwärts, und ein aufgenommener Schlag wandert dazu von Lautsprecher zu Lautsprecher. So rekonstruiert es Jimmy Maher. Bei Dave Farquhar ist der Ton schon im Januar zu hören.',
                sources: ['filfreJune', 'farquhar']
            },
            {
                when: 'Der Trick',
                certainty: 'told',
                text: 'Der Ball steht einmal im Speicher und wird nie neu gezeichnet. Es verschiebt sich nur der Ausschnitt, den der Amiga zeigt. Jede Fläche besteht aus schmalen Streifen, und für die Drehung rücken die Farben von Streifen zu Streifen weiter. So erklären es Kenner der Demo bei Hacker News. Unsere Exact-Fassung blättert stattdessen durch fertige Bilder.',
                sources: ['boingTrick']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Was da so kracht. Es soll ein Garagentor sein, auf das jemand mit einem Plastikschläger haut, aufgenommen mit einem Apple II. Die Geschichte ist zu schön, um sie wegzulassen, aber von den Beteiligten selbst haben wir sie nicht gefunden.',
                sources: ['boingTrick']
            }
        ]
    },
    'open-border': {
        lead: 'Um kaum einen Trick wurde so gestritten: Wer war der Erste, der den Rahmen verschwinden ließ?',
        entries: [
            {
                when: 'Oktober 1985',
                certainty: 'proven',
                text: '„Flash XI“ der Flash Cracking Group stellt auf dem C64 Sprites in den Rahmen oben und unten. Recollection und das C64-Wiki sehen die Demo als erste. Sogar im Eintrag des Rivalen Sodan in der CSDb steht, Flash sei ein paar Wochen schneller gewesen.',
                sources: ['recollectionFirsts', 'c64WikiTimetable', 'csdbSodan']
            },
            {
                when: 'April 1986',
                certainty: 'proven',
                text: 'Die 1001 Crew aus den Niederlanden öffnet in „Border Letter 1“ auch die Seiten. Das ist viel schwerer, denn dafür muss der Prozessor in jeder einzelnen Zeile im richtigen Moment zur Stelle sein. Im Dezember staunt Julian Rignall im Magazin Zzap!64 über ein Bild der Gruppe, das den ganzen Schirm füllt.',
                sources: ['recollectionFirsts', 'juul']
            },
            {
                when: '1987 bis 1989',
                certainty: 'told',
                text: 'Auf dem Atari ST findet Alyssa von TEX heraus, wie der untere Rahmen aufgeht. In der „Amiga Demo“ vom März 1988 fehlt auch der rechte, und in der „Union Demo“ vom Januar 1989 zeigt Level 16 das erste Bild ganz ohne Rahmen. So schreibt es Stefan Posthuma.',
                sources: ['stNews']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Sodan sagt, er sei an den Seiten der Erste gewesen. Der Streit lief in Zeitschriften und auf Compunet, Recollection gibt der 1001 Crew vier Monate Vorsprung. Und bei Demozoo steht, den oberen Rahmen habe Radwar zuerst geöffnet.',
                sources: ['csdbSodan', 'recollectionNetherlands', 'radwar']
            }
        ]
    },
    'sine-scroller': {
        lead: 'Hier gibt es einen Namen und sogar einen Tag. Das ist in der Frühzeit der Szene selten.',
        entries: [
            {
                when: 'Juni 1986',
                certainty: 'proven',
                text: 'Auf dem C64 bekommt jeder Buchstabe eines Lauftexts seine eigene Höhe. Die Szene nennt das DYCP, „Different Y Character Position“. Die Liste der World Firsts nennt Yip von Pure-Byte und den 27. Juni. Bei Pouët steht für denselben Monat „Fifth Dream Reprise“ derselben Gruppe, und wer dort nach dem ersten Sinus-Scroller fragt, wird auf diese Demo verwiesen.',
                sources: ['recollectionFirsts', 'fifthDream', 'pouetTimeline']
            },
            {
                when: 'Januar 1989',
                certainty: 'told',
                text: 'Auf dem Atari ST zeigt die „Union Demo“ einen Lauftext der Carebears, den Stefan Posthuma als 3D-Sinus mit noch viel mehr darin beschreibt. Die meisten, sagt er, hielten diesen Teil für den besten, der je geschrieben wurde.',
                sources: ['stNews']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Bei DYCP wandert der Buchstabe als Ganzes. Wer als Erster jede Pixelspalte einzeln versetzt hat, haben wir nicht herausgefunden.',
                sources: []
            }
        ]
    },
    AmigaTechTech: {
        lead: 'Ein Effekt, der so heißt wie eine Demo. Das ist vermutlich kein Zufall.',
        entries: [
            {
                when: 'November 1987',
                certainty: 'proven',
                text: 'Sodan und Magician 42 bringen „Tech Tech“ für den Amiga auf das Venlo Meeting mit. Bei Pouët nennt jemand die Demo den Anfang des Wabbelns, andere halten sie für den Anfang der Demoszene überhaupt.',
                sources: ['techTech', 'botz']
            },
            {
                when: 'Juni 1988',
                certainty: 'told',
                text: 'Der Effekt ist auf dem C64 angekommen. Die Liste der World Firsts nennt den 13. Juni und die Namen Omega Supreme und Moonray.',
                sources: ['recollectionFirsts']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Ob schon vorher jemand jede Zeile einzeln verschoben hat, und ob der Name wirklich von der Demo kommt. Eine ältere haben wir nicht gefunden, aber auch niemanden, der „Tech Tech“ ausdrücklich die erste nennt.',
                sources: ['techTech']
            }
        ]
    },
    'vector-balls': {
        lead: 'Ein Körper aus Punkten, und an jedem Punkt hängt ein Ball. Um 1989 wollte das auf dem Amiga jeder zeigen.',
        entries: [
            {
                when: 'April 1988',
                certainty: 'told',
                text: 'Bei Pouët führt jemand eine Liste mit 29 Produktionen, in denen Vektorbälle vorkommen. Die älteste darin ist das Amiga-Intro „Vector Bobs“ von Bamiga Sector One und Quoram.',
                sources: ['vectorballs']
            },
            {
                when: '1989',
                certainty: 'told',
                text: 'Im April zeigt TomSoft auf dem Amiga seine „Vector-Balls Demo“, im September folgt das „Megademo“ von Red Sector und The Clumsy Creepers. Noch im selben Jahr stehen zwei Demos für den C64 in der Liste.',
                sources: ['vectorballs']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Ob „Vector Bobs“ wirklich den Anfang machte. Die Liste sagt das nicht, sie sammelt nur, was ihr Autor kennt. Eine zweite Quelle haben wir nicht gefunden.',
                sources: ['vectorballs']
            }
        ]
    },
    plasma: {
        lead: 'Der Name kommt vielleicht vom PC, berühmt wurde der Effekt auf dem Amiga.',
        entries: [
            {
                when: '1988',
                certainty: 'told',
                text: 'Bret Mulvey verteilt über den Onlinedienst CompuServe ein Programm namens „Plasma“ für PCs mit VGA-Karte. Es rechnet ein Wolkenmuster aus und lässt dann die Farben kreisen. Mit den Sinuswellen der Demos hat das rechnerisch nichts zu tun, der Eindruck ist ähnlich.',
                sources: ['wikipediaPlasma']
            },
            {
                when: 'Juni 1990',
                certainty: 'told',
                text: 'Auf einer Party in diesem Sommer wird „Copper dir einen“ von Prong für den Amiga Dritter. Ein Kommentar bei Pouët hält das Plasma darin für eines der ersten, vielleicht das erste überhaupt.',
                sources: ['copperDirEinen']
            },
            {
                when: '1991',
                certainty: 'told',
                text: 'Auf dem Atari ST, der keinen Copper hat, zeigen die Overlanders ein Plasma in der Gemeinschaftsdemo „Punish Your Machine“.',
                sources: ['stNews']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Wann das erste Plasma auf dem C64 lief, und ob die Szene den Namen wirklich vom PC übernommen hat.',
                sources: []
            }
        ]
    },
    'endless-bobs': {
        lead: 'Erst zählte man um die Wette, wie viele Bobs auf einmal gehen. Dann kam ein Trick, mit dem sich das Zählen erledigt hatte.',
        entries: [
            {
                when: '1989',
                certainty: 'proven',
                text: 'Auf dem Amiga steht die Zahl schon im Titel: „100 Bobs“ von Hurricane, „Now 165 Bobs“ von Complex, „178 Bobluni“ von Electronic Artists, „216 Bobs“ von Powerlords. Daniel Botz führt sie in seinem Buch über die Demoszene hintereinander auf.',
                sources: ['botz']
            },
            {
                when: 'März 1990',
                certainty: 'proven',
                text: 'Das „Megademo“ der französischen Gruppe Dragons zeigt unbegrenzte Bobs, programmiert von Corsair. Noch zwanzig Jahre später schwärmen sie bei Pouët davon. Im selben Jahr heißen zwei weitere Amiga-Demos einfach „Unlimited Bobs“.',
                sources: ['megademo', 'botz', 'unlimitedBobs', 'intuition']
            },
            {
                when: 'Danach',
                certainty: 'told',
                text: 'Der Trick wandert zum Atari. Equinox baut ihn in die „Vodka Demo“ ein, mit den Formeln, die Corsair ihnen dafür gegeben hat. Arnaud Carré nennt außerdem „Dark Side of the Spoon“ von ULM, die um Weihnachten 1990 erschien.',
                sources: ['megademo', 'carre', 'stNews']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Wer die Idee hatte. Unter einem Intro der Dragons vom November 1989 steht, der Effekt sei damals schon bekannt gewesen. Auf die Frage nach einem älteren Titel hat niemand geantwortet.',
                sources: ['nishiran']
            }
        ]
    },
    'kefrens-bars': {
        lead: 'Sie tragen den Namen der Gruppe Kefrens. Erfunden hat sie wohl eine andere.',
        entries: [
            {
                when: '1989',
                certainty: 'proven',
                text: 'Die Gruppe Alcatraz zeigt die senkrechten Balken in ihrem „Megademo 3“ für den Amiga. StingRay, der die Demo für WHDLoad überarbeitet hat, sieht hier den Ursprung. In einem Thread bei Pouët steht dasselbe, mit Metalwar als Urheber.',
                sources: ['megademo3', 'pouetEffects']
            },
            {
                when: 'Der Name',
                certainty: 'told',
                text: 'Detron von Kefrens baute eine eigene Fassung, und deren Name blieb hängen. StingRay findet sie gut, wünscht sich aber, man würde „Alcatraz Bars“ sagen.',
                sources: ['megademo3']
            },
            {
                when: 'Dezember 1991',
                certainty: 'told',
                text: 'Auf dem C64 nennt Recollection Glasnost von Camelot und den 28. Dezember 1991.',
                sources: ['recollectionFirsts']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'In welcher Demo Kefrens die Balken zuerst zeigte. Und alles, was wir zur Herkunft gefunden haben, wurde erst Jahrzehnte später aufgeschrieben.',
                sources: []
            }
        ]
    },
    glenz: {
        lead: 'Bei diesem Effekt wissen wir mehr über das Wort als über den Ersten, der ihn gezeigt hat.',
        entries: [
            {
                when: 'Februar 1990',
                certainty: 'told',
                text: 'Kefrens gewinnt mit dem „Megademo 8“ die Amiga-Wertung auf der eigenen Party. Im Teil „Transformer“ von Promax dreht sich ein durchsichtiger Körper, der seine Form wechselt. Für mehrere Stimmen bei Pouët beginnt die Geschichte hier.',
                sources: ['megademo8', 'notableGlenz', 'glenzName']
            },
            {
                when: 'Dezember 1990',
                certainty: 'proven',
                text: 'Celebrandil mischt in „Animotion“ von Phenomena die Farben von Vorder- und Rückseite so, dass es nach Glas aussieht. Bei Pouët nennt das jemand die endgültige Form des Effekts.',
                sources: ['notableGlenz', 'glenzName', 'vectorballs']
            },
            {
                when: 'Februar 1991',
                certainty: 'proven',
                text: 'Photon von Scoopex zeigt im „Stunner Dentro“ seine schnelle Fassung. Von ihm stammt auch der Name: „blänk“ und „gläns“ sind schwedisch und beschreiben, wie Aluminium glänzt und wie ein Diamant funkelt.',
                sources: ['stunner', 'glenzName']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Celebrandil selbst war sich in einem Interview nicht sicher, ob er der Erste war. Er meinte, etwas Ähnliches schon irgendwo gesehen zu haben, wusste aber nicht mehr, wo.',
                sources: ['glenzName']
            }
        ]
    },
    rotozoomer: {
        lead: 'Auf dem Amiga weiß jeder, wer ihn erfunden hat. Auf dem Atari ST weiß man es besser.',
        entries: [
            {
                when: 'Juni 1990',
                certainty: 'proven',
                text: 'Blue Devil von der Gigabyte Crew schreibt den „Realtime Zoomer“ für den Atari ST in einem Wettbewerb, der nur 24 Stunden dauert, und wird Dritter. Im Dezember steckt er in „Syntax Terror“ von Delta Force.',
                sources: ['realtimeZoomer', 'syntaxTerror']
            },
            {
                when: 'November 1992',
                certainty: 'proven',
                text: '„World of Commodore“ von Sanity bringt den Effekt auf den Amiga, groß und weich verwischt. Danach will ihn jeder haben, und lange gilt Chaos von Sanity als Erfinder.',
                sources: ['worldOfCommodore', 'fenarinarsa']
            },
            {
                when: '1993',
                certainty: 'told',
                text: 'In „Arte“ schreibt Sanity sogar „Sanity invented“ über den neuen Drehzoomer. fenarinarsa aus der Atari-Szene erzählt es anders: Chaos habe den Effekt auf einer Atari-Party gesehen und zu Hause auf dem Amiga nachgebaut.',
                sources: ['fenarinarsa']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Ob es noch ältere gibt. Frans Bouma, der nach eigenen Worten 1990 selbst einen für den Amiga schrieb, nennt Chaos und das Jahr 1989. Das passt zu keiner anderen Quelle.',
                sources: ['bouma']
            }
        ]
    }
};
