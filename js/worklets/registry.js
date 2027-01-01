// === js/worklets/registry.js ===
// ==========================================
// EMU CORE REGISTRY (AudioWorklets)
// ==========================================
// cpu ist die Stufe der CPU-Anzeige, gemessen mit tools/core-load.mjs als Anteil an einem
// Prozessorkern (Xeon 2,6 GHz, 48 kHz): 1 unter 10 %, 2 unter 25 %, 3 unter 50 %, 4 darüber.
// Nach DSP-Änderungen neu messen und hier eintragen.

export const workletRegistry = {
    atari: [
        { id: 'ym-exact', name: 'YM2149F (2MHz True Lockstep)', cpu: 3, file: 'js/worklets/atari/ym-exact.js', processor: 'ym-exact-processor' },
        { id: 'ym-fantasy', name: 'YM2149F (Chiptunes Fantasy)', cpu: 1, file: 'js/worklets/atari/ym-fantasy.js', processor: 'ym-fantasy-processor' },
        { id: 'ym-bladerunner', name: 'YM2149F (Blade Runner Cinematic)', cpu: 1, file: 'js/worklets/atari/ym-bladerunner.js', processor: 'ym-bladerunner-processor' },
        { id: 'ym-standard', name: 'YM2149F (Digital Fast)', cpu: 1, file: 'js/worklets/atari/ym-standard.js', processor: 'ym-processor' },
        { id: 'sndh-exact', name: 'SNDH 68000 + YM2149F', cpu: 3, file: 'js/worklets/atari/sndh-exact.js', processor: 'sndh-exact-processor' },
        { id: 'vgm-exact', name: 'VGM YM2149F (44.1kHz Event Stream)', cpu: 2, file: 'js/worklets/atari/vgm-exact.js', processor: 'vgm-exact-processor' }
    ],
    c64: [
        { id: 'sid-exact', name: 'SID Exact (6581/8580)', cpu: 3, file: 'js/worklets/c64/sid-exact.js', processor: 'sid-exact-processor' },
        { id: 'sid-fantasy', name: 'SID Chiptunes Fantasy', cpu: 2, file: 'js/worklets/c64/sid-fantasy.js', processor: 'sid-fantasy-processor' },
        { id: 'sid-bladerunner', name: 'SID Blade Runner', cpu: 2, file: 'js/worklets/c64/sid-bladerunner.js', processor: 'sid-bladerunner-processor' },
        { id: 'sid-simple', name: 'SID Simple (Light)', cpu: 1, file: 'js/worklets/c64/sid-simple.js', processor: 'sid-simple-processor' }
    ],
    amiga: [
        { id: 'paula-exact', name: 'Paula 8364 (Exact / A500)', cpu: 1, file: 'js/worklets/amiga/paula-exact.js', processor: 'paula-exact-processor' },
        { id: 'paula-fantasy', name: 'Paula 8364/AHI (Chiptunes Fantasy Studio)', cpu: 1, file: 'js/worklets/amiga/paula-fantasy.js', processor: 'paula-fantasy-processor' }
    ]
};
