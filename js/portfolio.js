const menu = document.querySelector('.menu');
menu.hidden = false;
const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
menu.onclick = () => menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
document.querySelector('nav').onclick = closeMenu;
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const pen = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.replace('pending', 'drawn');
    pen.unobserve(entry.target);
  }
}, { threshold: 0.28 });

function setupThoughts(note) {
  const popover = document.querySelector('.thought-popover');
  const thoughts = [...document.querySelectorAll('.thought')];
  if (!thoughts.length) return;

  const titleEl = popover?.querySelector('.tp-title');
  const bodyEl = popover?.querySelector('.tp-body');
  const linkEl = popover?.querySelector('.tp-link');
  const closeBtn = popover?.querySelector('.tp-close');

  const closePopover = () => {
    if (popover) popover.hidden = true;
    thoughts.forEach(t => t.classList.remove('active'));
  };

  if (closeBtn) closeBtn.onclick = closePopover;
  if (linkEl) linkEl.onclick = closePopover;

  for (const btn of thoughts) {
    btn.onclick = e => {
      e.stopPropagation();
      if (btn.dataset.dialog) {
        closePopover();
        note?.showModal();
        return;
      }
      if (btn.dataset.navigate) {
        if (/nerd\.html/i.test(btn.dataset.navigate)) {
          transitionToNerd(btn.dataset.navigate);
        } else {
          location.href = btn.dataset.navigate;
        }
        return;
      }
      if (!popover) return;
      const wasActive = btn.classList.contains('active');
      closePopover();
      if (wasActive) return;
      btn.classList.add('active');
      titleEl.textContent = btn.dataset.title || '';
      bodyEl.textContent = btn.dataset.body || '';
      linkEl.textContent = btn.dataset.cta || 'Explore';
      linkEl.href = btn.dataset.href || '#research';
      popover.hidden = false;
    };
  }

  document.addEventListener('click', e => {
    if (popover && !popover.hidden && !popover.contains(e.target) && !e.target.closest('.thought')) {
      closePopover();
    }
  });
}

