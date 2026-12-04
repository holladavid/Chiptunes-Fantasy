// test/sid-silicon-bg.rules.test.mjs
// Rule-conformance and regression tests for js/visuals/dse/c64/sid-silicon-bg.js
// Run:  node --test test/sid-silicon-bg.rules.test.mjs
// Other module under test:  DSE_MODULE=path/to/file.js node --test ...
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { C64_PALETTE, rgbToHex } from '../js/visuals/utils/hardware-constraints.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const modPath = process.env.DSE_MODULE
    ? path.resolve(process.env.DSE_MODULE)
    : path.resolve(here, '../js/visuals/dse/c64/sid-silicon-bg.js');
const { SidSiliconBg } = await import(pathToFileURL(modPath).href);

const PAL_HEX = C64_PALETTE.map(([r, g, b]) => rgbToHex(r, g, b));
const HEX_IDX = new Map(PAL_HEX.map((h, i) => [h, i]));
const UNTOUCHED = 255;
const HORIZON = (h) => Math.floor(h * 0.55);
const INTERNALS = 'L' in new SidSiliconBg();

// ---------------------------------------------------------------------------
// Strict canvas: records every rule violation instead of silently clipping it
// ---------------------------------------------------------------------------
const FORBIDDEN = ['save', 'restore', 'clip', 'getImageData', 'putImageData', 'createImageData', 'fillText', 'strokeText',
    'measureText', 'arc', 'arcTo', 'ellipse', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo',
    'stroke', 'fill', 'rect', 'roundRect', 'strokeRect', 'drawImage', 'createPattern', 'createLinearGradient',
    'createRadialGradient', 'setTransform', 'resetTransform', 'transform', 'translate', 'scale', 'rotate'];

class StrictCtx {
    constructor(w, h) {
        this.w = w; this.h = h; this.canvas = { width: w, height: h };
        this.pix = new Uint8Array(w * h).fill(UNTOUCHED);
        this.violations = new Map(); this.calls = 0;
        this._idx = 0; this._fs = '#000000'; this._ga = 1;
        for (const name of FORBIDDEN) this[name] = () => this._v('forbidden ctx.' + name + '()');
        Object.seal(this); // any other property write (shadowBlur, filter, ...) throws in strict mode
    }
    _v(m) { this.violations.set(m, (this.violations.get(m) || 0) + 1); }
    set fillStyle(v) {
        if (typeof v !== 'string') { this._v('fillStyle not a string'); this._idx = -1; return; }
        const i = HEX_IDX.get(v.toLowerCase());
        if (i === undefined) { this._v('off-palette fillStyle ' + v); this._idx = -1; } else this._idx = i;
        this._fs = v;
    }
    get fillStyle() { return this._fs; }
    set globalAlpha(v) { if (v !== 1) this._v('globalAlpha != 1'); this._ga = v; }
    get globalAlpha() { return this._ga; }
    fillRect(x, y, w, h) {
        this.calls++;
        if (!Number.isFinite(x + y + w + h)) return this._v('non-finite rect');
        if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(w) || !Number.isInteger(h)) return this._v('non-integer rect');
        if (w <= 0 || h <= 0) return this._v('degenerate rect');
        if (x < 0 || y < 0 || x + w > this.w || y + h > this.h) this._v('rect out of bounds');
        if (this._idx < 0) return;
        const x0 = x < 0 ? 0 : x, y0 = y < 0 ? 0 : y, x1 = x + w > this.w ? this.w : x + w, y1 = y + h > this.h ? this.h : y + h;
        if (x1 <= x0) return;
        for (let yy = y0; yy < y1; yy++) this.pix.fill(this._idx, yy * this.w + x0, yy * this.w + x1);
    }
    clearRect() { /* allowed no-op for an opaque layer */ }
    reset() { this.pix.fill(UNTOUCHED); this.calls = 0; }
    list() { return [...this.violations.entries()].map(([k, n]) => `${k} x${n}`); }
}

// ---------------------------------------------------------------------------
// Deterministic music + SID register scene
// ---------------------------------------------------------------------------
const STRENGTHS = [0.92, 0.22, 0.52, 0.22];
const levelOf = (s) => (s < 1 / 3 ? 1 : (s < 2 / 3 ? 2 : 3));

function makeRegs(t, period = 0.48) {
    const r = new Uint8Array(32);
    const idx = Math.floor(t / period);
    const notes = [1112, 1112, 1670, 1485, 1112, 1253, 1670, 1980];
    const lead = [4455, 5001, 5937, 6678, 7493, 5937, 4455, 3339];
    const f0 = notes[idx & 7], f1 = lead[Math.floor(t / (period / 2)) & 7];
    r[0] = f0 & 255; r[1] = f0 >> 8;
    const pw = 0x400 + Math.floor(0x800 * (0.5 + 0.5 * Math.sin(t * 0.9)));
    r[2] = pw & 255; r[3] = (pw >> 8) & 15; r[4] = (t % period) < period * 0.8 ? 0x41 : 0x40; r[5] = 0x09; r[6] = 0xA3;
    r[7] = f1 & 255; r[8] = f1 >> 8; r[10] = 0x08; r[11] = ((t / (period / 2)) % 1) < 0.7 ? 0x21 : 0x20; r[12] = 0x2A; r[13] = 0x84;
    r[15] = 0x38; r[18] = (t % period) < period * 0.25 ? 0x81 : 0x80; r[20] = 0x69;
    const cut = 200 + Math.floor(1500 * (0.5 + 0.5 * Math.sin(t * 0.7)));
    r[21] = cut & 7; r[22] = (cut >> 3) & 255; r[23] = 0xB7; r[24] = 0x1F;
    return r;
}

