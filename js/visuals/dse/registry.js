// =========================================================
// DEMO-SCENE-ELEMENT (DSE) REGISTRY & METADATA SCHEMAS
// Features a fluent Builder Pattern for strict separation of
// Z-Order (layer), behavior (lifecycle), and concurrency limits.
// Upgraded with Diagnostic Testing features (disabled & exclusive)
// and layer suppression (.suppressLayers).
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
            isExclusive: false,        // Blendet alle anderen managed Elemente für Tests aus
            suppressedLayers: []       // Layer, deren managed-DSEs während der Anzeige pausieren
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

    // --- DIAGNOSE FUNKTIONEN FÜR TESTING/DEBUGGING ---
    disabled() { this.meta.isDisabled = true; return this; }
    exclusive() { this.meta.isExclusive = true; return this; }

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
        .build(),

    // --- BACKGROUNDS ---
    RegisterDSE(Starfield)
        .layer('background')
        .weight(7)
        .duration(15.0)
        .climaxHold(8.0)
        .build(),
    
    RegisterDSE(C64RetroSunset)
        .systems('c64')
        .layer('background')
        .weight(10)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(C64CastleFireworks)
        .systems('c64')
        .layer('background')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AmigaCastleFireworks)
        .systems('amiga')
        .layer('background')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AtariEnchantedCastle)
        .systems('atari')
        .layer('background')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AtariMetaBlobs)
        .systems('atari')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(13.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AtariJuliaCycler)
        .systems('atari')
        .layer('background')
        .suppressLayers('floor')
        .weight(11)
        .duration(14.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AmigaRetroSunset)
        .systems('amiga')
        .layer('background')
        .weight(10)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AtariRetroSunset)
        .systems('atari')
        .layer('background')
        .suppressLayers('floor')
        .weight(10)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AmigaRotoZoomer)
        .systems('amiga')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AmigaTechTech)
        .systems('amiga')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(13.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(ChunkyPlasma)
        .systems('c64')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .build(),

    RegisterDSE(C64RasterTunnel)
        .systems('c64')
        .layer('background')
        .suppressLayers('floor')
        .weight(11)
        .duration(14.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(C64FireWall)
        .systems('c64')
        .layer('background')
        .suppressLayers('floor')
        .weight(12)
        .duration(12.0)
        .climaxHold(12.0)
        .build(),

    // --- SYSTEM EXCLUSIVE BACKGROUNDS (Living Silicon) ---
    RegisterDSE(SidSiliconBg)
        .systems('c64')
        .layer('background')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .build(),

    RegisterDSE(PaulaSiliconBg)
        .systems('amiga')
        .layer('background')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
        .build(),

    RegisterDSE(YmSiliconBg)
        .systems('atari')
        .layer('background')
        .weight(12)
        .duration(12.0)
        .climaxHold(10.0)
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
        .build(),
        
    RegisterDSE(KefrensCheckerboard)
        .systems('amiga')
        .layer('floor')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .build(),

    RegisterDSE(AmigaParallaxGround)
        .systems('amiga')
        .layer('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AmigaVoxelHills)
        .systems('amiga')
        .layer('floor')
        .weight(12)
        .duration(15.0)
        .climaxHold(15.0)
        .build(),

    RegisterDSE(C64RasterRoad)
        .systems('c64')
        .layer('floor')
        .weight(12)
        .duration(15.0)
        .climaxHold(14.0)
        .build(),

    RegisterDSE(C64DanceFloor)
        .systems('c64')
        .layer('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AtariLaserGrid)
        .systems('atari')
        .layer('floor')
        .weight(12)
        .duration(15.0)
        .climaxHold(14.0)
        .build(),

    RegisterDSE(AtariPondRipples)
        .systems('atari')
        .layer('floor')
        .weight(12)
        .duration(14.0)
        .climaxHold(12.0)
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
        .build(),

    RegisterDSE(AmigaBoingBall)
        .systems('amiga')
        .layer('foreground')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .build(),

    RegisterDSE(AmigaTwister)
        .systems('amiga')
        .layer('foreground')
        .weight(12)
        .duration(14.0)
        .climaxHold(14.0)
        .build(),

    RegisterDSE(AtariDotTorus)
        .systems('atari')
        .layer('foreground')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .build(),

    RegisterDSE(AtariLineRibbons)
        .systems('atari')
        .layer('foreground')
        .weight(11)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(AmigaVectorBalls)
        .systems('amiga')
        .layer('foreground')
        .weight(11)
        .duration(15.0)
        .climaxHold(15.0)
        .build(),
    
    RegisterDSE(WireframeMorph)
        .systems('atari')
        .layer('foreground')
        .weight(12)
        .duration(12.0)
        .climaxHold(15.0)
        .build(),

    RegisterDSE(AtariBobs)
        .systems('atari')
        .layer('foreground')
        .weight(10)
        .duration(15.0)
        .climaxHold(10.0)
        .build(),

    RegisterDSE(AtariFlatShadedTrio)
        .systems('atari')
        .layer('foreground')
        .weight(12)
        .duration(14.0)
        .climaxHold(14.0)
        .build(),

    RegisterDSE(C64VectorStar)
        .systems('c64')
        .layer('foreground')
        .weight(12) 
        .duration(12.0)
        .climaxHold(15.0)
        .build(),

    RegisterDSE(C64SineScroller)
        .systems('c64')
        .layer('foreground')
        .weight(12)
        .duration(15.0)
        .climaxHold(12.0)
        .build(),

    RegisterDSE(C64BorderRasters)
        .systems('c64')
        .layer('foreground')
        .weight(11)
        .duration(14.0)
        .climaxHold(10.0)
        .build(),

    RegisterDSE(VoidElement)
        .name('VoidForeground')
        .layer('foreground')
        .weight(15) // Erhöht von 5 auf 15 für mehr Isolation
        .duration(15.0)
        .isVoid()
        .build()

]; // Ende der Registry