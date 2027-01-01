// Vergleich mit libopenmpt: Spieldauer aller Module, dazu Lautstärke und Tonhöhe einzelner Kanäle.
// Die Zahlen stammen aus tools/reference/openmpt-reference.cpp. Auch libopenmpt ist ein Nachbau, kein Amiga.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseMod } from '../js/parsers/mod-parser.js';
import { parseXm } from '../js/parsers/xm-parser.js';
import { measureSong } from '../js/worklets/lib/protracker-songs.js';
import { describe, renderFastTracker, renderProTracker } from './helpers/module-rig.mjs';

const reference = JSON.parse(readFileSync(new URL('./fixtures/openmpt-reference.json', import.meta.url), 'utf8'));
const read = name => new Uint8Array(readFileSync(new URL(`../tracks/amiga/${name}`, import.meta.url)));
const median = values => [...values].sort((a, b) => a - b)[values.length >> 1];

test('every module lasts as long as in OpenMPT', () => {
    for (const [name, seconds] of Object.entries(reference.seconds)) {
        const own = name.endsWith('.xm') ? parseXm(read(name)).length / 50 : measureSong(parseMod(read(name))).frames / 50;
        assert.ok(Math.abs(own - seconds) < 0.5 + seconds * 0.001, `${name}: ${own.toFixed(2)} s, OpenMPT ${seconds} s`);
    }
});

for (const [name, channels] of Object.entries(reference.channels)) {
    test(`${name}: volume and pitch of every channel follow OpenMPT`, () => {
        const isXm = name.endsWith('.xm');
        // Bei XM blenden die Programme jeden Anschlag verschieden schnell ein; das hört man nicht, aber man misst es.
        const limits = isXm ? { volume: 1, pitch: 1, wrong: 0.25 } : { volume: 0.2, pitch: 0.3, wrong: 0.15 };
        const seconds = Object.values(channels)[0].length * reference.windowSeconds;
        const tracks = isXm ? renderFastTracker(parseXm(read(name)), seconds) : renderProTracker(parseMod(read(name)), seconds);
        // Die Programme mischen verschieden laut; ein gemeinsamer Faktor je Stück gleicht das aus.
        const level = windows => Math.sqrt(windows.reduce((sum, [rms]) => sum + rms * rms, 0));
        const own = Object.fromEntries(Object.keys(channels).map(c => [c, describe(tracks[c])]));
        const gain = median(Object.entries(channels).map(([c, windows]) => level(windows) / level(own[c])).filter(Number.isFinite));

        const loudest = Math.max(...Object.values(channels).map(level));
        for (const [c, windows] of Object.entries(channels)) {
            if (level(windows) < 0.01 * loudest) continue;
            const loud = windows.map(([rms, hz], i) => ({ rms, hz, mine: own[c][i] })).filter(({ rms }) => rms > 0.15 * Math.max(...windows.map(([value]) => value)));
            const volumeErrors = loud.map(({ rms, mine }) => Math.abs(20 * Math.log10(Math.max(1e-5, mine[0] * gain) / rms)));
            const pitchErrors = loud.map(({ hz, mine }) => Math.abs(12 * Math.log2(Math.max(1, mine[1]) / hz)));
            assert.ok(median(volumeErrors) < limits.volume, `channel ${c}: volume ${median(volumeErrors).toFixed(2)} dB`);
            assert.ok(median(pitchErrors) < limits.pitch, `channel ${c}: pitch ${median(pitchErrors).toFixed(2)} halftones`);
            const wrong = loud.filter((_, i) => volumeErrors[i] > 3 || pitchErrors[i] > 2).length / loud.length;
            assert.ok(wrong < limits.wrong, `channel ${c}: ${(wrong * 100).toFixed(1)} % of the windows differ`);
        }
    });
}
