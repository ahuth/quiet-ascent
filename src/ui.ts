// Minimal HUD, Field Notes, Interactive Trail Map & Vista Overlays
function createUIModule() {

  interface UIInputLike {
    keyLabel(code: string): string;
  }
  interface UIJournalLike {
    open: boolean;
    show(page?: string | null): void;
  }
  interface HintItem {
    prefix?: string;
    key?: string;
    label: string;
  }
  interface ToastItem {
    message: string;
    key: string;
    page: string | null;
    left: number;
  }
  interface NoteData {
    title: string;
    heading?: string;
    body: string;
    signature?: string;
    picture?: HTMLElement;
    sketch?: boolean;
  }
  interface MapBoardData {
    id?: string;
    read?: boolean;
    trailMap?: { display(page: number, board?: MapBoardData): void; step(delta: number): void };
    locationTag?: string;
    elevTag?: string;
    markerTransform?: string;
    note?: NoteData;
    notePin?: { x: number; y: number; rot: number };
  }

  const byId = (id: string) => document.getElementById(id)!;

  class UIManager {
    input: UIInputLike;
    hud: HTMLElement;
    fadeOverlay: HTMLElement;
    cinemaTop: HTMLElement;
    cinemaBottom: HTMLElement;
    gamepadBadge: HTMLElement;
    btnMute: HTMLElement;
    btnHelp: HTMLElement;
    btnJournal: HTMLElement;
    noteHeading: HTMLElement;
    saveToast: HTMLElement;
    saveToastMark: HTMLElement;
    saveToastText: HTMLElement;
    controlHint: HTMLElement;
    _lastControlHintKey: string;
    noteModal: HTMLElement;
    noteTitle: HTMLElement;
    noteBody: HTMLElement;
    noteSignature: HTMLElement;
    noteCloseBtn: HTMLElement;
    mapModal: HTMLElement;
    mapLocationTag: HTMLElement | null;
    mapElevTag: HTMLElement | null;
    mapYouAreHere: HTMLElement | null;
    mapPinnedNote: HTMLElement;
    pinnedNoteTitle: HTMLElement | null;
    pinnedNoteCta: HTMLElement | null;
    mapCloseBtn: HTMLElement;
    activeMapData: MapBoardData | null;
    helpModal: HTMLElement;
    helpCloseBtn: HTMLElement;
    toasts: ToastItem[];
    toast: ToastItem | null;
    noteOpen: boolean;
    afterNote: (() => void) | null;
    mapOpen: boolean;
    helpOpen: boolean;
    journal: UIJournalLike | null;

    constructor(input: UIInputLike) {
      this.input = input;
      this.hud = byId('hud');
      this.fadeOverlay = byId('fade-overlay');
      this.cinemaTop = byId('cinema-top');
      this.cinemaBottom = byId('cinema-bottom');

      this.gamepadBadge = byId('gamepad-badge');
      this.btnMute = byId('btn-mute');
      this.btnHelp = byId('btn-help');
      this.btnJournal = byId('btn-journal');
      this.noteHeading = byId('note-heading');

      this.saveToast = byId('save-toast');
      this.saveToastMark = this.saveToast.querySelector('.toast-flame') as HTMLElement;
      this.saveToastText = byId('save-toast-text');
      this.controlHint = byId('control-hint');
      this._lastControlHintKey = '';

      this.noteModal = byId('note-modal');
      this.noteTitle = byId('note-title');
      this.noteBody = byId('note-body');
      this.noteSignature = byId('note-signature');
      this.noteCloseBtn = byId('note-close-btn');

      this.mapModal = byId('map-modal');
      this.mapLocationTag = document.getElementById('map-location-tag');
      this.mapElevTag = document.getElementById('map-elev-tag');
      this.mapYouAreHere = document.getElementById('map-you-are-here');
      this.mapPinnedNote = byId('map-pinned-note');
      this.pinnedNoteTitle = document.getElementById('pinned-note-title');
      this.pinnedNoteCta = document.getElementById('pinned-note-cta');
      this.mapCloseBtn = byId('map-close-btn');
      this.activeMapData = null;

      this.helpModal = byId('help-modal');
      this.helpCloseBtn = byId('help-close-btn');

      this.toasts = [];
      this.toast = null;
      this.noteOpen = false;
      this.afterNote = null;
      this.mapOpen = false;
      this.helpOpen = false;
      this.journal = null;
    }

    isModalOpen() {
      return this.noteOpen || this.mapOpen || this.helpOpen || !!this.journal?.open;
    }

    setGamepadConnected(connected: boolean) {
      if (connected) {
        this.gamepadBadge.classList.remove('hidden');
      } else {
        this.gamepadBadge.classList.add('hidden');
      }
    }

    showHint(items: HintItem[] | null, { interactive = false }: { interactive?: boolean } = {}) {
      if (!items || items.length === 0) {
        this.hideHint();
        return;
      }
      const key = items.map((it) => `${it.prefix || ''}:${it.key}:${it.label}`).join('|');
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
          if (it.prefix) wrap.append(it.prefix);

          if (it.key) {
            const k = document.createElement('span');
            k.className = 'keycap';
            k.textContent = it.key;
            wrap.appendChild(k);
          }

          const lbl = document.createElement('span');
          lbl.textContent = it.label;
          wrap.appendChild(lbl);

          this.controlHint.appendChild(wrap);
        });
      }
      this.controlHint.classList.toggle('interactive', interactive);
      this.controlHint.classList.remove('hidden');
    }

    hideHint() {
      this.controlHint.classList.remove('interactive');
      this.controlHint.classList.add('hidden');
    }

    setMuted(muted: boolean) {
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    }

    openJournal() {
      // Answering a message about a page opens that page. Any other time it's the map.
      const page = this.toast && this.toast.left > 0 ? this.toast.page : null;
      this.btnJournal.classList.remove('written');
      this.dropToasts(toast => Boolean(toast.key));
      this.journal?.show(page);
      this._releasePointerLock();
    }

    // Messages take turns, so none is lost behind another. A key in place of the star says
    // what to press, and means there is something new in the journal, on `page`.
    showToast(message: string, durationMs = 3600, key = '', page: string | null = null) {
      this.toasts.push({ message, key, page, left: durationMs / 1000 });
    }

    // Called only while the world is moving, so a message waits for a note or a page to be put away.
    updateToasts(dt: number) {
      if (this.toast) {
        this.toast.left -= dt;
        if (this.toast.left <= 0) this.saveToast.classList.add('hidden');
        // Gone before the next one comes, even when they say the same thing.
        if (this.toast.left <= -.45) this.toast = null;
      } else if (this.toasts.length) {
        const next = this.toasts.shift()!;
        this.toast = next;
        const { message, key } = next;
        this.saveToastMark.className = key ? 'keycap' : 'toast-flame';
        this.saveToastMark.textContent = key || '✦';
        this.saveToastText.textContent = message;
        this.saveToast.classList.remove('hidden');
        if (key) {
          this.btnJournal.classList.remove('written');
          void this.btnJournal.offsetWidth;
          this.btnJournal.classList.add('written');
        }
      }
    }

    dropToasts(unwanted: (toast: ToastItem) => boolean = () => true) {
      this.toasts = this.toasts.filter(toast => !unwanted(toast));
      if (this.toast && unwanted(this.toast)) this.toast.left = 0;
    }

    setLetterbox(active: boolean) {
      this.cinemaTop.classList.toggle('active', active);
      this.cinemaBottom.classList.toggle('active', active);
      this.hud.classList.toggle('cinematic', active);
    }

    openNote(noteData: NoteData, gamepadConnected = false, gamepadType = 'generic', isTouch = false) {
      const slideBtn = isTouch
        ? 'Swipe Down'
        : gamepadConnected
          ? (gamepadType === 'playstation' ? 'Circle' : 'B')
          : this.input.keyLabel('ShiftLeft');
      this.noteTitle.textContent = noteData.title;
      this.noteHeading.textContent = noteData.heading || '';
      this.noteHeading.hidden = !noteData.heading;
      this.noteBody.textContent = '';
      // A photograph or a drawing is the thing itself, with what is written on it underneath.
      this.noteModal.classList.toggle('pictured', !!noteData.picture);
      if (noteData.picture) {
        noteData.picture.className = 'note-picture';
        noteData.picture.setAttribute('role', 'img');
        noteData.picture.setAttribute('aria-label', noteData.title);
        this.noteBody.appendChild(noteData.picture);
      }
      if (noteData.sketch) {
        const sketch = document.createElement('img');
        sketch.src = 'pass-map.svg';
        sketch.alt = 'A hand-drawn dotted trail leading from Cinder Ridge over the pass to a lake, with an X on its island beside a bent pine.';
        sketch.style.cssText = 'display:block;width:100%;max-height:32vh;margin-bottom:12px';
        this.noteBody.appendChild(sketch);
      }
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
      // Whatever it was taken out of is still open underneath.
      const after = this.afterNote;
      this.afterNote = null;
      after?.();
    }

    openMap(mapData: MapBoardData | null = null, inputMode = 'keyboard', gamepadType = 'generic') {
      this.activeMapData = mapData;
      mapData?.trailMap?.display(0, mapData);
      if (mapData) {
        if (this.mapLocationTag && mapData.locationTag) {
          this.mapLocationTag.textContent = mapData.locationTag;
        }
        if (this.mapElevTag && mapData.elevTag) {
          this.mapElevTag.textContent = mapData.elevTag;
        }
        if (this.mapYouAreHere && mapData.markerTransform) {
          this.mapYouAreHere.setAttribute('transform', mapData.markerTransform);
          this.mapYouAreHere.style.display = '';
        }
        if (this.mapPinnedNote) {
          if (mapData.note && mapData.notePin) {
            const { x, y, rot } = mapData.notePin;
            this.mapPinnedNote.style.left = `${100 * x / 640}%`;
            this.mapPinnedNote.style.top = `${100 * y / 340}%`;
            this.mapPinnedNote.style.transform = `translate(-50%, -50%) rotate(${rot}rad)`;
            if (this.pinnedNoteTitle) this.pinnedNoteTitle.textContent = mapData.note.title || 'Climber’s Note';
            if (this.pinnedNoteCta) {
              if (inputMode === 'touch') {
                this.pinnedNoteCta.textContent = 'Tap note to read';
              } else if (inputMode === 'gamepad') {
                this.pinnedNoteCta.textContent = `Press ${gamepadType === 'playstation' ? '✕' : 'A'} to read`;
              } else {
                this.pinnedNoteCta.textContent = `Click or ${this.input.keyLabel('Space')} to read`;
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

    setFade(active: boolean, local = false) {
      if (active) this.fadeOverlay.classList.toggle('local', local);
      this.fadeOverlay.classList.toggle('active', active);
    }
  }

  return UIManager;
}
window.QuietAscent.UIManager = createUIModule();
