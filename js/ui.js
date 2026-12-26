// Minimal HUD, Field Notes, Interactive Trail Map & Reveal Overlays
(function () {
  window.QuietAscent = window.QuietAscent || {};

  class UIManager {
    constructor() {
      this.hud = document.getElementById('hud');
      this.fadeOverlay = document.getElementById('fade-overlay');
      this.cinemaTop = document.getElementById('cinema-top');
      this.cinemaBottom = document.getElementById('cinema-bottom');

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
      this.controlHint = document.getElementById('control-hint');
      this._lastControlHintKey = '';

      this.noteModal = document.getElementById('note-modal');
      this.noteTitle = document.getElementById('note-title');
      this.noteBody = document.getElementById('note-body');
      this.noteSignature = document.getElementById('note-signature');
      this.noteCloseBtn = document.getElementById('note-close-btn');

      this.mapModal = document.getElementById('map-modal');
      this.mapLocationTag = document.getElementById('map-location-tag');
      this.mapElevTag = document.getElementById('map-elev-tag');
      this.mapYouAreHere = document.getElementById('map-you-are-here');
      this.mapPinnedNote = document.getElementById('map-pinned-note');
      this.pinnedNoteTitle = document.getElementById('pinned-note-title');
      this.pinnedNoteCta = document.getElementById('pinned-note-cta');
      this.mapCloseBtn = document.getElementById('map-close-btn');
      this.activeMapData = null;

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

    setGamepadConnected(connected) {
      if (connected) {
        this.gamepadBadge.classList.remove('hidden');
      } else {
        this.gamepadBadge.classList.add('hidden');
      }
    }

    showControlHint(items) {
      if (!items || items.length === 0) {
        this.hideControlHint();
        return;
      }
      const key = items.map((it) => `${it.key}:${it.label}`).join('|');
      if (key !== this._lastControlHintKey) {
        this._lastControlHintKey = key;
        this.controlHint.textContent = '';
        items.forEach((it, idx) => {
          if (idx > 0) {
            const sep = document.createElement('span');
            sep.className = 'control-hint-sep';
            this.controlHint.appendChild(sep);
          }
          const wrap = document.createElement('span');
          wrap.className = 'control-hint-item';

          const k = document.createElement('span');
          k.className = 'keycap';
          k.textContent = it.key;
          wrap.appendChild(k);

          const lbl = document.createElement('span');
          lbl.textContent = it.label;
          wrap.appendChild(lbl);

          this.controlHint.appendChild(wrap);
        });
      }
      this.controlHint.classList.remove('hidden');
    }

    hideControlHint() {
      this.controlHint.classList.add('hidden');
    }

    setMuted(muted) {
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    }

    showPrompt(text, inputMode, gamepadType) {
      if (inputMode === 'touch') {
        this.interactKey.textContent = 'Tap';
      } else if (inputMode === 'gamepad') {
        this.interactKey.textContent = gamepadType === 'playstation' ? '□' : 'X';
      } else {
        this.interactKey.textContent = 'E';
      }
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

    openNote(noteData, gamepadConnected = false, gamepadType = 'generic', isTouch = false) {
      const slideBtn = isTouch
        ? 'Swipe Down'
        : gamepadConnected
          ? (gamepadType === 'playstation' ? 'Circle' : 'B')
          : 'Shift';
      this.noteTitle.textContent = noteData.title;
      this.noteBody.textContent = '';
      const parts = noteData.body.split('{SLIDE_BTN}');
      for (let i = 0; i < parts.length; i++) {
        if (parts[i]) this.noteBody.appendChild(document.createTextNode(parts[i]));
        if (i < parts.length - 1) {
          const kbd = document.createElement('kbd');
          kbd.className = 'note-key';
          kbd.textContent = slideBtn;
          this.noteBody.appendChild(kbd);
        }
      }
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

    openMap(mapData = null, inputMode = 'keyboard', gamepadType = 'generic') {
      this.activeMapData = mapData;
      if (mapData) {
        if (this.mapLocationTag && mapData.locationTag) {
          this.mapLocationTag.textContent = mapData.locationTag;
        }
        if (this.mapElevTag && mapData.elevTag) {
          this.mapElevTag.textContent = mapData.elevTag;
        }
        if (this.mapYouAreHere && mapData.mapX !== undefined && mapData.mapY !== undefined) {
          this.mapYouAreHere.setAttribute('transform', `translate(${mapData.mapX}, ${mapData.mapY})`);
          this.mapYouAreHere.style.display = '';
        }
        if (this.mapPinnedNote) {
          this.mapPinnedNote.classList.remove('pos-bottom-right', 'pos-top-left', 'pos-top-right');
          if (mapData.note) {
            const corner = mapData.noteCorner || 'pos-bottom-right';
            this.mapPinnedNote.classList.add(corner);
            if (this.pinnedNoteTitle) this.pinnedNoteTitle.textContent = mapData.note.title || 'Climber’s Note';
            if (this.pinnedNoteCta) {
              if (inputMode === 'touch') {
                this.pinnedNoteCta.textContent = 'Tap note to read';
              } else if (inputMode === 'gamepad') {
                this.pinnedNoteCta.textContent = `Press ${gamepadType === 'playstation' ? '✕' : 'A'} to read`;
              } else {
                this.pinnedNoteCta.textContent = 'Click or Space to read';
              }
            }
            this.mapPinnedNote.classList.remove('hidden');
          } else {
            this.mapPinnedNote.classList.add('hidden');
          }
        }
      }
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
