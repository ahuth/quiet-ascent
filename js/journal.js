// Ada's journal. A page is drawn when she comes across something, in the order
// she came across it. What is not found is not hinted at: no slots, no counts.
//
// `knowledge` is the record. Its keys are pages, or things people have told her.
(function (QA) {
  // The words never describe the drawing. They are what it cannot show: how it felt, what
  // she heard, what she wonders, or something worth knowing later.
  // `told` adds a line for each thing she actually heard.
  const pages = {
    overlook: {
      title: 'Hemlock Point',
      text: 'It’s a lot further than I pictured. Nice to stop for a minute, though.',
      alt: 'The valley from a bench: a striped tower on a ridge, a creek, orange cliffs and the snowy summit.',
    },
    june: {
      title: 'June',
      text: 'Met June, who’s been listening to that tower on a handheld radio. The ridge has been closed for years. So who’s it for?',
      told: {
        'june-trail': 'The old trail still goes up there, through the yellow grass.',
        'june-valley': 'There’s a canyon you can’t see from the overlook. And a creek.',
      },
      alt: 'June, in a yellow jacket and teal headband with binoculars, and a small tower sending out a signal.',
    },
    tower: {
      title: 'The radio tower',
      text: 'You can see a waterfall across the valley from up here, and a rope bridge further along the ridge.',
      alt: 'A tall red and white radio tower on a grassy hill, with a hut beside it.',
    },
    rowan: {
      title: 'Rowan',
      text: 'Rowan drew the waterfall for weeks before noticing there’s a cave.',
      told: {
        'rowan-cave': 'It’s behind the falls. The pool’s only shin deep. Somebody left a paper on the shelf at the back.',
        'rowan-bridge': 'The rope bridge has two sections out. You can jump them.',
        'rowan-tower': 'The tower’s an old fire-lookout relay. The clicks are a rain gauge.',
      },
      alt: 'Rowan, with long red hair and a blue bobble hat, holding up a sketch of a waterfall.',
    },
    canyon: {
      title: 'Redrock Canyon',
      text: 'You’d never know this was here from the overlook. Quiet, too, apart from the water.',
      alt: 'A stream winding between steep orange canyon walls towards a distant waterfall.',
    },
    falls: {
      title: 'The falls',
      text: 'Heard it before I saw it. I’m soaked just from standing here.',
      alt: 'A tall waterfall dropping in two steps down an orange cliff into a pool, with a dark opening beside it.',
    },
    cave: {
      title: 'Behind the water',
      text: 'Walked straight through the water to get in, so now my boots are full. Who comes all the way back here?',
      alt: 'Looking out from a dark cave through falling water, with a lamp and a paper on a rock shelf.',
    },
    map: {
      title: 'Beyond Cinder Ridge',
      text: 'Found this in the cave. No name on it. I don’t know what’s over there, but somebody thought it was worth drawing.',
      image: 'js/pass-map.svg',
      alt: 'A hand-drawn dotted trail leading from Cinder Ridge over the pass to an unnamed X.',
    },
    creek: {
      title: 'Up the creek',
      text: 'Probably not the sensible way up. My socks are still dry. Mostly.',
      alt: 'A creek climbing towards the mountain, with a line hopping from rock to rock.',
    },
    bridge: {
      title: 'The rope bridge',
      text: 'It’s a long way down. I’ve decided not to think about it.',
      alt: 'A rope bridge with two missing sections, slung across a grey gorge.',
    },
    camp: {
      title: 'Cinder Ridge',
      text: 'Made it. My feet hurt, but my head’s clearer than when I started.',
      alt: 'An orange tent and a campfire in a meadow below the snowy summit.',
    },
  };
  const facts = Object.values(pages).flatMap(page => Object.keys(page.told || {}));

  // Where each place is met. Everything comes from the level plan, so a landmark that
  // moves takes its page with it. `rise` keeps a cliff top apart from the canyon under it.
  function places(plan, graph) {
    const { overlook, tower, falls, camp, bridge, gorges, water } = plan;
    const round = (key, x, z, r, y, rise = 7) =>
      ({ key, near: p => Math.hypot(p.x - x, p.z - z) < r && Math.abs(p.y - (y ?? graph.getGroundHeight(x, z))) < rise });
    const [cx, cz, cy, half] = gorges.redrock[2], [ux, uz, uy] = water.creek.points[10];
    const span = Math.hypot(bridge.to[0] - bridge.from[0], bridge.to[1] - bridge.from[1]);
    return [
      round('overlook', overlook.x, overlook.z, overlook.r + 3, overlook.y),
      round('tower', tower.x, tower.z, tower.r + 5, tower.y),
      round('canyon', cx, cz, half + 5, cy),
      round('falls', falls.x, falls.z, falls.radius * 3, falls.pool),
      { key: 'cave', near: p => graph.insideCave(p) },
      round('creek', ux, uz, 9, uy),
      round('bridge', (bridge.from[0] + bridge.to[0]) / 2, (bridge.from[1] + bridge.to[1]) / 2, span / 2 + 4, bridge.y),
      round('camp', camp.x, camp.z, camp.r - 1, camp.y),
    ];
  }

  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };

  class Journal {
    constructor(knowledge, { still = false, started } = {}) {
      this.knowledge = knowledge;
      this.started = started;
      this.motion = still ? null : window.matchMedia('(prefers-reduced-motion: reduce)');
      this.modal = document.getElementById('journal-modal');
      this.book = this.modal.querySelector('.journal-book');
      this.sides = [...this.modal.querySelectorAll('.journal-side')];
      this.back = this.modal.querySelector('.journal-back');
      this.next = this.modal.querySelector('.journal-next');
      this.wide = window.matchMedia('(min-aspect-ratio: 11/10)');
      this.sheets = new Map();
      // Pages with something on them she hasn't looked at, and whether the drawing is new too.
      this.fresh = new Map();
      this.at = 0;
      this.open = false;
      // The pencil notes on a drawing need the handwriting to be there first.
      const font = document.fonts?.load(`40px ${QA.Sketch.hand}`).catch(() => {});
      this.ready = Promise.race([font, new Promise(done => setTimeout(done, 1500))]);
      this.back.onclick = () => this.turn(-1);
      this.next.onclick = () => this.turn(1);
      this.wide.addEventListener('change', () => { if (this.open) this.show(); });
      this.book.onpointerdown = e => { this.press = e.clientX; };
      this.book.onpointerup = e => {
        if (this.press == null) return;
        const moved = e.clientX - this.press, box = this.book.getBoundingClientRect();
        this.press = null;
        if (Math.abs(moved) > 36) this.turn(moved < 0 ? 1 : -1);
        else if (Math.abs(moved) < 8) this.turn(e.clientX > box.left + box.width / 2 ? 1 : -1);
      };
      this.book.onpointercancel = () => { this.press = null; };
    }

    get still() { return !this.motion || this.motion.matches; }
    get per() { return this.wide.matches ? 2 : 1; }

    // The first page is the line the game opens on, dated the day this climb began.
    entries() { return ['intro', ...Object.keys(this.knowledge()).filter(key => pages[key])]; }

    add(key, isNew = true) { this.fresh.set(key, isNew || this.fresh.get(key)); }
    clear() { this.sheets.clear(); this.fresh.clear(); this.at = 0; }

    // Opens at whatever is new, or where it was left.
    show() {
      const entries = this.entries();
      if (this.fresh.size) this.at = entries.indexOf([...this.fresh.keys()][0]);
      this.at = Math.max(0, Math.min(entries.length - 1, this.at));
      this.at -= this.at % this.per;
      this.modal.classList.replace('hidden', 'visible');
      this.open = true;
      this.held = true;
      this.lay();
      this.grow(1);
    }

    // The page grows out of the book in her hand, or shrinks back to it.
    grow(way) {
      this.growing?.cancel();
      if (this.still || !this.from) return;
      const frame = this.modal.querySelector('.journal-frame');
      const small = { transform: `translate(${this.from.x - innerWidth / 2}px, ${this.from.y - innerHeight / 2}px) scale(.12)`, opacity: 0 };
      const full = { transform: 'none', opacity: 1 };
      this.growing = frame.animate(way > 0 ? [small, { opacity: 1, offset: .5 }, full] : [full, { opacity: 1, offset: .5 }, small],
        { duration: way > 0 ? 240 : 190, easing: way > 0 ? 'cubic-bezier(.2,.7,.3,1)' : 'ease-in', fill: way > 0 ? 'none' : 'forwards' });
    }

    close() {
      if (!this.open) return;
      this.leaf?.finish();
      this.grow(-1);
      this.modal.classList.replace('visible', 'hidden');
      this.open = false;
      this.onclose?.();
    }

    // Puts the current pages in the book.
    lay() {
      const entries = this.entries();
      this.sides.forEach((side, i) => side.replaceChildren(...i < this.per ? [this.sheet(entries[this.at + i])] : []));
      this.back.hidden = this.at === 0;
      this.next.hidden = this.at + this.per >= entries.length;
      for (let i = 0; i < this.per; i++) this.sketch(entries[this.at + i]);
    }

    turn(step) {
      this.leaf?.finish();
      const to = this.at + step * this.per;
      if (to < 0 || to >= this.entries().length) return;
      const old = this.sides.map(side => side.firstChild);
      this.at = to;
      this.onturn?.();
      if (this.still || this.per === 1) {
        this.lay();
        if (!this.still) this.sides[0].firstChild.animate([{ opacity: 0, transform: `translateX(${step * 5}%)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
        return;
      }
      // One leaf swings over the spine: the old page on its face, the new one on its back.
      const forward = step > 0, leaf = make('div', 'journal-leaf ' + (forward ? 'forward' : 'backward')), face = make('div', 'journal-face'), back = make('div', 'journal-face behind');
      this.lay();
      const [left, right] = this.sides, lands = (forward ? left : right).firstChild;
      face.append(old[forward ? 1 : 0]);
      back.append(lands);
      (forward ? left : right).replaceChildren(old[forward ? 0 : 1]);
      leaf.append(face, back);
      this.book.append(leaf);
      const swing = leaf.animate([{ transform: 'rotateY(0)' }, { transform: `rotateY(${forward ? -180 : 180}deg)` }], { duration: 620, easing: 'cubic-bezier(.45,.05,.3,1)' });
      const done = () => {
        if (this.leaf !== swing) return;
        this.leaf = null;
        leaf.remove();
        (forward ? left : right).replaceChildren(lands);
      };
      this.leaf = swing;
      swing.finish = (finish => () => { finish.call(swing); done(); })(swing.finish);
      swing.onfinish = done;
    }

    // One side of a leaf. Each is made once and kept, drawing and all.
    sheet(key) {
      if (!key) return make('article', 'journal-page');
      const page = pages[key];
      if (!this.sheets.has(key)) {
        const el = make('article', 'journal-page');
        if (page?.told) el.classList.add('journal-person');
        if (!page) {
          el.classList.add('journal-words');
          const day = this.started();
          if (day) el.append(make('h2', '', new Date(day).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })));
          el.append(make('p', '', document.querySelector('.loading-quote')?.textContent.trim()));
        } else {
          const art = make(page.image ? 'img' : 'canvas', page.image ? 'journal-found' : 'journal-art');
          if (page.image) { art.src = page.image; art.alt = page.alt; art.draggable = false; } else {
            art.width = 1300; art.height = 910;
            art.setAttribute('role', 'img');
            art.setAttribute('aria-label', page.alt);
          }
          el.append(make('h2', '', page.title), art, make('p', '', page.text), make('div', 'journal-told'));
        }
        this.sheets.set(key, el);
      }
      const el = this.sheets.get(key), told = Object.entries(page?.told || {}).filter(([fact]) => this.knowledge()[fact]);
      el.querySelector('.journal-told')?.replaceChildren(...told.map(([, line]) => make('p', '', line)));
      return el;
    }

    // A new page is drawn while she watches. After that it is simply there.
    async sketch(key) {
      const canvas = this.sheets.get(key)?.querySelector('canvas'), isNew = this.fresh.get(key);
      this.fresh.delete(key);
      if (!canvas || canvas.drawn) return;
      canvas.drawn = true;
      await this.ready;
      const ctx = canvas.getContext('2d'), seed = [...key].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0) | 0, 5);
      ctx.scale(canvas.width / 1000, canvas.width / 1000);
      const sketch = new QA.Pencil(seed);
      QA.sketches[key](sketch);
      sketch.draw(ctx, isNew && !this.still ? 2600 : 0);
    }

    input(input) {
      const push = Math.abs(input.moveX) > .5 ? Math.sign(input.moveX) : 0, step = input.pageStep || (this.held ? 0 : push);
      this.held = !!push;
      if (input.journalPressed || input.interactPressed || input.cancelPressed || input.jumpPressed) this.close();
      else if (step) this.turn(step);
    }

    // What the open pages say, for playtest mode.
    read() {
      return this.entries().slice(this.at, this.at + this.per).map(key => [...this.sheets.get(key).children].map(el => el.textContent).filter(Boolean).join('\n'));
    }
  }

  Object.assign(Journal, { pages, places, knows: key => Object.hasOwn(pages, key) || facts.includes(key) });
  QA.Journal = Journal;
})(window.QuietAscent);