function scene(t, over = {}) {
    const period = 0.48;
    const idx = Math.floor(t / period), since = t - idx * period;
    const env = Math.exp(-since * 7.5);
    const s = STRENGTHS[(idx + 1) & 3];
    return {
        energy: 0.5, pulse: env * 0.5, beat: [env, 0, 0, 0, 0, 0, 0, 0], beatImpulse: [env * s],
        beatStrength: s, beatLevel: levelOf(s), beatStarted: since < 0.0199, beatCount: idx + 1,
        smooth: [0.3 + 0.5 * env, 0.45, 0.3], tensionPct: 0.4, isClimaxLocked: false,
        regs: makeRegs(t), system: 'c64', ...over
    };
}

const bufFor = (vw, vh) => ({ w: Math.max(8, Math.floor(200 * (vw / vh))), h: 200 });
const SIZES = [
    ['390x844 portrait', bufFor(390, 844)], ['320x568 portrait-small', bufFor(320, 568)], ['1:3 extreme', bufFor(1000, 3000)],
    ['844x390 mobile-landscape', bufFor(844, 390)], ['1280x720 desktop', bufFor(1280, 720)], ['2560x1080 ultrawide', bufFor(2560, 1080)],
    ['3:1 extreme', bufFor(3000, 1000)], ['1:1', { w: 200, h: 200 }], ['97x131 odd', { w: 97, h: 131 }]
];
const TINY = [[1, 1], [8, 8], [16, 12], [32, 24], [64, 48], [120, 60]];
const STATES = ['starting', 'playing', 'buildup', 'climax', 'afterglow', 'stopping'];

function drive(dse, ctx, w, h, state, secs, { t0 = 0, mk = scene, st0 = 0 } = {}) {
    const n = Math.round(secs * 50);
    for (let i = 0; i < n; i++) {
        const t = t0 + i * 0.02;
        ctx.reset();
        dse.render(ctx, w, h, t, state, st0 + i * 0.02, mk(t, { tensionPct: { starting: .2, playing: .3, buildup: .6, climax: .95, afterglow: .2, stopping: .1 }[state] ?? .3, isClimaxLocked: state === 'climax' }));
    }
    return t0 + n * 0.02;
}

function sequence(dse, ctx, w, h, plan = [['starting', 1.5], ['playing', 2], ['buildup', 2], ['climax', 2], ['afterglow', 2], ['stopping', 1.5]], mk = scene) {
    let t = 0;
    for (const [st, secs] of plan) t = drive(dse, ctx, w, h, st, secs, { t0: t, mk });
    return t;
}

// "bright" = visible weight: luma above the dark substrate colours (black, dark grey, dark blue, brown)
const LUMA = C64_PALETTE.map(([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b);
const bright = (pix, from = 0, to = pix.length) => { let n = 0; for (let i = from; i < to; i++) { const v = pix[i]; if (v !== UNTOUCHED && LUMA[v] > 70) n++; } return n; };
const lit = (pix, from = 0, to = pix.length) => { let n = 0; for (let i = from; i < to; i++) { const v = pix[i]; if (v !== 0 && v !== 11 && v !== UNTOUCHED) n++; } return n; };
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };

// ===========================================================================
test('API: name, render/resize, electron pool 3 x 6', () => {
    const d = new SidSiliconBg();
    assert.equal(d.name, 'SID 6581 Microverse');
    assert.equal(typeof d.render, 'function');
    assert.equal(typeof d.resize, 'function');
    assert.equal(d.electrons.length, 3);
    for (const pool of d.electrons) assert.equal(pool.length, 6);
});

test('Canvas rules: integer / in-bounds / palette-only / no alpha, text, paths or pixel readback (all sizes x states)', () => {
    for (const [name, { w, h }] of SIZES) {
        for (const regs of [true, false]) {
            const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
            sequence(d, ctx, w, h, [['starting', 0.6], ['playing', 0.6], ['buildup', 0.6], ['climax', 0.6], ['afterglow', 0.6], ['stopping', 1.6]], regs ? scene : (t, o) => scene(t, { ...o, regs: null }));
            assert.deepEqual(ctx.list(), [], `${name} regs=${regs}`);
        }
    }
});

test('Canvas rules hold for tiny and degenerate buffers', () => {
    for (const [w, h] of TINY) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
        sequence(d, ctx, w, h, [['starting', 0.5], ['playing', 0.5], ['climax', 0.5], ['afterglow', 0.4], ['stopping', 1.6]]);
        assert.deepEqual(ctx.list(), [], `${w}x${h}`);
    }
});

test('Every output pixel is a Colodore palette entry (bg is fully painted)', () => {
    const { w, h } = bufFor(1280, 720);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    drive(d, ctx, w, h, 'starting', 0.7);
    drive(d, ctx, w, h, 'playing', 0.5, { t0: 0.7 });
    for (const v of ctx.pix) assert.ok(v >= 0 && v <= 15, 'untouched or off-palette pixel in opaque background');
});

