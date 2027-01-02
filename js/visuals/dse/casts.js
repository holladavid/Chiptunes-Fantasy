// === js/visuals/dse/casts.js ===
// Besetzung der Bühne in zwei Fassungen. „fantasy“ ist die Show mit bis zu drei Ebenen, „exact“ zeigt
// einen Effekt nach dem anderen mit den Mitteln des Originalrechners.

import { dseRegistry } from './registry.js';

export const EDITIONS = Object.freeze(['fantasy', 'exact']);

function create(Class, metadata) {
    try {
        return Object.assign(new Class(), { metadata });
    } catch (error) {
        console.error(`[SCENE-DJ] Failed to register DSE: ${metadata.name}`, error);
        return null;
    }
}

// Ein Exact-Effekt füllt immer das ganze Bild, ganz gleich auf welche Ebene er in der Show gehört.
function createExact(metadata, system) {
    if (!metadata.exact[system]) return null;
    const { Class, frame } = metadata.exact[system];
    return create(Class, { ...metadata, systems: [system], layer: 'background', suppressedLayers: [], frame });
}

// Ein einzelner Effekt außer der Reihe, etwa für das Museum
export function createPart(name, edition, system) {
    const { Class, metadata } = dseRegistry.find((entry) => entry.metadata.name === name);
    return edition === 'exact' ? createExact(metadata, system) : create(Class, { ...metadata });
}

// Die Show spielt auf allen Rechnern mit derselben Besetzung, die Exact-Fassungen gehören je einem.
export function createCast(edition, system) {
    return dseRegistry.map(({ Class, metadata }) => (edition === 'exact' ? createExact(metadata, system) : create(Class, { ...metadata }))).filter(Boolean);
}
