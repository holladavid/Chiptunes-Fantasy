// === js/audio/master-volume.js ===
// Eine Quelle für die Lautstärke: Regler, Master-Gain und Speicherstand nutzen denselben Wert.

export const VOLUME_STORAGE_KEY = 'chiptunes-fantasy.volume.v1';
export const DEFAULT_MASTER_VOLUME = 0.85;

export function clampVolume(value, fallback = DEFAULT_MASTER_VOLUME) {
    const volume = typeof value === 'string' && value.trim() === '' ? NaN : Number(value ?? NaN);
    return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : fallback;
}

function defaultStorage() {
    try {
        return globalThis.localStorage || null;
    } catch {
        return null; // z. B. blockierte Website-Daten
    }
}

export function loadMasterVolume(storage = defaultStorage()) {
    try {
        return clampVolume(storage?.getItem(VOLUME_STORAGE_KEY));
    } catch {
        return DEFAULT_MASTER_VOLUME;
    }
}

export function saveMasterVolume(value, storage = defaultStorage()) {
    try {
        storage?.setItem(VOLUME_STORAGE_KEY, String(clampVolume(value)));
        return Boolean(storage);
    } catch {
        return false; // voller oder gesperrter Speicher darf die Wiedergabe nicht stören
    }
}