test('Determinism: identical inputs -> identical pixels; no Math.random / clock access', () => {
    const { w, h } = bufFor(1280, 720);
    const run = () => { const d = new SidSiliconBg(); const c = new StrictCtx(w, h); sequence(d, c, w, h); return Uint8Array.from(c.pix); };
    const rand = Math.random, now = Date.now, pnow = globalThis.performance && globalThis.performance.now;
    Math.random = () => { throw new Error('Math.random used'); };
    Date.now = () => { throw new Error('Date.now used'); };
    if (pnow) globalThis.performance.now = () => { throw new Error('performance.now used'); };
    try { assert.deepEqual(run(), run()); }
    finally { Math.random = rand; Date.now = now; if (pnow) globalThis.performance.now = pnow; }
});

test('idle draws nothing and never throws', () => {
    const d = new SidSiliconBg(); const ctx = new StrictCtx(120, 80);
    for (let i = 0; i < 5; i++) d.render(ctx, 120, 80, i * 0.02, 'idle', 0, scene(i * 0.02));
    assert.equal(ctx.calls, 0);
});

test('Defensive input: missing / NaN / wrong-typed metrics, short regs, bad time or size never throw', () => {
    const { w, h } = bufFor(1280, 720);
    const bad = [undefined, null, {}, { energy: NaN, pulse: Infinity, tensionPct: 'x', beat: null, beatImpulse: [], smooth: [NaN], regs: [1, 2, 3] },
        { beat: new Float32Array(0), beatImpulse: [NaN], beatStarted: true, beatCount: NaN, beatLevel: 99, beatStrength: -4, smooth: 'abc', regs: new Uint8Array(24) },
        { regs: Array.from({ length: 40 }, (_, i) => i * 7 % 256), beatStarted: true, beatCount: 3 }, { regs: new Array(32).fill(255) }];
    for (const m of bad) for (const st of STATES) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
        assert.doesNotThrow(() => { for (let i = 0; i < 6; i++) { ctx.reset(); d.render(ctx, w, h, i * 0.02, st, i * 0.02, m); } });
        assert.deepEqual(ctx.list(), []);
    }
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    for (const [ww, hh] of [[NaN, 100], [100, NaN], [0, 0], [-5, 10], [Infinity, 100], [100, -Infinity]]) {
        assert.doesNotThrow(() => d.render(ctx, ww, hh, 0, 'playing', 0, scene(0)));
    }
    assert.equal(ctx.calls, 0);
    assert.doesNotThrow(() => d.render(null, w, h, 0, 'playing', 0, scene(0)));
    assert.doesNotThrow(() => d.render(ctx, w, h, 0, 'someFutureState', 0, scene(0)));
    assert.doesNotThrow(() => d.render(ctx, w, h, 0, '__proto__', 0, scene(0)));
});

test('Time: NaN t, repeated t, backwards t and 1e6 s jumps stay finite and rule-conformant', () => {
    const { w, h } = bufFor(1280, 720);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    for (const t of [0, 0.02, 0.02, 0.01, NaN, 1e6, 1e6 + 0.02, 0, 5, 5.04, -3, 12.5]) d.render(ctx, w, h, t, 'climax', 0, scene(Math.abs(Number.isFinite(t) ? t : 0)));
    assert.deepEqual(ctx.list(), []);
    assert.ok(Number.isFinite(d.internalT) && Number.isFinite(d.smoothedSpeed) && Number.isFinite(d.afterglowMix));
});

// ---------------------------------------------------------------------------
// Layer contract: floor horizon
// ---------------------------------------------------------------------------
test('Horizon contract: <= 15 % of bright (luma > 70) pixels below floor horizon in playing / buildup', () => {
    for (const [name, { w, h }] of SIZES.filter(([, s]) => s.h >= 100)) {
        for (const st of ['playing', 'buildup']) {
            const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
            sequence(d, ctx, w, h, [['starting', 1.5], ['playing', 1], ...(st === 'buildup' ? [['buildup', 1]] : [])]);
            const hz = HORIZON(h) * w;
            const up = bright(ctx.pix, 0, hz), dn = bright(ctx.pix, hz);
            assert.ok(dn / (up + dn) <= 0.15, `${name} ${st}: ${(100 * dn / (up + dn)).toFixed(1)} % below horizon`);
        }
    }
});

test('Horizon contract (layout): voices, VCF and OUT stage end above floor horizon', { skip: !INTERNALS }, () => {
    for (const [name, { w, h }] of SIZES.filter(([, s]) => s.h >= 100)) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
        drive(d, ctx, w, h, 'playing', 0.2);
        const L = d.L, hz = HORIZON(h);
        assert.ok(L.modY[2] + L.modH <= hz, `${name}: voice 3 bottom ${L.modY[2] + L.modH} > ${hz}`);
        assert.ok(L.vcfY + L.vcfH <= hz, `${name}: VCF bottom ${L.vcfY + L.vcfH} > ${hz}`);
        if (L.outW > 0) assert.ok(L.outY + L.outH <= hz, `${name}: OUT bottom`);
        assert.equal(L.horizon, hz);
    }
});

