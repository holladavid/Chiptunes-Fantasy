// === js/app/museum.js ===
// Führt durch das Museum: in die Halle, vor ein Exponat, mit dem Rundgang durch alle zwölf und wieder
// hinaus. Gezeichnet wird in js/visuals/museum/, die Seiten baut museum-view.js, das Drehbuch des
// Rundgangs steht in museum-tour.js.

import { exhibits, findExhibit, neighborExhibit } from '../content/exhibits.js';
import { buildMuseumHash, findLinkedTrack } from '../ui/track-link.js';
import { MonitorWall } from '../visuals/museum/monitor-wall.js';
import { getTrackHash, shareAddress, syncAddressBar } from './address-bar.js';
import { byId, focusControl, isVisualFullscreen } from './dom.js';
import { leaveFullscreen } from './fullscreen.js';
import { openEffects } from './museum-panel.js';
import { SECONDS_PER_EXHIBIT, glideTo, sceneAt } from './museum-tour.js';
import { SIDES, describeCost, getExhibitTitle, renderHall, renderRoom } from './museum-view.js';
import { getTracks, state, ui } from './state.js';
import { switchSystem, whenSystemSettled } from './system-switch.js';
import { requestPlay, selectAndPlayTrack } from './track-loader.js';
import { keepAwake, letSleep } from './wake-lock.js';

const METER_SECONDS = 0.5;
const TOUR_MINUTES = Math.ceil(exhibits.length * SECONDS_PER_EXHIBIT / 60);

const section = byId('museum');
const hall = byId('museum-hall');
const room = byId('museum-room');
const controls = byId('exhibit-controls');
const slider = byId('exhibit-slider');
const splitInput = byId('exhibit-split');
const caption = byId('exhibit-caption');
const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)');

let visit = 0;          // entwertet einen Besuch, sobald der nächste beginnt
let tour = null;        // { time } im geführten Rundgang
let glide = null;       // { to, seconds, time, from }: Der Schieber ist von allein unterwegs.
let meterTime = 0;
let wall = null;        // entsteht beim ersten Besuch der Halle
let hallScroll = 0;

const getStage = () => ui.sceneDj.exhibitStage;
export const isMuseumOpen = () => state.museumPlace !== null;
const isInRoom = () => Boolean(state.museumPlace);

// --- Hineingehen, weitergehen, hinausgehen ---

// Führt an einen Ort und trägt ihn in den Verlauf ein, damit die Zurück-Taste des Browsers funktioniert.
// Der Rundgang geht von allein weiter, seine Stationen sollen den Verlauf nicht füllen.
function goTo(place) {
    if (!tour) window.history.pushState(null, '', buildMuseumHash(place));
    visitMuseum(place);
}

// place: '' für die Halle oder die id eines Exponats. Die Adresse steht dann schon in der Adresszeile.
export async function visitMuseum(place) {
    if (!ui.sceneDj) return;
    const token = ++visit;
    const isOutdated = () => token !== visit;
    const exhibit = findExhibit(place);
    const isArriving = state.museumPlace !== place;
    if (!state.museumPlace) hallScroll = section.scrollTop;
    const cameFrom = state.museumPlace;

    state.museumPlace = exhibit ? place : '';
    document.body.dataset.museum = exhibit ? 'room' : 'hall';
    section.hidden = false;
    hall.hidden = Boolean(exhibit);
    room.hidden = controls.hidden = !exhibit;
    byId('btn-museum').setAttribute('aria-pressed', 'true');
    if (exhibit) enterRoom(exhibit, isArriving);
    else enterHall(cameFrom);
    syncAddressBar();

    await whenSystemSettled();
    if (isOutdated()) return;
    if (exhibit && exhibit.system !== state.activeSystem) {
        await switchSystem(exhibit.system);
        if (isOutdated()) return;
    }
    getStage().show(exhibit);
    playMusic(exhibit ?? exhibits.find(({ system }) => system === state.activeSystem));
}

function enterHall(cameFrom) {
    stopTour();
    if (isVisualFullscreen()) leaveFullscreen();
    if (!wall) openWall();
    ui.sceneDj.setWall(wall);
    const [monitor] = hall.querySelectorAll(`[data-exhibit="${cameFrom}"]`);
    focusControl(monitor ?? hall.querySelector('h2'));
    window.scrollTo(0, 0);
    section.scrollTop = hallScroll;
}

