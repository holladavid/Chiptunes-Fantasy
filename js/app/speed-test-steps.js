// === js/app/speed-test-steps.js ===
// Reihenfolge und Messstücke des Leistungstests. Je Maschine die aufwendigen Kerne, beim C64 auch der
// sparsame. Die Stücke gehören zu denen, mit denen tools/core-load.mjs die CPU-Anzeige eicht.
// SNDH und VGM wählen ihren Kern selbst (isSelectable: false).

const step = (system, name, core, track, isSelectable = true) => ({ system, name, core, track, isSelectable });

export const SPEED_TEST_STEPS = [
    step('c64', 'C64 EXACT', 'sid-exact', 'games/commando.sid'),
    step('c64', 'C64 STUDIO', 'sid-fantasy', 'games/commando.sid'),
    step('c64', 'C64 BLADE RUNNER', 'sid-bladerunner', 'games/commando.sid'),
    step('c64', 'C64 SIMPLE', 'sid-simple', 'games/commando.sid'),
    step('amiga', 'AMIGA EXACT', 'paula-exact', 'demoscene/space-debris.mod'),
    step('amiga', 'AMIGA STUDIO', 'paula-fantasy', 'demoscene/space-debris.mod'),
    step('atari', 'ATARI SNDH', 'sndh-exact', 'games/jupiter-probe.sndh', false),
    step('atari', 'ATARI VGM', 'vgm-exact', 'games/wings-of-death/title-stfm.vgz', false),
    step('atari', 'ATARI EXACT', 'ym-exact', 'games/xenon/title.ym')
];
