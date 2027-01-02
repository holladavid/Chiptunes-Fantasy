// === js/content/techniques.js ===
// Die Techniken hinter den Demo-Effekten. Sie sind die eigentlichen Exponate des Effekte-Museums: Ein
// Effekt führt eine oder mehrere davon vor (techniques() in js/visuals/dse/registry.js).
// Hier steht, wie es auf den alten Rechnern funktioniert. Wer wann damit anfing, gehört erst hinein,
// wenn es belegt ist.

export const techniques = {
    'raster-colours': {
        name: 'Farbe je Rasterzeile',
        text: 'Der Elektronenstrahl zeichnet das Bild Zeile für Zeile. Wer zwischen zwei Zeilen die Hintergrundfarbe ändert, bekommt einen Verlauf über das ganze Bild, obwohl im Speicher nur eine einzige Farbe steht. Auf dem C64 löst ein Rasterinterrupt den Wechsel aus, auf dem Amiga der Copper, auf dem Atari ST der Timer B.'
    },
    'raster-bars': {
        name: 'Rasterbalken',
        text: 'Ein Balken ist ein Verlauf von dunkel nach hell und zurück, Zeile für Zeile in ein Farbregister geschrieben. Bewegung kostet fast nichts, denn es wandert nur die Startzeile, meist auf einer Sinuskurve. Auf dem Amiga heißen sie Copperbars.'
    },
    'open-border': {
        name: 'Offener Rahmen',
        text: 'Der VIC-II schaltet den Rahmen ein, sobald der Strahl die letzte Bildzeile erreicht. Stellt man kurz vorher von 25 auf 24 Textzeilen um, liegt die neue Grenze schon hinter dem Strahl und die alte gilt nicht mehr: Der Rahmen bleibt offen. Einen Bildspeicher gibt es dort nicht, Sprites schon.'
    },
    sprites: {
        name: 'Sprites',
        text: 'Kleine Figuren, die der Videochip selbst ins Bild setzt, ohne den Bildspeicher anzurühren. C64 und Amiga haben je acht, der Atari ST hat keine. Wer mehr braucht, benutzt dieselben weiter unten im Bild noch einmal.'
    },
    bobs: {
        name: 'Bobs',
        text: 'Figuren, die in den Bildspeicher kopiert werden. Der Amiga hat dafür einen eigenen Chip, den Blitter, daher der Name „Blitter Object“. Auf dem ST kopiert der Prozessor. Dort liegt jede Figur oft in 16 Lagen fertig im Speicher, eine für jede Stelle innerhalb eines Worts.'
    },
    'endless-bobs': {
        name: 'Unbegrenzte Bobs',
        text: 'Je Bild kommt nur ein einziger Bob dazu, gelöscht wird nichts. Gezeichnet wird reihum in mehrere Bildspeicher, und genauso reihum werden sie gezeigt. So scheinen Hunderte Bobs unterwegs zu sein.'
    },
    'line-shift': {
        name: 'Versatz je Zeile',
        text: 'Der C64 kann eine Bildzeile um bis zu 7 Pixel verschieben, der Amiga um bis zu 15. Ändert man den Wert in jeder Zeile, wellt sich das Bild. Mit einem Logo heißt der Effekt Tech-Tech. Für größere Ausschläge liest man die Zeile zusätzlich von einer anderen Stelle im Speicher.'
    },
    mirror: {
        name: 'Spiegelung ohne Zeichnen',
        text: 'Der Amiga rückt nach jeder Bildzeile um einen festen Wert im Speicher weiter, das Modulo. Ist es negativ genug, läuft er rückwärts durchs Bild, und unter der Uferlinie steht alles kopfüber. Kein Pixel wird kopiert.'
    },
    parallax: {
        name: 'Parallax-Scrolling',
        text: 'Vorn schnell, hinten langsam: Das Auge macht daraus Tiefe. Der Amiga kennt zwei unabhängige Playfields und darf ihren Versatz in jeder Zeile ändern. So werden aus zwei Ebenen viele Streifen.'
    },
    'palette-cycling': {
        name: 'Farbkreisen',
        text: 'Die Pixel bleiben stehen, nur die Farben der Palette rücken reihum weiter. Mit einer Handvoll Registerzugriffe bewegt sich das ganze Bild.'
    },
    'palette-light': {
        name: 'Licht aus der Palette',
        text: 'Ein fertiges Bild liegt unverändert im Speicher. Steigt eine Rakete, ändern sich nur die Farbregister, aus denen Mauer, Schnee und Himmel bestehen, und die ganze Szene leuchtet auf.'
    },
    dither: {
        name: 'Dither',
        text: 'Zwei Farben, im Muster abwechselnd gesetzt, ergeben aus der Entfernung eine dritte. So reichen wenige Farben für weiche Verläufe.'
    },
    'colour-ram': {
        name: 'Farb-RAM',
        text: 'Beim C64 steht zu jedem Feld von 8 × 8 Pixeln eine Farbe in einem eigenen Speicher. Wer nur dort schreibt, färbt mit 1 000 Bytes das ganze Bild um, ohne einen Pixel zu bewegen.'
    },
    particles: {
        name: 'Funken',
        text: 'Ein Funke ist ein Punkt mit Ort und Geschwindigkeit. Ist die Bahn vorgerechnet, bleiben zwei Schritte je Bild: den alten Punkt löschen, den neuen setzen.'
    },
    starfield: {
        name: 'Sternenfeld',
        text: 'Jeder Stern hat eine Tiefe. Teilt man seinen Ort durch sie, rasen nahe Sterne nach außen, ferne stehen fast still. Weil Teilen teuer ist, steht der Kehrwert in einer Tabelle.'
    },
    dots: {
        name: 'Punktobjekte',
        text: 'Ein Körper nur aus Punkten: drehen, durch die Tiefe teilen, Pixel setzen. Jeder Punkt kostet den Prozessor gleich viel, deshalb ist ihre Zahl ein ehrliches Maß für guten Code.'
    },
    wireframe: {
        name: 'Drahtgitter',
        text: 'Gerechnet werden nur die Ecken, dazwischen zieht eine Linienroutine die Kanten. Auf dem Amiga zieht der Blitter sie, auf C64 und ST setzt der Prozessor jedes Pixel selbst.'
    },
    'filled-vectors': {
        name: 'Gefüllte Vektoren',
        text: 'Aus Ecken werden Flächen. Was nach hinten zeigt, fällt weg und spart etwa die Hälfte der Arbeit. Der Amiga füllt mit dem Blitter, C64 und ST füllen Zeile für Zeile mit dem Prozessor. Wie hell eine Fläche ist, sagt ihre Neigung zum Licht.'
    },
    glenz: {
        name: 'Glenz-Vektoren',
        text: 'Ein durchsichtiger Körper. Vorder- und Rückseiten liegen auf verschiedenen Bitplanes, und wo sie sich überlagern, ergibt die Kombination der Bits eine eigene Farbe. So mischt der Videochip, und niemand muss Flächen sortieren.'
    },
    'vector-balls': {
        name: 'Vektorbälle',
        text: 'Jeder Punkt eines Körpers trägt statt eines Pixels einen fertig gemalten Ball. Nach der Drehung wird nach Tiefe sortiert und von hinten nach vorn kopiert.'
    },
    precalc: {
        name: 'Vorgerechnete Bilder',
        text: 'Was zu teuer ist, entsteht schon vor dem Start und liegt fertig im Speicher. Im Lauf wird nur noch ausgewählt. Die Grenze ist dann nicht mehr die Zeit, sondern der Platz.'
    },
    'line-trails': {
        name: 'Stehende Linien',
        text: 'Je Bild kommt eine Linie dazu, und die älteste verschwindet. Alles dazwischen bleibt einfach stehen und spannt eine Fläche auf.'
    },
    'sine-scroller': {
        name: 'Sine-Scroller',
        text: 'Ein Lauftext, dessen Spalten auf einer Sinuskurve auf und ab wandern. Je schmaler die Spalten, desto weicher die Welle und desto teurer: Am feinsten ist eine Spalte genau ein Pixel breit.'
    },
    plasma: {
        name: 'Plasma',
        text: 'Für jede Zelle des Bildes werden mehrere Sinuswellen addiert, die Summe wählt die Farbe. Die Wellen stehen in Tabellen, gerechnet wird also nur mit Additionen. Auf dem C64 ist eine Zelle meist ein ganzes Zeichen.'
    },
    tunnel: {
        name: 'Tabellen-Tunnel',
        text: 'Zu jeder Zelle des Bildes sagt eine Tabelle, auf welche Stelle der Tunnelwand man dort schaut: Winkel und Tiefe. Geflogen wird, indem man zu beiden Werten in jedem Bild etwas addiert.'
    },
    fire: {
        name: 'Feuer',
        text: 'Ganz unten liegt zufällige Glut. Jede Zelle darüber nimmt den Mittelwert ihrer Nachbarn von unten und verliert dabei etwas Hitze. Aus dieser einen Regel werden Flammen.'
    },
    rotozoomer: {
        name: 'Drehzoomer',
        text: 'Ein Muster dreht sich und wird zugleich größer und kleiner. Von Zelle zu Zelle läuft der Lesezeiger schräg durch die Textur, dafür genügen zwei Additionen. Die teure Winkelrechnung fällt nur einmal je Bild an.'
    },
    chunky: {
        name: 'Chunky auf Bitplanes',
        text: 'Amiga und ST verteilen die Bits eines Pixels auf mehrere Bitplanes. Wer jede Zelle einzeln färbt, rechnet lieber mit einem Byte je Zelle und muss das Ergebnis danach umsortieren. Größere Zellen machen diese Umrechnung bezahlbar.'
    },
    voxel: {
        name: 'Voxel-Landschaft',
        text: 'Für jede Bildspalte läuft ein Strahl von vorn nach hinten über eine Höhenkarte. Ragt das Gelände höher als alles davor, kommt ein Stück Säule dazu. Was verdeckt ist, wird nie gezeichnet.'
    },
    checkerboard: {
        name: 'Schachboden',
        text: 'Die Spalten liegen fertig und perspektivisch im Bild, die Reihen entstehen durch Farbtausch in den richtigen Zeilen. Die Fahrt nach vorn bewegt deshalb keinen einzigen Pixel.'
    },
    'kefrens-bars': {
        name: 'Kefrens Bars',
        text: 'Alle Bildzeilen zeigen denselben Zeilenspeicher. Nach jeder Zeile kommt ein Stück Balken hinein, ohne dass vorher gelöscht wird, im Wettlauf mit dem Elektronenstrahl. Die Reste der Zeilen darüber bilden das fallende Band.'
    },
    twister: {
        name: 'Twister',
        text: 'Für jeden Winkel eines Balkens liegt eine fertige Zeile im Speicher. In jeder Bildzeile wird eine andere davon gezeigt. Verdrehen heißt also nur: andere Zeilennummern.'
    },
    moire: {
        name: 'Moiré',
        text: 'Zwei Bilder aus feinen Ringen liegen übereinander und bewegen sich gegeneinander. Das große Muster malt niemand, es entsteht aus den Überschneidungen.'
    },
    metaballs: {
        name: 'Metabälle',
        text: 'Jede Kugel hat ringsum ein Feld, das mit dem Abstand schwächer wird. Wo die Summe aller Felder eine Schwelle übersteigt, ist Körper. Kommen sich zwei Kugeln nahe, fließen sie deshalb zusammen.'
    },
    water: {
        name: 'Wasserwellen',
        text: 'Die neue Höhe eines Feldes ist die halbe Summe seiner vier Nachbarn minus seine eigene Höhe von vorher. Mehr als Additionen und Schiebebefehle braucht es nicht, und doch laufen Ringe übers Wasser und kommen vom Ufer zurück.'
    },
    fractal: {
        name: 'Fraktale',
        text: 'Für jede Zelle läuft dieselbe kleine Formel so lange, bis der Wert davonläuft. Die Zahl der Schritte ist die Farbe. Das kostet Multiplikationen in Massen. Auf den alten Rechnern steht das Bild deshalb still oder ist vorgerechnet, und nur die Farben bewegen sich.'
    },
    road: {
        name: 'Perspektivische Straße',
        text: 'Zu jeder Bildzeile gehört eine feste Entfernung. Eine Tabelle sagt, wie breit die Straße dort ist, eine zweite, wie weit die Kurve sie zur Seite schiebt. So fährt auch ein Achtbitter in die Tiefe.'
    },
    scopes: {
        name: 'Oszilloskope aus Registern',
        text: 'Ein Messgerät gibt es nicht. Die Kurve wird aus den Werten gerechnet, die die Musik gerade in den Soundchip schreibt: Tonhöhe, Wellenform und Lautstärke.'
    }
};