function enterRoom(exhibit, isArriving) {
    ui.sceneDj.setWall(null);
    if (!isArriving) return;
    getStage().show(null); // der alte Effekt soll nicht auf dem neuen Rechner weiterlaufen
    setView('compare');
    if (tour) tour.time = 0;
    else startGlide(1, 0.5, 1.6);
    renderPlate(exhibit);
    byId('exhibit-prev').href = buildMuseumHash(neighborExhibit(exhibit.id, -1).id);
    byId('exhibit-next').href = buildMuseumHash(neighborExhibit(exhibit.id, 1).id);
    byId('exhibit-title').textContent = `${exhibit.year} · ${getExhibitTitle(exhibit)}`;
    focusControl(room.querySelector('h2'));
    window.scrollTo(0, 0);
    section.scrollTop = 0;
}

// Nach jedem Schritt stehen andere Tasten da. Wer mit der Tastatur geht, soll auf seiner Taste bleiben.
function renderPlate(exhibit = findExhibit(state.museumPlace)) {
    const actions = () => [...room.querySelectorAll('.room-views button')];
    const focused = actions().indexOf(document.activeElement);
    room.innerHTML = renderRoom(exhibit, { mode: getStage().mode, isTouring: Boolean(tour) });
    if (focused >= 0) focusControl(actions()[focused]);
}

// Wer schon Musik hört, behält sie. Nur wenn der Rechner wechselt oder Stille herrscht, spielt das Stück
// zum Exponat.
function playMusic(exhibit) {
    if (state.isPlaying || state.playbackState === 'loading') return;
    if (state.loadedTrackIndex >= 0) requestPlay();
    else playTune(exhibit);
}

function playTune({ track, song }) {
    const index = findLinkedTrack(getTracks(), track);
    if (index >= 0 && index !== state.loadedTrackIndex) selectAndPlayTrack(index, song ? { song: song - 1 } : {});
    else requestPlay();
}

// isStepwise: aus einem Raum erst in die Halle
export function leaveMuseum({ isStepwise = false } = {}) {
    if (isStepwise && isInRoom()) {
        goTo('');
        return;
    }
    closeMuseum();
    window.history.pushState(null, '', getTrackHash());
    syncAddressBar();
    focusControl(byId('btn-museum'));
}

export function closeMuseum() {
    if (!isMuseumOpen()) return;
    visit++;
    stopTour();
    state.museumPlace = null;
    delete document.body.dataset.museum;
    section.hidden = controls.hidden = true;
    byId('btn-museum').setAttribute('aria-pressed', 'false');
    ui.sceneDj.setWall(null);
    getStage().show(null);
}

export function toggleMuseum() {
    if (isMuseumOpen()) leaveMuseum();
    else goTo('');
}

// Pfeiltasten: zum nächsten Exponat, auch mitten im Rundgang. false, wenn gerade keines offen ist
export function stepExhibit(step) {
    if (!isInRoom()) return false;
    goTo(neighborExhibit(state.museumPlace, step).id);
    return true;
}

// --- Halle ---

function openWall() {
    hall.innerHTML = renderHall(TOUR_MINUTES);
    const monitors = [...hall.querySelectorAll('.monitor')];
    wall = new MonitorWall(exhibits, monitors.map((monitor) => monitor.querySelector('canvas')), { isCalm: isCalm.matches });
    const observer = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) wall.setVisible(monitors.indexOf(target), isIntersecting);
    }, { rootMargin: '200px' });
    monitors.forEach((monitor, index) => {
        observer.observe(monitor);
        for (const event of ['pointerenter', 'focus']) monitor.addEventListener(event, () => wall.wake(index));
        for (const event of ['pointerleave', 'blur']) monitor.addEventListener(event, () => wall.wake(-1));
    });
}

// --- Schieber und Ansicht ---

function setView(mode) {
    const stage = getStage();
    stage.mode = mode;
    const [left, right] = controls.querySelectorAll('.exhibit-side');
    [left.textContent, right.textContent] = SIDES[mode];
    byId('btn-exhibit-view').setAttribute('aria-pressed', String(mode === 'xray'));
    for (const button of room.querySelectorAll('[data-museum-view]')) button.setAttribute('aria-pressed', String(button.dataset.museumView === mode));
    const plate = room.querySelector('.room-plate');
    if (plate) plate.dataset.view = mode;
}

function setSplit(split) {
    const stage = getStage();
    if (stage.split === split && slider.style.getPropertyValue('--split')) return;
    stage.split = split;
    slider.style.setProperty('--split', String(split));
    controls.style.setProperty('--split', String(split));
    splitInput.value = String(Math.round(split * 100));
}

