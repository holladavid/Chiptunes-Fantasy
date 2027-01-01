// === js/worklets/lib/coso-vm.js ===
// =========================================================
// COSO -> PAULA ADAPTER  —  v1.5.0  (Phase 5)
// ---------------------------------------------------------
// Verbindet den CosoReplayer (reine Zustandsmaschine) mit den Paula-Kanälen.
//
//     RETRIGGER : LC/LEN = erster Durchlauf -> DMA-Start -> LC/LEN = Loop (oder Stille-Wort)
//     LATCH     : nur LC/LEN schreiben, greift am nächsten Loop-Wrap
//     SLIDE     : Loop-Fenster wandert = LC/LEN pro Tick neu latchen
//
//   new CosoVirtualMachine(track, samplesDict, traceCb [, options])
//   vm.processTick(channels)   // 50x pro Sekunde
//   vm.tickCounter             // lesen: Ticks seit Start (monoton); schreiben (0): Neustart
//   vm.position                // Ticks im aktuellen Durchlauf (springt beim Loop-Wrap auf 1): Frame-Wert für die UI
//   vm.seekToTick(frame)       // echtes Spulen auf einen Tick des Songs (statt Sprung zum Anfang)
//
// ZERO-ALLOCATION: Chip-RAM entsteht im Konstruktor, processTick() allokiert nicht.
// =========================================================

import { CosoReplayer, REG } from './coso-replayer.js';
import { COSO_TICK_HZ } from './amiga-timing.js';

// Gegen UADE bestätigt (Abschnitt 15 der Spec): CIA-Timer 14188 bei 709379 Hz,
// also 49.9985198759 Hz statt einer gerundeten 50-Hz-Annahme.
export { COSO_TICK_HZ } from './amiga-timing.js';

// Wie SAMPLE-Opcodes mitten in einer Note auf die DMA wirken (siehe CosoReplayer):
// 'restart' | 'latch' | 'hybrid' | 'split'. 'split' = $E4/$E7 nur LC/LEN latchen, $E2/$E5/$E9 starten die DMA neu.
// Gemessen gegen beide Referenzaufnahmen (gepaarte 4-s-Segmente, feine Bänder, gegen 'restart'):
//   Level 1: split +0.020 (t = 2.7), latch +0.016 (t = 2.1)
//   Level 2: split +0.003 (t = 4.3), latch -0.006 (t = -5.6)  -> reines 'latch' ist nicht robust, 'split' schon.
// Evidenz: moderat bis gut, kein Beweis (doc/specs/hipc-coso-verified-spec.md, Abschnitte 11 und 14).
export const COSO_WAVE_CHANGE = 'split';

// Chip-RAM-Layout: [0..1] = Stille-Wort (Ziel für "kein Loop"), ab CHIP_BASE die PCM-Bank.
export const CHIP_BASE = 0x100;
export const SILENCE_LC = 0;

const NUM_VOICES = 4;

export class CosoVirtualMachine {
    constructor(trackModule, samplesDict, traceCallback = null, options = {}) {
        if (!trackModule || !(trackModule.pcm instanceof Int8Array) || !trackModule.data || !trackModule.sampleTable) {
            throw new Error('CosoVirtualMachine: Track ist kein v1.5-COSO-Modul (parseCoso() erwartet).');
        }
        this.mod = trackModule;
        this.tickHz = options.tickHz || COSO_TICK_HZ;
        this.replayer = new CosoReplayer(trackModule, {
            song: trackModule.selectedSong,
            loop: true,
            waveChange: options.waveChange || COSO_WAVE_CHANGE,
            ...(trackModule.replayerOptions || {}),
            ...(options.replayer || {})                      // Messhaken: runoff, loopConv, portShift, vibShift
        });

        // Gemeinsames Chip-RAM (Kopie der PCM-Bank, wortweise gepolstert)
        const pcm = trackModule.pcm;
        this.chipRam = new Int8Array(CHIP_BASE + ((pcm.length + 3) & ~1));
        this.chipRam.set(pcm, CHIP_BASE);

        this.curLC = new Int32Array(NUM_VOICES);          // zuletzt gelatchte Register (Hardware-Pfad)
        this.curLEN = new Int32Array(NUM_VOICES);
        this.pendingSilence = new Uint8Array(NUM_VOICES); // Folge-Latch: nach einem One-Shot-Latch auf Stille umschalten
        this.dmaPrimed = new Uint8Array(NUM_VOICES);      // 1 = Kanal läuft bereits (Stille-Wort-Loop)
        this.songTicks = (trackModule.song && trackModule.song.ticks) || trackModule.length || 0;   // Originallänge in Ticks

        if (traceCallback) {
            const song = trackModule.song;
            traceCallback(`[COSO] ${trackModule.metadata.name}: song ${trackModule.selectedSong} ` +
                          `(${song.divisionCount} divisions, speed ${song.speed}), ${trackModule.sampleTable.length} samples, tick ${this.tickHz} Hz`);
        }
    }

