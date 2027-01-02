// Ada's journal. A page is drawn when she comes across something, in the order
// she came across it. What is not found is not hinted at: no slots, no counts.
//
// It opens at her map (js/journal-map.js). Notes on the map lead to the pages.
//
// `knowledge` is the record. Its keys are pages, things people have told her, or lengths of
// trail and water on the map.
function journalPages() {
  const before = (known: Record<string, unknown>, a: string, b: string) => {
    const keys = Object.keys(known), ia = keys.indexOf(a), ib = keys.indexOf(b);
    return ia >= 0 && (ib < 0 || ia < ib);
  };
  // The words never describe the drawing. They are what it cannot show: how it felt, what
  // she heard, what she wonders, or something worth knowing later.
  // `told` adds a line for each thing she actually heard.
  return {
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
      image: 'pass-map.svg',
      alt: 'A hand-drawn dotted trail leading from Cinder Ridge over the pass to a lake, with an X on its island beside a bent pine.',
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

    // ------------------------------------------------------------ WOODLAND 2
    pass: {
      title: 'Over the pass',
      text: 'I keep turning round to look. It’s a good hill for turning round.',
      alt: 'Looking back through a notch between two rocky slopes at the striped radio tower, far off on its ridge.',
    },
    cabins: {
      title: 'The cabins',
      text: 'I’d forgotten some people just live in places like this. Or used to.',
      told: { 'cabins-marks': 'One of them has three kids’ heights on the door frame, every summer up to 1974.' },
      alt: 'A cabin with a gap in its porch, a shuttered one behind it, and washing on a line.',
    },
    tomas: {
      title: 'Tomas',
      text: 'Tomas is fixing the porch on his aunt’s cabin. The porch is winning.',
      told: {
        'tomas-porch': 'He says everything here is on its way back to being woods.',
        'tomas-cabins': 'The one with no door has been open for years. Don’t lean on its porch.',
        'tomas-trail': 'There’s a ranger station further up, never locked, and then a bench you can see his roof from.',
        'tomas-station': 'He borrows a hammer from the station, and always writes it down.',
      },
      alt: 'Tomas, in a wide hat and glasses, with a bent board over his shoulder.',
    },
    station: {
      title: 'The ranger station',
      text: 'Not locked. Beds made, nobody in. I wiped my feet.',
      told: {
        'station-map': 'The 1949 map still shows the Upper Station, past Split Rock. Somebody crossed out the bridge.',
        'station-trails': 'One trail is off the list: Upper Station, withdrawn 1952, bridge out.',
        'station-survey': 'They measured the widest tree with a clothes line.',
        'station-ledger': 'One January the snow buried the stick for measuring snow.',
        'station-bear': 'There’s a bear. She’s after the syrup.',
      },
      alt: 'A long ranger station with a porch, a flag and a power line, between two enormous trees.',
    },
    split: {
      title: 'Upper Station trail, 1938',
      text: 'There was another ranger station. Apparently you went through a rock to get there.',
      textFor: (known: Record<string, unknown>) =>
        before(known, 'upper', 'split') ? 'So that’s what the trail used to look like.'
          : before(known, 'rock', 'split') ? 'I know that tree. I thought that was a dead end.'
            : 'There was another ranger station. Apparently you went through a rock to get there.',
      photo: 'split',
      alt: 'An old brown photograph of a trail crew in front of a great split boulder with a cedar growing over the gap.',
    },
    view: {
      title: 'The long view',
      text: 'I walked all of that. My legs already knew.',
      alt: 'A bench above miles of forest, with the lake and its island, some cabin roofs, and the radio tower on the skyline.',
    },
    lake: {
      title: 'The lake',
      text: 'I was going to skim a stone and then I didn’t want to.',
      textFor: (known: Record<string, unknown>) =>
        known.map ? 'There’s the island from the cave map. It looks smaller on paper.'
          : 'I was going to skim a stone and then I didn’t want to.',
      alt: 'A dock and a small boat on perfectly still water, with the far woods upside down in it.',
    },
    ines: {
      title: 'Ines',
      text: 'Ines comes down for the quiet. So we had some.',
      told: {
        'ines-boat': 'Anyone can take the boat. You only have to bring it back.',
        'ines-island': 'There’s a pine round the far side of the island that’s bent nearly double.',
        'ines-quiet': 'She used to bring a book.',
      },
      alt: 'Ines, with grey hair in a knot, a scarf and a cup, and her eyes shut.',
    },
    island: {
      title: 'The island',
      text: 'My arms are going to hurt tomorrow. Nobody can shout for you out here.',
      alt: 'A bent pine leaning out over the water, with the boat pulled up on the shore.',
    },
    box: {
      title: 'A tin box',
      text: 'I put everything back the way it was.',
      told: {
        'box-photo': 'A photo of three kids on the dock. One of them’s a blur.',
        'box-letter': 'Peter wants to fly planes, or else drive the bus. Ruth has the best writing. Annie wants a dog.',
        'box-drawing': 'A drawing of the lake, with a fish bigger than the boat.',
        'box-marble': 'A blue marble with a chip in it.',
        'box-note': '“Peter, Ruth and Annie buried this.” August 9, 1974. They said they’d come back when they were old.',
      },
      alt: 'An open tin box between tree roots, with papers and a marble in it.',
    },
    family: {
      title: '“Lake, August”',
      text: 'From the box. They’d be older than my mum now.',
      photo: 'family',
      alt: 'A faded colour photograph of a woman and three children on the lake dock.',
    },
    rock: {
      title: 'The split rock',
      text: 'It looks like the end of the path. There’s air coming through, though.',
      textFor: (known: Record<string, unknown>) =>
        before(known, 'split', 'rock') ? 'That’s the rock from the photo. It looks choked up now, but there’s air coming through.'
          : 'It looks like the end of the path. There’s air coming through, though.',
      alt: 'A great boulder split down the middle, with a cedar standing over the gap and ferns filling it.',
    },
    ravine: {
      title: 'The ravine',
      text: 'I came down a way I couldn’t go back up, so that settled that.',
      alt: 'A narrow ravine with a stream, and a huge fallen trunk across it with the middle gone.',
    },
    upper: {
      title: 'Another station',
      text: 'None of the signs mention it. They left the kettle.',
      told: {
        'upper-log': 'The bridge went one night in September. They closed for the winter, and then it just stayed closed.',
        'upper-weather': 'They wrote the weather down every three hours and sent a copy to a laboratory.',
        'upper-slip': 'Four crates for the laboratory, to wait here until the upper road was clear.',
      },
      alt: 'A small station with half its roof down, crates in the lean-to, and ferns up to the door.',
    },
    rangers: {
      title: 'Forty crates',
      text: 'From the wall of the other station. I’d like to know what was in them.',
      photo: 'rangers',
      alt: 'An old brown photograph of two rangers standing by some crates.',
    },
    rim: {
      title: 'Canyon Rim',
      text: 'I thought I was nearly there.',
      alt: 'The edge of an enormous canyon, wall behind wall, with the snowy summit beyond it.',
    },
  };
}
type JournalPages = ReturnType<typeof journalPages>;
type PageId = keyof JournalPages;
type JournalFact = { [P in PageId]: JournalPages[P] extends { told: infer T } ? keyof T : never }[PageId];

