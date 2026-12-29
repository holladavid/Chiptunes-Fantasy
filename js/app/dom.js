// === js/app/dom.js ===
// Kleine DOM-Helfer ohne App-Zustand.

export const byId = (id) => document.getElementById(id);

export function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function isVisualFullscreen() {
    const visualZone = document.getElementById('visual-zone');
    return !!(document.fullscreenElement || document.webkitFullscreenElement || visualZone?.classList.contains('pseudo-fullscreen'));
}

export function focusControl(element) {
    if (!element?.isConnected || element.getClientRects().length === 0) return false;
    element.focus({ preventScroll: true });
    return document.activeElement === element;
}

export function restoreFocus(primary, fallback) {
    if (!focusControl(primary)) focusControl(fallback);
    requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!active?.isConnected || active === document.body || active === document.documentElement) {
            focusControl(fallback);
        }
    });
}

export function isTextEntryTarget(target) {
    return target instanceof HTMLElement && (
        target.isContentEditable ||
        /^(TEXTAREA|SELECT)$/.test(target.tagName) ||
        (target.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/i.test(target.type))
    );
}