// ---------------------------------------------------------------------------
// Responsive behaviour
// ---------------------------------------------------------------------------
test('Layout switches portrait <-> landscape by aspect, widescreen keeps modules capped', { skip: !INTERNALS }, () => {
    const probe = (w, h) => { const d = new SidSiliconBg(); drive(d, new StrictCtx(w, h), w, h, 'playing', 0.1); return d.L; };
    assert.equal(probe(92, 200).portrait, true);
    assert.equal(probe(66, 200).portrait, true);
    assert.equal(probe(355, 200).portrait, false);
    const wide = probe(600, 200), hd = probe(355, 200);
    assert.ok(wide.modW <= Math.floor(wide.horizon * 1.5), 'modules must not stretch with width');
    assert.ok(wide.vcfX - (wide.modX + wide.modW) > hd.vcfX - (hd.modX + hd.modW), 'extra width becomes bus length');
    assert.ok(probe(355, 200).outW > 0 && probe(92, 200).outW === 0, 'OUT stage only where there is room');
});

test('Rotation: same instance keeps simulation objects alive and stays rule-conformant', () => {
    const d = new SidSiliconBg();
    const P = bufFor(390, 844), Ls = bufFor(844, 390);
    let ctx = new StrictCtx(Ls.w, Ls.h);
    let t = drive(d, ctx, Ls.w, Ls.h, 'climax', 2.0);
    const electrons = d.electrons, internalT = d.internalT, active = d.electrons.flat().filter(e => e.active).length;
    const lfsr = Uint32Array.from(d.lfsr);
    ctx = new StrictCtx(P.w, P.h);
    t = drive(d, ctx, P.w, P.h, 'climax', 0.04, { t0: t });
    assert.equal(d.electrons, electrons, 'electron pool must not be re-created');
    assert.ok(d.internalT >= internalT, 'time continues');
    assert.ok(d.electrons.flat().filter(e => e.active).length >= Math.max(0, active - 2), 'electrons survive rotation');
    assert.equal(lfsr.length, d.lfsr.length);
    t = drive(d, ctx, P.w, P.h, 'afterglow', 1.0, { t0: t });
    ctx = new StrictCtx(Ls.w, Ls.h);
    drive(d, ctx, Ls.w, Ls.h, 'afterglow', 1.0, { t0: t });
    assert.deepEqual(ctx.list(), []);
});

test('Layout is a pure function of size (history-free)', { skip: !INTERNALS }, () => {
    const a = new SidSiliconBg(); const b = new SidSiliconBg();
    const s1 = bufFor(390, 844), s2 = bufFor(1280, 720);
    drive(a, new StrictCtx(s1.w, s1.h), s1.w, s1.h, 'playing', 0.2);
    drive(a, new StrictCtx(s2.w, s2.h), s2.w, s2.h, 'playing', 0.2, { t0: 0.2 });
    drive(b, new StrictCtx(s2.w, s2.h), s2.w, s2.h, 'playing', 0.2);
    for (const k of ['modX', 'modW', 'modH', 'vcfX', 'vcfY', 'vcfW', 'vcfH', 'outX', 'outW', 'busX0', 'portrait']) assert.equal(a.L[k], b.L[k], k);
});

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------
test('stopping fades for exactly TRANSITION_TIME (1.5 s): not black early, fully black afterwards', () => {
    const { w, h } = bufFor(1280, 720);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    let t = sequence(d, ctx, w, h, [['starting', 1.5], ['playing', 2]]);
    const frames = [];
    for (let i = 0; i < 80; i++) { ctx.reset(); d.render(ctx, w, h, t, 'stopping', i * 0.02, scene(t, { tensionPct: 0.1 })); frames.push(lit(ctx.pix) + (ctx.pix.some(v => v === 11) ? 1 : 0)); t += 0.02; }
    assert.ok(frames[69] > 0, 'must still show content at 1.38 s (was black from 1.14 s in the old timing)');
    for (let i = 76; i < 80; i++) assert.equal(frames[i], 0, `frame ${i} (stateAge ${(i * 0.02).toFixed(2)}) must be fully black`);
});

test('starting builds up monotonically and is complete after 1.5 s', () => {
    const { w, h } = bufFor(1280, 720);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    let prev = -1, t = 0; const counts = [];
    for (let i = 0; i < 80; i++) { ctx.reset(); d.render(ctx, w, h, t, 'starting', i * 0.02, scene(t, { tensionPct: 0.2 })); counts.push(lit(ctx.pix)); t += 0.02; }
    for (let i = 5; i < 60; i += 5) assert.ok(counts[i] >= counts[i - 5] * 0.85, 'build-up must not collapse');
    assert.ok(counts[10] < counts[74] * 0.6, 'early frames are visibly less revealed');
    assert.ok(counts[78] >= counts[74] * 0.9, 'fully revealed at the end');
    prev = counts[78]; assert.ok(prev > 1000);
});

// ---------------------------------------------------------------------------
// Music: tension, beat level, beat events
// ---------------------------------------------------------------------------
function frameAfter(state, strength, offset, { withBeat = true, tension } = {}) {
    const { w, h } = bufFor(1280, 720);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    const regs = makeRegs(1);
    const ten = tension ?? { playing: 0.3, buildup: 0.6, climax: 0.95 }[state];
    for (let i = 0; i < 60 + offset + 1; i++) {
        const k = i - 60; const env = k >= 0 ? Math.exp(-k * 0.02 * 7.5) : 0;
        const m = { energy: 0.45, pulse: 0, beat: [withBeat && k >= 0 ? env : 0], beatImpulse: [withBeat && k >= 0 ? env * strength : 0],
            beatStrength: strength, beatLevel: levelOf(strength), beatStarted: withBeat && k === 0, beatCount: 8,
            smooth: [0.5, 0.45, 0.4], tensionPct: ten, isClimaxLocked: state === 'climax', regs, system: 'c64' };
        ctx.reset(); d.render(ctx, w, h, i * 0.02, state, i * 0.02, m);
    }
    return Uint8Array.from(ctx.pix);
}

