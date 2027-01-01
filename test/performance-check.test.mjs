// Leistungstest: Auswertung, Urteil und Stoppuhr im Audio-Thread.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { describePicture, formatReport, rateResult, summarizeAudio, summarizeFrames, summarizeVerdict } from '../js/audio/performance-check.js';
import { SPEED_TEST_STEPS } from '../js/app/speed-test-steps.js';
import { workletRegistry } from '../js/worklets/registry.js';

const window = (busy, lead = 100, worst = 1) => ({ audio: 1000, busy, lead, worst });

test('load is computing time per audio time, and the peak names the worst second', () => {
    const result = summarizeAudio([window(200), window(400, 100, 7), window(300)], null, null);
    assert.equal(result.load, 30);
    assert.equal(result.peakLoad, 40);
    assert.equal(result.worstBlockMs, 7);
    assert.equal(result.lostMs, 0);
    assert.equal(result.gaps, null);
});

test("the browser's own counter beats the clock: Chrome drops late buffers without falling behind", () => {
    const steady = [window(800), window(800), window(800)];
    const result = summarizeAudio(steady, { underrunDuration: 1.5, underrunEvents: 20 }, { underrunDuration: 1.71, underrunEvents: 29 });
    assert.equal(result.lostMs, 210);
    assert.equal(result.gaps, 9);
    assert.equal(rateResult(result), 'dropouts');
});

test('without that counter only lasting delay counts as lost audio', () => {
    const recovered = [window(500, 100), window(500, 160), window(500, 101), window(500, 100)];
    assert.equal(summarizeAudio(recovered, null, null).lostMs, 0);
    const lasting = [window(1200, 100), window(1200, 160), window(1200, 158), window(1200, 220)];
    assert.equal(summarizeAudio(lasting, null, null).lostMs, 120);
});

test('frame rate and long frames', () => {
    const smooth = Array.from({ length: 61 }, (_, i) => i * 1000 / 60);
    assert.deepEqual(summarizeFrames(smooth, [9, 5, 7]), { fps: 60, longFrames: 0, frameWorkMs: 7 });
    assert.deepEqual(summarizeFrames([0, 20, 100]), { fps: 20, longFrames: 1, frameWorkMs: null });
    assert.deepEqual(summarizeFrames([5]), { fps: 0, longFrames: 0, frameWorkMs: null });
});

test('a stuttering picture is reported even when the sound is fine', () => {
    assert.equal(describePicture([{ fps: 60 }, { fps: 60 }]), 'PICTURE: 60 FPS');
    assert.equal(describePicture([{ fps: 60 }, { fps: 30 }]), 'PICTURE: 30 TO 60 FPS');
    assert.match(describePicture([{ fps: 37 }, { fps: 7 }]), /7 TO 37 FPS\. THE DEMO EFFECTS STUTTER/);
});

test('the verdict names the cores that need attention, the worst kind first', () => {
    const ok = { name: 'A', load: 30, lostMs: 0 };
    const tight = { name: 'B', load: 75, lostMs: 0 };
    const broken = { name: 'C', load: 60, lostMs: 23 };
    assert.equal(summarizeVerdict([ok]).rating, 'ok');
    assert.deepEqual(summarizeVerdict([ok, tight]), { rating: 'tight', text: 'NO DROPOUTS, BUT CLOSE TO THE LIMIT: B' });
    assert.deepEqual(summarizeVerdict([ok, tight, broken]), { rating: 'dropouts', text: 'DROPOUTS WITH: C' });
});

test('the report leaves out what the browser does not tell and says how dropouts were found', () => {
    const result = { core: 'sid-exact', load: 27, peakLoad: 31, worstBlockMs: 2, lostMs: 0, gaps: 0, fps: 60, longFrames: 0 };
    const report = formatReport({
        version: '9.9.9', date: 'heute', device: { browser: 'Test', model: '', 'processor cores': null }, results: [result],
        isCounted: false, error: ''
    });
    assert.match(report, /v9\.9\.9/);
    assert.match(report, /sid-exact: load 27 %, peak 31 %/);
    assert.match(report, /estimated/);
    assert.doesNotMatch(report, /model|processor cores|stopped/);
});

test('every step names an existing core and a tune that ships with the app', () => {
    for (const { system, core, track } of SPEED_TEST_STEPS) {
        assert.ok(workletRegistry[system].some(({ id }) => id === core), core);
        assert.ok(existsSync(new URL(`../tracks/${system}/${track}`, import.meta.url)), track);
    }
    const isDemanding = ({ cpu }) => cpu > 1;
    for (const [system, cores] of Object.entries(workletRegistry)) {
        for (const { id } of cores.filter(isDemanding)) {
            assert.ok(SPEED_TEST_STEPS.some((step) => step.system === system && step.core === id), `${id} fehlt im Leistungstest`);
        }
    }
});

test('the dialog names the number of cores it plays', () => {
    const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(page, new RegExp(`THE TEST PLAYS ${SPEED_TEST_STEPS.length} CORES`));
});

test('the probe measures cores without changing them and stays idle until asked', async () => {
    const registered = new Map();
    const ports = [];
    Object.assign(globalThis, {
        sampleRate: 48000, currentFrame: 0, currentTime: 0,
        registerProcessor: (name, type) => registered.set(name, type),
        AudioWorkletProcessor: class {
            constructor() {
                this.port = { onmessage: null, postMessage: (message) => ports.push(message) };
            }
        }
    });
    await import('../js/worklets/lib/performance-probe.js');
    let calls = 0;
    globalThis.registerProcessor('core', class extends globalThis.AudioWorkletProcessor {
        process(inputs, outputs) {
            calls++;
            outputs[0][0][0] = 0.25;
            const end = performance.now() + 0.05;
            while (performance.now() < end);
            return true;
        }
    });
    const core = new (registered.get('core'))();
    const outputs = [[new Float32Array(128)]];
    const run = (blocks, nodes) => {
        for (let i = 0; i < blocks; i++) {
            for (const node of nodes) node.process([], outputs, {});
            globalThis.currentFrame += 128;
            globalThis.currentTime = globalThis.currentFrame / 48000;
        }
    };

    run(400, [core]);
    assert.equal(ports.length, 0, 'ohne Test keine Meldungen');
    assert.equal(outputs[0][0][0], 0.25);

    const probe = new (registered.get('performance-probe'))();
    run(800, [core, probe]);
    assert.equal(ports.length, 2, 'eine Meldung je Sekunde Ton');
    assert.equal(ports[1].audio, 1000);
    assert.ok(ports[1].busy > 375 * 0.05 && ports[1].busy < 375, `busy ${ports[1].busy}`);
    assert.ok(Number.isFinite(ports[1].lead) && ports[1].worst >= 0.05);

    probe.port.onmessage({ data: { type: 'STOP_TRACK' } });
    assert.equal(probe.process([], outputs, {}), false);
    run(800, [core]);
    assert.equal(ports.length, 2);
    assert.equal(calls, 400 + 800 + 800);
});
