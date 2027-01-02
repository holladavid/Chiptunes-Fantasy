// === js/app/wake-lock.js ===
// Hält den Bildschirm wach, solange jemand ohne Hände zusieht oder zuhört: in Pure Audio und im geführten
// Rundgang des Museums.
//
// Der Browser gibt die Sperre frei, sobald der Tab in den Hintergrund geht. Beim Zurückkommen wird sie
// deshalb neu angefordert.

const reasons = new Set();
let lock = null;

async function request() {
    if (reasons.size === 0 || lock || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    try {
        const granted = await navigator.wakeLock.request('screen');
        if (reasons.size === 0 || lock) {
            await granted.release();
            return;
        }
        lock = granted;
        granted.addEventListener('release', () => { if (lock === granted) lock = null; });
    } catch {
        console.warn('Wake Lock API blockiert. Der Bildschirm kann sich ausschalten.');
    }
}

export function keepAwake(reason) {
    reasons.add(reason);
    request();
}

export function letSleep(reason) {
    reasons.delete(reason);
    if (reasons.size > 0) return;
    lock?.release().catch(() => {});
    lock = null;
}

document.addEventListener('visibilitychange', request);
