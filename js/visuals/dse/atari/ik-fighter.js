// === js/visuals/dse/atari/ik-fighter.js ===
// Der Kämpfer im Hof: Er wählt seine Bewegungen nach der Musik. Schwere Schläge bringen Sprünge und
// hohe Tritte, leichte einen Stoß oder Schritt; ohne Musik übt er Kata, im Afterglow verneigt er sich.
// Die Bilder dazu liegen in ik-fighter-sprites.js.

import { IK_SPRITE_FRAMES, drawCompiledSprite, drawFighterTrailingDetail, drawGroundShadow, drawStrikeSparks } from './ik-fighter-sprites.js';
import { clamp01 } from './atari-kit.js';

// dxTotal: Weg in Pixeln, peakHeight: Sprunghöhe, canCancelAt: ab diesem Anteil darf ein neuer Schlag
// die Bewegung ablösen. Die Zeiten passen zu 50 Bildern je Sekunde.
const MOVES = Object.freeze({
    IDLE: Object.freeze({
        tier: 0, air: false, canCancelAt: 0.0, peakHeight: 0, dxTotal: 0,
        frames: ['IDLE_0'], durations: [0.20]
    }),
    STEP_FORWARD: Object.freeze({
        tier: 0, air: false, canCancelAt: 0.25, peakHeight: 0, dxTotal: 12,
        frames: ['STEP_PASS', 'STEP_REACH', 'IDLE_2'], durations: [0.08, 0.10, 0.06]
    }),
    GLIDE_ADVANCE: Object.freeze({
        tier: 0, air: false, canCancelAt: 0.35, peakHeight: 0, dxTotal: 18,
        frames: ['STEP_PASS', 'STEP_REACH', 'STEP_PASS', 'IDLE_0'], durations: [0.08, 0.10, 0.08, 0.06]
    }),
    BOW_OPEN: Object.freeze({
        tier: 0, air: false, canCancelAt: 0.70, peakHeight: 0, dxTotal: 0,
        frames: ['BOW_READY', 'BOW_DEEP', 'BOW_READY', 'IDLE_0'], durations: [0.18, 0.34, 0.16, 0.12]
    }),
    BOW_CLOSE: Object.freeze({
        tier: 0, air: false, canCancelAt: 1.0, peakHeight: 0, dxTotal: 0,
        frames: ['BOW_READY', 'BOW_DEEP', 'BOW_READY'], durations: [0.20, 0.50, 0.40]
    }),
    JAB: Object.freeze({
        tier: 1, air: false, canCancelAt: 0.50, peakHeight: 0, dxTotal: 4,
        frames: ['JAB_CHAMBER', 'JAB_EXTEND', 'JAB_CHAMBER'], durations: [0.06, 0.12, 0.06]
    }),
    PARRY_HIGH: Object.freeze({
        tier: 1, air: false, canCancelAt: 0.45, peakHeight: 0, dxTotal: 0,
        frames: ['BLOCK_HIGH', 'IDLE_2'], durations: [0.16, 0.08]
    }),
    PARRY_LOW: Object.freeze({
        tier: 1, air: false, canCancelAt: 0.45, peakHeight: 0, dxTotal: 0,
        frames: ['BLOCK_LOW', 'IDLE_1'], durations: [0.16, 0.08]
    }),
    FRONT_KICK: Object.freeze({
        tier: 1, air: false, canCancelAt: 0.55, peakHeight: 0, dxTotal: 4,
        frames: ['KICK_CHAMBER', 'FRONT_KICK', 'KICK_CHAMBER'], durations: [0.06, 0.14, 0.06]
    }),
    ROUNDHOUSE: Object.freeze({
        tier: 2, air: false, canCancelAt: 0.58, peakHeight: 0, dxTotal: 8,
        frames: ['KICK_CHAMBER', 'ROUNDHOUSE_KICK', 'KICK_CHAMBER', 'IDLE_0'], durations: [0.06, 0.18, 0.08, 0.06]
    }),
    LOW_SWEEP: Object.freeze({
        tier: 2, air: false, canCancelAt: 0.62, peakHeight: 0, dxTotal: 9,
        frames: ['CROUCH_PREP', 'SWEEP_DROP', 'SWEEP_EXTEND', 'SWEEP_DROP'], durations: [0.06, 0.06, 0.18, 0.08]
    }),
    LUNGE_PUNCH: Object.freeze({
        tier: 2, air: false, canCancelAt: 0.58, peakHeight: 0, dxTotal: 11,
        frames: ['STEP_PASS', 'JAB_CHAMBER', 'LUNGE_PUNCH', 'STEP_REACH'], durations: [0.06, 0.04, 0.18, 0.08]
    }),
    HIGH_KICK: Object.freeze({
        tier: 3, air: false, canCancelAt: 0.65, peakHeight: 0, dxTotal: 5,
        frames: ['KICK_CHAMBER', 'HIGH_KICK_RISE', 'HIGH_KICK', 'HIGH_KICK_RISE', 'KICK_CHAMBER'],
        durations: [0.06, 0.06, 0.20, 0.06, 0.06]
    }),
    FLYING_KICK: Object.freeze({
        tier: 3, air: true, canCancelAt: 0.86, peakHeight: 15, dxTotal: 20,
        frames: ['CROUCH_PREP', 'JUMP_LAUNCH', 'FLYING_KICK', 'JUMP_LAUNCH', 'CROUCH_PREP'],
        durations: [0.06, 0.08, 0.24, 0.06, 0.06]
    }),
    SPLIT_KICK: Object.freeze({
        tier: 3, air: true, canCancelAt: 0.86, peakHeight: 16, dxTotal: 0,
        frames: ['CROUCH_PREP', 'JUMP_LAUNCH', 'SPLIT_KICK', 'JUMP_LAUNCH', 'CROUCH_PREP'],
        durations: [0.06, 0.08, 0.24, 0.06, 0.06]
    }),
    BACKFLIP: Object.freeze({
        tier: 3, air: true, canCancelAt: 0.88, peakHeight: 17, dxTotal: -17,
        frames: ['CROUCH_PREP', 'BACKFLIP_1', 'BACKFLIP_2', 'BACKFLIP_3', 'BACKFLIP_4', 'CROUCH_PREP'],
        durations: [0.06, 0.08, 0.08, 0.10, 0.08, 0.06]
    })
});

