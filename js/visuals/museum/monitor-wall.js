// === js/visuals/museum/monitor-wall.js ===
// Die Monitore in der Halle des Museums. Auf jedem läuft die Exact-Fassung eines Exponats zur Musik, die
// gerade spielt. Alle zugleich wären zu viel, deshalb kommt reihum einer dran, solange in diesem Bild noch
// Zeit ist. Wer vor einem Monitor steht, sieht ihn in voller Geschwindigkeit.

import { createPart } from '../dse/casts.js';
import { createPixelSurface } from '../utils/pixel-surface.js';

const BUDGET_MILLISECONDS = 3;
const FALLBACK_FRAME = [320, 200];
const LEAD_STEP = 0.1; // Sekunden

class Monitor {
    constructor({ effect, system, lead = 0 }, canvas) {
        this.lead = lead;
        this.part = createPart(effect, 'exact', system);
        const [width, height] = this.part.metadata.frame ?? FALLBACK_FRAME;
        Object.assign(canvas, { width, height });
        this.canvas = canvas;
        this.surface = createPixelSurface(canvas.getContext('2d'));
        this.isVisible = false;
        this.hasPicture = false;
        this.beatCount = 0;
    }

    draw(t, dynamics) {
        const { surface, part, canvas } = this;
        surface.begin();
        // Ein Monitor verschläft manchen Schlag; er holt ihn nach, sobald er wieder dran ist.
        const hasBeat = dynamics.beatCount !== this.beatCount;
        this.beatCount = dynamics.beatCount;
        const metrics = {
            tensionPct: 0.6,
            beat: dynamics.beatEnvelope,
            beatImpulse: dynamics.beatImpulse,
            beatStarted: hasBeat,
            beatCount: dynamics.beatCount,
            beatStrength: dynamics.beatStrength || 0.5,
            beatLevel: dynamics.beatLevel || 1,
            smooth: dynamics.channelSmooth
        };
        for (; this.lead > 0; this.lead -= LEAD_STEP) part.render(surface, canvas.width, canvas.height, t - this.lead, 'climax', t, metrics);
        part.render(surface, canvas.width, canvas.height, t, 'climax', t, metrics);
        surface.end();
        this.hasPicture = true;
    }
}

export class MonitorWall {
    // exhibits: wie in js/content/exhibits.js. canvases: je eine Leinwand in derselben Reihenfolge.
    // isCalm: Nur der Monitor bewegt sich, vor dem man steht; die anderen zeigen ein Standbild.
    constructor(exhibits, canvases, { isCalm = false } = {}) {
        this.isCalm = isCalm;
        this.monitors = exhibits.map((exhibit, index) => new Monitor(exhibit, canvases[index]));
        this.turn = 0;
        this.awake = null; // der Monitor, vor dem gerade jemand steht
    }

    setVisible(index, isVisible) {
        this.monitors[index].isVisible = isVisible;
    }

    wake(index) {
        this.awake = this.monitors[index] ?? null;
    }

    // dynamics: was der Scene DJ gerade hört
    render(t, dynamics) {
        const visible = this.monitors.filter((monitor) => monitor.isVisible);
        if (visible.length === 0) return;
        if (this.awake?.isVisible) this.awake.draw(t, dynamics);
        const start = performance.now();
        for (let drawn = 0; drawn < visible.length; drawn++) {
            const monitor = visible[this.turn++ % visible.length];
            if (monitor === this.awake || (this.isCalm && monitor.hasPicture)) continue;
            monitor.draw(t, dynamics);
            if (performance.now() - start > BUDGET_MILLISECONDS) return;
        }
    }
}
