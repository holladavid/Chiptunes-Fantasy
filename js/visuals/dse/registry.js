// =========================================================
// DEMO-SCENE-ELEMENT (DSE) REGISTRY & METADATA SCHEMAS
// Features a fluent Builder Pattern for strict separation of
// Z-Order (layer), behavior (lifecycle), and concurrency limits.
// Dazu .disabled() für abgeschaltete Effekte und .suppressLayers() für Ebenen, die Platz machen.
// =========================================================

import { LimitBar } from './universal/limit-bar.js';
import { Copperbars } from './universal/copperbars.js';
import { VoidElement } from './universal/void-element.js'; 
import { C64RetroSunset } from './c64/retro-sunset.js';
import { AmigaRetroSunset } from './amiga/retro-sunset.js';
import { AtariRetroSunset } from './atari/retro-sunset.js';
import { Starfield } from './universal/starfield.js'; 
import { AmigaCube } from './amiga/glenz-cube.js';
import { AtariBobs } from './atari/lissajous-bobs.js';
import { ChunkyPlasma } from './c64/chunky-plasma.js';
import { KefrensCheckerboard } from './amiga/kefrens-checkerboard.js';
import { WireframeMorph } from './atari/wireframe-morph.js';
import { TrackPresenter } from './universal/track-presenter.js';
import { AmigaBoingBall } from './amiga/boing-ball.js';
import { AtariDotTorus } from './atari/dot-torus.js';
import { SidSiliconBg } from './c64/sid-silicon-bg.js';
import { PaulaSiliconBg } from './amiga/paula-silicon-bg.js';
import { YmSiliconBg } from './atari/ym-silicon-bg.js';
import { C64VectorStar } from './c64/vector-star.js';
import { C64CastleFireworks } from './c64/castle-fireworks.js';
import { AmigaCastleFireworks } from './amiga/castle-fireworks.js';
import { AtariEnchantedCastle } from './atari/enchanted-castle.js';
import { C64RasterRoad } from './c64/raster-road.js';
import { C64DanceFloor } from './c64/dance-floor.js';
import { C64RasterTunnel } from './c64/raster-tunnel.js';
import { C64FireWall } from './c64/fire-wall.js';
import { C64SineScroller } from './c64/sine-scroller.js';
import { C64BorderRasters } from './c64/border-rasters.js';
import { AmigaRotoZoomer } from './amiga/rotozoomer.js';
import { AmigaTechTech } from './amiga/tech-tech.js';
import { AmigaTwister } from './amiga/twister.js';
import { AmigaVectorBalls } from './amiga/vector-balls.js';
import { AmigaParallaxGround } from './amiga/parallax-ground.js';
import { AmigaVoxelHills } from './amiga/voxel-hills.js';
import { AtariLaserGrid } from './atari/laser-grid.js';
import { AtariPondRipples } from './atari/pond-ripples.js';
import { AtariMetaBlobs } from './atari/meta-blobs.js';
import { AtariJuliaCycler } from './atari/julia-cycler.js';
import { AtariLineRibbons } from './atari/line-ribbons.js';
import { AtariFlatShadedTrio } from './atari/flat-shaded-trio.js';
// Exact-Fassungen, je Rechner gesammelt, denn ihre Klassen heißen gleich
import * as amiga from './amiga/exact/index.js';
import * as atari from './atari/exact/index.js';
import * as c64 from './c64/exact/index.js';

// Könnte der Originalrechner den Effekt zeigen? real: ja. near: gröber, langsamer oder ärmer an Farben.
// fantasy: in dieser Form nicht.
export const VERDICTS = Object.freeze(['real', 'near', 'fantasy']);

const PAL_RATE = 50;
const toRange = (value) => (Array.isArray(value) ? value : [value, value]);

// =========================================================
// FLUENT BUILDER PATTERN (1 Funktion je Attribut)
// =========================================================
export class DseBuilder {
    constructor(DseClass) {
        this.Class = DseClass;
        this.meta = {
            name: DseClass.name || 'UnnamedDSE',
            systems: ['all'],
            layer: 'foreground',       // Visuelle Z-Order (background, floor, foreground, overlay)
            lifecycle: 'managed',      // Verhalten (managed, permanent, oneshot)
            maxInstances: 1,           // Maximal gleichzeitige Instanzen im aktiven Render-Pool
            weight: 10,                // Roulette-Gewichtung
            duration: 15.0,            // Mindest-Laufzeit (managed) oder absolute Lebensdauer (oneshot)
            climaxHold: 10.0,          // Nachbrennzeit des Climax
            isVoid: false,             // Marker für unsichtbare Platzhalter
            isDisabled: false,         // Schaltet das Element für Tests komplett ab
            suppressedLayers: [],      // Layer, deren managed-DSEs während der Anzeige pausieren
            techniques: [],            // Was der Effekt vorführt, Einträge aus js/content/techniques.js
            detail: { fps: [50, 50], cell: null }, // Bildrate und Rechenzelle hier im Browser
            hardware: {},              // Urteil je Originalrechner, siehe onHardware()
            exact: {}                  // Exact-Fassung je Rechner, siehe exact()
        };
    }

