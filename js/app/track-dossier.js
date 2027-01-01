// === js/app/track-dossier.js ===
// Beschreibt ein geladenes Stück für Museum und Lauftext: Zeilen der Binary Analysis,
// Startwerte der Live-Felder, feste Technik-Marken und Tickertext. Reine Funktionen.

import { getPlayerRate } from '../audio/playback-timing.js';
import { indefiniteDurationLabel, isSndhTrack, isVgmTrack } from '../audio/sndh-track.js';
import { escapeHtml } from './dom.js';
import { isHipcTrack } from './state.js';

const AMIGA_FILTER = '4.42k RC · LED';
const NO_AMIGA_FILTER = 'NO A500 FILTER'; // XM lief nie auf einem Amiga

const kilobytes = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const wholeKilobytes = (bytes) => `${Math.floor(bytes / 1024)} KB`;
const mebibytes = (bytes) => (bytes / 1024 / 1024).toFixed(2);
const hexAddress = (address) => address.replace('0x', '$');

// rows: [Kürzel, Text, optional Name des Live-Felds]
function buildGrid(rows) {
    return rows.map(([label, text, liveField]) => {
        const live = liveField ? ` data-binary-live="${liveField}"` : '';
        return `<span class="lbl">[${label.padEnd(4)}]</span> <span class="val"${live}>${escapeHtml(text)}</span>`;
    }).join('\n');
}

export function sidTimerText(meta, subsong) {
    const usesCia = (meta.speedMask >> Math.min(31, Math.max(0, subsong - 1))) & 1;
    return `HDR: ${usesCia ? 'CIA1' : (meta.clock === 'NTSC' ? 'VBI 60Hz' : 'VBI 50Hz')}`;
}

function describeHipc({ meta, subsong }) {
    const timr = `50.0 Hz · SPD ${meta.defaultSpeed > 0 ? meta.defaultSpeed : '?'}`;
    return {
        live: { timr, filt: AMIGA_FILTER, staticBadges: [meta.magic || 'HIPC', '68K REPLAY'] },
        rows: [
            ['FRMT', meta.type],
            ['CHIP', `4 DMA · ${meta.pcmBytes ? `${kilobytes(meta.pcmBytes)} PCM` : wholeKilobytes(meta.fileSize)}`],
            ['DATA', `${meta.patternCount} PAT · ${meta.timbreCount || 0} TMB · ${meta.divisionCount || 0} DIV`],
            ['SUB', `${subsong} / ${meta.songs || 1}`],
            ['TIMR', timr, 'timr'],
            ['FILT', AMIGA_FILTER, 'filt']
        ]
    };
}

function describeTracker({ meta, subsong }) {
    const filt = meta.magic === 'XM' ? NO_AMIGA_FILTER : AMIGA_FILTER;
    const bpm = meta.bpm || 125;
    const timr = `${bpm} BPM · ${(bpm * 0.4).toFixed(1)} Hz · SPD ${meta.speed || 6}`;
    const pos = `POS 01/${String(meta.songLength || '?').padStart(2, '0')} · ${meta.patternCount} PAT`;
    const pcm = meta.totalSampleBytes ? `${kilobytes(meta.totalSampleBytes)} PCM` : wholeKilobytes(meta.fileSize);
    return {
        live: {
            timr, pos, filt,
            staticBadges: [meta.magic, meta.usesFinetune && 'FINETUNE', meta.linearFreq && 'LINEAR XM']
        },
        rows: [
            ['FRMT', meta.type],
            ['CHIP', `${meta.voices || '4 DMA'} · ${pcm}`],
            ['INST', `${meta.instrumentCount} SMPL · ${meta.loopedSampleCount || 0} LOOP`],
            ['STRC', pos, 'pos'],
            ...(meta.songs > 1 ? [['SUB', `${subsong} / ${meta.songs}`]] : []),
            ['TIMR', timr, 'timr'],
            ['FILT', filt, 'filt']
        ]
    };
}