function startGlide(from, to, seconds) {
    setSplit(from);
    glide = { from, to, seconds: isCalm.matches ? 0 : seconds, time: 0 };
}

// Zeigt eine Ansicht so, dass man den Wechsel versteht: Zuerst steht das Bekannte da, dann rückt das Neue herein.
function showView(mode) {
    stopTour();
    if (getStage().mode === mode) return;
    setView(mode);
    if (mode === 'xray') startGlide(1, 0.3, 1.6);
    else startGlide(0, 0.5, 1.2);
}

export const toggleView = () => { if (isInRoom()) showView(getStage().mode === 'xray' ? 'compare' : 'xray'); };

function grabSplit(split) {
    stopTour();
    glide = null;
    setSplit(Math.max(0, Math.min(1, split)));
}

function initSlider() {
    const follow = ({ clientX }) => {
        const { left, width } = slider.getBoundingClientRect();
        grabSplit((clientX - left) / width);
    };
    slider.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        slider.setPointerCapture(event.pointerId);
        follow(event);
    });
    slider.addEventListener('pointermove', (event) => {
        if (slider.hasPointerCapture(event.pointerId)) follow(event);
    });
    splitInput.addEventListener('input', () => grabSplit(Number(splitInput.value) / 100));
}

// --- Rundgang ---

function startTour() {
    const exhibit = findExhibit(state.museumPlace) ?? exhibits[0];
    tour = { time: 0, caption: '' };
    keepAwake('tour');
    controls.dataset.touring = '';
    if (isInRoom()) {
        getStage().show(null);
        getStage().show(exhibit); // jeder Effekt fängt im Rundgang von vorn an
        renderPlate();
    } else goTo(exhibit.id);
}

function stopTour() {
    if (!tour) return;
    tour = null;
    letSleep('tour');
    caption.hidden = true;
    delete controls.dataset.touring;
    if (isInRoom()) renderPlate();
}

function playScene() {
    const exhibit = findExhibit(state.museumPlace);
    const scene = sceneAt(tour.time);
    if (!scene) {
        const next = neighborExhibit(exhibit.id, 1);
        if (next === exhibits[0]) goTo('');
        else goTo(next.id);
        return;
    }
    if (getStage().mode !== scene.mode) setView(scene.mode);
    setSplit(scene.split);
    caption.style.setProperty('--progress', String(tour.time / SECONDS_PER_EXHIBIT));
    const text = exhibit[scene.caption ?? 'hook'];
    if (tour.caption === text) return;
    tour.caption = text;
    caption.hidden = false;
    caption.querySelector('strong').textContent = scene.caption ? '' : `${exhibit.year} · ${getExhibitTitle(exhibit)}`;
    caption.querySelector('span').textContent = text;
}

// Kommt aus der Bildschleife, solange ein Exponat auf der Bühne steht. Steht die Musik, steht auch der Rundgang.
export function advanceMuseum(dt, isPlaying) {
    if (glide) {
        glide.time += dt;
        setSplit(glideTo(glide.to, glide.seconds, glide.time, glide.from));
        if (glide.time >= glide.seconds) glide = null;
    }
    meterTime += dt;
    if (meterTime > METER_SECONDS) {
        meterTime = 0;
        const cost = getStage().inspect();
        const meter = room.querySelector('[data-museum-meter]');
        if (cost && meter) meter.textContent = `In diesem Bild: ${describeCost(cost)}`;
    }
    if (!tour || !isPlaying) return;
    tour.time += dt;
    playScene();
}

// --- Tasten ---

const ACTIONS = {
    tour: () => (tour ? stopTour() : startTour()),
    leave: () => leaveMuseum(),
    tune: () => playTune(findExhibit(state.museumPlace)),
    share: (button) => shareAddress((message) => {
        button.textContent = `[ ${message} ]`;
        setTimeout(() => { button.textContent = '[ SHARE ]'; }, 2000);
    }),
    effects: () => {
        leaveMuseum();
        openEffects();
    }
};

export function initMuseum() {
    section.addEventListener('click', ({ target }) => {
        const button = target.closest('button');
        if (!button) return;
        const { museumAction, museumView } = button.dataset;
        if (museumView) showView(museumView);
        else if (museumAction) ACTIONS[museumAction](button);
    });
    byId('btn-museum').addEventListener('click', toggleMuseum);
    byId('btn-exhibit-view').addEventListener('click', toggleView);
    byId('btn-exhibit-tour').addEventListener('click', ACTIONS.tour);
    initSlider();
}
