// === js/visuals/dse/timed-part.js ===
// Gerüst der Exact-Effekte aller Rechner. Eine Demo zeigt einen Part nach dem anderen, jeder hat die
// Maschine für sich.
//
// compute() entspricht dem Hauptprogramm und darf mehrere Bildzeiten brauchen. raster() entspricht dem
// Interrupt oder der Copperliste: Er läuft in jedem Bild und setzt nur Register und Sprites.

import { Pace, approach, voiceLevel } from './demo-kit.js';

const PAL_RATE = 50;

export class TimedPart {
    static frames = 1;       // so viele Bildzeiten dauert ein neues Bild

    // screen: Modell des Grafikchips; es malt, der Effekt schreibt nur hinein
    constructor(screen, voiceCount) {
        const { frames } = this.constructor;
        this.screen = screen;
        this.frames = frames;
        this.pace = new Pace();
        this.voices = new Float32Array(voiceCount);
        this.metrics = null;
        this.isBuilt = false;
        this.owed = frames - 1; // Bildzeiten seit dem letzten neuen Bild
        this.hit = 0;           // stärkster Beat seit dem letzten neuen Bild, 0 bis 3
        this.time = 0;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, voices, screen } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        if (!this.isBuilt) this.build();
        this.isBuilt = true;
        this.metrics = metrics;
        this.time += pace.dt;
        for (let voice = 0; voice < voices.length; voice++) voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.08, pace.dt);
        if (pace.level > 0) this.hit = Math.max(this.hit, pace.level);
        this.follow(state, metrics);

        this.owed += pace.dt * PAL_RATE;
        if (this.owed >= this.frames - 1e-6) {
            const elapsed = Math.floor(this.owed + 1e-6); // langsame Geräte lassen Bilder aus, keine Zeit
            this.owed -= elapsed;
            this.compute(elapsed / PAL_RATE);
            this.hit = 0;
        }
        screen.startFrame();
        this.raster(pace.dt);
        screen.draw(ctx, Math.floor(width), Math.floor(height), pace.visibility);
    }

    // Ruhige Zustände wechseln weder Farben noch Muster.
    get mayChange() {
        const { state, count } = this.pace;
        return state !== 'afterglow' && state !== 'stopping' && count > 0;
    }

    isEvery(beats) {
        return this.hit > 0 && this.mayChange && this.pace.count % beats === 0;
    }

    build() {}    // Bilder und Tabellen, erst wenn der Part wirklich an der Reihe ist
    follow() {}   // Bewegung in jedem Bild, bevor gerechnet wird
    compute() {}
    raster() {}
}
