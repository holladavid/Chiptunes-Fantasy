// === js/app/telemetry.js ===
// Nimmt die Nachrichten der Audio-Worklets entgegen: Registerbilder (Float32Array, bis zu
// 100-mal je Sekunde, deshalb ohne neue Objekte), Technik-Telemetrie, Fehler und das Stückende.

import { isStoredLoopTransition, readVisualSnapshotAudioFrame } from '../audio/playback-timing.js';
import { isSndhTrack, isVgmTrack } from '../audio/sndh-track.js';
import { byId } from './dom.js';
import { setMediaPlaybackState } from './media-controls.js';
import { hasMuseumTrack, latchBinaryBadge, setBinaryLive, syncBinaryAnalysisDOM } from './museum-panel.js';
import { setPlaybackState } from './playback-view.js';
import { state, visualSnapshotQueue } from './state.js';

const SYSTEM_BY_ID = ['c64', 'amiga', 'atari'];
const REGISTER_COUNT = 33;
const TRACK_CHANGE_GUARD_MILLISECONDS = 2000;

let onTrackEnd = () => {};

export function setTrackEndListener(listener) {
    onTrackEnd = listener;
}

// --- Technik-Telemetrie: Zeitquelle, Position und benutzte Effekte für die Binary Analysis ---

const AMIGA_EFFECT_BADGES = [
    [32, 1 << 0, 'LED E0x'],
    [64, 1 << 1, 'CIA BPM'],
    [128, 1 << 2, 'SPD MOD'],
    [1, 1 << 3, 'ARP 0xy'],
    [8, 1 << 4, '9xx OFFS'],
    [2, 1 << 5, 'PORTA'],
    [4, 1 << 6, 'VIB/TREM']
];

const twoDigits = (value) => String(value).padStart(2, '0');

function applySidTelemetry(msg) {
    const speed = msg.vbiHz > 0 ? Math.round((msg.timerHz / msg.vbiHz) * 10) / 10 : 1;
    const speedText = speed >= 1.4 ? ` · ${Number.isInteger(speed) ? speed : speed.toFixed(1)}×` : '';
    const latchText = msg.ciaLatch > 0 ? ` · $${msg.ciaLatch.toString(16).toUpperCase().padStart(4, '0')}` : '';
    setBinaryLive({ timr: `${msg.timerSource} ${msg.timerHz.toFixed(1)} Hz${speedText}${latchText}` });

    let added = false;
    if (speed >= 1.5) added = latchBinaryBadge(1 << 8, 'MULTI-SPEED') || added;
    if (msg.psidRateHz > 0) added = latchBinaryBadge(1 << 9, `PSID ${(msg.psidRateHz / 1000).toFixed(1)}kHz`) || added;
    else if (msg.d418RateHz >= 500) added = latchBinaryBadge(1 << 10, `$D418 ${(msg.d418RateHz / 1000).toFixed(1)}kHz`) || added;
    return added;
}

function applyPaulaTelemetry(msg) {
    const isCoso = msg.bpm === 0;
    const filt = `4.42k RC · ${msg.ledFilterOn ? 'LED 3.09k ON' : 'LED OFF'}${msg.filterModeState > 0 ? ' [OVR]' : ''}`;
    if (isCoso) {
        setBinaryLive({ filt, timr: `COSO/HIP ${msg.timerHz || msg.tickHz} Hz` });
    } else {
        setBinaryLive({ filt, timr: `${msg.bpm} BPM · ${msg.tickHz.toFixed(1)} Hz (CIA) · SPD ${msg.speed}` });
        if (msg.songLength > 0) {
            const patterns = state.trackData?.metadata?.patternCount || '?';
            setBinaryLive({ pos: `POS ${twoDigits(msg.order + 1)}/${twoDigits(msg.songLength)} · ${patterns} PAT` });
        }
    }

    let added = false;
    for (const [effect, bit, label] of AMIGA_EFFECT_BADGES) {
        if ((msg.effectsMask || 0) & effect) added = latchBinaryBadge(bit, label) || added;
    }
    return added;
}

