import test from 'node:test';
import assert from 'node:assert/strict';

import { CHIP_DETAIL_OFFSET, YM_DETAIL, YM_EFFECT_KIND, YM_SCOPE_POINTS } from '../js/audio/chip-details.js';
import { readVisualSnapshotAudioFrame } from '../js/audio/playback-timing.js';
import { BaseChip } from '../js/ui/silicon/base-chip.js';
import { Ym2149 } from '../js/ui/silicon/ym-2149.js';
import { YMVisualizer } from '../js/worklets/lib/ym-visualizer.js';
import { YmWriteMeter } from '../js/worklets/lib/ym-write-meter.js';
import { chipDetails, mountChip } from './helpers/fake-chip-dom.mjs';

globalThis.sampleRate = 48000;
globalThis.currentFrame = 0;

const BLOCKS_PER_VIEW = 4;
const SAMPLES_PER_VIEW = 512;

function createVisualizer() {
    const sent = [];
    const visualizer = new YMVisualizer({ postMessage: view => sent.push(view.slice()) });
    return { visualizer, sent, details: () => sent.at(-1).subarray(CHIP_DETAIL_OFFSET) };
}

function sendView(visualizer, { isPlaying = true, position = 0, value = 0, regs = new Uint8Array(16), levels = [0, 0, 0], rest = [] } = {}) {
    for (let block = 0; block < BLOCKS_PER_VIEW; block++) {
        visualizer.update(new Float32Array(128), null, isPlaying, position, value, regs, ...levels, ...rest);
    }
}

test('YM visualizer streams silent register state and envelope/noise telemetry', () => {
    const { visualizer, sent } = createVisualizer();
    const regs = Uint8Array.from({ length: 16 }, (_, index) => index);
    sendView(visualizer, { position: 12, regs, levels: [0.2, 0.4, 0.6], rest: [-1, 0.75] });

    assert.equal(sent.length, 1);
    assert.deepEqual(Array.from(sent[0].slice(0, 3)), [2, 1, 12]);
    assert.deepEqual(Array.from(sent[0].slice(4, 20)), Array.from(regs));
    assert.deepEqual(Array.from(sent[0].slice(34, 37), value => value.toFixed(1)), ['0.2', '0.4', '0.6']);
    assert.equal(sent[0][38], 0);
    assert.equal(sent[0][39], 191);

    sendView(visualizer, { isPlaying: false, position: 12, regs });
    sendView(visualizer, { isPlaying: false, position: 12, regs });
    assert.equal(sent.length, 2, 'one last view after the music stops');
    assert.equal(sent[1][1], 0);
});

test('YM visualizer stamps the end of the current audio render quantum', () => {
    globalThis.currentFrame = 16777216 + 384;
    try {
        const { visualizer, sent } = createVisualizer();
        sendView(visualizer, { position: 7 });
        assert.equal(readVisualSnapshotAudioFrame(sent[0]), 16777216 + 512);
        assert.equal(sent[0][2], 7, 'song position and audio sample time must remain independent');
    } finally {
        globalThis.currentFrame = 0;
    }
});

test('YM visualizer clamps envelope state and still reports current noise bit', () => {
    const { visualizer, sent } = createVisualizer();
    sendView(visualizer, { rest: [1, 2] });
    assert.equal(sent[0][38], 1);
    assert.equal(sent[0][39], 255);
});

test('a held square wave keeps its level in every view, whatever its phase', () => {
    const { visualizer, sent } = createVisualizer();
    const halfPeriod = 109; // 220 Hz bei 48 kHz
    let sample = 0;
    for (let view = 0; view < 20; view++) {
        for (let i = 0; i < SAMPLES_PER_VIEW; i++) {
            const isHigh = Math.floor(sample++ / halfPeriod) % 2 === 0;
            visualizer.trace(isHigh ? 0.5 : 0, 0, 0, isHigh ? 0.25 : 0);
        }
        sendView(visualizer);
    }
    const levels = sent.map(view => view[CHIP_DETAIL_OFFSET + YM_DETAIL.LEVEL]);
    assert.deepEqual([...new Set(levels)], [0.5]);
    assert.equal(sent.at(-1)[CHIP_DETAIL_OFFSET + YM_DETAIL.NODE_LEVEL], 0.25);

    const scopes = sent.slice(5).map(view => view.subarray(
        CHIP_DETAIL_OFFSET + YM_DETAIL.SCOPE, CHIP_DETAIL_OFFSET + YM_DETAIL.SCOPE + YM_SCOPE_POINTS));
    for (const scope of scopes) {
        assert.equal(scope[0], 0.5, 'the picture starts on a rising edge');
        const highPoints = scope.findIndex(value => value === 0);
        assert.ok(Math.abs(highPoints - halfPeriod / 6) <= 1, `${highPoints} points per half period`);
    }
});

