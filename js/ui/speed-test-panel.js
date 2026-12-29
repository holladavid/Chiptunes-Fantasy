// === js/ui/speed-test-panel.js ===
// Anzeige des Leistungstests über der Bibliothek: Einleitung, Fortschritt, Balken je Kern, Urteil.

import { rateResult } from '../audio/performance-check.js';

const RATING_LABELS = { ok: 'OK', tight: 'TIGHT', dropouts: 'DROPOUTS' };
const byId = (id) => document.getElementById(id);

export class SpeedTestPanel {
    constructor({ onStart, onClose, onCopy }) {
        this.library = byId('player-panel');
        this.openButton = byId('btn-speed-test');
        this.startButton = byId('btn-speed-test-start');
        this.closeButton = byId('btn-speed-test-close');
        this.copyButton = byId('btn-speed-test-copy');
        this.message = byId('speed-test-message');
        this.progress = byId('speed-test-progress');
        this.list = byId('speed-test-results');
        this.note = byId('speed-test-note');
        this.onClose = onClose;
        this.introText = this.message.textContent;

        this.openButton.addEventListener('click', () => (this.isOpen() ? this.close() : this.open()));
        this.closeButton.addEventListener('click', () => this.close());
        this.startButton.addEventListener('click', onStart);
        this.copyButton.addEventListener('click', onCopy);
    }

    isOpen() {
        return this.library.classList.contains('speed-test-open');
    }

    setOpen(open) {
        this.library.classList.toggle('speed-test-open', open);
        this.openButton.setAttribute('aria-expanded', String(open));
        byId('speed-test').hidden = !open;
    }

    open() {
        this.setOpen(true);
        this.startButton.focus({ preventScroll: true });
    }

    close() {
        if (!this.isOpen()) return;
        this.setOpen(false);
        this.openButton.focus({ preventScroll: true });
        this.onClose();
    }

    showMessage(text, rating = '') {
        this.message.textContent = text;
        this.message.dataset.rating = rating;
    }

    reset() {
        this.showMessage(this.introText);
        this.list.replaceChildren();
        this.progress.hidden = true;
        this.copyButton.hidden = true;
        this.note.hidden = true;
        this.startButton.hidden = false;
        this.startButton.textContent = '[ START TEST ]';
        this.closeButton.textContent = '[ CLOSE ]';
    }

    showRunning() {
        this.reset();
        this.progress.hidden = false;
        this.progress.value = 0;
        this.startButton.hidden = true;
        this.closeButton.textContent = '[ CANCEL ]';
        this.closeButton.focus({ preventScroll: true });
    }

    showStep(name, ratio) {
        this.showMessage(`TESTING ${name}`);
        this.progress.value = ratio;
    }

    addResult(result) {
        const rating = rateResult(result);
        const row = document.createElement('li');
        row.dataset.rating = rating;
        row.style.setProperty('--load', `${Math.min(100, result.load)}%`);
        const cell = (tag, text) => {
            const element = document.createElement(tag);
            element.textContent = text;
            row.append(element);
        };
        cell('span', result.name);
        cell('b', `${Math.round(result.load)} %`);
        cell('small', rating === 'dropouts' ? `${Math.round(result.lostMs)} MS LOST` : RATING_LABELS[rating]);
        this.list.append(row);
    }

    showVerdict({ rating, text }, note) {
        this.showMessage(text, rating);
        this.finish();
        this.note.textContent = note;
        this.note.hidden = !note;
    }

    showStopped(text) {
        this.showMessage(text, 'dropouts');
        this.finish();
    }

    finish() {
        this.progress.hidden = true;
        this.closeButton.textContent = '[ CLOSE ]';
        this.startButton.hidden = false;
        this.startButton.textContent = '[ TEST AGAIN ]';
        this.copyButton.hidden = this.list.childElementCount === 0;
        this.copyButton.textContent = '[ COPY RESULT ]';
    }
}
