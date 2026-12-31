// Zeichnet gemessene Punkte als Linie mit senkrechten Sprüngen, so wie ein DAC sie ausgibt.
// points[offset … offset + count - 1]; jeder Punkt ist stepX breit, toY liefert die Höhe im SVG.
export function buildScopePath(points, offset, count, x0, stepX, toY) {
    let y = toY(points[offset]);
    let path = `M ${x0} ${y}`;
    for (let i = 1; i < count; i++) {
        const next = toY(points[offset + i]);
        if (next === y) continue;
        path += ` H ${x0 + i * stepX} V ${next}`;
        y = next;
    }
    return `${path} H ${x0 + count * stepX}`;
}
