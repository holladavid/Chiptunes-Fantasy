// Künstliche Musik für Tests und Bilder der Demo-Effekte. Läuft auch im Browser (tools/book-screenshots.mjs).
const BEAT_SECONDS = 0.48;

// Musik mit einem Schlag alle beatSeconds, dessen Hüllkurve abklingt wie beim echten Scene DJ
export function musicAt(t, { state = 'playing', beatSeconds = BEAT_SECONDS, strength = 0.9, smooth = [0.7, 0.5, 0.6, 0.4], system = 'c64' } = {}) {
    const beat = Math.floor(t / beatSeconds + 1e-6);
    const since = t - beat * beatSeconds;
    const envelope = Math.exp(-since * 15);
    return {
        system,
        energy: 0.6,
        pulse: envelope,
        beat: [envelope],
        beatImpulse: [envelope * strength],
        beatStarted: since < 0.0199,
        beatCount: beat + 1,
        beatStrength: strength,
        beatLevel: strength < 1 / 3 ? 1 : (strength < 2 / 3 ? 2 : 3),
        smooth,
        tensionPct: { starting: 0.2, playing: 0.35, buildup: 0.7, climax: 1, afterglow: 0.2, stopping: 0.2 }[state],
        isClimaxLocked: state === 'climax'
    };
}

export const silence = { energy: 0, pulse: 0, beat: [0], beatImpulse: [0], beatStarted: false, beatCount: 0, beatStrength: 0, beatLevel: 0, smooth: [0, 0, 0, 0], tensionPct: 0.3 };