const secondsOf = (move) => move.durations.reduce((sum, seconds) => sum + seconds, 0);
const STRIKES = new Set(['JAB', 'LUNGE_PUNCH', 'FRONT_KICK', 'ROUNDHOUSE', 'HIGH_KICK', 'LOW_SWEEP', 'FLYING_KICK']);
const TURN = Math.PI * 2;

// Registernummern je Farbzeichen aus ik-fighter-sprites.js, 0 heißt unsichtbar. colors nennt die
// Register des Bildes: ink, skin, skinDark, hair, white, grey, red, blue, gold.
const outfits = {
    karateka: ({ ink, skin, skinDark, hair, white, grey, red }) => [
        0, ink, skin, skinDark, ink, hair, white, grey, white, grey, skin, skinDark, white, grey, ink, hair, red, ink, ink
    ],
    kaempferin: ({ ink, skin, skinDark, hair, white, grey, red, blue, gold }) => [
        0, ink, skin, skinDark, hair, skinDark, white, grey, skin, skinDark, red, skinDark, blue, ink, red, gold, hair, 0, 0
    ]
};

export class IkFighter {
    constructor(colors, random) {
        this.random = random;
        this.outfits = { karateka: outfits.karateka(colors), kaempferin: outfits.kaempferin(colors) };
        this.sparks = [colors.white, colors.gold];
        this.shadow = [colors.ink, colors.ground];
        this.style = null;
        this.reset(true);
    }

