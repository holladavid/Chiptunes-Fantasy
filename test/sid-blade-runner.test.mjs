// Die Synthesizerstimmen des Blade-Runner-Kerns
import test from 'node:test';
import assert from 'node:assert/strict';

import { AnalogSynthVoice, MoogLadder } from '../js/worklets/lib/analog-synth.js';
import { SpaceReverb } from '../js/worklets/lib/space-reverb.js';

const RATE = 48000;
const input = (changes = {}) => ({ hz: 220, level: 1, gate: true, saw: true, pulse: false, triangle: false, noise: false, width: 0.5, cutoff: 1, isFiltered: false, ...changes });

function play(voice, seconds, at) {
    const out = new Float64Array(Math.round(seconds * RATE));
    for (let i = 0; i < out.length; i++) {
        voice.process(at(i / RATE));
        out[i] = voice.left;
    }
    return out;
}

// Anteil einer Frequenz (Goertzel)
function level(samples, hz) {
    let re = 0, im = 0;
    for (let i = 0; i < samples.length; i++) {
        const window = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / samples.length);
        re += samples[i] * window * Math.cos(2 * Math.PI * hz * i / RATE);
        im += samples[i] * window * Math.sin(2 * Math.PI * hz * i / RATE);
    }
    return 4 * Math.hypot(re, im) / samples.length;
}

test('an arpeggio becomes a chord that holds all its notes at once', () => {
    const chord = [220, 277.18, 329.63];
    const voice = new AnalogSynthVoice(RATE, 0);
    const out = play(voice, 1, t => input({ hz: chord[Math.floor(t * 50) % 3] }));
    // 20 ms am Ende: kürzer als ein Umlauf des Arpeggios, trotzdem sind alle drei Töne da.
    const sounding = voice.notes.filter(note => note.level > 0.5).map(note => Math.round(note.hz)).sort((a, b) => a - b);
    assert.deepEqual(sounding, [220, 277, 330]);
    const tail = out.subarray(out.length - RATE / 4);
    for (const hz of chord) assert.ok(level(tail, hz) > 8 * level(tail, hz * 1.12), `${hz} Hz`);
});

test('a slide or vibrato stays one note', () => {
    const voice = new AnalogSynthVoice(RATE, 0);
    play(voice, 0.5, t => input({ hz: 220 * 2 ** (Math.sin(t * 40) * 0.4 / 12) }));
    assert.equal(voice.notes.filter(note => note.level > 0.05).length, 1);
});

test('the sound fades slowly after the gate closes and ends in silence', () => {
    const voice = new AnalogSynthVoice(RATE, 0);
    const loud = play(voice, 0.5, () => input()).subarray(RATE / 4);
    const quiet = input({ level: 0, gate: false });
    const soon = play(voice, 0.1, () => quiet), late = play(voice, 6, () => quiet).subarray(5 * RATE);
    const peak = samples => samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    assert.ok(peak(soon) > 0.3 * peak(loud));
    assert.ok(peak(late) < 1e-3);
});

test('noise bursts do not leave a chord of stray notes behind', () => {
    const voice = new AnalogSynthVoice(RATE, 1);
    play(voice, 0.3, t => (t < 0.02 ? input({ noise: true, saw: false }) : input({ hz: 400 * 0.5 ** (Math.floor(t * 50) / 2), saw: false, triangle: true, level: Math.max(0, 1 - t * 4) })));
    assert.ok(voice.notes.filter(note => note.level > 0.4).length <= 2);
});

test('the ladder falls by 24 dB per octave and stays stable at full resonance', () => {
    const gain = (hz, cutoff, resonance) => {
        const ladder = new MoogLadder();
        ladder.set(cutoff, resonance, RATE);
        const out = Float64Array.from({ length: RATE / 2 }, (_, i) => ladder.process(0.05 * Math.sin(2 * Math.PI * hz * i / RATE)));
        return 20 * Math.log10(level(out.subarray(RATE / 4), hz) / 0.05);
    };
    const slope = gain(2000, 500, 0) - gain(4000, 500, 0);
    assert.ok(slope > 21 && slope < 26, `${slope} dB`);
    const ladder = new MoogLadder();
    ladder.set(1000, 1, RATE);
    for (let i = 0; i < RATE; i++) assert.ok(Math.abs(ladder.process(i < 100 ? 1 : 0)) < 3);
});

test('the hall dies away in the time it is given and never builds up', () => {
    const hall = new SpaceReverb(RATE, { size: 1, seconds: 2, preDelayMs: 20, damping: 6000, lowCut: 100 });
    const energy = [];
    for (let i = 0; i < 3 * RATE; i++) {
        hall.process(i < 480 ? 0.5 : 0, 0);
        const k = Math.floor(i / (RATE / 2));
        energy[k] = (energy[k] || 0) + hall.left ** 2 + hall.right ** 2;
    }
    const perSecond = 10 * Math.log10(energy[1] / energy[3]);
    assert.ok(perSecond > 25 && perSecond < 60, `${perSecond} dB je Sekunde`);
    assert.ok(hall.left !== 0 && hall.right !== 0, 'one side reaches both');
});
