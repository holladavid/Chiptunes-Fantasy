// Register, Stimmen und Pins zeigt Living Silicon für jeden Klangkern gleich, denn sie kommen
// vom selben Chip. Was danach rechnet, unterscheidet sich: Die Studio-Kerne haben zum Beispiel keine
// Ausgangsstufe von Amiga oder Atari ST. Im SVG stehen die Texte der exakten Kerne; hier steht nur, was
// andere Kerne stattdessen tun. Schlüssel: data-core-label im SVG.

const STUDIO_NOTE = 'Registers, voices and pins are live chip data; filter and output stages belong to the studio core.';

const YM_16_STEPS = {
    die: 'YM2149 REGISTERS · 3x TONE · 17-BIT LFSR · 16-STEP ENVELOPE · 16-STEP LOG DAC',
    envelope: '16-STEP ENV',
    dac: '16-STEP LOG (-3dB)',
    dacCurve: '4-BIT EXP'
};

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
    'ym-standard': {
        ...YM_16_STEPS,
        board: 'DIGITAL MIX · NO BOARD MODEL',
        boardNote: 'LIGHTWEIGHT CORE FOR SLOW DEVICES',
        sumTitle: 'LINEAR SUM (A+B+C) / 4',
        sumScale: 'DIGITAL SUM',
        filterTitle: 'DC BLOCKER ONLY',
        filterDecimator: 'NO OVERSAMPLING',
        filterAnalog: 'NO ANALOG FILTER',
        outputNote: 'MONO TO BOTH SPEAKERS',
        guideNote: STUDIO_NOTE
    },
    'ym-fantasy': {
        ...YM_16_STEPS,
        board: 'STUDIO MIX · NO BOARD MODEL',
        boardNote: 'ANALOG-STYLE VOICES · STEREO',
        sumTitle: 'PANNED STEREO MIX',
        sumScale: 'STUDIO BUS',
        filterTitle: 'LADDER VCF PER VOICE',
        filterDecimator: 'POLYBLEP OSCILLATORS',
        filterAnalog: 'STEREO TAPE DELAY',
        outputTitle: 'STEREO',
        outputNote: 'LEFT + RIGHT SPEAKER',
        guideNote: STUDIO_NOTE
    },
    'ym-bladerunner': {
        die: 'YM2149 REGISTERS · 3x TONE · 17-BIT LFSR · 32-STEP ENVELOPE · CS-80 VOICES',
        board: 'STUDIO MIX · NO BOARD MODEL',
        boardNote: 'CS-80 VOICES · STEREO',
        sumTitle: 'PANNED STEREO MIX',
        sumScale: 'STUDIO BUS',
        filterTitle: 'CS-80 HPF + LPF PER VOICE',
        filterDecimator: 'DIMENSION-D CHORUS',
        filterAnalog: 'TAPE DELAY + 224 REVERB',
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