    name(val) { this.meta.name = val; return this; }
    systems(...sys) { this.meta.systems = sys.length ? sys : ['all']; return this; }
    layer(val) { this.meta.layer = val; return this; }
    lifecycle(val) { this.meta.lifecycle = val; return this; }
    maxInstances(val) { this.meta.maxInstances = val; return this; }
    weight(val) { this.meta.weight = val; return this; }
    duration(val) { this.meta.duration = val; return this; }
    climaxHold(val) { this.meta.climaxHold = val; return this; }
    isVoid() { this.meta.isVoid = true; return this; }
    suppressLayers(...layers) {
        for (const l of layers) {
            this.meta.suppressedLayers.push(l);
        }
        return this;
    }

    // --- MUSEUM: WAS GINGE AUF DER ECHTEN MASCHINE? ---
    techniques(...ids) { this.meta.techniques = ids; return this; }
    detail({ fps = 50, cell = null }) { this.meta.detail = { fps: toRange(fps), cell }; return this; }

    // verdict: einer von VERDICTS. fps und cell beschreiben, was der Originalrechner schafft; fps ist eine
    // Zahl oder [von, bis]. Begründung und Rechnung: doc/concepts/dse_hardware_feasibility.md
    onHardware(system, verdict, { fps = 50, cell = null } = {}) {
        this.meta.hardware[system] = { verdict, fps: toRange(fps), cell };
        return this;
    }

    // Fassung mit den Mitteln des Originalrechners. Bildrate und Bildgröße bringt die Klasse mit.
    exact(system, ExactClass) {
        this.meta.exact[system] = { Class: ExactClass, fps: PAL_RATE / ExactClass.frames, frame: ExactClass.frame };
        return this;
    }

    disabled() { this.meta.isDisabled = true; return this; }

    build() {
        // Compile-Time Validierung, schützt vor fehlerhafter DSE-Deklaration
        const validLayers = ['background', 'floor', 'foreground', 'overlay'];
        if (!validLayers.includes(this.meta.layer)) throw new Error(`[DSE Schema] ${this.meta.name}: Invalid layer.`);
        
        const validLifecycles = ['managed', 'permanent', 'oneshot'];
        if (!validLifecycles.includes(this.meta.lifecycle)) throw new Error(`[DSE Schema] ${this.meta.name}: Invalid lifecycle.`);

        const uniqueSuppressed = [];
        for (const targetLayer of this.meta.suppressedLayers) {
            if (!validLayers.includes(targetLayer)) {
                throw new Error(`[DSE Schema] ${this.meta.name}: Invalid suppressed layer "${targetLayer}".`);
            }
            if (targetLayer === this.meta.layer) {
                throw new Error(`[DSE Schema] ${this.meta.name}: Cannot suppress its own layer "${targetLayer}".`);
            }
            if (!uniqueSuppressed.includes(targetLayer)) {
                uniqueSuppressed.push(targetLayer);
            }
        }
        if (this.meta.isVoid && uniqueSuppressed.length > 0) {
            throw new Error(`[DSE Schema] ${this.meta.name}: Void DSE cannot suppress layers.`);
        }
        this.meta.suppressedLayers = Object.freeze(uniqueSuppressed);

        for (const [system, { verdict, fps }] of Object.entries(this.meta.hardware)) {
            if (!VERDICTS.includes(verdict)) throw new Error(`[DSE Schema] ${this.meta.name}: Invalid verdict "${verdict}".`);
            if (!this.meta.systems.includes(system) && !this.meta.systems.includes('all')) {
                throw new Error(`[DSE Schema] ${this.meta.name}: Never runs on "${system}".`);
            }
            const { exact } = this.meta;
            if (exact[system] && Math.abs(exact[system].fps - fps[1]) > 0.5) {
                throw new Error(`[DSE Schema] ${this.meta.name}: The exact version runs at ${exact[system].fps} frames, not at ${fps[1]}.`);
            }
            if (!(fps[0] > 0 && fps[0] <= fps[1] && fps[1] <= 50)) throw new Error(`[DSE Schema] ${this.meta.name}: Invalid frame rate.`);
        }

        return { Class: this.Class, metadata: this.meta };
    }
}

