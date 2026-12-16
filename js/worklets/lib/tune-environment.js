// Umgebungsprofile für einzelne Stücke. Ein PSID-Player hat keinen Bildschirm, der
// echte C64 schon: Badlines und Sprite-DMA halten den Prozessor an und verschieben so
// Register-Schreibzugriffe gegeneinander. Wo ein Stück davon hörbar abhängt, steht
// hier ein Profil. Es ist bewusst eng gefasst und gilt nur für genau dieses Stück.

// Wizball, Highscore-Melodie (Subtune 7): Galways Holzblock auf Stimme 2 schreibt SR=$F2
// (Release 2, Periode 63) und 14 Takte später das Gate (Attack 0, Periode 9). Der
// Ratenzähler läuft dazwischen an der 9 vorbei und die Hüllkurve startet erst nach
// einem Umlauf von 32.768 Takten, das Gate ist aber nur 25 ms offen: der Ton fehlt.
// Auf dem echten C64 hält der VIC-II den Prozessor dazwischen an. Mit 47 zusätzlichen
// Takten trifft der Zähler genau einmal die 63 und der Attack startet sofort, für jede
// Zählerphase (0..8) der vorangehenden 9-Takt-Schleife.
const WIZBALL = { loadAddress: 0x45D0, initAddress: 0x6390, playAddress: 0x6600, songIndex: 6 };
const WIZBALL_WOODBLOCK_STALL_CYCLES = 47;

export function installTuneEnvironment(cpu, tune) {
    cpu.sidWriteHook = null;
    cpu.extraStallCycles = 0;
    if (Object.keys(WIZBALL).every(key => tune[key] === WIZBALL[key])) {
        cpu.sidWriteHook = (register, value) => {
            if (register === 0x0D && value === 0xF2) cpu.extraStallCycles = WIZBALL_WOODBLOCK_STALL_CYCLES;
        };
    }
}
