/* =========================================================================
   tommyzaffa.com · lanyard.js
   Experience hero: staff badges hanging from lanyards. Each strap is a
   small Verlet chain; the badge is a heavy point under the clip, so it
   swings like a pendulum. Drag a badge to pull it, click it to flip it.
   ========================================================================= */
(() => {
  const root = document.querySelector('[data-lanyard]');
  if (!root) return;
  const cv = root.querySelector('[data-ly-canvas]');
  const ctx = cv.getContext('2d');
  const els = [...root.querySelectorAll('[data-ly-badge]')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const SEG = 9;
  const GRAV = 2200;
  const STEP = 1 / 120;

  let W = 0, H = 0, mobile = false, badges = [], ready = false;

  const textColor = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.6 ? 'rgba(20,24,60,.78)' : 'rgba(255,255,255,.82)';
  };

  const build = () => {
    const r = root.getBoundingClientRect();
    W = r.width; H = r.height;
    mobile = W < 760;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    const scale = Math.min(1.25, Math.max(0.62, H / 900));
    badges = els.map((el, i) => {
      const bw = el.offsetWidth;
      const bh = el.offsetHeight;
      /* on phones the dark strap goes left, where it crosses the name in the header */
      const ax = (mobile ? [0.5, 0.21, 0.75][i] : +el.dataset.anchor) * W;
      const ay = -40;
      const room = mobile ? root.querySelector('.ly__head').offsetTop - bh - ay - 40 : 0;
      const L = mobile ? Math.max(70, room * [0.95, 0.62, 0.78][i]) : (+el.dataset.len || 180) * scale + 40;
      const seg = L / SEG;
      /* first time in, the strap is lowered from above the screen */
      const enter = !ready && !reduce;
      const sx = enter ? ax + (i % 2 ? 160 : -160) : ax;
      const sy = enter ? ay - L - bh - 80 : ay;
      const pts = [];
      for (let k = 0; k <= SEG; k++) pts.push({ x: sx, y: sy + k * seg, px: sx, py: sy + k * seg, w: k === 0 ? 0 : 1 });
      const d = bh * 0.5;
      const c = { x: sx, y: sy + L + d, px: sx, py: sy + L + d, w: 0.18 };
      const old = badges[i];
      return {
        el, bw, bh, ax, ay, sx, sy, enter, seg, d, pts, c, tilt: 0,
        strap: el.dataset.strap || '#222',
        ink: textColor(el.dataset.strap || '#222'),
        word: (el.querySelector('.lb__band b')?.textContent || '').toUpperCase() + '  ·  ',
        delay: (+el.dataset.delay || 0) / 1000,
        flipped: old ? old.flipped : false,
        cw: {},
      };
    });
    if (reduce) settle(); else if (ready) settle(160);
  };

  /* -------------------------------------------------------------- physics */
  const solve = (a, b, len) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const wsum = a.w + b.w;
    if (!wsum) return;
    const diff = (dist - len) / dist / wsum;
    a.x += dx * diff * a.w; a.y += dy * diff * a.w;
    b.x -= dx * diff * b.w; b.y -= dy * diff * b.w;
  };
  const integrate = (p, dt, damp) => {
    if (!p.w) return;
    const vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
    p.px = p.x; p.py = p.y;
    p.x += vx; p.y += vy + GRAV * dt * dt;
  };

  let clock = 0;
  const step = () => {
    clock += STEP;
    for (const b of badges) {
      if (clock < b.delay) continue;
      const damp = 0.992;
      for (const p of b.pts) integrate(p, STEP, damp);
      if (b !== drag.b) integrate(b.c, STEP, 0.996);
      else {
        b.c.px = b.c.x; b.c.py = b.c.y;
        b.c.x += (drag.tx - b.c.x) * 0.5; b.c.y += (drag.ty - b.c.y) * 0.5;
      }
      /* a little air so they never sit perfectly still */
      if (!reduce) b.c.x += Math.sin(clock * 0.9 + b.ax * 0.01) * 0.004;
      let px0 = b.ax, py0 = b.ay;
      if (b.enter) {
        const t = Math.min(1, (clock - b.delay) / 1.1);
        const e = 1 - Math.pow(1 - t, 3);
        px0 = b.sx + (b.ax - b.sx) * e; py0 = b.sy + (b.ay - b.sy) * e;
        if (t >= 1) b.enter = false;
      }
      for (let it = 0; it < 14; it++) {
        b.pts[0].x = px0; b.pts[0].y = py0;
        for (let k = 0; k < SEG; k++) solve(b.pts[k], b.pts[k + 1], b.seg);
        solve(b.pts[SEG], b.c, b.d);
      }
      const end = b.pts[SEG];
      const vx = (end.x - end.px) / STEP;
      b.tilt += (Math.max(-32, Math.min(32, vx * 0.03)) - b.tilt) * 0.08;
    }
  };
  const settle = (n = 900) => {
    const keep = clock;
    for (let i = 0; i < n; i++) step();
    if (reduce) clock = keep;
  };

  /* --------------------------------------------------------------- render */
  const pathOf = (b) => {
    const pts = b.pts;
    const out = [{ x: pts[0].x, y: pts[0].y - 80 }, ...pts.map((p) => ({ x: p.x, y: p.y }))];
    return out;
  };
  const strapW = (b) => b.bw * 0.14;

  const drawStrap = (b) => {
    const P = pathOf(b);
    const sw = strapW(b);
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(P[0].x, P[0].y);
    for (let i = 1; i < P.length - 1; i++) {
      const mx = (P[i].x + P[i + 1].x) / 2, my = (P[i].y + P[i + 1].y) / 2;
      ctx.quadraticCurveTo(P[i].x, P[i].y, mx, my);
    }
    ctx.lineTo(P[P.length - 1].x, P[P.length - 1].y);
    /* a flat offset shadow: a blurred one costs too much every frame */
    ctx.save(); ctx.translate(4, 9);
    ctx.strokeStyle = 'rgba(0,0,40,.16)'; ctx.lineWidth = sw * 1.15; ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = b.strap; ctx.lineWidth = sw; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = sw * 0.12;
    ctx.translate(-sw * 0.34, 0); ctx.stroke();
    ctx.restore();

    /* printed text along the strap */
    const fs = sw * 0.5;
    ctx.save();
    ctx.font = `600 ${fs}px "Geist Mono", ui-monospace, monospace`;
    ctx.fillStyle = b.ink;
    ctx.textBaseline = 'middle';
    let seg = 0, segStart = 0, ci = 0;
    const lens = [];
    for (let i = 0; i < P.length - 1; i++) lens.push(Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y));
    const total = lens.reduce((a, v) => a + v, 0) - b.bw * 0.12;
    for (let s = 40; s < total; ) {
      while (seg < lens.length - 1 && s > segStart + lens[seg]) { segStart += lens[seg]; seg++; }
      const t = (s - segStart) / (lens[seg] || 1);
      const A = P[seg], B = P[seg + 1];
      const x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t;
      const ch = b.word[ci % b.word.length];
      let cw = b.cw[ch];
      if (cw == null) cw = b.cw[ch] = ctx.measureText(ch).width + fs * 0.12;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
      ctx.fillText(ch, 0, 0);
      s += cw; ci++;
    }
    ctx.restore();
  };

  const render = () => {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const b of badges) {
      drawStrap(b);
      const end = b.pts[SEG];
      const ang = Math.atan2(-(b.c.x - end.x), b.c.y - end.y);
      b.el.style.transform = `translate3d(${(end.x - b.bw / 2).toFixed(2)}px, ${end.y.toFixed(2)}px, 0) rotate(${ang.toFixed(4)}rad) perspective(900px) rotateY(${b.tilt.toFixed(2)}deg)`;
      if (clock >= b.delay || !b.enter) b.el.classList.add('is-live');
    }
  };

  /* ---------------------------------------------------------- interaction */
  const drag = { b: null, id: 0, sx: 0, sy: 0, ox: 0, oy: 0, tx: 0, ty: 0, moved: false, t: 0 };
  const local = (e) => {
    const r = root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const flip = (b) => {
    b.flipped = !b.flipped;
    b.el.classList.toggle('is-flipped', b.flipped);
    b.el.setAttribute('aria-pressed', String(b.flipped));
    /* a flip gives it a small kick */
    b.c.px -= (Math.random() < 0.5 ? -1 : 1) * 6;
  };
  let z = 3;
  badges = [];
  els.forEach((el, i) => {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('a')) return;
      const b = badges[i];
      if (!b) return;
      const p = local(e);
      Object.assign(drag, { b, id: e.pointerId, sx: p.x, sy: p.y, ox: b.c.x - p.x, oy: b.c.y - p.y, tx: b.c.x, ty: b.c.y, moved: false, t: performance.now(), hist: [[performance.now(), p.x, p.y]] });
      el.setPointerCapture(e.pointerId);
      el.style.zIndex = ++z;
      el.classList.add('is-dragging');
      wake();
    });
    el.addEventListener('pointermove', (e) => {
      if (drag.b !== badges[i] || e.pointerId !== drag.id) return;
      const p = local(e);
      if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) drag.moved = true;
      const now = performance.now();
      drag.hist.push([now, p.x, p.y]);
      while (drag.hist.length > 2 && now - drag.hist[0][0] > 90) drag.hist.shift();
      const b = drag.b;
      /* the strap only stretches so far */
      let tx = p.x + drag.ox, ty = p.y + drag.oy;
      const max = b.seg * SEG + b.d;
      const dx = tx - b.ax, dy = ty - b.ay, dl = Math.hypot(dx, dy);
      if (dl > max) { tx = b.ax + dx / dl * max; ty = b.ay + dy / dl * max; }
      drag.tx = tx; drag.ty = ty;
    });
    const end = (e) => {
      if (drag.b !== badges[i] || e.pointerId !== drag.id) return;
      const b = drag.b;
      drag.b = null;
      el.classList.remove('is-dragging');
      /* let go and it keeps the speed of your hand, within reason */
      const h = drag.hist, a = h[0], z = h[h.length - 1], dt = (z[0] - a[0]) / 1000;
      if (dt > 0.008 && performance.now() - z[0] < 80) {
        let vx = ((z[1] - a[1]) / dt) * STEP, vy = ((z[2] - a[2]) / dt) * STEP;
        const v = Math.hypot(vx, vy), cap = 16;
        if (v > cap) { vx = vx / v * cap; vy = vy / v * cap; }
        b.c.px = b.c.x - vx; b.c.py = b.c.y - vy;
      } else { b.c.px = b.c.x; b.c.py = b.c.y; }
      if (!drag.moved && performance.now() - drag.t < 500) flip(b);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const b = badges[i]; if (b) { flip(b); wake(); } }
    });
  });

  /* ----------------------------------------------------------------- loop */
  let raf = 0, prev = 0, acc = 0, visible = false, idle = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    acc += Math.min(0.05, (now - prev) / 1000);
    prev = now;
    while (acc >= STEP) { step(); acc -= STEP; }
    render();
    /* sleep when everything is still */
    let energy = 0;
    for (const b of badges) energy += Math.abs(b.c.x - b.c.px) + Math.abs(b.c.y - b.c.py);
    idle = energy < 0.02 && !drag.b && clock > 6 ? idle + 1 : 0;
    if (idle > 90) stop();
  };
  const play = () => {
    if (raf || !visible) return;
    prev = performance.now(); acc = 0; idle = 0;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const wake = () => { if (!reduce) play(); };

  const start = () => {
    build();
    ready = true;
    if (reduce) { render(); return; }
    play();
  };
  const go = () => {
    let rt;
    new ResizeObserver(() => {
      clearTimeout(rt);
      rt = setTimeout(() => { if (!ready) return; build(); render(); }, 150);
    }).observe(root);
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) { if (!ready) start(); else wake(); } else stop();
    }).observe(root);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else wake(); });
  };
  /* sizes depend on the badge images, wait for them */
  Promise.race([
    Promise.all([...root.querySelectorAll('img')].map((im) => (im.complete ? 1 : new Promise((r) => { im.onload = im.onerror = r; })))),
    new Promise((r) => setTimeout(r, 1500)),
  ]).then(() => (document.fonts ? document.fonts.ready : 1)).then(go);
})();
