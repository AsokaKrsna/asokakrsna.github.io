// Nerd Mode → Academic switch. The two options are plain links (they work without JS); this script turns the
// navigation into a two-part transition that starts on this page and finishes on the arriving one.
//   Nerd → Academic : terminal logs out, paper sheet rises, the name is set   |  arrive (academic): paper veil lifts
//   Academic → Nerd : handled in portfolio.js                                 |  arrive (here): CRT powers on
// Any click or key during a transition skips straight ahead. prefers-reduced-motion gets a short crossfade.
// Identity comes from data attributes on <nav class="mode-switch"> (stamped by scripts/build.mjs from the JSON).
(function () {
  'use strict';
  var KEY = 'ms-transition';
  var root = document.documentElement;
  var sw = document.querySelector('.mode-switch');
  if (!sw) return;

  // localStorage 'ms-motion' = 'full' forces the full version, for testing on machines with animations off.
  var forced = null;
  try { forced = localStorage.getItem('ms-motion'); } catch (e) {}
  var reduced = forced === 'full' ? false : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduced) root.classList.add('ms-reduced');

  var NAME = sw.getAttribute('data-name') || document.title.split('|')[0].trim();
  var SSH = sw.getAttribute('data-ssh') || 'guest@localhost';

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  // ?ms-hold=1 plays a transition without navigating (for recording and testing it)
  var HOLD = /[?&]ms-hold=1/.test(location.search);
  function go(href) { if (!HOLD) location.href = href; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function save(data) { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
  function take() {
    try {
      var raw = sessionStorage.getItem(KEY);
      sessionStorage.removeItem(KEY);
      var t = JSON.parse(raw || 'null');
      return t && Date.now() - t.at < 5000 ? t : null;
    } catch (e) { return null; }
  }

  function terminal(lines, finalCaret) {
    var term = el('div', 'ms-term');
    term.setAttribute('aria-hidden', 'true');
    var pre = el('pre');
    term.appendChild(pre);
    root.appendChild(term); // outside <body>, which is being transformed away
    return {
      node: term,
      // types each line's command part, then stamps its status
      play: async function (speed) {
        for (var i = 0; i < lines.length; i++) {
          var L = lines[i];
          var span = el('span', L.cls || '');
          pre.appendChild(span);
          for (var j = 1; j <= L.text.length; j += 3) { span.textContent = L.text.slice(0, j); await wait(speed); }
          span.textContent = L.text;
          if (L.ok) { pre.appendChild(el('span', 'ok', ' ' + L.ok)); await wait(70); }
          pre.appendChild(document.createTextNode('\n'));
        }
        if (finalCaret) pre.appendChild(el('span', 'caret'));
      },
      fill: function () {
        function safe(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
        pre.innerHTML = lines.map(function (L) {
          return '<span class="' + (L.cls || '') + '">' + safe(L.text) + '</span>' + (L.ok ? '<span class="ok"> ' + L.ok + '</span>' : '');
        }).join('\n') + '\n<span class="caret"></span>';
      },
    };
  }

  var HANDSHAKE = [
    { text: '$ ssh ' + SSH + ' --mode=nerd' },
    { text: '  checking trust assumptions .........', ok: 'ok', cls: 'dim' },
    { text: '  decrypting portfolio ...............', ok: 'ok', cls: 'dim' },
    { text: '  access granted' },
  ];
  var LOGOUT = [
    { text: '$ exit' },
    { text: 'logout', cls: 'dim' },
    { text: 'Connection to ' + SSH.split('@').pop() + ' closed.', cls: 'dim' },
  ];

  function paperSheet(cls) {
    var paper = el('div', 'ms-paper ' + cls);
    var name = el('div', 'ms-name'); name.textContent = NAME;
    var rule = el('div', 'ms-rule');
    var caption = el('div', 'ms-caption', 'Academic profile');
    paper.appendChild(name);
    paper.appendChild(rule);
    paper.appendChild(caption);
    root.appendChild(paper);
    return { paper: paper, name: name, rule: rule, caption: caption };
  }

  // ───────── leaving Nerd Mode ─────────
  // The mirror of arriving: log out, let the noise settle, lay down a clean sheet.
  async function toAcademic(href) {
    if (reduced) return toAcademicGentle(href);
    var t = terminal(LOGOUT, false);
    t.node.classList.add('ms-exit');
    root.classList.add('ms-calm');            // the page exhales: matrix off, colour drains, focus softens
    await t.play(26);
    await wait(380);
    var s = paperSheet('ms-sheet');
    requestAnimationFrame(function () {
      s.paper.classList.add('up');
      s.name.classList.add('setting');
      s.rule.classList.add('drawing');
      s.caption.classList.add('show');
    });
    await wait(520);
    t.node.remove();
    root.classList.remove('ms-calm');
    save({ to: 'academic', at: Date.now() });
    await wait(260);
    go(href);
  }

  // same paper and name, arriving by opacity alone
  async function toAcademicGentle(href) {
    var s = paperSheet('full ms-fadein');
    requestAnimationFrame(function () { s.name.classList.add('setting'); s.rule.classList.add('drawing'); s.caption.classList.add('show'); });
    save({ to: 'academic', at: Date.now() });
    await wait(1250);
    go(href);
  }

  function leave(opt) {
    if (root.classList.contains('ms-leaving')) return;
    root.classList.add('ms-leaving');
    var href = opt.href;
    sw.classList.add('is-switching');

    // impatient visitors: any click or key jumps straight to the destination
    var skip = function () { save({ to: 'academic', at: Date.now(), skipped: true }); go(href); };
    setTimeout(function () {
      addEventListener('pointerdown', skip, { once: true });
      addEventListener('keydown', skip, { once: true });
    }, 250);

    setTimeout(function () { toAcademic(href); }, 160);
  }

  // ───────── arriving in Nerd Mode ─────────
  async function arriveNerd(t) {
    var term = t.skipped ? null : terminal(HANDSHAKE, true);
    if (term) term.fill();
    root.classList.remove('ms-arriving');
    if (reduced) {
      if (term) { await wait(200); term.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' }); await wait(440); term.node.remove(); }
      return;
    }
    var power = el('div', 'ms-power', '<div class="half top"></div><div class="half bottom"></div><div class="line"></div>');
    root.appendChild(power);
    await wait(term ? 260 : 30);
    if (term) term.node.remove();
    requestAnimationFrame(function () { power.classList.add('go'); });
    await wait(800);
    power.remove();
  }

  function arrive() {
    var t = take();
    root.classList.remove('ms-arriving');
    if (!t || t.to !== 'nerd') return;
    arriveNerd(t).catch(function () {
      document.querySelectorAll('.ms-paper,.ms-power,.ms-term,.ms-fade').forEach(function (n) { n.remove(); });
    });
  }

  // ───────── wiring ─────────
  function prefetch(href) {
    if (document.querySelector('link[rel=prefetch][href="' + href + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'prefetch'; l.href = href;
    document.head.appendChild(l);
  }

  sw.querySelectorAll('.ms-opt').forEach(function (opt) {
    if (opt.getAttribute('aria-current') !== 'page') {
      ['pointerenter', 'focus', 'touchstart'].forEach(function (e) { opt.addEventListener(e, function () { prefetch(opt.getAttribute('href')); }, { passive: true, once: true }); });
    }
    opt.addEventListener('click', function (ev) {
      if (opt.getAttribute('aria-current') === 'page') { ev.preventDefault(); return; }
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return; // new tab: let it be
      ev.preventDefault();
      leave(opt);
    });
  });

  // back/forward cache restores a page frozen mid-transition: put it back
  addEventListener('pageshow', function (e) {
    if (e.persisted && root.classList.contains('ms-leaving')) location.reload();
  });

  // ───────── back to top ─────────
  function backToTop() {
    var b = el('button', 'to-top terminal',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>');
    b.type = 'button';
    b.setAttribute('aria-label', 'Back to top');
    b.title = 'cd ~';
    document.body.appendChild(b);
    var ticking = false;
    function update() { b.classList.toggle('show', scrollY > 700); ticking = false; }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
    b.addEventListener('click', function () {
      scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      var target = document.querySelector('#main, main, .main-content');
      if (target) { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
    });
  }

  function init() {
    backToTop();
    arrive();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
