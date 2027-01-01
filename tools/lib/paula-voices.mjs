// Lässt einen Abspieler auf vier echten Paula-Kanälen laufen und liefert jeden Kanal einzeln, ohne Ausgangsstufe.
import { PAL_PAULA_CLOCK } from '../../js/worklets/lib/amiga-timing.js';
import { HalfBandDecimator } from '../../js/worklets/lib/half-band.js';
import { PaulaChannel } from '../../js/worklets/lib/paula-channel.js';
import { StepMixer } from '../../js/worklets/lib/step-mixer.js';

const BLOCK = 128;

// createPlayer(channels) → { run() }, siehe protracker-player.js. Je Kanal ein Float32Array; volle Lautstärke ist 1.
export function renderPaulaVoices(createPlayer, seconds, rate) {
    const blocks = Math.ceil(seconds * rate / BLOCK), clocksPerBlock = BLOCK * PAL_PAULA_CLOCK / rate;
    const voices = [0, 1, 2, 3].map(() => new Float32Array(blocks * BLOCK));
    const mixers = voices.map(() => new StepMixer(BLOCK * 2)), decimators = voices.map(() => new HalfBandDecimator()), levels = [0, 0, 0, 0];
    let start = 0;
    const change = ({ index, clock, sample, volume }) => {
        const level = sample * volume / 8192;
        mixers[index].add((clock - start) * 2 * BLOCK / clocksPerBlock, level - levels[index]);
        levels[index] = level;
    };
    const channels = voices.map((_, index) => new PaulaChannel(index, { playSample: change, changeVolume: change, rest() {} }));
    const player = createPlayer(channels);
    let next = 0;
    for (let block = 0; block < blocks; block++) {
        start = block * clocksPerBlock;
        const end = (block + 1) * clocksPerBlock;
        while (next < end) {
            for (const channel of channels) channel.runTo(next);
            next += player.run();
        }
        channels.forEach((channel, c) => {
            channel.runTo(end);
            const { output } = mixers[c];
            mixers[c].finish();
            for (let i = 0; i < BLOCK; i++) voices[c][block * BLOCK + i] = decimators[c].process(output[i * 2], output[i * 2 + 1]);
        });
    }
    return voices;
}