function describeSid({ meta, subsong }) {
    const timr = sidTimerText(meta, subsong);
    const song = `${subsong} / ${meta.songs}`;
    const extraSids = meta.extraSidAddresses?.length
        ? ` · ${meta.sidCount}SID (@$${meta.extraSidAddresses.map(address => address.toString(16).toUpperCase()).join('/$')})`
        : '';
    return {
        live: {
            timr, song,
            staticBadges: [
                meta.clock || 'PAL', meta.sidModel || '6581', meta.isRsid && 'RSID', meta.sidCount > 1 && `${meta.sidCount}SID`
            ]
        },
        rows: [
            ['FRMT', `${meta.type} · ${meta.clock || 'PAL'}`],
            ['CHIP', `${meta.sidModel || 'UNKNOWN'}${extraSids}`],
            ['MEM', `${hexAddress(meta.loadAddress)} · ${meta.codeSize ? kilobytes(meta.codeSize) : wholeKilobytes(meta.fileSize)}`],
            ['VECT', `I:${hexAddress(meta.initAddress)} P:${hexAddress(meta.playAddress)}`],
            ['SONG', song, 'song'],
            ['TIMR', timr, 'timr'],
            ['YEAR', meta.released || 'UNKNOWN']
        ]
    };
}

function describeVgm({ meta, track }) {
    const timr = 'VGM 44.1kHz · YM CLOCK';
    const packed = meta.packedFileSize ? `${mebibytes(meta.packedFileSize)}→` : '';
    return {
        live: { timr, staticBadges: ['YM2149', `${meta.digitalVoices}CH DIGI`, 'NO DMA'] },
        rows: [
            ['FRMT', `${meta.container} → VGM · ${packed}${mebibytes(meta.fileSize)} MiB`],
            ['CHIP', `YM2149 · ${(meta.masterClock / 1_000_000).toFixed(6)} MHz · ${meta.digitalVoices}CH DAC`],
            ['DATA', `${meta.writeCount.toLocaleString('de-DE')} WRITES · NO STE DMA`],
            ['LENG', `${track.length.toLocaleString('de-DE')} S · LOOP ${meta.loopFrame ?? 'NONE'}`],
            ['TIMR', timr, 'timr'],
            ['MIX', 'STFM YM · 44.1k EVENTS']
        ]
    };
}

function describeSndh({ meta, track, subsong }) {
    const timr = `HDR ${meta.timingSource} ${meta.playerRate} Hz`;
    const size = meta.icePacked && meta.packedFileSize
        ? `ICE! (${(meta.packedFileSize / 1024).toFixed(1)}→${kilobytes(meta.fileSize)})`
        : (meta.driverSize ? `${kilobytes(meta.driverSize)} DRV` : wholeKilobytes(meta.fileSize));
    const credits = [meta.year, meta.ripper && `RIP:${meta.ripper}`, meta.converter && `CONV:${meta.converter}`].filter(Boolean);
    return {
        live: {
            timr,
            staticBadges: [
                meta.icePacked && 'ICE! 2.4', meta.flags?.timers?.length && `TIMERS ${meta.flags.timers.join('·')}`,
                meta.flags?.ym2149 && 'YM2149', meta.flags?.sfx && 'SFX'
            ]
        },
        rows: [
            ['FRMT', `SNDH · ${size}`],
            ['CRED', credits.join(' · ') || '68000 NATIVE'],
            ['SUB', `${subsong}/${meta.songs}${meta.subtuneName ? ` · ${meta.subtuneName}` : ''}`],
            ['LENG', `${indefiniteDurationLabel(track) || `${track.length} F`} (${meta.durationSource || 'UNK'})`],
            ['TIMR', timr, 'timr'],
            ['MIX', '2.005 MHz · LOG-5']
        ]
    };
}

