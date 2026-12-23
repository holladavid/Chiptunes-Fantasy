import test from 'node:test';
import assert from 'node:assert/strict';
import { AmigaRotoZoomer } from '../js/visuals/dse/amiga/rotozoomer.js';

function createStrictFakeCanvas(width, height) {
    const rects = [];
    let currentStyle = '#000000';

    const ctx = {
        get fillStyle() {
            return currentStyle;
        },
        set fillStyle(val) {
            currentStyle = String(val);
        },
        get globalAlpha() {
            return 1.0;
        },
        set globalAlpha(val) {
            assert.equal(val, 1.0, `globalAlpha darf nicht != 1.0 sein (${val})`);
        },
        fillRect(x, y, w, h) {
            assert.ok(Number.isFinite(x), `x muss endlich sein (${x})`);
            assert.ok(Number.isFinite(y), `y muss endlich sein (${y})`);
            assert.ok(Number.isFinite(w) && w >= 0, `w muss endlich und >= 0 sein (${w})`);
            assert.ok(Number.isFinite(h) && h >= 0, `h muss endlich und >= 0 sein (${h})`);
            assert.equal(x, Math.floor(x), `x muss ganzzahlig sein (${x})`);
            assert.equal(y, Math.floor(y), `y muss ganzzahlig sein (${y})`);
            assert.equal(w, Math.floor(w), `w muss ganzzahlig sein (${w})`);
            assert.equal(h, Math.floor(h), `h muss ganzzahlig sein (${h})`);
            assert.ok(x >= 0 && x + w <= width, `Rechteck außerhalb Breite: ${x}+${w} > ${width}`);
            assert.ok(y >= 0 && y + h <= height, `Rechteck außerhalb Höhe: ${y}+${h} > ${height}`);
            rects.push({ x, y, w, h, fillStyle: currentStyle });
        }
    };

    return { ctx, rects };
}

