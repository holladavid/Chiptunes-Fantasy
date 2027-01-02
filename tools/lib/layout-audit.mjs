// Regeln der Oberfläche: nichts abgeschnitten, nichts verdeckt, Tasten groß genug für den Finger.
import { PHONE } from './app-harness.mjs';

// Läuft im Browser: liefert jeden Verstoß gegen die Regeln der Oberfläche als lesbare Zeile.
export function auditLayout() {
    const problems = [];
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const isShown = (element) => element.checkVisibility() && element.getBoundingClientRect().width > 1;
    const describe = (element) => `${element.id || element.className} „${element.textContent.trim().slice(0, 30)}“`;
    const isScrolledAway = (element, y) => {
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
            const { overflowY } = getComputedStyle(parent);
            const rect = parent.getBoundingClientRect();
            if (/auto|scroll/.test(overflowY) && (y < rect.top || y > rect.bottom)) return true;
        }
        return false;
    };
    if (document.documentElement.scrollWidth > window.innerWidth + 1) problems.push(`Seite ist ${document.documentElement.scrollWidth}px breit`);

    // Der Regler hinter dem Schieber im Museum ist nur für die Tastatur da, getippt wird auf die Bühne.
    for (const control of document.querySelectorAll('#demo-container :is(button, select, input:not(#exhibit-split), a.museum-jump-btn, a.monitor)')) {
        if (!isShown(control) || control.closest('#info-text, #brand-logo')) continue;
        const rect = control.getBoundingClientRect();
        // Text darf die Taste ausfüllen, aber nicht über ihren Rand laufen
        if (control.matches('button') && control.scrollWidth > control.clientWidth + 1) problems.push(`abgeschnitten: ${describe(control)}`);
        if (rect.right > window.innerWidth + 1) problems.push(`ragt hinaus: ${describe(control)}`);
        if (isTouch && (rect.height < 40 || rect.width < 40)) problems.push(`zu klein zum Tippen: ${describe(control)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        if (y < 0 || y > window.innerHeight || isScrolledAway(control, y)) continue;
        const top = document.elementFromPoint(x, y);
        const isUnderSticky = ['#scroller-zone', '#playback-bar'].some((bar) => top?.closest(bar) && getComputedStyle(top.closest(bar)).position === 'sticky' && !control.closest(bar));
        if (top && !control.contains(top) && !isUnderSticky && !control.closest('#visual-zone')) problems.push(`verdeckt: ${describe(control)}`);
    }
    for (const line of document.querySelectorAll('#living-silicon-title, #time-current, #time-total, #subsong-display, .silicon-toolbar-status, .museum-archive-trigger')) {
        if (isShown(line) && line.getBoundingClientRect().height > 2.9 * parseFloat(getComputedStyle(line).fontSize) && !line.matches('button')) problems.push(`umgebrochen: ${describe(line)}`);
    }
    return problems;
}

export const LAYOUT_DEVICES = {
    'Handy klein': { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Handy hoch': PHONE,
    'Handy quer': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Tablet hoch': { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Tablet quer': { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'Laptop': { viewport: { width: 1280, height: 720 } },
    'Full HD': { viewport: { width: 1920, height: 970 } },
    'WQHD': { viewport: { width: 2560, height: 1300 } },
    'Ultrawide': { viewport: { width: 3440, height: 1300 } }
};
