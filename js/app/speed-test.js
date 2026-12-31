// === js/app/speed-test.js ===
// Leistungstest: spielt auf dem Gerät des Nutzers jeden aufwendigen Klangkern mit einem Stück der
// Sammlung samt Demo-Effekten an und misst Rechenzeit, Aussetzer und Bildrate. Er benutzt dieselben
// Wege wie die Bedienung, damit er die App misst und nicht einen Nachbau.

import { getAudioContext, startPerformanceProbe } from '../audio/audio-controller.js';
import { describePicture, formatReport, summarizeAudio, summarizeFrames, summarizeVerdict } from '../audio/performance-check.js';
import { SpeedTestPanel } from '../ui/speed-test-panel.js';
import { workletRegistry } from '../worklets/registry.js';
import { getCoreChoice, restoreCoreChoice, switchCore } from './cores.js';
import { byId } from './dom.js';
import { SPEED_TEST_STEPS } from './speed-test-steps.js';
import { toggleEcoMode } from './stage.js';
import { getTracks, state, ui } from './state.js';
import { switchSystem, whenSystemSettled } from './system-switch.js';
import { requestPause, selectAndPlayTrack } from './track-loader.js';

const SETTLE_SECONDS = 3; // Kern laden und warmlaufen lassen; playbackStats hinkt bis zu 1 s nach
const MEASURE_SECONDS = 6;
const LOAD_TIMEOUT_SECONDS = 20;
const CANCELLED = 'CANCELLED';
const PLAYBACK_CHANGED = 'PLAYBACK CHANGED DURING THE TEST';
const ESTIMATE_NOTE = 'THIS BROWSER DOES NOT COUNT DROPOUTS. SHORT ONES CAN GO UNNOTICED HERE.';

const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

let panel = null;
let isRunning = false;
let stopReason = '';
let report = '';
let expectedTrack = -1;
let frameTimes = null;
let frameWork = [];

function readPlaybackStats() {
    const stats = getAudioContext()?.playbackStats;
    return stats ? { underrunDuration: stats.underrunDuration, underrunEvents: stats.underrunEvents } : null;
}

// Wechselt jemand mitten im Test das Stück oder verdeckt die Seite, wäre der Messwert wertlos.
function assertUndisturbed() {
    if (stopReason) throw new Error(stopReason);
    if (state.currentTrackIndex !== expectedTrack || !state.isPlaying) throw new Error(PLAYBACK_CHANGED);
}

async function waitUndisturbed(seconds, onTick) {
    const end = performance.now() + seconds * 1000;
    while (performance.now() < end) {
        await wait(0.2);
        assertUndisturbed();
        onTick(1 - Math.max(0, end - performance.now()) / (seconds * 1000));
    }
}

async function waitUntilLoaded(track) {
    for (let i = 0; i < LOAD_TIMEOUT_SECONDS * 5 && state.playbackState === 'loading' && !stopReason; i++) await wait(0.2);
    if (state.playbackState === 'error') throw new Error(`COULD NOT PLAY ${track}`);
    assertUndisturbed();
}

async function playStep({ system, core, track, isSelectable }) {
    if (state.activeSystem !== system) await switchSystem(system);
    const index = getTracks().findIndex(({ path }) => path === track);
    if (state.currentTrackIndex !== index || expectedTrack !== index) {
        expectedTrack = index;
        await selectAndPlayTrack(index);
    }
    await waitUntilLoaded(track);

    // Erst jetzt den Kern wechseln: Das Stück entscheidet mit, welche Kerne passen.
    const coreIndex = workletRegistry[system].findIndex(({ id }) => id === core);
    if (isSelectable && getCoreChoice()[system] !== coreIndex) await switchCore(coreIndex);
    await waitUntilLoaded(track);
}

async function measureStep(step, showProgress) {
    await playStep(step);
    await waitUndisturbed(SETTLE_SECONDS, (done) => showProgress(done * 0.3));

    const windows = [];
    const statsBefore = readPlaybackStats();
    const stopProbe = startPerformanceProbe((values) => windows.push(values));
    frameTimes = [];
    frameWork = [];
    requestAnimationFrame(recordFrame);
    try {
        await waitUndisturbed(MEASURE_SECONDS, (done) => showProgress(0.3 + done * 0.7));
    } finally {
        stopProbe();
    }
    const times = frameTimes;
    frameTimes = null;
    if (windows.length < 2) throw new Error('THE AUDIO THREAD SENT NO VALUES');
    return {
        name: step.name,
        core: step.core,
        ...summarizeAudio(windows, statsBefore, readPlaybackStats()),
        ...summarizeFrames(times, frameWork)
    };
}