test('Beat grades soft / medium / hard are pairwise visibly different in every macro state', () => {
    for (const st of ['playing', 'buildup', 'climax']) {
        for (const off of [1, 3]) {
            const S = frameAfter(st, 0.2, off), M = frameAfter(st, 0.5, off), H = frameAfter(st, 0.9, off);
            assert.ok(diff(S, M) > 100, `${st} +${off}: soft<->medium only ${diff(S, M)} px`);
            assert.ok(diff(M, H) > 100, `${st} +${off}: medium<->hard only ${diff(M, H)} px`);
        }
    }
});

test('beatStarted fires graded electron bursts 1 / 2 / 3 and is deduplicated by beatCount', () => {
    const fire = (level, strength, count, extra = {}) => {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200);
        d.render(ctx, 355, 200, 0, 'playing', 0, scene(0, { beatStarted: true, beatLevel: level, beatStrength: strength, beatCount: count, regs: null, smooth: [0.5, 0.5, 0.5], ...extra }));
        return d;
    };
    const n = (d) => d.electrons.flat().filter(e => e.active).length;
    assert.equal(n(fire(1, 0.2, 5)), 1);
    assert.equal(n(fire(2, 0.5, 5)), 2);
    assert.equal(n(fire(3, 0.9, 5)), 3);
    assert.equal(n(fire(3, 0.9, 0)), 3, 'a first beat numbered 0 must not be swallowed');
    const d = fire(1, 0.2, 5); const ctx = new StrictCtx(355, 200);
    d.render(ctx, 355, 200, 0.02, 'playing', 0.02, scene(0.02, { beatStarted: true, beatLevel: 3, beatStrength: 0.9, beatCount: 5, regs: null }));
    assert.equal(n(d), 1, 'same beatCount must not retrigger');
    d.render(ctx, 355, 200, 0.04, 'playing', 0.04, scene(0.04, { beatStarted: true, beatLevel: 3, beatStrength: 0.9, beatCount: 6, regs: null }));
    assert.equal(n(d), 4, 'new beatCount adds a hard burst');
    const m = new SidSiliconBg(); const c2 = new StrictCtx(355, 200);
    for (let i = 0; i < 3; i++) m.render(c2, 355, 200, i * 0.02, 'playing', 0, scene(0, { beatStarted: true, beatLevel: 1, beatStrength: 0.2, beatCount: undefined, regs: null }));
    assert.equal(n(m), 3, 'without beatCount every beatStarted counts');
});

test('Without beatStarted the continuous beatImpulse reacts but spawns no burst', () => {
    const { w, h } = bufFor(1280, 720);
    const a = frameAfter('playing', 0.9, 2), b = frameAfter('playing', 0.9, 2, { withBeat: false });
    assert.ok(diff(a, b) > 200);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    d.render(ctx, w, h, 0, 'playing', 0, scene(0, { beatStarted: false, beatImpulse: [1], beat: [1], regs: null }));
    assert.equal(d.electrons.flat().filter(e => e.active).length, 0);
});

test('4-beat switching only while allowed (not in afterglow / stopping)', { skip: !INTERNALS }, () => {
    const probe = (state) => {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200);
        const before = [d.busAccentPhase, d.copperFamily];
        d.render(ctx, 355, 200, 0, state, 0, scene(0, { beatStarted: true, beatCount: 8, regs: null }));
        return [before, [d.busAccentPhase, d.copperFamily]];
    };
    const [b1, a1] = probe('playing'); assert.notDeepEqual(b1, a1);
    for (const st of ['afterglow', 'stopping']) { const [b, a] = probe(st); assert.deepEqual(b, a, st); }
});

test('Macro states are structurally distinct: playing < buildup < climax in visible detail, afterglow cooler', () => {
    const { w, h } = bufFor(1280, 720); const counts = {}; const cols = {};
    for (const st of ['playing', 'buildup', 'climax', 'afterglow']) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
        drive(d, ctx, w, h, st, 3.0);
        counts[st] = lit(ctx.pix); cols[st] = new Set(ctx.pix).size;
    }
    assert.ok(counts.buildup > counts.playing * 1.08, JSON.stringify(counts));
    assert.ok(counts.climax > counts.buildup * 1.08, JSON.stringify(counts));
    assert.ok(counts.afterglow < counts.playing * 0.6, JSON.stringify(counts));
    assert.ok(cols.afterglow <= 6, 'afterglow uses a cooled blue/grey palette: ' + cols.afterglow);
});

test('Tension modulates activity inside a state (more tension never reduces visible detail)', () => {
    const { w, h } = bufFor(1280, 720); const res = [];
    for (const ten of [0.05, 0.5, 0.95]) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
        for (let i = 0; i < 150; i++) { const t = i * 0.02; ctx.reset(); d.render(ctx, w, h, t, 'playing', t, scene(t, { tensionPct: ten })); }
        res.push(lit(ctx.pix));
    }
    assert.ok(res[1] >= res[0] * 0.97 && res[2] >= res[1] * 0.97 && res[2] > res[0], JSON.stringify(res));
});

