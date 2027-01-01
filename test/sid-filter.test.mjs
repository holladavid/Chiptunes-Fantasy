// Der Analogteil: Kennlinien, die man einem 6581 und einem 8580 ansieht. Wie genau die Ausgangsspannung
// stimmt, prüft sid-reference.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ladderDac, linearFilter } from '../js/worklets/lib/sid-analog.js';
import { SID_6581, SID_8580, SIDChip } from '../js/worklets/lib/sid-chip.js';

const MODELS = [SID_6581, SID_8580];

function settle(chip, cycles = 400) {
    for (let i = 0; i < cycles; i++) chip.clock();
    return chip.outputSample;
}

test('the cutoff never falls with the register and the 8580 follows a straight line', () => {
    for (const model of MODELS) {
        let last = 0;
        // Der Cutoff-Wandler des 6581 springt an den großen Überträgen zurück, darum hier nur ganze Achtel.
        for (let register = 0; register < 2048; register += 256) {
            const { hz } = linearFilter(model, register, 0);
            assert.ok(hz >= last, `${model} ${register}: ${hz}`);
            last = hz;
        }
    }
    const at = register => linearFilter(SID_8580, register, 0).hz;
    assert.ok(Math.abs(at(1024) / at(512) - 2) < 0.01);
    assert.ok(at(2047) > 12000 && at(2047) < 16000);
});

test('the 6581 cutoff hardly moves in the lowest eighth and then shoots up', () => {
    const at = register => linearFilter(SID_6581, register, 0).hz;
    assert.ok(at(0) > 180 && at(0) < 280, `${at(0)} Hz`);
    assert.ok(at(192) / at(0) < 1.15);
    assert.ok(at(768) / at(256) > 15);
});

test('resonance narrows the filter on both chips', () => {
    for (const model of MODELS) {
        for (const register of [300, 1000]) {
            let last = Infinity;
            for (let resonance = 0; resonance < 16; resonance++) {
                const { damping } = linearFilter(model, register, resonance);
                assert.ok(damping < last, `${model} R${resonance}`);
                last = damping;
            }
        }
    }
});

test('a loud voice opens the 6581 filter, the 8580 stays put', () => {
    // Obertöne einer Säge hinter dem Tiefpass: laut gegen leise, auf gleichen Pegel gebracht
    const brightness = (model, sustain) => {
        const chip = new SIDChip(model);
        for (const [register, value] of [[1, 8], [6, sustain << 4], [22, 40], [23, 1], [24, 0x1F], [4, 0x21]]) chip.writeReg(register, value);
        settle(chip, 120000);
        const samples = Float64Array.from({ length: 40000 }, () => settle(chip, 1));
        const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
        let level = 0, edges = 0;
        for (let i = 1; i < samples.length; i++) {
            edges += (samples[i] - samples[i - 1]) ** 2;
            level += (samples[i] - mean) ** 2;
        }
        return Math.sqrt(edges / level);
    };
    const ratio = model => brightness(model, 15) / brightness(model, 2);
    assert.ok(ratio(SID_6581) > 1.6, `6581 ${ratio(SID_6581)}`);
    assert.ok(Math.abs(ratio(SID_8580) - 1) < 0.25, `8580 ${ratio(SID_8580)}`);
});

test('volume digis are loud on the 6581 and quiet on the 8580', () => {
    const step = model => {
        const chip = new SIDChip(model);
        chip.writeReg(24, 0);
        const low = settle(chip, 2000);
        chip.writeReg(24, 15);
        return Math.abs(settle(chip) - low);
    };
    assert.ok(step(SID_6581) > 0.3);
    assert.ok(step(SID_8580) < 0.1);
});

test('3OFF mutes voice 3 only when it bypasses the filter', () => {
    const swing = (routing, mode) => {
        const chip = new SIDChip();
        for (const [register, value] of [[15, 0x20], [20, 0xF0], [22, 0xFF], [23, routing], [24, mode], [18, 0x21]]) chip.writeReg(register, value);
        settle(chip, 30000);
        let low = Infinity, high = -Infinity;
        for (let i = 0; i < 4000; i++) {
            chip.clock();
            low = Math.min(low, chip.outputSample);
            high = Math.max(high, chip.outputSample);
        }
        return high - low;
    };
    assert.ok(swing(0, 0x0F) > 0.1);
    assert.ok(swing(0, 0x8F) < 0.005);
    assert.ok(swing(4, 0x9F) > 0.1);
});

test('the unterminated ladder of the 6581 steps back at the large carries', () => {
    const ladder = ladderDac(12, 2.2);
    for (const bit of [7, 8, 9, 10, 11]) assert.ok(ladder[1 << bit] < ladder[(1 << bit) - 1], `bit ${bit}`);
    assert.equal(ladder[0], 0);
    assert.ok(Math.abs(ladder[4095] - 1) < 1e-12);
});

test('a warm chip has a lower cutoff', () => {
    for (const model of MODELS) {
        const chip = new SIDChip(model);
        chip.writeReg(22, 100);
        const nominal = chip.activeCutoff;
        chip.temperature = 75;
        assert.ok(chip.activeCutoff < nominal);
        chip.temperature = 20;
        assert.ok(chip.activeCutoff > nominal);
        chip.temperature = 55;
        assert.equal(chip.activeCutoff, nominal);
    }
});