    get tickCounter() { return this.replayer.tickCount; }

    /** Ticks im aktuellen Durchlauf: geht von 1 bis songTicks und springt dann auf 1 zurück (Loop). */
    get position() { return this.replayer.passTick; }

    set tickCounter(value) {
        if (value === 0) {
            this.replayer.reset();
            this.resyncAll();
        }
    }

    /**
     * Echtes Spulen. Der Replayer ist deterministisch und wird ohne Ausgabe bis zum Zielpunkt vorgespult
     * (20000 Ticks ~ 4 ms). Beim nächsten Tick werden alle Kanäle neu "geprimt" (DMA läuft auf dem Stille-Wort),
     * danach latcht die Differenzprüfung das Loop-Fenster der gerade klingenden Welle ein: haltende Wellen
     * klingen sofort weiter (mit neuer Phase). One-Shot-Samples, die gerade abklingen, werden dabei bewusst
     * NICHT neu angeschlagen (das wäre nach dem Spulen ein hörbarer Fehltreffer), sie bleiben still.
     */
    seekToTick(frame) {
        let f = frame | 0;
        if (f < 0) f = 0;
        if (this.songTicks > 0 && f >= this.songTicks) f = this.songTicks - 1;
        this.replayer.seek(f);
        this.resyncAll();
    }

    resyncAll() {
        this.curLC.fill(0);
        this.curLEN.fill(0);
        this.pendingSilence.fill(0);
        this.dmaPrimed.fill(0);
    }

    /**
     * Ein 50-Hz-Tick: Replayer vorwärts, Register in die Paula-Kanäle schreiben.
     * @param {object[]} channels
     */
    processTick(channels) {
        this.replayer.tick();
        this.writeRegisters(channels);
    }

    writeRegisters(channels) {
        const r = this.replayer.regs;
        const ram = this.chipRam;

        for (let c = 0; c < NUM_VOICES; c++) {
            const o = c * REG.STRIDE;
            const ch = channels[c];
            if (ch.ram !== ram) ch.attachRam(ram);
            if (!this.dmaPrimed[c]) {                               // wie der Original-Player: DMA läuft von Anfang an auf einem Stille-Wort,
                ch.writeLC(SILENCE_LC);                           // spätere LC/LEN-Latches greifen dann am nächsten Wrap
                ch.writeLEN(1);
                ch.startDMA();
                this.curLC[c] = SILENCE_LC;
                this.curLEN[c] = 1;
                this.dmaPrimed[c] = 1;
            }

            if (this.pendingSilence[c]) {                           // Folge-Latch aus dem Vortick
                ch.writeLC(SILENCE_LC);
                ch.writeLEN(1);
                this.curLC[c] = SILENCE_LC;
                this.curLEN[c] = 1;
                this.pendingSilence[c] = 0;
            }

            const sample = r[o + REG.SAMPLE];
            if (sample < 0) { ch.writeVOL(0); continue; }

            const flags = r[o + REG.FLAGS];
            const period = r[o + REG.PERIOD];
            if (period > 0) ch.writePER(period);
            ch.writeVOL(period === 0 ? 0 : r[o + REG.VOLUME]);

            const startLC = CHIP_BASE + r[o + REG.DMA_START];
            const startLEN = r[o + REG.DMA_LEN] >> 1;
            const looped = r[o + REG.LOOP_LEN] > 2;
            const loopLC = looped ? CHIP_BASE + r[o + REG.LOOP_START] : SILENCE_LC;
            const loopLEN = looped ? (r[o + REG.LOOP_LEN] >> 1) : 1;

            if (flags & 1) {                                        // RETRIGGER: erster Durchlauf, dann Loop-Register
                ch.writeLC(startLC);
                ch.writeLEN(startLEN);
                ch.startDMA();
                ch.writeLC(loopLC);
                ch.writeLEN(loopLEN);
                this.curLC[c] = loopLC;
                this.curLEN[c] = loopLEN;
            } else if (flags & 4) {                                 // LATCH: greift am nächsten Wrap
                if (looped) {
                    ch.writeLC(loopLC);
                    ch.writeLEN(loopLEN);
                    this.curLC[c] = loopLC;
                    this.curLEN[c] = loopLEN;
                } else {                                            // One-Shot: Sample einmal, danach Stille
                    ch.writeLC(startLC);
                    ch.writeLEN(startLEN);
                    this.curLC[c] = startLC;
                    this.curLEN[c] = startLEN;
                    this.pendingSilence[c] = 1;
                }
            } else if (loopLC !== this.curLC[c] || loopLEN !== this.curLEN[c]) {   // SLIDE-Fenster wandert
                ch.writeLC(loopLC);
                ch.writeLEN(loopLEN);
                this.curLC[c] = loopLC;
                this.curLEN[c] = loopLEN;
            }
        }
    }
}
