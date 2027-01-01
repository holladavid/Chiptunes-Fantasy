// Registerfolgen, mit denen der SID gegen die Referenz geprüft wird. Jeder Fall beginnt mit Ruhe: alle
// Hüllkurven auf null, alle Zähler gelöscht, damit der Einschaltzustand keine Rolle spielt.

export const QUIET_CYCLES = 12000;
const QUIET = QUIET_CYCLES;
const write = (cycle, register, value) => [cycle, register, value & 255];

function quiet() {
    const events = [];
    for (let v = 0; v < 3; v++) events.push(write(0, v * 7 + 4, 8), write(0, v * 7 + 5, 0), write(0, v * 7 + 6, 0));
    events.push(write(0, 23, 0), write(0, 24, 15));
    return events;
}

// Stimme ab Takt QUIET: Frequenz, Pulsbreite, AD, SR, Steuerregister
function voice(index, { freq = 0x1234, width = 0x800, ad = 0x00, sr = 0xF0, ctrl = 0x21, at = QUIET }) {
    const base = index * 7;
    return [
        write(at, base, freq), write(at, base + 1, freq >> 8), write(at, base + 2, width), write(at, base + 3, width >> 8),
        write(at, base + 5, ad), write(at, base + 6, sr), write(at, base + 4, ctrl)
    ];
}

const filter = (at, cutoff, routing, mode) =>
    [write(at, 21, cutoff & 7), write(at, 22, cutoff >> 3), write(at, 23, routing), write(at, 24, mode)];

const sorted = events => events.map((event, i) => [event, i]).sort((a, b) => a[0][0] - b[0][0] || a[1] - b[1]).map(([event]) => event);

// Zufall, aber immer derselbe
function random(seed) {
    let state = seed;
    return () => (state = (state * 1103515245 + 12345) & 0x7FFFFFFF) / 0x7FFFFFFF;
}

function randomEnvelope(seed, count) {
    const next = random(seed), events = quiet();
    let at = QUIET;
    for (let i = 0; i < count; i++) {
        at += 4 + Math.floor(next() * (next() < 0.5 ? 300 : 6000));
        const kind = next();
        if (kind < 0.6) events.push(write(at, 18, next() < 0.5 ? 0x21 : 0x20));
        else events.push(write(at, kind < 0.8 ? 19 : 20, Math.floor(next() * 256) & 0x77));
    }
    return { events, cycles: at + 20000 };
}

const other = { freq: 0x0A77, ctrl: 0x20, sr: 0 };

export const DIGITAL_CASES = [
    ...['6581', '8580'].flatMap(model => [
        { name: 'triangle-saw', model, cycles: 22000, events: [...quiet(), ...voice(2, { ctrl: 0x31 })] },
        { name: 'triangle-pulse', model, cycles: 22000, events: [...quiet(), ...voice(2, { ctrl: 0x51, width: 0x300 })] },
        { name: 'saw-pulse', model, cycles: 22000, events: [...quiet(), ...voice(2, { ctrl: 0x61, width: 0x300 })] },
        { name: 'triangle-saw-pulse', model, cycles: 22000, events: [...quiet(), ...voice(2, { ctrl: 0x71, width: 0x300 })] },
        { name: 'ring', model, cycles: 22000, events: [...quiet(), ...voice(1, other), ...voice(2, { ctrl: 0x15 })] },
        { name: 'sync', model, cycles: 22000, events: [...quiet(), ...voice(1, other), ...voice(2, { ctrl: 0x23, freq: 0x2234 })] },
        { name: 'noise', model, cycles: 22000, events: [...quiet(), ...voice(2, { ctrl: 0x81, freq: 0xFFFF })] }
    ]),
    { name: 'noise-test-bit-held', model: '6581', cycles: 220000, events: [...quiet(), ...voice(2, { ctrl: 0x81, freq: 0x3000 }), write(26000, 18, 0x89)] },
    { name: 'no-waveform', model: '6581', cycles: 90000, events: [...quiet(), ...voice(2, { ctrl: 0x21 }), write(17000, 18, 0x01)] },
    { name: 'envelope-random-1', model: '6581', ...randomEnvelope(7, 60) },
    { name: 'envelope-random-2', model: '8580', ...randomEnvelope(99, 60) },
    { name: 'envelope-wrap', model: '6581', cycles: 150000, events: [...quiet(), ...voice(2, { ad: 0x0F, sr: 0xF2 }),
        write(26000, 18, 0x20), write(30000, 19, 0x00), write(30100, 18, 0x21), write(40000, 20, 0x0F), write(60000, 20, 0x40), write(90000, 18, 0x20)] },
    // Gate auf und zu, bevor der Attack einen Schritt schafft: Die Hüllkurve springt im Release auf 255.
    { name: 'envelope-flip', model: '6581', cycles: 90000, events: [...quiet(), write(QUIET, 18, 0x08),
        write(QUIET + 486, 20, 0xF2), write(QUIET + 500, 18, 0x11), write(QUIET + 24400, 18, 0x10)] }
].map(entry => ({ ...entry, events: sorted(entry.events) }));

function randomChord(seed, model, cutoffRange) {
    const next = random(seed), events = quiet();
    const pick = list => list[Math.floor(next() * list.length)];
    for (let at = QUIET; at < 90000; at += 12000 + Math.floor(next() * 4000)) {
        for (let v = 0; v < 3; v++) {
            const ctrl = pick([0x11, 0x21, 0x41, 0x21, 0x41, 0x81, 0x51]);
            events.push(write(at - 20, v * 7 + 4, ctrl & 0xFE));
            events.push(...voice(v, { at, ctrl, freq: Math.floor(2 ** (8 + next() * 5)), width: 0x200 + Math.floor(next() * 0xC00), sr: pick([0xF0, 0xA0, 0x60]) }));
        }
        const cutoff = cutoffRange ? cutoffRange[0] + Math.floor(next() * (cutoffRange[1] - cutoffRange[0])) : 0;
        if (cutoffRange) events.push(...filter(at, cutoff, pick([0xF1, 0xF7, 0x83, 0x04, 0xF2]), pick([0x1F, 0x2F, 0x3F, 0x4F, 0x5F, 0x7F])));
        else events.push(write(at, 24, pick([15, 15, 8, 3])));
    }
    return { model, cycles: 100000, events };
}

export const AUDIO_CASES = ['6581', '8580'].flatMap(model => [
    { name: 'voices-and-volume', ...randomChord(3, model, null) },
    { name: 'filter-low', ...randomChord(5, model, [0, 700]) },
    { name: 'filter-high', ...randomChord(11, model, [700, 2047]) },
    { name: 'digi', model, cycles: 100000, events: [...quiet(),
        ...Array.from({ length: 700 }, (_, i) => write(QUIET + i * 120, 24, Math.round(7.5 + 7.5 * Math.sin(i * 0.31) * Math.sin(i * 0.011))))] }
]).map(entry => ({ ...entry, events: sorted(entry.events) }));