// Wrapper für syntaktischen Zucker
export const RegisterDSE = (DseClass) => new DseBuilder(DseClass);

// =========================================================
// THE OFFICIAL SETLIST REGISTRY
// =========================================================
export const dseRegistry = [
    
    // --- OVERLAYS ---
    RegisterDSE(LimitBar)
        .layer('overlay')
        .lifecycle('permanent') // Dauerhaft auf dem Monitor
        .weight(1)
        .duration(0)
        .climaxHold(0)
        .disabled()
        .build(),

    // --- PRESENTERS (One-Shot Overlays) ---
    RegisterDSE(TrackPresenter)
        .layer('overlay')       
        .lifecycle('oneshot')   
        .duration(4.0)          
        .weight(10)
        .climaxHold(0)
        .techniques('raster-colours')
        .onHardware('c64', 'real')
        .onHardware('amiga', 'real')
        .onHardware('atari', 'real')
        .exact('c64', c64.ExactPresenter)
        .exact('amiga', amiga.ExactPresenter)
        .exact('atari', atari.ExactPresenter)
        .build(),

    // --- BACKGROUNDS ---
    RegisterDSE(Starfield)
        .layer('background')
        .weight(7)
        .duration(15.0)
        .climaxHold(8.0)
        .techniques('starfield')
        .onHardware('c64', 'real')
        .onHardware('amiga', 'real')
        .onHardware('atari', 'real')
        .exact('c64', c64.ExactStarfield)
        .exact('amiga', amiga.ExactStarfield)
        .exact('atari', atari.ExactStarfield)
        .build(),
    
    RegisterDSE(C64RetroSunset)
        .systems('c64')
        .layer('background')
        .weight(10)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('raster-colours', 'line-shift', 'sprites')
        .onHardware('c64', 'real')
        .exact('c64', c64.ExactSunset)
        .build(),

    RegisterDSE(C64CastleFireworks)
        .systems('c64')
        .layer('background')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('particles', 'sprites')
        .onHardware('c64', 'real', { fps: 25 })
        .exact('c64', c64.ExactCastle)
        .build(),

    RegisterDSE(AmigaCastleFireworks)
        .systems('amiga')
        .layer('background')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('palette-light', 'particles', 'mirror')
        .onHardware('amiga', 'real', { fps: 25 })
        .exact('amiga', amiga.ExactCastle)
        .build(),

    RegisterDSE(AtariEnchantedCastle)
        .systems('atari')
        .layer('background')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('palette-light', 'raster-colours', 'particles')
        .onHardware('atari', 'real', { fps: 25 })
        .exact('atari', atari.ExactCastle)
        .build(),

    RegisterDSE(AtariMetaBlobs)
        .systems('atari')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(13.0)
        .climaxHold(12.0)
        .techniques('metaballs', 'chunky')
        .detail({ cell: [2, 2] })
        .onHardware('atari', 'near', { fps: 17, cell: [4, 4] })
        .exact('atari', atari.ExactBlobs)
        .build(),

    RegisterDSE(AtariJuliaCycler)
        .systems('atari')
        .layer('background')
        .suppressLayers('floor')
        .weight(11)
        .duration(14.0)
        .climaxHold(12.0)
        .techniques('fractal', 'palette-cycling', 'precalc')
        .detail({ fps: 25, cell: [2, 2] })
        .onHardware('atari', 'fantasy', { fps: 25 })
        .exact('atari', atari.ExactJulia)
        .build(),

    RegisterDSE(AmigaRetroSunset)
        .systems('amiga')
        .layer('background')
        .weight(10)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('raster-colours', 'parallax', 'mirror')
        .onHardware('amiga', 'real')
        .exact('amiga', amiga.ExactSunset)
        .build(),

    RegisterDSE(AtariRetroSunset)
        .systems('atari')
        .layer('background')
        .suppressLayers('floor')
        .weight(10)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('raster-colours')
        .onHardware('atari', 'real')
        .exact('atari', atari.ExactSunset)
        .build(),

    RegisterDSE(AmigaRotoZoomer)
        .systems('amiga')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .techniques('rotozoomer', 'chunky')
        .detail({ cell: [2, 2] })
        .onHardware('amiga', 'near', { fps: 25, cell: [4, 4] })
        .exact('amiga', amiga.ExactRotoZoomer)
        .build(),

    RegisterDSE(AmigaTechTech)
        .systems('amiga')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(13.0)
        .climaxHold(12.0)
        .techniques('line-shift', 'palette-cycling', 'raster-bars')
        .onHardware('amiga', 'real')
        .exact('amiga', amiga.ExactTech)
        .build(),

    RegisterDSE(ChunkyPlasma)
        .systems('c64')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .techniques('plasma', 'dither')
        .detail({ cell: [2, 2] })
        .onHardware('c64', 'fantasy', { cell: [8, 8] })
        .exact('c64', c64.ExactPlasma)
        .build(),

    RegisterDSE(C64RasterTunnel)
        .systems('c64')
        .layer('background')
        .suppressLayers('floor')
        .weight(11)
        .duration(14.0)
        .climaxHold(12.0)
        .techniques('tunnel')
        .detail({ cell: [2, 2] })
        .onHardware('c64', 'fantasy', { fps: 17, cell: [8, 8] })
        .exact('c64', c64.ExactTunnel)
        .build(),

    RegisterDSE(C64FireWall)
        .systems('c64')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(12.0)
        .climaxHold(12.0)
        .techniques('fire')
        .detail({ cell: [2, 2] })
        .onHardware('c64', 'fantasy', { fps: 25, cell: [8, 8] })
        .exact('c64', c64.ExactFire)
        .build(),

    // --- SYSTEM EXCLUSIVE BACKGROUNDS (Living Silicon) ---
    RegisterDSE(SidSiliconBg)
        .systems('c64')
        .layer('background')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .techniques('scopes', 'colour-ram')
        .onHardware('c64', 'near', { fps: 25 })
        .exact('c64', c64.ExactSilicon)
        .build(),

    RegisterDSE(PaulaSiliconBg)
        .systems('amiga')
        .layer('background')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .techniques('moire', 'mirror', 'bobs')
        .onHardware('amiga', 'near')
        .exact('amiga', amiga.ExactPaula)
        .build(),

    RegisterDSE(YmSiliconBg)
        .systems('atari')
        .layer('background')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .techniques('scopes', 'raster-colours')
        .onHardware('atari', 'real', { fps: 25 })
        .exact('atari', atari.ExactSilicon)
        .build(),

    RegisterDSE(VoidElement)
        .name('VoidBackground')
        .layer('background')
        .weight(10) // Erhöht von 5 auf 10 für mehr Isolation
        .duration(10.0)
        .isVoid()
        .build(),

    // --- FLOORS ---
    RegisterDSE(Copperbars)
        .layer('foreground')
        .weight(8)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('raster-bars')
        .onHardware('c64', 'real')
        .onHardware('amiga', 'real')
        .onHardware('atari', 'real')
        .exact('c64', c64.ExactBars)
        .exact('amiga', amiga.ExactBars)
        .exact('atari', atari.ExactBars)
        .build(),
        
    RegisterDSE(KefrensCheckerboard)
        .systems('amiga')
        .layer('floor')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .techniques('kefrens-bars', 'checkerboard')
        .onHardware('amiga', 'near', { cell: [1, 2] })
        .exact('amiga', amiga.ExactKefrens)
        .build(),

    RegisterDSE(AmigaParallaxGround)
        .systems('amiga')
        .layer('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .techniques('parallax', 'bobs')
        .onHardware('amiga', 'near')
        .exact('amiga', amiga.ExactParallax)
        .build(),

    RegisterDSE(AmigaVoxelHills)
        .systems('amiga')
        .layer('floor')
        .weight(12)
        .duration(15.0)
        .climaxHold(15.0)
        .techniques('voxel', 'chunky')
        .detail({ cell: [2, 1] })
        .onHardware('amiga', 'near', { fps: 17, cell: [4, 2] })
        .exact('amiga', amiga.ExactVoxel)
        .build(),

    RegisterDSE(C64RasterRoad)
        .systems('c64')
        .layer('floor')
        .weight(12)
        .duration(15.0)
        .climaxHold(14.0)
        .techniques('road', 'sprites')
        .onHardware('c64', 'near', { fps: 25 })
        .exact('c64', c64.ExactRoad)
        .build(),

    RegisterDSE(C64DanceFloor)
        .systems('c64')
        .layer('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .techniques('colour-ram', 'sprites')
        .onHardware('c64', 'near', { fps: 17 })
        .exact('c64', c64.ExactFloor)
        .build(),

    RegisterDSE(AtariLaserGrid)
        .systems('atari')
        .layer('floor')
        .weight(12)
        .duration(15.0)
        .climaxHold(14.0)
        .techniques('checkerboard', 'raster-colours')
        .onHardware('atari', 'real')
        .exact('atari', atari.ExactGrid)
        .build(),

    RegisterDSE(AtariPondRipples)
        .systems('atari')
        .layer('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .techniques('water', 'chunky')
        .detail({ cell: [2, 1] })
        .onHardware('atari', 'near', { fps: 17, cell: [4, 2] })
        .exact('atari', atari.ExactPond)
        .build(),

    RegisterDSE(VoidElement)
        .name('VoidFloor')
        .layer('floor')
        .weight(18) // Angepasst fuer Amiga-Floor-Balance (36 sichtbar vs 18 Void = 33% Atempause)
        .duration(15.0)
        .isVoid()
        .build(),
    
    // --- FOREGROUNDS ---
    RegisterDSE(AmigaCube)
        .systems('amiga')
        .layer('foreground')
        .weight(10)
        .duration(15.0)
        .climaxHold(15.0)
        .maxInstances(1) 
        .techniques('glenz', 'filled-vectors')
        .onHardware('amiga', 'real', { fps: 25 })
        .exact('amiga', amiga.ExactGlenz)
        .build(),

    RegisterDSE(AmigaBoingBall)
        .systems('amiga')
        .layer('foreground')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .techniques('precalc')
        .onHardware('amiga', 'real')
        .exact('amiga', amiga.ExactBoing)
        .build(),

    RegisterDSE(AmigaTwister)
        .systems('amiga')
        .layer('foreground')
        .weight(12)
        .duration(14.0)
        .climaxHold(14.0)
        .techniques('twister', 'precalc')
        .onHardware('amiga', 'real')
        .exact('amiga', amiga.ExactTwister)
        .build(),

    RegisterDSE(AtariDotTorus)
        .systems('atari')
        .layer('foreground')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .techniques('dots')
        .onHardware('atari', 'near', { fps: 17 })
        .exact('atari', atari.ExactTorus)
        .build(),

    RegisterDSE(AtariLineRibbons)
        .systems('atari')
        .layer('foreground')
        .weight(11)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('line-trails', 'palette-cycling')
        .onHardware('atari', 'real')
        .exact('atari', atari.ExactRibbons)
        .build(),

    RegisterDSE(AmigaVectorBalls)
        .systems('amiga')
        .layer('foreground')
        .weight(11)
        .duration(15.0)
        .climaxHold(15.0)
        .techniques('vector-balls', 'bobs')
        .onHardware('amiga', 'real', { fps: 25 })
        .exact('amiga', amiga.ExactBalls)
        .build(),
    
    RegisterDSE(WireframeMorph)
        .systems('atari')
        .layer('foreground')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .techniques('wireframe')
        .onHardware('atari', 'real', { fps: 25 })
        .exact('atari', atari.ExactWireframe)
        .build(),

    RegisterDSE(AtariBobs)
        .systems('atari')
        .layer('foreground')
        .weight(10)
        .duration(15.0)
        .climaxHold(10.0)
        .techniques('bobs', 'endless-bobs')
        .onHardware('atari', 'real', { fps: 25 })
        .exact('atari', atari.ExactBobs)
        .build(),

    RegisterDSE(AtariFlatShadedTrio)
        .systems('atari')
        .layer('foreground')
        .weight(12)
        .duration(14.0)
        .climaxHold(14.0)
        .techniques('filled-vectors', 'dither')
        .onHardware('atari', 'near', { fps: 17 })
        .exact('atari', atari.ExactTrio)
        .build(),

    RegisterDSE(C64VectorStar)
        .systems('c64')
        .layer('foreground')
        .weight(12) 
        .duration(12.0)
        .climaxHold(15.0)
        .techniques('filled-vectors')
        .detail({ fps: 25 })
        .onHardware('c64', 'near', { fps: 12.5 })
        .exact('c64', c64.ExactStar)
        .build(),

    RegisterDSE(C64SineScroller)
        .systems('c64')
        .layer('foreground')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .techniques('sine-scroller', 'raster-colours')
        .onHardware('c64', 'near', { cell: [8, 1] })
        .exact('c64', c64.ExactScroller)
        .build(),

    RegisterDSE(C64BorderRasters)
        .systems('c64')
        .layer('foreground')
        .weight(11)
        .duration(14.0)
        .climaxHold(10.0)
        .techniques('raster-bars', 'open-border', 'sprites')
        .onHardware('c64', 'real')
        .exact('c64', c64.ExactBorder)
        .build(),

    RegisterDSE(VoidElement)
        .name('VoidForeground')
        .layer('foreground')
        .weight(15) // Erhöht von 5 auf 15 für mehr Isolation
        .duration(15.0)
        .isVoid()
        .build()

]; // Ende der Registry