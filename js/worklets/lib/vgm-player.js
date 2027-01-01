// Spielt VGM-Mitschnitte des YM2149: Jeder Schreibzugriff steht mit seiner Zeit in der Datei, in 1/44100 s.

import { actualYmClock } from './atari-timing.js';
import { YmWriteMeter } from './ym-write-meter.js';

const VGM_RATE = 44_100;
const PREROLL_TICKS = 1.5 * VGM_RATE;
const MOST_COMMANDS_AT_ONCE = 1_000_000;

export class VgmPlaybackError extends Error {
    constructor(code, message) {
        super(message);
        this.name = 'VgmPlaybackError';
        this.code = code;
    }
}

export class VgmPlayer {
    constructor(msg, queue) {
        const { track } = msg;
        if (!(track?.data instanceof Uint8Array)) throw new TypeError('VGM bytes are required');
        this.queue = queue;
        this.data = track.data;
        this.dataOffset = track.dataOffset;
        this.loopOffset = track.loopOffset ?? null;
        this.loopPosition = track.loopSample ?? null;
        this.length = track.totalSamples || track.length;
        this.clockHz = actualYmClock(track.masterClock);
        this.clocksPerTick = this.clockHz / VGM_RATE;
        this.writeMeter = new YmWriteMeter();
        this.rewind();
    }

    get canSeek() { return true; }

    rewind() {
        this.offset = this.dataOffset;
        this.position = 0;      // Zeit im Stück
        this.startClock = 0;    // Takt des Chips, an dem position 0 war
        this.finished = false;
    }

    // Liest vom Anfang bis kurz vor das Ziel und merkt sich nur, was zuletzt in jedem Register stand.
    seekTo(target) {
        this.rewind();
        const start = Math.max(0, Math.min(target, this.length) - PREROLL_TICKS);
        const registers = this.skipTo(start);
        this.startClock = -this.position * this.clocksPerTick;
        for (let register = 0; register < 16; register++) if (registers[register] >= 0) this.queue.add(0, register, registers[register]);
        return Math.max(0, target - this.position) * this.clocksPerTick;
    }

    // Wie runCommand, nur ohne Umwege: Bis ans Ende eines langen Stücks sind es Millionen Befehle.
    skipTo(start) {
        const { data } = this;
        const registers = new Int16Array(16).fill(-1);
        let { offset, position } = this;
        while (position < start) {
            const command = data[offset];
            if (command === 0xA0) {
                registers[data[offset + 1] & 15] = data[offset + 2];
                offset += 3;
            } else if ((command & 0xF0) === 0x70) {
                position += (command & 15) + 1;
                offset++;
            } else if (command === 0x61) {
                position += data[offset + 1] | data[offset + 2] << 8;
                offset += 3;
            } else if (command === 0x62 || command === 0x63) {
                position += command === 0x62 ? VGM_RATE / 60 : VGM_RATE / 50;
                offset++;
            } else {
                break; // Ende oder Fehler: das klärt runCommand
            }
        }
        this.offset = offset;
        this.position = position;
        return registers;
    }

    runTo(end) {
        const write = (register, value) => {
            this.queue.add(this.startClock + this.position * this.clocksPerTick, register, value);
            this.writeMeter.note(register, value);
        };
        let lastPosition = this.position, commands = 0;
        while (!this.finished && this.startClock + this.position * this.clocksPerTick < end) {
            this.runCommand(write);
            if (this.position !== lastPosition) commands = 0;
            else if (++commands > MOST_COMMANDS_AT_ONCE) throw new VgmPlaybackError('ZERO_TIME_LOOP', 'VGM-Schleife ohne Zeitfortschritt erkannt.');
            lastPosition = this.position;
        }
    }

    readByte() {
        if (this.offset >= this.data.length) throw new VgmPlaybackError('TRUNCATED_STREAM', 'VGM-Datenstrom endet unerwartet.');
        return this.data[this.offset++];
    }

    runCommand(write) {
        const command = this.readByte();
        if (command === 0xA0) {
            const register = this.readByte();
            write(register, this.readByte());
        } else if (command === 0x61) {
            this.position += this.readByte() | this.readByte() << 8;
        } else if (command === 0x62) {
            this.position += VGM_RATE / 60;
        } else if (command === 0x63) {
            this.position += VGM_RATE / 50;
        } else if (command >= 0x70 && command <= 0x7F) {
            this.position += (command & 15) + 1;
        } else if (command === 0x66) {
            this.loop();
        } else {
            throw new VgmPlaybackError('UNSUPPORTED_COMMAND', `Nicht unterstützter VGM-Befehl 0x${command.toString(16).padStart(2, '0')}.`);
        }
    }

    loop() {
        if (this.loopOffset === null || this.loopPosition === null) {
            this.finished = true;
            this.position = this.length;
            return;
        }
        this.offset = this.loopOffset;
        this.startClock += (this.position - this.loopPosition) * this.clocksPerTick;
        this.position = this.loopPosition;
    }

    describeEffects(visualizer) { this.writeMeter.describeEffects(visualizer); }

    report() {
        return { isSndh: false, isVgm: true, timerSource: 'VGM', timerHz: VGM_RATE, masterClock: this.clockHz };
    }
}
