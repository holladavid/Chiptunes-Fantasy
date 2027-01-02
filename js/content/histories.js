// === js/content/histories.js ===
// Die Geschichten hinter den Techniken. Der Schlüssel ist eine Technik aus techniques.js oder, wenn eine
// einzelne Demo selbst Geschichte schrieb, ein Effekt aus effects.js.
//
// Jede Angabe sagt, wie sicher sie ist (die drei Stufen erklärt js/app/effect-history.js), und nennt ihre
// Quellen. Nur „open“ darf ohne auskommen, denn dort steht, was wir nicht gefunden haben. Was wir dafür
// gelesen und was wir weggelassen haben, steht in doc/museum/effect-sources.md.

export const sources = {
    amigaInc: { title: 'Gary Oberbrunner: Mitschrift des Vortrags von RJ Mical', url: 'https://ftp.icm.edu.pl/packages/aminet/misc/antiq/AmigaInc.txt' },
    bobluni: { title: 'English Amiga Board: Rekorde in Amiga-Demos', url: 'https://eab.abime.net/showthread.php?p=1684169' },
    boingTrick: { title: 'Hacker News: Wie die Boing-Demo funktioniert', url: 'https://news.ycombinator.com/item?id=12330689' },
    c64WikiDemo: { title: 'C64-Wiki: Demo', url: 'https://www.c64-wiki.com/wiki/Demo' },
    carre: { title: 'Arnaud Carré: Graphics Tricks from Boomers', url: 'https://arnaud-carre.github.io/2024-09-08-4ktribute/' },
    compute: { title: 'COMPUTE! 21, Februar 1982: Put A Rainbow In Your Atari', url: 'https://atarimagazines.com/compute/issue21/Put_A_Rainbow_In_Your_Atari.php' },
    farquhar: { title: 'Dave Farquhar: Amiga’s debut demonstration at CES, 1984', url: 'https://dfarq.homeip.net/amigas-debut-demonstration-at-ces-1984/' },
    fifthDream: { title: 'Pouët: Fifth Dream Reprise', url: 'https://www.pouet.net/prod.php?which=26551' },
    filfreJune: { title: 'Jimmy Maher: The 68000 Wars, Part 2', url: 'https://www.filfre.net/2015/04/the-68000-wars-part-2-jack-is-back/' },
    filfreLorraine: { title: 'Jimmy Maher: The 68000 Wars, Part 1', url: 'https://www.filfre.net/2015/03/the-68000-wars-part-1-lorraine/' },
    intuition: { title: 'Demozoo: Intuition', url: 'https://demozoo.org/groups/11451/' },
    megademo: { title: 'Pouët: Megademo von Dragons', url: 'https://www.pouet.net/prod.php?which=3841' },
    nishiran: { title: 'Pouët: Nishiran Preversion', url: 'https://www.pouet.net/prod.php?which=17731' },
    phenomena: { title: 'Internet Archive: Sammlung von Amiga-Demos', url: 'https://archive.org/details/commodore-amiga-demos-various-exe' },
    pouetTimeline: { title: 'Pouët: Timeline of demo effects', url: 'https://www.pouet.net/topic.php?which=9413' },
    recollectionFirsts: { title: 'Recollection: World Firsts and Records', url: 'https://www.atlantis-prophecy.org/recollection/?load=world_of_demos' },
    recollectionSurvey: { title: 'Recollection: Survey', url: 'https://www.atlantis-prophecy.org/recollection/?load=online_issues&issue=1&sub=article&id=17' },
    stNews: { title: 'ST NEWS: The history of demo programming on the ST', url: 'https://st-news.com/issues/st-news-volume-7-issue-3/reviews/the-st-demo-scene-a-history' },
    unlimitedBobs: { title: 'Pouët: Unlimited Bobs', url: 'https://www.pouet.net/prod.php?which=107244' },
    wikipediaAmiga: { title: 'Wikipedia: Amiga', url: 'https://en.wikipedia.org/wiki/Amiga' }
};

export const histories = {
    'raster-bars': {
        lead: 'Die Idee ist älter als die Demoszene. Wer sie als Erster in eine Demo gesteckt hat, ist offen.',
        entries: [
            {
                when: 'Februar 1982',
                certainty: 'proven',
                text: 'Das Magazin COMPUTE! druckt ein Programm für die Heimcomputer von Atari ab, das in jeder Rasterzeile die Farbe wechselt. Es soll breite Balken, feine Abstufungen und ganze Regenbögen zaubern.',
                sources: ['compute']
            },
            {
                when: 'Januar 1986',
                certainty: 'told',
                text: 'Das früheste datierte Intro mit Rasterzeilen, das wir gefunden haben, stammt von der Swedish Cracking Crew auf dem C64. Das C64-Wiki nennt den 28. Januar.',
                sources: ['c64WikiDemo']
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
                text: 'Erst auf der nächsten CES springt der Ball auch seitwärts, und ein aufgenommener Schlag wandert dazu von Lautsprecher zu Lautsprecher. So rekonstruiert es Jimmy Maher. Eine andere Nacherzählung legt beides schon in den Januar.',
                sources: ['filfreJune', 'farquhar']
            },
            {
                when: 'Der Trick',
                certainty: 'told',
                text: 'Der Ball steht einmal im Speicher und wird nie neu gezeichnet. Es verschiebt sich nur der Ausschnitt, den der Amiga zeigt, und für die Drehung tauschen die Farben reihum die Plätze. Unsere Fassungen machen es sich leichter und blättern durch fertige Bilder.',
                sources: ['boingTrick']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Besucher sollen nach dem „richtigen“ Computer hinter dem Prototyp gesucht haben. Die Geschichte ist zu schön, um sie wegzulassen. In der Wikipedia steht dahinter aber der Vermerk, dass die angegebene Quelle sie nicht bestätigt.',
                sources: ['wikipediaAmiga']
            }
        ]
    },
    'endless-bobs': {
        lead: 'Erst zählte man um die Wette, wie viele Bobs auf einmal gehen. Dann kam ein Trick, mit dem sich das Zählen erledigt hatte.',
        entries: [
            {
                when: 'Herbst 1989',
                certainty: 'told',
                text: 'Auf dem Amiga steht die Zahl schon im Programm: „Bobluni II“ von Visual Arts zeigt im Oktober 220 Bobs, im November heißt eine Demo von Phenomena schlicht „420 Bobs“.',
                sources: ['bobluni', 'phenomena']
            },
            {
                when: 'März 1990',
                certainty: 'proven',
                text: 'Das „Megademo“ der französischen Gruppe Dragons zeigt unbegrenzte Bobs von Corsair, und in den Kommentaren schwärmen sie noch Jahre später davon. Im selben Jahr heißen gleich mehrere Amiga-Demos einfach „Unlimited Bobs“.',
                sources: ['megademo', 'unlimitedBobs', 'intuition']
            },
            {
                when: 'Danach',
                certainty: 'told',
                text: 'Der Trick wandert zum Atari. Dort berichtet eine Gruppe, Corsair habe ihr für die Umsetzung seine Formeln gegeben. Arnaud Carré nennt für den ST „Dark Side of the Spoon“ von ULM als Beispiel.',
                sources: ['megademo', 'carre']
            },
            {
                when: 'Offen',
                certainty: 'open',
                text: 'Wer die Idee hatte. Unter einem Intro der Dragons vom November 1989 steht, der Effekt sei damals schon bekannt gewesen. Auf die Frage nach einem älteren Titel hat niemand geantwortet.',
                sources: ['nishiran']
            }
        ]
    }
};