function describeYm({ meta, track }) {
    const mhz = meta.masterClock ? (meta.masterClock / 1_000_000).toFixed(2) : '2.00';
    const timr = `${getPlayerRate(track)} Hz · ${mhz} MHz`;
    const digiBytes = Array.isArray(meta.digidrumSizes) ? meta.digidrumSizes.reduce((sum, size) => sum + size, 0) : 0;
    const pcm = meta.digidrumCount > 0
        ? `${meta.digidrumCount} SMP (${kilobytes(digiBytes)}${meta.sampleAttributes?.already4Bit ? ' · 4B' : ''})`
        : (meta.sampleCount > 0 ? `${meta.sampleCount} YMT SMP` : 'NONE');
    return {
        live: { timr, staticBadges: [meta.interleaved && 'INTERLEAVED', meta.digidrumCount > 0 && 'DIGIDRUMS'] },
        rows: [
            ['FRMT', `${meta.type}${meta.interleaved ? ' · INTLV' : ''}`],
            ['CLCK', `${mhz} MHz · ${meta.voices || 3}CH`],
            ['LENG', `${track.length} F · LOOP ${meta.loopFrame || 0}`],
            ['P_CM', pcm],
            ['TIMR', timr, 'timr'],
            ['MIX', 'LOG-32 (-1.5dB)']
        ]
    };
}

function buildScrollerText(system, { meta, track, title, subsong }) {
    const nowPlaying = `NOW PLAYING: ${title.toUpperCase()} BY ${(meta.author || 'UNKNOWN').toUpperCase()}`;
    let parts;
    if (system === 'amiga') {
        parts = ['BOOM! SUCCESSFULLY DECODED AMIGA MODULE', nowPlaying, `FORMAT: ${meta.type}`, 'THIS IS PURE PROTRACKER MAGIC'];
    } else if (system === 'c64') {
        parts = ['BOOM! SUCCESSFULLY CRACKED OPEN BINARY PSID FILE', nowPlaying, `FORMAT: ${meta.type}`,
            'CRANK UP THE VOLUME AND LET THE ANALOG SID FILTERS SHINE'];
    } else if (isVgmTrack(track)) {
        parts = ['TIMESTAMPED YM2149 EVENT STREAM ACTIVE', nowPlaying, `FORMAT: ${meta.container} / VGM`,
            `${meta.digitalVoices} DIGITAL VOICES · NO STE DMA`];
    } else if (isSndhTrack(track)) {
        parts = ['ORIGINAL 68000 REPLAY ACTIVE', nowPlaying, `SUBTUNE ${subsong}/${meta.songs}`, `${meta.timingSource} ${meta.playerRate} HZ`];
    } else {
        parts = ['BOOM! SUCCESSFULLY CRACKED OPEN BINARY FILE', nowPlaying,
            `COMMENT ALONG THE RIDE: ${(meta.comment || 'NO COMMENT').toUpperCase()}`,
            'CRANK UP THE GAIN AND LET THE YM2149 MELT YOUR SPEAKERS'];
    }
    return `+++ ${parts.join(' +++ ')} +++ `;
}

export function buildSubsongScrollerText({ meta, title, subsong }) {
    return `+++ BOOM! SWITCHED TO SUBSONG ${subsong} OF ${meta.songs} +++ NOW PLAYING: ${title.toUpperCase()} (TRACK ${subsong}) BY ${(meta.author || 'UNKNOWN').toUpperCase()} +++ `;
}

export function describeTrack({ system, track, subsong, title }) {
    const context = { meta: track.metadata || {}, track, subsong, title };
    let describe = describeYm;
    if (system === 'amiga') describe = isHipcTrack(track) ? describeHipc : describeTracker;
    else if (system === 'c64') describe = describeSid;
    else if (isVgmTrack(track)) describe = describeVgm;
    else if (isSndhTrack(track)) describe = describeSndh;

    const { live, rows } = describe(context);
    return {
        live: { ...live, staticBadges: live.staticBadges.filter(Boolean) },
        gridHTML: buildGrid(rows),
        scrollerText: buildScrollerText(system, context)
    };
}
