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
        how: '72 Sterne auf dem C64, 180 auf dem Amiga und 120 auf dem ST passen in eine Bildzeit. Die Schweife brauchen zwei, nur der Amiga bekommt sie mit getauschten Bitplanes geschenkt'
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
        missing: 'Die Strahlen im Climax fehlen. Die Palmen müssen Sprites sein, sonst wackeln sie mit dem Wasser'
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
        how: 'Messplatz auf einem Textbildschirm: Oszilloskope aus 156 eigenen Zeichen, Register als Zahlen',
        missing: 'Der Schaltplan. Ein Fünftel seiner Felder ist selbst mit FLI zu bunt'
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
        how: 'Gefüllte Vektoren mit Doppelpuffer, dahinter Rasterbalken',
        missing: '12,5 statt 25 Bilder, drei Farben für den Körper und kein schwarzer Umriss'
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
        how: 'Tunnel aus einer Tabelle für 40 × 25 Felder mit 17 Bildern',
        missing: 'Kacheln und Kurven werden grob, weiche Übergänge fehlen'
    },
    C64FireWall: {
        title: 'Fire Wall',
        text: 'Eine Wand aus Feuer, die sich auf nassem Boden spiegelt. Drei Brandherde gehören den drei SID-Stimmen.',
        how: 'Feuer auf 40 × 21 Zeichen mit 25 Bildern',
        missing: 'Feine Zungen, Glut und Spiegelung am Boden fehlen'
    },
    AmigaRetroSunset: {
        title: 'Retro Sunset',
        text: 'Sonnenuntergang am Meer in den 4096 Farben des Amiga. Das Wasser ist nicht gemalt, es spiegelt alles, was am Himmel geschieht. Die Spannung der Musik hebt die Sonne.',
        how: 'Copper-Himmel, zwei Playfields je Bildzone, die Sonne aus sechs Sprites, Wasser mit negativem Modulo und Versatz je Zeile',
        missing: 'Der weiche Hof um die Sonne. Die Wolken haben vier statt acht Töne'
    },
    AmigaCastleFireworks: {
        title: 'Castle Fireworks',
        text: 'Eine Burg am Hochlandsee, darüber ein Feuerwerk. Jeder Beat zündet, und der Schein der Raketen hellt Himmel, Mauern und Wasser auf.',
        how: 'Burg als Bild in 64 Farben mit EHB, Schein der Raketen über die Palette, rund 1 000 Funkenpunkte aus vorgerechneten Bahnen mit 25 Bildern',
        missing: 'Wolken und Spiegelbild im See stehen still, nur die Wellen bewegen sich. Die halbe Palette ist bloß halbhell'
    },
    AmigaTechTech: {
        title: 'Tech-Tech',
        text: 'Ein Chrom-Logo, das in jeder Rasterzeile an einer anderen Stelle steht. Es nennt reihum die Chips des Amiga, dahinter liegt je ein Balken für Paulas vier Stimmen.',
        how: 'Der Copper setzt Lage und Versatz je Zeile, das Chrom ist eine gedrehte Palette, der Schatten die halbhelle sechste Bitplane',
        missing: '31 statt 64 Stufen im Chrom'
    },
    AmigaTwister: {
        title: 'Twister',
        text: 'Zwei verdrehte Balken, deren vier Seiten Paulas vier Stimmen gehören. Im Climax verdrehen sie sich stärker, bleiben aber Körper.',
        how: 'Vorgerechnete Zeilen für 128 Winkel, der Copper wählt je Zeile eine aus. Der Prozessor hat fast frei',
        missing: 'Rund 300 KB Tabellen für drei Querschnitte. Die Balken atmen nicht mehr mit der Stimme'
    },
    AmigaBoingBall: {
        title: 'Boing Ball',
        text: 'Der rot-weiß karierte Ball, das Wahrzeichen des Amiga. Er hört auf das Tempo und wählt jeden Sprung so hoch, dass er mit dem nächsten Beat aufschlägt.',
        how: 'Ein eigenes Playfield, das nur verschoben wird, die Drehung aus 24 fertigen Bildern',
        missing: 'Sechs statt 28 Farben, keine Nachbilder und keine Funken. Die Bilder brauchen rund 130 KB'
    },
    AmigaCube: {
        title: 'Glenz Cube',
        text: 'Ein durchsichtiger Körper aus 24 Dreiecken. Paulas Stimmen strecken seine Zacken, jeder Takt formt ihn um.',
        how: 'Der Blitter zieht Linien und füllt sechs Bitplanes mit gerade noch 25 Bildern',
        missing: 'Mit EHB ist die sechste Plane nur halbhell: weniger eigene Farben für den Kern. Lichtverlauf und Schatten fallen weg'
    },
    AmigaVectorBalls: {
        title: 'Vector Balls',
        text: '56 Kugeln bilden Würfel, Kugel, Ring, Doppelhelix und ein wogendes Tuch. Jede vierte gehört einer von Paulas Stimmen und wächst mit ihr.',
        how: '56 Blitter-Objekte in 16 Farben mit 25 Bildern, ihr Spiegelbild über negatives Modulo',
        missing: 'Drei statt zwölf Töne je Ball und kleinere Bälle. Das Spiegelbild ersetzt den Schatten'
    },
    PaulaSiliconBg: {
        title: 'Inside Paula',
        text: 'Vier DMA-Kanäle als Türme, so verteilt wie im Stereobild. Von oben fallen die Samples, die der Chip gerade holt, dahinter liegen zwei Ringbilder übereinander.',
        how: 'Moiré aus zwei verschobenen Ringbildern, Spiegelboden über Modulo, Türme aus acht Sprites',
        missing: 'Harte statt weicher Ringe. Die Türme spiegeln sich nicht'
    },
    KefrensCheckerboard: {
        title: 'Kefrens Bars',
        text: 'Vier fallende Bänder über einem Schachboden bis zum Horizont, je eines für Paulas vier Stimmen.',
        how: 'Schachbrett aus dem Copper, Balken im Wettlauf mit dem Strahl in einen Zeilenpuffer',
        missing: 'Vier Balken brauchen zwei Zeilen Zeit, also halbe Zeilenauflösung. Je zwei teilen sich drei Töne'
    },
    AmigaParallaxGround: {
        title: 'Parallax Ground',
        text: 'Neun Streifen Landschaft ziehen mit eigenem Tempo vorbei, von der Wiese im Dunst bis zum hohen Gras ganz vorn. Jeder Streifen hört auf eine von Paulas Stimmen, ein Beat schickt eine Windböe hindurch.',
        how: 'Zwei Playfields mit eigenem Versatz je Zeile, neun Streifen im Wechsel darauf, ihre Farben lädt der Copper',
        missing: 'Jeder Streifen ragt nur über den vorigen und hat sieben Farben. Der Wind bewegt ihn nur als Ganzes'
    },
    AmigaRotoZoomer: {
        title: 'Rotozoomer',
        text: 'Ein Blech aus genieteten Platten dreht sich und kommt näher. Im Climax werden die Felder der zweiten Farbe zu Fenstern auf eine tiefere Ebene.',
        how: 'Drehzoomer mit Zellen von 4 × 4 Pixeln in 15 Farben und 25 Bildern',
        missing: 'In Zellen von 2 × 2 Pixeln wären es nur etwa 10 Bilder. Das zweite Fenster im Climax fällt weg'
    },
    AmigaVoxelHills: {
        title: 'Voxel Hills',
        text: 'Flug über Seen, Wiesen und Gipfel. Paulas Stimmen heben die Berge am Horizont, ein Beat schickt eine Lichtwelle über das Land.',
        how: '80 Strahlen, rund 50 Schritte in die Tiefe, 15 Farben, jede Zeile doppelt',
        missing: 'Grobe Zellen und 17 Bilder, drei Töne je Geländeart. Der Dunst hängt an der Bildzeile statt an der Entfernung'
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
        how: 'Fertiges Bild in 16 Farben, das Licht darin kommt mit 50 Bildern aus der Palette. Gezeichnet werden nur Wolken, Polarlicht, Funken und Schnee',
        missing: '25 statt 50 Bilder für alles Gezeichnete'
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
        missing: 'Wo sich Bänder kreuzen, reißt das Löschen kleine Lücken. Ein Beat hellt das ganze Band auf, statt hindurchzulaufen'
    },
    WireframeMorph: {
        title: 'Wireframe Morph',
        text: 'Eine Kugel aus 120 Kanten wird zu Stern, Würfel, Oktaeder und Spindel. Zwölf ihrer Ecken hören auf die Stimmen des YM2149 und strecken sich mit ihnen.',
        how: '144 Kanten mit 25 Bildern, gezogen in ein zweites Bild, während das erste zu sehen ist',
        missing: 'Der Draht ist überall nur einen Pixel dick. Mit dem inneren Gitter wird es trotzdem knapp'
    },
    AtariBobs: {
        title: 'Bob Chains',
        text: 'Drei Ketten aus Kugeln jagen sich auf einer verknoteten Bahn, je eine pro Stimme des YM2149. Im Climax rücken sie dicht zusammen.',
        how: 'Fertige Bobs in allen Größen und Lagen, rund 160 KB, 25 Bilder. Im Climax der Trick der „unbegrenzten Bobs“: acht Bilder im Wechsel, je Kette nur ein neuer Bob',
        missing: 'Beim Trick liegt der neuste Bob immer vorn, auch wenn er hinten fliegt. Die Ketten wachsen und werden alle sieben Sekunden wieder kurz'
    },
    AtariDotTorus: {
        title: 'Dot Torus',
        text: 'Ein Ring aus 1440 beleuchteten Punkten. Je ein Drittel gehört einer Stimme des YM2149, ein Beat läuft als Wulst um den Ring.',
        how: '1 440 Punkte aus Tabellen. Die hellere Farbnummer gewinnt, das spart das Sortieren',
        missing: '17 statt 50 Bilder. Mit 50 wären es rund 500 Punkte'
    },
    AtariFlatShadedTrio: {
        title: 'Flat-Shaded Trio',
        text: 'Drei geschliffene Körper, je einer pro Stimme des YM2149, jagen einander auf einer liegenden Acht. Auf so einer Bahn können drei gleich schwere Sterne tatsächlich umeinander kreisen.',
        how: 'Gefüllte Vektoren ohne Blitter, Himmel und Boden aus einem einzigen Farbregister',
        missing: '17 statt 50 Bilder, oder kleinere Körper mit 25'
    },
    AtariMetaBlobs: {
        title: 'Meta Blobs',
        text: 'Eine Lavalampe mit sieben Kugeln aus Wachs, die aufsteigen, abkühlen und zurücksinken. Die drei großen sind die Stimmen des YM2149.',
        how: 'Zellen von 4 × 4 Pixeln mit fertigen Rastermustern, 16 neue Farben alle zwei Zeilen',
        missing: '17 Bilder und ein grober Rand'
    },
    AtariPondRipples: {
        title: 'Pond Ripples',
        text: 'Ein Seerosenteich, dessen Wasser wirklich schwappt. Die drei Stimmen des YM2149 tupfen hinein, je tiefer der Ton, desto länger die Wellen. Beats lassen Tropfen fallen.',
        how: 'Wasser auf 64 × 28 Feldern, Bildzellen von 4 × 2 Pixeln',
        missing: '17 Bilder und weniger kleine Wellen'
    },
    AtariJuliaCycler: {
        title: 'Julia Cycler',
        text: 'Eine Rundreise am Rand der Mandelbrotmenge, wo die schönsten Julia-Mengen liegen. Die Farbbänder leuchten mit den drei Stimmen des YM2149.',
        how: 'Ein Film aus 200 fertigen Bildern. Jede Menge ist punktsymmetrisch, es reicht also die obere Hälfte, zusammen knapp 800 KB. Dazu die Farbkreise in voller Geschwindigkeit',
        missing: 'Etwa acht Sekunden Rundreise, danach geht es zurück. Eine ganze Runde dauert im Browser 40 bis 60 Sekunden'
    }
};