test('Afterglow continues the last formation (no re-seed) and cools in discrete palette stages', { skip: !INTERNALS }, () => {
    const { w, h } = bufFor(1280, 720);
    const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
    let t = drive(d, ctx, w, h, 'climax', 3.0);
    const before = { it: d.internalT, pool: d.electrons, ph: Float32Array.from(d.phase), act: d.electrons.flat().filter(e => e.active).map(e => e.pos) };
    ctx.reset(); d.render(ctx, w, h, t, 'afterglow', 0, scene(t, { tensionPct: 0.2 }));
    assert.equal(d.electrons, before.pool);
    assert.ok(d.internalT > before.it);
    for (let v = 0; v < 3; v++) assert.ok(Math.abs(d.phase[v] - before.ph[v]) < 0.2 || Math.abs(Math.abs(d.phase[v] - before.ph[v]) - 1) < 0.2, 'phase jump');
    const stages = new Set(); let last = -1;
    for (let i = 0; i < 200; i++) { t += 0.02; ctx.reset(); d.render(ctx, w, h, t, 'afterglow', i * 0.02, scene(t, { tensionPct: 0.2 })); stages.add(d.stage); assert.ok(d.stage >= last); last = d.stage; }
    assert.deepEqual([...stages], [0, 1, 2, 3].filter(s => stages.has(s)));
    assert.equal(d.stage, 3);
});

// ---------------------------------------------------------------------------
// SID model
// ---------------------------------------------------------------------------
test('Oscilloscope phase never aliases: <= 0.15 cycle per 50 Hz frame for any frequency register', () => {
    for (const freq of [0, 300, 1112, 4455, 7493, 17800, 40000, 65535]) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200);
        const regs = new Uint8Array(32); regs[0] = freq & 255; regs[1] = freq >> 8; regs[4] = 0x21; regs[5] = 0x09; regs[6] = 0xA3; regs[24] = 0x1F;
        let prev = null, worst = 0;
        for (let i = 0; i < 30; i++) {
            ctx.reset(); d.render(ctx, 355, 200, i * 0.02, 'playing', i * 0.02, scene(i * 0.02, { regs }));
            const p = d.phase[0]; if (prev !== null) { let dl = (p - prev + 1) % 1; worst = Math.max(worst, dl); } prev = p;
        }
        assert.ok(worst <= 0.15, `freq ${freq}: ${worst.toFixed(2)} cycles/frame`);
    }
});

test('Noise uses the 23-bit hardware LFSR: stays valid, looks random, TEST bit resets it', { skip: !INTERNALS }, () => {
    const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200);
    const regs = new Uint8Array(32); regs[4] = 0x81; regs[1] = 0x20; regs[5] = 0x09; regs[6] = 0xA3; regs[24] = 0x1F;
    for (let i = 0; i < 2000; i++) { ctx.reset(); d.render(ctx, 355, 200, i * 0.02, 'playing', i * 0.02, scene(i * 0.02, { regs })); assert.ok(d.lfsr[0] > 0 && d.lfsr[0] <= 0x7FFFFF); }
    const buf = d.noiseBuf[0]; const cols = Math.min(buf.length, d.L.noiseCols);
    const deltas = new Set(); let mean = 0;
    for (let i = 0; i < cols; i++) mean += buf[i] / cols;
    for (let i = 1; i < cols; i++) deltas.add(buf[i] - buf[i - 1]);
    assert.ok(deltas.size >= 12, 'successive noise samples must not form a staircase: ' + deltas.size);
    assert.ok(mean > 70 && mean < 190, 'noise mean ' + mean.toFixed(0));
    regs[4] = 0x89; ctx.reset(); d.render(ctx, 355, 200, 41, 'playing', 41, scene(41, { regs }));
    assert.equal(d.lfsr[0], 0x7FFFF8);
});

test('ADSR follows the real SID envelope timing and stays inside [0, 1]', { skip: !INTERNALS }, () => {
    const run = (ad, sr, gateFrames, total) => {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200); const out = []; const regs = new Uint8Array(32);
        regs[5] = ad; regs[6] = sr; regs[24] = 0x1F;
        for (let i = 0; i < total; i++) {
            regs[4] = i < gateFrames ? 0x21 : 0x20; regs[1] = 0x11;
            ctx.reset(); d.render(ctx, 355, 200, i * 0.02, 'playing', i * 0.02, scene(i * 0.02, { regs, beatStarted: false }));
            out.push([d.envLvl[0], d.envPh[0]]);
            assert.ok(d.envLvl[0] >= 0 && d.envLvl[0] <= 1);
        }
        return out;
    };
    const fast = run(0x00, 0xA0, 100, 100);                        // A=2 ms, S=10
    assert.ok(fast[3][0] > 0.5, 'instant attack');
    assert.ok(Math.abs(fast[99][0] - 10 / 15) < 0.05 && fast[99][1] === 3, 'decays to sustain 10/15');
    const slow = run(0xF0, 0xF0, 100, 100);                        // A=8 s
    assert.ok(slow[49][0] < 0.2 && slow[49][1] === 1, 'attack 8 s is still rising after 1 s');
    const rel = run(0x00, 0xF4, 25, 100);                          // gate off after 0.5 s, R=24 ms*... fast release
    assert.equal(rel[99][1], 0, 'back to idle after release');
    const extreme = run(0xFF, 0xFF, 50, 100);                      // maximum nibbles must not blow up
    assert.ok(extreme.every(([e]) => Number.isFinite(e)));
});

