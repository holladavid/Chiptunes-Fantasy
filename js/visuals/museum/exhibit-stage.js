// === js/visuals/museum/exhibit-stage.js ===
// Die Bühne eines Exponats. Links und rechts eines Schiebers stehen zwei Ansichten desselben Effekts:
//
//   compare   die Fassung von Chiptunes Fantasy neben der Exact-Fassung
//   xray      die Exact-Fassung neben dem, was sie im Speicher hat (xray.js)
//
// Beide laufen zur selben Musik und in derselben Auflösung, damit sie am Schieber zusammenpassen. Steht
// die Musik, steht auch das Bild. So lässt sich in Ruhe nachsehen, was ein Chip gerade tut.

import { StageManager } from '../dj/stage-manager.js';
import { createPart } from '../dse/casts.js';
import { inspect, paintXray } from './xray.js';

// Im Museum zeigt jeder Effekt gleich, was er kann, auch wenn die Musik gerade ruhig ist.
const ACTS = [['climax', 24], ['afterglow', 5], ['playing', 7]];
const LOOP = ACTS.reduce((sum, [, seconds]) => sum + seconds, 0);
const TENSION = { playing: 0.35, climax: 1, afterglow: 0.2 };
const FALLBACK_FRAME = [320, 200];
const FIRST_LOOK = 2.5; // Sekunden
const LEAD_STEP = 0.1;

function actAt(time) {
    let left = time % LOOP;
    for (const [act, seconds] of ACTS) {
        if (left < seconds) return act;
        left -= seconds;
    }
    return 'playing';
}

// Ein Effekt mit eigener kleiner Bühne, die sich um Takt, Anschläge und Überblenden kümmert
class Lane {
    constructor(part, createCanvas) {
        this.part = part;
        this.canvas = createCanvas();
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.stage = new StageManager({ createCanvas });
        this.metrics = {};
        Object.assign(part, { state: 'starting', stateTime: 0 });
        this.stage.activeDSEs.push(part);
    }

    render(width, height, time, dt, act, dj) {
        const { canvas, ctx, stage, metrics } = this;
        if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
        stage.updateCrossfades(act, dt);
        metrics.tensionPct = TENSION[act];
        metrics.regs = dj.metricsWrapper.regs;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        stage.renderAll(ctx, width, height, time, dj.monitor.dynamics, dj.monitor.info, metrics);
    }
}

export class ExhibitStage {
    constructor({ createCanvas = () => document.createElement('canvas') } = {}) {
        this.createCanvas = createCanvas;
        this.exhibit = null;
        this.lanes = null;
        this.mode = 'compare';
        this.split = 1;             // 0 bis 1: So weit reicht die linke Ansicht
        this.time = 0;
        this.sessionId = null;
        this.xray = createCanvas();
        this.xrayCtx = this.xray.getContext('2d');
        this.picture = null;
    }

    // exhibit: { effect, system, view, lead } oder null, wenn der Raum leer ist
    show(exhibit) {
        const hasChanged = exhibit?.effect !== this.exhibit?.effect || exhibit?.system !== this.exhibit?.system;
        this.exhibit = exhibit;
        if (!hasChanged) return;
        this.time = 0;
        this.sessionId = null;
        this.lanes = exhibit && {
            fantasy: new Lane(createPart(exhibit.effect, 'fantasy', exhibit.system), this.createCanvas),
            exact: new Lane(createPart(exhibit.effect, 'exact', exhibit.system), this.createCanvas)
        };
    }

    // Was das Exact-Bild den Rechner kostet, siehe inspect(); null, solange noch keines gezeichnet ist
    inspect() {
        return this.lanes?.exact.part.isBuilt ? inspect(this.lanes.exact.part) : null;
    }

    resolutionFor(width, height) {
        const [frameWidth, frameHeight] = this.lanes.exact.part.metadata.frame ?? FALLBACK_FRAME;
        const scale = Math.min(width / frameWidth, height / frameHeight);
        return [Math.max(frameWidth, Math.round(width / scale)), Math.max(frameHeight, Math.round(height / scale))];
    }

    // dj: der Scene DJ, nachdem er listen() aufgerufen hat; der Effekt tanzt nach seinem Gehör.
    render(ctx, width, height, dj, trackMetadata = null) {
        if (!this.lanes || width <= 0 || height <= 0) return;
        const { fantasy, exact } = this.lanes;
        const { isPlaying, sessionId } = dj.monitor.info;
        if (this.sessionId !== sessionId) {
            this.sessionId = sessionId;
            for (const { part } of [fantasy, exact]) part.announceTrack?.(trackMetadata);
        }
        // Ohne Musik läuft er nur an, damit man überhaupt etwas sieht.
        const dt = isPlaying || this.time < FIRST_LOOK ? dj.dt : 0;
        const size = this.resolutionFor(width, height);
        while (this.time < (this.exhibit.lead ?? 0)) this.step(size, LEAD_STEP, dj);
        this.step(size, dt, dj);
        const views = this.mode === 'xray' ? [exact.canvas, this.renderXray(size, exact.part)] : [fantasy.canvas, exact.canvas];
        this.compose(ctx, width, height, views);
    }

    // Wer gerade nicht zu sehen ist, läuft trotzdem mit; sonst spränge er beim Umschalten.
    step(size, dt, dj) {
        this.time += dt;
        const act = actAt(this.time);
        for (const lane of Object.values(this.lanes)) lane.render(...size, this.time, dt, act, dj);
    }

    renderXray([width, height], part) {
        const { xray, xrayCtx } = this;
        if (!this.picture || xray.width !== width || xray.height !== height) {
            Object.assign(xray, { width, height });
            const image = xrayCtx.createImageData(width, height);
            this.picture = { width, height, image, pixels: new Uint32Array(image.data.buffer) };
        }
        if (part.isBuilt) paintXray(this.picture, part, this.exhibit.view);
        xrayCtx.putImageData(this.picture.image, 0, 0);
        return xray;
    }

    compose(ctx, width, height, [left, right]) {
        const edge = Math.round(Math.max(0, Math.min(1, this.split)) * width);
        ctx.imageSmoothingEnabled = left.height > height; // verkleinert fielen sonst ganze Zeilen weg
        const show = (view, from, to) => {
            if (to <= from) return;
            ctx.save();
            ctx.beginPath();
            ctx.rect(from, 0, to - from, height);
            ctx.clip();
            ctx.drawImage(view, 0, 0, width, height);
            ctx.restore();
        };
        show(left, 0, edge);
        show(right, edge, width);
        if (edge <= 0 || edge >= width) return;
        const thick = Math.max(2, Math.round(width / 500));
        ctx.fillStyle = '#000000';
        ctx.fillRect(edge - 2 * thick, 0, 4 * thick, height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(edge - Math.floor(thick / 2), 0, thick, height);
    }
}