function assertAmiga12BitHex(hex) {
    assert.match(hex, /^#[0-9a-fA-F]{6}$/, `Erwartet #RRGGBB, erhalten: ${hex}`);
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    assert.equal(r % 17, 0, `Rot nicht 12-Bit quantisiert: ${r} (${hex})`);
    assert.equal(g % 17, 0, `Grün nicht 12-Bit quantisiert: ${g} (${hex})`);
    assert.equal(b % 17, 0, `Blau nicht 12-Bit quantisiert: ${b} (${hex})`);
}

function rasterizeToGrid(width, height, rects) {
    const grid = Array.from({ length: height }, () => new Array(width).fill(null));
    for (const r of rects) {
        for (let y = r.y; y < r.y + r.h; y++) {
            const row = grid[y];
            for (let x = r.x; x < r.x + r.w; x++) {
                row[x] = r.fillStyle;
            }
        }
    }
    return grid;
}

function assertFullCoverageAndScanlineBudget(width, height, rects, maxScanlineColors = 16) {
    const grid = rasterizeToGrid(width, height, rects);
    for (let y = 0; y < height; y++) {
        const rowColors = new Set();
        for (let x = 0; x < width; x++) {
            const px = grid[y][x];
            assert.ok(px !== null, `Unbemalter Pixel bei (${x}, ${y}) auf ${width}x${height}`);
            rowColors.add(px);
        }
        assert.ok(
            rowColors.size <= maxScanlineColors,
            `Scanline ${y} nutzt ${rowColors.size} Farben (Limit ${maxScanlineColors})`
        );
    }
    return grid;
}

function makeTestMetrics(overrides = {}) {
    return {
        system: 'amiga',
        energy: 0.45,
        pulse: 0.1,
        tensionPct: 0.4,
        beat: [0.0],
        beatImpulse: [0.0],
        beatStarted: false,
        beatCount: 0,
        beatStrength: 0.0,
        beatLevel: 0,
        smooth: [0.4, 0.35, 0.3, 0.45],
        isClimaxLocked: false,
        ...overrides
    };
}

test('Smoke & DOM-Freiheit: idle, ungültige Größen, alle Zustände und fehlende Metriken', () => {
    const dse = new AmigaRotoZoomer();

    const idleCanvas = createStrictFakeCanvas(455, 256);
    dse.render(idleCanvas.ctx, 455, 256, 0.0, 'idle', 0, undefined);
    assert.equal(idleCanvas.rects.length, 0);

    dse.render(idleCanvas.ctx, 0, 256, 0.02, 'playing', 0, undefined);
    dse.render(idleCanvas.ctx, 455, -1, 0.04, 'playing', 0, undefined);
    dse.render(idleCanvas.ctx, NaN, 256, 0.06, 'playing', 0, undefined);
    dse.render(idleCanvas.ctx, Infinity, 256, 0.08, 'playing', 0, undefined);
    assert.equal(idleCanvas.rects.length, 0);

    // starting bei vis = 0 deckt schwarz ab; stopping bei vis = 0 zeichnet nichts
    const startZero = createStrictFakeCanvas(455, 256);
    dse.render(startZero.ctx, 455, 256, 0.10, 'starting', 0.0, undefined);
    assert.deepEqual(startZero.rects, [{ x: 0, y: 0, w: 455, h: 256, fillStyle: '#000000' }]);

    const stopZero = createStrictFakeCanvas(455, 256);
    dse.render(stopZero.ctx, 455, 256, 0.12, 'stopping', 1.5, undefined);
    assert.equal(stopZero.rects.length, 0);

    const states = ['starting', 'playing', 'buildup', 'climax', 'afterglow', 'stopping'];
    let t = 0.2;
    for (const st of states) {
        const c = createStrictFakeCanvas(455, 256);
        dse.render(c.ctx, 455, 256, t, st, 0.5, undefined);
        assert.ok(c.rects.length > 0, `Zustand ${st} sollte zeichnen`);
        for (const r of c.rects) {
            assertAmiga12BitHex(r.fillStyle);
        }
        t += 0.02;
    }
});

test('Determinismus: zwei Instanzen liefern über 150 Frames identische Rechtecke', () => {
    const dseA = new AmigaRotoZoomer();
    const dseB = new AmigaRotoZoomer();

    const outA = [];
    const outB = [];
    for (let i = 0; i < 150; i++) {
        const beatStarted = i % 15 === 0;
        const beatEnv = Math.max(0, 1 - (i % 15) / 10);
        const state = i < 20 ? 'starting' : (i < 55 ? 'playing' : (i < 90 ? 'buildup' : (i < 120 ? 'climax' : 'afterglow')));
        const t = i * 0.02;
        const metrics = makeTestMetrics({
            energy: 0.35 + (i % 15) * 0.03,
            tensionPct: Math.min(1, i / 100),
            beat: [beatEnv],
            beatImpulse: [beatEnv * 0.75],
            beatStarted,
            beatCount: Math.floor(i / 15),
            beatStrength: 0.75,
            beatLevel: 3,
            smooth: [0.5, 0.4, 0.6, 0.3]
        });

        const cA = createStrictFakeCanvas(455, 256);
        const cB = createStrictFakeCanvas(455, 256);
        dseA.render(cA.ctx, 455, 256, t, state, t, metrics);
        dseB.render(cB.ctx, 455, 256, t, state, t, metrics);
        outA.push(cA.rects);
        outB.push(cB.rects);
    }

    assert.deepEqual(outA, outB);
});

test('Exakte Beats, beatCount=0 und kein Retrigger ohne beatStarted', () => {
    const dse = new AmigaRotoZoomer();

    // Erster Beat mit beatCount = 0 darf nicht verschluckt werden
    const c0 = createStrictFakeCanvas(455, 256);
    dse.render(c0.ctx, 455, 256, 0.02, 'playing', 0.02, makeTestMetrics({
        beatStarted: true,
        beatCount: 0,
        beat: [1.0],
        beatImpulse: [0.5],
        beatStrength: 0.5,
        beatLevel: 2
    }));
    assert.equal(dse.shift, 2, 'Beat mit beatCount=0 muss shift auslösen');
    assert.equal(dse.lastBeatCount, 0);

    // Beat 4 -> Texturwechsel; Beat 8 -> Familien- & Rotationswechsel
    dse.render(c0.ctx, 455, 256, 0.20, 'playing', 0.20, makeTestMetrics({
        beatStarted: true,
        beatCount: 4,
        beat: [1.0],
        beatImpulse: [0.9],
        beatStrength: 0.9,
        beatLevel: 3
    }));
    assert.equal(dse.tex, 1);

    dse.render(c0.ctx, 455, 256, 0.40, 'playing', 0.40, makeTestMetrics({
        beatStarted: true,
        beatCount: 8,
        beat: [1.0],
        beatImpulse: [0.9],
        beatStrength: 0.9,
        beatLevel: 3
    }));
    const texAfter8 = dse.tex;
    const famAfter8 = dse.fam;
    const shiftAfter8 = dse.shift;
    const rotAfter8 = dse.rotSignTarget;
    assert.equal(texAfter8, 2);
    assert.equal(famAfter8, 1);
    assert.equal(rotAfter8, -1);

    // 30 Frames aktive Hüllkurve ohne beatStarted -> kein Retrigger
    for (let i = 1; i <= 30; i++) {
        const frame = createStrictFakeCanvas(455, 256);
        dse.render(frame.ctx, 455, 256, 0.40 + i * 0.02, 'playing', 0.40 + i * 0.02, makeTestMetrics({
            beatStarted: false,
            beatCount: 8,
            beat: [0.85],
            beatImpulse: [0.76],
            beatStrength: 0.9,
            beatLevel: 3
        }));
        assert.equal(dse.tex, texAfter8, `Frame ${i} darf tex nicht re-triggern`);
        assert.equal(dse.fam, famAfter8, `Frame ${i} darf fam nicht re-triggern`);
        assert.equal(dse.shift, shiftAfter8, `Frame ${i} darf shift nicht re-triggern`);
        assert.equal(dse.rotSignTarget, rotAfter8, `Frame ${i} darf rotSignTarget nicht re-triggern`);
    }
});

test('Graduelle Beat-Stärken (0.20 / 0.50 / 0.90) unterscheiden sich bei Onset & nach Abklingen', () => {
    const modes = [
        { name: 'zero', strength: 0.0, level: 0, started: false },
        { name: 'soft', strength: 0.20, level: 1, started: true },
        { name: 'medium', strength: 0.50, level: 2, started: true },
        { name: 'hard', strength: 0.90, level: 3, started: true }
    ];

    const onsetFrames = {};
    const settledFrames = {};

    for (const mode of modes) {
        const dse = new AmigaRotoZoomer();
        for (let frame = 0; frame <= 8; frame++) {
            const env = mode.started ? (frame === 0 ? 1.0 : Math.max(0, 0.82 - frame * 0.19) * 0.48) : 0;
            const c = createStrictFakeCanvas(455, 256);
            dse.render(c.ctx, 455, 256, 1 + frame / 18, 'playing', 3 + frame / 18, makeTestMetrics({
                beatStarted: mode.started && frame === 0,
                beatCount: mode.started ? 1 : 0,
                beat: [env],
                beatImpulse: [env * mode.strength],
                beatStrength: mode.strength,
                beatLevel: mode.level
            }));
            if (frame === 0) onsetFrames[mode.name] = c.rects;
            if (frame === 8) settledFrames[mode.name] = c.rects;
        }
    }

    assert.notDeepEqual(onsetFrames.zero, onsetFrames.soft);
    assert.notDeepEqual(onsetFrames.soft, onsetFrames.medium);
    assert.notDeepEqual(onsetFrames.medium, onsetFrames.hard);

    assert.notDeepEqual(settledFrames.zero, settledFrames.soft);
    assert.notDeepEqual(settledFrames.soft, settledFrames.medium);
    assert.notDeepEqual(settledFrames.medium, settledFrames.hard);
});

test('Paula L-R-R-L Kanalzuordnung (smooth & channelBeatImpulse) steuert Stereo-Zonen', () => {
    const dseA = new AmigaRotoZoomer();
    const dseB = new AmigaRotoZoomer();
    const cA = createStrictFakeCanvas(455, 256);
    const cB = createStrictFakeCanvas(455, 256);

    dseA.render(cA.ctx, 455, 256, 0.5, 'playing', 0.5, makeTestMetrics({
        smooth: [0.95, 0.05, 0.05, 0.05]
    }));
    dseB.render(cB.ctx, 455, 256, 0.5, 'playing', 0.5, makeTestMetrics({
        smooth: [0.05, 0.05, 0.95, 0.05]
    }));
    assert.notDeepEqual(cA.rects, cB.rects);

    const dseC = new AmigaRotoZoomer();
    const cC = createStrictFakeCanvas(455, 256);
    dseC.render(cC.ctx, 455, 256, 0.5, 'playing', 0.5, makeTestMetrics({
        smooth: [0.05, 0.05, 0.05, 0.05],
        channelBeatImpulse: [0.0, 0.0, 0.0, 0.95]
    }));
    assert.notDeepEqual(cB.rects, cC.rects);
});

test('Symmetrie-Audit: keine Strudel-Glitches an vertikaler/horizontaler Bildschirmhälfte (inkl. Wipes & ungerader Breite)', () => {
    const viewports = [
        [455, 256], // 16:9 Desktop (ungerade Breite, cell = 5!)
        [606, 256], // 21:9 Ultrawide (cell = 6!)
        [118, 256]  // 9:16 Mobile Portrait (cell = 3!)
    ];

    for (const [w, h] of viewports) {
        const dse = new AmigaRotoZoomer();
        const centerX = Math.round(w * 0.5);
        const centerY = Math.round(h * 0.5);
        const halfCheckW = Math.min(centerX, w - centerX);
        const halfCheckH = Math.min(centerY, h - centerY);
        let t = 0.02;

        // Die Spiegelung (kMode 1) schaltet erst mit einem Beat ein, sonst nach 0,8 s, und wird dann
        // eingeblendet. Während dieses ersten Wechsels kann das Bild nicht symmetrisch sein.
        for (let i = 0; i < 40; i++) {
            const c = createStrictFakeCanvas(w, h);
            dse.render(c.ctx, w, h, t, 'buildup', t, makeTestMetrics({
                tensionPct: 0.65,
                smooth: [0.5, 0.5, 0.5, 0.5]
            }));
            t += 0.04;
        }

        // 1) Einzug in buildup (fx = 1 -> 2-Wege-Spiegelung) inkl. Wipe-Zwischenframes
        for (let i = 0; i < 30; i++) {
            const c = createStrictFakeCanvas(w, h);
            dse.render(c.ctx, w, h, t, 'buildup', t, makeTestMetrics({
                tensionPct: 0.65,
                smooth: [0.5, 0.5, 0.5, 0.5],
                // Beats 4 und 8 lösen Textur- und Farb-Wipes aus, die ebenfalls symmetrisch bleiben müssen.
                ...(i === 5 ? { beatStarted: true, beatCount: 4, beatStrength: 0.5, beatLevel: 2 } : {}),
                ...(i === 15 ? { beatStarted: true, beatCount: 8, beatStrength: 0.9, beatLevel: 3 } : {})
            }));
            const grid = assertFullCoverageAndScanlineBudget(w, h, c.rects, 16);

            // Jede Scanline muss im gesamten buildup (auch waehrend fx-Wipe!) L/R-spiegelsymmetrisch bleiben
            for (let y = 0; y < h; y++) {
                const row = grid[y];
                for (let k = 0; k < halfCheckW; k++) {
                    assert.equal(
                        row[centerX - 1 - k],
                        row[centerX + k],
                        `Buildup L/R-Symmetriefehler bei ${w}x${h}, y=${y}, dx=${k}`
                    );
                }
            }
            t += 0.04;
        }

        // 2) Übergang in climax (fx = 1, fy = 1 -> 4-Wege-Spiegelung) inkl. Wipe & Settled
        // Die Tension steigt geglättet, erst danach wartet fy auf einen Beat oder 0,8 s und blendet ein.
        for (let i = 0; i < 40; i++) {
            const c = createStrictFakeCanvas(w, h);
            dse.render(c.ctx, w, h, t, 'climax', t, makeTestMetrics({
                tensionPct: 0.95,
                smooth: [0.5, 0.5, 0.5, 0.5]
            }));
            const grid = assertFullCoverageAndScanlineBudget(w, h, c.rects, 16);

            for (let y = 0; y < h; y++) {
                const row = grid[y];
                for (let k = 0; k < halfCheckW; k++) {
                    assert.equal(
                        row[centerX - 1 - k],
                        row[centerX + k],
                        `Climax L/R-Symmetriefehler (Frame ${i}) bei ${w}x${h}, y=${y}, dx=${k}`
                    );
                }
            }

            if (i >= 35) {
                for (let ky = 0; ky < halfCheckH; ky++) {
                    const topRow = grid[centerY - 1 - ky];
                    const botRow = grid[centerY + ky];
                    for (let x = 0; x < w; x++) {
                        assert.equal(
                            topRow[x],
                            botRow[x],
                            `Climax Top/Bottom-Symmetriefehler bei ${w}x${h}, dy=${ky}, x=${x}`
                        );
                    }
                }
            }
            t += 0.04;
        }
    }
});

test('Makrozustände & Afterglow: alle Phasen unterscheidbar und kontinuierlich ohne Re-Seed', () => {
    const dse = new AmigaRotoZoomer();
    let t = 0.02;

    const snapState = (state, steps, tensionPct) => {
        let last = null;
        for (let i = 0; i < steps; i++) {
            const c = createStrictFakeCanvas(455, 256);
            dse.render(c.ctx, 455, 256, t, state, i * 0.04 + 0.5, makeTestMetrics({ tensionPct }));
            last = c.rects;
            t += 0.04;
        }
        return last;
    };

    const playing = snapState('playing', 15, 0.30);
    const buildup = snapState('buildup', 20, 0.65);
    const climax = snapState('climax', 20, 0.95);
    const thetaBeforeAfterglow = dse.theta;
    const afterglow = snapState('afterglow', 30, 0.15);

    assert.notDeepEqual(playing, buildup);
    assert.notDeepEqual(buildup, climax);
    assert.notDeepEqual(climax, afterglow);
    assert.ok(dse.climaxMix >= 0 || dse.afterglowMix > 0.7);
    assert.ok(dse.afterglowMix > 0.7, 'afterglowMix muss im Afterglow ansteigen');
    assert.equal(dse.wipeTo, 'STEEL', 'Afterglow muss auf STEEL wechseln');
    assert.notEqual(dse.theta, thetaBeforeAfterglow);
});

test('Responsive Viewports & Rotation (Portrait -> Landscape -> Portrait, 1:3 & 3:1, 8x8)', () => {
    const dse = new AmigaRotoZoomer();
    const viewports = [
        [144, 256], // 320x568 Small Portrait
        [118, 256], // 390x844 Mobile Portrait
        [85, 256],  // ~1:3 Extreme Portrait
        [554, 256], // 844x390 Mobile Landscape
        [455, 256], // 16:9 Desktop
        [606, 256], // 2560x1080 Ultrawide
        [768, 256], // 3:1 Extreme Landscape
        [8, 8],     // Minimaler Buffer
        [118, 256]  // Rück-Rotation auf derselben Instanz
    ];

    let t = 0.2;
    for (const [w, h] of viewports) {
        dse.resize(w * 2, h * 2); // absichtlich abweichende CSS-Maße wie im Baseline-Harness
        const c = createStrictFakeCanvas(w, h);
        dse.render(c.ctx, w, h, t, 'climax', t, makeTestMetrics({
            tensionPct: 0.90,
            beatImpulse: [0.6],
            smooth: [0.8, 0.7, 0.6, 0.75]
        }));

        assert.ok(c.rects.length > 0, `Viewport ${w}x${h} muss Ausgabe erzeugen`);
        for (const r of c.rects) {
            assertAmiga12BitHex(r.fillStyle);
        }
        assertFullCoverageAndScanlineBudget(w, h, c.rects, 16);
        t += 0.04;
    }

    assert.ok(dse.simTime > 0, 'simTime bleibt bei Rotation erhalten');
});

test('Kurze Beat-Effekte starten bei allen DSE-Raten mit Peak und altern einmal pro Schritt', () => {
    const rates = [50, 25, 50 / 3, 12.5];

    for (const rate of rates) {
        const dt = 1 / rate;
        const dse = new AmigaRotoZoomer();
        const baseMetrics = makeTestMetrics({
            tensionPct: 0.95,
            smooth: [0.8, 0.7, 0.6, 0.75]
        });

        const initial = createStrictFakeCanvas(455, 256);
        dse.render(initial.ctx, 455, 256, 1.0, 'climax', 1.0, baseMetrics);

        const trigger = createStrictFakeCanvas(455, 256);
        dse.render(trigger.ctx, 455, 256, 1.0 + dt, 'climax', 1.0 + dt, makeTestMetrics({
            ...baseMetrics,
            beatStarted: true,
            beatCount: 1,
            beatStrength: 0.9,
            beatLevel: 3,
            beatImpulse: [0.9]
        }));

        assert.equal(dse.copperTimer, 0.24, `${rate} Hz muss Copper-Impuls mit vollem Peak 0.24s zeichnen`);
        assert.equal(dse.snap, 1.28, `${rate} Hz muss Zoom-Snap mit vollem Peak 1.28 zeichnen`);

        const next = createStrictFakeCanvas(455, 256);
        dse.render(next.ctx, 455, 256, 1.0 + dt * 2, 'climax', 1.0 + dt * 2, baseMetrics);
        assert.ok(
            Math.abs(dse.copperTimer - (0.24 - dt)) < 1e-9,
            `${rate} Hz darf copperTimer nur einmal um dt altern`
        );
    }
});