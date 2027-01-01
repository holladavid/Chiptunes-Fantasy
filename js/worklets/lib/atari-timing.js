// Die Takte eines Atari 1040 STF mit PAL-Bild. Ein Quarz von 32,084988 MHz treibt alles: geteilt durch 4 den
// 68000, geteilt durch 16 den YM2149. Nur der MFP hat seinen eigenen.

export const ST_CPU_CLOCK = 8021247;
export const CPU_CLOCKS_PER_YM_CLOCK = 4;
export const ST_YM_CLOCK = ST_CPU_CLOCK / CPU_CLOCKS_PER_YM_CLOCK;
export const CPU_CLOCKS_PER_LINE = 512;
export const LINES_PER_PICTURE = { PAL: 313, NTSC: 263 };

// Musikdateien runden den Takt des ST auf 2 MHz. Andere Werte meinen andere Rechner und bleiben, wie sie sind.
const NOMINAL_ST_CLOCK = 2_000_000;

export function actualYmClock(headerClock) {
    if (!Number.isFinite(headerClock) || headerClock < 250_000 || headerClock > 8_000_000) return ST_YM_CLOCK;
    return Math.abs(headerClock - NOMINAL_ST_CLOCK) < 10_000 ? ST_YM_CLOCK : headerClock;
}

// Takte des YM2149 zwischen zwei Aufrufen der Musikroutine. Auf dem ST heißt 50 Hz: einmal je Bild, und ein
// Bild dauert 313 Zeilen. Das sind 50,05 Hz.
export function ymClocksPerCall(hz, ymClock) {
    if (ymClock === ST_YM_CLOCK) {
        if (hz === 50) return CPU_CLOCKS_PER_LINE * LINES_PER_PICTURE.PAL / CPU_CLOCKS_PER_YM_CLOCK;
        if (hz === 60) return CPU_CLOCKS_PER_LINE * LINES_PER_PICTURE.NTSC / CPU_CLOCKS_PER_YM_CLOCK;
    }
    return ymClock / hz;
}