// Eine Nachricht an sich selbst kommt erst an, wenn der Hauptthread dieses Bild fertig hat.
const frameDone = new MessageChannel();
frameDone.port1.onmessage = ({ data: startedAt }) => frameWork.push(performance.now() - startedAt);

function recordFrame(time) {
    if (!frameTimes) return;
    frameTimes.push(time);
    frameDone.port2.postMessage(time); // Bildbeginn, damit auch die Bühne mitzählt, die vor dieser Funktion zeichnet
    requestAnimationFrame(recordFrame);
}

function describeGraphics() {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'no WebGL';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
}

async function describeDevice() {
    const context = getAudioContext();
    const canvas = byId('demo-canvas');
    const milliseconds = (seconds) => (Number.isFinite(seconds) ? `${Math.round(seconds * 1000)} ms` : null);
    const device = {
        browser: navigator.userAgent,
        'processor cores': navigator.hardwareConcurrency,
        'sample rate': `${context.sampleRate} Hz`,
        'audio buffer': milliseconds(context.baseLatency),
        'output latency': milliseconds(context.outputLatency),
        stage: `${canvas.width} x ${canvas.height}`,
        graphics: describeGraphics()
    };
    try {
        const details = await navigator.userAgentData?.getHighEntropyValues(['model', 'platformVersion']);
        if (details) Object.assign(device, { model: details.model, platform: `${details.platform} ${details.platformVersion}` });
    } catch {
        // Nicht jeder Browser verrät das Modell.
    }
    return device;
}

// Merkt sich, was vor dem Test eingestellt war. Hat jemand mitten im Test selbst etwas anderes
// gestartet, bleibt seine Wahl stehen und nur die Kerne kommen zurück.
function rememberSettings() {
    const { activeSystem, currentTrackIndex, currentSubsongIndex, isPlaying } = state;
    const cores = getCoreChoice();
    const wasSceneDjActive = ui.sceneDj.isSceneDjActive();
    return async function restore({ keepPlayback }) {
        await whenSystemSettled();
        ui.sceneDj.setSceneDjActive(wasSceneDjActive);
        if (!keepPlayback) await switchSystem(activeSystem);
        await restoreCoreChoice(cores);
        if (keepPlayback || currentTrackIndex < 0) return;
        await selectAndPlayTrack(currentTrackIndex, { song: currentSubsongIndex - 1, fromLink: true });
        if (!isPlaying) requestPause();
    };
}

async function runSpeedTest() {
    if (isRunning || state.isTransitioning || !getAudioContext()) return;
    isRunning = true;
    stopReason = '';
    expectedTrack = -1;
    panel.showRunning();

    const restore = rememberSettings();
    // Sonst schaltet das Handy nach 30 Sekunden den Bildschirm aus und beendet den Test.
    const wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
    const results = [];
    let error = '';
    if (state.isEcoMode) toggleEcoMode();
    ui.sceneDj.setSceneDjActive(true);
    try {
        for (const [index, step] of SPEED_TEST_STEPS.entries()) {
            const showProgress = (done) => panel.showStep(step.name, (index + done) / SPEED_TEST_STEPS.length);
            showProgress(0);
            const result = await measureStep(step, showProgress);
            results.push(result);
            panel.addResult(result);
        }
    } catch (err) {
        error = err.message;
        console.warn('[SPEED TEST]', err);
    }
    frameTimes = null;

    const isCounted = Boolean(readPlaybackStats());
    report = formatReport({
        version: document.querySelector('.boot-header').textContent.match(/V([\d.]+)/)[1],
        date: new Date().toLocaleString('sv-SE'),
        device: await describeDevice(),
        results,
        isCounted,
        error
    });
    if (error === CANCELLED) panel.reset();
    else if (error) panel.showStopped(`TEST STOPPED: ${error}`);
    else panel.showVerdict(summarizeVerdict(results), [describePicture(results), ...(isCounted ? [] : [ESTIMATE_NOTE])].join(' '));
    await restore({ keepPlayback: error === PLAYBACK_CHANGED });
    wakeLock?.release().catch(() => {});
    isRunning = false;
}

async function copyReport() {
    const button = byId('btn-speed-test-copy');
    try {
        await navigator.clipboard.writeText(report);
        button.textContent = '[ COPIED ]';
    } catch {
        button.textContent = '[ COPY BLOCKED ]';
    }
}

export function initSpeedTest() {
    panel = new SpeedTestPanel({
        onStart: runSpeedTest,
        onClose: () => {
            if (isRunning) stopReason = CANCELLED;
            else panel.reset();
        },
        onCopy: copyReport
    });
    document.addEventListener('visibilitychange', () => {
        if (isRunning && document.hidden) stopReason = 'THE PAGE WAS IN THE BACKGROUND';
    });
}
