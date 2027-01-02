// === js/visuals/dse/casts.js ===
// Besetzung der Bühne in zwei Fassungen. „fantasy“ ist die Show mit bis zu drei Ebenen, „exact“ zeigt
// einen Effekt nach dem anderen mit den Mitteln des Originalrechners.

import { dseRegistry } from './registry.js';

export const EDITIONS = Object.freeze(['fantasy', 'exact']);

export const hasExactCast = (system) => dseRegistry.some(({ metadata }) => metadata.exact[system]);

function create(Class, metadata) {
    try {
        return Object.assign(new Class(), { metadata });
    } catch (error) {
        console.error(`[SCENE-DJ] Failed to register DSE: ${metadata.name}`, error);
        return null;
    }
}

// Ein Exact-Effekt füllt immer das ganze Bild, ganz gleich auf welche Ebene er in der Show gehört.
const exactRoles = (metadata) => Object.entries(metadata.exact).map(([system, { Class, frame }]) =>
    create(Class, { ...metadata, systems: [system], layer: 'background', suppressedLayers: [], frame }));

export function createCast(edition) {
    return dseRegistry.flatMap(({ Class, metadata }) => (edition === 'exact' ? exactRoles(metadata) : create(Class, { ...metadata }))).filter(Boolean);
}
