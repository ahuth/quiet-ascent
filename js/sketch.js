// Pencil and watercolour on a canvas. A drawing is a list of small marks, so the
// same drawing can appear at once or be made stroke by stroke.
(function (QA) {
  const SIZE = 160, tiles = new Map();
  // Paper tooth: every mark is filled with this speckle, so grain lines up across strokes.
  function tooth(ctx, color, low, high) {
    const key = [color, low, high].join();
    if (!tiles.has(key)) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = SIZE;
      const ink = tile.getContext('2d');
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
    return ctx.createPattern(tiles.get(key), 'repeat');
  }

  function random(seed) {
    let a = seed | 0;
    return () => {
      a = a + 0x6d2b79f5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Flat [x, y, x, y…] to evenly spaced points, along a curve or straight runs.
  function trace(flat, { curve = true, close = false, step = 6 } = {}) {
    const p = [];
    for (let i = 0; i < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
    const n = p.length, at = i => close ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))], out = [];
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

  // Pigment settles in soft patches as well as in the grain.
  const POOL = 480;
  function pigment(ctx, color) {
    const key = 'wash' + color;
    if (!tiles.has(key)) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = POOL;
      const ink = tile.getContext('2d'), rand = random(color.length + parseInt(color.slice(1), 16));
      ink.fillStyle = color;
      ink.fillRect(0, 0, POOL, POOL);
      const image = ink.getImageData(0, 0, POOL, POOL);
      const grids = [4, 10, 30].map(n => [n, Array.from({ length: n * n }, rand)]);
      const soft = ([n, g], x, y) => {
        const u = x / POOL * n, v = y / POOL * n, i = u | 0, j = v | 0, e = t => t * t * (3 - 2 * t), a = e(u - i), b = e(v - j);
        const at = (p, q) => g[(q % n) * n + p % n];
        return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
      };
      for (let i = 0; i < POOL * POOL; i++) {
        const x = i % POOL, y = i / POOL | 0;
        const n = .5 * soft(grids[0], x, y) + .32 * soft(grids[1], x, y) + .18 * soft(grids[2], x, y);
        image.data[i * 4 + 3] = 255 * Math.max(.12, Math.min(1, .62 + 2.1 * (n - .5) + .34 * (rand() - .5)));
      }
      ink.putImageData(image, 0, 0);
      tiles.set(key, tile);
    }
    return ctx.createPattern(tiles.get(key), 'repeat');
  }

  class Sketch {
    constructor(seed) { this.marks = []; this.rand = random(seed); }
    vary(n) { return (this.rand() - .5) * 2 * n; }

    // One pull of the pencil. A hand drifts, presses unevenly and lifts at the ends.
    line(flat, { w = 3, color = '#3d3a3c', wobble = 1.8, passes = 1, curve = true, close = false, faint = false } = {}) {
      for (let pass = 0; pass < passes; pass++) {
        const pts = trace(flat, { curve, close }), n = pts.length, drift = wobble * (pass ? 1.7 : 1);
        const [a, b, c, d] = [0, 0, 0, 0].map(() => this.rand() * 6.28), slip = pass ? [this.vary(1.5), this.vary(1.5)] : [0, 0];
        const hand = pts.map(([x, y], i) => {
          const [px, py] = pts[Math.max(0, i - 1)], [qx, qy] = pts[Math.min(n - 1, i + 1)], len = Math.hypot(qx - px, qy - py) || 1;
          const off = drift * (Math.sin(i * .17 + a) + .5 * Math.sin(i * .53 + b)) + this.vary(.35);
          return [x - (qy - py) / len * off + slip[0], y + (qx - px) / len * off + slip[1]];
        });
        const ink = [color, faint ? .0 : .12, faint ? .75 : 1.25];
        for (let i = 1; i < n; i += 2) {
          const lift = Math.min(1, .4 + Math.min(i, n - i) * .16);
          const width = w * (pass ? .7 : 1) * lift * (.82 + .2 * Math.sin(i * .11 + c) + .12 * Math.sin(i * .37 + d));
          const run = hand.slice(i - 1, i + 2);
          this.marks.push(ctx => {
            ctx.strokeStyle = tooth(ctx, ...ink);
            ctx.lineWidth = Math.max(.7, width);
            ctx.beginPath();
            run.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
            ctx.stroke();
          });
        }
      }
      return this;
    }

    // Loose watercolour: a few uneven layers that pool at the edge and miss the lines.
    wash(flat, color, { strength = 1, curve = true, spill = 5 } = {}) {
      for (let layer = 0; layer < 3; layer++) {
        const dx = this.vary(spill), dy = this.vary(spill), a = this.rand() * 6.28, b = this.rand() * 6.28;
        const pts = trace(flat, { curve, close: true, step: 12 }).map(([x, y], i) =>
          [x + dx + spill * .6 * Math.sin(i * .31 + a) + this.vary(1), y + dy + spill * .6 * Math.sin(i * .23 + b) + this.vary(1)])
          // The brush stops short of the edge of the sheet, never in a straight line.
          .map(([x, y]) => {
            const rx = 13 + 9 * Math.sin(y * .021 + a) + 4 * Math.sin(y * .09 + b), ry = 11 + 7 * Math.sin(x * .017 + b) + 4 * Math.sin(x * .08 + a);
            return [Math.max(rx, Math.min(1000 - rx, x)), Math.max(ry, Math.min(700 - ry, y))];
          });
        this.marks.push(ctx => {
          ctx.save();
          ctx.globalCompositeOperation = 'multiply';
          ctx.fillStyle = ctx.strokeStyle = pigment(ctx, color);
          ctx.globalAlpha = Math.min(1, .36 * strength);
          ctx.beginPath();
          pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = Math.min(1, .26 * strength);
          ctx.lineWidth = 3.5;
          ctx.stroke();
          ctx.restore();
        });
      }
      return this;
    }

    // Lift out what is behind something nearer. A trace of it stays, as it does on paper.
    rub(flat, { curve = true } = {}) {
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

    // Shading strokes at one slant, kept inside an outline.
    hatch(flat, { slant = -.9, gap = 11, curve = true, ...pen } = {}) {
      const pts = trace(flat, { curve, close: true }), c = Math.cos(slant), s = Math.sin(slant);
      const uv = pts.map(([x, y]) => [x * c + y * s, y * c - x * s]), rows = uv.map(p => p[1]);
      for (let v = Math.min(...rows) + gap * .6; v < Math.max(...rows); v += gap * (.75 + .5 * this.rand())) {
        const hits = [];
        for (let i = 1; i < uv.length; i++) {
          const [p, q] = [uv[i - 1], uv[i]];
          if (p[1] < v !== q[1] < v) hits.push(p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1]));
        }
        hits.sort((p, q) => p - q);
        for (let i = 0; i + 1 < hits.length; i += 2) {
          const a = hits[i] + 2 + this.rand() * 5, b = hits[i + 1] - 2 - this.rand() * 9, tilt = this.vary(2);
          if (b - a > 5) this.line([a * c - v * s, v * c + a * s, b * c - (v + tilt) * s, (v + tilt) * c + b * s], { w: 1.8, wobble: .7, faint: true, ...pen });
        }
      }
      return this;
    }

    // Outline, colour and rubbing out in one go, for something solid.
    shape(flat, color, { strength, ...pen } = {}) {
      this.rub(flat, pen);
      if (color) this.wash(flat, color, { strength, curve: pen.curve, spill: 3 });
      return this.line(flat, { close: true, ...pen });
    }

    dot(x, y, rx, ry, color) {
      this.marks.push(ctx => {
        ctx.fillStyle = tooth(ctx, color, .55, 1.4);
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, .08, 0, 6.3);
        ctx.fill();
      });
      return this;
    }

    write(text, x, y, { size = 38, turn = -.04, color = '#3d3a3c' } = {}) {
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
    draw(ctx, ms = 0) {
      const { marks } = this;
      let next = 0, began;
      ctx.lineCap = ctx.lineJoin = 'round';
      const upTo = end => { while (next < end) marks[next++](ctx); };
      const frame = now => {
        began ??= now;
        upTo(Math.ceil(marks.length * Math.min(1, (now - began) / ms)));
        if (next < marks.length) requestAnimationFrame(frame);
      };
      if (ms) requestAnimationFrame(frame); else upTo(marks.length);
    }
  }
  Sketch.hand = '"Nanum Pen Script", "Bradley Hand", "Segoe Print", cursive';
  QA.Sketch = Sketch;
})(window.QuietAscent);
