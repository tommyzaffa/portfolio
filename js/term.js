/* =========================================================================
   tommyzaffa.com · term.js
   Software hero: a small working terminal. It types a few commands on its
   own, then it is yours: help, ls, open, cd, cat, img2txt, history, Tab.
   ========================================================================= */
(() => {
  const term = document.querySelector('[data-term]');
  if (!term) return;
  const $ = (s) => term.querySelector(s);
  const out = $('[data-term-out]'), input = $('[data-term-in]'), body = $('[data-term-body]');
  const ghost = $('[data-term-ghost]'), size = $('[data-term-size]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PS = '<span class="term__ps">thomas@lugano <b>~/software</b> %</span>';
  const PAGES = ['games', 'film', 'music', 'experience', 'education', 'contact'];
  const projects = [...document.querySelectorAll('[data-tree] li a')].map((a) => ({
    name: a.textContent.trim().replace(/\/$/, ''),
    id: a.getAttribute('href').slice(1),
    color: a.style.getPropertyValue('--a') || '#cfe0ff',
  }));

  const print = (html, cls) => {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    d.innerHTML = html;
    out.appendChild(d);
    body.scrollTop = body.scrollHeight;
    return d;
  };
  const echo = (cmd) => print(`${PS} <span class="o-hi">${esc(cmd)}</span>`);
  const syncGhost = () => { ghost.textContent = input.value; };

  /* ---------------------------------------------------------- ASCII portrait */
  let asciiCache = null;
  const asciiPortrait = async () => {
    if (asciiCache) return asciiCache;
    const img = new Image();
    img.src = '/images/photos/portrait.webp';
    await img.decode();
    const sx = img.width * 0.14, sy = img.height * 0.06, sw = img.width * 0.72, sh = img.height * 0.94;
    const cols = 64, rows = Math.round(cols * (sh / sw) / 1.75);
    const c = document.createElement('canvas');
    c.width = cols; c.height = rows;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
    const px = g.getImageData(0, 0, cols, rows).data;
    /* the background is a flat wall: flood-fill it from the edges so the face,
       which has almost the same colour, stays */
    let br = 0, bg = 0, bb = 0, n = 0;
    for (let y = 0; y < 3; y++) for (const x of [0, 1, 2, cols - 3, cols - 2, cols - 1]) {
      const i = (y * cols + x) * 4; br += px[i]; bg += px[i + 1]; bb += px[i + 2]; n++;
    }
    br /= n; bg /= n; bb /= n;
    const wall = new Uint8Array(cols * rows);
    const stack = [];
    for (let x = 0; x < cols; x++) stack.push(x, x + (rows - 1) * cols);
    for (let y = 0; y < rows; y++) stack.push(y * cols, y * cols + cols - 1);
    while (stack.length) {
      const i = stack.pop();
      if (wall[i]) continue;
      if (Math.hypot(px[i * 4] - br, px[i * 4 + 1] - bg, px[i * 4 + 2] - bb) > 35) continue;
      wall[i] = 1;
      const x = i % cols, y = (i / cols) | 0;
      if (x > 0) stack.push(i - 1);
      if (x < cols - 1) stack.push(i + 1);
      if (y > 0) stack.push(i - cols);
      if (y < rows - 1) stack.push(i + cols);
    }
    const lum = [];
    let lo = 255, hi = 0;
    for (let i = 0; i < cols * rows; i++) {
      const l = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      lum.push(l);
      if (!wall[i]) { lo = Math.min(lo, l); hi = Math.max(hi, l); }
    }
    const ramp = " .,:;i1tfLCG08@";
    let txt = '';
    for (let y = 0; y < rows; y++) {
      let line = '';
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (wall[i]) { line += ' '; continue; }
        const t = Math.pow((lum[i] - lo) / Math.max(1, hi - lo), 0.8);
        line += ramp[Math.min(ramp.length - 1, 1 + Math.floor(t * (ramp.length - 1)))];
      }
      line = line.replace(/\s+$/, '');
      if (line || txt) txt += line + '\n';
    }
    asciiCache = txt.replace(/\n+$/, '');
    return asciiCache;
  };

  /* --------------------------------------------------------------- commands */
  const history = [];
  const CODE = `<span class="o-pur">export const</span> <span class="o-hi">thomas</span> = {
  based: <span class="o-ok">"Lugano, CH"</span>,
  roles: [<span class="o-ok">"Web developer, Digitam"</span>, <span class="o-ok">"CTO, PoPaCi"</span>, <span class="o-ok">"CTO, Merge Film Festival"</span>],
  studying: <span class="o-ok">"BSc Informatics, USI"</span>,
  stack: [<span class="o-ok">"TypeScript"</span>, <span class="o-ok">"Next.js"</span>, <span class="o-ok">"Supabase"</span>, <span class="o-ok">"Stripe"</span>],
  alsoMakes: <span class="o-ok">"short films"</span>,
};`;
  const go = (path) => { print(`<span class="o-dim">→ ${esc(path)}</span>`); setTimeout(() => { location.href = path; }, 450); };
  const openProject = (q) => {
    const p = projects.find((x) => x.name === q) || projects.find((x) => x.name.startsWith(q));
    if (!p) return false;
    const el = document.getElementById(p.id);
    print(`<span class="o-dim">→ scrolling to</span> <span style="color:${esc(p.color)}">${esc(p.name)}</span>`);
    if (el) setTimeout(() => (window.tz ? window.tz.scrollTo(el) : el.scrollIntoView({ behavior: 'smooth' })), 250);
    return true;
  };

  const cmds = {
    help: () => print([
      ['ls', 'list the projects on this page'],
      ['open <name>', 'jump to a project (Tab completes)'],
      ['cd <page>', 'games, film, music, experience, education, contact'],
      ['cat software.ts', 'me, as an object'],
      ['cat README.md', 'what is on this page'],
      ['img2txt', 'a portrait, in text'],
      ['whoami · date · pwd', 'the usual'],
      ['github · mail', 'links'],
      ['clear · history', 'tidy up'],
    ].map(([a, b]) => `<span>${esc(a)}</span><span class="o-dim">${esc(b)}</span>`).join(''), 'o-help'),
    ls: () => print(projects.map((p) => `<a href="#${p.id}" style="color:${esc(p.color)}">${esc(p.name)}${p.name === 'more' ? '/' : ''}</a>`).join(''), 'o-ls'),
    open: (a) => {
      if (!a) return print('<span class="o-err">open: which one? try</span> ls');
      if (PAGES.includes(a.replace(/\W/g, ''))) return cmds.cd(a);
      if (!openProject(a.replace(/\/$/, ''))) print(`<span class="o-err">open: no such project:</span> ${esc(a)}`);
    },
    cd: (a) => {
      const t = (a || '~').replace(/^~?\/?/, '').replace(/\/$/, '');
      if (!t || t === '..') return go('/');
      if (PAGES.includes(t)) return go(`/${t}/`);
      if (t === 'software') return print('<span class="o-dim">you are here</span>');
      if (!openProject(t)) print(`<span class="o-err">cd: no such file or directory:</span> ${esc(a)}`);
    },
    cat: (a) => {
      if (a === 'software.ts') return print(CODE);
      if (a === 'README.md' || a === 'readme') return print('<span class="o-acc"># software</span>\nClient websites, tools for the companies I work with,\nand my first app. Scroll down, or type <span class="o-acc">ls</span>.');
      if (a && /portrait/.test(a)) return print('<span class="o-dim">binary file. try</span> img2txt');
      print(`<span class="o-err">cat: ${esc(a || '')}: No such file or directory</span>`);
    },
    img2txt: async () => {
      const line = print('<span class="o-dim">reading portrait.jpg …</span>');
      try { const t = await asciiPortrait(); line.className = 'o-ascii'; line.textContent = t; }
      catch (e) { line.innerHTML = '<span class="o-err">img2txt: could not read the image</span>'; }
      body.scrollTop = body.scrollHeight;
    },
    whoami: () => print('Thomas Zaffalon. Developer and filmmaker in Lugano.'),
    pwd: () => print('/Users/thomas/software'),
    date: () => print(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', dateStyle: 'full', timeStyle: 'medium' }).format(new Date()) + ' <span class="o-dim">(Lugano)</span>'),
    echo: (a) => print(esc(a || '')),
    github: () => print('<a href="https://github.com/tommyzaffa" target="_blank" rel="noopener">github.com/tommyzaffa</a>'),
    mail: () => print('<a href="mailto:thomas@tommyzaffa.com">thomas@tommyzaffa.com</a>'),
    clear: () => { out.replaceChildren(); },
    history: () => print(history.map((h, i) => `<span class="o-dim">${String(i + 1).padStart(3)}</span>  ${esc(h)}`).join('\n') || '<span class="o-dim">empty</span>'),
    sudo: () => print('<span class="o-err">thomas is not in the sudoers file. This incident will be reported.</span>'),
    rm: () => print('<span class="o-y">Nice try.</span>'),
    exit: () => print('<span class="o-dim">There is no exit. Scroll down.</span>'),
    vim: () => print('<span class="o-dim">Not today. Try</span> cat software.ts'),
  };
  const alias = { ll: 'ls', dir: 'ls', email: 'mail', contact: 'cd contact', games: 'cd games', film: 'cd film', music: 'cd music', experience: 'cd experience', education: 'cd education', nano: 'vim', emacs: 'vim', code: 'cat software.ts', portrait: 'img2txt', man: 'help', '?': 'help', home: 'cd ~', logout: 'exit' };

  const run = async (raw) => {
    const line = raw.trim();
    echo(raw);
    if (!line) return;
    history.push(line);
    let [name, ...rest] = line.split(/\s+/);
    if (alias[name]) { [name, ...rest] = (alias[name] + ' ' + rest.join(' ')).trim().split(/\s+/); }
    const fn = cmds[name];
    if (!fn) return print(`<span class="o-err">zsh: command not found:</span> ${esc(name)}`);
    await fn(rest.join(' '));
  };

  /* ------------------------------------------------------------------ input */
  let hIdx = -1, autoDone = false;
  const words = () => [...Object.keys(cmds), ...Object.keys(alias)];
  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = input.value; input.value = ''; syncGhost(); hIdx = -1;
      await run(v);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!history.length) return;
      e.preventDefault();
      hIdx = e.key === 'ArrowUp' ? (hIdx < 0 ? history.length - 1 : Math.max(0, hIdx - 1)) : (hIdx < 0 ? -1 : hIdx + 1);
      if (hIdx >= history.length) hIdx = -1;
      input.value = hIdx < 0 ? '' : history[hIdx]; syncGhost();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const v = input.value, parts = v.split(/\s+/);
      const last = parts[parts.length - 1];
      const pool = parts.length === 1 ? words() : (parts[0] === 'cd' ? [...PAGES, ...projects.map((p) => p.name)] : parts[0] === 'cat' ? ['software.ts', 'README.md'] : projects.map((p) => p.name));
      const hits = pool.filter((w) => w.startsWith(last));
      if (hits.length === 1) { parts[parts.length - 1] = hits[0]; input.value = parts.join(' ') + ' '; syncGhost(); }
      else if (hits.length > 1) { echo(v); print(hits.join('  '), 'o-dim'); }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault(); cmds.clear();
    }
  });
  input.addEventListener('input', syncGhost);
  input.addEventListener('focus', () => {
    term.style.setProperty('--blk', 0);
    if (!autoDone) { stopAuto(); input.value = ''; syncGhost(); }
  });
  input.addEventListener('blur', () => term.style.setProperty('--blk', 1));
  body.addEventListener('click', (e) => {
    if (e.target.closest('a') || String(getSelection())) return;
    input.focus({ preventScroll: true });
  });
  out.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    openProject(a.getAttribute('href').slice(1) === 'more' ? 'more' : projects.find((p) => '#' + p.id === a.getAttribute('href'))?.name || '');
  });
  term.querySelectorAll('.term__tabs b').forEach((b) => b.addEventListener('click', () => {
    const f = b.textContent.trim();
    stopAuto();
    if (f === 'zsh') return input.focus({ preventScroll: true });
    run('cat ' + f);
  }));
  term.style.setProperty('--blk', 1);

  /* ------------------------------------------------------------- autoplay */
  const script = ['whoami', 'ls', 'img2txt portrait.jpg'];
  let stopped = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const stopAuto = () => { stopped = true; };
  const type = async (cmd) => {
    for (const ch of cmd) {
      if (stopped) return false;
      input.value += ch; syncGhost();
      await wait(reduce ? 0 : 45 + Math.random() * 70);
    }
    await wait(reduce ? 0 : 260);
    return !stopped;
  };
  /* printed before the window shows, so the prompt never jumps down a line */
  const lastLogin = () => print('<span class="o-dim">Last login: ' + new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date()) + ' on ttys001</span>');
  const autoplay = async () => {
    for (const c of script) {
      if (reduce) { await run(c); continue; }
      await wait(500);
      if (!(await type(c))) break;
      input.value = ''; syncGhost();
      await run(c);
    }
    if (!stopped) { input.value = ''; syncGhost(); }
    autoDone = true;
    print('<span class="o-dim"># type</span> <span class="o-acc">help</span><span class="o-dim">, or scroll down for the projects</span>');
  };

  /* ------------------------------------------------------- size + tilt + go */
  const measure = () => {
    const ch = parseFloat(getComputedStyle(body).fontSize) * 0.6;
    size.textContent = `${Math.max(20, Math.floor((body.clientWidth - 40) / ch))}×${Math.floor(body.clientHeight / (ch / 0.6 * 1.62))}`;
  };
  new ResizeObserver(measure).observe(body);

  const host = term.closest('.tx') || term.parentElement;
  if (fine && !reduce) {
    host.addEventListener('pointermove', (e) => {
      const r = host.getBoundingClientRect();
      term.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 7).toFixed(2) + 'deg');
      term.style.setProperty('--rx', (-((e.clientY - r.top) / r.height - 0.5) * 5).toFixed(2) + 'deg');
    });
    host.addEventListener('pointerleave', () => { term.style.setProperty('--rx', '0deg'); term.style.setProperty('--ry', '0deg'); });
  }

  let begun = false;
  new IntersectionObserver(([en]) => {
    if (!en.isIntersecting || begun) return;
    begun = true;
    lastLogin();
    term.classList.add('is-on');
    setTimeout(() => term.classList.add('is-settled'), 1700);
    setTimeout(autoplay, reduce ? 0 : 900);
  }, { threshold: 0.2 }).observe(term);
})();
