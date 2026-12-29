// SID-specific defaults for the shared band-limited two-stage resampler.
// Passband 20 kHz (19.845 kHz at 44.1 kHz), stopband from 24 kHz or the Nyquist limit.
import { TwoStagePolyphaseResampler } from './polyphase-resampler.js';

export class SidResampler extends TwoStagePolyphaseResampler {
    constructor(inputRate, outputRate, options = {}) {
        super(inputRate, outputRate, { maximumStopbandHz: 24000, ...options });
    }
}
