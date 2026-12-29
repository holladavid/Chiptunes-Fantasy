// === js/audio/track-navigation.js ===
// Reine Navigationsregeln, ohne DOM und ohne Audio:
// - „Weiter/Zurück“ wechselt immer das Stück.
// - Subsongs haben eigene Tasten und laufen nicht im Kreis.
// - Beim automatischen Abspielen folgen nur Subsongs, die Musik sind. Kurze Ingame-Signale
//   und Soundeffekte bleiben über die Subsong-Tasten erreichbar.

export const AUTOPLAY_MIN_SUBSONG_SECONDS = 10;

// Beginnt ohne aktives Stück (index < 0) vorne bzw. hinten; -1 bei leerer Bibliothek.
export function neighborTrackIndex(index, count, step) {
    if (!(count > 0)) return -1;
    if (index < 0) return step < 0 ? count - 1 : 0;
    return (index + step + count) % count;
}

export function neighborSubsong(current, total, step) {
    const target = current + step;
    return target >= 1 && target <= total ? target : null;
}

// seconds[i] ist die Länge von Subsong i + 1. Unbekannte Längen gelten als Musik.
export function nextAutoplaySubsong({ current, total, seconds = [], playAll = false }) {
    for (let subsong = current + 1; subsong <= total; subsong++) {
        const length = seconds[subsong - 1];
        if (playAll || !Number.isFinite(length) || length >= AUTOPLAY_MIN_SUBSONG_SECONDS) return subsong;
    }
    return null;
}