    // Beim Einblenden wird neu gelost, wer auftritt.
    reset(isStarting) {
        this.place = 0;                  // Ort im Hof von -1 bis 1
        this.facing = this.random() < 0.5 ? 1 : -1;
        this.jump = 0;
        this.sinceBeat = 2;
        this.idlePhase = 0;
        this.trailPhase = 0;
        this.time = 0;
        this.sparkAge = 1;
        this.sparkFrame = 'IDLE_0';
        this.moves = 0;
        this.hasBowed = false;
        this.style = this.random() < 0.5 ? 'karateka' : 'kaempferin';
        this.start(isStarting ? 'BOW_OPEN' : 'IDLE');
    }

    start(name) {
        this.name = name;
        this.move = MOVES[name];
        this.elapsed = 0;
        this.duration = secondsOf(this.move);
    }

    // Wählt eine Bewegung nach der Stärke des Schlags, der Rest ist Würfeln.
    choose(state, { level, count, tension }) {
        const isFemale = this.style === 'kaempferin';
        this.moves++;
        if (this.place > 0.8) this.facing = -1;
        else if (this.place < -0.8) this.facing = 1;
        else if (count > 0 && count % 8 === 0) this.facing = -this.facing;

        const roll = this.random();
        const parry = (this.moves & 1) === 0 ? 'PARRY_HIGH' : 'PARRY_LOW';
        if (level >= 3) {
            if (state === 'climax' || (state === 'buildup' && tension > 0.45)) {
                if (this.facing * this.place > -0.6 && roll < (isFemale ? 0.3 : 0.24)) return 'BACKFLIP';
                if (roll < (isFemale ? 0.58 : 0.46)) return 'SPLIT_KICK';
                return roll < 0.84 ? 'FLYING_KICK' : 'HIGH_KICK';
            }
            if (count > 0 && count % 4 === 0 && roll < 0.42) return 'SPLIT_KICK';
            return roll < 0.72 ? 'HIGH_KICK' : 'ROUNDHOUSE';
        }
        if (level === 2) {
            if (state === 'climax' && roll < 0.22) return 'FLYING_KICK';
            if (roll < (isFemale ? 0.44 : 0.32)) return 'ROUNDHOUSE';
            return roll < 0.68 ? 'LOW_SWEEP' : 'LUNGE_PUNCH';
        }
        if (state === 'buildup' || state === 'climax') {
            if (roll < 0.3) return 'FRONT_KICK';
            if (roll < 0.56) return 'JAB';
            return roll < 0.82 ? 'GLIDE_ADVANCE' : parry;
        }
        if (roll < 0.28) return 'JAB';
        if (roll < 0.56) return 'FRONT_KICK';
        return roll < 0.78 ? 'STEP_FORWARD' : parry;
    }

    // roam: Pixel, die er sich von der Mitte entfernen darf
    update(pace, voices, energy, roam) {
        const { dt, state, tension, impulse, level } = pace;
        this.time += dt;
        this.sinceBeat += dt;
        this.sparkAge = Math.min(1, this.sparkAge + dt);
        this.trailPhase = (this.trailPhase + dt * (5.5 + tension * 4.5 + voices.levels[2] * 5 + impulse * 6)) % TURN;
        const before = clamp01(this.elapsed / this.duration);
        this.react(state, level, before, pace, roam);

        const speed = { playing: 0.96, buildup: 1.08, climax: 1.18, afterglow: 0.65 }[state] ?? 0.96;
        this.elapsed += dt * speed;
        const share = clamp01(this.elapsed / this.duration);
        const eased = (value) => 1 - (1 - value) ** 2;
        if (this.move.dxTotal !== 0 && roam > 2) {
            const step = this.move.dxTotal * Math.max(0, eased(share) - eased(before)) * this.facing;
            this.place = Math.max(-0.95, Math.min(0.95, this.place + step / Math.max(16, roam)));
        }
        this.jump = this.move.air ? Math.sin(clamp01((share - 0.12) / 0.76) * Math.PI) * this.move.peakHeight : Math.max(0, this.jump - dt * 60);
        const keepsBowing = this.name === 'BOW_CLOSE' && (state === 'stopping' || state === 'afterglow');
        if (share >= 1 && this.name !== 'IDLE' && !keepsBowing) {
            this.start('IDLE');
            this.jump = 0;
        }
        this.frame = this.name === 'IDLE' ? this.rest(dt, state, voices, energy, impulse) : this.frameNow();
    }

