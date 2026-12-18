// Echte Laufzeit von Tracker-Modulen (MOD/XM) in 50-Hz-Frames.
//
// Die Paula-Worklets spielen ein Modul über Orders, Zeilen und Ticks, ein Tick dauert 2,5/BPM Sekunden,
// also 125/BPM Frames. simulateTrackerPass() spielt den ersten Durchlauf mit denselben Regeln
// (Fxx Speed/Tempo, Bxx, Dxx, EEx) durch und liefert die Gesamtlänge sowie die Startzeit jeder
// gespielten Zeile, damit Anzeige, Länge und Seeking zusammenpassen.
//
// Ein Durchlauf endet, sobald die Wiedergabe ans Ende der Order-Liste läuft oder ein Sprung auf eine
// gleiche oder frühere Order zeigt (die Worklets setzen ihre Laufzeit an derselben Stelle auf 0).

export const TRACKER_FRAMES_PER_BPM_TICK = 125;

export function simulateTrackerPass({ orderTable, songLength, patterns, numChannels = 4, speed = 6, bpm = 125 }, maxFrames = 50 * 3600) {
    if (!orderTable || !patterns || !(songLength > 0)) return null;
    const orders = [], rows = [], starts = [], speeds = [], bpms = [];
    let order = 0, row = 0, frames = 0;

    for (let guard = 0; guard < 400000 && frames < maxFrames; guard++) {
        if (order >= songLength) break;
        const pattern = patterns[orderTable[order]];
        if (!pattern) break;
        orders.push(order); rows.push(row); starts.push(frames); speeds.push(speed); bpms.push(bpm);

        let breakOrder = -1, breakRow = 0, patternDelay = 0;
        for (let channel = 0; channel < numChannels; channel++) {
            const offset = (row * numChannels + channel) * 6;
            const effect = pattern.data[offset + 4];
            const param = pattern.data[offset + 5];
            if (effect === 0x0F && param > 0) {
                if (param < 32) speed = param; else bpm = param;
            } else if (effect === 0x0B) {
                breakOrder = param; breakRow = 0;
            } else if (effect === 0x0D) {
                breakOrder = order + 1; breakRow = ((param >> 4) * 10) + (param & 0x0F);
            } else if (effect === 0x0E && (param >> 4) === 0x0E) {
                patternDelay = param & 0x0F;
            }
        }
        frames += speed * (patternDelay + 1) * TRACKER_FRAMES_PER_BPM_TICK / bpm;

        if (breakOrder >= 0) {
            const target = breakOrder % songLength;
            if (target <= order) break; // Sprung zurück: Durchlauf beendet
            const next = patterns[orderTable[target]];
            order = target;
            row = (breakRow >= 0 && breakRow < (next ? next.numRows : 64)) ? breakRow : 0;
        } else if (++row >= pattern.numRows) {
            row = 0; order++;
        }
    }

    return {
        frames: Math.max(1, Math.round(frames)),
        count: orders.length,
        orders: Uint16Array.from(orders),
        rows: Uint16Array.from(rows),
        starts: Float32Array.from(starts),
        speeds: Uint8Array.from(speeds),
        bpms: Uint16Array.from(bpms),
    };
}

// Index der gespielten Zeile, die zur Zielzeit (in Frames) läuft.
export function findTimelineRow(timeline, frame) {
    let low = 0, high = timeline.count - 1;
    while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (timeline.starts[middle] <= frame) low = middle; else high = middle - 1;
    }
    return low;
}