function createJournalModule(QA: Window['QuietAscent']) {
  type JournalPageDef = { title: string; text: string; textFor?: (known: Record<string, unknown>) => string; alt: string; told?: Record<string, string>; image?: string; photo?: string };
  const pages: Record<string, JournalPageDef> = journalPages();
  const facts = Object.values(pages).flatMap(page => page.told ? Object.keys(page.told) : []);

  interface JournalPlan {
    overlook: { x: number; y: number; z: number; r: number };
    tower: { x: number; y: number; z: number; r: number };
    falls: { x: number; z: number; pool: number; radius: number };
    camp: { x: number; y: number; z: number; r: number };
    bridge: { from: [number, number]; to: [number, number]; y: number };
    gorges: { redrock: [number, number, number, number][] };
    water: { creek: { points: [number, number, number][] } };
    places: Record<string, [number, number]>;
    spanner: { at: [number, number] };
  }
  interface JournalGraph {
    getGroundHeight(x: number, z: number): number | null;
    insideCave(p: { x: number; y: number; z: number }): boolean;
    gorge: { ravine: { nearest(x: number, z: number): { d: number; v(i: number): number } | null } };
  }
  interface JournalInput {
    moveX: number;
    moveZ: number;
    lastInputMode: string;
    pageStep: number;
    rowStep: number;
    jumpPressed: boolean;
    interactPressed: boolean;
    journalPressed: boolean;
    cancelPressed: boolean;
    mapStep: number;
  }
  type SheetArticle = HTMLElement & { drawn?: Set<string> };
  type DrawnCanvas = HTMLCanvasElement & { drawn?: boolean };

  // Where each place is met. Everything comes from the level plan, so a landmark that
  // moves takes its page with it. `rise` keeps a cliff top apart from the canyon under it.
  function places(plan: JournalPlan, graph: JournalGraph) {
    const { overlook, tower, falls, camp, bridge, gorges, water } = plan;
    const round = (key: string, x: number, z: number, r: number, y: number | undefined, rise = 7) =>
      ({ key, near: (p: { x: number; y: number; z: number }) => Math.hypot(p.x - x, p.z - z) < r && Math.abs(p.y - (y ?? graph.getGroundHeight(x, z) ?? 0)) < rise });
    const [cx, cz, cy, half] = gorges.redrock[2], [ux, uz, uy] = water.creek.points[10];
    const span = Math.hypot(bridge.to[0] - bridge.from[0], bridge.to[1] - bridge.from[1]);
    const spot = (key: string, name: string, r: number, rise?: number) => { const p = plan.places[name]; return round(key, p[0], p[1], r, undefined, rise); }, beck = graph.gorge.ravine, [bx, , bz] = [plan.spanner.at[0], 0, plan.spanner.at[1]];
    return [
      round('overlook', overlook.x, overlook.z, overlook.r + 3, overlook.y),
      round('tower', tower.x, tower.z, tower.r + 5, tower.y),
      round('canyon', cx, cz, half + 5, cy),
      round('falls', falls.x, falls.z, falls.radius * 3, falls.pool),
      { key: 'cave', near: (p: { x: number; y: number; z: number }) => graph.insideCave(p) },
      round('creek', ux, uz, 9, uy),
      round('bridge', (bridge.from[0] + bridge.to[0]) / 2, (bridge.from[1] + bridge.to[1]) / 2, span / 2 + 4, bridge.y),
      round('camp', camp.x, camp.z, camp.r - 1, camp.y),
      spot('pass', 'pass', 8), spot('cabins', 'cabins', 17), spot('station', 'station', 17), spot('view', 'overlook', 9), spot('lake', 'dock', 15), spot('island', 'island', 13),
      spot('rock', 'splitRock', 7), { key: 'ravine', near: (p: { x: number; y: number; z: number }) => { const n = beck.nearest(p.x, p.z); return !!n && Math.hypot(p.x - bx, p.z - bz) < 32 && n.d < n.v(3) + 1 && p.y < n.v(2) + 5; } },
      spot('upper', 'oldStation', 11), spot('rim', 'lip', 8),
    ];
  }

  const charts: Record<string, { title: string; alt: string }> = {
    chart: { title: 'The way so far', alt: 'Ada’s pencil map of where she has been.' },
    chart2: { title: 'Past Cinder Ridge', alt: 'Ada’s pencil map of the old forest past Cinder Ridge.' },
  };
  const seedOf = (key: string) => [...key].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0) | 0, 5);
  function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  // Gone round twice in a hurry, and a star in red pencil.
  const RING = '<svg class="note-ring" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M14 9C36 1 74 1 90 11S95 34 62 37 8 35 4 22 22 4 56 3 99 13 96 23 78 36 50 37"/></svg>';
  const STAR = '<svg class="note-star" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2l.6 16M3 6l14 8.5M17 5.5L3.5 14"/></svg>';

  class Journal {
    static pages = pages;
    static places = places;
    static knows = (key: string) => Object.hasOwn(pages, key) || facts.includes(key) || QA.journalMap.stretches.some((stretch: { key: string }) => stretch.key === key);

    knowledge: () => Record<string, unknown>;
    started?: () => number | string | null;
    motion: MediaQueryList | null;
    modal: HTMLElement;
    book: HTMLElement;
    sides: HTMLElement[];
    tab: HTMLElement;
    back: HTMLElement;
    next: HTMLElement;
    wide: MediaQueryList;
    sheets: Map<string, SheetArticle>;
    fresh: Map<string, boolean>;
    strokes: Set<string>;
    picked: string | null;
    at: number;
    shown: string[];
    open: boolean;
    ready: Promise<unknown>;
    press: number | null = null;
    held = false;
    leaf: Animation | null = null;
    growing: Animation | null = null;
    from: { x: number; y: number } | null = null;
    onclose?: () => void;
    onread?: () => void;
    onturn?: () => void;

    constructor(knowledge: () => Record<string, unknown>, { still = false, started }: { still?: boolean; started?: () => number | string | null } = {}) {
      this.knowledge = knowledge;
      this.started = started;
      this.motion = still ? null : window.matchMedia('(prefers-reduced-motion: reduce)');
      this.modal = document.getElementById('journal-modal')!;
      this.book = this.modal.querySelector('.journal-book') as HTMLElement;
      this.sides = [...this.modal.querySelectorAll('.journal-side')] as HTMLElement[];
      this.tab = this.modal.querySelector('.journal-tab') as HTMLElement;
      this.back = this.modal.querySelector('.journal-back') as HTMLElement;
      this.next = this.modal.querySelector('.journal-next') as HTMLElement;
      this.wide = window.matchMedia('(min-aspect-ratio: 11/10)');
      this.sheets = new Map();
      // Pages with something on them she hasn't looked at, and whether the drawing is new too.
      this.fresh = new Map();
      // What has gone on the map since she last looked at it, and the note she has picked out.
      this.strokes = new Set();
      this.picked = null;
      this.at = 0;
      this.shown = [];
      this.open = false;
      // The pencil notes on a drawing need the handwriting to be there first.
      const font = document.fonts?.load(`40px ${QA.Sketch.hand}`).catch(() => {});
      this.ready = Promise.race([font, new Promise(done => setTimeout(done, 1500))]);
      this.tab.onclick = () => this.goTo(this.chartOf(this.picked));
      this.back.onclick = () => this.turn(-1);
      this.next.onclick = () => this.turn(1);
      this.wide.addEventListener('change', () => {
        if (!this.open) return;
        this.leaf?.finish();
        this.at = this.leafOf(this.onMap ? this.chartOf(this.picked) : this.picked && this.shown.includes(this.picked) ? this.picked : this.shown[0]);
        this.lay();
        this.hold();
      });
      // Pressing on paper doesn't take the keyboard off the note she has picked out.
      this.book.onmousedown = e => e.preventDefault();
      this.book.onpointerdown = e => { this.press = e.clientX; };
      this.book.onpointerup = e => {
        if (this.press == null) return;
        const moved = e.clientX - this.press, box = this.book.getBoundingClientRect();
        this.press = null;
        if (Math.abs(moved) > 36) this.turn(moved < 0 ? 1 : -1);
        // A tap that misses a note shouldn't leave the map.
        else if (Math.abs(moved) < 8 && !(e.target as Element | null)?.closest('.journal-map')) this.turn(e.clientX > box.left + box.width / 2 ? 1 : -1);
      };
      this.book.onpointercancel = () => { this.press = null; };
    }

    get still() { return !this.motion || this.motion.matches; }
    get per() { return this.wide.matches ? 2 : 1; }

    get onMap() { return this.shown.some(key => Boolean(charts[key])); }
    // The map that has the note for a page on it.
    chartOf(key: string | null) { return (key && QA.journalMap.notes[key]?.sheet) || 'chart'; }
    found() { return Object.keys(this.knowledge()).filter(key => Boolean(pages[key])); }

    // The line the game opens on, dated the day this climb began, faces the map. On a narrow
    // screen there is one page at a time, and the map is first. It is `chart` here, as `map` is
    // the page for the one she finds in the cave. Once she is over the pass there is a second map,
    // and the two lie open side by side.
    entries() {
      const known = this.knowledge(), further = Object.keys(known).some(key => this.chartOf(key) === 'chart2' || QA.journalMap.stretches.some((s: { key: string; sheet?: string }) => s.key === key && s.sheet === 'chart2'));
      return [...(further ? ['chart', 'chart2', 'intro'] : this.per === 2 ? ['intro', 'chart'] : ['chart', 'intro']), ...this.found()];
    }

    leafOf(key: string) { const i = Math.max(0, this.entries().indexOf(key)); return i - i % this.per; }

    add(key: string, isNew = true) { this.fresh.set(key, isNew || !!this.fresh.get(key)); if (isNew) this.strokes.add(key); }
    walked(key: string) { this.strokes.add(key); }
    clear() { this.sheets.clear(); this.fresh.clear(); this.strokes.clear(); this.picked = null; this.shown = []; this.at = 0; }

    // Opens at the page asked for, or at the map with a hand on the first new note if there is one.
    show(page: string | null = null) {
      const found = this.found();
      if (page) this.picked = page;
      else if (this.fresh.size) this.picked = found.find(key => this.fresh.has(key)) || null;
      else if (!this.picked || !found.includes(this.picked)) this.picked = found[found.length - 1] || null;
      this.at = this.leafOf(page || this.chartOf(this.picked));
      this.modal.classList.replace('hidden', 'visible');
      this.open = true;
      this.held = true;
      this.lay();
      this.hold();
      this.grow(1);
    }

    // The page grows out of the book in her hand, or shrinks back to it.
    grow(way: number) {
      this.growing?.cancel();
      if (this.still || !this.from) return;
      const frame = this.modal.querySelector('.journal-frame') as HTMLElement;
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
      this.shown = entries.slice(this.at, this.at + this.per);
      this.sides.forEach((side, i) => side.replaceChildren(...i < this.per ? [this.sheet(entries[this.at + i])] : []));
      this.back.hidden = this.at === 0;
      this.next.hidden = this.at + this.per >= entries.length;
      this.tab.hidden = this.onMap;
      // Back at the map, her hand is on the note for the page she was last reading.
      if (!this.onMap && (!this.picked || !this.shown.includes(this.picked))) this.picked = this.shown.find(key => Boolean(pages[key])) || this.picked;
      const unread = this.shown.some(key => this.fresh.has(key));
      for (const key of this.shown) if (charts[key]) this.sketchMap(key); else this.sketch(key);
      if (unread) this.onread?.();
    }

    // Keyboard focus goes with the note she has picked out.
    hold() {
      const note = this.onMap ? this.sheets.get(this.chartOf(this.picked))?.querySelector('.picked') as HTMLElement | null : null;
      if (note) note.focus({ preventScroll: true });
      else if (document.activeElement && this.modal.contains(document.activeElement) && document.activeElement.closest('.journal-note, .journal-tab')) (document.activeElement as HTMLElement).blur();
    }

    pick(key: string) {
      this.picked = key;
      for (const chart of Object.keys(charts)) for (const note of this.sheets.get(chart)?.querySelectorAll('.journal-note') || []) {
        note.classList.toggle('picked', (note as HTMLElement).dataset.key === key);
      }
    }

    // To the nearest note that way, straight ahead before off to one side.
    move(dx: number, dy: number) {
      // The second map lies to the right of the first.
      const { notes, WIDTH } = QA.journalMap, where = (key: string | null): [number, number] | null => key && notes[key] ? [notes[key].at[0] + (notes[key].sheet ? WIDTH : 0), notes[key].at[1]] : null, from = where(this.picked);
      if (!from) return;
      let best: string | null = null, least = Infinity;
      for (const key of this.found()) {
        const to = where(key);
        if (!to) continue;
        const u = to[0] - from[0], v = to[1] - from[1];
        const ahead = u * dx + v * dy, aside = Math.abs(u * dy - v * dx), cost = ahead + aside * 1.6;
        if (ahead > 12 && cost < least) [best, least] = [key, cost];
      }
      if (!best) return;
      this.pick(best);
      if (this.shown.includes(this.chartOf(best))) this.hold(); else this.goTo(this.chartOf(best));
    }

    goTo(key: string) {
      if (pages[key]) this.picked = key;
      this.leaf?.finish();
      this.toLeaf(this.leafOf(key));
    }

    turn(step: number) {
      this.leaf?.finish();
      this.toLeaf(this.at + step * this.per);
    }

    toLeaf(to: number) {
      if (to === this.at || to < 0 || to >= this.entries().length) return;
      const step = Math.sign(to - this.at);
      const old = this.sides.map(side => side.firstChild as Element);
      this.at = to;
      this.onturn?.();
      if (this.still || this.per === 1) {
        this.lay();
        this.hold();
        if (!this.still) (this.sides[0].firstChild as Element).animate([{ opacity: 0, transform: `translateX(${step * 5}%)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
        return;
      }
      // One leaf swings over the spine: the old page on its face, the new one on its back.
      const forward = step > 0, leaf = make('div', 'journal-leaf ' + (forward ? 'forward' : 'backward')), face = make('div', 'journal-face'), back = make('div', 'journal-face behind');
      this.lay();
      const [left, right] = this.sides, lands = (forward ? left : right).firstChild as Element;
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
        this.hold();
      };
      this.leaf = swing;
      swing.finish = (finish => () => { finish.call(swing); done(); })(swing.finish);
      swing.onfinish = done;
    }

    // One side of a leaf. Each is made once and kept, drawing and all.
    sheet(key: string | undefined): SheetArticle {
      if (!key) return make('article', 'journal-page');
      if (charts[key]) return this.mapSheet(key);
      const page = pages[key];
      if (!this.sheets.has(key)) {
        const el: SheetArticle = make('article', 'journal-page');
        if (page?.told) el.classList.add('journal-person');
        if (!page) {
          el.classList.add('journal-words');
          const day = this.started?.();
          if (day) el.append(make('h2', '', new Date(day).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })));
          el.append(make('p', '', document.querySelector('.loading-quote')?.textContent?.trim()));
        } else {
          let art: HTMLElement;
          if (page.photo && QA.Finds.album) {
            const photo = QA.Finds.album.copy(page.photo) as DrawnCanvas;
            photo.className = 'journal-found journal-photo'; photo.drawn = true; photo.setAttribute('role', 'img'); photo.setAttribute('aria-label', page.alt);
            art = photo;
          } else if (page.image) {
            const img = make('img', 'journal-found');
            img.src = page.image; img.alt = page.alt; img.draggable = false;
            art = img;
          } else {
            const canvas = make('canvas', 'journal-art');
            canvas.width = 1300; canvas.height = 910;
            canvas.setAttribute('role', 'img');
            canvas.setAttribute('aria-label', page.alt);
            art = canvas;
          }
          el.append(make('h2', '', page.title), art, make('p', 'journal-body', page.text), make('div', 'journal-told'));
        }
        this.sheets.set(key, el);
      }
      const el = this.sheets.get(key)!, told = Object.entries(page?.told || {}).filter(([fact]) => this.knowledge()[fact]);
      if (page?.textFor) {
        const body = el.querySelector('.journal-body');
        if (body) body.textContent = page.textFor(this.knowledge());
      }
      el.classList.toggle('journal-full', told.length > 3); // The drawing makes room for a long list.
      el.querySelector('.journal-told')?.replaceChildren(...told.map(([, line]) => make('p', '', line)));
      return el;
    }

    // The map, with a note for each page she has written. New pages have a star by theirs.
    mapSheet(chart: string): SheetArticle {
      if (!this.sheets.has(chart)) {
        const el: SheetArticle = make('article', 'journal-page journal-map'), art = make('canvas');
        art.width = 1300; art.height = 1560;
        art.setAttribute('role', 'img');
        art.setAttribute('aria-label', charts[chart].alt);
        el.append(make('h2', '', charts[chart].title), make('p', 'map-hint', '(pick a landmark to go to its note)'), art);
        this.sheets.set(chart, el);
      }
      const el = this.sheets.get(chart)!, { notes, WIDTH, HEIGHT } = QA.journalMap, here = this.found().filter(key => this.chartOf(key) === chart);
      for (const old of el.querySelectorAll('.journal-note')) old.remove();
      (el.querySelector('.map-hint') as HTMLElement).hidden = !here.length || chart !== 'chart'; // Nothing to pick yet, or she has said so already
      for (const key of here) {
        const { text, at: [x, y], aside } = notes[key], note = make('button', 'journal-note' + (aside ? ' aside' : ''), text);
        note.dataset.key = key;
        note.style.left = x / WIDTH * 100 + '%';
        note.style.top = y / HEIGHT * 100 + '%';
        note.insertAdjacentHTML('beforeend', RING);
        if (this.fresh.has(key)) {
          note.append(make('span', 'note-new', ' (new)'));
          note.insertAdjacentHTML('beforeend', STAR);
        }
        note.classList.toggle('picked', key === this.picked);
        note.onclick = () => this.goTo(key);
        note.onfocus = note.onpointermove = () => { if (this.picked !== key) this.pick(key); };
        el.append(note);
      }
      return el;
    }

    // Only what isn't on the map yet is added, and what is new since last time is drawn in front of her.
    async sketchMap(chart: string) {
      const el = this.sheets.get(chart)!, canvas = el.querySelector('canvas')!;
      await this.ready;
      const ctx = window.QuietAscent.canvas2D(canvas), scale = canvas.width / QA.journalMap.WIDTH, done = el.drawn ??= new Set();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      for (const { key, draw } of QA.journalMap.marks(this.knowledge(), chart)) {
        if (done.has(key)) continue;
        done.add(key);
        const pencil = new QA.Pencil(seedOf(key), { height: QA.journalMap.HEIGHT, press: 1.6 });
        draw(pencil);
        pencil.draw(ctx, this.strokes.delete(key) && !this.still ? 1100 : 0);
      }
    }

    // A new page is drawn while she watches. After that it is simply there.
    async sketch(key: string) {
      const canvas = this.sheets.get(key)?.querySelector('canvas') as DrawnCanvas | null | undefined, isNew = this.fresh.get(key);
      this.fresh.delete(key);
      if (!canvas || canvas.drawn) return;
      canvas.drawn = true;
      await this.ready;
      const ctx = window.QuietAscent.canvas2D(canvas), seed = seedOf(key);
      ctx.scale(canvas.width / 1000, canvas.width / 1000);
      const sketch = new QA.Pencil(seed);
      QA.sketches[key](sketch);
      sketch.draw(ctx, isNew && !this.still ? 2600 : 0);
    }

    input(input: JournalInput) {
      const sideways = Math.abs(input.moveX) >= Math.abs(input.moveZ), push = input.lastInputMode !== 'gamepad' && Math.max(Math.abs(input.moveX), Math.abs(input.moveZ)) > .5;
      const dx = input.pageStep || (push && !this.held && sideways ? Math.sign(input.moveX) : 0);
      const dy = input.rowStep || (push && !this.held && !sideways ? Math.sign(input.moveZ) : 0);
      this.held = push;
      const confirm = input.lastInputMode === 'gamepad' ? input.jumpPressed : input.interactPressed;
      // Up on the D-pad opens the journal, but once it is open it is a direction.
      if (input.journalPressed && !input.rowStep) this.close();
      else if (input.cancelPressed) this.onMap ? this.close() : this.goTo(this.chartOf(this.picked));
      else if (confirm && this.onMap && this.picked && pages[this.picked]) this.goTo(this.picked);
      else if (this.onMap && (dx || dy)) this.move(dx, dx ? 0 : dy);
      else if (input.mapStep) this.turn(input.mapStep);
    }

    // What the open pages say, for playtest mode.
    read() {
      return this.shown.map(key => [...(this.sheets.get(key)?.children || [])].map(el => el.textContent).filter(Boolean).join('\n'));
    }
  }

  return Journal;
}
window.QuietAscent.Journal = createJournalModule(window.QuietAscent);
