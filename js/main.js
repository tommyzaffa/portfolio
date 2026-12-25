/* =========================================================================
   tommyzaffa.com · main.js
   Shared behaviour for every page: smooth scroll, header, menu, text splits,
   reveals, cursor, clocks, scroll-linked effects, timeline, film player.
   ========================================================================= */
(() => {
  'use strict';

  const d = document;
  const root = d.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ------------------------------------------------ one loop for everything */
  /* tasks may read layout and return a function that writes: all reads run
     first, then all writes, so one frame never forces layout twice */
  const tasks = new Set();
  const writes = [];
  const loop = (t) => {
    tasks.forEach(fn => { const w = fn(t); if (typeof w === 'function') writes.push(w); });
    for (let i = 0; i < writes.length; i++) writes[i]();
    writes.length = 0;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  /* ----------------------------------------------------------- smooth scroll */
  let lenis = null;
  if (!reduce && typeof window.Lenis === 'function') {
    try {
      lenis = new window.Lenis({ lerp: 0.11, wheelMultiplier: 1, smoothWheel: true });
      tasks.add(t => lenis.raf(t));
    } catch (e) { lenis = null; }
  }
  /* Lenis already counts the element's own scroll-margin-top */
  const under = (el) => (parseFloat(getComputedStyle(el).scrollMarginTop) ? 0 : -88);
  const scrollToEl = (el) => {
    if (lenis) lenis.scrollTo(el, { offset: under(el), duration: 1.4 });
    else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };
  d.addEventListener('click', (e) => {
    const a = e.target.closest('a[href*="#"]');
    if (!a || e.defaultPrevented) return;
    const url = new URL(a.href, location.href);
    if (url.pathname !== location.pathname || !url.hash || url.hash === '#') return;
    const el = d.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!el) return;
    e.preventDefault();
    closeMenu();
    scrollToEl(el);
    history.replaceState(null, '', url.hash);
  });
  if (location.hash && lenis) {
    const el = d.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) setTimeout(() => lenis.scrollTo(el, { offset: under(el), immediate: true }), 60);
  }

  /* ------------------------------------------------------------------ header */
  const hdr = $('[data-hdr]');
  if (hdr) {
    let was = null;
    tasks.add(() => {
      const on = scrollY > 24;
      if (on !== was) { hdr.classList.toggle('is-scrolled', on); was = on; }
    });
  }

  /* -------------------------------------------------------------------- menu */
  const menuBtn = $('[data-menu]');
  const menu = $('#menu');
  function closeMenu() {
    if (!menu || !menu.classList.contains('is-open')) return;
    menu.classList.remove('is-open');
    root.classList.remove('menu-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.querySelector('span').textContent = 'Menu';
    if (lenis) lenis.start();
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', () => {
      if (menu.classList.contains('is-open')) return closeMenu();
      menu.classList.add('is-open');
      root.classList.add('menu-open');
      menuBtn.setAttribute('aria-expanded', 'true');
      menuBtn.querySelector('span').textContent = 'Close';
      if (lenis) lenis.stop();
    });
    d.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
    /* the menu hides the page under it: close it when the window grows past the menu layout */
    const wide = matchMedia('(min-width: 981px)');
    if (wide.addEventListener) wide.addEventListener('change', e => { if (e.matches) closeMenu(); });
  }

  /* ------------------------------------------------------------- text split */
  // data-split="words" (default) or "chars". Keeps inline elements and <br>.
  let splitIndex = 0;
  const splitNode = (node, mode) => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const parts = n.textContent.split(/(\s+)/);
        const frag = d.createDocumentFragment();
        parts.forEach(p => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(d.createTextNode(' ')); return; }
          const w = d.createElement('span');
          w.className = 'w';
          if (mode === 'chars') {
            [...p].forEach(ch => {
              const c = d.createElement('span');
              c.className = 'c';
              c.style.setProperty('--i', splitIndex++);
              c.textContent = ch;
              w.appendChild(c);
            });
          } else {
            const inner = d.createElement('span');
            inner.style.setProperty('--i', splitIndex++);
            inner.textContent = p;
            w.appendChild(inner);
          }
          frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR' && n.tagName !== 'SVG') {
        splitNode(n, mode);
      }
    });
  };
  $$('[data-split]').forEach(el => {
    splitIndex = 0;
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    splitNode(el, el.dataset.split || 'words');
    $$('.w', el).forEach(w => w.setAttribute('aria-hidden', 'true'));
    const sr = d.createElement('span');
    sr.className = 'sr';
    sr.textContent = text;
    el.prepend(sr);
    el.classList.add('split');
  });

  /* ------------------------------------------------------------------ reveal */
  const revealEls = $$('[data-reveal], [data-split]:not([data-split-manual]), .rv-img');
  if (reduce || !('IntersectionObserver' in window)) {
    revealEls.forEach(el => el.classList.add('is-in'));
  } else {
    /* a fully clipped .rv-img never reports as intersecting, so watch its parent */
    const proxy = new Map();
    const pending = new Set();
    const show = (host) => {
      (proxy.get(host) || [host]).forEach(t => t.classList.add('is-in'));
      io.unobserve(host);
      pending.delete(host);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => { if (en.isIntersecting) show(en.target); });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    const observe = (el) => { pending.add(el); io.observe(el); };
    /* a fast jump (anchor, project index) can skip an element entirely:
       once scrolling settles, anything already above the fold is shown */
    let sweep = 0;
    addEventListener('scroll', () => {
      clearTimeout(sweep);
      sweep = setTimeout(() => {
        const lim = innerHeight;
        pending.forEach(h => { if (h.getBoundingClientRect().top < lim) show(h); });
      }, 180);
    }, { passive: true });
    /* titles wait for the web fonts (at most 900 ms) so they never swap mid-rise */
    const fontsIn = Promise.race([d.fonts ? d.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 900))]);
    revealEls.forEach(el => {
      if (el.matches('[data-split]')) { fontsIn.then(() => observe(el)); return; }
      if (el.classList.contains('rv-img') && el.parentElement) {
        const host = el.parentElement;
        if (!proxy.has(host)) { proxy.set(host, []); observe(host); }
        proxy.get(host).push(el);
      } else observe(el);
    });
  }

  /* --------------------------------------------- in-view helper for effects */
  const watch = (el, fn) => {
    let on = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { on = en.isIntersecting; }, { rootMargin: '20% 0px' }).observe(el);
    } else on = true;
    tasks.add((t) => (on ? fn(t) : undefined));
  };

  /* ------------------------------------------------------- scrub statement */
  $$('[data-scrub]').forEach(el => {
    const words = [];
    const walk = (node) => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = d.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(d.createTextNode(' ')); return; }
            const s = d.createElement('span');
            s.className = 'sw';
            s.textContent = p;
            words.push(s);
            frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    if (reduce) { words.forEach(w => { w.style.opacity = 1; }); return; }
    let last = -1;
    watch(el, () => {
      const r = el.getBoundingClientRect();
      const vh = innerHeight;
      const p = clamp((vh * 0.86 - r.top) / (r.height + vh * 0.42));
      if (Math.abs(p - last) < 0.001) return;
      last = p;
      const n = words.length;
      return () => words.forEach((w, i) => { w.style.opacity = (0.16 + 0.84 * clamp(p * n * 1.1 - i)).toFixed(3); });
    });
  });

  /* ------------------------------------------------------------- scramble */
  const GLYPHS = '{}[]<>/\\|=+*#%&$@01;:';
  /* the letters change inside one text node that stays in place: Safari drops
     a click when the node under the pointer is swapped between press and release */
  const scramble = (el) => {
    if (el._busy) return;
    const text = el.dataset.text || (el.dataset.text = el.textContent);
    let node = el.firstChild;
    if (!node || node.nodeType !== 3 || node.nextSibling) { el.textContent = text; node = el.firstChild; }
    el._node = node;
    el._busy = true;
    const run = el._run = (el._run || 0) + 1;
    const t0 = performance.now();
    const dur = 420;
    const step = (now) => {
      if (el._run !== run) return;
      const k = Math.min(1, (now - t0) / dur);
      if (k >= 1) { node.data = text; el._busy = false; return; }
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || i / text.length < k) out += ch;
        else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      node.data = out;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  /* a press ends the effect at once: the real word shows and nothing moves under the pointer */
  const settle = (el) => {
    if (!el._busy) return;
    el._run++; el._busy = false;
    el._node.data = el.dataset.text;
  };
  if (fine && !reduce) {
    $$('[data-scramble]').forEach(el => {
      const target = el.querySelector('[data-scramble-text]') || el;
      el.addEventListener('mouseenter', () => scramble(target));
      el.addEventListener('pointerdown', () => settle(target));
    });
  }

  /* ---------------------------------------------------------------- clocks */
  const clocks = $$('[data-clock]');
  if (clocks.length) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
    const tickClock = () => { const s = fmt.format(new Date()); clocks.forEach(c => { c.textContent = c.dataset.clock === 'short' ? s.slice(0, 5) : s; }); };
    tickClock();
    setInterval(tickClock, 1000);
  }
  const tcs = $$('[data-tc]');
  if (tcs.length) {
    const t0 = performance.now();
    const pad = n => String(n).padStart(2, '0');
    let lastF = -1;
    /* runs only while a timecode is on screen, and writes in the write phase */
    const seen = new Set();
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => es.forEach(en => { en.isIntersecting ? seen.add(en.target) : seen.delete(en.target); }));
      tcs.forEach(el => io.observe(el));
    } else tcs.forEach(el => seen.add(el));
    tasks.add((now) => {
      if (!seen.size) return;
      const fr = Math.floor((now - t0) / 40);
      if (fr === lastF) return;
      lastF = fr;
      const f = fr % 25, s = Math.floor(fr / 25) % 60, m = Math.floor(fr / 1500) % 60, h = Math.floor(fr / 90000);
      const v = `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
      return () => seen.forEach(el => { el.textContent = v; });
    });
  }
  $$('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

  /* ---------------------------------------------------------------- cursor */
  if (fine && !reduce) {
    const cur = d.createElement('div');
    cur.className = 'cur';
    cur.setAttribute('aria-hidden', 'true');
    cur.innerHTML = '<span class="cur__dot"></span><span class="cur__label"></span>';
    d.body.appendChild(cur);
    const label = cur.querySelector('.cur__label');
    let x = -100, y = -100, cx = -100, cy = -100, shown = false;
    window.addEventListener('pointermove', (e) => {
      x = e.clientX; y = e.clientY;
      if (!shown) { cx = x; cy = y; shown = true; cur.classList.add('is-on'); }
    }, { passive: true });
    d.addEventListener('mouseleave', () => { cur.classList.remove('is-on'); shown = false; });
    d.addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-cursor], a, button, [role="button"]');
      const lab = t && t.closest('[data-cursor]');
      if (lab && lab.dataset.cursor) {
        label.textContent = lab.dataset.cursor;
        cur.classList.add('is-label');
        cur.classList.remove('is-link');
      } else if (t) {
        cur.classList.add('is-link');
        cur.classList.remove('is-label');
      } else {
        cur.classList.remove('is-link', 'is-label');
      }
      cur.classList.toggle('is-hidden', !!e.target.closest('iframe, [data-cursor-hide]'));
    });
    tasks.add(() => {
      if (Math.abs(x - cx) < 0.1 && Math.abs(y - cy) < 0.1) return;
      cx = lerp(cx, x, 0.22);
      cy = lerp(cy, y, 0.22);
      return () => { cur.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`; };
    });
  }

  /* ---------------------------------------------------------- sticky stack */
  $$('[data-stack]').forEach(stack => {
    const cards = $$('.scard', stack);
    if (reduce || cards.length < 2) return;
    const tops = cards.map(c => parseFloat(getComputedStyle(c).top) || 0);
    addEventListener('resize', () => cards.forEach((c, i) => { tops[i] = parseFloat(getComputedStyle(c).top) || 0; }));
    watch(stack, () => {
      const vh = innerHeight;
      const vals = cards.map((c, i) => {
        const next = cards[i + 1];
        if (!next) return null;
        const nt = next.getBoundingClientRect().top;
        return clamp(1 - (nt - tops[i]) / Math.max(1, vh - tops[i]));
      });
      const key = vals.map(v => (v == null ? '' : v.toFixed(3))).join();
      if (key === stack._key) return;
      stack._key = key;
      return () => cards.forEach((c, i) => {
        const p = vals[i];
        if (p == null) return;
        c.style.setProperty('--s', (1 - p * 0.07).toFixed(4));
        c.style.setProperty('--dim', (p * 0.65).toFixed(3));
      });
    });
  });

  /* ------------------------------------------------------- horizontal drift */
  $$('[data-drift]').forEach(el => {
    const track = el.firstElementChild;
    if (!track || reduce) return;
    const mq = matchMedia('(min-width: 761px)');
    let p = 0, max = 0, written = '';
    const measure = () => { max = Math.max(0, track.scrollWidth - el.clientWidth); };
    measure();
    new ResizeObserver(measure).observe(el);
    watch(el, () => {
      if (!mq.matches) { if (written) { written = ''; return () => { track.style.transform = ''; }; } return; }
      const r = el.getBoundingClientRect();
      const vh = innerHeight;
      const target = clamp((vh - r.top) / (vh + r.height));
      p = lerp(p, target, 0.12);
      const v = `translate3d(${(-p * max).toFixed(1)}px,0,0)`;
      if (v === written) return;
      written = v;
      return () => { track.style.transform = v; };
    });
  });

  /* --------------------------------------------------------------- parallax */
  if (!reduce) {
    $$('[data-parallax]').forEach(el => {
      const k = parseFloat(el.dataset.parallax) || 0.1;
      watch(el, () => {
        const r = el.parentElement.getBoundingClientRect();
        const c = r.top + r.height / 2 - innerHeight / 2;
        const v = `translate3d(0, ${(-c * k).toFixed(1)}px, 0)`;
        if (v === el._pv) return;
        el._pv = v;
        return () => { el.style.transform = v; };
      });
    });
  }

  /* --------------------------------------------- browser windows tilt in */
  if (!reduce) {
    $$('[data-tilt-in]').forEach(el => {
      watch(el, () => {
        const r = el.getBoundingClientRect();
        const p = clamp((innerHeight - r.top) / (innerHeight * 0.75));
        if (Math.abs(p - (el._p ?? -1)) < 0.0005) return;
        el._p = p;
        return () => {
          el.style.setProperty('--rx', ((1 - p) * 14).toFixed(2) + 'deg');
          el.style.setProperty('--sc', (0.9 + p * 0.1).toFixed(4));
        };
      });
    });
  }

  /* -------------------------------------------------------- pointer tilt */
  if (fine && !reduce) {
    $$('[data-tilt]').forEach(el => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty('--ry', (px * 10).toFixed(2) + 'deg');
        el.style.setProperty('--rx', (-py * 10).toFixed(2) + 'deg');
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--rx', '0deg');
      });
    });
  }

  /* ---------------------------------------------------------------- counters */
  $$('[data-count]').forEach(el => {
    const to = parseFloat(el.dataset.count);
    const fmt = new Intl.NumberFormat('en-US');
    if (reduce || !('IntersectionObserver' in window)) { el.textContent = fmt.format(to); return; }
    el.textContent = '0';
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const run = (now) => {
        const k = Math.min(1, (now - t0) / 1600);
        el.textContent = fmt.format(Math.round(to * (1 - Math.pow(1 - k, 4))));
        if (k < 1) requestAnimationFrame(run);
      };
      requestAnimationFrame(run);
    }, { threshold: 0.6 });
    io.observe(el);
  });

  /* ---------------------------------------------------------------- timeline */
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  $$('[data-tl]').forEach(tl => {
    const from = +tl.dataset.from, to = +tl.dataset.to, now = +tl.dataset.now;
    const span = to - from;
    const area = $('.tl__area', tl);
    const head = $('.tl__head', tl);
    const readout = $('.tl__head b', tl);
    const items = $$('[data-s]', tl).map(el => ({ el, s: +el.dataset.s, e: +(el.dataset.e || el.dataset.s) }));
    let p = reduce ? now : from, target = from, hover = false, started = reduce;
    const fmt = (t) => {
      if (Math.abs(t - now) < 0.02) return 'Today';
      const y = Math.floor(t);
      const m = clamp(Math.floor((t - y) * 12), 0, 11);
      return `${MONTHS[m]} ${y}`;
    };
    let areaW = area.clientWidth, lastTxt = '';
    new ResizeObserver(() => { areaW = area.clientWidth; geo(); }).observe(area);
    const paint = () => {
      head.style.transform = `translate3d(${((p - from) / span * areaW).toFixed(2)}px,0,0)`;
      const txt = fmt(p);
      if (txt !== lastTxt) { readout.textContent = txt; lastTxt = txt; }
      items.forEach(it => {
        it.el.classList.toggle('is-lit', p >= it.s - 0.01);
        it.el.classList.toggle('is-on', p >= it.s - 0.06 && p <= it.e + 0.06);
      });
    };
    if (reduce) { target = now; paint(); }
    if ('IntersectionObserver' in window && !reduce) {
      const io = new IntersectionObserver(([en]) => {
        if (en.isIntersecting) { started = true; target = now; io.disconnect(); }
      }, { threshold: 0.35 });
      io.observe(tl);
    } else { started = true; target = now; }
    if (fine) {
      area.addEventListener('pointermove', (e) => {
        const r = area.getBoundingClientRect();
        hover = true;
        started = true;
        target = clamp(from + (e.clientX - r.left) / r.width * span, from, to);
      });
      area.addEventListener('pointerleave', () => { hover = false; target = now; });
    }
    /* on narrow screens the strip scrolls sideways: pan along with the playhead
       until the visitor takes over */
    const sc = $('.tl__scroll', tl);
    let manual = false;
    ['pointerdown', 'wheel', 'touchstart'].forEach(ev => sc && sc.addEventListener(ev, () => { manual = true; }, { passive: true }));
    let scMax = 0, scW = 0, areaL = 0;
    function geo() { if (!sc) return; scMax = sc.scrollWidth - sc.clientWidth; scW = sc.clientWidth; areaL = area.offsetLeft; }
    const follow = () => {
      if (!sc || manual || hover || scMax <= 0) return;
      const x = areaL + (p - from) / span * areaW;
      sc.scrollLeft = clamp(x - scW * 0.72, 0, scMax);
    };
    let painted = -1;
    watch(tl, () => {
      if (!started) { if (painted < 0) { painted = p; return () => { paint(); follow(); }; } return; }
      p = lerp(p, target, hover ? 0.22 : 0.05);
      if (Math.abs(p - painted) < 0.0005) return;
      painted = p;
      return () => { paint(); follow(); };
    });
    geo();
    paint();
    follow();
  });

  /* ------------------------------------------------------------ live captions */
  $$('[data-captions-demo]').forEach(box => {
    const src = $('[data-cap-src]', box);
    const dst = $('[data-cap-dst]', box);
    const lines = [
      ['Models trained on clinical images can flag early signs of disease.',
        'I modelli addestrati su immagini cliniche possono segnalare i primi segni di malattia.'],
      ['The hard part is validating them inside a hospital.',
        'La parte difficile è validarli all’interno di un ospedale.'],
      ['Data quality matters more than model size.',
        'La qualità dei dati conta più della dimensione del modello.']
    ];
    if (reduce) { src.textContent = lines[0][0]; dst.textContent = lines[0][1]; return; }
    let i = 0, running = false;
    const typeWords = (el, text, perWord) => new Promise(res => {
      const words = text.split(' ');
      let n = 0;
      el.textContent = '';
      const id = setInterval(() => {
        n++;
        el.textContent = words.slice(0, n).join(' ');
        if (n >= words.length) { clearInterval(id); res(); }
      }, perWord);
    });
    const run = async () => {
      if (running) return;
      running = true;
      while (true) {
        const [en, it] = lines[i % lines.length];
        dst.classList.remove('is-final');
        const a = typeWords(src, en, 170);
        await new Promise(r => setTimeout(r, 520));
        await typeWords(dst, it, 150);
        await a;
        dst.classList.add('is-final');
        await new Promise(r => setTimeout(r, 2200));
        i++;
      }
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); run(); } }, { threshold: 0.3 });
      io.observe(box);
    } else run();
  });

  /* ---------------------------------------------------------- project index */
  const tree = $('[data-tree]');
  if (tree && 'IntersectionObserver' in window) {
    const links = $$('li a', tree);
    const map = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        links.forEach(a => a.classList.remove('is-active'));
        const a = map.get(en.target.id);
        if (a) a.classList.add('is-active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((a, id) => { const el = d.getElementById(id); if (el) io.observe(el); });
  }

  /* ----------------------------------------------------------- film player */
  const screen = $('#screen');
  if (screen) {
    const frame = $('.screen__frame', screen);
    const title = $('.screen__title', screen);
    const ext = $('.screen__ext', screen);
    const closeBtn = $('.screen__close', screen);
    let opener = null;
    const embed = (src) => {
      const [type, id] = src.split(':');
      if (type === 'vimeo') return `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1&title=0&byline=0&portrait=0`;
      return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
    };
    const open = (btn) => {
      opener = btn;
      const ifr = d.createElement('iframe');
      ifr.src = embed(btn.dataset.play);
      ifr.title = btn.dataset.title || 'Film';
      ifr.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      ifr.allowFullscreen = true;
      frame.replaceChildren(ifr);
      title.textContent = btn.dataset.title || '';
      ext.href = btn.dataset.href || '#';
      ext.querySelector('span').textContent = btn.dataset.hrefLabel || 'Open';
      screen.hidden = false;
      root.classList.add('is-screening');
      requestAnimationFrame(() => requestAnimationFrame(() => screen.classList.add('is-open')));
      if (lenis) lenis.stop();
      setTimeout(() => closeBtn.focus(), 50);
    };
    const close = () => {
      if (screen.hidden) return;
      screen.classList.remove('is-open');
      root.classList.remove('is-screening');
      setTimeout(() => { frame.replaceChildren(); screen.hidden = true; }, reduce ? 0 : 700);
      if (lenis) lenis.start();
      if (opener) opener.focus({ preventScroll: true });
    };
    $$('[data-play]').forEach(b => b.addEventListener('click', () => open(b)));
    closeBtn.addEventListener('click', close);
    screen.addEventListener('click', (e) => { if (e.target === screen) close(); });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  /* ------------------------------------------------------------ copy email */
  $$('[data-copy]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const label = btn.querySelector('span') || btn;
      const was = label.textContent;
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        label.textContent = 'Copied';
      } catch (e) {
        label.textContent = 'Copy failed';
      }
      setTimeout(() => { label.textContent = was; }, 1600);
    });
  });

  /* ---------------------------------------------- colour tones (home) */
  /* sections with data-tone repaint the whole page while they cross the middle
     of the screen; the colours themselves transition in CSS (@property) */
  const toned = $$('[data-tone]');
  if (toned.length > 1 && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => { if (en.isIntersecting) root.dataset.tone = en.target.dataset.tone; });
    }, { rootMargin: '-50% 0px -50% 0px' });
    toned.forEach(el => io.observe(el));
  }

  /* page change: name the big title of the page being left, if it is on screen,
     so the view transition fades it out on its own (see vt-title in main.css) */
  addEventListener('pageswap', (e) => {
    if (!e.viewTransition) return;
    const t = d.querySelector('main h1');
    if (!t) return;
    const r = t.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight) t.style.viewTransitionName = 'vt-title';
  });
  /* back/forward cache: the page comes back with the name still set */
  const unname = () => { const t = d.querySelector('main h1'); if (t) t.style.viewTransitionName = ''; };
  addEventListener('pagereveal', unname);
  addEventListener('pageshow', (e) => { if (e.persisted) unname(); });

  /* hooks for the page heroes */
  window.tz = { scrollTo: scrollToEl, lenis, reduce, fine };

  root.classList.add('is-loaded');
})();