    react(state, level, share, pace, roam) {
        const isGrounded = this.jump <= 0.1;
        if (state === 'stopping') {
            if (isGrounded && this.name !== 'BOW_CLOSE') this.start('BOW_CLOSE');
            return;
        }
        if (state === 'afterglow') {
            if (this.name === 'BOW_CLOSE' && share >= 1) this.start('IDLE');
            else if (isGrounded && !this.hasBowed && this.name !== 'BOW_CLOSE') {
                this.start('BOW_CLOSE');
                this.hasBowed = true;
            }
            return;
        }
        this.hasBowed = false;
        if (state === 'starting') return;
        if (level > 0) {
            this.sinceBeat = 0;
            const isFree = ['IDLE', 'STEP_FORWARD', 'GLIDE_ADVANCE', 'BOW_OPEN'].includes(this.name);
            if (!isFree && share < this.move.canCancelAt) return;
            this.start(this.choose(state, pace));
            if (level < 3 || state === 'playing') return;
            this.sparkAge = 0;
            this.sparkFrame = this.move.frames[this.move.frames.length >> 1];
        } else if (this.name === 'IDLE' && this.sinceBeat > 0.68 && roam > 14) {
            if (this.place > 0.78) this.facing = -1;
            else if (this.place < -0.78) this.facing = 1;
            this.start(state === 'playing' ? 'STEP_FORWARD' : 'GLIDE_ADVANCE');
            this.sinceBeat = 0.22;
        }
    }

    frameNow() {
        const { frames, durations } = this.move;
        let end = 0;
        for (let i = 0; i < frames.length; i++) {
            end += durations[i];
            if (this.elapsed <= end) return frames[i];
        }
        return frames[frames.length - 1];
    }

    // In den Pausen federt er im Takt oder übt Kata.
    rest(dt, state, voices, energy, impulse) {
        const isCalm = state === 'afterglow';
        this.idlePhase = (this.idlePhase + dt * (isCalm ? 1.8 : 3.4 + energy * 3 + voices.levels[0] * 2.2)) % TURN;
        const bounce = Math.sin(this.idlePhase);
        if (isCalm) return bounce > 0.15 ? 'ZEN_KATA_B' : 'ZEN_KATA_A';
        if (this.sinceBeat > 1.35 && state !== 'stopping') {
            const kata = (this.time * (0.65 + energy * 0.45)) % 4;
            if (kata > 2.6 && voices.levels[1] > 0.25) return 'ZEN_KATA_B';
            if (kata > 1.8) return 'ZEN_KATA_A';
        }
        if (bounce < -0.35) return 'IDLE_1';
        return bounce > 0.45 && (voices.levels[0] > 0.35 || impulse > 0.2) ? 'IDLE_2' : 'IDLE_0';
    }

    // brush malt Registernummern wie ein Canvas-Kontext Farben; ground: Standlinie, minY: Ende des Hofs
    paint(brush, x, ground, scale, width, height, minY, { impulse }, whip) {
        const colors = this.outfits[this.style];
        const nudge = STRIKES.has(this.name) ? impulse * 2 * scale * this.facing : 0;
        const left = Math.floor(x + nudge);
        const foot = Math.floor(ground - this.jump * scale);
        const frame = IK_SPRITE_FRAMES[this.frame];
        drawGroundShadow(brush, left, ground, this.jump, scale, width, height, minY, ...this.shadow);
        drawCompiledSprite(brush, frame, colors, left, foot, this.facing, scale, width, height);
        const swing = impulse + whip + (this.jump > 0 ? 0.5 : 0);
        drawFighterTrailingDetail(brush, this.style, frame, colors, left, foot, this.facing, scale, this.trailPhase, swing, width, height);
        drawStrikeSparks(brush, IK_SPRITE_FRAMES[this.sparkFrame], left, foot, this.facing, scale, this.sparkAge, ...this.sparks, width, height);
    }
}
