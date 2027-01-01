// === js/visuals/dse/atari/castle-keep.js ===
// Die Burg selbst: Bergfried, Treppenturm, Torhaus, Rundturm und Mauern, Stein für Stein gesetzt. Auf
// dem ST steht so ein Bild fertig im Speicher; hier entsteht es einmal je Bildgröße. Was sich bewegt,
// die Fenster und die Fackel, meldet es als Liste, damit die Szene sie in jedem Bild neu füllt.

import { BAYER, clamp01, hash } from './atari-kit.js';

// Register der ganzen Szene
export const BLACK = 0;
export const DEEP = 2;             // Fels im Schatten
export const SLATE = 3;            // Fels im Licht
export const SHADE = 4;            // Schnee: tiefer Schatten
export const DRIFT = 5;            // Schnee: Halbschatten
export const BASALT = 6;           // Mauerwerk von dunkel nach hell
export const GRANITE = 7;
export const QUOIN = 8;
export const NEEDLE = 9;           // Fichten
export const SNOW = 10;
export const CREST = 11;           // frischer Schnee im Mondlicht

// base: Zeile, auf der die Burg steht. picture malt mit block() in Registernummern.
export function buildCastle(picture, w, h, base) {
    const horizon = Math.floor(h * 0.55);
    const wide = Math.max(24, Math.min(Math.floor(w * (w < h * 0.85 ? 0.84 : 0.56)), Math.floor(Math.min(w, h) * 0.95)));
    const left = Math.floor(w / 2 - wide / 2);
    const part = (share, least = 1) => Math.max(least, Math.floor(wide * share));
    const windows = [];
    const rect = (x, y, width, height, register) => picture.block(Math.floor(x), Math.floor(y), Math.floor(x + width), Math.floor(y + height), register);

    const wall = (x, y, width, height, shadow, seed, corners = '') => {
        const lit = Math.max(1, Math.floor(width * (1 - shadow)));
        rect(x, y, width, height, BLACK);
        rect(x, y, lit, height, BASALT);
        if (width >= 5 && height >= 4) {
            for (let row = 0; row < height; row++) {
                for (let column = 0; column < lit; column++) {
                    // Zum Schatten hin verlieren die Steine ihr Licht.
                    const stone = STONES[((row + seed) & 63) * 64 + ((column + seed * 3) & 63)];
                    const tone = column > lit * 0.78 && stone >= 2 ? stone - 1 : stone;
                    if (tone !== 1) rect(x + column, y + row, 1, 1, [BLACK, BASALT, GRANITE, QUOIN][tone]);
                }
            }
        }
        if (height < 4) return;
        for (let row = 0, turn = 0; row < height - 1; row += 3, turn++) {
            if (corners.includes('l')) {
                rect(x, y + row, Math.min(width, turn & 1 ? 3 : 2), 2, QUOIN);
                if (turn & 1) rect(x, y + row, 1, 1, SNOW);
            }
            if (corners.includes('r') && width >= 8 && row + 1 < height - 1) {
                rect(x + width - (turn & 1 ? 2 : 3), y + row + 1, turn & 1 ? 2 : 3, 2, GRANITE);
                rect(x + width - (turn & 1 ? 2 : 3), y + row + 1, 1, 2, BASALT);
            }
        }
    };

    // Runder Turm: Das Licht fällt von links und läuft weich um die Rundung.
    const tower = (x, y, width, height) => {
        for (let row = 0; row < height; row++) {
            for (let column = 0; column < width; column++) {
                const around = column / Math.max(1, width - 1);
                let light = around < 0.08 ? 0.78 + around * 2.2 : Math.max(0, Math.cos(Math.min(Math.PI, (around - 0.08) * 2.55) * 0.55));
                light *= 3.15;
                if ((row & 3) === 0 || ((column + ((row >> 2) & 1) * 3) % 6 === 0 && around < 0.75)) light -= 0.75;
                const tone = Math.min(4, Math.max(0, Math.min(3.6, light)) + BAYER[(row & 3) * 4 + (column & 3)]) | 0;
                rect(x + column, y + row, 1, 1, [BLACK, BASALT, GRANITE, QUOIN, SNOW][tone]);
            }
        }
    };

    // Verschneites Dach: ridge ist die Breite des Firsts, 0 für einen Kegel
    const roof = (x, y, width, height, ridge, hasIcicles = false) => {
        const span = width + 4;
        for (let row = 0; row < height; row++) {
            const share = row / Math.max(1, height);
            const across = Math.max(ridge > 0 ? 3 : 1, Math.floor(span * (ridge > 0 ? 1 - share * (1 - ridge) : (1 - share) ** 1.08)));
            const from = x - 2 + Math.floor((span - across) / 2);
            if (row === 0) {
                rect(from, y, across, 1, BLACK);
                continue;
            }
            for (let column = 0; column < across; column++) {
                // Vier Schneetöne nach der Rundung, mit Dither verbunden
                const level = clamp01((column / across - 0.16) / 0.72) * 3.4 + BAYER[(row & 3) * 4 + (column & 3)] * 0.8 - 0.3;
                rect(from + column, y - row, 1, 1, [CREST, SNOW, DRIFT, SHADE][Math.max(0, Math.min(3, level | 0))]);
            }
        }
        if (ridge > 0) rect(x - 2 + Math.floor((span - span * ridge) / 2), y - height, Math.max(3, Math.floor(span * ridge)), 1, CREST);
        if (!hasIcicles || span < 10) return;
        for (let i = x - 1; i < x + width; i += 3) rect(i, y + 1, 1, (i * 7) % 3 + 1, i < x + width * 0.55 ? SNOW : DRIFT);
    };

    // Gotisches Fenster. kind sagt der Szene, wer es beleuchtet.
    const window = (x, y, width, height, kind) => {
        [x, y, width, height] = [Math.floor(x), Math.floor(y), Math.max(2, Math.floor(width)), Math.max(3, Math.floor(height))];
        rect(x - 1, y - 1, width + 2, height + 2, BLACK);
        rect(x - 1, y, 1, height, GRANITE);
        rect(x - 1, y + height, width + 2, 1, SNOW);
        rect(x - 1, y + height, Math.max(1, (width + 2) * 0.6), 1, CREST);
        windows.push({ x, y, width, height, kind });
    };

    // Bergfried mit Schornstein, Walmdach und Eisenkreuz
    const headroom = Math.max(12, base - 6);
    const keep = { width: part(0.21, 8), height: Math.min(Math.floor(wide * 0.34), Math.floor(headroom * 0.72)), x: left + part(0.38) };
    keep.y = base - keep.height;
    const keepRoof = Math.max(4, Math.floor(keep.height * 0.24));
    const keepMiddle = keep.x + (keep.width >> 1);
    const tip = Math.max(2, keep.y - keepRoof - Math.max(4, Math.floor(keep.height * 0.14)));
    wall(keep.x, keep.y, keep.width, keep.height, 0.34, 11, 'l');
    const chimney = { x: keep.x + Math.floor(keep.width * 0.76), height: Math.max(3, Math.floor(keepRoof * 0.65)) };
    roof(keep.x, keep.y, keep.width, keepRoof, 0.38);
    rect(chimney.x, keep.y - chimney.height - 2, 2, chimney.height, BASALT);
    rect(chimney.x - 1, keep.y - chimney.height - 2, 4, 1, SNOW);
    rect(keepMiddle, tip, 1, keep.y - keepRoof - tip, SNOW);
    rect(keepMiddle - 2, tip + 2, 5, 1, QUOIN);
    const pane = [Math.max(2, keep.width * 0.18), Math.max(3, keep.height * 0.15)];
    window(keep.x + keep.width * 0.28, keep.y + keep.height * 0.12, ...pane, 'keep');
    if (keep.width >= 18) window(keep.x + keep.width * 0.6, keep.y + keep.height * 0.12, ...pane, 'hall');

    // Treppenturm, schlank wie eine Nadel
    const stair = { width: part(0.068, 4), height: Math.floor(keep.height * 0.76) };
    stair.x = keep.x - Math.floor(stair.width * 0.85);
    stair.y = base - stair.height;
    const stairRoof = Math.max(5, Math.floor(stair.width * 1.35));
    tower(stair.x, stair.y, stair.width, stair.height);
    roof(stair.x, stair.y, stair.width, stairRoof, 0);
    rect(stair.x + (stair.width >> 1), stair.y - stairRoof - 2, 1, 2, SNOW);

    // Westmauer mit Zinnen, Wachturm und Erker
    const gate = { width: part(0.38, 12), height: Math.max(8, Math.floor(keep.height * 0.52)), x: left + part(0.2) };
    gate.y = base - gate.height;
    const west = { x: left + part(0.03), width: part(0.13, 6), height: Math.floor(keep.height * 0.62) };
    west.y = base - west.height + 1;
    const curtain = { x: west.x + west.width - 1, height: Math.floor(keep.height * 0.44) };
    curtain.width = Math.max(2, gate.x - curtain.x + 2);
    wall(curtain.x, base - curtain.height, curtain.width, curtain.height, 0.25, 27);
    for (let x = curtain.x; x < curtain.x + curtain.width - 2; x += 4) {
        rect(x, base - curtain.height - 2, 2, 2, BASALT);
        rect(x, base - curtain.height - 3, 2, 1, SNOW);
    }
    wall(west.x, west.y, west.width, west.height, 0.38, 5, 'l');
    roof(west.x, west.y, west.width, Math.max(4, Math.floor(west.width * 0.55)), 0, true);
    if (west.width >= 8) window(west.x + west.width * 0.38, west.y + west.height * 0.24, 2, 4, 'west');
    const bay = { x: left - 1, y: west.y - 2, width: part(0.052, 3), height: Math.max(5, Math.floor(west.height * 0.5)) };
    tower(bay.x, bay.y, bay.width, bay.height);
    for (let step = 0; step < 3; step++) rect(bay.x + step, bay.y + bay.height + step, Math.max(1, bay.width - step * 2), 1, step === 0 ? GRANITE : BLACK);
    roof(bay.x, bay.y, bay.width, Math.max(4, Math.floor(bay.width * 1.35)), 0);

    // Torhaus: Zahnfries, Gaube, Wappen, Spitzbogen mit Fallgatter und die Schlupfpforte daneben
    const gateRoof = Math.max(4, Math.floor(gate.height * 0.42));
    wall(gate.x, gate.y, gate.width, gate.height, 0.18, 42, 'lr');
    if (gate.height >= 14) {
        rect(gate.x, gate.y + 1, gate.width, 1, BLACK);
        for (let x = gate.x + 2; x < gate.x + gate.width - 2; x += 3) rect(x, gate.y + 2, 1, 2, BLACK);
    }
    roof(gate.x, gate.y, gate.width, gateRoof, 0.58, true);
    if (gateRoof >= 6 && gate.width >= 24) {
        const dormer = { x: gate.x + Math.floor(gate.width * 0.43), height: Math.max(4, Math.floor(gateRoof * 0.55)) };
        dormer.y = gate.y - dormer.height - 1;
        rect(dormer.x, dormer.y, 5, dormer.height, BLACK);
        rect(dormer.x, dormer.y, 1, dormer.height, GRANITE);
        roof(dormer.x, dormer.y, 5, 3, 0);
        windows.push({ x: dormer.x + 1, y: dormer.y + 1, width: 3, height: Math.max(1, dormer.height - 2), kind: 'attic' });
    }
    const arch = { width: Math.max(5, Math.floor(gate.width * 0.24)), height: Math.max(6, Math.floor(gate.height * 0.56)) };
    arch.x = gate.x + Math.floor(gate.width * 0.48) - (arch.width >> 1);
    arch.y = base - arch.height;
    const apex = Math.max(2, Math.floor(arch.height * 0.38));
    if (gate.width >= 28) {
        rect(arch.x - 2, arch.y - 3, arch.width + 4, arch.height + 3, BASALT);
        rect(arch.x - 2, arch.y - 3, arch.width + 4, 1, SNOW);
        rect(arch.x + (arch.width >> 1) - 1, arch.y - 6, 3, 2, QUOIN);
    }
    for (let row = 0; row < arch.height; row++) {
        const across = Math.max(2, Math.floor(arch.width * (row < apex ? Math.sqrt((row + 1) / apex) : 1)));
        const from = arch.x + ((arch.width - across) >> 1);
        rect(from - 1, arch.y + row, across + 2, 1, GRANITE);
        rect(from, arch.y + row, across, 1, BLACK);
        if (row < apex) rect(from - 1, arch.y + row, 1, 1, QUOIN);
    }
    if (arch.width >= 6) for (let x = arch.x + 1; x < arch.x + arch.width - 1; x += 2) rect(x, arch.y + apex, 1, arch.height * 0.32, GRANITE);
    if (gate.width >= 24) {
        const [width, height] = [Math.max(2, Math.floor(arch.width * 0.42)), Math.max(4, Math.floor(arch.height * 0.58))];
        const x = arch.x - width - 4;
        rect(x - 1, base - height - 1, width + 2, height + 1, GRANITE);
        rect(x, base - height, width, height, BLACK);
        rect(x + (width >> 1), gate.y + gate.height * 0.28, 1, 3, BLACK);
    }

    // Der große Rundturm springt vor, sein Kegeldach trägt einen Ausguck.
    const round = { width: part(0.195, 7), base: Math.min(horizon - 2, base + 2), height: Math.floor(keep.height * 0.68) };
    round.x = gate.x + gate.width - Math.max(2, Math.floor(round.width * 0.26));
    round.y = round.base - round.height;
    const roundRoof = Math.max(6, Math.floor(round.width * 0.68));
    tower(round.x, round.y, round.width, round.height);
    rect(round.x - 1, round.y, round.width + 2, 2, BLACK);
    rect(round.x - 1, round.y, round.width * 0.55, 1, QUOIN);
    roof(round.x, round.y, round.width, roundRoof, 0, true);
    if (round.width >= 12 && roundRoof >= 8) {
        const lookout = { x: round.x + Math.floor(round.width * 0.62), width: Math.max(3, Math.floor(round.width * 0.28)), height: Math.max(3, Math.floor(roundRoof * 0.34)) };
        lookout.y = round.y - Math.floor(roundRoof * 0.28) - lookout.height;
        rect(lookout.x, lookout.y, lookout.width, lookout.height, BLACK);
        rect(lookout.x, lookout.y, 1, lookout.height, GRANITE);
        rect(lookout.x - 1, lookout.y - 1, lookout.width + 2, 1, SNOW);
    }
    window(round.x + round.width * 0.26, round.y + round.height * 0.28, Math.max(2, round.width * 0.2), Math.max(3, round.height * 0.2), 'round');

    // Ostmauer und Vorposten
    const east = { width: part(0.13, 6), base: Math.min(horizon - 2, base + 1), height: Math.floor(keep.height * 0.46) };
    east.x = left + wide - east.width;
    east.y = east.base - east.height;
    const link = { x: round.x + round.width - 1, height: Math.floor(keep.height * 0.34) };
    link.width = Math.max(2, east.x - link.x + 1);
    wall(link.x, east.base - link.height, link.width, link.height, 0.45, 19);
    rect(link.x, east.base - link.height - 1, link.width, 1, SNOW);
    rect(link.x, east.base - link.height - 1, link.width * 0.5, 1, CREST);
    wall(east.x, east.y, east.width, east.height, 0.52, 31, 'l');
    roof(east.x, east.y, east.width, Math.max(3, Math.floor(east.width * 0.52)), 0);
    if (east.width >= 8) window(east.x + east.width * 0.28, east.y + east.height * 0.25, 2, 3, 'east');

    // Wehen vor den Mauern, damit die Burg im Schnee steht und nicht darauf
    for (let x = left - 2; x <= left + wide + 2; x++) {
        const share = (x - left) / wide;
        const foot = share > 0.56 ? round.base : base;
        if (x >= arch.x && x < arch.x + arch.width) continue;
        const tall = Math.max(1, Math.round((Math.sin(share * 14) * 0.5 + 0.8) * 2 + hash(x >> 1) * 0.8));
        rect(x, foot - tall, 1, tall + 1, share < 0.54 ? CREST : (share < 0.76 ? SNOW : DRIFT));
    }

    return {
        windows, left, right: left + wide,
        gate: { x: arch.x + (arch.width >> 1), y: base, width: arch.width, torch: [arch.x - 2, arch.y + Math.floor(arch.height * 0.36)] },
        smoke: [chimney.x + 1, keep.y - chimney.height - 3],
        tips: [[keepMiddle, tip], [stair.x + (stair.width >> 1), stair.y - stairRoof - 2], [round.x + (round.width >> 1), round.y - roundRoof]],
        orbit: { x: keepMiddle, y: keep.y - Math.floor(keepRoof * 0.75), wide: Math.max(5, keep.width * 0.72) }
    };
}

// Bruchstein: 0 Fuge, 1 Grund, 2 heller Stein, 3 Kante
const STONES = Uint8Array.from({ length: 64 * 64 }, (_, at) => {
    const [x, y] = [at & 63, at >> 6];
    const isSeam = (y & 3) === 0 || ((x + ((y >> 2) & 1) * 4) & 7) === 0;
    const grain = hash(at * 3 + 11);
    if (isSeam) return (y & 3) === 0 && grain < 0.12 ? 3 : 0;
    if (hash((y >> 2) * 97 + (x >> 2) + 5) < 0.36) return grain < 0.25 ? 3 : 2; // Stellen, an denen der Putz fehlt
    return grain < 0.12 ? 2 : (grain > 0.93 ? 0 : 1);
});
