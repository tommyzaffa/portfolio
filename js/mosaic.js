/* =========================================================================
   tommyzaffa.com · mosaic.js
   Home hero: one tile per section. Every few seconds one tile moves on to
   its next item (a site, a poster, a cover), never two at once.
   ========================================================================= */
(() => {
  const root = document.querySelector('[data-mx]');
  if (!root) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------- tiles that swap an image */
  const cyclers = [...root.querySelectorAll('[data-mx-cycle]')].map((stack) => {
    const tile = stack.closest('.mx__tile');
    const imgs = [...stack.querySelectorAll('img')];
    const cap = tile.querySelector('[data-mx-cap]');
    const name = tile.querySelector('[data-mx-name]');
    let i = 0;
    /* only the first image comes with the page: each next one is fetched a beat
       before its turn (data-src), so the hero does not download what it hides */
    const load = (img) => { if (img && img.dataset.src && !img.getAttribute('src')) img.src = img.dataset.src; };
    if (document.readyState === 'complete') setTimeout(() => load(imgs[1]), 400);
    else addEventListener('load', () => load(imgs[1]), { once: true });
    return () => {
      const next = (i + 1) % imgs.length;
      const img = imgs[next];
      load(img);
      if (!img.complete || !img.naturalWidth) return false;
      imgs[i].classList.remove('is-on');
      img.classList.add('is-on');
      if (cap && img.dataset.cap) cap.textContent = img.dataset.cap;
      if (name && img.dataset.name) name.textContent = img.dataset.name;
      i = next;
      load(imgs[(next + 1) % imgs.length]);
      return true;
    };
  });

  /* --------------------------------------------------- the music covers */
  const box = root.querySelector('[data-mx-covers]');
  let covers = null;
  if (box) {
    const all = ['these-are-not-songs', 'frostbite', 'canzoni-da-ooo', 'coffee-time', 'to-the-castle', 'the-fallen-hot-dogs',
      'somehow-okay', 'demo-station-21-23', 'in-the-depths-of-the-sea', 'ringtone-is-still-ringing'].map((s) => `/images/music/${s}.webp`);
    const shown = all.slice(0, 4);
    let queue = all.slice(4);
    const cells = shown.map((src) => {
      const cell = document.createElement('span');
      const img = new Image();
      img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; img.src = src;
      cell.appendChild(img);
      box.appendChild(cell);
      return cell;
    });
    let slot = 0;
    const order = [0, 3, 1, 2];
    covers = () => {
      const k = order[slot++ % order.length];
      const cell = cells[k];
      const old = cell.querySelector('img:last-child');
      const src = queue.shift();
      queue.push(old.getAttribute('src'));
      const img = new Image();
      img.alt = ''; img.decoding = 'async'; img.src = src;
      img.className = 'is-out';
      const swap = () => {
        cell.appendChild(img);
        img.getBoundingClientRect(); /* commit the hidden state so the fade runs */
        img.classList.remove('is-out');
        /* the old cover goes only once the new one has finished fading in */
        const drop = () => old.remove();
        img.addEventListener('transitionend', drop, { once: true });
        setTimeout(drop, 2500);
      };
      if (img.complete) swap(); else img.addEventListener('load', swap, { once: true });
      return true;
    };
  }

  /* ----------------------------------------------- one tile per beat */
  const beats = [cyclers[0], cyclers[1], covers, cyclers[3], cyclers[2], covers].filter(Boolean);
  let b = 0, timer = 0, visible = false, live = false;
  const beat = () => { beats[b % beats.length](); b++; };
  const run = () => { if (live && !timer && visible && !reduce && !document.hidden) timer = setInterval(beat, 2300); };
  const halt = () => { clearInterval(timer); timer = 0; };
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) run(); else halt();
  }, { threshold: 0.15 }).observe(root);
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else run(); });

  /* the name rises on its own (main.js only splits it) */
  const name = root.querySelector('.mx__name');
  const fonts = Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 900))]);
  const start = () => { live = true; run(); };

  /* --------------------------------------- intro, first visit only */
  const html = document.documentElement;
  const over = root.querySelector('.mxi');
  if (!html.classList.contains('mx-intro') || !over || !over.animate) {
    html.classList.remove('mx-intro');
    fonts.then(() => setTimeout(() => { name.classList.add('is-in'); start(); }, 60));
    return;
  }
  window.__mxIntro = true;
  scrollTo(0, 0);

  const panels = [...over.querySelectorAll('.mxi__p')];
  const card = over.querySelector('.mxi__card');
  const io = 'cubic-bezier(.76, 0, .24, 1)';
  const out = 'cubic-bezier(.16, 1, .3, 1)';
  const anims = [];
  const play = (el, kf, opt) => { const a = el.animate(kf, { fill: 'forwards', ...opt }); anims.push(a); return a; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let done = false;

  const finish = (fast) => {
    if (done) return;
    done = true;
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => removeEventListener(t, skip));
    if (fast) anims.forEach((a) => a.pause());
    html.classList.remove('mx-intro');
    name.classList.add('is-in');
    const hdr = document.querySelector('.hdr');
    if (hdr) hdr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, easing: 'ease-out' });
    /* the solid panels melt away slowly while each tile's content dissolves in */
    over.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fast ? 450 : 1100, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' })
      .finished.then(() => { over.remove(); anims.forEach((a) => a.cancel()); });
    if (window.tz && window.tz.lenis) window.tz.lenis.start();
    setTimeout(start, 2200);
  };
  const skip = () => finish(true);

  fonts.then(async () => {
    if (window.tz && window.tz.lenis) window.tz.lenis.stop();
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, skip, { passive: true }));
    await wait(1100);
    if (done) return;

    /* 1 · every section takes the screen, one after the other */
    const STEP = 360, WIPE = 640;
    panels.forEach((p, i) => {
      const o = { delay: i * STEP, duration: WIPE, easing: io };
      play(p, [{ clipPath: 'inset(100% 0px 0px 0px round 0px)' }, { clipPath: 'inset(0% 0px 0px 0px round 0px)' }], o);
      play(p.querySelector('.mxi__l'), [{ transform: 'translateY(45%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { delay: i * STEP + 120, duration: 820, easing: out });
    });
    play(card, [{ opacity: 1 }, { opacity: 0 }], { delay: 300, duration: 400 });
    await wait((panels.length - 1) * STEP + WIPE + 320);
    if (done) return;

    /* 2 · they all shrink into their tiles and the mosaic is there */
    over.style.background = 'transparent';
    const vw = innerWidth, vh = innerHeight, SHRINK = 1250;
    panels.forEach((p) => {
      const tile = root.querySelector(`.mx__tile--${p.dataset.for}`);
      const r = tile.getBoundingClientRect();
      const to = `inset(${r.top}px ${vw - r.right}px ${vh - r.bottom}px ${r.left}px round 10px)`;
      play(p, [{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: to }], { duration: SHRINK, easing: io });
      play(p.querySelector('.mxi__l'), [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
      play(p.querySelector('.mxi__n'), [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    });
    setTimeout(() => { if (!done) name.classList.add('is-in'); }, SHRINK * 0.4);
    await wait(SHRINK + 40);
    finish(false);
  });
})();
