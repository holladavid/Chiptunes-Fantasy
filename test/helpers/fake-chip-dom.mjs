// Ersatz für den Container eines Living-Silicon-Chips: Jeder Selektor liefert immer dasselbe
// Element, und nodes zeigt, was der Chip hineingeschrieben hat.
import { CHIP_DETAIL_COUNT } from '../../js/audio/chip-details.js';

function createNode() {
    return {
        style: {},
        attributes: {},
        textContent: '',
        classList: { toggle() {} },
        setAttribute(name, value) { this.attributes[name] = String(value); },
        removeAttribute(name) { delete this.attributes[name]; },
        querySelector: createNode,
        querySelectorAll: () => Array.from({ length: 48 }, createNode)
    };
}

export function mountChip(Chip) {
    const nodes = new Map();
    const lookUp = (selector, create) => {
        if (!nodes.has(selector)) nodes.set(selector, create());
        return nodes.get(selector);
    };
    const chip = new Chip({
        querySelector: selector => lookUp(selector, createNode),
        querySelectorAll: selector => lookUp(selector, () => Array.from({ length: 48 }, createNode))
    });
    chip.cacheDOM();
    return {
        chip,
        text: selector => nodes.get(selector).textContent,
        node: selector => nodes.get(selector),
        diagnostics: () => nodes.get('.silicon-diagnostics .d-val').slice(0, 4).map(({ textContent }) => textContent)
    };
}

// entries: [[Index, Wert], …]
export function chipDetails(entries = []) {
    const details = new Float32Array(CHIP_DETAIL_COUNT);
    for (const [index, value] of entries) details[index] = value;
    return details;
}
