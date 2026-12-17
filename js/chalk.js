/* =========================================================================
   tommyzaffa.com · chalk.js
   Education hero: a blackboard. The path through school is drawn in chalk
   on two lanes, film and code. Pick a chalk from the tray and draw on it;
   the eraser cleans what you drew.
   ========================================================================= */
(() => {
  const root = document.querySelector('[data-chalk]');
  if (!root) return;
  const board = root.querySelector('[data-cb-board]');
  const cv = root.querySelector('[data-cb-canvas]');
  const g = cv.getContext('2d');
  const ink = root.querySelector('[data-cb-ink]');
  const ig = ink.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const C = { w: '#f2f1ea', y: '#f4dd6a', p: '#f5a3b8', b: '#9fd0f0' };
  const HAND = '"Caveat", "Comic Sans MS", cursive';

  /* today's date, the way a teacher writes it */
  const dateEl = root.querySelector('[data-cb-date]');
  if (dateEl) {
    try {
      dateEl.textContent = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Zurich' }).format(new Date());
    } catch (e) {}
  }

  /* -------------------------------------------------------- chalk texture */
  const pats = new Map();
  const pat = (ctx, col) => {
    const key = col + (ctx === g ? 'g' : ctx === ig ? 'i' : 'l');
    if (pats.has(key)) return pats.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const d = x.createImageData(128, 128);
    const n = parseInt(col.slice(1), 16);
    for (let i = 0; i < d.data.length; i += 4) {
      const r = Math.random();
      d.data[i] = n >> 16; d.data[i + 1] = (n >> 8) & 255; d.data[i + 2] = n & 255;
      d.data[i + 3] = r < 0.16 ? 0 : (0.4 + 0.6 * Math.random()) * 255;
    }
    x.putImageData(d, 0, 0);
    const p = ctx.createPattern(c, 'repeat');
    pats.set(key, p);
    return p;
  };

  /* seeded random, so the hand-drawn wobble is the same every frame */
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /* ---------------------------------------------------------- shape kit */
  const wob = (x1, y1, x2, y2, amp = 1.6) => {
    const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(len / 10));
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const p1 = rnd() * 6, p2 = rnd() * 6;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const o = (Math.sin(t * 5 + p1) * 0.6 + Math.sin(t * 13 + p2) * 0.4) * amp * Math.sin(Math.PI * t);
      pts.push([x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o]);
    }
    return pts;
  };
  const curve = (x1, y1, cx, cy, x2, y2) => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      pts.push([u * u * x1 + 2 * u * t * cx + t * t * x2 + (rnd() - 0.5) * 0.8, u * u * y1 + 2 * u * t * cy + t * t * y2 + (rnd() - 0.5) * 0.8]);
    }
    return pts;
  };
  const head = (pts, s) => {
    const [x, y] = pts[pts.length - 1], [px, py] = pts[pts.length - 3];
    const a = Math.atan2(y - py, x - px);
    return [
      [[x + Math.cos(a + 2.6) * s, y + Math.sin(a + 2.6) * s], [x, y], [x + Math.cos(a - 2.6) * s, y + Math.sin(a - 2.6) * s]],
    ];
  };
  const ellipse = (cx, cy, rx, ry) => {
    const pts = [], a0 = -2.4 + rnd() * 0.4;
    for (let i = 0; i <= 40; i++) {
      const a = a0 + (i / 40) * Math.PI * 2.12;
      const k = 1 + (rnd() - 0.5) * 0.05 + i * 0.002;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return pts;
  };
  const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };

  /* ------------------------------------------------------------- diagram */
  let W = 0, H = 0, items = [], total = 0;
  const build = () => {
    seed = 11;
    const r = board.getBoundingClientRect();
    W = r.width; H = r.height;
    for (const c of [cv, ink]) {
      const keep = c === ink && ink.width ? ig.getImageData(0, 0, ink.width, ink.height) : null;
      c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      if (keep) ig.putImageData(keep, 0, 0);
    }
    const mobile = W < 700;
    const headR = root.querySelector('.cb__head').getBoundingClientRect();
    const b = mobile
      ? { x: W * 0.05, y: headR.bottom - r.top + 24, w: W * 0.9, h: 0 }
      : { x: W * 0.46, y: H * 0.17, w: W * 0.5, h: H * 0.68 };
    if (mobile) b.h = Math.max(220, Math.min(H - b.y - 70, b.w * 1.05));
    const f = mobile ? Math.max(16, Math.min(24, b.w * 0.056)) : Math.max(17, Math.min(36, b.w * 0.046));
    /* a sketch, not a chart: each school gets the room its label needs */
    const K = mobile
      ? [[2017.6, 0.1], [2018, 0.15], [2022, 0.46], [2024, 0.68], [2027.6, 0.97]]
      : [[2017.6, 0.09], [2018, 0.13], [2022, 0.42], [2024, 0.65], [2027.6, 0.985]];
    const U = (yr) => {
      let i = 0;
      while (i < K.length - 2 && yr > K[i + 1][0]) i++;
      const [y0, u0] = K[i], [y1, u1] = K[i + 1];
      return b.x + b.w * (u0 + ((yr - y0) / (y1 - y0)) * (u1 - u0));
    };
    const VF = b.y + b.h * 0.3, VC = b.y + b.h * 0.62, VA = b.y + b.h * 0.9;
    items = [];
    const line = (pts, col = C.w, w = 2.6, speed = 1) => items.push({ t: 'l', pts, col, w, len: plen(pts), speed });
    const text = (s, x, y, size, col = C.w, align = 'left', rot = 0, alpha = 1) => items.push({ t: 't', s, x, y, size, col, align, rot, alpha });

    /* lanes */
    text('film', b.x, VF + f * 0.32, f * 1.05, C.y);
    text('code', b.x, VC + f * 0.32, f * 1.05, C.b);

    /* liceo */
    line(wob(U(2018), VC, U(2022), VC, 1.4), C.w, 3.4);
    line(wob(U(2018), VC - 7, U(2018), VC + 7, 0.3), C.w, 2.4, 3);
    text('Liceo Lugano 1', (U(2018) + U(2022)) / 2, VC - f * 0.75, f * (mobile ? 0.88 : 1), C.w, 'center');
    text('maths, physics', (U(2018) + U(2022)) / 2, VC + f * 1.25, f * 0.72, C.w, 'center', 0, 0.7);

    /* up to film school */
    let c1 = curve(U(2022), VC, U(2021.5), (VC + VF) / 2, U(2022.3), VF + 3);
    line(c1, C.w, 2.2); head(c1, 9).forEach((h) => line(h, C.w, 2.2, 3));

    /* cisa */
    line(wob(U(2022.3), VF, U(2024), VF, 1.4), C.y, 3.4);
    text('CISA', (U(2022.3) + U(2024)) / 2, VF - f * 0.75, f * 1.2, C.y, 'center');
    text(mobile ? 'film school' : 'film school, Locarno', (U(2022.3) + U(2024)) / 2, VF + f * 1.25, f * 0.72, C.y, 'center', 0, 0.7);

    /* a little clapperboard */
    const kx = U(2024) + f * 0.9, ky = VF - f * 2.2, kw = f * 1.7, kh = f * 1.15;
    line(wob(kx, ky, kx + kw, ky, 0.4), C.w, 2, 3);
    line(wob(kx + kw, ky, kx + kw, ky + kh, 0.4), C.w, 2, 3);
    line(wob(kx + kw, ky + kh, kx, ky + kh, 0.4), C.w, 2, 3);
    line(wob(kx, ky + kh, kx, ky, 0.4), C.w, 2, 3);
    line(wob(kx - 2, ky - 2, kx + kw - 4, ky - kh * 0.5, 0.4), C.w, 2, 3);
    for (let i = 1; i <= 3; i++) line(wob(kx + kw * (i / 4), ky, kx + kw * (i / 4) + kw * 0.12, ky - kh * 0.42 + i * 0.5, 0.2), C.w, 1.6, 4);

    /* back down to code */
    const c2 = curve(U(2024), VF, U(2024.6), (VC + VF) / 2, U(2024.3), VC - 3);
    line(c2, C.w, 2.2); head(c2, 9).forEach((h) => line(h, C.w, 2.2, 3));

    /* usi, still going */
    const usi = wob(U(2024.3), VC, U(2027.3), VC, 1.4);
    line(usi, C.b, 3.4); head(usi, 11).forEach((h) => line(h, C.b, 3, 3));
    const ux = (U(2024.3) + U(2026.2)) / 2;
    text('USI', ux, VC - f * 0.75, f * 1.2, C.b, 'center');
    text('BSc Informatics', ux, VC + f * 1.25, f * 0.72, C.b, 'center', 0, 0.7);
    line(ellipse(ux, VC - f * 1.0, f * 1.3, f * 0.72), C.b, 1.8, 1.6);

    /* the semester in Rome */
    const sx = U(mobile ? 2027.15 : 2026.75);
    const sq = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; sq.push([sx + Math.sin(t * 9) * 4, VC + 6 + t * f * 1.9]); }
    line(sq, C.p, 2, 2);
    text('Sapienza, Rome', sx + f * 0.4, VC + f * 2.85, f * 0.95, C.p, 'right', -0.04);
    if (!mobile) text('← now', U(2027.35) + 6, VC + f * 0.25, f * 0.8, C.p, 'left', 0, 0.9);

    /* time axis */
    line(wob(U(2017.6), VA, U(2027.6), VA, 1), C.w, 1.8, 1.6);
    for (const yr of [2018, 2020, 2022, 2024, 2026]) {
      line(wob(U(yr), VA - 5, U(yr), VA + 5, 0.2), C.w, 1.8, 5);
      text(`'${String(yr).slice(2)}`, U(yr), VA + f * 1.05, f * 0.78, C.w, 'center', 0, 0.75);
    }

    /* a doodle from algorithms class */
    if (!mobile) text('O(n log n)', W * 0.16, H * 0.82, f * 1.05, C.w, 'left', -0.06, 0.55);

    /* timing */
    let t = 0;
    for (const it of items) {
      it.start = t;
      it.dur = it.t === 'l' ? Math.max(0.08, it.len / (720 * it.speed)) : 0.08 + it.s.length * 0.045;
      t += it.dur * 0.92;
    }
    total = t + 0.2;
  };

  /* ------------------------------------------------------------- drawing */
  const stroke = (ctx, pts, col, w, upto) => {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = pat(ctx, col);
    const path = () => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const sl = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc + sl > upto) {
          const k = (upto - acc) / sl;
          ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k);
          break;
        }
        ctx.lineTo(pts[i][0], pts[i][1]);
        acc += sl;
      }
    };
    ctx.globalAlpha = 0.92; ctx.lineWidth = w; path(); ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.lineWidth = w * 0.5; ctx.translate(0.8, 0.6); path(); ctx.stroke();
    ctx.restore();
  };
  const write = (ctx, it, p) => {
    ctx.save();
    ctx.font = `600 ${Math.round(it.size)}px ${HAND}`;
    if (it.tw == null) it.tw = ctx.measureText(it.s).width;
    const tw = it.tw;
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    const left = it.align === 'center' ? -tw / 2 : it.align === 'right' ? -tw : 0;
    if (p < 1) { ctx.beginPath(); ctx.rect(left - 4, -it.size, (tw + 8) * p, it.size * 1.6); ctx.clip(); }
    ctx.globalAlpha = it.alpha * 0.95;
    ctx.fillStyle = pat(ctx, it.col);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(it.s, left, 0);
    ctx.globalAlpha = it.alpha * 0.35;
    ctx.fillText(it.s, left + 0.8, 0.6);
    ctx.restore();
  };
  /* finished strokes go on a layer that is drawn once; each frame only
     redraws the one or two strokes still being written */
  const layer = document.createElement('canvas');
  const lg = layer.getContext('2d');
  let committed = 0;
  const drawItem = (ctx, it, p) => {
    if (it.t === 'l') stroke(ctx, it.pts, it.col, it.w, it.len * p);
    else write(ctx, it, p);
  };
  const resetLayer = () => {
    layer.width = cv.width; layer.height = cv.height;
    committed = 0;
  };
  const render = (time) => {
    lg.setTransform(DPR, 0, 0, DPR, 0, 0);
    while (committed < items.length && time >= items[committed].start + items[committed].dur) {
      drawItem(lg, items[committed], 1);
      committed++;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(layer, 0, 0);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (let i = committed; i < items.length; i++) {
      const it = items[i];
      if (time < it.start) break;
      drawItem(g, it, Math.min(1, (time - it.start) / it.dur));
    }
  };

  /* --------------------------------------------------------------- play */
  let raf = 0, t0 = 0, done = false, began = false;
  const tick = (now) => {
    const t = (now - t0) / 1000;
    render(t);
    if (t < total) raf = requestAnimationFrame(tick);
    else { raf = 0; done = true; }
  };
  const begin = async () => {
    if (began) return;
    began = true;
    try { await Promise.race([document.fonts.load(`600 40px ${HAND}`), new Promise((r) => setTimeout(r, 1500))]); } catch (e) {}
    build();
    resetLayer();
    /* the title is written first, then the diagram */
    const writes = root.querySelectorAll('[data-cb-write]');
    writes.forEach((el, i) => {
      const n = el.textContent.length;
      el.style.setProperty('--steps', Math.max(6, n * 2));
      el.style.setProperty('--w', `${Math.min(1.6, 0.25 + n * 0.06)}s`);
      el.style.setProperty('--wd', `${[0.1, 0.9, 1.6][i] || 0}s`);
    });
    root.classList.add('is-on');
    if (reduce) { render(1e9); done = true; return; }
    t0 = performance.now() + 1500;
    raf = requestAnimationFrame(function wait(now) { if (now < t0) { raf = requestAnimationFrame(wait); } else tick(now); });
  };
  new IntersectionObserver(([en]) => { if (en.isIntersecting) begin(); }, { threshold: 0.2 }).observe(root);
  let rt;
  new ResizeObserver(() => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (!began) return; build(); resetLayer(); if (done) render(1e9); }, 150);
  }).observe(board);

  /* ------------------------------------------------------- your drawing */
  let color = C.w, armed = fine, drawing = null;
  const chalks = [...root.querySelectorAll('.chalk')];
  chalks.forEach((b) => b.addEventListener('click', () => {
    color = b.dataset.color;
    chalks.forEach((o) => { o.classList.toggle('is-on', o === b); o.setAttribute('aria-pressed', String(o === b)); });
    armed = true;
    board.classList.add('is-armed');
  }));
  const pos = (e) => { const r = ink.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  ink.addEventListener('pointerdown', (e) => {
    if (!armed || e.button > 0) return;
    drawing = { id: e.pointerId, last: pos(e) };
    ink.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  ink.addEventListener('pointermove', (e) => {
    if (!drawing || e.pointerId !== drawing.id) return;
    const p = pos(e);
    ig.setTransform(DPR, 0, 0, DPR, 0, 0);
    stroke(ig, [drawing.last, p], color, e.pointerType === 'pen' ? 2 + 3 * (e.pressure || 0.5) : 3.6, 1e9);
    drawing.last = p;
  });
  const up = (e) => { if (drawing && e.pointerId === drawing.id) drawing = null; };
  ink.addEventListener('pointerup', up);
  ink.addEventListener('pointercancel', up);

  /* the eraser wipes in a zigzag and leaves a little dust behind */
  const eraser = root.querySelector('[data-cb-erase]');
  eraser.addEventListener('click', () => {
    if (eraser.classList.contains('is-busy')) return;
    eraser.classList.add('is-busy');
    if (!fine) { armed = false; board.classList.remove('is-armed'); }
    const rows = Math.ceil(H / 90) + 1;
    const path = [];
    for (let i = 0; i <= rows; i++) { path.push([i % 2 ? W + 40 : -40, (i / rows) * H]); }
    const passes = reduce ? [1] : [0.8, 0.8];
    let k = 0;
    const at = (u) => {
      const i = Math.min(path.length - 2, Math.floor(u)), q = u - i;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * q, path[i][1] + (path[i + 1][1] - path[i][1]) * q];
    };
    const sweep = (alpha, after) => {
      const start = performance.now(), dur = reduce ? 1 : 650, segs = path.length - 1;
      let prevU = 0;
      const step = (now) => {
        const p = Math.min(1, (now - start) / dur), u = p * segs;
        ig.save();
        ig.setTransform(DPR, 0, 0, DPR, 0, 0);
        ig.globalCompositeOperation = 'destination-out';
        ig.globalAlpha = alpha;
        ig.lineWidth = Math.max(110, (H / rows) * 1.4); ig.lineCap = 'round'; ig.lineJoin = 'round';
        ig.beginPath();
        const a = at(prevU);
        ig.moveTo(a[0], a[1]);
        for (let i = Math.floor(prevU) + 1; i < u; i++) ig.lineTo(path[i][0], path[i][1]);
        const b = at(u);
        ig.lineTo(b[0], b[1]);
        ig.stroke();
        ig.restore();
        prevU = u;
        if (p < 1) requestAnimationFrame(step); else after();
      };
      requestAnimationFrame(step);
    };
    const next = () => {
      if (k >= passes.length) { eraser.classList.remove('is-busy'); return; }
      sweep(passes[k++], next);
    };
    next();
  });
})();