test('volume registers written faster than the music routine reveal SID voices and samples', () => {
    const { visualizer, details } = createVisualizer();
    const meter = new YmWriteMeter();
    const view = writes => {
        for (const [register, value, isTimer] of writes) meter.note(register, value, isTimer);
        sendView(visualizer, { regs: Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 12, 12, 0x10, 0, 0, 8, 0, 0]), rest: [0, 0, meter] });
    };
    const kinds = () => Array.from(details().subarray(YM_DETAIL.EFFECT, YM_DETAIL.EFFECT + 3));

    for (let i = 0; i < 6; i++) view([[8, 12], [9, 11], [10, 16]]);
    assert.deepEqual(kinds(), [0, 0, 0], 'a player at 100 Hz is no effect');

    for (let i = 0; i < 6; i++) view([[8, 12, true], [8, 0, true], [9, 0, true], [9, 0, true]]);
    assert.deepEqual(kinds(), [YM_EFFECT_KIND.SID_VOICE, 0, 0], 'a timer writing silence is no effect');
    assert.equal(details()[YM_DETAIL.EFFECT_VALUE], 12);
    assert.ok(Math.abs(details()[YM_DETAIL.EFFECT_HZ] - 187.5) < 1);

    const sample = Array.from({ length: 64 }, (_, i) => [9, i % 16, true]);
    for (let i = 0; i < 6; i++) view(sample);
    assert.deepEqual(kinds(), [0, YM_EFFECT_KIND.PCM, 0]);
    assert.equal(details()[YM_DETAIL.EFFECT_HZ + 1], 6000);

    for (let i = 0; i < 6; i++) view([[13, 8, true], [13, 8, true]]);
    assert.deepEqual(kinds(), [0, 0, YM_EFFECT_KIND.SYNC_BUZZER], 'only the voice on the envelope');
});

test('YM pin generator positions pins on both sides of the larger die', () => {
    const chip = new BaseChip({});
    const pins = chip.generatePins(40, 70, 760, 55, 405);

    assert.match(pins, /class="silicon-pin pin-bot-4" x="193\.5" y="405"/);
    assert.match(pins, /class="silicon-pin pin-bot-3" x="155\.5" y="405"/);
    assert.match(pins, /class="silicon-pin pin-top-38" x="155\.5" y="55"/);
});

test('YM display uses hardware divider behavior and shows register-driven gates', () => {
    const { chip, text, node } = mountChip(Ym2149);
    const regs = new Uint8Array(33);
    regs.set([1, 0, 0, 0, 0, 0, 0, 0b10000010, 0x10, 0, 0, 0, 0, 0x08, 0x5A, 0xA5]);
    regs[30] = 1;
    regs[31] = 128;
    chip.update([0, 0, 0], regs, 1, 0, chipDetails([
        [YM_DETAIL.LEVEL, 0.1], [YM_DETAIL.LEVEL + 1, 0.2], [YM_DETAIL.LEVEL + 2, 0.3], [YM_DETAIL.NODE_LEVEL, 0.2], [YM_DETAIL.HAS_PORTS, 1]
    ]));

    assert.equal(text('.ym-tone-a-per'), 'R00/01:$001');
    assert.equal(text('.ym-tone-a-hz'), '125.0kHz');
    assert.equal(text('.ym-noise-hz'), 'R06:$00 · 125.0kHz');
    assert.equal(node('.mix-t-a').style.fill, 'var(--highlight-color)');
    assert.equal(node('.mix-t-b').style.fill, 'var(--chassis-dark)');
    assert.equal(node('.ym-noise-gen').style.opacity, '1.00');
    assert.equal(node('.ym-env-level').attributes.width, '33');
    assert.equal(text('.ym-port-a-value'), 'PA(FLP):$5A OUT');
    assert.equal(text('.ym-port-b-value'), 'PB(PRT):$A5 IN');
    assert.equal(text('.ym-board-glue-txt'), 'NODE: 20%');
    assert.equal(node('.ym-board-glue-bar').attributes.width, '30');
});

