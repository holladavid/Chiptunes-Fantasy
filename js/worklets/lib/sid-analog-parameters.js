// Bauteilwerte des Analogmodells (sid-analog.js), Spannungen in Volt.
// Eingemessen an libresidfp b01667d1756def8 als fertigem Programm: zufällige Registerfolgen und Ausschnitte
// echter Stücke, Takt für Takt verglichen und mit Levenberg-Marquardt angepasst. Es sind wirksame Werte
// dieses vereinfachten Modells, keine Messungen an einem Chip und keine Zahlen aus der Referenz.

export const SID_ANALOG_6581 = Object.freeze({
    // Widerstandsverhältnis der Wellenform- und Hüllkurvenleiter
    ladder: 2.199947,
    // Krümmung des Wellenform-Wandlers
    waveBend1: -0.001595336,
    waveBend2: -0.06558619,
    // Nullpunkt der Wellenform, Anteil des Vollausschlags
    waveZero: 0.0386053,
    // Hub einer Stimme
    voiceRange: 0.6218581,
    // Gleichspannung, die mit der Hüllkurve wächst
    voiceStep: -0.04124858,
    // Ruhespannung einer Stimme
    voiceRest: 4.863022,
    // Arbeitspunkt der Verstärker
    ampCentre: 4.66959,
    // untere und obere Grenze ihres Ausgangs
    ampLow: 2.421223,
    ampHigh: 8.192582,
    // Leitwerte gegenüber der jeweiligen Rückkopplung
    mixer: 0.9950974,
    volume: 0.1659462,
    volumeRest: 0.02057704,
    summer: 0.7942772,
    lowFeedback: 0.8379261,
    bandFeedback: 0.7002611,
    resonance: 0.1502946,
    resonanceRest: 0.02554145,
    // Versatz der Filterabgriffe im Mischer
    lowOffset: -0.005691264,
    bandOffset: 0.00146285,
    highOffset: 0.003669066,
    // Cutoff-Wandler
    cutoffZero: 1.391843,
    cutoffRange: 0.261371,
    cutoffLadder: 2.373116,
    // Filterwiderstände
    leak: 0.0002010518,
    leakGate: 0.09727705,
    control: 6.63977e-05,
    thermal: 93.57387,
    threshold: -0.006103914,
    gateSlope: 1.623467,
    // Ausgang: Ruhespannung, Verstärkung, Tief- und Hochpass je Takt bei 985248 Hz
    outputRest: 5.381396,
    outputGain: 0.5560298,
    outputLow: 0.09125506,
    outputHigh: 7.780992e-06,
    // Steigung der Verstärkerkennlinie -dUein/dUaus als natürlicher Logarithmus: erste Stützstelle am Ausgang, Abstand, Werte
    ampSlopeStart: 3,
    ampSlopeStep: 0.5,
    ampSlopes: Object.freeze([2.05, 2.1974, -1.6973, -1.7363, -1.7231, -1.8736, -2.1112, -3.0638, 4, 2.5])
});

export const SID_ANALOG_8580 = Object.freeze({
    // Krümmung des Wellenform-Wandlers
    waveBend1: 0.0005301015,
    waveBend2: 0.006817917,
    // Nullpunkt der Wellenform, Anteil des Vollausschlags
    waveZero: 0.486261,
    // Hub einer Stimme
    voiceRange: 0.1580516,
    // Gleichspannung, die mit der Hüllkurve wächst
    voiceStep: -0.002206441,
    // Ruhespannung einer Stimme
    voiceRest: 4.482299,
    // Arbeitspunkt der Verstärker
    ampCentre: 4.492841,
    // untere und obere Grenze ihres Ausgangs
    ampLow: 0.5,
    ampHigh: 10.5,
    // Leitwerte gegenüber der jeweiligen Rückkopplung
    mixer: 1.27132,
    volume: 0.1564108,
    volumeRest: -0.002925428,
    summer: 0.9932605,
    lowFeedback: 0.9942965,
    bandFeedback: 1.72561,
    resonance: 0.7462071,
    resonanceRest: -0.1515912,
    resonanceCurve: 0.7078428,
    // Versatz der Filterabgriffe im Mischer
    lowOffset: 0.0002119987,
    bandOffset: 0.0002051747,
    highOffset: 0.0003288619,
    // Cutoff-Wandler
    cutoffZero: -0.0002461424,
    // Filterwiderstände
    leak: 0.04305069,
    leakGate: -4.438884,
    // Ausgang: Ruhespannung, Verstärkung, Tief- und Hochpass je Takt bei 985248 Hz
    outputRest: 4.881179,
    outputGain: 0.4991976,
    outputLow: 0.09634332,
    outputHigh: 7.901037e-06,
    // Steigung der Verstärkerkennlinie -dUein/dUaus als natürlicher Logarithmus: erste Stützstelle am Ausgang, Abstand, Werte
    ampSlopeStart: 1,
    ampSlopeStep: 1,
    ampSlopes: Object.freeze([-5.116, -5.116, -9, -4.9327, -7.9619, -9, -5.116, -5.116, -5.116, -5.116])
});
