/* =========================================================================
   tommyzaffa.com · edit.js
   Film hero: an editing timeline. The clips are the works listed further
   down the page, read from the DOM. The playhead runs on its own; drag it
   or click a clip. The monitor shows what is under the playhead.
   ========================================================================= */
(() => {
  const root = document.querySelector('[data-edit]');
  if (!root) return;
  const screen = root.querySelector('[data-ed-screen]');
  const area = root.querySelector('[data-ed-area]');
  const ruler = root.querySelector('[data-ed-ruler]');
  const v1 = root.querySelector('[data-ed-v1]');
  const v2 = root.querySelector('[data-ed-v2]');
  const a1 = root.querySelector('[data-ed-a1]');
  const ph = root.querySelector('[data-ed-ph]');
  const tcEl = root.querySelector('[data-ed-tc]');
  const nameEl = root.querySelector('[data-ed-name]');
  const playBtn = root.querySelector('[data-ed-play]');
  const watchBtn = root.querySelector('[data-ed-watch]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FPS = 24, TOTAL = 40; /* seconds for one pass at normal speed */

  /* ---------------------------------------------------------- the works */
  const works = [...document.querySelectorAll('.films .film:not(.film--duo), .films .duo__f')].map((a) => {
    const t = a.querySelector('.film__t, .duo__t');
    const img = a.querySelector('.film__poster img');
    const laurels = [...a.querySelectorAll('.laurel span')].map((s) => {
      const k = s.querySelector('b');
      let fest = '';
      for (const n of s.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { fest = n.textContent.trim(); break; }
      return { short: fest, full: s.textContent.replace(/\s+/g, ' ').trim() };
    });
    const k = [...a.querySelectorAll('.film__k span')].map((s) => s.textContent);
    return {
      id: a.id,
      title: t ? t.textContent.replace(/\s+/g, ' ').trim() : a.id,
      img: a.dataset.poster || (img ? img.getAttribute('src') : null),
      year: a.dataset.when || k[0] || '',
      kind: a.dataset.kind || k[1] || '',
      laurels,
      play: a.querySelector('[data-play]'),
      link: a.querySelector('.film__cta a[href^="http"]'),
    };
  });
  if (!works.length) return;

  /* clip lengths: a little longer for works with more to show */
  const weight = (w) => 1 + w.laurels.length * 0.08;
  const sum = works.reduce((n, w) => n + weight(w), 0);
  const GAP = 0.006;
  let acc = 0;
  works.forEach((w) => {
    w.s = acc / sum + GAP / 2;
    acc += weight(w);
    w.e = acc / sum - GAP / 2;
  });

  /* --------------------------------------------------------- build DOM */
  const shots = works.map((w) => {
    const d = document.createElement('div');
    if (w.img) {
      d.className = 'ed__shot';
      /* posters have a pre-blurred twin (amb-*.webp): no live blur filter to paint */
      const bg = w.img.replace(/\/poster-([a-z]+)\.webp(\?.*)?$/, '/amb-$1.webp');
      d.innerHTML = `<img class="ed__shot-bg" src="${bg}" alt="" decoding="async"><img class="ed__shot-fg" src="${w.img}" alt="" decoding="async">`;
    } else {
      d.className = 'ed__shot ed__shot--type';
      d.innerHTML = `<b>${w.title}</b>`;
    }
    screen.appendChild(d);
    return d;
  });

  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const wave = () => {
    const n = 120;
    let dpath = '';
    let amp = 0.5;
    for (let i = 0; i < n; i++) {
      amp += (rnd() - 0.5) * 0.35;
      amp = Math.max(0.15, Math.min(0.95, amp));
      const h = amp * (0.55 + rnd() * 0.45) * 50;
      dpath += `M${i + 0.15} ${50 - h}h0.7v${h * 2}h-0.7z`;
    }
    return `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none"><path d="${dpath}"/></svg>`;
  };

  const clipEls = works.map((w, i) => {
    const pos = `left:${(w.s * 100).toFixed(3)}%;width:${((w.e - w.s) * 100).toFixed(3)}%`;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ed__clip';
    b.style.cssText = pos;
    b.setAttribute('aria-label', `${w.title}, ${w.year}`);
    b.innerHTML = `<span class="ed__clip-k">${w.title} · ${w.year}</span>${w.img ? `<span class="ed__clip-thumbs" style="background-image:url('${w.img}')"></span>` : ''}`;
    b.addEventListener('click', (e) => {
      if (scrubbed) { e.preventDefault(); return; }
      seek(w.s + 0.0005);
    });
    v1.appendChild(b);

    const au = document.createElement('div');
    au.className = 'ed__clip';
    au.style.cssText = pos;
    au.innerHTML = wave();
    a1.appendChild(au);

    w.laurels.forEach((l, j) => {
      const m = document.createElement('span');
      m.className = 'ed__mark';
      const part = (w.e - w.s) / w.laurels.length;
      m.style.left = `${((w.s + part * j) * 100 + 0.25).toFixed(3)}%`;
      m.style.width = `${(part * 100 - 0.5).toFixed(3)}%`;
      m.textContent = l.short;
      m.title = l.full;
      v2.appendChild(m);
    });
    return b;
  });

  const pad = (n) => String(n).padStart(2, '0');
  const tcOf = (u) => {
    const fr = Math.round(u * TOTAL * FPS);
    const f = fr % FPS, s = Math.floor(fr / FPS) % 60, m = Math.floor(fr / FPS / 60);
    return `00:${pad(m)}:${pad(s)}:${pad(f)}`;
  };
  for (let i = 0; i < 10; i++) {
    const sp = document.createElement('span');
    sp.style.left = `${i * 10}%`;
    sp.textContent = tcOf(i / 10).slice(3, 8);
    ruler.appendChild(sp);
  }

  /* ------------------------------------------------------------- state */
  let u = 0, playing = !reduce, current = -1, areaW = area.clientWidth, lastTc = '';
  new ResizeObserver(() => { areaW = area.clientWidth; draw(); }).observe(area);

  const show = (i) => {
    if (i === current) return;
    if (current >= 0) { shots[current].classList.remove('is-on'); clipEls[current].classList.remove('is-on'); }
    current = i;
    shots[i].classList.add('is-on');
    clipEls[i].classList.add('is-on');
    nameEl.textContent = `${works[i].title} · ${works[i].kind}`;
    watchBtn.textContent = works[i].play ? 'Watch' : works[i].link ? 'Channel' : 'Details';
  };
  const clipAt = (x) => {
    for (let i = 0; i < works.length; i++) if (x < works[i].e + GAP / 2) return i;
    return works.length - 1;
  };
  function draw() {
    ph.style.transform = `translate3d(${(u * areaW).toFixed(2)}px,0,0)`;
    const tc = tcOf(u);
    if (tc !== lastTc) { tcEl.textContent = tc; lastTc = tc; }
    show(clipAt(u));
  }
  const seek = (x) => { u = Math.max(0, Math.min(0.9999, x)); draw(); };

  const setPlaying = (on) => {
    playing = on;
    root.classList.toggle('is-paused', !on);
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    if (on) wake();
  };
  playBtn.addEventListener('click', () => setPlaying(!playing));

  const open = () => {
    const w = works[current];
    if (!w) return;
    if (w.play) w.play.click();
    else if (w.link) window.open(w.link.href, '_blank', 'noopener');
    else document.getElementById(w.id)?.scrollIntoView({ behavior: 'smooth' });
  };
  watchBtn.addEventListener('click', open);
  screen.addEventListener('click', open);

  /* ------------------------------------------------------------- scrub */
  let drag = null, scrubbed = false, wasPlaying = false;
  const xAt = (e) => { const r = area.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
  area.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
    scrubbed = false;
  });
  area.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      if (dx < 5 || dy > dx) return;
      drag.on = true; scrubbed = true;
      wasPlaying = playing; playing = false;
      area.setPointerCapture(e.pointerId);
      root.classList.add('is-scrubbing');
    }
    seek(xAt(e));
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const on = drag.on;
    drag = null;
    if (on) {
      root.classList.remove('is-scrubbing');
      if (wasPlaying) setPlaying(true);
      setTimeout(() => { scrubbed = false; }, 0);
    } else if (!e.target.closest('.ed__clip')) seek(xAt(e));
  };
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', end);

  /* -------------------------------------------------------------- loop */
  let raf = 0, prev = 0, visible = false;
  const frame = (now) => {
    raf = 0;
    if (!playing || !visible) return;
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    u += dt / TOTAL;
    if (u >= 1) u = 0;
    draw();
    raf = requestAnimationFrame(frame);
  };
  function wake() {
    if (raf || !playing || !visible) return;
    prev = performance.now();
    raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) { root.classList.add('is-on'); wake(); }
  }, { threshold: 0.1 }).observe(root);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  setPlaying(playing);
  draw();
})();
