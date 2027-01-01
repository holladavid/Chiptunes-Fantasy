// Spielt Stücke aus der Atari-Bibliothek offline durch die echten Worklets, ohne Master-Stufe.

import { PROJECT_ROOT, encodeWav, measure, renderCore, sha256, sourceBytes } from './amiga-harness.mjs';

export { PROJECT_ROOT, encodeWav, measure, renderCore, sha256, sourceBytes };
export const ATARI_CORES = ['exact', 'fantasy', 'bladerunner'];

const processors = new Map();
globalThis.registerProcessor = (name, processor) => processors.set(name, processor);
for (const core of ATARI_CORES) await import(`../../js/worklets/atari/ym-${core}.js`);
const { createSndhTrackData } = await import('../../js/audio/sndh-track.js');
const { atariPlaylist } = await import('../../tracks/atari/playlist.js');

export { atariPlaylist };

// Dieselbe Nachricht, die js/app/transport.js dem Kern schickt
export async function loadAtariTrack(trackPath, options = {}) {
    const entry = atariPlaylist.find(candidate => candidate.path === trackPath);
    if (!entry) throw new Error(`Nicht in der Playlist: ${trackPath}`);
    return playMessage(await entry.loadAsync(options), options);
}

export function playMessage(parsed, options = {}) {
    if (parsed.format === 'SNDH') {
        const data = createSndhTrackData(parsed, options);
        return { type: 'PLAY_TRACK', track: data.sndh, subtune: data.selectedSubtune, length: data.length, playerRate: data.metadata.playerRate, format: 'SNDH' };
    }
    if (parsed.format === 'VGM') return { type: 'PLAY_TRACK', track: parsed };
    return {
        type: 'PLAY_TRACK', track: parsed.frames, digidrums: parsed.digidrums || [], masterClock: parsed.metadata?.masterClock,
        playerRate: parsed.metadata?.playerRate || 50, loopFrame: parsed.metadata?.loopFrame || 0, format: parsed.metadata?.type, tracker: parsed.tracker || null
    };
}

export function startCore(core, message, rate = 48000) {
    globalThis.sampleRate = rate;
    const processor = new (processors.get(`ym-${core}-processor`))();
    processor.port.onmessage({ data: message });
    const failure = processor.messages?.find(({ type }) => type === 'PLAYBACK_ERROR');
    if (failure) throw new Error(`${failure.code}: ${failure.message}`);
    return processor;
}
