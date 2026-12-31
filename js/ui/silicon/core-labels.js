// Register, Stimmen und Pins zeigt Living Silicon für jeden Klangkern gleich, denn sie kommen
// vom selben Chip. Was danach rechnet, unterscheidet sich: Die Studio-Kerne haben weder das
// 6581-Filter noch die Ausgangsstufe von Amiga oder Atari ST. Im SVG stehen die Texte der exakten
// Kerne; hier steht nur, was andere Kerne stattdessen tun. Schlüssel: data-core-label im SVG.

const STUDIO_NOTE = 'Registers, voices and pins are live chip data; filter and output stages belong to the studio core.';

const YM_16_STEPS = {
    die: 'YM2149 REGISTERS · 3x TONE · 17-BIT LFSR · 16-STEP ENVELOPE · 16-STEP LOG DAC',
    envelope: '16-STEP ENV',
    dac: '16-STEP LOG (-3dB)',
    dacCurve: '4-BIT EXP'
};

export const CORE_LABELS = {
    'sid-fantasy': {
        die: 'SID REGISTERS · 8580-STYLE STUDIO VOICES',
        filterTech: '8580',
        output: '8580 LINEAR DAC',
        outputNote: 'STUDIO MASTER',
        guideNote: STUDIO_NOTE
    },
    'sid-bladerunner': {
        die: 'SID REGISTERS · CS-80 VOICE LAYER',
        filterTech: 'HYBRID',
        output: 'CS-80 STEREO',
        outputNote: 'CHORUS+REVERB',
        guideNote: STUDIO_NOTE
    },
    'paula-fantasy': {
        die: 'PAULA REGISTERS · AHI STUDIO MIXER',
        scopeTitle: 'STEREO BUS',
        leftTitle: 'LEFT BUS',
        rightTitle: 'RIGHT BUS',
        leftNote: 'ALL CH · PANNED',
        rightNote: 'ALL CH · PANNED',
        logicRate: 'INTERPOLATION',
        logicRateValue: 'HERMITE CUBIC',
        board: 'AHI STUDIO · NO A500 BOARD',
        rcTitle: 'AIRBAND EXCITER',
        rcNote: '> 8kHz PRESENCE · REVERB',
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
