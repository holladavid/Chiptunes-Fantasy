// === js/worklets/lib/dsp-utils.js ===
// =========================================================
// DSP UTILITIES & FILTERS
// Das Effekt-Rack für alle Worklets (v1.5.0)
// =========================================================

export const YM_DAC = [
    0.0000, 0.0137, 0.0205, 0.0291, 0.0423, 0.0618, 0.0847, 0.1369, 
    0.1691, 0.2647, 0.3527, 0.4499, 0.5704, 0.6873, 0.8482, 1.0000
];

export function polyBLEP(t, dt) {
    if (t < dt) { t /= dt; return t + t - t * t - 1.0; }
    else if (t > 1.0 - dt) { t = (t - 1.0 + dt) / dt; return 1.0 - (t + t - t * t); }
    return 0.0;
}

export function cubicInterpolate(y0, y1, y2, y3, mu) {
    let mu2 = mu * mu;
    let a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
    let a1 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
    let a2 = -0.5 * y0 + 0.5 * y2;
    return (a0 * mu * mu2 + a1 * mu2 + a2 * mu + y1);
}

export class MoogFilter {
    constructor() { this.low = 0; this.band = 0; }
    process(input, cutoffHz, resonance, sampleRate) {
        if (cutoffHz < 20) cutoffHz = 20;
        if (cutoffHz > 16000) cutoffHz = 16000; 
        let q = 1.0 - resonance;
        let f = 2.0 * Math.sin(Math.PI * cutoffHz / sampleRate);
        if (f > 1.9 - q) f = 1.9 - q; 
        
        this.low += f * this.band;
        let hp = input - this.low - q * this.band;
        this.band += f * hp;
        
        if (isNaN(this.low)) { this.low = 0; this.band = 0; }
        return this.low; 
    }
}

export class FourPoleFilter {
    constructor() { this.l1 = 0; this.b1 = 0; this.l2 = 0; this.b2 = 0; }
    process(input, cutoffHz, resonance, sampleRate) {
        if (cutoffHz < 20) cutoffHz = 20;
        if (cutoffHz > 18000) cutoffHz = 18000; 
        let q = 1.0 - (resonance * 0.8); 
        let f = 2.0 * Math.sin(Math.PI * cutoffHz / sampleRate);
        if (f > 1.9 - q) f = 1.9 - q; 
        
        this.l1 += f * this.b1;
        let h1 = input - this.l1 - q * this.b1;
        this.b1 += f * h1;
        
        this.l2 += f * this.b2;
        let h2 = this.l1 - this.l2 - q * this.b2;
        this.b2 += f * h2;

        if (isNaN(this.l2)) { this.l1=0; this.b1=0; this.l2=0; this.b2=0; }
        return this.l2; 
    }
}

export class DCBlocker {
    constructor(sampleRate = 0, cutoffHz = 0) {
        this.lastIn = 0; this.lastOut = 0;
        // Preserve the legacy coefficient for existing Atari callers. C64
        // Fantasy supplies an explicit sample-rate-independent coupling corner.
        this.coefficient = sampleRate > 0 && cutoffHz > 0
            ? Math.exp(-2.0 * Math.PI * cutoffHz / sampleRate)
            : 0.995;
    }
    process(input) {
        let out = input - this.lastIn + this.coefficient * this.lastOut;
        this.lastIn = input; this.lastOut = out;
        return out;
    }
}

export class C64AnalogFilter {
    constructor(sampleRate, droopCompensation = 0.22) {
        // Optional compensation for a separately measured resampler droop.
        this.cComp = droopCompensation;
        this.lastX = 0;

        // 2. C64 Motherboard 16kHz Lowpass Filter
        const fc = 16000.0;
        this.alphaLp = Math.exp(-2.0 * Math.PI * fc / sampleRate);
        this.lastLp = 0;

        // 3. C64 Motherboard 16Hz AC-Coupling Highpass Filter (C13 10uF Capacitor)
        // Preserves full 35-90Hz Kick-Drum & Bass weight on $D418 Digidrums without DC bounce!
        const fhp = 16.0;
        this.alphaHp = Math.exp(-2.0 * Math.PI * fhp / sampleRate);
        this.lastHpIn = 0;
        this.lastHpOut = 0;
    }

    process(x) {
        let comp = (1.0 + this.cComp) * x - this.cComp * this.lastX;
        this.lastX = x;

        let lp = (1.0 - this.alphaLp) * comp + this.alphaLp * this.lastLp;
        this.lastLp = lp;

        let hp = this.alphaHp * (this.lastHpOut + lp - this.lastHpIn);
        this.lastHpIn = lp;
        this.lastHpOut = hp;

        return hp;
    }
}

export function detectDigidrum(frame) {
    let activeDigiTrigger = 0;

    const fx1Type = (frame[1] & 0xC0) >> 6;
    const fx1Voice = (frame[1] & 0x30) >> 4;

    if (fx1Type === 1 && fx1Voice > 0) {
        const sampleReg = 8 + fx1Voice - 1;
        activeDigiTrigger = (frame[sampleReg] & 0x1F) + 1;
    } else {
        const fx2Type = (frame[3] & 0xC0) >> 6;
        const fx2Voice = (frame[3] & 0x30) >> 4;

        if (fx2Type === 1 && fx2Voice > 0) {
            const sampleReg = 8 + fx2Voice - 1;
            activeDigiTrigger = (frame[sampleReg] & 0x1F) + 1;
        }
    }

    if (activeDigiTrigger === 0) {
        if (frame[15] > 0) activeDigiTrigger = frame[15];
        else if (frame[14] > 0) activeDigiTrigger = frame[14];
    }

    return activeDigiTrigger;
}

