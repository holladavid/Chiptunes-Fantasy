// === js/visuals/dse/c64/exact/exact-part.js ===
// Gerüst der Exact-Effekte. Eine Demo zeigt einen Part nach dem anderen, jeder hat den Rechner für sich.
//
// compute() entspricht dem Hauptprogramm und darf mehrere Bildzeiten brauchen. raster() entspricht dem
// Interrupt: Er läuft in jedem Bild und setzt nur Register und Sprites.

import { Pace, approach, voiceLevel } from '../../demo-kit.js';
import { HEIGHT, VicScreen, WIDTH } from './vic-screen.js';

const PAL_RATE = 50;

export class ExactPart {
    static frames = 1;                 // so viele Bildzeiten dauert ein neues Bild
    static frame = [WIDTH, HEIGHT];    // was auf die Bühne passen muss

    constructor() {
        const { frames } = this.constructor;
        this.frames = frames;
        this.vic = new VicScreen();
        this.pace = new Pace();
        this.voices = new Float32Array(3);
        this.metrics = null;
        this.owed = frames - 1; // Bildzeiten seit dem letzten neuen Bild
        this.hit = 0;         // stärkster Beat seit dem letzten neuen Bild, 0 bis 3
        this.time = 0;
    }

    render(ctx, width, height, t, state, stateTime, metrics) {
        const { pace, voices } = this;
        if (!pace.step(ctx, width, height, t, state, stateTime, metrics)) return;
        this.metrics = metrics;
        this.time += pace.dt;
        for (let voice = 0; voice < 3; voice++) voices[voice] += (voiceLevel(metrics, voice) - voices[voice]) * approach(0.08, pace.dt);
        if (pace.level > 0) this.hit = Math.max(this.hit, pace.level);

        this.owed += pace.dt * PAL_RATE;
        if (this.owed >= this.frames - 1e-6) {
            const elapsed = Math.floor(this.owed + 1e-6); // langsame Geräte lassen Bilder aus, keine Zeit
            this.owed -= elapsed;
            this.compute(elapsed / PAL_RATE);
            this.hit = 0;
        }
        this.vic.sprites.length = 0;
        this.raster(pace.dt);
        this.vic.draw(ctx, Math.floor(width), Math.floor(height), pace.visibility);
    }

    // Ruhige Zustände wechseln weder Farben noch Muster.
    get mayChange() {
        const { state, count } = this.pace;
        return state !== 'afterglow' && state !== 'stopping' && count > 0;
    }

    isEvery(beats) {
        return this.hit > 0 && this.mayChange && this.pace.count % beats === 0;
    }

    compute() {}
    raster() {}
}