function launchPaperPlane(btn) {
  if (reducedMotion() || btn.classList.contains('launched')) return;
  const rect = btn.getBoundingClientRect();
  btn.classList.add('launched');

  const flyer = document.createElement('div');
  flyer.className = 'flying-plane';
  flyer.innerHTML = `<svg viewBox="88 4 128 90" fill="none" stroke="#1b1917" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.1">
    <path d="M92 37 211 7 158 89 145 61 124 74 128 51Z" fill="#fbf9f3"/>
    <path d="M124 74l15-18 72-49-83 44m11 5 6 5m-17 4 8-11 58-37M153 67l5 15m-1-11 3 7M92 41l27 10"/>
  </svg>`;
  document.body.appendChild(flyer);

  const startX = rect.left + rect.width * 0.35;
  const startY = rect.top + rect.height * 0.25;
  const duration = 1850;
  const start = performance.now();
  let lastDot = 0;

  function dropDot(x, y) {
    const dot = document.createElement('span');
    dot.className = 'plane-trail-dot';
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    document.body.appendChild(dot);
    requestAnimationFrame(() => {
      dot.style.opacity = '0';
      dot.style.transform = 'scale(0.3)';
    });
    setTimeout(() => dot.remove(), 1150);
  }

  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const x = startX - Math.sin(t * Math.PI * 1.15) * (window.innerWidth * 0.42) + t * 220;
    const y = startY - t * (window.innerHeight * 0.72) - Math.sin(t * Math.PI * 2) * 34;
    const dx = -Math.cos(t * Math.PI * 1.15) * Math.PI * 1.15 * (window.innerWidth * 0.42) + 220;
    const dy = -(window.innerHeight * 0.72) - Math.cos(t * Math.PI * 2) * Math.PI * 2 * 34;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 18;
    const scale = 1 - t * 0.28;
    flyer.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg) scale(${scale.toFixed(2)})`;
    flyer.style.opacity = t > 0.82 ? String(Math.max(0, (1 - t) / 0.18)) : '1';

    if (now - lastDot > 55 && t < 0.85) {
      lastDot = now;
      dropDot(x + 28, y + 32);
    }
    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      flyer.remove();
      setTimeout(() => btn.classList.remove('launched'), 350);
    }
  }
  requestAnimationFrame(frame);
}

function setupCtfFlag() {
  const btn = document.querySelector('.ctf-btn');
  const caption = document.querySelector('.ctf-caption');
  if (!btn || !caption) return;
  let captured = false;
  btn.onclick = () => {
    captured = !captured;
    caption.classList.toggle('captured', captured);
    caption.textContent = captured && caption.dataset.flag ? caption.dataset.flag : (caption.dataset.caption || caption.textContent);
  };
}

function setupLatestNotch() {
  const notch = document.querySelector('.latest-notch');
  const trigger = notch?.querySelector('.latest-trigger');
  const panel = notch?.querySelector('.latest-panel');
  if (!notch || !trigger || !panel) return;
  trigger.onclick = () => {
    const opening = panel.hidden;
    panel.hidden = !opening;
    notch.dataset.expanded = String(opening);
    trigger.setAttribute('aria-expanded', String(opening));
  };
}

function setupBackToTop() {
  const btn = document.querySelector('.to-top');
  const ring = btn?.querySelector('.ring-fill');
  if (!btn) return;
  btn.hidden = false;
  const circ = 2 * Math.PI * 20;
  const update = () => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(1, Math.max(0, scrollTop / maxScroll));
    btn.classList.toggle('show', scrollTop > 340);
    if (ring) ring.style.strokeDashoffset = String(circ * (1 - pct));
  };
  btn.onclick = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  update();
}

function setupExpandables() {
  for (const btn of document.querySelectorAll('.exp-toggle')) {
    const wrap = btn.closest('.expandable');
    const rest = wrap?.querySelector('.exp-rest');
    const label = btn.querySelector('.exp-label');
    if (!rest || !label) continue;
    btn.onclick = () => {
      const opening = rest.hidden;
      rest.hidden = !opening;
      btn.setAttribute('aria-expanded', String(opening));
      label.textContent = opening ? (btn.dataset.less || 'Show less') : (btn.dataset.more || 'Show more');
    };
  }
}

function init() {
  if (pen) {
    pen.disconnect();
    for (const item of document.querySelectorAll('.quote-wrap, .ctf-figure, .plane')) {
      item.classList.add('pending');
      pen.observe(item);
    }
  }
  const note = document.querySelector('dialog');
  for (const trigger of document.querySelectorAll('.readnote, .assume-trigger')) {
    trigger.hidden = false;
    trigger.onclick = () => note.showModal();
  }
  if (note) {
    note.onclick = e => {
      const r = note.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) note.close();
    };
  }
  const planeBtn = document.querySelector('.plane-btn');
  if (planeBtn) {
    planeBtn.onclick = () => launchPaperPlane(planeBtn);
  }
  setupThoughts(note);
  setupCtfFlag();
  setupLatestNotch();
  setupBackToTop();
  setupExpandables();
  setupModeTransitions();

  const target = document.getElementById(location.hash.slice(1));
  if (target?.matches('details')) target.open = true;
}

const MS_KEY = 'ms-transition';
const MS_GLYPHS = '01<>/\\{}[]#$%&*+=?ABCDEF0123456789';
const waitMs = ms => new Promise(r => setTimeout(r, ms));
const sshTarget = () => document.body.dataset.ssh || 'guest@localhost';

function scrambleViewport(duration) {
  const nodes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const p = n.parentElement;
      if (!p || p.closest('script,style,.ms-term')) return NodeFilter.FILTER_REJECT;
      const r = p.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.width > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  let chars = 0;
  while (walker.nextNode() && chars < 5500) {
    nodes.push({ n: walker.currentNode, t: walker.currentNode.nodeValue });
    chars += walker.currentNode.nodeValue.length;
  }
  const start = performance.now();
  return new Promise(done => {
    (function frame(now) {
      const p = Math.min(1, (now - start) / duration);
      for (const o of nodes) {
        let out = '';
        for (let i = 0; i < o.t.length; i++) {
          const c = o.t[i];
          const threshold = (i / Math.max(1, o.t.length)) * 0.6 + (((i * 7919) % 13) / 13) * 0.4;
          out += c === ' ' || p < threshold ? c : MS_GLYPHS[(Math.random() * MS_GLYPHS.length) | 0];
        }
        o.n.nodeValue = out;
      }
      if (p < 1) requestAnimationFrame(frame);
      else done();
    })(start);
  });
}

async function transitionToNerd(href) {
  const root = document.documentElement;
  if (root.classList.contains('ms-leaving')) return;
  root.classList.add('ms-leaving');

  const go = skipped => {
    try { sessionStorage.setItem(MS_KEY, JSON.stringify({ to: 'nerd', at: Date.now(), skipped: !!skipped })); } catch (e) {}
    location.href = href;
  };

  if (reducedMotion()) {
    const term = document.createElement('div');
    term.className = 'ms-term';
    term.innerHTML = '<pre>$ ssh ' + sshTarget() + ' --mode=nerd\n  <span class="ok">access granted</span></pre>';
    root.appendChild(term);
    await waitMs(220);
    go(true);
    return;
  }

  const skip = () => go(true);
  setTimeout(() => {
    addEventListener('pointerdown', skip, { once: true });
    addEventListener('keydown', skip, { once: true });
  }, 220);

  root.classList.add('ms-decrypt');
  const scan = document.createElement('div');
  scan.className = 'ms-scan';
  root.appendChild(scan);
  requestAnimationFrame(() => scan.classList.add('on'));

  await scrambleViewport(460);
  root.classList.add('ms-crt-off');
  await waitMs(360);

  const term = document.createElement('div');
  term.className = 'ms-term';
  const pre = document.createElement('pre');
  term.appendChild(pre);
  root.appendChild(term);

  const lines = [
    { text: '$ ssh ' + sshTarget() + ' --mode=nerd' },
    { text: '  checking trust assumptions .........', ok: 'ok', cls: 'dim' },
    { text: '  decrypting portfolio ...............', ok: 'ok', cls: 'dim' },
    { text: '  access granted' }
  ];
  for (const line of lines) {
    const span = document.createElement('span');
    if (line.cls) span.className = line.cls;
    pre.appendChild(span);
    for (let j = 1; j <= line.text.length; j += 3) {
      span.textContent = line.text.slice(0, j);
      await waitMs(8);
    }
    span.textContent = line.text;
    if (line.ok) {
      const okEl = document.createElement('span');
      okEl.className = 'ok';
      okEl.textContent = ' ' + line.ok;
      pre.appendChild(okEl);
      await waitMs(60);
    }
    pre.appendChild(document.createTextNode('\n'));
  }
  const caret = document.createElement('span');
  caret.className = 'caret';
  pre.appendChild(caret);

  await waitMs(220);
  go(false);
}

function setupModeTransitions() {
  // Smooth warm-paper arrival when returning from Nerd Mode
  try {
    const raw = sessionStorage.getItem(MS_KEY);
    if (raw) {
      sessionStorage.removeItem(MS_KEY);
      const t = JSON.parse(raw);
      if (t && t.to === 'academic' && Date.now() - t.at < 5000) {
        const veil = document.createElement('div');
        veil.className = 'ms-paper-arrive';
        document.documentElement.appendChild(veil);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => veil.classList.add('gone'));
        });
        setTimeout(() => veil.remove(), 420);
      }
    }
  } catch (e) {}

  // Wire all links to nerd.html for the CRT + SSH transition
  for (const link of document.querySelectorAll('a[href="nerd.html"], a[href="./nerd.html"]')) {
    if (link.dataset.msBound === '1') continue;
    link.dataset.msBound = '1';
    link.addEventListener('pointerenter', () => {
      if (!document.querySelector('link[rel="prefetch"][href="nerd.html"]')) {
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = 'nerd.html';
        document.head.appendChild(l);
      }
    }, { once: true, passive: true });
    link.addEventListener('click', ev => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return;
      ev.preventDefault();
      transitionToNerd(link.getAttribute('href'));
    });
  }

  addEventListener('pageshow', e => {
    if (e.persisted && document.documentElement.classList.contains('ms-leaving')) location.reload();
  });
}
init();

if (new URLSearchParams(location.search).has('preview')) {
  const renderer = import('./academic-render.js');
  async function update(data) {
    if (!data) return;
    const { renderMain } = await renderer;
    document.querySelector('main').innerHTML = renderMain(data);
    init();
  }
  window.addEventListener('message', event => {
    if (event.origin === location.origin && event.source === parent && event.data?.type === 'livePreviewUpdate') update(event.data.data);
  });
  update(JSON.parse(sessionStorage.getItem('portfolio-preview-data')));
}