test('VCF spectrum responds to cutoff, mode and resonance like a 2-pole filter', { skip: !INTERNALS }, () => {
    const peakIdx = (cutoff, mode, res) => {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200); const regs = new Uint8Array(32);
        regs[21] = cutoff & 7; regs[22] = cutoff >> 3; regs[23] = (res << 4) | 7; regs[24] = (mode << 4) | 15;
        for (let i = 0; i < 40; i++) { ctx.reset(); d.render(ctx, 355, 200, i * 0.02, 'playing', i * 0.02, scene(i * 0.02, { regs })); }
        const n = d.L.specN; let bi = 0, bv = -1, sum = 0;
        for (let i = 0; i < n; i++) { sum += d.barResp[i]; if (d.barResp[i] > bv) { bv = d.barResp[i]; bi = i; } }
        return { bi, bv, n, lo: d.barResp[1], hi: d.barResp[n - 2] };
    };
    const lo = peakIdx(300, 1, 10), hi = peakIdx(1800, 1, 10);
    assert.ok(hi.bi > lo.bi + 8, `cutoff moves the peak (${lo.bi} -> ${hi.bi})`);
    assert.ok(peakIdx(900, 1, 14).bv >= peakIdx(900, 1, 0).bv, 'resonance never lowers the peak');
    const lpf = peakIdx(900, 1, 4), hpf = peakIdx(900, 4, 4);
    assert.ok(lpf.lo > lpf.hi, 'low-pass passes lows'); assert.ok(hpf.hi > hpf.lo, 'high-pass passes highs');
    const bp = peakIdx(900, 2, 6); assert.ok(bp.lo < bp.bv && bp.hi < bp.bv, 'band-pass peaks in the middle');
});

// ---------------------------------------------------------------------------
// Budgets and invariants
// ---------------------------------------------------------------------------
test('Draw-call budget: <= 1900 fillRect per frame on every size', () => {
    for (const [name, { w, h }] of SIZES) {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h); let worst = 0;
        let t = 0;
        for (const [st, secs] of [['starting', 1.5], ['playing', 2], ['buildup', 2], ['climax', 3], ['afterglow', 1]]) {
            for (let i = 0; i < secs * 50; i++) { ctx.reset(); d.render(ctx, w, h, t, st, i * 0.02, scene(t, { tensionPct: st === 'climax' ? 0.95 : 0.4, isClimaxLocked: st === 'climax' })); worst = Math.max(worst, ctx.calls); t += 0.02; }
        }
        assert.ok(worst <= 1900, `${name}: ${worst} fillRect in one frame`);
    }
});

test('Soak: 60 s with beat spam and resizes keeps pools bounded and all numbers finite', () => {
    const d = new SidSiliconBg(); let t = 0; const sizes = [bufFor(1280, 720), bufFor(390, 844), bufFor(2560, 1080), bufFor(844, 390), { w: 33, h: 21 }];
    const plan = ['starting', 'playing', 'buildup', 'climax', 'afterglow', 'playing'];
    for (let f = 0; f < 3000; f++) {
        const { w, h } = sizes[Math.floor(f / 150) % sizes.length]; const ctx = f % 150 === 0 ? new StrictCtx(w, h) : d._ctx || new StrictCtx(w, h);
        d._ctx = ctx; ctx.reset();
        const st = plan[Math.floor(f / 500) % plan.length];
        d.render(ctx, w, h, t, st, (f % 500) * 0.02, scene(t, { beatStarted: true, beatCount: f, beatLevel: 1 + (f % 3), beatStrength: [0.2, 0.5, 0.9][f % 3], tensionPct: (f % 97) / 97 }));
        assert.deepEqual(ctx.list(), [], `frame ${f}`);
        t += 0.02;
    }
    assert.equal(d.electrons.length, 3);
    for (const pool of d.electrons) { assert.equal(pool.length, 6); for (const e of pool) { assert.ok(Number.isFinite(e.pos) && e.pos >= 0 && e.pos <= 1); assert.ok(Number.isFinite(e.speed)); } }
    for (const [k, v] of Object.entries(d)) {
        if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
        else if (ArrayBuffer.isView(v)) for (let i = 0; i < v.length; i++) assert.ok(Number.isFinite(v[i]), `${k}[${i}]`);
    }
});

// ---------------------------------------------------------------------------
// Additions: onset frames, hysteresis, event-latched switches, coverage, isolation
// ---------------------------------------------------------------------------
test('Onset frame (no warm-up): soft / medium / hard already differ on the very first frame', () => {
    const { w, h } = bufFor(1280, 720);
    const first = (state, strength) => {
        const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
        d.render(ctx, w, h, 1, state, 0.5, {
            energy: 0.45, pulse: 0, beat: [strength], beatImpulse: [strength], beatStrength: strength, beatLevel: levelOf(strength),
            beatStarted: true, beatCount: 8, smooth: [0.5, 0.45, 0.4], tensionPct: { playing: 0.3, buildup: 0.6, climax: 0.95 }[state],
            isClimaxLocked: state === 'climax', regs: makeRegs(1), system: 'c64'
        });
        return Uint8Array.from(ctx.pix);
    };
    for (const st of ['playing', 'buildup', 'climax']) {
        const S = first(st, 0.2), M = first(st, 0.5), H = first(st, 0.9);
        assert.ok(diff(S, M) > 60, `${st}: soft<->medium only ${diff(S, M)} px on the onset frame`);
        assert.ok(diff(M, H) > 60, `${st}: medium<->hard only ${diff(M, H)} px on the onset frame`);
    }
});

