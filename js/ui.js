// Minimal HUD, Field Notes, Interactive Trail Map & Reveal Overlays
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class UIManager {
    constructor() {
      this.titleScreen = document.getElementById('title-screen');
      this.startBtn = document.getElementById('start-btn');
      this.hud = document.getElementById('hud');
      this.fadeOverlay = document.getElementById('fade-overlay');
      this.cinemaTop = document.getElementById('cinema-top');
      this.cinemaBottom = document.getElementById('cinema-bottom');

      this.campNameEl = document.getElementById('hud-camp-name');
      this.progressSteps = Array.from(document.querySelectorAll('.progress-step'));

      this.gamepadBadge = document.getElementById('gamepad-badge');
      this.btnMute = document.getElementById('btn-mute');
      this.btnHelp = document.getElementById('btn-help');

      this.interactPrompt = document.getElementById('interact-prompt');
      this.interactKey = document.getElementById('interact-key');
      this.interactText = document.getElementById('interact-text');

      this.breathMeter = document.getElementById('breath-meter');
      this.breathFill = document.getElementById('breath-fill');

      this.revealBanner = document.getElementById('reveal-banner');

      this.saveToast = document.getElementById('save-toast');
      this.saveToastText = document.getElementById('save-toast-text');
      this.pointerHint = document.getElementById('pointer-hint');

      this.noteModal = document.getElementById('note-modal');
      this.noteCampTag = document.getElementById('note-camp-tag');
      this.noteElevation = document.getElementById('note-elevation');
      this.noteTitle = document.getElementById('note-title');
      this.noteBody = document.getElementById('note-body');
      this.noteSignature = document.getElementById('note-signature');
      this.noteCloseBtn = document.getElementById('note-close-btn');

      this.mapModal = document.getElementById('map-modal');
      this.mapCloseBtn = document.getElementById('map-close-btn');

      this.helpModal = document.getElementById('help-modal');
      this.helpCloseBtn = document.getElementById('help-close-btn');

      this.toastTimer = null;
      this.revealTimer = null;
      this.noteOpen = false;
      this.mapOpen = false;
      this.helpOpen = false;
    }

    isModalOpen() {
      return this.noteOpen || this.mapOpen || this.helpOpen;
    }

    hideTitleShowHud() {
      this.titleScreen.classList.remove('visible');
      this.titleScreen.classList.add('hidden');
      this.hud.classList.remove('hidden');
      this.pointerHint.classList.remove('hidden');
    }

    setGamepadConnected(connected) {
      if (connected) {
        this.gamepadBadge.classList.remove('hidden');
        this.pointerHint.classList.add('hidden');
      } else {
        this.gamepadBadge.classList.add('hidden');
      }
    }

    setMuted(muted) {
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    }

    updateHud(campName, activeCampId, highestCampId) {
      this.campNameEl.textContent = campName;
      for (const el of this.progressSteps) {
        const id = parseInt(el.dataset.camp, 10);
        el.classList.toggle('active', id === activeCampId);
        el.classList.toggle('reached', id <= highestCampId);
      }
    }

    showPrompt(text, inputMode) {
      this.interactKey.textContent = inputMode === 'gamepad' ? 'X' : 'E';
      this.interactText.textContent = text;
      this.interactPrompt.classList.remove('hidden');
    }

    hidePrompt() {
      this.interactPrompt.classList.add('hidden');
    }

    updateBreath(norm, visible) {
      this.breathMeter.classList.toggle('hidden', !visible);
      if (visible) {
        const pct = Math.max(0, Math.min(100, norm * 100));
        this.breathFill.style.width = `${pct.toFixed(1)}%`;
        this.breathFill.classList.toggle('low', norm < 0.28);
      }
    }

    showToast(message, durationMs = 3600) {
      this.saveToastText.textContent = message;
      this.saveToast.classList.remove('hidden');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.saveToast.classList.add('hidden');
      }, durationMs);
    }

    showRevealBanner(show) {
      this.revealBanner.classList.toggle('hidden', !show);
    }

    setLetterbox(active) {
      this.cinemaTop.classList.toggle('active', active);
      this.cinemaBottom.classList.toggle('active', active);
      this.hud.classList.toggle('cinematic', active);
    }

    openNote(noteData) {
      this.noteCampTag.textContent = noteData.campTag || 'FIELD NOTE';
      this.noteElevation.textContent = noteData.elevationLabel || '';
      this.noteTitle.textContent = noteData.title;
      this.noteBody.textContent = noteData.body;
      this.noteSignature.textContent = noteData.signature || '';
      this.noteModal.classList.remove('hidden');
      this.noteModal.classList.add('visible');
      this.noteOpen = true;
      this._releasePointerLock();
    }

    closeNote() {
      this.noteModal.classList.remove('visible');
      this.noteModal.classList.add('hidden');
      this.noteOpen = false;
    }

    openMap() {
      this.mapModal.classList.remove('hidden');
      this.mapModal.classList.add('visible');
      this.mapOpen = true;
      this._releasePointerLock();
    }

    closeMap() {
      this.mapModal.classList.remove('visible');
      this.mapModal.classList.add('hidden');
      this.mapOpen = false;
    }

    openHelp() {
      this.helpModal.classList.remove('hidden');
      this.helpModal.classList.add('visible');
      this.helpOpen = true;
      this._releasePointerLock();
    }

    closeHelp() {
      this.helpModal.classList.remove('visible');
      this.helpModal.classList.add('hidden');
      this.helpOpen = false;
    }

    _releasePointerLock() {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    }

    setFade(active) {
      this.fadeOverlay.classList.toggle('active', active);
    }
  }

  window.QuietAscent.UIManager = UIManager;
})();
