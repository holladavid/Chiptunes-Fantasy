// Register, Stimmen und Pins zeigt Living Silicon für jeden Klangkern gleich, denn sie kommen
// vom selben Chip. Was danach rechnet, unterscheidet sich: Die Studio-Kerne haben zum Beispiel keine
// Ausgangsstufe von Amiga oder Atari ST. Im SVG stehen die Texte der exakten Kerne; hier steht nur, was
// andere Kerne stattdessen tun. Schlüssel: data-core-label im SVG.

const STUDIO_NOTE = 'Registers, voices and pins are live chip data; filter and output stages belong to the studio core.';

export const CORE_LABELS = {
    'sid-fantasy': {
        die: 'SID REGISTERS · STUDIO STEREO VOICES',
        output: 'STUDIO STEREO',
        outputNote: 'ROOM+MASTER',
        guideNote: STUDIO_NOTE
    },
    'sid-bladerunner': {
        die: 'SID REGISTERS · ANALOG SYNTH LAYER',
        filterTech: 'LADDER',
        output: 'SYNTH STEREO',
        outputNote: 'ECHO+HALL',
        guideNote: STUDIO_NOTE
    },
    'sid-simple': {
        die: 'SID REGISTERS · LIGHT ENGINE FOR SLOW DEVICES',
        outputNote: 'LIGHT CORE',
        guideNote: 'Registers, voices and pins are live chip data; the light core computes the sound in larger steps.'
    },
    'paula-fantasy': {
        die: 'PAULA REGISTERS · STUDIO STEREO VOICES',
        scopeTitle: 'STEREO BUS',
        leftTitle: 'LEFT BUS',
        rightTitle: 'RIGHT BUS',
        leftNote: 'ALL CH · PANNED',
        rightNote: 'ALL CH · PANNED',
        logicRate: 'INTERPOLATION',
        logicRateValue: 'CURVE+35% STEP',
        board: 'STUDIO · NO A500 BOARD',
        rcTitle: 'STUDIO BUS',
        rcNote: 'BASS CENTERED · ROOM · LIMITER',
        filterLeft: 'STUDIO OUT · LEFT',
        filterRight: 'STUDIO OUT · RIGHT',
        filterLeftNote: 'NO LED FILTER',
        filterRightNote: 'NO LED FILTER',
        guideNote: STUDIO_NOTE
    },
    'ym-fantasy': {
        die: 'YM2149 REGISTERS · STUDIO STEREO VOICES',
        board: 'STUDIO MIX · NO ST BOARD',
        boardNote: 'A LEFT · B CENTER · C RIGHT',
        sumTitle: 'ONE CHANNEL PER VOICE',
        sumScale: 'PANNED STEREO',
        filterTitle: 'STUDIO BUS',
        filterDecimator: 'OPEN TREBLE · 8-BIT DIGIDRUMS',
        filterAnalog: 'BASS CENTERED · ROOM · LIMITER',
        outputTitle: 'STEREO',
        outputNote: 'LEFT + RIGHT SPEAKER',
        guideNote: STUDIO_NOTE
    },
    'ym-bladerunner': {
        die: 'YM2149 REGISTERS · ANALOG SYNTH LAYER',
        board: 'SYNTHS · NO ST BOARD',
        boardNote: 'CHIP QUIETLY UNDERNEATH',
        sumTitle: 'THREE ANALOG SYNTH VOICES',
        sumScale: 'PANNED STEREO',
        filterTitle: 'LADDER FILTER PER VOICE',
        filterDecimator: 'ENSEMBLE CHORUS',
        filterAnalog: 'TAPE ECHO + HALL',
        outputTitle: 'STEREO',
        outputNote: 'LEFT + RIGHT SPEAKER',
        guideNote: STUDIO_NOTE
    }
};

// Manche Stücke sind für den 8580 geschrieben; dann spielt auch ein 8580.
const LABELS_8580 = {
    die: 'CSG 8580 SOUND INTERFACE DEVICE · 3-VOICE DIE',
    filterTech: 'HMOS',
    output: '8580 OUT'
};

export const sidModelName = trackData => trackData?.sidModelFlag === 2 ? '8580' : '6581';

export function coreLabels(coreId, trackData) {
    const isSid8580 = coreId?.startsWith('sid-') && sidModelName(trackData) === '8580';
    return isSid8580 ? { ...LABELS_8580, ...CORE_LABELS[coreId] } : CORE_LABELS[coreId];
}
