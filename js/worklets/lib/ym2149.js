// Der digitale Teil des YM2149: drei Rechtecke, Rauschen, Hüllkurve und Mischer. Alles im Chip ändert sich nur
// alle acht Takte; tick() rechnet einen solchen Schritt. Schreiben darf man jederzeit.

export const CLOCKS_PER_TICK = 8;
const REGISTER_MASKS = Uint8Array.of(255, 15, 255, 15, 255, 15, 31, 255, 31, 31, 31, 255, 255, 15, 255, 255);

export class Ym2149 {
    constructor() {
        this.regs = new Uint8Array(16);
        this.levels = new Uint8Array(3); // Stufe 0 bis 31, die jede Stimme gerade ausgibt
        this.reset();
    }

    reset() {
        this.regs.fill(0);
        this.levels.fill(0);
        this.periodA = this.periodB = this.periodC = this.periodNoise = this.periodEnvelope = 1;
        this.countA = this.countB = this.countC = this.countNoise = this.countEnvelope = 0;
        this.toneA = this.toneB = this.toneC = 1;
        this.isNoiseTick = false;       // das Rauschen läuft mit halbem Tempo
        this.shiftRegister = 1;
        this.noise = 1;
        this.envelopePosition = 0;      // 0 bis 31 erster Durchlauf, danach wiederholt sich 32 bis 95
        this.envelope = 0;
        this.updateEnvelope();
        this.updateLevels();
    }

    read(register) { return this.regs[register & 15]; }

    write(register, value) {
        register &= 15;
        const { regs } = this;
        regs[register] = value & REGISTER_MASKS[register];
        switch (register) {
            case 0: case 1: this.periodA = (regs[1] << 8 | regs[0]) || 1; break;
            case 2: case 3: this.periodB = (regs[3] << 8 | regs[2]) || 1; break;
            case 4: case 5: this.periodC = (regs[5] << 8 | regs[4]) || 1; break;
            case 6: this.periodNoise = regs[6] || 1; break;
            case 11: case 12: this.periodEnvelope = (regs[12] << 8 | regs[11]) || 1; break;
            case 13:
                this.envelopePosition = 0;
                this.countEnvelope = 0;
                this.updateEnvelope();
                this.updateLevels();
                break;
            default: this.updateLevels();
        }
    }

    // Formen 8 bis 15 wiederholen sich, drehen um oder halten; 0 bis 7 enden immer bei null.
    updateEnvelope() {
        const shape = this.regs[13], position = this.envelopePosition;
        const step = position & 31, isRising = (shape & 4) !== 0;
        if (position < 32) {
            this.envelope = isRising ? step : 31 - step;
        } else if ((shape & 8) === 0) {
            this.envelope = 0;
        } else {
            const isAlternating = (shape & 2) !== 0;
            if (shape & 1) this.envelope = isRising !== isAlternating ? 31 : 0;
            else this.envelope = isRising !== (isAlternating && position < 64) ? step : 31 - step;
        }
    }

    updateLevels() {
        const { regs, noise, levels, envelope } = this;
        const mixer = regs[7];
        levels[0] = (mixer & 1 | this.toneA) & (mixer >> 3 & 1 | noise) ? (regs[8] & 16 ? envelope : 2 * regs[8] + 1) : 0;
        levels[1] = (mixer >> 1 & 1 | this.toneB) & (mixer >> 4 & 1 | noise) ? (regs[9] & 16 ? envelope : 2 * regs[9] + 1) : 0;
        levels[2] = (mixer >> 2 & 1 | this.toneC) & (mixer >> 5 & 1 | noise) ? (regs[10] & 16 ? envelope : 2 * regs[10] + 1) : 0;
    }

    tick() {
        let hasChanged = false;
        if (++this.countA >= this.periodA) {
            this.countA = 0;
            this.toneA ^= 1;
            hasChanged = true;
        }
        if (++this.countB >= this.periodB) {
            this.countB = 0;
            this.toneB ^= 1;
            hasChanged = true;
        }
        if (++this.countC >= this.periodC) {
            this.countC = 0;
            this.toneC ^= 1;
            hasChanged = true;
        }
        this.isNoiseTick = !this.isNoiseTick;
        if (!this.isNoiseTick && ++this.countNoise >= this.periodNoise) {
            this.countNoise = 0;
            const { shiftRegister } = this;
            this.noise = shiftRegister & 1;
            this.shiftRegister = shiftRegister >> 1 | ((shiftRegister ^ shiftRegister >> 3) & 1) << 16;
            hasChanged = true;
        }
        if (++this.countEnvelope >= this.periodEnvelope) {
            this.countEnvelope = 0;
            if (++this.envelopePosition >= 96) this.envelopePosition = 32;
            this.updateEnvelope();
            hasChanged = true;
        }
        if (hasChanged) this.updateLevels();
    }
}
