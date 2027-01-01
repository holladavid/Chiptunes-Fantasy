// Aufbau des Registerbilds, das jeder Klangkern bis zu 100-mal je Sekunde an die Anzeige schickt.
// Es ist für alle Kerne gleich lang:
//   0–3    System, Wiedergabe, Position, Oszillatorwert
//   4–33   Register
//   34–37  Kanalpegel für die Demo-Effekte (SID: 37 = Registerschreibzugriffe je Sekunde)
//   38–40  weitere Zustände des Chips
//   ab 41  Messwerte aus dem laufenden Klangkern (CHIP_DETAIL_*)
//   Ende   Audio-Sampleframe, zu dem das Bild gehört (zwei Werte, siehe playback-timing.js)
//
// Messwerte sind Zahlen, die der Kern wirklich benutzt oder ausgibt. Die Anzeige rechnet sie
// nicht nach: Eine zweite Formel würde früher oder später vom Klang abweichen.

export const CHIP_DETAIL_OFFSET = 41;
export const CHIP_DETAIL_COUNT = 239;
export const CHIP_VIEW_LENGTH = CHIP_DETAIL_OFFSET + CHIP_DETAIL_COUNT + 2;

// Für alle Chips gleich: Spitzenwerte des fertigen Tons in drei Bändern. Daraus hört der Scene DJ
// die Anschläge, siehe js/visuals/dj/onset-detector.js.
export const MIX_DETAIL = Object.freeze({
    LOW: 236,  // unter 140 Hz: Bassdrum, Bass
    MID: 237,
    HIGH: 238  // über 3,5 kHz: Snare, Becken
});

export const SID_DETAIL = Object.freeze({
    CUTOFF_HZ: 0, // Grenzfrequenz, mit der das Filter gerade rechnet
    CLOCK_HZ: 1,  // PAL oder NTSC
    DIGI_HZ: 2    // Abtastrate laufender $D418- oder PlaySID-Samples, sonst 0
});

export const PAULA_SCOPE_POINTS = 92;
export const PAULA_DETAIL = Object.freeze({
    LEVEL: 0,         // vier Kanäle: Spitzenwert am DAC, 0 bis 1
    ADDRESS: 4,       // vier Kanäle: vollständiger Sample-Zeiger AUDxLC
    CHANNEL_COUNT: 8, // XM-Stücke benutzen mehr als Paulas vier Kanäle
    SCOPE_LEFT: 9,
    SCOPE_RIGHT: 9 + PAULA_SCOPE_POINTS,
    ROW: 9 + 2 * PAULA_SCOPE_POINTS // Zeile im Pattern bei MOD und XM, sonst -1
});

export const YM_SCOPE_POINTS = 74;
export const YM_EFFECT_KIND = Object.freeze({
    NONE: 0,
    SID_VOICE: 1,
    DIGIDRUM: 2,
    SINUS_SID: 3,
    SYNC_BUZZER: 4,
    PCM: 5
});
export const YM_DETAIL = Object.freeze({
    LEVEL: 0,         // drei Stimmen: Spitzenwert am DAC, 0 bis 1
    EFFECT: 3,        // drei Stimmen: YM_EFFECT_KIND
    EFFECT_HZ: 6,     // drei Stimmen: Timer-Rate des Effekts
    EFFECT_VALUE: 9,  // drei Stimmen: Samplenummer (Digidrum), Lautstärke (SID-Voice) oder Hüllkurvenform
    NODE_LEVEL: 12,   // Spitzenwert am gemeinsamen Mischknoten, 0 bis 1
    HAS_PORTS: 13,    // 1, wenn R14/R15 echte Portzugriffe sind; in YM5/YM6-Dateien stehen dort Timerwerte
    SCOPE: 14         // drei Stimmen mit je YM_SCOPE_POINTS Punkten
});
