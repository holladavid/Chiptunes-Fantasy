// === js/app/museum-tour.js ===
// Drehbuch des geführten Rundgangs: was zu welcher Sekunde auf der Bühne steht. Reine Funktionen; wann die
// Zeit vergeht und was damit geschieht, entscheidet museum.js.

// Jede Szene bewegt den Schieber in der Zeit glide zu split. Danach steht er, damit man hinsehen kann.
// caption: Text aus js/content/exhibits.js, null zeigt nur den Titel
const SCENES = [
    { caption: null, seconds: 4, mode: 'compare', split: 1, glide: 0 },
    { caption: 'look', seconds: 9, mode: 'compare', split: 1, glide: 0 },
    { caption: 'compare', seconds: 12, mode: 'compare', split: 0.5, glide: 2 },
    { caption: 'xray', seconds: 15, mode: 'xray', split: 0.3, glide: 3 },
    { caption: 'origin', seconds: 10, mode: 'compare', split: 0, glide: 0 }
];

export const SECONDS_PER_EXHIBIT = SCENES.reduce((sum, { seconds }) => sum + seconds, 0);

const ease = (share) => share * share * (3 - 2 * share);

// Bewegung des Schiebers: Wer neu in eine Ansicht kommt, sieht zuerst nur ihre linke Seite.
export function glideTo(split, glide, time, from = 1) {
    return time >= glide ? split : from + (split - from) * ease(time / glide);
}

// null, wenn der Rundgang mit diesem Exponat fertig ist
export function sceneAt(time) {
    let start = 0;
    for (const { caption, seconds, mode, split, glide } of SCENES) {
        if (time < start + seconds) return { caption, mode, split: glideTo(split, glide, time - start) };
        start += seconds;
    }
    return null;
}
