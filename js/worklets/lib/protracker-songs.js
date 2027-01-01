// Findet die Lieder eines Moduls. Spielemusik steckt oft mehrfach in einer Datei: Jedes Lied springt am Ende
// an seinen Anfang zurück, und das Spiel wählt, an welcher Position es beginnt.

import { ProTrackerPlayer } from './protracker-player.js';

const MINIMUM_SECONDS = 10; // darunter sind es Warteschleifen und Signaltöne
const LONGEST_TICKS = 50 * 3600;

const SILENT_CHANNEL = { startDMA() {}, stopDMA() {}, writeLC() {}, writeLEN() {}, writePER() {}, writeVOL() {} };

// Dauer bis zur ersten Wiederholung in Fünfzigstelsekunden und die Positionen, die dabei vorkamen
export function measureSong(module, startOrder = 0) {
    const player = new ProTrackerPlayer(module, [SILENT_CHANNEL, SILENT_CHANNEL, SILENT_CHANNEL, SILENT_CHANNEL], startOrder);
    const orders = new Set();
    let frames = 0;
    for (let tick = 0; tick < LONGEST_TICKS; tick++) {
        player.run();
        while (player.stage !== 0) player.run();
        if (player.passes > 0) break;
        frames = player.position;
        orders.add(player.playedOrder);
    }
    return { order: startOrder, frames, orders };
}

export function findSongs(module) {
    const songs = [];
    const seen = new Set();
    for (let order = 0; order < module.songLength; order++) {
        if (seen.has(order)) continue;
        const { frames, orders } = measureSong(module, order);
        const joinsKnownSong = [...orders].some(played => seen.has(played)); // nur ein anderer Einstieg
        for (const played of orders) seen.add(played);
        if (!joinsKnownSong) songs.push({ order, frames });
    }
    const tunes = songs.filter(({ frames }) => frames >= MINIMUM_SECONDS * 50);
    return tunes.length > 0 ? tunes : songs.slice(0, 1);
}
