// === js/content/effects.js ===
// Museumstexte zu den Demo-Effekten, je Eintrag aus js/visuals/dse/registry.js. text sagt, was man sieht und
// worauf es hört. how und missing sagen, wie es auf dem Originalrechner ginge und was dabei wegfällt; sie
// stehen wortgleich in doc/concepts/dse_hardware_feasibility.md. `Backticks` werden zu Code.
// Urteil, Bildrate und Zellgröße stehen in der Registry, die Techniken in techniques.js.

export const effects = {
    TrackPresenter: {
        title: 'Track Presenter',
        text: 'Die Ansage zu Beginn eines Stücks: Titel, Komponist und Format in einer Pixelschrift, gerahmt von Farbbalken, die auf die Stimmen hören.',
        how: 'Fertige Buchstaben, Pegel und Farbbalken, das schafft jeder der drei Rechner nebenbei'
    },
    Starfield: {
        title: 'Starfield',
        text: 'Flug durch ein Sternenfeld. Beats schalten zwischen geradem Flug und Strudel um, im Climax ziehen die Sterne Schweife.',
        how: '72 Sterne auf dem C64, 180 auf dem Amiga und 120 auf dem ST passen in eine Bildzeit, die Schweife im Climax in zwei'
    },
    Copperbars: {
        title: 'Raster Bars',
        text: 'Farbige Balken rollen über das ganze Bild, jeder nur ein Farbwechsel von Zeile zu Zeile. Auf dem Amiga kennt man sie als Copperbars.',
        how: 'Eine Farbe je Zeile, dafür gibt es Rasterinterrupt, Copper und Timer B. Das seitliche Zittern der Balken auf C64 und Amiga verschwindet im Rahmen'
    },
    C64RetroSunset: {
        title: 'Retro Sunset',
        text: 'Sonnenuntergang am Meer. Die Spannung der Musik hebt die Sonne: halb versunken im ruhigen Teil, frei über dem Wasser im Climax. Danach geht sie unter, und Mond und Sterne stehen am Himmel.',
        how: 'Himmel über `$D021`, Sonne aus Sprites, Wasser über `$D016`',
        missing: 'Die Strahlen im Climax laufen als kurze vorgerechnete Schleife. Die Palmen müssen Sprites sein, sonst wackeln sie mit dem Wasser'
    },
    C64CastleFireworks: {
        title: 'Castle Fireworks',
        text: 'Eine gotische Burg im Mondlicht, davor ein Viadukt mit Wasserfall, darüber Fledermäuse. Jeder Beat zündet eine Rakete.',
        how: 'Fertiges Bild, Fledermäuse als Sprites, rund 350 Funkenpunkte aus vorgerechneten Bahnen mit 25 Bildern',
        missing: 'Ein Zehntel der Felder hat zu viele Farben und braucht einen Grafiker. Funken im selben Feld teilen sich die Farbe'
    },
    SidSiliconBg: {
        title: 'Inside SID',
        text: 'Der Schaltplan des SID als Bild: drei Stimmen mit Hüllkurve und Oszilloskop, das Filter und der Ausgang. Gezeigt werden die Register des laufenden Stücks.',
        how: 'Schaltplan als Bild, Oszilloskope als Punkte, Register als umgefärbte Zeichen',
        missing: 'Ein Fünftel der Felder ist selbst mit FLI zu bunt: weniger Farben auf dem Chip'
    },
    C64RasterRoad: {
        title: 'Raster Road',
        text: 'Fahrt über eine Landstraße durch vier Landschaften. Die drei Fahrspuren leuchten mit den drei SID-Stimmen, bei kräftigen Beats überholt man einen Wagen.',
        how: 'Straße Zeile für Zeile aus Tabellen, Wagen und Bäume als Sprites',
        missing: '25 Bilder und weniger Dinge am Rand, weil in einer Zeile nur acht Sprites stehen'
    },
    C64DanceFloor: {
        title: 'Dance Floor',
        text: 'Ein Tanzboden aus Glasplatten mit Lampen darunter. Links, Mitte und rechts gehören den drei SID-Stimmen, jede Platte glimmt nach.',
        how: 'Boden in Multicolor, Farben über das Farb-RAM, Lichtflecken als Sprites',
        missing: 'Rund 17 Bilder. Ferne Platten teilen sich ein Farbfeld und leuchten nicht mehr einzeln'
    },
    C64VectorStar: {
        title: 'Vector Star',
        text: 'Ein gefüllter Stern aus 24 Flächen mit eigener Lichtquelle. Seine sechs Zacken strecken sich paarweise mit den drei SID-Stimmen.',
        how: 'Gefüllte Vektoren mit Doppelpuffer',
        missing: '10 bis 12 statt 25 Bilder, oder ein halb so großer Stern'
    },
    C64SineScroller: {
        title: 'Sine Scroller',
        text: 'Große Buchstaben laufen auf einer Sinuswelle durchs Bild, grüßen und nennen das Stück. Die drei SID-Stimmen heben je ein Drittel der Welle.',
        how: 'Buchstaben im Zeichensatz, in Schritten von 8 Pixeln versetzt, Farben aus Rasterzeilen',
        missing: 'Die Welle Pixelspalte für Pixelspalte schafft nur 8 bis 10 Bilder. In 8er-Schritten sind es 50'
    },
    C64BorderRasters: {
        title: 'Border Rasters',
        text: 'Rasterbalken rollen wie auf einer Walze durch den Rahmen, davor zieht eine Kette aus acht Kugeln ums Bild. Balken und Kugeln gehören reihum den drei SID-Stimmen.',
        how: 'Rasterbalken in jeder Zeile, acht Sprites im geöffneten Rahmen',
        missing: 'Zyklengenau zu programmieren. Wo der Rahmen offen ist, kommen die Balken aus `$D021` statt `$D020`'
    },
    ChunkyPlasma: {
        title: 'Plasma',
        text: 'Vier überlagerte Wellen in den 16 Farben des VIC-II. Jede SID-Stimme hebt und senkt eine davon.',
        how: 'Plasma aus 1 000 Zeichen mit geditherten Mustern, das läuft mit 50 Bildern',
        missing: 'Die Zellen sind dann 16-mal so groß wie hier'
    },
    C64RasterTunnel: {
        title: 'Tunnel',
        text: 'Flug durch einen gewundenen, gekachelten Schacht. Jeder Ring merkt sich, wie laut seine SID-Stimme war, als er am fernen Ende auftauchte. So fliegt einem die Musik der letzten Sekunden entgegen.',
        how: 'Tunnel aus einer Tabelle für 40 × 25 oder 80 × 25 Felder mit 17 bis 25 Bildern',
        missing: 'Kacheln und Kurven werden grob, weiche Übergänge fehlen'
    },
    C64FireWall: {
        title: 'Fire Wall',
        text: 'Eine Wand aus Feuer, die sich auf nassem Boden spiegelt. Drei Brandherde gehören den drei SID-Stimmen.',
        how: 'Feuer auf 40 × 21 Zeichen mit 17 bis 25 Bildern',
        missing: 'Feine Zungen, Glut und Spiegelung am Boden fehlen'
    },
    AmigaRetroSunset: {
        title: 'Retro Sunset',
        text: 'Sonnenuntergang am Meer in den 4096 Farben des Amiga. Das Wasser ist nicht gemalt, es spiegelt alles, was am Himmel geschieht. Die Spannung der Musik hebt die Sonne.',
        how: 'Copper-Himmel, Playfields je Bildzone, Wasser mit negativem Modulo und Versatz je Zeile',
        missing: '32 statt 35 Farben in der buntesten Zeile'
    },
    AmigaCastleFireworks: {
        title: 'Castle Fireworks',
        text: 'Eine Burg am Hochlandsee, darüber ein Feuerwerk. Jeder Beat zündet, und der Schein der Raketen hellt Himmel, Mauern und Wasser auf.',
        how: 'Burg als Bild, Schein der Raketen über die Palette, See mit negativem Modulo, rund 1 100 Funkenpunkte aus vorgerechneten Bahnen mit 25 Bildern',
        missing: '32 statt 52 Farben je Zeile, Schatten über EHB'
    },
    AmigaTechTech: {
        title: 'Tech-Tech',
        text: 'Ein Chrom-Logo, das in jeder Rasterzeile an einer anderen Stelle steht. Es nennt reihum die Chips des Amiga, dahinter liegt je ein Balken für Paulas vier Stimmen.',
        how: 'Der Copper setzt Lage und Versatz je Zeile, das Chrom ist eine gedrehte Palette, der Schatten die halbhelle sechste Bitplane',
        missing: '32 statt 64 Stufen im Chrom'
    },
    AmigaTwister: {
        title: 'Twister',
        text: 'Zwei verdrehte Balken, deren vier Seiten Paulas vier Stimmen gehören. Im Climax verdrehen sie sich stärker, bleiben aber Körper.',
        how: 'Vorgerechnete Zeilen für 64 Winkel, der Copper wählt je Zeile eine aus. Der Prozessor hat fast frei',
        missing: 'Rund 300 KB Tabellen für drei Querschnitte. Die Balken atmen nicht mehr mit der Stimme'
    },
    AmigaBoingBall: {
        title: 'Boing Ball',
        text: 'Der rot-weiß karierte Ball, das Wahrzeichen des Amiga. Er hört auf das Tempo und wählt jeden Sprung so hoch, dass er mit dem nächsten Beat aufschlägt.',
        how: 'Ein eigenes Playfield, das nur verschoben wird, die Drehung aus 24 fertigen Bildern',
        missing: 'Rund 220 KB für den Ball'
    },
    AmigaCube: {
        title: 'Glenz Cube',
        text: 'Ein durchsichtiger Körper aus 24 Dreiecken. Paulas Stimmen strecken seine Zacken, jeder Takt formt ihn um.',
        how: 'Der Blitter zieht Linien und füllt sechs Bitplanes mit gerade noch 25 Bildern',
        missing: 'Mit EHB ist die sechste Plane nur halbhell: weniger eigene Farben für den Kern'
    },
    AmigaVectorBalls: {
        title: 'Vector Balls',
        text: '56 Kugeln bilden Würfel, Kugel, Ring, Doppelhelix und ein wogendes Tuch. Jede vierte gehört einer von Paulas Stimmen und wächst mit ihr.',
        how: '56 Blitter-Objekte in 16 Farben mit 25 Bildern',
        missing: 'Weniger Abstufungen, denn hier sind es bis zu 43 Farben je Zeile. Mit 32 Farben reicht es für etwa 50 Bälle'
    },
    PaulaSiliconBg: {
        title: 'Inside Paula',
        text: 'Vier DMA-Kanäle als Türme, so verteilt wie im Stereobild. Von oben fallen die Samples, die der Chip gerade holt, dahinter liegen zwei Ringbilder übereinander.',
        how: 'Moiré aus zwei verschobenen Ringbildern, Spiegelboden über Modulo, Türme als Bobs',
        missing: 'Harte statt weicher Ringe und 32 statt 59 Farben je Zeile'
    },
    KefrensCheckerboard: {
        title: 'Kefrens Bars',
        text: 'Vier fallende Bänder über einem Schachboden bis zum Horizont, je eines für Paulas vier Stimmen.',
        how: 'Schachbrett aus dem Copper, Balken im Wettlauf mit dem Strahl in einen Zeilenpuffer',
        missing: 'Vier Balken brauchen zwei Zeilen Zeit, also halbe Zeilenauflösung. Dazu weniger Schattierungen'
    },
    AmigaParallaxGround: {
        title: 'Parallax Ground',
        text: 'Neun Streifen Landschaft ziehen mit eigenem Tempo vorbei, von der Wiese im Dunst bis zum hohen Gras ganz vorn. Jeder Streifen hört auf eine von Paulas Stimmen, ein Beat schickt eine Windböe hindurch.',
        how: 'Zwei Playfields mit eigenem Versatz je Zeile, der Rest über den Blitter mit 25 Bildern',
        missing: 'Neun überlappende Streifen sind zu viele, der Wind bewegt jeden nur als Ganzes'
    },
    AmigaRotoZoomer: {
        title: 'Rotozoomer',
        text: 'Ein Blech aus genieteten Platten dreht sich und kommt näher. Im Climax werden die Felder der zweiten Farbe zu Fenstern auf eine tiefere Ebene.',
        how: 'Drehzoomer mit Zellen von 4 × 4 Pixeln und 25 Bildern',
        missing: 'In Zellen von 2 × 2 Pixeln nur etwa 10 Bilder. Das zweite Fenster im Climax fällt weg'
    },
    AmigaVoxelHills: {
        title: 'Voxel Hills',
        text: 'Flug über Seen, Wiesen und Gipfel. Paulas Stimmen heben die Berge am Horizont, ein Beat schickt eine Lichtwelle über das Land.',
        how: '80 Strahlen, rund 50 Schritte in die Tiefe, 16 Farben',
        missing: 'Doppelt so breite Säulen und 12 bis 17 Bilder, Hänge ohne weiche Übergänge'
    },
    AtariRetroSunset: {
        title: 'Retro Sunset',
        text: 'Abend im Hof eines Tempels: Die Sonne steht im Torii, und unter der alten Kiefer trainiert ein Kämpfer im Takt der Musik. Eine Verneigung vor den Kampfsportspielen auf dem ST.',
        how: 'Vier Farbzonen über den Timer B. Je Bild ändert sich nur 1 % der Pixel',
        missing: 'Nichts Wesentliches'
    },
    AtariEnchantedCastle: {
        title: 'Enchanted Castle',
        text: 'Winternacht in den Karpaten, frei nach den alten Vampirfilmen. Die Fenster der Burg gehören den drei Stimmen des YM2149, Beats schießen Raketen von den Türmen. Im Climax verfinstert sich der Mond.',
        how: 'Fertiges Bild in 16 Farben, das Licht darin kommt aus der Palette. Gezeichnet werden nur Funken, Schnee und Figuren',
        missing: 'Nichts Wesentliches'
    },
    AtariLaserGrid: {
        title: 'Laser Grid',
        text: 'Ein leuchtendes Gitter bis zum Horizont. Reihe um Reihe gehört einer Stimme des YM2149, ihr Pegel läuft von vorn in die Tiefe.',
        how: 'Nur Spalten im Speicher, 16 neue Farben je Zeile machen die Fahrt',
        missing: 'In Kurven müssen Zeilen seitlich versetzt werden, dafür liegen sie in 16 Lagen bereit: rund 300 KB'
    },
    YmSiliconBg: {
        title: 'Inside YM2149',
        text: 'Der Chip von innen, gezeichnet aus seinen 14 Registern. Die drei Oszilloskope rechnen dieselbe Welle, die er gerade ausgibt. Auch den Buzzer sieht man dort.',
        how: 'Kurven aus den Registern des YM2149, die man auf dem ST zurücklesen kann. Impulse nur über die Palette',
        missing: '25 statt 50 Bilder für die Kurven'
    },
    AtariLineRibbons: {
        title: 'Line Ribbons',
        text: 'Drei Bänder aus Linien, eines je Stimme des YM2149. Alle acht Schläge ordnen sie sich neu: frei, gespiegelt oder als Stern.',
        how: 'Neue Linie ziehen, älteste löschen, der Rest ist Farbwechsel',
        missing: 'Wo sich Bänder kreuzen, reißt das Löschen kleine Lücken'
    },
    WireframeMorph: {
        title: 'Wireframe Morph',
        text: 'Eine Kugel aus 120 Kanten wird zu Stern, Würfel, Oktaeder und Spindel. Zwölf ihrer Ecken hören auf die Stimmen des YM2149 und strecken sich mit ihnen.',
        how: '144 Kanten mit 25 Bildern',
        missing: 'Knapp, sobald das innere Gitter dazukommt'
    },
    AtariBobs: {
        title: 'Bob Chains',
        text: 'Drei Ketten aus Kugeln jagen sich auf einer verknoteten Bahn, je eine pro Stimme des YM2149. Im Climax rücken sie dicht zusammen.',
        how: 'Fertige Bobs in allen Größen und Lagen, rund 160 KB, 25 Bilder',
        missing: 'Im Climax 17 Bilder oder der Trick der „unbegrenzten Bobs“'
    },
    AtariDotTorus: {
        title: 'Dot Torus',
        text: 'Ein Ring aus 1440 beleuchteten Punkten. Je ein Drittel gehört einer Stimme des YM2149, ein Beat läuft als Wulst um den Ring.',
        how: 'Punkte aus Tabellen',
        missing: '1 440 Punkte mit 17 Bildern oder rund 500 mit 50'
    },
    AtariFlatShadedTrio: {
        title: 'Flat-Shaded Trio',
        text: 'Drei geschliffene Körper, je einer pro Stimme des YM2149, jagen einander auf einer liegenden Acht. Auf so einer Bahn können drei gleich schwere Sterne tatsächlich umeinander kreisen.',
        how: 'Gefüllte Vektoren ohne Blitter',
        missing: 'Rund 17 Bilder, oder kleinere Körper mit 25'
    },
    AtariMetaBlobs: {
        title: 'Meta Blobs',
        text: 'Eine Lavalampe mit sieben Kugeln aus Wachs, die aufsteigen, abkühlen und zurücksinken. Die drei großen sind die Stimmen des YM2149.',
        how: 'Zellen von 4 × 4 Pixeln',
        missing: 'Rund 17 Bilder und ein grober Rand'
    },
    AtariPondRipples: {
        title: 'Pond Ripples',
        text: 'Ein Seerosenteich, dessen Wasser wirklich schwappt. Die drei Stimmen des YM2149 tupfen hinein, je tiefer der Ton, desto länger die Wellen. Beats lassen Tropfen fallen.',
        how: 'Wasser auf 64 × 28 Feldern, Bildzellen von 4 × 2 Pixeln',
        missing: 'Rund 17 Bilder und weniger kleine Wellen'
    },
    AtariJuliaCycler: {
        title: 'Julia Cycler',
        text: 'Eine Rundreise am Rand der Mandelbrotmenge, wo die schönsten Julia-Mengen liegen. Die Farbbänder leuchten mit den drei Stimmen des YM2149.',
        how: 'Ein Film aus rund 200 fertigen Bildern, dazu die Farbkreise in voller Geschwindigkeit',
        missing: 'Etwa acht Sekunden Rundreise, danach geht es zurück. Eine ganze Runde dauert im Browser 40 bis 60 Sekunden'
    }
};
