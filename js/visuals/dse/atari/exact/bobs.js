// === js/visuals/dse/atari/exact/bobs.js ===
// 48 Bobs mit 25 Bildern je Sekunde, jeder fertig in allen Größen und Lagen im Speicher, der Prozessor
// stanzt sie aus und setzt sie ein.
//
// Im Climax kommt der alte Trick der „unbegrenzten Bobs“: Acht Bilder liegen im Speicher und werden
// reihum angezeigt. Je Bild kommt ein einziger neuer Bob pro Kette dazu, gelöscht wird nichts. Weil im
// nächsten Durchlauf jeder Nachfolger ein Stück weiter steht, scheinen alle zu laufen. Die Ketten wachsen,
// bis das Bild voll ist, dann werden sie wieder kurz.

import { AtariBobs } from '../lissajous-bobs.js';
import { ShifterField, dim } from '../atari-kit.js';
import { ExactPart } from './exact-part.js';
import { HEIGHT, WIDTH } from './shifter-screen.js';

const PAGES = 8;
const LAPS = 45;                       // so oft geht es reihum, dann sind die Ketten lang genug
const SHORT = 8;                       // so viele Bobs hat eine kurze Kette

export class ExactBobs extends ExactPart {
    static frames = 2;
    static Motion = AtariBobs;

    constructor() {
        super();
        this.pages = Array.from({ length: PAGES }, () => new ShifterField(true));
        this.turn = 0;                 // umgeblätterte Seiten, im Climax seit Beginn des Tricks
        this.owedTurns = 0;
        this.heads = [];               // Spitzen der drei Ketten in den letzten Bildern, die neusten zuerst
        this.isEndless = false;
    }

    build() {
        for (const page of this.pages) page.fit(WIDTH, HEIGHT);
    }

    compute() {
        const isEndless = this.pace.state === 'climax';
        if (isEndless !== this.isEndless) this.turn = 0;
        this.isEndless = isEndless;
        if (isEndless) return;
        const { motion } = this;
        motion.project(WIDTH, HEIGHT);
        motion.bobs.sort((a, b) => b.z - a.z || a.bob - b.bob);
        this.paintPage(this.turn++ % 2, motion.bobs, true);
    }

    paintPage(number, bobs, isFresh) {
        const { motion, pages, st } = this;
        const page = motion.field = pages[number];
        if (isFresh) page.wipe();
        for (const bob of bobs) motion.paintBob(bob);
        st.picture = page.cells;
    }

    // Nächste Seite: Die Bobs einer Seite liegen immer acht Bilder auseinander.
    turnPage() {
        const { heads, turn } = this;
        const isFresh = turn % (PAGES * LAPS) < PAGES;
        const bobs = isFresh ? heads.filter((_, age) => age % PAGES === 0).reverse() : heads.slice(0, 1);
        this.paintPage(turn % PAGES, bobs.flat(), isFresh);
        this.turn++;
    }

    raster(dt) {
        const { motion, motion: { colors: { colors } }, pace, heads } = this;
        this.owedTurns = Math.min(3, this.owedTurns + dt * 50);
        for (; this.owedTurns >= 1 - 1e-6; this.owedTurns--) {
            motion.project(WIDTH, HEIGHT);
            // Ohne das Licht der Welle, denn auf acht Seiten verteilt würde es flackern
            heads.unshift(motion.bobs.filter(({ link }) => link === 0).map((bob) => ({ ...bob, glow: 0 })));
            if (heads.length > PAGES * SHORT) heads.pop();
            if (this.isEndless) this.turnPage();
        }
        this.loadFigure(colors);
        this.paintBackdrop([0x000, 0x001, dim(colors[0], 0.5 + 0.4 * pace.impulse), dim(colors[20], 0.5), 0x001, 0x000]);
    }
}