export function detectDigidrumVoice(frame) {
    const fx1Type = (frame[1] & 0xC0) >> 6;
    const fx1Voice = (frame[1] & 0x30) >> 4;
    if (fx1Type === 1 && fx1Voice > 0) return fx1Voice;

    const fx2Type = (frame[3] & 0xC0) >> 6;
    const fx2Voice = (frame[3] & 0x30) >> 4;
    if (fx2Type === 1 && fx2Voice > 0) return fx2Voice;

    return 0; 
}

// Gemessene 5-Bit-Einzelkanal-Kurve (ymout1c5bit / 65535, ~1,5 dB/Step)
export const YM2149_DAC32 = new Float32Array([
        0 / 65535,   369 / 65535,   438 / 65535,   521 / 65535,
      619 / 65535,   735 / 65535,   874 / 65535,  1039 / 65535,
     1234 / 65535,  1467 / 65535,  1744 / 65535,  2072 / 65535,
     2463 / 65535,  2927 / 65535,  3479 / 65535,  4135 / 65535,
     4914 / 65535,  5841 / 65535,  6942 / 65535,  8250 / 65535,
     9806 / 65535, 11654 / 65535, 13851 / 65535, 16462 / 65535,
    19565 / 65535, 23253 / 65535, 27636 / 65535, 32845 / 65535,
    39037 / 65535, 46395 / 65535, 55141 / 65535, 65535 / 65535
]);

// Nichtlineare 32x32x32 ST-Knotenmischung am gemeinsamen 1-kOhm-Pulldown (R8 / Q1)
// Indizes: (effA << 10) | (effB << 5) | effC, normiert auf [0.0 .. 1.0].
export const YM2149_MIX32 = (() => {
    const FOURTH2 = 1.19;
    const WARP = 5.0 / 3.0;
    const conductance = new Float64Array(32);
    let g = 2.0 / 3.0 / (1.0 - 1.0 / WARP) - 2.0 / 3.0; // = 1.0
    for (let i = 31; i >= 1; i--) {
        conductance[i] = g * 0.5;
        g = 1.0 / (1.0 - (1.0 / FOURTH2) / (1.0 / g + 1.0)) - 1.0;
    }
    conductance[0] = 0.0;

    const table = new Float32Array(32 * 32 * 32);
    for (let a = 0; a < 32; a++) {
        const ga = conductance[a];
        for (let b = 0; b < 32; b++) {
            const gab = ga + conductance[b];
            const base = (a << 10) | (b << 5);
            for (let c = 0; c < 32; c++) {
                const gSum = gab + conductance[c];
                table[base | c] = gSum > 0 ? (WARP * gSum) / (1.0 + gSum) : 0.0;
            }
        }
    }
    return table;
})();

// Asymmetrischer 1986er STF-Ausgangs-Tiefpass (C10 = 0,1 uF parallel zu R8 = 1 kOhm)
// Läuft auf der 2-MHz-Ebene vor dem Resampler -> unabhängig von Host-Samplerate (44.1/48/96 kHz).
export class StfOutputRC {
    constructor(chipClock = 2000000) {
        const dt = 1.0 / chipClock;
        this.alphaRise = 1.0 - Math.exp(-2.0 * Math.PI * 7693.7 * dt);
        this.alphaFall = 1.0 - Math.exp(-2.0 * Math.PI * 2096.6 * dt);
        this.voltage = 0.0;
    }

    reset() {
        this.voltage = 0.0;
    }

    process(input) {
        const alpha = input >= this.voltage ? this.alphaRise : this.alphaFall;
        this.voltage += alpha * (input - this.voltage);
        return this.voltage;
    }
}

export class AtariAnalogFilter {
    constructor(sampleRate) {
        const lpCosine = Math.cos(2.0 * Math.PI * 15900.0 / sampleRate);
        const lpRoot = 2.0 - lpCosine;
        this.lpAlpha = lpRoot - Math.sqrt(lpRoot * lpRoot - 1.0);
        const hpWarp = Math.tan(Math.PI * 25.0 / sampleRate);
        this.hpAlpha = (1.0 - hpWarp) / (1.0 + hpWarp);
        this.lastLp = 0;
        this.lastHpIn = 0;
        this.lastHpOut = 0;
    }

    reset() {
        this.lastLp = 0;
        this.lastHpIn = 0;
        this.lastHpOut = 0;
    }
    
    process(input) {
        let lp = (1.0 - this.lpAlpha) * input + this.lpAlpha * this.lastLp;
        this.lastLp = lp;
        let hp = this.hpAlpha * (this.lastHpOut + lp - this.lastHpIn);
        this.lastHpIn = lp;
        this.lastHpOut = hp;
        return hp;
    }
}
