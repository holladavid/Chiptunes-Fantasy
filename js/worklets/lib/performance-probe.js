// === js/worklets/lib/performance-probe.js ===
// Stoppuhr für den Leistungstest. Wird als erstes Modul in den Audio-Thread geladen und legt um
// process() jedes später registrierten Kerns eine Zeitmessung. Ohne laufenden Test kostet das nur
// einen Vergleich je Block; die Kerne selbst bleiben unverändert.
//
// Einmal je Sekunde Ton meldet der Knoten 'performance-probe':
//   audio  Millisekunden Ton in diesem Fenster
//   busy   Rechenzeit aller Kerne dafür, in Millisekunden
//   worst  längster einzelner Block
//   lead   kleinster Abstand zwischen Uhr und Tonzeit; wächst er dauerhaft, fehlt Ton

const now = typeof performance === 'object' && typeof performance.now === 'function'
    ? () => performance.now()
    : () => Date.now();
const registerNative = globalThis.registerProcessor.bind(globalThis);

let isMeasuring = false;
let busy = 0;
let worst = 0;
let blockBusy = 0;
let blockFrame = -1;
let lead = Infinity;

function finishBlock() {
    if (blockBusy > worst) worst = blockBusy;
    blockBusy = 0;
}

function resetWindow() {
    busy = 0;
    worst = 0;
    lead = Infinity;
}

globalThis.registerProcessor = (name, Processor) => registerNative(name, class extends Processor {
    process(inputs, outputs, parameters) {
        if (!isMeasuring) return super.process(inputs, outputs, parameters);
        const start = now();
        if (currentFrame !== blockFrame) {
            finishBlock();
            blockFrame = currentFrame;
            lead = Math.min(lead, start - currentTime * 1000);
        }
        const keepAlive = super.process(inputs, outputs, parameters);
        const used = now() - start;
        busy += used;
        blockBusy += used;
        return keepAlive;
    }
});

registerNative('performance-probe', class extends AudioWorkletProcessor {
    constructor() {
        super();
        this.isRunning = true;
        this.windowStart = currentFrame;
        this.port.onmessage = () => {
            this.isRunning = false;
            isMeasuring = false;
        };
        blockBusy = 0;
        resetWindow();
        isMeasuring = true;
    }

    process() {
        if (!this.isRunning) return false;
        const frames = currentFrame - this.windowStart;
        if (frames < sampleRate) return true;
        finishBlock();
        this.port.postMessage({ audio: frames / sampleRate * 1000, busy, worst, lead });
        this.windowStart = currentFrame;
        resetWindow();
        return true;
    }
});
