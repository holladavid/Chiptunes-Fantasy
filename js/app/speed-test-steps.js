// === js/app/speed-test-steps.js ===
// Reihenfolge und Messstücke des Leistungstests. Je Maschine die aufwendigen Kerne, beim C64 auch der
// sparsame. Die Stücke gehören zu denen, mit denen tools/core-load.mjs die CPU-Anzeige eicht.
// Beim Atari kostet ein SNDH-Stück am meisten, weil daneben der 68000 läuft.

const step = (system, name, core, track) => ({ system, name, core, track });

export const SPEED_TEST_STEPS = [
    step('c64', 'C64 EXACT', 'sid-exact', 'games/commando.sid'),
    step('c64', 'C64 STUDIO', 'sid-fantasy', 'games/commando.sid'),
    step('c64', 'C64 BLADE RUNNER', 'sid-bladerunner', 'games/commando.sid'),
    step('c64', 'C64 SIMPLE', 'sid-simple', 'games/commando.sid'),
    step('amiga', 'AMIGA EXACT', 'paula-exact', 'demoscene/space-debris.mod'),
    step('amiga', 'AMIGA STUDIO', 'paula-fantasy', 'demoscene/space-debris.mod'),
    step('atari', 'ATARI EXACT', 'ym-exact', 'games/turrican/turrican-1-digital.sndh'),
    step('atari', 'ATARI STUDIO', 'ym-fantasy', 'games/turrican/turrican-1-digital.sndh'),
    step('atari', 'ATARI BLADE RUNNER', 'ym-bladerunner', 'games/turrican/turrican-1-digital.sndh')
];
