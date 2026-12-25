/* =========================================================================
   tommyzaffa.com · games.js
   The two game screens (home and Software). The clip is fetched only when its
   screen is near, plays only while it is the one in view, and the whole screen
   takes the colours of the scene on air (data-cues).
   ========================================================================= */
(() => {
  const games = [...document.querySelectorAll('[data-gm]')];
  if (!games.length || !('IntersectionObserver' in window)) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator.connection && navigator.connection.saveData);

  const all = games.map((el) => {
    const video = el.querySelector('video');
    const cap = el.querySelector('[data-gm-cap]');
    const btn = el.querySelector('.gm__pp');
    const cues = JSON.parse(el.dataset.cues);
    const g = { el, ratio: 0, off: still, on: -1 };
    video.muted = true;

    const paint = () => {
      const t = video.currentTime;
      let k = 0;
      while (k < cues.length - 1 && t >= cues[k + 1].t) k++;
      if (k === g.on) return;
      g.on = k;
      const c = cues[k];
      ['p', 'i', 'a2', 'b2'].forEach((v) => { if (c[v]) el.style.setProperty('--' + v, c[v]); });
      if (c.paper) el.dataset.paper = c.paper;
      cap.textContent = c.cap;
    };
    /* one check per frame shown; browsers without the callback use rAF */
    let raf = 0;
    const loop = () => {
      raf = 0;
      paint();
      if (video.paused) return;
      raf = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(loop) : requestAnimationFrame(loop);
    };
    video.addEventListener('playing', () => { if (!raf) loop(); });

    g.load = () => { if (!video.src) { video.preload = 'auto'; video.src = video.dataset.src; } };
    g.play = () => { if (g.off || !video.paused) return; g.load(); const p = video.play(); if (p) p.catch(() => {}); };
    g.stop = () => { if (!video.paused) video.pause(); };
    const label = () => { btn.textContent = g.off ? 'Play clip' : 'Pause'; el.classList.toggle('is-paused', g.off); };
    btn.addEventListener('click', () => { g.off = !g.off; label(); if (g.off) g.stop(); else g.play(); });
    label();
    return g;
  });

  /* the second screen slides over the first: only the one covering most of the
     window plays */
  const choose = () => {
    let best = null;
    all.forEach((g) => { if (g.ratio > 0.35) best = g; });
    all.forEach((g) => { if (g === best && !document.hidden) g.play(); else g.stop(); });
  };
  const seen = new IntersectionObserver((es) => {
    es.forEach((e) => { const g = all.find((x) => x.el === e.target); g.ratio = e.intersectionRect.height / Math.min(innerHeight, e.boundingClientRect.height || 1); });
    choose();
  }, { threshold: [0, 0.2, 0.36, 0.5, 0.7, 0.9] });
  const near = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    if (!still) all.find((x) => x.el === e.target).load();
  }), { rootMargin: '70% 0px' });
  games.forEach((el) => { seen.observe(el); near.observe(el); });
  document.addEventListener('visibilitychange', choose);
})();
