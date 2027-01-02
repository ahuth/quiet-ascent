// Drawing on a canvas by hand. A drawing is a list of small marks, so the same drawing
// can appear at once or be made stroke by stroke. `Sketch` makes the marks, and `Pencil`
// is how Ada uses them: quick, rough and all in one grey.
function createDrawingTools(QA: Window['QuietAscent']) {
  const SIZE = 160, tiles = new Map<string, HTMLCanvasElement>();
  // Paper tooth: every mark is filled with this speckle, so grain lines up across strokes.
  function tooth(ctx: CanvasRenderingContext2D, color: string, low: number, high: number) {
    const key = [color, low, high].join();
    let tile = tiles.get(key);
    if (!tile) {
      tile = document.createElement('canvas');
      tile.width = tile.height = SIZE;
      const ink = window.QuietAscent.canvas2D(tile);
      ink.fillStyle = color;
      ink.fillRect(0, 0, SIZE, SIZE);
      const image = ink.getImageData(0, 0, SIZE, SIZE), rand = random(7);
      const coarse = Array.from({ length: SIZE * SIZE / 4 }, rand);
      for (let i = 0; i < SIZE * SIZE; i++) {
        const x = i % SIZE, y = i / SIZE | 0, n = .5 * rand() + .5 * coarse[(y >> 1) * SIZE / 2 + (x >> 1)];
        image.data[i * 4 + 3] = 255 * (low + (high - low) * n);
      }
      ink.putImageData(image, 0, 0);
      tiles.set(key, tile);
    }
    return ctx.createPattern(tile, 'repeat') ?? color;
  }

  const random = QA.random;

  // Flat [x, y, x, y…] to evenly spaced points, along a curve or straight runs.
  type Pen = { w?: number, color?: string, wobble?: number, passes?: number, curve?: boolean,
    close?: boolean, faint?: boolean, grain?: [number, number], strength?: number };
  type Writing = { size?: number, turn?: number, color?: string };
  function trace(flat: number[], { curve = true, close = false, step = 6 } = {}) {
    const p: number[][] = [];
    for (let i = 0; i < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
    const n = p.length, at = (i: number) => close ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))], out = [];
    for (let i = 0; i < (close ? n : n - 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const count = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
      for (let k = 0; k < count; k++) {
        const t = k / count;
        out.push([0, 1].map(j => curve
          ? .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
          : b[j] + (c[j] - b[j]) * t));
      }
    }
    out.push(close ? out[0] : p[n - 1]);
    return out;
  }

  class Sketch {
    static hand = '"Reenie Beanie", "Bradley Hand", "Segoe Print", cursive';
    static trace = trace;
    marks: ((ctx: CanvasRenderingContext2D) => void)[];
    rand: () => number;
    constructor(seed: number) { this.marks = []; this.rand = random(seed); }
    vary(n: number) { return (this.rand() - .5) * 2 * n; }

    // One pull of the pencil. A hand drifts, presses unevenly and lifts at the ends.
    line(flat: number[], { w = 3, color = '#3d3a3c', wobble = 1.8, passes = 1, curve = true, close = false, faint = false, grain }: Pen = {}) {
      for (let pass = 0; pass < passes; pass++) {
        const pts = trace(flat, { curve, close }), n = pts.length, drift = wobble * (pass ? 1.7 : 1);
        const [a, b, c, d] = [0, 0, 0, 0].map(() => this.rand() * 6.28), slip = pass ? [this.vary(1.5), this.vary(1.5)] : [0, 0];
        const hand = pts.map(([x, y], i) => {
          const [px, py] = pts[Math.max(0, i - 1)], [qx, qy] = pts[Math.min(n - 1, i + 1)], len = Math.hypot(qx - px, qy - py) || 1;
          const off = drift * (Math.sin(i * .17 + a) + .5 * Math.sin(i * .53 + b)) + this.vary(.35);
          return [x - (qy - py) / len * off + slip[0], y + (qx - px) / len * off + slip[1]];
        });
        const [low, high] = grain ?? (faint ? [0, .75] : [.12, 1.25]);
        for (let i = 1; i < n; i += 2) {
          const lift = Math.min(1, .4 + Math.min(i, n - i) * .16);
          const width = w * (pass ? .7 : 1) * lift * (.82 + .2 * Math.sin(i * .11 + c) + .12 * Math.sin(i * .37 + d));
          const run = hand.slice(i - 1, i + 2);
          this.marks.push(ctx => {
            ctx.strokeStyle = tooth(ctx, color, low, high);
            ctx.lineWidth = Math.max(.7, width);
            ctx.beginPath();
            run.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
            ctx.stroke();
          });
        }
      }
      return this;
    }

    // Lift out what is behind something nearer. A trace of it stays, as it does on paper.
    rub(flat: number[], { curve = true } = {}) {
      const pts = trace(flat, { curve, close: true });
      this.marks.push(ctx => {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = .96;
        ctx.beginPath();
        pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.fill();
        ctx.restore();
      });
      return this;
    }

    write(text: string, x: number, y: number, { size = 38, turn = -.04, color = '#3d3a3c' }: Writing = {}) {
      this.marks.push(ctx => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.font = `${size}px ${Sketch.hand}`;
        ctx.fillStyle = tooth(ctx, color, .35, 1.2);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      });
      return this;
    }

    // All at once, or stroke by stroke over some milliseconds.
    draw(ctx: CanvasRenderingContext2D, ms = 0) {
      const { marks } = this;
      let next = 0, began;
      ctx.lineCap = ctx.lineJoin = 'round';
      const upTo = (end: number) => { while (next < end) marks[next++](ctx); };
      const frame = (now: number) => {
        began ??= now;
        upTo(Math.ceil(marks.length * Math.min(1, (now - began) / ms)));
        if (next < marks.length) requestAnimationFrame(frame);
      };
      if (ms) requestAnimationFrame(frame); else upTo(marks.length);
    }
  }
  // Dashed off with one pencil. Edges are separate pulls that overshoot their corners and
  // go over themselves. A thing's colour only says how dark to shade it.
  const LEAD = '#3f3f44';
  const shade = (hex: string) => [1, 3, 5].reduce((sum, i, k) => sum + parseInt(hex.slice(i, i + 2), 16) / 255 * [.3, .59, .11][k], 0);
  // Nothing real ends in a straight line at the edge of the sheet, so nothing is drawn there.
  const rim = ([a, b]: number[], [c, d]: number[], height: number) => Math.max(a, c) <= 22 || Math.min(a, c) >= 978 || Math.max(b, d) <= 22 || Math.min(b, d) >= height - 14;

  class Pencil extends Sketch {
    height: number; press: number;
    // A sheet is 1000 wide. Something small on the page needs a firmer hand to show.
    constructor(seed: number, { height = 700, press = 1 } = {}) { super(seed); this.height = height; this.press = press; }

    line(flat: number[], { w = 3, wobble = 1.5, curve = true, close = false, faint = false }: Pen = {}) {
      const p: number[][] = [];
      for (let i = 0; i < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
      if (close) p.push(p[0], ...(curve ? [p[1]] : []));
      const size = Math.max(...[0, 1].map(j => Math.max(...p.map(q => q[j])) - Math.min(...p.map(q => q[j]))));
      // In a hurry, not every leaf gets drawn.
      if (size > 4 && size < 14 && w < 2.1 && this.rand() < .45) return this;
      const runs = [[p[0]]];
      for (let i = 1; i < p.length; i++) rim(p[i - 1], p[i], this.height) ? runs.push([p[i]]) : runs[runs.length - 1].push(p[i]);
      for (const run of runs) if (run.length > 1) this.pull(run, size, { w: this.press * Math.min(3, .8 + w * .55), wobble: Math.min(wobble, .4 + size * .012), faint, curve });
      return this;
    }

    // Outline, shading and rubbing out in one go, for something solid.
    shape(flat: number[], color: string | null, { strength, ...pen }: Pen = {}) {
      this.rub(flat, pen);
      if (color) this.wash(flat, color, { strength, curve: pen.curve });
      return this.line(flat, { close: true, ...pen });
    }

    pull(p: number[][], size: number, { curve, ...pen }: Pen & { w: number }) {
      const loose = Math.min(4.5, size * .024), nudge = ([x, y]: number[]) => [x + this.vary(loose), y + this.vary(loose)];
      for (let pass = 0; pass < (size > 90 && !pen.faint ? 2 : 1); pass++) {
        const again = { ...pen, color: LEAD, w: pen.w * (pass ? .6 : 1), faint: pen.faint || pass > 0 };
        if (curve || size < 14) { super.line(p.map(nudge).flat(), { ...again, curve }); continue; }
        // Corners are where one pull stops and the next begins, never quite in the same place.
        for (let i = 0; i < p.length - 1;) {
          let j = i + 1;
          while (j < p.length - 1 && Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]) < 34) j++;
          const run = p.slice(i, j + 1).map(nudge), n = run.length - 1, past = (from: number[], to: number[]) => {
            const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, by = Math.min(12, len * .1) * this.rand();
            return [to[0] + (to[0] - from[0]) / len * by, to[1] + (to[1] - from[1]) / len * by];
          };
          [run[0], run[n]] = [past(run[1], run[0]), past(run[n - 1], run[n])];
          super.line(run.flat(), { ...again, curve: false });
          i = j;
        }
      }
    }

    // Dark things are rubbed over with the side of the lead, and the darkest twice.
    wash(flat: number[], color: string, { strength = 1, curve = true } = {}) {
      const tone = (1 - shade(color)) * Math.min(1.25, .6 + strength * .4);
      if (tone < .47) return this;
      const soft = .1 + Math.min(.24, (tone - .47) * .5);
      this.scribble(flat, { curve, gap: 10, w: 6.5, grain: [soft - .5, soft + .5], wobble: 1.4 });
      if (tone > .74) this.scribble(flat, { curve, gap: 10, w: 2.4, slant: -1.05 });
      return this;
    }

    // To and fro without lifting for a few strokes, then a little further on, not quite in line.
    scribble(flat: number[], { curve = true, gap, slant = -.85, ...pen }: Pen & { gap: number, slant?: number }) {
      const pts = trace(flat, { curve, close: true, step: 10 }), c = Math.cos(slant), s = Math.sin(slant);
      const uv = pts.map(([x, y]) => [x * c + y * s, y * c - x * s]), rows = uv.map(p => p[1]), low = Math.min(...rows), high = Math.max(...rows);
      const back = (u: number, v: number) => [u * c - v * s, v * c + u * s], strokes: [number, number, number, boolean][] = [];
      gap = Math.min(gap, (high - low) / 3);
      for (let v = low + gap * .6; v < high - gap * .2; v += gap * (.65 + .7 * this.rand())) {
        const hits = [];
        for (let i = 1; i < uv.length; i++) {
          const [p, q] = [uv[i - 1], uv[i]];
          if (p[1] < v !== q[1] < v) hits.push(p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1]));
        }
        hits.sort((a, b) => a - b);
        for (let i = 0; i + 1 < hits.length; i += 2) strokes.push([v, hits[i], hits[i + 1], hits.length === 2]);
      }
      // A sliver has no room to shade in.
      const long = strokes.map(([, a, b]) => b - a).sort((a, b) => a - b)[strokes.length >> 1];
      if (!(long > gap * 4) && !pen.grain) return this;
      let path: number[][] = [], left = 0, side = 0, tilt = 0;
      const lift = () => { if (path.length > 1) super.line(path.flat(), { w: 1.9, color: LEAD, faint: true, wobble: .9, curve: !!pen.grain, ...pen }); path = []; };
      for (const [v, a, b, single] of strokes) {
        if (!single || !pen.grain && this.rand() < .6 || left-- <= 0) { lift(); left = 3 + this.rand() * 8 | 0; if (this.rand() < .5) side = 0; tilt = this.vary(.05); }
        const len = b - a, ends = [a + Math.min(26, len * .16) * this.rand(), b - Math.min(44, len * .24) * this.rand()].map((u, k) => {
          // Shading trails off before the edge of the sheet.
          const [x, y] = back(u, v), near = Math.min(x, 1000 - x, y, this.height - y);
          return near < 34 ? u + (k ? -1 : 1) * Math.min(len * .4, (34 - near) + 70 * this.rand()) : u;
        });
        const mid = (ends[0] + ends[1]) / 2, at = (k: number) => back(ends[k], v + (ends[k] - mid) * tilt);
        path.push(at(side), back(mid, v + Math.min(5, len * .02)), at(1 - side));
        side = 1 - side;
      }
      lift();
      return this;
    }

    hatch(flat: number[], { slant = -.9, gap = 11, curve = true } = {}) { return this.scribble(flat, { slant: slant + this.vary(.1), gap: gap * 1.2, curve }); }

    dot(x: number, y: number, rx: number, ry: number) {
      for (let i = 0; i < 3; i++) super.line(Array.from({ length: 9 }, (_, k) => [x + rx * (.75 - k * .08) * Math.cos(k * 1.3 + i), y + ry * (.75 - k * .08) * Math.sin(k * 1.3 + i)]).flat(), { w: 4, color: LEAD, wobble: .4 });
      return this;
    }

    write(text: string, x: number, y: number, options: Writing = {}) { return super.write(text, x, y, { ...options, color: LEAD }); }
  }
  return { Pencil, Sketch };
}
type JournalPencil = InstanceType<ReturnType<typeof createDrawingTools>['Pencil']>;
Object.assign(window.QuietAscent, createDrawingTools(window.QuietAscent));