test('timer values of a YM file are neither ports nor sample numbers', () => {
    const { chip, text } = mountChip(Ym2149);
    const regs = new Uint8Array(33);
    regs[14] = 101;
    chip.update([0, 0, 0], regs, 1, 0, chipDetails());
    assert.equal(text('.ym-port-a-value'), 'PA(FLP): NOT IN FILE');
    assert.equal(text('.ym-digi-status'), 'DIGI: STANDBY');
    assert.equal(text('.ym-digi-target'), 'MFP TIMER: IDLE');
});

test('YM display names each timer effect with its voice and rate', () => {
    const show = (regs, ...effects) => {
        const { chip, text } = mountChip(Ym2149);
        const full = new Uint8Array(33);
        full.set(regs);
        chip.update([0, 0, 0], full, 1, 0, chipDetails(effects.flatMap(([voice, kind, hz, value]) => [
            [YM_DETAIL.EFFECT + voice, kind], [YM_DETAIL.EFFECT_HZ + voice, hz], [YM_DETAIL.EFFECT_VALUE + voice, value]
        ])));
        return ['.ym-digi-status', '.ym-digi-target', '.ym-heg-status', '.ym-dac-val-a', '.ym-dac-val-c'].map(text);
    };
    const { DIGIDRUM, SID_VOICE, PCM, SYNC_BUZZER } = YM_EFFECT_KIND;

    assert.deepEqual(show([], [2, DIGIDRUM, 6083, 1]),
        ['DIGI: SMP #01', 'TIMER 6.1kHz -> DAC C', 'HEG: OFF', 'FIX 0/15 (0/31)', 'SMP #01 6.1kHz']);
    assert.deepEqual(show([], [0, SID_VOICE, 1200, 14], [2, SID_VOICE, 880, 15]),
        ['SID-VOICE A+C', 'TIMER 1.2kHz / 880Hz', 'HEG: OFF', 'SID-VOICE 0<>14', 'SID-VOICE 0<>15']);
    assert.deepEqual(show([], [0, PCM, 700, 15], [1, PCM, 8000, 15], [2, PCM, 7000, 15]).slice(0, 2),
        ['DIGI: 3CH PCM', '8.0kHz -> DAC A+B+C']);

    const buzzer = [0, 0, 0, 0, 0, 0, 0, 0, 0x10, 0, 0, 0x3C, 0, 0x0A];
    assert.deepEqual(show(buzzer), ['DIGI: STANDBY', 'MFP TIMER: IDLE', 'HEG: BUZZER', 'BUZZER 65.1Hz', 'FIX 0/15 (0/31)'],
        'the triangle needs two ramps per cycle');
    assert.deepEqual(show(buzzer, [0, SYNC_BUZZER, 440, 10]).slice(0, 3),
        ['SYNC-BUZZER A', 'TIMER 440Hz -> R13', 'HEG: SYNC-BUZZER']);
});

test('YM scopes draw the measured voice output', () => {
    const { chip, node } = mountChip(Ym2149);
    const details = chipDetails([[YM_DETAIL.LEVEL, 1]]);
    for (let i = 0; i < 37; i++) details[YM_DETAIL.SCOPE + i] = 1;
    chip.update([0, 0, 0], new Uint8Array(33), 1, 0, details);
    assert.equal(node('.ym-sq-wave-a').attributes.d, 'M 151 217 H 188 V 235 H 225');
    assert.equal(node('.ym-sq-wave-b').attributes.d, 'M 151 303 H 225');
});

test('YM SVG labels separated board stages and routes audio to selected package pins', () => {
    const chip = new Ym2149({});
    const svg = chip.getSvg();

    assert.match(svg, /ATARI ST · BOARD MODEL/);
    assert.match(svg, /A\/4 · B\/3 · C\/38/);
    assert.match(svg, /2-STAGE · 256-PH KAISER-SINC · 20kHz · 96dB/);
    assert.match(svg, /C10 RC · 15\.9kHz LP · 25Hz HP/);
    assert.doesNotMatch(svg, /BUS GLUE|TANH|255-TAP|R43|LINEAR SUM|TIMER-B/);
    assert.match(svg, /M 203 420 H 216 V 442 H 876 V 168 H 918/);
    assert.match(svg, /M 165 55 V 28 H 886 V 216 H 918/);
    assert.equal((svg.match(/class="silicon-pin-number"/g) || []).length, 40);
});
