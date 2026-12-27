(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const INK = '#f6ecf5', DIM = '#a893ad', KEY = '#ff8fb1', TYPE = '#7fe0c3', NUM = '#ffd166', HOT = '#ff7847';

  // Real output: clang --target=riscv32 -march=rv32im -O2, IR attributes trimmed
  const STAGES = [
    { name: 'Source', note: 'A multiply-accumulate in C, the operation at the heart of every neural network accelerator.',
      code: 'int mac(int a, int b, int acc) {\n  return acc + a * b;\n}' },
    { name: 'Tokens', note: 'The lexer splits the text into words the parser can read.',
      code: 'int · mac · ( · int · a · , · int · b · ,\nint · acc · ) · { · return · acc · +\na · * · b · ; · }' },
    { name: 'LLVM IR', note: 'The compiler\'s own language, the same for every target.',
      code: 'define i32 @mac(i32 %a, i32 %b, i32 %acc) {\n  %mul = mul nsw i32 %b, %a\n  %add = add nsw i32 %acc, %mul\n  ret i32 %add\n}' },
    { name: 'RISC-V', note: 'Three instructions. The arguments arrive in a0, a1 and a2.',
      code: 'mac:\n  mul  a0, a1, a0\n  add  a0, a2, a0\n  ret' },
    { name: 'Machine code', note: 'What the processor fetches: three 32-bit words.',
      code: '02a58533\n00a60533\n00008067' },
  ];
  const HEX = '02a5853300a6053300008067';

  // Split a line into [text, colour] pieces
  function colour(line, stage) {
    if (stage === 4) return [[line, NUM]];
    return (line.match(/[%@]?[A-Za-z_]\w*|\d+|\s+|./g) || []).map((w) => [w,
      /^(return|define|ret|mul|add|nsw)$/.test(w) ? KEY : /^(int|i32|a[0-2])$/.test(w) ? TYPE
        : /^\d/.test(w) ? NUM : /^[^\w%@\s]$/.test(w) ? DIM : INK]);
  }

  /* ---------- The name, and the compile animation that builds it ---------- */
  const canvas = $('name'), ctx = canvas.getContext('2d');
  let W, H, small, glyphs = [], raf = 0, state = 'open';
  const pointer = { x: -999, y: -999 };

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight; small = W < 700;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  }

  // Place a stage's code in the middle of the screen
  function layoutStage(k) {
    const lines = STAGES[k].code.split('\n'), cols = Math.max(...lines.map((l) => l.length));
    const px = Math.min(k === 4 ? 84 : 38, (W - 32) / cols / 0.6), cw = px * 0.6, lh = px * 1.6;
    const cells = [];
    lines.forEach((line, r) => {
      let c = 0;
      for (const [text, col] of colour(line, k)) for (const ch of text) {
        if (ch !== ' ') cells.push({ ch, col, px, x: W / 2 + (c - cols / 2 + 0.5) * cw, y: innerHeight / 2 + (r - (lines.length - 1) / 2) * lh });
        c++;
      }
    });
    return cells;
  }

  // Fill the letters of the name with the program's own machine code
  function layoutName() {
    const lines = small ? ['Hindraj', 'Mali'] : ['Hindraj Mali'];
    const px = small ? 7 : Math.max(6.5, Math.min(11, W / 190)), cw = px * 0.62, lh = px * 0.86;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const o = off.getContext('2d', { willReadFrequently: true });
    const box = $('home').getBoundingClientRect();
    // Fit the name into the space above the text, whatever the screen
    const free = document.querySelector('.intro').getBoundingClientRect().top - box.top;
    const big = Math.min(Math.min(box.width - (small ? 24 : 64), small ? 700 : 1200) / lines[0].length / 0.6, (free - 28) / ((lines.length - 1) * 1.08 + 0.85));
    o.font = `800 ${big}px "JetBrains Mono", monospace`; o.textAlign = 'center'; o.textBaseline = 'middle';
    lines.forEach((l, i) => o.fillText(l, box.left + box.width / 2, box.top + Math.min(box.height * 0.38, free / 2) + (i - (lines.length - 1) / 2) * big * 1.08));
    const data = o.getImageData(0, 0, W, H).data, cells = [];
    for (let y = lh / 2; y < H; y += lh) for (let x = cw / 2; x < W; x += cw) {
      if (data[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 110) {
        const n = cells.length, r = Math.abs(Math.sin(n * 91.7) * 1000) % 1;
        cells.push({ ch: HEX[n % HEX.length], x, y, px, col: r > 0.93 ? HOT : r > 0.86 ? NUM : INK });
      }
    }
    return cells;
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const mix = (a, b, t) => a + (b - a) * t;

  // Each new glyph starts from a matching old one; old ones without a match fade
  function morph(from, to) {
    const pools = {};
    from.forEach((g) => (pools[g.ch] ||= []).push(g));
    const used = new Set(), out = [];
    to.forEach((g, i) => {
      const pool = pools[g.ch], many = to.length > from.length * 4;
      const src = pool?.length ? (many ? pool[i % pool.length] : pool.shift()) : null;
      if (src) used.add(src);
      const a = src || from[Math.floor(Math.random() * from.length)] || g;
      out.push({ ...g, a, fade: src ? 0 : 1, delay: Math.random() * 0.35 });
    });
    from.forEach((g) => { if (!used.has(g)) out.push({ ...g, a: g, y: g.y + 40, fade: -1, delay: Math.random() * 0.2 }); });
    return out;
  }

  function drawMorph(list, t) {
    ctx.clearRect(0, 0, W, H);
    for (const g of list) {
      const k = ease(Math.max(0, Math.min(1, (t - g.delay) / 0.65)));
      ctx.globalAlpha = g.fade === 1 ? k : g.fade === -1 ? 1 - k : 1;
      ctx.font = `${g.px < 13 && k > 0.5 ? 800 : 500} ${mix(g.a.px, g.px, k).toFixed(1)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = k > 0.5 ? g.col : g.a.col;
      ctx.fillText(g.ch, mix(g.a.x, g.x, k), mix(g.a.y, g.y, k));
    }
    ctx.globalAlpha = 1;
  }

  // Settled name: glyphs step aside for the pointer, then the loop sleeps
  function rest() {
    raf = 0;
    if ($('home').hidden || document.body.classList.contains('bare')) return ctx.clearRect(0, 0, W, H);
    let moving = false;
    ctx.clearRect(0, 0, W, H);
    ctx.font = `800 ${glyphs[0]?.px}px "JetBrains Mono", monospace`;
    for (const g of glyphs) {
      const dx = g.x - pointer.x, dy = g.y - pointer.y, d = Math.hypot(dx, dy) || 1;
      const push = d < 70 ? ((70 - d) / 70) * 28 : 0;
      g.ox = mix(g.ox || 0, (dx / d) * push, 0.16); g.oy = mix(g.oy || 0, (dy / d) * push, 0.16);
      if (push || Math.abs(g.ox) + Math.abs(g.oy) > 0.1) moving = true;
      ctx.fillStyle = push ? HOT : g.col;
      ctx.fillText(g.ch, g.x + g.ox, g.y + g.oy);
    }
    if (moving) raf = requestAnimationFrame(rest);
  }
  const wake = () => { if (!raf && state === 'open') raf = requestAnimationFrame(rest); };

  /* ---------- The chip: a camera over the real layout, in microns ---------- */
  const DIE = { w: 246.21, h: 256.93, px: 2000 / 246.21 };
  const pane = $('view'), die = document.querySelector('.die');
  const cam = { x: 123, y: 128, k: 5 };
  const fit = () => Math.min(pane.clientWidth / DIE.w, pane.clientHeight / DIE.h) * 0.94;
  const cover = () => Math.max(pane.clientWidth / DIE.w, pane.clientHeight / DIE.h);

  let gliding = 0;
  function place() {
    cam.k = Math.max(fit() * 0.6, Math.min(40, cam.k));
    cam.x = Math.max(0, Math.min(DIE.w, cam.x)); cam.y = Math.max(0, Math.min(DIE.h, cam.y));
    die.style.transform = `translate(${pane.clientWidth / 2 - cam.x * cam.k}px, ${pane.clientHeight / 2 - (DIE.h - cam.y) * cam.k}px) scale(${cam.k / DIE.px})`;
    const um = [1, 2, 5, 10, 20, 50, 100].find((n) => n * cam.k > 60) || 100;
    $('scale').firstElementChild.style.width = `${um * cam.k}px`;
    $('scale').lastElementChild.textContent = `${um} um`;
  }
  // Ease the camera to a spot
  function glideTo(x, y, k) {
    cancelAnimationFrame(gliding);
    if (calm.matches || state !== 'open') { Object.assign(cam, { x, y, k }); return place(); }
    const from = { ...cam }, t0 = performance.now();
    gliding = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - t0) / 1000), e = 1 - Math.pow(1 - t, 3);
      cam.x = mix(from.x, x, e); cam.y = mix(from.y, y, e); cam.k = from.k * Math.pow(k / from.k, e);
      place();
      if (t < 1) gliding = requestAnimationFrame(step);
    });
  }
  // Every section sits on the same view of the chip
  function aim() { glideTo(DIE.w / 2, DIE.h / 2, cover() * 1.15); }
  function fitChip() {
    const w = pane.clientWidth, h = pane.clientHeight;
    // On its own, the chip slides into the free space so the note never covers it
    const wide = w > h, bare = document.body.classList.contains('bare');
    const k = !bare ? fit() : Math.min(fit(), wide ? (w - 300) / DIE.w : (h - $('chipNote').offsetHeight - 40) / DIE.h);
    glideTo(DIE.w / 2 - (bare && wide ? (w - DIE.w * k) / 2 / k - 12 / k : 0), DIE.h / 2 - (bare && !wide ? (h - DIE.h * k) / 2 / k - 10 / k : 0), k);
  }

  function toMicrons(e) {
    const b = pane.getBoundingClientRect();
    return [cam.x + (e.clientX - b.left - b.width / 2) / cam.k, cam.y - (e.clientY - b.top - b.height / 2) / cam.k];
  }
  // Zoom while keeping the point under the pointer still
  function zoom(by, e, glide) {
    const k = Math.max(fit() * 0.6, Math.min(40, cam.k * by));
    if (glide) return glideTo(cam.x, cam.y, k);
    cancelAnimationFrame(gliding);
    const before = e && toMicrons(e);
    cam.k = k;
    if (e) { const after = toMicrons(e); cam.x += before[0] - after[0]; cam.y += before[1] - after[1]; }
    place();
  }

  const touches = new Map(); let spread = 0;
  const onChip = (e) => !e.target.closest('.win, a, button, #chipNote');
  pane.addEventListener('pointerdown', (e) => {
    if (e.button || !onChip(e)) return;
    cancelAnimationFrame(gliding); touches.set(e.pointerId, e); spread = 0; pane.setPointerCapture(e.pointerId); pane.classList.add('drag');
  });
  pane.addEventListener('pointermove', (e) => {
    const old = touches.get(e.pointerId);
    if (!old) return;
    touches.set(e.pointerId, e);
    if (touches.size === 2) {
      const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (spread) zoom(d / spread, { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 });
      spread = d; return;
    }
    cam.x -= (e.clientX - old.clientX) / cam.k; cam.y += (e.clientY - old.clientY) / cam.k; place();
  });
  const drop = (e) => { touches.delete(e.pointerId); spread = 0; if (!touches.size) pane.classList.remove('drag'); };
  pane.addEventListener('pointerup', drop); pane.addEventListener('pointercancel', drop);
  pane.addEventListener('wheel', (e) => {
    if (!onChip(e)) return;
    e.preventDefault(); zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), e);
  }, { passive: false });

  const boxes = [...document.querySelectorAll('[data-layer]')];
  function setLayer(box, on) {
    box.checked = on;
    document.querySelector(`[data-img=${box.dataset.layer}]`).classList.toggle('off', !on);
  }
  boxes.forEach((b) => { b.onchange = () => setLayer(b, b.checked); });
  $('layersBtn').onclick = () => document.body.classList.toggle('show-layers');

  /* ---------- Views: one screen at a time, chosen by the address ---------- */
  const VIEWS = ['home', 'overview', 'projects', 'blog', 'connect'];
  let listTop = 0;
  function show() {
    const [name, sub] = location.hash.slice(1).split('/');
    const view = VIEWS.includes(name) ? name : 'home';
    for (const v of VIEWS) $(v).hidden = v !== view;
    // Projects: a page of blocks, or the one that was opened
    const list = $('projects').querySelector('.body');
    if (!$('pick').hidden && document.body.dataset.view === 'projects') listTop = list.scrollTop;
    let opened = false;
    for (const a of document.querySelectorAll('#pick a')) {
      const on = view === 'projects' && a.hash === `#projects/${sub}`;
      $(`p-${a.hash.split('/')[1]}`).hidden = !on;
      opened ||= on;
    }
    $('pick').hidden = opened; $('all').hidden = !opened;
    document.querySelectorAll('#tabs a, #tree a').forEach((a) => {
      const on = a.hash === `#${view}`;
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.body.dataset.view = view;
    setBare(false);
    $(view).querySelector('.body')?.scrollTo(0, view === 'projects' && !opened ? listTop : 0);
    aim();
    if (view === 'home') { size(); if (state === 'open') { glyphs = layoutName(); wake(); } }
    else ctx.clearRect(0, 0, W, H);
  }
  function go(where) {
    if (location.hash !== `#${where}`) location.hash = where; else show();
  }
  addEventListener('hashchange', () => { if (state !== 'open') open(); show(); });

  /* ---------- Boot ---------- */
  const HOLD = 520, MOVE = 460, BUILD = 1300;
  let bootFrame = 0;

  const fonts = Promise.race([
    Promise.all([document.fonts.load('800 80px "JetBrains Mono"'), document.fonts.load('500 16px "JetBrains Mono"')]).catch(() => {}),
    new Promise((r) => setTimeout(r, 1500)),
  ]);

  function open() {
    cancelAnimationFrame(bootFrame);
    state = 'open';
    root.classList.remove('booting', 'running');
    $('site').inert = false;
    if ($('home').hidden) return;
    glyphs = layoutName();
    wake();
    aim();
  }

  function waitToRun() {
    history.replaceState(null, '', location.pathname + location.search);
    show();
    state = 'waiting';
    cancelAnimationFrame(raf); raf = 0;
    ctx.clearRect(0, 0, W, H);
    root.classList.add('booting'); root.classList.remove('running');
    $('site').inert = true;
    $('run').focus({ preventScroll: true });
  }

  async function run() {
    if (state !== 'waiting') return;
    state = 'running';
    await fonts;
    if (state !== 'running') return;
    if (calm.matches) return open();
    root.classList.add('running');
    size();
    const steps = STAGES.map((_, k) => layoutStage(k)).concat([layoutName()]);
    const prompt = steps[0].map((g) => ({ ...g, x: W / 2 + (Math.random() - 0.5) * Math.min(W, 460), y: innerHeight / 2 }));
    let k = 0, list = morph(prompt, steps[0]), t0 = performance.now();
    $('stage').textContent = STAGES[0].name;
    bootFrame = requestAnimationFrame(function frame(now) {
      const last = k === steps.length - 1, dur = last ? BUILD : MOVE, e = Math.max(0, now - t0);
      drawMorph(list, Math.min(1, e / dur));
      if (e >= dur && last) return open();
      if (e >= dur + HOLD) {
        k++; list = morph(steps[k - 1], steps[k]); t0 = now;
        $('stage').textContent = STAGES[k]?.name || '';
      }
      bootFrame = requestAnimationFrame(frame);
    });
  }

  $('boot').addEventListener('click', () => (state === 'waiting' ? run() : open()));
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || state === 'open') return;
    if (state === 'running') { e.preventDefault(); open(); }
    else if (['Enter', ' ', 'Tab'].includes(e.key)) { e.preventDefault(); run(); }
  });

  /* ---------- Compiler stages you can step through ---------- */
  function showStage(k, focus) {
    [...$('stageTabs').children].forEach((b, i) => {
      b.setAttribute('aria-selected', String(i === k)); b.tabIndex = i === k ? 0 : -1;
      if (i === k && focus) b.focus();
    });
    $('stageCode').replaceChildren(...STAGES[k].code.split('\n').flatMap((line) => [
      ...colour(line, k).map(([text, col]) => { const s = document.createElement('span'); s.textContent = text; s.style.color = col; return s; }), '\n']));
    $('stageNote').textContent = STAGES[k].note;
  }
  STAGES.forEach((s, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.role = 'tab'; b.textContent = s.name; b.onclick = () => showStage(k);
    b.setAttribute('aria-controls', 'stageCode');
    $('stageTabs').append(b);
  });
  $('stageTabs').onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) showStage(([...$('stageTabs').children].indexOf(document.activeElement) + step + STAGES.length) % STAGES.length, true);
  };
  showStage(0);

  /* ---------- Menus and buttons ---------- */
  const ACTIONS = {
    overview: () => go('overview'), projects: () => go('projects'), blog: () => go('blog'), connect: () => go('connect'),
    layout: () => { setBare(true); fitChip(); },
    'zoom in': () => zoom(1.5, null, true), 'zoom out': () => zoom(1 / 1.5, null, true), 'zoom fit': fitChip,
    run: () => waitToRun(),
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b) ACTIONS[b.dataset.cmd](); });

  // Hide the open window so only the chip is left on the canvas
  function setBare(on) {
    if (on === document.body.classList.contains('bare')) return;
    document.body.classList.toggle('bare', on);
    if (!on && !$('home').hidden) wake(); else ctx.clearRect(0, 0, W, H);
  }
  $('back').onclick = () => show();

  // Menus
  const menus = [...document.querySelectorAll('.menu')];
  const openMenu = (which) => menus.forEach((m) => {
    m.lastElementChild.hidden = m !== which; m.firstElementChild.setAttribute('aria-expanded', String(m === which));
  });
  menus.forEach((m) => {
    m.firstElementChild.onclick = (e) => { e.stopPropagation(); openMenu(m.lastElementChild.hidden ? m : null); };
    m.onpointerenter = () => { if (menus.some((x) => !x.lastElementChild.hidden)) openMenu(m); };
  });
  document.addEventListener('click', () => openMenu(null));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { openMenu(null); document.body.classList.remove('show-layers'); }
    if (state !== 'open' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input')) return;
    if (e.key === '+' || e.key === '=') zoom(1.5, null, true);
    else if (e.key === '-') zoom(1 / 1.5, null, true);
    else if (e.key === 'f') fitChip();
  });

  /* ---------- Page ---------- */
  pane.addEventListener('pointermove', (e) => {
    if (calm.matches || $('home').hidden) return;
    pointer.x = e.clientX; pointer.y = e.clientY; wake();
  });
  pane.addEventListener('pointerleave', () => { pointer.x = pointer.y = -999; wake(); });
  let seenW = innerWidth, seenH = innerHeight;
  addEventListener('resize', () => {
    if (innerWidth === seenW && innerHeight === seenH) return;
    seenW = innerWidth; seenH = innerHeight;
    if (state === 'running') open(); else show();
  });

  show();
  if (root.classList.contains('booting')) waitToRun();
  else fonts.then(open);
})();
