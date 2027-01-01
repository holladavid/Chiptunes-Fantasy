// Baut Messwerte, wie die Klangkerne sie schicken, für Tests des Scene DJ.
import { CHIP_DETAIL_COUNT, MIX_DETAIL, PAULA_DETAIL, SID_DETAIL, YM_DETAIL } from '../../js/audio/chip-details.js';

export const VIEW_SECONDS = 512 / 48000;

export function mixDetails({ low = 0, mid = 0, high = 0, levels = [], system = 'c64', digiHz = 0, row = -1 } = {}) {
    const details = new Float32Array(CHIP_DETAIL_COUNT);
    details[MIX_DETAIL.LOW] = low;
    details[MIX_DETAIL.MID] = mid;
    details[MIX_DETAIL.HIGH] = high;
    if (system === 'amiga') {
        levels.forEach((level, channel) => { details[PAULA_DETAIL.LEVEL + channel] = level; });
        details[PAULA_DETAIL.ROW] = row;
    } else if (system === 'atari') {
        levels.forEach((level, voice) => { details[YM_DETAIL.LEVEL + voice] = level; });
    } else {
        details[SID_DETAIL.DIGI_HZ] = digiHz;
    }
    return details;
}

// Pegel einer Trommel: springt auf height und klingt mit 60 ms ab.
export const drumLevel = (secondsSinceHit, height = 0.5) =>
    (secondsSinceHit < 0 ? 0 : height * Math.exp(-secondsSinceHit / 0.06));
