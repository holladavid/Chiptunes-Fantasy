// === js/visuals/dse/c64/exact/tunnel.js ===
// Tunnel aus der Tabelle: Zu jedem Feld steht fest, auf welche Stelle der Wand man dort schaut. Ein
// neues Bild heißt 1 000-mal nachschlagen, dafür braucht der 6510 knapp drei Bildzeiten.
//
// Die Tabelle ist viermal so groß wie der Bildschirm. Wer sie an einer anderen Stelle liest, schaut
// zur Seite. Jeder neue Ring am fernen Ende leuchtet so hell wie seine SID-Stimme.

import { approach, lerp, voiceLevel } from '../../demo-kit.js';
import { ExactPart } from './exact-part.js';
import { COLUMNS, MULTITEXT, ROWS, gradientCharset } from './vic-screen.js';

const WORLDS = [[0, 6, 14, 3], [0, 4, 10, 1], [0, 5, 13, 1], [0, 2, 8, 7]];
const TABLE_WIDTH = 2 * COLUMNS;
const TABLE_HEIGHT = 2 * ROWS;
const RINGS = 32;
const SECTORS = 32;
const DEPTHS = 64;

const angles = new Uint8Array(TABLE_WIDTH * TABLE_HEIGHT);  // 0 bis 255 je Umdrehung
const depths = new Uint8Array(TABLE_WIDTH * TABLE_HEIGHT);  // 0 vorn
for (let y = 0; y < TABLE_HEIGHT; y++) {
    for (let x = 0; x < TABLE_WIDTH; x++) {
        const dx = x + 0.5 - TABLE_WIDTH / 2;
        const dy = y + 0.5 - TABLE_HEIGHT / 2;
        angles[y * TABLE_WIDTH + x] = Math.floor((Math.atan2(dy, dx) / (2 * Math.PI) + 1) * 256) & 255;
        depths[y * TABLE_WIDTH + x] = Math.min(DEPTHS - 1, Math.floor(150 / Math.hypot(dx, dy)));
    }
}
// Helligkeit nach Tiefe: ganz nah und ganz fern ist es dunkler
const shades = Float32Array.from({ length: DEPTHS }, (_, depth) => Math.max(0, 1 - (depth / 46) ** 1.6));

export class ExactTunnel extends ExactPart {
    static frames = 3;

    constructor() {
        super();
        this.vic.modes.fill(MULTITEXT);
        this.vic.charset = gradientCharset(false);
        this.texture = new Uint8Array(RINGS * SECTORS); // Helligkeit der Wand
        this.pattern = 0;
        this.world = 3;
        this.flown = 0;
        this.writtenRing = -RINGS;
        this.turn = 0;
        this.turnSpeed = 20;
        this.direction = 1;
        this.look = 0;
    }

    compute(dt) {
        const { vic, pace, texture } = this;
        if (this.isEvery(4)) {
            this.world = (this.world + 1) % WORLDS.length;
            this.direction = -this.direction;
        }
        if (this.isEvery(8)) this.pattern = (this.pattern + 1) % 3;
        const calm = pace.state === 'afterglow' ? 0.5 : 1;
        this.flown += dt * lerp(8, 12, pace.tension) * calm * (1 + 0.5 * pace.impulse);
        this.turnSpeed += (this.direction * (16 + 26 * pace.tension) * calm - this.turnSpeed) * approach(0.3, dt);
        this.turn += this.turnSpeed * dt;
        this.look += dt * lerp(0.5, 1.1, pace.tension) * calm;
        this.writeRings();

        const left = Math.round(COLUMNS / 2 + 13 * Math.sin(this.look) + 4 * Math.sin(this.look * 2.3));
        const top = Math.round(ROWS / 2 + 8 * Math.sin(this.look * 0.8 + 1));
        const flown = Math.floor(this.flown);
        const turn = Math.floor(this.turn) & 255;
        for (let y = 0; y < ROWS; y++) {
            const row = (y + top) * TABLE_WIDTH + left;
            for (let x = 0; x < COLUMNS; x++) {
                const depth = depths[row + x];
                const ring = (depth + flown) & (RINGS - 1);
                const sector = ((angles[row + x] + turn) & 255) >> 3;
                vic.screen[y * COLUMNS + x] = texture[ring * SECTORS + sector] * shades[depth];
            }
        }
    }

    // Wand am fernen Ende, Ring für Ring
    writeRings() {
        const last = Math.floor(this.flown) + RINGS - 6;
        for (let ring = Math.max(this.writtenRing + 1, last - RINGS + 1); ring <= last; ring++) {
            const level = voiceLevel(this.metrics, Math.floor(ring / 4) % 3);
            const light = Math.min(255, 130 + 90 * level + 20 * this.hit);
            for (let sector = 0; sector < SECTORS; sector++) {
                const isLit = this.pattern === 0 ? ((ring >> 2) + (sector >> 2)) & 1
                    : this.pattern === 1 ? ((ring >> 1) + sector) & 4
                        : (ring & 7) < 2 || (sector & 7) < 2;
                this.texture[(ring & (RINGS - 1)) * SECTORS + sector] = isLit ? light : light * 0.38;
            }
        }
        this.writtenRing = last;
    }

    raster() {
        const { vic, pace } = this;
        const [background, first, second, third] = WORLDS[pace.state === 'afterglow' ? 0 : this.world];
        vic.fillRegister(vic.background, background);
        vic.fillRegister(vic.multi1, first);
        vic.fillRegister(vic.multi2, second);
        if (vic.color[0] !== third) vic.color.fill(third);
    }
}
