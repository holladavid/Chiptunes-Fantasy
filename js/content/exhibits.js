// === js/content/exhibits.js ===
// Die zwölf Exponate des Museums, von der ältesten Spur an. Jedes führt eine Technik oder eine berühmte
// Demo mit einem unserer Effekte vor.
//
//   story    Geschichte mit Quellen in histories.js; sie nennt auch das Jahr
//   effect   Name in js/visuals/dse/registry.js, system der Rechner, auf dem er gezeigt wird
//   view     was der Röntgenblick zeigt, siehe js/visuals/museum/xray.js
//   track    das Stück dazu, Pfad in der Bibliothek dieses Rechners; song: Subsong, ab 1 gezählt
//   lead     so viele Sekunden läuft der Effekt schon, wenn man davor tritt; ohne Angabe beginnt er neu
//
// Die Texte stehen auf der Tafel und laufen im geführten Rundgang als Untertitel mit. Deshalb hat jeder
// höchstens 190 Zeichen und muss für sich allein verständlich sein.

export const exhibits = [
    {
        id: 'starfield',
        story: 'starfield',
        year: 1967,
        effect: 'Starfield',
        system: 'atari',
        view: 'memory',
        track: 'games/goldrunner.ym',
        hook: 'Aus dem Fernsehen in den Heimcomputer',
        look: 'Jeder Stern hat eine Tiefe. Teilt man seinen Ort durch sie, rasen nahe Sterne nach außen, und ferne stehen fast still.',
        compare: 'Links ziehen die nahen Sterne Schweife hinter sich her. Rechts bleiben 120 Punkte. Die setzt der Atari ST fünfzigmal in der Sekunde neu.',
        xray: 'Im Speicher stehen nur die Sterne. Der Nebel dahinter ist kein Bild: Ein Interrupt färbt den Hintergrund in jeder Zeile um. Am rechten Rand sieht man ihn bei der Arbeit.',
        origin: 'Die älteste Spur führt zu Star Trek und ins Jahr 1967. In den Heimcomputer flogen die Sterne mit dem Spiel Star Raiders für Atari.',
        tune: 'Goldrunner von Rob Hubbard, 1987. Auch dort hat es jemand eilig.'
    },
    {
        id: 'raster-bars',
        story: 'raster-bars',
        year: 1982,
        effect: 'Copperbars',
        system: 'c64',
        view: 'memory',
        track: 'games/sanxion.sid',
        hook: 'Farbe ohne ein einziges Pixel',
        look: 'Der Strahl zeichnet das Bild Zeile für Zeile. Wer zwischen zwei Zeilen die Hintergrundfarbe wechselt, malt Balken quer über den Schirm.',
        compare: 'In der Show lassen die Balken Platz für andere Effekte. Rechts haben sie den C64 für sich und reichen wie damals bis in den Rahmen.',
        xray: 'Der Bildspeicher ist leer, man sieht nur das Raster der Zeichen. Alle Farbe kommt aus den beiden Registern am rechten Rand, die in jeder Zeile neu beschrieben werden.',
        origin: 'Schon im Februar 1982 druckte das Magazin COMPUTE! einen wandernden Regenbogen für Atari. Das früheste datierte Intro, das wir kennen, ist von 1986.',
        tune: 'Die Lademusik aus Sanxion von Rob Hubbard, 1986'
    },
    {
        id: 'boing-ball',
        story: 'AmigaBoingBall',
        year: 1984,
        effect: 'AmigaBoingBall',
        system: 'amiga',
        view: 'memory',
        track: 'games/pinball-dreams-beatbox.mod',
        song: 2,
        hook: 'Der Ball, der im Speicher stillsteht',
        look: 'Der Ball dreht sich, springt und wirft einen Schatten. Das Original lief auf einem Rechner, den es noch gar nicht zu kaufen gab.',
        compare: 'An der Trennlinie passt er nahtlos zusammen. Links hat er 28 Farben und Glanz, rechts sechs Farben und einen Schatten aus jedem zweiten Pixel.',
        xray: 'Der Ball bewegt sich gar nicht. Er steht still im Speicher, und der Amiga verschiebt nur den Ausschnitt, den er davon zeigt. Das ist der orange Rahmen.',
        origin: 'Dale Luck und RJ Mical brachten ihn im Januar 1984 in einer Nacht auf der Messe CES zum Springen. Sehen durften ihn nur geladene Gäste.',
        tune: 'Beat Box aus Pinball Dreams von Olof Gustafsson, 1992. Auch dort dreht sich alles um einen Ball.'
    },
    {
        id: 'open-border',
        story: 'open-border',
        year: 1985,
        effect: 'C64BorderRasters',
        system: 'c64',
        view: 'memory',
        track: 'games/lightforce.sid',
        hook: 'Wo nichts sein kann, fliegt etwas',
        look: 'Um das Bild des C64 liegt ein Rahmen, in dem nichts zu sehen sein soll. Hier ziehen acht Kugeln mitten hindurch.',
        compare: 'Die Fassungen unterscheiden sich kaum. Was rechts läuft, hätte der C64 geschafft. Der Programmierer musste dafür aber jeden Takt zählen.',
        xray: 'Im Rahmen gibt es keinen Bildspeicher. Die Kugeln sind Sprites, hier orange umrandet. Die setzt der Videochip selbst ins Bild, auch dort, wo sonst nichts steht.',
        origin: 'Im Oktober 1985 öffnete Flash XI den Rahmen oben und unten. Ein halbes Jahr später schaffte die 1001 Crew auch die Seiten.',
        tune: 'Lightforce von Rob Hubbard, 1986, aus dem Jahr von Border Letter 1'
    },
    {
        id: 'sine-scroller',
        story: 'sine-scroller',
        year: 1986,
        effect: 'C64SineScroller',
        system: 'c64',
        view: 'memory',
        track: 'games/thing-on-a-spring.sid',
        lead: 5,
        hook: 'Ein Lauftext lernt schaukeln',
        look: 'Der Text läuft nicht nur vorbei, er reitet auf einer Welle. Jede der drei Stimmen des SID hebt ein Drittel davon.',
        compare: 'Links wandert jede Pixelspalte einzeln. Rechts sind die Spalten acht Pixel breit, dafür schafft der C64 das fünfzigmal in der Sekunde.',
        xray: 'Die Buchstaben sind Löcher. Ringsum deckt Schwarz alles zu, und durch die Lücken scheint der Hintergrund, der in jeder Zeile eine andere Farbe hat.',
        origin: 'Am 27. Juni 1986 gab Yip von Pure-Byte jedem Buchstaben seine eigene Höhe. So steht es in der Liste der World Firsts.',
        tune: 'Thing on a Spring, 1985. Rob Hubbards erste Spielmusik federt mit.'
    },
    {
        id: 'tech-tech',
        story: 'AmigaTechTech',
        year: 1987,
        effect: 'AmigaTechTech',
        system: 'amiga',
        view: 'memory',
        track: 'demoscene/occ-san-geen.mod',
        hook: 'Ein Logo aus Chrom wird zu Gummi',
        look: 'Das Logo ist aus Chrom und biegt sich trotzdem. Jede Bildzeile steht ein Stück weiter links oder rechts als die darüber.',
        compare: 'Fast dasselbe Bild. Das konnte ein Amiga wirklich, nur mit 31 statt 64 Stufen im Chrom.',
        xray: 'Im Speicher steht das Logo kerzengerade. Krumm ist nur der orange Ausschnitt: Der Copper verrückt ihn vor jeder Zeile.',
        origin: 'Im November 1987 zeigten Sodan und Magician 42 in Venlo ihre Demo Tech Tech. Vermutlich hat der Effekt daher seinen Namen.',
        tune: 'Occ-San-Geen von Uncle Tom, 1989'
    },
    {
        id: 'vector-balls',
        story: 'vector-balls',
        year: 1988,
        effect: 'AmigaVectorBalls',
        system: 'amiga',
        view: 'memory',
        track: 'demoscene/cream-of-the-earth.mod',
        hook: 'Ein Körper aus lauter Bällen',
        look: 'An jedem Punkt eines Körpers hängt ein Ball, 56 sind es hier. Nach jeder Drehung werden sie sortiert und von hinten nach vorn gezeichnet.',
        compare: 'Links hat jeder Ball zwölf Farbtöne, rechts drei, und er ist kleiner. Dafür bekommt der Amiga ein Spiegelbild geschenkt.',
        xray: 'Das Spiegelbild steht nirgends im Speicher. Unter der Uferlinie zeigt der Amiga einfach dieselben Zeilen noch einmal, rückwärts.',
        origin: 'Die älteste Spur ist Vector Bobs vom April 1988. Ein Jahr später wollte das auf dem Amiga jeder zeigen.',
        tune: 'Cream of the Earth von Romeo Knight, 1989, für Red Sector. Auch deren Megademo zeigt Vektorbälle.'
    },
    {
        id: 'plasma',
        story: 'plasma',
        year: 1988,
        effect: 'ChunkyPlasma',
        system: 'c64',
        view: 'codes',
        track: 'demoscene/the-alibi.sid',
        hook: 'Tausend Zahlen werden zu Nebel',
        look: 'Mehrere Sinuswellen laufen übereinander. An jeder Stelle wählt ihre Summe die Farbe, mehr steckt nicht dahinter.',
        compare: 'Links ist eine Zelle 2 × 2 Pixel groß, rechts ein ganzes Zeichen von 8 × 8. So genügen dem C64 tausend Stück für das ganze Bild.',
        xray: 'Der Speicher enthält keine Pixel, nur tausend Zahlen von 0 bis 255. Jede steht für ein Zeichen mit einem fertigen Punktmuster.',
        origin: 'Der Name kommt vielleicht von einem PC-Programm aus dem Jahr 1988. Berühmt wurde das Plasma auf dem Amiga.',
        tune: 'The Alibi von Laxity, 1989 oder 1990'
    },
    {
        id: 'unlimited-bobs',
        story: 'endless-bobs',
        year: 1989,
        effect: 'AtariBobs',
        system: 'atari',
        view: 'pages',
        track: 'demoscene/union-demo/wobbly-sprites.ym',
        hook: 'Hunderte Bälle, drei neue je Bild',
        look: 'Die Ketten werden länger und länger, und jeder Ball scheint unterwegs zu sein. Den Atari ST strengt das kein bisschen an.',
        compare: 'Links wird jeder Ball in jedem Bild neu gezeichnet. Rechts kommt je Kette nur ein einziger dazu, und gelöscht wird nichts.',
        xray: 'Hier ist der Trick: Acht Bilder liegen im Speicher und werden reihum gezeigt. In jedem stehen die Bälle still, erst das Blättern bringt sie zum Laufen.',
        origin: '1989 zählten die Demos um die Wette: 100, 165, 216 Bobs. Im März 1990 zeigte das Megademo der Dragons den Trick, und das Zählen hatte ein Ende.',
        tune: 'Wobbly Sprites aus der Union Demo, 1989. Mad Max spielt ein Stück von Jeroen Tel.'
    },
    {
        id: 'kefrens-bars',
        story: 'kefrens-bars',
        year: 1989,
        effect: 'KefrensCheckerboard',
        system: 'amiga',
        view: 'memory',
        track: 'demoscene/desert-dream-4.mod',
        hook: 'Ein Vorhang aus einer einzigen Zeile',
        look: 'Vier Bänder fallen herab und schlingen sich umeinander, eines für jede Stimme von Paula.',
        compare: 'Links laufen die Bänder über den Boden und spiegeln sich darin. Rechts teilen sich je zwei drei Farbtöne, und jede Zeile steht doppelt da.',
        xray: 'Der blaue Streifen ist der ganze Vorhang: eine einzige Zeile Speicher. Der Amiga zeigt sie 256-mal und schreibt sie immer kurz vor dem Strahl um.',
        origin: 'Alcatraz zeigte die Balken schon 1989. Der Name blieb an der Gruppe Kefrens hängen, die eine eigene Fassung baute.',
        tune: 'Desert Dream von Laxity, 1993. Mit dieser Demo gewann Kefrens auf The Gathering.'
    },
    {
        id: 'glenz',
        story: 'glenz',
        year: 1990,
        effect: 'AmigaCube',
        system: 'amiga',
        view: 'planes',
        track: 'demoscene/enigma-a-final-hyperbase.mod',
        hook: 'Glas aus sechs Schichten',
        look: 'Man sieht durch den Körper hindurch auf seine Rückseite, und in seinem Inneren dreht sich ein zweiter.',
        compare: 'Links leuchtet der Kern in eigenen Farben. Rechts sind dem Amiga die Farbregister ausgegangen, dort zeigt der Kern nur halbe Helligkeit.',
        xray: 'Gemischt wird nichts. Jede Sorte Flächen liegt auf einer eigenen Bitplane. Wo sich Bits überlagern, steht eine andere Farbnummer, und die hat ihre eigene Farbe.',
        origin: 'Im Februar 1990 drehte sich so ein Körper im Megademo 8 von Kefrens. Den Namen prägte später Photon von Scoopex.',
        tune: 'Die Musik aus Enigma von Phenomena, 1991. Bei dieser Gruppe zeigte Celebrandil sein Glas.'
    },
    {
        id: 'rotozoomer',
        story: 'rotozoomer',
        year: 1990,
        effect: 'AmigaRotoZoomer',
        system: 'amiga',
        view: 'memory',
        track: 'demoscene/elekfunk.mod',
        hook: 'In 24 Stunden geschrieben',
        look: 'Ein Muster dreht sich und kommt zugleich näher. Von Zelle zu Zelle braucht es dafür nur zwei Additionen.',
        compare: 'Links sind die Zellen 2 × 2 Pixel groß, rechts 4 × 4. Feiner ginge es auf dem Amiga auch, aber nur mit etwa zehn Bildern in der Sekunde.',
        xray: 'Im Speicher ist das Bild nur 64 Zeilen hoch. Der Copper zeigt jede viermal und lädt dabei auch noch neue Farben.',
        origin: 'Blue Devil schrieb den Realtime Zoomer im Juni 1990 auf dem Atari ST. Auf dem Amiga galt lange Chaos von Sanity als Erfinder.',
        tune: 'Elekfunk von Moby aus Arte von Sanity, 1993. In dieser Demo steht „Sanity invented“.'
    }
];

export const findExhibit = (id) => exhibits.find((exhibit) => exhibit.id === id) ?? null;

// Ein Schritt weiter oder zurück; nach dem letzten kommt wieder das erste.
export const neighborExhibit = (id, step) => exhibits[(exhibits.findIndex((exhibit) => exhibit.id === id) + step + exhibits.length) % exhibits.length];
