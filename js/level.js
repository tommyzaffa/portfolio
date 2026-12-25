/* =========================================================================
   tommyzaffa.com · level.js
   Games hero: the title is a small platform level. Everything is drawn on one
   canvas (letters included), in units of the letter size, so it is the same
   level on a phone and on a big screen. The real h1 stays in the page.
   ========================================================================= */
(() => {
  const root = document.querySelector('[data-level]');
  if (!root) return;
  const cv = root.querySelector('canvas');
  const c = cv.getContext('2d', { willReadFrequently: false });
  const elCaps = root.querySelector('[data-level-caps]');
  const elSay = root.querySelector('[data-level-say]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const WORD = [...'Games'];
  const INK = '#1c0f2b', SKIN = '#fff6ee', GHOST = '#3a1fc8';
  const TINT = ['#ff4b33', '#ffbe2e', '#35b3a6', '#5f7cff', '#c9f227'];
  const UP_WIDE = [0, 0.05, -0.12, 0.06, -0.08], UP_TALL = [0, -0.17, 0.03, -0.18, 0];
  const CAP_H = [0.17, 0.44, 0.22, 0.46, 0.34];
  /* all in letter sizes per second */
  const G = 9.6, JUMP = 2.98, WALK = 0.92, FOOT = 0.028, STEP = 0.035;

  let TALL = 0.27, CAP = 0.05;
  let W = 0, H = 0, F = 100, dpr = 1, base = 0, letters = [];
  const me = { x: 0, y: 0, vx: 0, vy: 0, on: false, dir: 1, walk: 0, land: 0, dead: 0, out: true };
  let caps = 0, copies = 1, won = 0, trail = [], ghost = null, ghostAt = 0;
  const key = { l: false, r: false };
  let goal = null, goalJump = false, armed = 0, look = 1, time = 0;

  /* ------------------------------------------------------------ the level */
  const build = () => {
    const r = root.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h || (w === W && h === H)) return false;
    W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = W * dpr; cv.height = H * dpr;
    const pad = parseFloat(getComputedStyle(root).paddingLeft);
    const tall = W < 700;
    TALL = tall ? 0.36 : 0.27; CAP = tall ? 0.064 : 0.05;
    const font = (s) => `500 ${s}px Geist, system-ui, sans-serif`;
    c.font = font(100);
    const adv = WORD.map((ch) => c.measureText(ch).width / 100);
    const gap = tall ? 0.035 : 0.03;
    const wide = adv.reduce((a, b) => a + b, 0) + gap * 4;
    F = Math.min((W - pad * 2) / wide, (H - 64 - (tall ? 40 : 70)) / (tall ? 2.1 : 1.6));
    base = H - Math.max(46, F * (tall ? 0.42 : 0.2));
    const up = tall ? UP_TALL : UP_WIDE;
    /* the shape you can stand on: first solid pixel of each column */
    const t = document.createElement('canvas'), q = t.getContext('2d', { willReadFrequently: true });
    let x = pad - F * 0.04;
    letters = WORD.map((ch, i) => {
      const old = letters[i];
      const tw = Math.ceil(adv[i] * F) + 4, th = Math.ceil(F * 0.95);
      t.width = tw; t.height = th; q.font = font(F); q.fillText(ch, 2, F * 0.85);
      const d = q.getImageData(0, 0, tw, th).data, top = new Float32Array(tw).fill(Infinity);
      let hi = Infinity, a = tw, b = 0;
      for (let u = 0; u < tw; u++) for (let v = 0; v < th; v++) if (d[(v * tw + u) * 4 + 3] > 120) { top[u] = v - F * 0.85; hi = Math.min(hi, top[u]); a = Math.min(a, u); b = u; break; }
      const L = { ch, x: x - 2, w: tw, top, hi, mid: x - 2 + (a + b) / 2, from: x - 2 + a + F * 0.09, to: x - 2 + b - F * 0.09, home: up[i], y: old ? old.y : (reduce ? up[i] : up[i] - 2.4 - i * 0.25), v: 0, wait: old ? 0 : i * 0.09, got: old ? old.got : false };
      x += (adv[i] + gap) * F;
      return L;
    });
    c.font = font(F);
    return true;
  };
  const topAt = (L, x) => { const u = Math.round(x - L.x); return u >= 0 && u < L.w ? L.top[u] + base + L.y * F : Infinity; };
  /* height of the ground under a foot, and the letter it belongs to */
  let hit = null;
  const ground = (x) => {
    let y = Infinity; hit = null;
    for (const L of letters) for (let k = -2; k <= 2; k++) { const v = topAt(L, x + k * FOOT * F / 2); if (v < y) { y = v; hit = L; } }
    return y;
  };

  /* --------------------------------------------------------------- moves */
  const enter = () => { const L = letters[0]; Object.assign(me, { x: L.mid, y: base + L.hi + L.home * F - F * (0.75 + (copies > 1 ? 0.1 : 0)), vx: 0, vy: 0, on: false, dir: 1, dead: 0, out: false }); trail = []; };
  const jump = () => { if (me.on && !me.out) { me.vy = -JUMP * F; me.on = false; } };
  const step = (dt) => {
    time += dt;
    letters.forEach((L) => {
      if (L.wait > 0) { L.wait -= dt; return; }
      L.v += ((L.home - L.y) * 210 - L.v * 17) * dt; L.y += L.v * dt;
    });
    if (ghost) { ghostAt += dt * 60; if (ghostAt >= ghost.length) ghost = null; }
    if (me.out) { if (me.dead > 0 && (me.dead -= dt) <= 0) enter(); return; }

    let want = (key.r ? 1 : 0) - (key.l ? 1 : 0);
    if (!want && goal !== null) {
      const dx = goal - me.x;
      if (Math.abs(dx) < F * 0.03) { goal = null; if (goalJump) { goalJump = false; jump(); } }
      else {
        want = Math.sign(dx);
        if (me.on) {
          const a = ground(me.x + want * F * 0.09);
          if (a < me.y - STEP * F) jump();
          else if (a === Infinity || a > me.y + F * 0.5) {
            let ok = false;
            for (let k = 0.12; k < 0.42; k += 0.04) if (ground(me.x + want * F * k) < me.y + F * 0.5) { ok = true; break; }
            if (ok) jump(); else { goal = null; want = 0; }
          }
        }
      }
    }
    const v = want * WALK * F;
    me.vx += (v - me.vx) * Math.min(1, dt * (me.on ? 16 : 13));
    if (want) me.dir = want;
    const nx = Math.max(-F * 0.2, Math.min(W + F * 0.2, me.x + me.vx * dt));
    if (ground(nx) < me.y - STEP * F) me.vx = 0; else me.x = nx;

    if (me.on) {
      const g = ground(me.x);
      if (g > me.y + F * 0.05) me.on = false; else { me.y = g; me.walk += Math.abs(me.vx) * dt / F; }
    }
    if (!me.on) {
      me.vy += G * F * dt;
      const ny = me.y + me.vy * dt, g = ground(me.x);
      if (me.vy > 0 && g !== Infinity && me.y <= g + STEP * F && ny >= g) {
        me.y = g; me.on = true; me.land = 0.16; if (hit) hit.v += Math.min(1.1, me.vy / F * 0.32); me.vy = 0;
      } else me.y = ny;
    }
    me.land = Math.max(0, me.land - dt);
    trail.push(me.x / W, (me.y - base) / F, me.dir, me.on ? me.walk : -1); if (trail.length > 60 * 4 * 14) trail.splice(0, 4);

    letters.forEach((L, i) => {
      if (L.got || L.wait > 0) return;
      const p = capAt(L, i);
      if (Math.abs(me.x - p.x) < F * 0.095 && me.y - TALL * F - F * 0.05 < p.y && me.y + F * 0.02 > p.y) { L.got = true; L.v += 0.7; caps++; score(); }
    });
    if (won) { won += dt; }
    if (me.y > H + F * 0.35) fall();
  };
  const capAt = (L, i) => ({ x: L.mid, y: base + L.hi + L.home * F - CAP_H[i] * F });
  const score = () => {
    elCaps.textContent = `${caps}/5`;
    if (caps < 5) return;
    won = 0.001;
    elSay.textContent = 'That is all of them. Two bigger levels below.';
    letters.forEach((L, i) => { L.home = 0; L.v -= 1.2 + i * 0.25; });
  };
  const fall = () => {
    copies++; goal = null; me.out = true; me.dead = 0.55;
    ghost = []; for (let i = 0; i < trail.length; i += 4) ghost.push(trail.slice(i, i + 4));
    ghostAt = -75;
    if (caps < 5) elSay.textContent = `You are copy no. ${copies}. The old one is still walking.`;
  };

  /* ------------------------------------------------------------- drawing */
  let boil = 0;
  const rnd = (n) => { const s = Math.sin(n * 127.1 + boil * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };
  const line = (pts, seed) => {
    const j = F * 0.0055; c.beginPath();
    pts.forEach(([x, y], i) => { const X = x + rnd(seed + i) * j, Y = y + rnd(seed + i + 40) * j; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); });
    c.stroke();
  };
  const man = (x, y, dir, walk, air, ink, fill, sq, still) => {
    const u = F * TALL, s = 1 - sq * 1.1;
    c.save(); c.translate(x, y); c.scale(1, s);
    c.strokeStyle = ink; c.lineWidth = Math.max(2, u * 0.052); c.lineCap = c.lineJoin = 'round';
    const a = air ? 0 : Math.sin(walk * 21), hip = -u * 0.36, neck = -u * 0.66, l = u * 0.16;
    if (air) { line([[0, hip], [dir * l * 0.9, -u * 0.2], [dir * l * 0.5, -u * 0.04]], 1); line([[0, hip], [-dir * l * 0.5, -u * 0.17], [-dir * l * 1.3, -u * 0.07]], 5); }
    else if (still) { line([[0, hip], [-l * 0.42, hip * 0.48], [-l * 0.62, 0]], 1); line([[0, hip], [l * 0.42, hip * 0.48], [l * 0.62, 0]], 5); }
    else { line([[0, hip], [a * l * 0.55 + dir * u * 0.012, hip * 0.5], [a * l, -Math.max(0, -a * dir) * u * 0.03]], 1); line([[0, hip], [-a * l * 0.55 + dir * u * 0.012, hip * 0.5], [-a * l, -Math.max(0, a * dir) * u * 0.03]], 5); }
    line([[0, hip], [0, neck]], 9);
    if (air) { line([[0, neck + u * 0.06], [-u * 0.15, neck - u * 0.02], [-u * 0.2, neck - u * 0.17]], 12); line([[0, neck + u * 0.06], [u * 0.15, neck - u * 0.02], [u * 0.2, neck - u * 0.17]], 16); }
    else if (still) { line([[0, neck + u * 0.06], [-u * 0.11, neck + u * 0.17], [-u * 0.12, neck + u * 0.31]], 12); line([[0, neck + u * 0.06], [u * 0.11, neck + u * 0.17], [u * 0.12, neck + u * 0.31]], 16); }
    else { line([[0, neck + u * 0.06], [-a * u * 0.1 - u * 0.05, neck + u * 0.17], [-a * u * 0.15 - u * 0.03, neck + u * 0.28]], 12); line([[0, neck + u * 0.06], [a * u * 0.1 + u * 0.05, neck + u * 0.17], [a * u * 0.15 + u * 0.03, neck + u * 0.28]], 16); }
    const R = u * 0.165, hy = neck - R * 0.92;
    c.beginPath(); c.ellipse(rnd(20) * u * 0.012, hy, R * (1 + rnd(21) * 0.03), R * (1 + rnd(22) * 0.03), 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } c.stroke();
    c.fillStyle = ink;
    const e = dir * R * 0.3, blink = !reduce && time % 3.7 < 0.12;
    [-1, 1].forEach((k) => { c.beginPath(); c.ellipse(e + k * R * 0.32, hy - R * 0.02, R * 0.12, blink ? R * 0.03 : R * 0.18, 0, 0, 7); c.fill(); });
    c.restore();
  };
  const cap = (x, y, tint, k) => {
    const R = F * CAP; c.save(); c.translate(x, y); c.rotate(k); c.beginPath();
    for (let i = 0; i < 28; i++) { const r = i % 2 ? R : R * 1.17, a = i / 28 * Math.PI * 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fillStyle = tint; c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.6, F * 0.009); c.lineJoin = 'round'; c.stroke();
    c.beginPath(); c.arc(0, 0, R * 0.62, 0, 7); c.stroke(); c.restore();
  };
  const draw = () => {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    letters.forEach((L, i) => {
      if (L.wait > 0) return;
      const y = base + L.y * F;
      if (L.got) {
        const o = F * 0.022; c.lineJoin = 'round'; c.fillStyle = INK; c.fillText(L.ch, L.x + 2 + o, y + o);
        c.strokeStyle = INK; c.lineWidth = F * 0.026; c.strokeText(L.ch, L.x + 2, y); c.fillStyle = TINT[i]; c.fillText(L.ch, L.x + 2, y);
      } else { c.fillStyle = INK; c.fillText(L.ch, L.x + 2, y); }
    });
    letters.forEach((L, i) => { if (!L.got && L.wait <= 0) { const p = capAt(L, i); cap(p.x, p.y + Math.sin(boil * 0.8 + i) * F * 0.006, TINT[i], Math.sin(boil * 0.5 + i * 2) * 0.12); } });
    if (ghost && ghostAt >= 0) { const g = ghost[Math.floor(ghostAt)]; if (g) { c.globalAlpha = 0.75; man(g[0] * W, base + g[1] * F, g[2], g[3] < 0 ? 0 : g[3], g[3] < 0, GHOST, '', 0); c.globalAlpha = 1; } }
    if (!me.out) { const st = me.on && Math.abs(me.vx) < F * 0.05; man(me.x, me.y, st ? look : me.dir, st ? 0 : me.walk, !me.on, INK, SKIN, me.land, st); }
  };

  /* --------------------------------------------------------------- frames
     sixty a second while something moves, eight while it only trembles */
  let raf = 0, last = 0, acc = 0, seen = false, ready = false;
  const busy = () => key.l || key.r || goal !== null || !me.on || me.land > 0 || Math.abs(me.vx) > 2 || ghost || letters.some((L) => L.wait > 0 || Math.abs(L.v) > 0.01 || Math.abs(L.home - L.y) > 0.002);
  const frame = (t) => {
    raf = 0;
    if (!seen || !ready || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t;
    const b = reduce ? 0 : Math.floor(t / 125), moving = busy();
    if (moving) { acc += dt; let n = 0; while (acc >= 1 / 60 && n++ < 4) { step(1 / 60); acc -= 1 / 60; } if (n > 4) acc = 0; } else time += dt;
    if (moving || b !== boil) { boil = b; draw(); }
    if (!reduce || moving) raf = requestAnimationFrame(frame); else last = 0;
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  /* ------------------------------------------------------------- controls */
  const typing = (e) => e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || ''));
  addEventListener('keydown', (e) => {
    if (!seen || !ready || typing(e) || document.documentElement.classList.contains('menu-open')) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { key[k === 'ArrowLeft' ? 'l' : 'r'] = true; goal = null; }
    else if (k === 'ArrowUp' || (k === ' ' && document.activeElement === document.body)) {
      /* up and space scroll the page: they are taken only once he is being moved */
      if (performance.now() > armed && !(k === 'ArrowUp' && scrollY < 4)) return;
      if (!e.repeat) jump();
    } else return;
    e.preventDefault(); armed = performance.now() + 5000; wake();
  });
  addEventListener('keyup', (e) => { if (e.key === 'ArrowLeft') key.l = false; if (e.key === 'ArrowRight') key.r = false; });
  addEventListener('blur', () => { key.l = key.r = false; });
  root.addEventListener('click', (e) => {
    if (!ready || e.target.closest('a, button')) return;
    const r = root.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    goal = x; armed = performance.now() + 5000;
    const L = letters.find((q, i) => !q.got && Math.hypot(capAt(q, i).x - x, capAt(q, i).y - y) < F * 0.16);
    if (L) goal = L.mid;
    else { /* a tap between two letters means the closest one, not the hole */
      const off = (q) => Math.max(q.from - x, x - q.to, 0);
      const n = letters.reduce((a, q) => (off(q) < off(a) ? q : a)); goal = Math.max(n.from, Math.min(n.to, x));
    }
    goalJump = L ? capAt(L, letters.indexOf(L)).y < base + L.hi + L.home * F - F * 0.28 : false;
    wake();
  });
  root.addEventListener('pointermove', (e) => { const r = root.getBoundingClientRect(); look = e.clientX - r.left < me.x ? -1 : 1; }, { passive: true });

  /* ---------------------------------------------------------------- start */
  const font = document.fonts ? Promise.race([document.fonts.load('500 100px Geist', 'Games'), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
  font.then(() => {
    build(); ready = true; root.classList.add('is-live');
    if (reduce) { enter(); me.y = ground(me.x); me.on = true; letters[0].got = true; caps = 1; score(); draw(); } else { me.dead = 0.95; }
    new ResizeObserver(() => {
      const ox = W, oy = F, ob = base, oldX = me.x, oldY = me.y;
      if (!build()) return;
      me.x = oldX / ox * W; me.y = base + (oldY - ob) / oy * F; ghost = null; goal = null; me.on = false; draw(); wake();
    }).observe(root);
    new IntersectionObserver(([en]) => { seen = en.intersectionRatio > 0.3; if (seen) wake(); else key.l = key.r = false; }, { threshold: [0, 0.3, 0.6] }).observe(root);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  });
})();