function applyYmTelemetry(msg) {
    if (!msg.isSndh) {
        setBinaryLive({ timr: `${msg.timerSource} ${msg.timerHz} Hz · ${(msg.masterClock / 1_000_000).toFixed(2)} MHz` });
        return false;
    }
    const timers = msg.auxActiveStr;
    setBinaryLive({ timr: `${msg.timerSource} ${msg.timerHz.toFixed(1)} Hz${timers ? ` · ${timers}` : ''}` });
    return Boolean(timers) && latchBinaryBadge(1 << 8, `MFP ${timers}`);
}

const TELEMETRY_HANDLERS = { c64: applySidTelemetry, amiga: applyPaulaTelemetry, atari: applyYmTelemetry };

function handleTelemetry(msg) {
    if (msg.system !== state.activeSystem) return;
    syncBinaryAnalysisDOM(TELEMETRY_HANDLERS[msg.system](msg));
}

// --- Registerbild ---

let ledElement = null;
let ledOverrideElement = null;
let lastLedState = -99;
let lastOverrideState = -99;

// Die Power-LED im Lab Mode zeigt den Filter; ihr Element entsteht mit dem HUD immer wieder neu.
function syncAmigaLed(ledState, isOverridden) {
    if (!ledElement?.isConnected) {
        ledElement = byId('amiga-led-pwr');
        lastLedState = -99;
    }
    if (ledElement && lastLedState !== ledState) {
        lastLedState = ledState;
        const isOn = ledState === 1;
        ledElement.classList.toggle('on', isOn);
        ledElement.style.background = isOn ? '#ff0000' : (ledState === 0 ? '#440000' : '');
        ledElement.style.boxShadow = isOn ? '0 0 8px #ff0000' : 'none';
    }

    if (!ledOverrideElement?.isConnected) {
        ledOverrideElement = byId('amiga-led-override');
        lastOverrideState = -99;
    }
    if (ledOverrideElement && lastOverrideState !== isOverridden) {
        lastOverrideState = isOverridden;
        ledOverrideElement.style.display = isOverridden ? 'block' : 'none';
    }
}

export function hideAmigaLedOverride() {
    const element = byId('amiga-led-override');
    if (element) element.style.display = 'none';
}

function latchSidTechniques(regs) {
    let added = false;
    for (let voice = 0; voice < 3; voice++) {
        const control = regs[voice * 7 + 4];
        const waveform = control & 0xF0;
        // Mehr als ein Wellenform-Bit: der SID verknüpft die Ausgänge.
        if ((waveform & (waveform - 1)) !== 0) added = latchBinaryBadge(1 << 0, 'WIRE-AND') || added;
    }
    for (let voice = 0; voice < 3; voice++) {
        if (regs[voice * 7 + 4] & 2) added = latchBinaryBadge(1 << 1, 'HARD-SYNC') || added;
    }
    for (let voice = 0; voice < 3; voice++) {
        if (regs[voice * 7 + 4] & 4) added = latchBinaryBadge(1 << 2, 'RING-MOD') || added;
    }
    if (regs[24] & 0x80) added = latchBinaryBadge(1 << 3, '3OFF-MOD') || added;
    if (regs[25] > 2) added = latchBinaryBadge(1 << 4, '$D418 DIGI') || added;
    if (regs[26]) added = latchBinaryBadge(1 << 5, 'PLAYSID DMA') || added;
    return added;
}

function latchYmTechniques(regs) {
    const envelopePeriod = (regs[12] << 8) | regs[11];
    const envelopeOn = ((regs[8] | regs[9] | regs[10]) & 0x10) !== 0;
    const envelopeHz = envelopePeriod > 0 ? 2000000 / (256 * envelopePeriod) : 0;
    let added = false;
    if (envelopeOn && envelopeHz >= 35) added = latchBinaryBadge(1 << 0, 'SYNC-BUZZER') || added;
    if (envelopeOn) added = latchBinaryBadge(1 << 1, '5-BIT HEG') || added;
    if ((regs[7] & 0x38) !== 0x38) added = latchBinaryBadge(1 << 2, '17B LFSR') || added;
    return added;
}

