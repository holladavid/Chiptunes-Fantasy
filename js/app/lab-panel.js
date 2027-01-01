// === js/app/lab-panel.js ===
// Lab Mode oben rechts auf der Bühne: Registeransicht, Spickzettel, Stereo Blend und die
// klickbare Power-LED des Amiga.

import { getPaulaNode, setMasterCrossfeed } from '../audio/audio-controller.js';
import { chipCheatSheets } from '../content/cheatsheets.js';
import { byId, setLabel } from './dom.js';
import { state } from './state.js';

function setLegendVisible(visible) {
    byId('hud-legend').classList.toggle('hidden', !visible);
    byId('btn-hud-info').setAttribute('aria-expanded', String(visible));
}

function setLabPanelExpanded(expanded) {
    byId('hud-body').classList.toggle('hidden', !expanded);
    byId('btn-hud-info').classList.toggle('hidden', !expanded);
    byId('chip-hud').classList.toggle('collapsed', !expanded);
    byId('visual-zone').classList.toggle('lab-mode-expanded', expanded);
    const toggle = byId('btn-hud-toggle');
    setLabel(toggle, '[ ', 'LAB', ` MODE: ${expanded ? 'ON' : 'OFF'} ]`);
    toggle.setAttribute('aria-expanded', String(expanded));
    if (!expanded) setLegendVisible(false);
}

export function toggleLabPanel() {
    setLabPanelExpanded(byId('hud-body').classList.contains('hidden'));
}

export function collapseLabPanel() {
    setLabPanelExpanded(false);
}

export function initLabPanel() {
    byId('btn-hud-toggle').addEventListener('click', toggleLabPanel);
    byId('btn-hud-info').addEventListener('click', () => {
        byId('hud-legend').innerHTML = chipCheatSheets[state.activeSystem];
        setLegendVisible(byId('hud-legend').classList.contains('hidden'));
    });

    let isCrossfeedOn = false;
    const crossfeedButton = byId('btn-hud-crossfeed');
    crossfeedButton.addEventListener('click', () => {
        isCrossfeedOn = !isCrossfeedOn;
        setMasterCrossfeed(isCrossfeedOn);
        setLabel(crossfeedButton, '[ ', 'STEREO', ` BLEND: ${isCrossfeedOn ? 'ON' : 'OFF'} ]`);
        crossfeedButton.setAttribute('aria-pressed', String(isCrossfeedOn));
    });

    // Das HUD baut die LED immer wieder neu auf, deshalb lauscht der Rahmen.
    byId('chip-hud').addEventListener('click', event => {
        if (event.target.id === 'amiga-led-pwr') getPaulaNode()?.port.postMessage({ type: 'CYCLE_FILTER' });
    });
}
