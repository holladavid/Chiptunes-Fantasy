// =========================================================
// FULLSCREEN OVERLAY UI MANAGER
// Encapsulates playback controls, compact track telemetry and
// optional scrubbing decoupled from the main app.js state machine.
// =========================================================

export class FullscreenUI {
    constructor(callbacks = {}) {
        this.trackInfo = document.getElementById('fs-track-info');
        this.trackTime = document.getElementById('fs-track-time');
        this.progressBar = document.getElementById('fs-progress-bar');
        this.progressFill = document.getElementById('fs-progress-fill');
        this.btnPlay = document.getElementById('fs-btn-play');
        this.mainPlayBtn = document.getElementById('btn-play');
        this.btnPrev = document.getElementById('fs-btn-prev');
        this.btnNext = document.getElementById('fs-btn-next');
        this.btnEco = document.getElementById('fs-btn-eco');
        this.btnSceneDj = document.getElementById('fs-btn-scene-dj');
        this.btnSubPrev = document.getElementById('fs-btn-subsong-prev');
        this.btnSubNext = document.getElementById('fs-btn-subsong-next');
        this.playbackStatus = document.getElementById('fs-playback-status');

        this.lastTrackTitle = '';
        this.lastTimeText = '';
        this.lastProgress = -1;
        this.lastSeekable = '';
        this.lastState = '';

        if (this.btnPlay) this.btnPlay.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onTogglePlay?.(); });
        if (this.btnPrev) this.btnPrev.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onPrev?.(); });
        if (this.btnNext) this.btnNext.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onNext?.(); });
        if (this.btnEco) this.btnEco.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onToggleEco?.(); });
        if (this.btnSceneDj) this.btnSceneDj.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onToggleSceneDj?.(); });
        if (this.btnSubPrev) this.btnSubPrev.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onSubsong?.(-1); });
        if (this.btnSubNext) this.btnSubNext.addEventListener('click', (e) => { e.stopPropagation(); callbacks?.onSubsong?.(1); });

        if (this.progressBar && typeof callbacks?.onSeek === 'function') {
            let scrubbing = false;
            const seekAtEvent = (e) => {
                if (this.progressBar.dataset.seekable !== 'true') return;
                const rect = this.progressBar.getBoundingClientRect();
                if (rect.width <= 0) return;
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                callbacks.onSeek(ratio);
            };
            this.progressBar.addEventListener('pointerdown', (e) => {
                if (this.progressBar.dataset.seekable !== 'true') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                scrubbing = true;
                this.progressBar.setPointerCapture?.(e.pointerId);
                seekAtEvent(e);
            });
            this.progressBar.addEventListener('pointermove', (e) => {
                if (!scrubbing) return;
                seekAtEvent(e);
            });
            const endScrub = (e) => {
                if (!scrubbing) return;
                scrubbing = false;
                if (this.progressBar.hasPointerCapture?.(e.pointerId)) {
                    this.progressBar.releasePointerCapture?.(e.pointerId);
                }
            };
            this.progressBar.addEventListener('pointerup', endScrub);
            this.progressBar.addEventListener('pointercancel', endScrub);
        }

        this.updatePlayState(false);
    }

    updateTrack(title) {
        if (!this.trackInfo) return;
        const nextTitle = String(title || '').trim() || '[ AWAITING INJECTION ]';
        if (nextTitle === this.lastTrackTitle && this.trackInfo.textContent === nextTitle) return;
        this.lastTrackTitle = nextTitle;
        this.trackInfo.textContent = nextTitle;
        this.trackInfo.title = nextTitle;
    }

    updateTimeline({ currentTime = '00:00', totalTime = '00:00', progress = 0, seekable = false } = {}) {
        const timeText = `${currentTime} / ${totalTime}`;
        if (this.trackTime && timeText !== this.lastTimeText) {
            this.trackTime.textContent = timeText;
            this.lastTimeText = timeText;
        }

        const clamped = Math.min(1, Math.max(0, Number(progress) || 0));
        if (this.progressFill && Math.abs(clamped - this.lastProgress) > 0.0005) {
            this.progressFill.style.transform = `scaleX(${clamped.toFixed(4)})`;
            this.lastProgress = clamped;
        }

        const nextSeekable = String(Boolean(seekable));
        if (this.progressBar && nextSeekable !== this.lastSeekable) {
            this.lastSeekable = nextSeekable;
            this.progressBar.dataset.seekable = nextSeekable;
        }
    }

    updateSubsongs({ visible = false, hasPrevious = false, hasNext = false } = {}) {
        for (const [button, enabled] of [[this.btnSubPrev, hasPrevious], [this.btnSubNext, hasNext]]) {
            if (!button) continue;
            button.classList.toggle('hidden', !visible);
            button.disabled = !enabled;
        }
    }

    updatePlayState(isPlaying) {
        this.updatePlaybackState(isPlaying ? 'playing' : 'idle');
    }

    updatePlaybackState(state) {
        const nextState = state || 'idle';
        if (nextState === this.lastState) return;
        this.lastState = nextState;

        const fsLabels = {
            idle: '[ INJECT ROM ]',
            loading: '[ DECODING ]',
            playing: '[ HALT BUS ]',
            paused: '[ RESUME BUS ]',
            error: '[ RETRY ROM ]'
        };
        const barLabels = {
            idle: 'INJECT ROM',
            loading: 'DECODING',
            playing: 'HALT BUS',
            paused: 'RESUME BUS',
            error: 'RETRY ROM'
        };
        const statusLabels = {
            idle: 'STANDBY',
            loading: 'DECODING',
            playing: 'BUS ACTIVE',
            paused: 'BUS HALTED',
            error: 'FAULT'
        };

        const isLoading = nextState === 'loading';
        if (this.playbackStatus) {
            this.playbackStatus.dataset.state = nextState;
            this.playbackStatus.textContent = statusLabels[nextState] || statusLabels.idle;
        }

        const mainPlayBtn = this.mainPlayBtn || document.getElementById('btn-play');
        for (const button of [this.btnPlay, mainPlayBtn]) {
            if (!button) continue;
            button.textContent = button === this.btnPlay
                ? (fsLabels[nextState] || fsLabels.idle)
                : (barLabels[nextState] || barLabels.idle);
            button.disabled = isLoading;
            button.setAttribute('aria-busy', String(isLoading));
            button.dataset.state = nextState;
        }
    }
}