test('Tension-gated layers use hysteresis: jitter around a threshold toggles nothing', { skip: !INTERNALS }, () => {
    const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200);
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
        const t = i * 0.02, ten = 0.54 + 0.03 * Math.sin(i * 1.9);   // +-0.03 around the old hard 0.55 threshold
        ctx.reset(); d.render(ctx, 355, 200, t, 'playing', t, scene(t, { tensionPct: ten, regs: null }));
        seen.add(d.fx.dash + ':' + d.fx.ghost);
    }
    assert.equal(seen.size, 1, 'dash/ghost chattered: ' + [...seen]);
    // a real rise and fall still switches the layers on and off
    let t = 6; const at = (ten) => { for (let i = 0; i < 20; i++) { t += 0.02; ctx.reset(); d.render(ctx, 355, 200, t, 'playing', t, scene(t, { tensionPct: ten, regs: null })); } return d.fx.dash + d.fx.ghost; };
    assert.equal(at(0.95), 2);
    assert.equal(at(0.74), 2, 'ghost stays on inside its hysteresis band (0.70..0.78)');
    assert.equal(at(0.64), 1, 'ghost off below its band, dash still on inside its own (0.50..0.58)');
    assert.equal(at(0.10), 0);
});

test('Discrete fallback waveform switches are latched by beatStarted, not by the continuous impulse', { skip: !INTERNALS }, () => {
    const d = new SidSiliconBg(); const ctx = new StrictCtx(355, 200);
    const mk = (t, over) => scene(t, { regs: null, smooth: [0.5, 0.5, 0.5], tensionPct: 0.95, isClimaxLocked: true, beatStarted: false, ...over });
    for (let i = 0; i < 10; i++) { const t = i * 0.02; ctx.reset(); d.render(ctx, 355, 200, t, 'climax', t, mk(t, { beatImpulse: [1], beat: [1] })); }
    assert.equal(d.ctrl[2] & 0x80, 0, 'a high continuous impulse alone must not switch the waveform');
    ctx.reset(); d.render(ctx, 355, 200, 0.2, 'climax', 0.2, mk(0.2, { beatStarted: true, beatCount: 8, beatLevel: 3, beatStrength: 0.9 }));
    assert.equal(d.ctrl[2] & 0x80, 0x80, 'a hard beatStarted latches the noise burst');
    for (let i = 1; i <= 15; i++) { const t = 0.2 + i * 0.02; ctx.reset(); d.render(ctx, 355, 200, t, 'climax', t, mk(t, { beatImpulse: [0.5], beat: [0.5] })); }
    assert.equal(d.ctrl[2] & 0x80, 0, 'the burst expires by time, not by frame count');
});

test('Coverage grid: every cell of a 4x4 grid carries content in all viewports (no empty sides or clusters)', () => {
    for (const [name, { w, h }] of SIZES.filter(([, s]) => s.h >= 150)) {
        for (const st of ['playing', 'climax']) {
            const d = new SidSiliconBg(); const ctx = new StrictCtx(w, h);
            sequence(d, ctx, w, h, [['starting', 1.5], ['playing', 2], ...(st === 'climax' ? [['buildup', 1], ['climax', 2]] : [])]);
            for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
                const x0 = Math.floor(c * w / 4), x1 = Math.floor((c + 1) * w / 4), y0 = Math.floor(r * h / 4), y1 = Math.floor((r + 1) * h / 4);
                let n = 0, tot = 0;
                for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { tot++; const v = ctx.pix[y * w + x]; if (v !== 0 && v !== 11) n++; }
                assert.ok(n / tot >= 0.006, `${name} ${st}: cell (${c},${r}) only ${(100 * n / tot).toFixed(2)} % lit`);
            }
        }
    }
});

test('Instances share no mutable state: interleaved rendering equals isolated rendering', () => {
    const { w, h } = bufFor(1280, 720);
    const A = { tensionPct: 0.3 }, B = { tensionPct: 0.9, regs: null };
    const solo = (variant) => { const d = new SidSiliconBg(); const c = new StrictCtx(w, h); for (let i = 0; i < 150; i++) { const t = i * 0.02; c.reset(); d.render(c, w, h, t, 'buildup', t, scene(t, variant)); } return Uint8Array.from(c.pix); };
    const soloA = solo(A), soloB = solo(B);
    const da = new SidSiliconBg(), db = new SidSiliconBg(); const ca = new StrictCtx(w, h), cb = new StrictCtx(w, h);
    for (let i = 0; i < 150; i++) { const t = i * 0.02; ca.reset(); cb.reset(); da.render(ca, w, h, t, 'buildup', t, scene(t, A)); db.render(cb, w, h, t, 'buildup', t, scene(t, B)); }
    assert.deepEqual(Uint8Array.from(ca.pix), soloA);
    assert.deepEqual(Uint8Array.from(cb.pix), soloB);
});