function copyRegisters(view, systemId) {
    if (!state.currentChipRegs) state.currentChipRegs = new Uint8Array(REGISTER_COUNT);
    const regs = state.currentChipRegs;
    for (let i = 0; i < 32; i++) regs[i] = view[4 + i];

    if (systemId === 0) {
        regs[29] = Math.round(view[33]); // Chiptemperatur
        state.sidRegisterWriteRate = view[37] || 0;
        for (let voice = 0; voice < 3; voice++) regs[30 + voice] = view[38 + voice] || 0;
    } else if (systemId === 1) {
        regs[29] = Math.round(view[33]); // LED-Filter
        regs[30] = Math.round(view[38]); // Übersteuerung per Lab Mode
        regs[31] = Math.round(view[39] || 0);
        syncAmigaLed(Math.round(view[33]), Math.round(view[38]) > 0);
    } else {
        regs[30] = Math.round(view[38]);
        regs[31] = view[39];
    }
    return regs;
}

function checkTrackEnd() {
    const { trackData, previousFrame, lastKnownFrame } = state;
    if (!state.isPlaying || !(trackData.length > 0)) return;
    const wrapped = previousFrame > trackData.length - 20 && lastKnownFrame < 10;
    if (!wrapped || isStoredLoopTransition(previousFrame, lastKnownFrame, trackData)) return;
    if (performance.now() - state.lastTrackChangeTime <= TRACK_CHANGE_GUARD_MILLISECONDS) return;
    state.lastTrackChangeTime = performance.now();
    onTrackEnd();
}

function handleRegisterFrame(view) {
    const systemId = view[0];
    if (SYSTEM_BY_ID[systemId] !== state.activeSystem) return; // Nachzügler eines inaktiven Kerns

    state.currentOscValue = view[3];
    for (let channel = 0; channel < state.channelVolumes.length; channel++) {
        state.channelVolumes[channel] = state.isPlaying ? view[34 + channel] : 0;
    }
    const regs = copyRegisters(view, systemId);

    if (state.isPlaying) {
        if (hasMuseumTrack()) {
            const added = systemId === 0 ? latchSidTechniques(regs) : (systemId === 2 && latchYmTechniques(regs));
            if (added) syncBinaryAnalysisDOM(true);
        }
        visualSnapshotQueue.push(
            regs,
            state.channelVolumes,
            state.playbackSessionId,
            readVisualSnapshotAudioFrame(view),
            systemId === 0 ? state.sidRegisterWriteRate : 0
        );
    }

    state.previousFrame = state.lastKnownFrame;
    state.lastKnownFrame = view[2];
    checkTrackEnd();
}

// --- Fehler und Digidrum-Lampe ---

function handlePlaybackError({ code, message }) {
    if (!isSndhTrack(state.trackData) && !isVgmTrack(state.trackData)) return;
    state.isPlaying = false;
    state.channelVolumes.fill(0);
    setMediaPlaybackState('paused');
    setPlaybackState('error', `${code || 'ATARI_PLAYBACK_FAILED'} · ${message || 'Atari-Wiedergabe angehalten'}`);
}

let drumLampTimer = null;

function flashDrumLamp(message) {
    const lamp = byId('hud-digi-led');
    const label = byId('digi-g-val');
    if (state.isEcoMode || !lamp || !label) return;

    const drum = message.match(/Drum (\d+)/);
    label.innerText = drum ? `SMP #${drum[1]}` : 'TRIG';
    label.style.color = '#ffffff';
    label.style.textShadow = '0 0 10px #ffffff';
    lamp.style.background = '#ff0000';
    lamp.style.boxShadow = '0 0 12px #ff0000';

    clearTimeout(drumLampTimer);
    drumLampTimer = setTimeout(() => {
        lamp.style.background = '#440000';
        lamp.style.boxShadow = 'none';
        label.style.color = '';
        label.style.textShadow = 'none';
        label.innerText = '--';
    }, 120);
}

export function handleWorkletMessage({ data }) {
    if (data instanceof Float32Array) handleRegisterFrame(data);
    else if (data?.type === 'TRACK_TELEMETRY') handleTelemetry(data);
    else if (data?.type === 'PLAYBACK_ERROR') handlePlaybackError(data);
    else if (data?.type === 'DEBUG') flashDrumLamp(data.msg);
    else if (data?.type === 'LAB_LOG') console.log(data.msg);
}
