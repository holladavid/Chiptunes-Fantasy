// Was der YM2149 auf dem Mainboard des ST an Spannung liefert.
//
// Die 16 Lautstärken einer Stimme sind an einem Mega ST 2 mit dem Oszilloskop gemessen und im Diskmag
// „Alive 9“ veröffentlicht (alive.atari.org/alive9/ymvolum.php). Die Hüllkurve kennt 32 Stufen: Jede zweite ist
// eine der 16 Lautstärken, die anderen liegen im geometrischen Mittel dazwischen.

const MEASURED = [0, 0.005, 0.008, 0.012, 0.018, 0.024, 0.036, 0.048, 0.069, 0.095, 0.139, 0.191, 0.287, 0.407, 0.648, 1];

// Spannung einer einzelnen Stimme je Stufe 0 bis 31, die lauteste ist 1
export const YM_LEVELS = Float64Array.from({ length: 32 }, (_, step) => {
    const volume = step >> 1;
    return step & 1 ? MEASURED[volume] : volume === 0 ? 0 : Math.sqrt(Math.max(MEASURED[volume - 1], 0.0025) * MEASURED[volume]);
});

// Die drei Ausgänge hängen an einem Widerstand. Jede Stimme zieht den Knoten über ihren eigenen Widerstand
// zur Versorgung; je mehr Stimmen ziehen, desto weniger bewirkt jede einzelne. OPEN_VOLTAGE ist die Spannung
// ohne Last, im selben Maß wie YM_LEVELS. Mit diesem einen Wert folgt die Summe einer Messung aller
// 816 Lautstärkekombinationen auf 0,3 dB.
const OPEN_VOLTAGE = 3.63;
// Leitwert je Stufe im Verhältnis zum Lastwiderstand
export const YM_CONDUCTANCES = YM_LEVELS.map(level => level / (OPEN_VOLTAGE - level));

// Spannung am Knoten, wenn die Leitwerte zusammen sum ergeben
export const nodeVoltage = sum => OPEN_VOLTAGE * sum / (1 + sum);
export const LOUDEST_NODE = nodeVoltage(3 * YM_CONDUCTANCES[31]);

// Stufe der Hüllkurve für eine Lautstärke 0 bis 15
export const stepOfVolume = volume => 2 * volume + 1;

// Die Lautstärke, die einer Spannung von 0 bis 1 am nächsten kommt. So rechnen Abspieler ihre Samples um.
export function nearestVolume(level) {
    let volume = 15;
    while (volume > 0 && level < (MEASURED[volume] + MEASURED[volume - 1]) / 2) volume--;
    return volume;
}
