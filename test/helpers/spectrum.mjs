// Leistung eines Signals in Oktavbändern, in dB. Für Vergleiche, bei denen es auf den Klang ankommt und
// nicht auf die Lage jeder einzelnen Flanke.

const SIZE = 4096;

function power(samples, offset) {
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    const bits = Math.log2(SIZE);
    for (let i = 0; i < SIZE; i++) {
        let j = 0;
        for (let b = 0; b < bits; b++) if (i & (1 << b)) j |= 1 << (bits - 1 - b);
        re[j] = samples[offset + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE));
    }
    for (let span = 2; span <= SIZE; span *= 2) {
        const half = span / 2;
        for (let k = 0; k < half; k++) {
            const c = Math.cos(-2 * Math.PI * k / span), s = Math.sin(-2 * Math.PI * k / span);
            for (let i = k; i < SIZE; i += span) {
                const r = re[i + half] * c - im[i + half] * s, t = re[i + half] * s + im[i + half] * c;
                re[i + half] = re[i] - r;
                im[i + half] = im[i] - t;
                re[i] += r;
                im[i] += t;
            }
        }
    }
    return re.map((value, i) => value * value + im[i] * im[i]);
}

// bands: Grenzen in Hz; jedes Band reicht bis zur nächsten Grenze
export function bandLevels(samples, rate, bands) {
    const sums = new Float64Array(bands.length - 1);
    for (let offset = 0; offset + SIZE <= samples.length; offset += SIZE / 2) {
        const bins = power(samples, offset);
        for (let band = 0; band < sums.length; band++) {
            for (let i = Math.round(bands[band] / rate * SIZE); i < bands[band + 1] / rate * SIZE; i++) sums[band] += bins[i];
        }
    }
    return Array.from(sums, sum => 10 * Math.log10(sum + 1e-12));
}
