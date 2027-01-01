// Spielt ein Modul Kanal für Kanal, ohne Ausgangsstufe, und beschreibt jeden Kanal in Zehntelsekunden durch
// Lautstärke und mittlere Tonhöhe. So lassen sich zwei Programme vergleichen, die nicht samplegenau gleich sind.
import { FastTrackerPlayer } from '../../js/worklets/lib/fasttracker-player.js';
import { ProTrackerPlayer } from '../../js/worklets/lib/protracker-player.js';
import { SampleVoice } from '../../js/worklets/lib/sample-voice.js';
import { renderPaulaVoices } from '../../tools/lib/paula-voices.mjs';

export const RATE = 48000;
export const WINDOW_SECONDS = 0.1;
const LOWPASS = 1 - Math.exp(-2 * Math.PI * 800 / RATE);

export function renderProTracker(module, seconds) {
    return renderPaulaVoices(channels => {
        for (const channel of channels) channel.attachRam(module.chipRam);
        return new ProTrackerPlayer(module, channels);
    }, seconds, RATE);
}

export function renderFastTracker(module, seconds) {
    const voices = Array.from({ length: module.numChannels }, () => new SampleVoice(RATE, false));
    const player = new FastTrackerPlayer(module, voices);
    const tracks = voices.map(() => new Float32Array(Math.round(seconds * RATE)));
    const right = new Float32Array(tracks[0].length);
    let next = 0;
    for (let at = 0; at < right.length;) {
        if (next < 1) next += player.run() * RATE;
        const count = Math.min(right.length - at, next | 0);
        voices.forEach((voice, c) => {
            voice.mixInto(tracks[c], right, at, count);
            for (let i = at; i < at + count; i++) tracks[c][i] += right[i];
            right.fill(0, at, at + count);
        });
        next -= count;
        at += count;
    }
    return tracks;
}

// Je Fenster [Effektivwert, mittlere Frequenz in Hz] hinter zwei Tiefpässen bei 800 Hz, damit Knackser wenig zählen
export function describe(samples, gain = 1) {
    const size = Math.round(WINDOW_SECONDS * RATE), windows = [];
    let first = 0, second = 0, previous = 0;
    for (let start = 0; start + size <= samples.length; start += size) {
        let sum = 0, mean = 0, slope = 0;
        for (let i = start; i < start + size; i++) {
            first += LOWPASS * (samples[i] * gain - first);
            second += LOWPASS * (first - second);
            sum += second * second;
            mean += second;
            slope += (second - previous) ** 2;
            previous = second;
        }
        const power = Math.max(0, sum / size - (mean / size) ** 2);
        windows.push([Math.round(Math.sqrt(power) * 10000) / 10000, power > 1e-7 ? Math.round(Math.sqrt(slope / size / power) * RATE / (2 * Math.PI)) : 0]);
    }
    return windows;
}
