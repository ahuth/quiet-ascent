// Minimal HUD, Climber's Note Modal, Grapple Reticle & Toasts
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class UIManager {
    constructor() {
      this.titleScreen = document.getElementById('title-screen');
      this.startBtn = document.getElementById('start-btn');
      this.hud = document.getElementById('hud');
      this.fadeOverlay = document.getElementById('fade-overlay');

      this.campNameEl = document.getElementById('hud-camp-name');
      this.altitudeEl = document.getElementById('hud-altitude');
      this.altitudeFill = document.getElementById('altitude-fill');
      this.equipmentRow = document.getElementById('hud-equipment');

      this.gamepadBadge = document.getElementById('gamepad-badge');
      this.btnMute = document.getElementById('btn-mute');
      this.btnHelp = document.getElementById('btn-help');

      this.interactPrompt = document.getElementById('interact-prompt');
      this.interactKey = document.getElementById('interact-key');
      this.interactText = document.getElementById('interact-text');

      this.grappleReticle = document.getElementById('grapple-reticle');
      this.reticleLabel = document.getElementById('reticle-label');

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

      this.helpModal = document.getElementById('help-modal');
      this.helpCloseBtn = document.getElementById('help-close-btn');

      this.toastTimer = null;
      this.noteOpen = false;
      this.helpOpen = false;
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

    updateHud(altitudeMeters, campName, hasGrapple) {
      const alt = Math.max(0, Math.round(altitudeMeters));
      this.altitudeEl.textContent = `${alt} m`;
      const pct = Math.min(100, Math.max(0, (altitudeMeters / 54) * 100));
      this.altitudeFill.style.width = `${pct.toFixed(1)}%`;
      this.campNameEl.textContent = campName;
      if (hasGrapple) {
        this.equipmentRow.classList.remove('hidden');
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

    updateGrappleReticle(screenPos, inputMode) {
      if (!screenPos) {
        this.grappleReticle.classList.add('hidden');
        return;
      }
      this.grappleReticle.classList.remove('hidden');
      this.grappleReticle.style.left = `${screenPos.x}px`;
      this.grappleReticle.style.top = `${screenPos.y}px`;
      this.reticleLabel.textContent = inputMode === 'gamepad' ? 'RB · GRAPPLE' : 'SHIFT / CLICK · GRAPPLE';
    }

    showToast(message, durationMs = 3400) {
      this.saveToastText.textContent = message;
      this.saveToast.classList.remove('hidden');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.saveToast.classList.add('hidden');
      }, durationMs);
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
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    }

    closeNote() {
      this.noteModal.classList.remove('visible');
      this.noteModal.classList.add('hidden');
      this.noteOpen = false;
    }

    openHelp() {
      this.helpModal.classList.remove('hidden');
      this.helpModal.classList.add('visible');
      this.helpOpen = true;
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    }

    closeHelp() {
      this.helpModal.classList.remove('visible');
      this.helpModal.classList.add('hidden');
      this.helpOpen = false;
    }

    setFade(active) {
      if (active) {
        this.fadeOverlay.classList.add('active');
      } else {
        this.fadeOverlay.classList.remove('active');
      }
    }
  }

  window.QuietAscent.UIManager = UIManager;
})();
