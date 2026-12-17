/* =========================================================================
   tommyzaffa.com · postcard.js
   Contact hero: a postcard from Lugano. It lands on the page, turns over
   once to show the back, then follows the pointer. Click to turn it over.
   The postmark carries today's date.
   ========================================================================= */
(() => {
  const root = document.querySelector('[data-postcard]');
  if (!root) return;
  const card = root.querySelector('[data-pc-card]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;

  const dateEl = root.querySelector('[data-pc-date]');
  if (dateEl) {
    try {
      const p = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'Europe/Zurich' }).formatToParts(new Date());
      const v = (t) => p.find((x) => x.type === t).value;
      dateEl.textContent = `${v('day')}.${v('month')}.${v('year')}`;
    } catch (e) {}
  }

  let flipped = false, touched = false;
  const flip = (on = !flipped) => {
    flipped = on;
    card.classList.toggle('is-flipped', on);
    card.setAttribute('aria-pressed', String(on));
  };
  card.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    touched = true;
    flip();
  });
  card.addEventListener('keydown', (e) => {
    if (e.target !== card) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); touched = true; flip(); }
  });

  /* tilt toward the pointer */
  if (fine && !reduce) {
    let raf = 0, tx = 0, ty = 0;
    const set = () => {
      raf = 0;
      card.style.setProperty('--rx', `${(-ty * 9).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(tx * 12).toFixed(2)}deg`);
    };
    root.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 0.9)));
      ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height * 1.2)));
      card.classList.add('is-moving');
      if (!raf) raf = requestAnimationFrame(set);
    });
    root.addEventListener('pointerleave', () => {
      tx = ty = 0;
      card.classList.remove('is-moving');
      if (!raf) raf = requestAnimationFrame(set);
    });
  }

  new IntersectionObserver(([en], io) => {
    if (!en.isIntersecting) return;
    io.disconnect();
    root.classList.add('is-on');
    if (reduce) { flip(true); return; }
    /* turn it over once, unless someone got there first */
    setTimeout(() => { if (!touched) flip(true); }, 2200);
  }, { threshold: 0.3 }).observe(root);
})();
