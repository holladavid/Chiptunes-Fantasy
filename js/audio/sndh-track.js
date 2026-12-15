// Transport model for parsed SNDH files. A zero-length transport value means
// unknown/endless here, never an invented finite duration.

export function isSndhTrack(track) {
    return Boolean(track?.isSndhFile && track?.sndh?.format === 'SNDH');
}

export function isVgmTrack(track) {
    return Boolean(track?.isVgmFile && track?.format === 'VGM');
}

export function hasPlayableTrackData(track) {
    return Boolean(track && (track.length > 0 || isSndhTrack(track)));
}

export function createSndhTrackData(parsed, options = {}) {
    if (!parsed || parsed.format !== 'SNDH') throw new TypeError('erwartet wird eine geparste SNDH-Datei');
    const subtune = options.song === undefined ? parsed.defaultSubtune : Number(options.song) + 1;
    if (!Number.isInteger(subtune) || subtune < 1 || subtune > parsed.subtuneCount) {
        throw new RangeError(`SNDH-Subtune ${subtune} existiert nicht`);
    }
    const info = parsed.subtunes[subtune - 1];
    const unknownDuration = info.frames === null;
    const endless = info.endless === true;
    const length = unknownDuration || endless ? 0 : Math.max(0, Math.round(info.frames));

    return {
        length,
        isSndhFile: true,
        sndh: parsed,
        selectedSubtune: subtune,
        metadata: {
            type: 'SNDH',
            name: parsed.title || info.name || 'SNDH',
            author: parsed.composer || '',
            comment: [parsed.ripper && `Rip: ${parsed.ripper}`, parsed.converter && `Conv: ${parsed.converter}`]
                .filter(Boolean).join(' · '),
            year: parsed.year || null,
            ripper: parsed.ripper || null,
            converter: parsed.converter || null,
            subtuneName: info.name || null,
            icePacked: Boolean(parsed.icePacked),
            packedFileSize: parsed.packedFileSize || null,
            driverSize: parsed.header ? Math.max(0, parsed.fileSize - parsed.header.driverOffset) : null,
            timingIsDefault: Boolean(parsed.timing?.isDefault),
            flags: parsed.flags || null,
            fileSize: parsed.fileSize,
            songs: parsed.subtuneCount,
            currentSubsong: subtune,
            playerRate: parsed.timing.frequencyHz,
            masterClock: 2_000_000,
            timingSource: parsed.timing.source,
            durationSource: info.durationSource,
            durationSeconds: info.seconds,
            unknownDuration,
            endless,
            seekable: false,
        },
    };
}

export function indefiniteDurationLabel(track) {
    if (!isSndhTrack(track)) return null;
    if (track.metadata?.endless) return '∞';
    if (track.metadata?.unknownDuration) return '--:--';
    return null;
}

export function compatibleAtariCoreEntries(cores, track) {
    const nativeCoreId = isVgmTrack(track) ? 'vgm-exact' : (isSndhTrack(track) ? 'sndh-exact' : null);
    return (cores || [])
        .map((core, index) => ({ core, index }))
        .filter(({ core }) => nativeCoreId
            ? core.id === nativeCoreId
            : core.id !== 'sndh-exact' && core.id !== 'vgm-exact');
}

export function preferredAtariCoreIndex(cores, track, preferredYmIndex = 0) {
    const entries = compatibleAtariCoreEntries(cores, track);
    if (entries.length === 0) return -1;
    if (isSndhTrack(track) || isVgmTrack(track)) return entries[0].index;
    return entries.some(entry => entry.index === preferredYmIndex) ? preferredYmIndex : entries[0].index;
}
