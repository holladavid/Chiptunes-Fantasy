// === js/ui/track-link.js ===
// Teilbare Adressen: #/c64/games/commando.sid bzw. #/c64/games/commando.sid?sub=2
// Der Pfad ist der Anzeigepfad aus der Playlist. Alles steht im Fragment, damit die Seite
// ohne Serverlogik und auch offline startet.
// Ebenso das Museum: #/museum und #/museum/boing-ball

export const LINK_SYSTEMS = Object.freeze(['c64', 'amiga', 'atari']);

export function buildTrackHash({ system, path = '', song = null }) {
    if (!LINK_SYSTEMS.includes(system)) return '';
    const segments = path.split('/').filter(Boolean).map(encodeURIComponent);
    const query = path && Number.isInteger(song) && song > 0 ? `?sub=${song}` : '';
    return `#/${[system, ...segments].join('/')}${query}`;
}

// null = kein Link dieser App. Ein Link ohne Pfad öffnet nur die Maschine.
export function parseTrackHash(hash) {
    const match = /^#\/?([a-z0-9]+)(?:\/([^?]*))?(?:\?(.*))?$/i.exec(String(hash || ''));
    if (!match) return null;
    const system = match[1].toLowerCase();
    if (!LINK_SYSTEMS.includes(system)) return null;

    let path = '';
    try {
        path = (match[2] || '').split('/').filter(Boolean).map(decodeURIComponent).join('/');
    } catch {
        return null;
    }
    const song = Number(new URLSearchParams(match[3] || '').get('sub'));
    return { system, path, song: path && Number.isInteger(song) && song > 0 ? song : null };
}

// Das Museum: #/museum führt in die Halle, #/museum/boing-ball zu einem Exponat.
export const buildMuseumHash = (exhibit = '') => `#/museum${exhibit ? `/${exhibit}` : ''}`;

// null = keine Adresse im Museum; '' = die Halle. Ob es das Exponat gibt, prüft der Aufrufer.
export function parseMuseumHash(hash) {
    const match = /^#\/?museum(?:\/([a-z0-9-]*))?\/?$/i.exec(String(hash || ''));
    return match ? (match[1] || '').toLowerCase() : null;
}

export function findLinkedTrack(tracks, path) {
    const wanted = String(path || '').toLowerCase();
    return wanted ? (tracks || []).findIndex(track => track.path?.toLowerCase() === wanted) : -1;
}

// games/xenon/title.ym → XENON/TITLE, wie nach LOAD" auf dem Boot-Screen.
export function bootFileName(path) {
    const segments = String(path || '').split('/').filter(Boolean);
    if (segments.length > 1) segments.shift();
    return segments.join('/').replace(/\.[^./]+$/, '').toUpperCase();
}
