// === js/audio/performance-check.js ===
// Rechnet die Rohwerte des Leistungstests aus: Auslastung, Aussetzer, Urteil und der Text zum
// Weitergeben. Ohne DOM und ohne Audio.

export const TIGHT_LOAD_PERCENT = 70; // darüber bleibt kaum Luft für andere Programme
const LAG_MILLISECONDS = 5; // kleinere Sprünge sind Messrauschen
const LONG_FRAME_MILLISECONDS = 50;
const SMOOTH_FPS = 30; // darunter ruckeln die Effekte sichtbar

const round = (value, digits = 1) => (Number.isFinite(value) ? Number(value.toFixed(digits)) : null);
const sum = (values) => values.reduce((total, value) => total + value, 0);

// Verspätet sich die Tonzeit dauerhaft gegen die Uhr, fehlte Ton. Holt der Puffer die Verspätung
// wieder auf, zählt sie nicht.
function lostToLag(windows) {
    const lag = windows.map(({ lead }) => lead);
    for (let i = lag.length - 2; i >= 0; i--) lag[i] = Math.min(lag[i], lag[i + 1]);
    return sum(lag.slice(1).map((value, i) => value - lag[i]).filter((step) => step > LAG_MILLISECONDS));
}

// Chrome wirft verspätete Puffer weg und spielt Stille, ohne dass seine Tonzeit zurückfällt. Dort
// zählt deshalb nur der Zähler des Browsers (playbackStats). Andere Browser haben ihn nicht; die
// Tonzeit zeigt dann nur Aussetzer durch anhaltende Überlast.
export function summarizeAudio(windows, statsBefore, statsAfter) {
    const audio = sum(windows.map((w) => w.audio));
    const isCounted = Boolean(statsBefore && statsAfter);
    const lost = isCounted
        ? (statsAfter.underrunDuration - statsBefore.underrunDuration) * 1000
        : lostToLag(windows);
    return {
        load: round(sum(windows.map((w) => w.busy)) / audio * 100),
        peakLoad: round(Math.max(...windows.map((w) => w.busy / w.audio * 100))),
        worstBlockMs: round(Math.max(...windows.map((w) => w.worst))),
        lostMs: round(Math.max(0, lost)),
        gaps: isCounted ? statsAfter.underrunEvents - statsBefore.underrunEvents : null
    };
}

// times: Beginn jedes Bildes. work: Millisekunden, die der Hauptthread für das Bild gebraucht hat.
// Ist work klein und die Bildrate trotzdem niedrig, bremst die Grafikausgabe.
export function summarizeFrames(times, work = []) {
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    const sorted = [...work].sort((a, b) => a - b);
    const frameWorkMs = sorted.length ? round(sorted[sorted.length >> 1]) : null;
    if (!gaps.length) return { fps: 0, longFrames: 0, frameWorkMs };
    return {
        fps: round(1000 * gaps.length / (times[times.length - 1] - times[0]), 0),
        longFrames: gaps.filter((gap) => gap > LONG_FRAME_MILLISECONDS).length,
        frameWorkMs
    };
}

export function describePicture(results) {
    const rates = results.map(({ fps }) => fps);
    const slowest = Math.min(...rates);
    const range = slowest === Math.max(...rates) ? slowest : `${slowest} TO ${Math.max(...rates)}`;
    return `PICTURE: ${range} FPS${slowest < SMOOTH_FPS ? '. THE DEMO EFFECTS STUTTER.' : ''}`;
}

export function rateResult({ lostMs, load }) {
    if (lostMs > 0) return 'dropouts';
    return load >= TIGHT_LOAD_PERCENT ? 'tight' : 'ok';
}

export function summarizeVerdict(results) {
    const named = (rating) => results.filter((result) => rateResult(result) === rating).map(({ name }) => name).join(', ');
    const dropouts = named('dropouts');
    if (dropouts) return { rating: 'dropouts', text: `DROPOUTS WITH: ${dropouts}` };
    const tight = named('tight');
    if (tight) return { rating: 'tight', text: `NO DROPOUTS, BUT CLOSE TO THE LIMIT: ${tight}` };
    return { rating: 'ok', text: 'EVERY CORE PLAYS WITHOUT DROPOUTS' };
}

export function formatReport({ version, date, device, results, isCounted, error }) {
    const lines = [`Chiptunes Fantasy v${version} · Speed Test · ${date}`];
    for (const [key, value] of Object.entries(device)) {
        if (value !== null && value !== undefined && value !== '') lines.push(`${key}: ${value}`);
    }
    lines.push(`dropouts: ${isCounted ? 'counted by the browser' : 'estimated, this browser does not count them'}`);
    for (const result of results) {
        const lost = `${result.lostMs} ms lost${result.gaps ? ` in ${result.gaps} gaps` : ''}`;
        lines.push(`${result.core}: load ${result.load} %, peak ${result.peakLoad} %, longest block ${result.worstBlockMs} ms, `
            + `${lost}, ${result.fps} fps, ${result.longFrames} long frames, ${result.frameWorkMs} ms work per frame`);
    }
    if (error) lines.push(`stopped: ${error}`);
    return lines.join('\n');
}
