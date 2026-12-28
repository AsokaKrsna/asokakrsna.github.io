/* ==========================================================================
   Nerd Mode Sitewide SVG + GSAP Micro-Interactions (js/nerd-motion.js)
   Keeps 100% of the original Nerd Mode soul alive while adding tactile,
   hand-crafted SVG & GSAP motion across navigation, brackets, cards, links,
   contact ping, and the animated cross-chain bridge footer.
   ========================================================================== */
(function () {
  'use strict';

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let initialized = false;

  function bootMotion() {
    if (typeof window.gsap === 'undefined') return;
    if (window.ScrollTrigger) window.gsap.registerPlugin(window.ScrollTrigger);

    initLoaderSigil();
    initSidebarSignalRail();
    initSectionBrackets();
    initMagneticControls();
    initFooterBridge();
    enhanceDynamicContent();

    window.addEventListener('portfolio-data-updated', () => {
      // Wait a tick for data-loader DOM render to settle
      requestAnimationFrame(() => {
        enhanceDynamicContent();
        if (window.ScrollTrigger) window.ScrollTrigger.refresh();
      });
    });
  }

  /* ── 1. Sweeping 'A' SVG stroke-draw in loader & sidebar monogram ── */
  function drawSigilPaths(svg, duration) {
    if (!svg) return;
    const paths = svg.querySelectorAll('path');
    paths.forEach((p) => {
      if (typeof p.getTotalLength !== 'function') return;
      const len = p.getTotalLength();
      gsap.killTweensOf(p);
      gsap.set(p, { strokeDasharray: len, strokeDashoffset: len, fillOpacity: 0 });
    });
    gsap.to(paths, {
      strokeDashoffset: 0,
      duration: duration || 0.72,
      stagger: 0.1,
      ease: 'power2.out',
      onComplete: () => {
        gsap.to(paths, { fillOpacity: 0.9, duration: 0.35, ease: 'power1.out' });
      }
    });
  }

  function initLoaderSigil() {
    const svg = document.querySelector('.loader-sigil');
    if (svg && !reducedMotion) drawSigilPaths(svg, 0.85);
  }

  /* ── 2. GSAP SVG Signal Rail gliding along sidebar nav ── */
  function initSidebarSignalRail() {
    const navUl = document.querySelector('.sidebar .nav ul');
    if (!navUl || navUl.querySelector('.nav-signal-svg')) return;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'nav-signal-svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `
      <line class="nav-rail-track" x1="6" y1="6" x2="6" y2="100%" stroke="rgba(100,255,218,0.12)" stroke-width="1"/>
      <line class="nav-rail-fill" x1="6" y1="6" x2="6" y2="18" stroke="rgba(100,255,218,0.5)" stroke-width="1.5"/>
      <rect class="nav-rail-ghost" x="3.5" y="10" width="5" height="5" rx="1" fill="rgba(100,255,218,0.35)" opacity="0" transform="rotate(45 6 12.5)"/>
      <circle class="nav-rail-node" cx="6" cy="14" r="3.2" fill="#64ffda"/>
    `;
    navUl.prepend(svg);

    const node = svg.querySelector('.nav-rail-node');
    const fill = svg.querySelector('.nav-rail-fill');
    const ghost = svg.querySelector('.nav-rail-ghost');
    let lastCy = null;

    const syncRail = () => {
      const h = navUl.scrollHeight;
      svg.setAttribute('height', String(h));
      svg.setAttribute('viewBox', `0 0 12 ${h}`);
      const active = navUl.querySelector('a.active') || navUl.querySelector('a');
      if (!active) return;
      const ulRect = navUl.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      const cy = Math.round(Math.max(8, aRect.top - ulRect.top + aRect.height / 2));
      if (cy === lastCy) return;
      lastCy = cy;
      if (reducedMotion) {
        node.setAttribute('cy', String(cy));
        fill.setAttribute('y2', String(cy));
      } else {
        gsap.to(node, { attr: { cy }, duration: 0.34, ease: 'power3.out', overwrite: 'auto' });
        gsap.to(fill, { attr: { y2: cy }, duration: 0.34, ease: 'power3.out', overwrite: 'auto' });
      }
    };

    navUl.querySelectorAll('a').forEach((link) => {
      link.addEventListener('mouseenter', () => {
        if (reducedMotion) return;
        const ulRect = navUl.getBoundingClientRect();
        const aRect = link.getBoundingClientRect();
        const cy = aRect.top - ulRect.top + aRect.height / 2;
        gsap.to(ghost, {
          opacity: 1,
          attr: { y: cy - 2.5, transform: `rotate(45 6 ${cy})` },
          duration: 0.22,
          ease: 'power2.out'
        });
      });
    });
    navUl.addEventListener('mouseleave', () => {
      gsap.to(ghost, { opacity: 0, duration: 0.2 });
    });

    window.addEventListener('scroll', () => requestAnimationFrame(syncRail), { passive: true });
    window.addEventListener('resize', syncRail);
    setTimeout(syncRail, 150);
  }

  /* ── 3. GSAP Scroll-Triggered SVG Section Brackets (┌─[ TITLE ]────○) ── */
  function initSectionBrackets() {
    const titles = document.querySelectorAll('main > section .section-title');
    titles.forEach((el) => {
      if (el.dataset.svgBracket === '1') return;
      el.dataset.svgBracket = '1';
      const label = el.textContent.trim();
      el.classList.add('has-svg-bracket');
      el.innerHTML = `
        <svg class="sec-bracket-left" viewBox="0 0 26 22" width="26" height="22" fill="none" aria-hidden="true">
          <path class="bracket-stroke" d="M 3 19 V 6 H 17" stroke="rgba(136,146,176,0.72)" stroke-width="1.35" stroke-linecap="square"/>
          <path class="bracket-stroke" d="M 23 3 H 19 V 19 H 23" stroke="rgba(100,255,218,0.78)" stroke-width="1.35" stroke-linecap="square"/>
        </svg>
        <span class="sec-title-text">${label}</span>
        <svg class="sec-bracket-close" viewBox="0 0 10 22" width="10" height="22" fill="none" aria-hidden="true">
          <path class="bracket-stroke" d="M 2 3 H 6 V 19 H 2" stroke="rgba(100,255,218,0.78)" stroke-width="1.35" stroke-linecap="square"/>
        </svg>
        <span class="bracket-wire" aria-hidden="true"></span>
        <svg class="sec-bracket-dot" viewBox="0 0 10 10" width="10" height="10" fill="none" aria-hidden="true">
          <circle class="bracket-end" cx="5" cy="5" r="2.6" stroke="rgba(100,255,218,0.6)" stroke-width="1.3"/>
        </svg>
      `;

      if (reducedMotion || !window.ScrollTrigger) return;

      const strokes = el.querySelectorAll('.bracket-stroke');
      const wire = el.querySelector('.bracket-wire');
      const endDot = el.querySelector('.bracket-end');
      const text = el.querySelector('.sec-title-text');

      strokes.forEach((p) => {
        const len = p.getTotalLength();
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      });
      gsap.set(wire, { scaleX: 0, transformOrigin: 'left center' });
      gsap.set(endDot, { scale: 0, transformOrigin: 'center center' });
      gsap.set(text, { x: -8, opacity: 0.45 });

      gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'top 90%',
          once: true
        }
      })
        .to(strokes, { strokeDashoffset: 0, duration: 0.4, stagger: 0.06, ease: 'power3.out' }, 0)
        .to(text, { x: 0, opacity: 1, duration: 0.36, ease: 'power3.out' }, 0.05)
        .to(wire, { scaleX: 1, duration: 0.55, ease: 'power2.out' }, 0.14)
        .to(endDot, { scale: 1, duration: 0.25, ease: 'back.out(2)' }, 0.48);
    });
  }

  /* ── 4. Subtle GSAP Magnetic Pull on floating controls ── */
  function initMagneticControls() {
    if (reducedMotion) return;
    const attach = (el, maxShift) => {
      if (!el || el.dataset.magBound === '1') return;
      el.dataset.magBound = '1';
      const xTo = gsap.quickTo(el, 'x', { duration: 0.3, ease: 'power3.out' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.3, ease: 'power3.out' });
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect();
        const dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * maxShift;
        const dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * maxShift;
        xTo(dx);
        yTo(dy);
      });
      el.addEventListener('mouseleave', () => { xTo(0); yTo(0); });
    };
    attach(document.getElementById('terminalToggle'), 4.5);
    setTimeout(() => attach(document.querySelector('.to-top.terminal'), 4), 300);
  }

  /* ── 5, 6. Dynamic Content Enhancements (Reticles, Arrow-Pass, Contact Sonar, Staggers) ── */
  function enhanceDynamicContent() {
    attachCardReticles();
    attachArrowPassLinks();
    attachContactPingCopy();
    attachScrollStaggers();
  }

  function attachCardReticles() {
    const cards = document.querySelectorAll('#projects .project-card, .arena-card, .skills-category, .volunteering-item, .scratchpad-single-card');
    const svgNS = 'http://www.w3.org/2000/svg';
    cards.forEach((card) => {
      if (card.querySelector('.reticle-tr')) return;

      const makeCorner = (cls, d) => {
        const s = document.createElementNS(svgNS, 'svg');
        s.setAttribute('class', `card-reticle-corner ${cls}`);
        s.setAttribute('viewBox', '0 0 14 14');
        s.setAttribute('width', '14');
        s.setAttribute('height', '14');
        s.setAttribute('fill', 'none');
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = `<path class="reticle-stroke" d="${d}" stroke="#64ffda" stroke-width="1.5" stroke-linecap="square"/>`;
        return s;
      };

      const tr = makeCorner('reticle-tr', 'M 2 1 H 13 V 12');
      const bl = makeCorner('reticle-bl', 'M 12 13 H 1 V 2');
      card.appendChild(tr);
      card.appendChild(bl);

      if (reducedMotion) return;
      const strokes = [tr.querySelector('.reticle-stroke'), bl.querySelector('.reticle-stroke')];
      gsap.set(strokes, { opacity: 0, strokeDasharray: 24, strokeDashoffset: 24 });

      card.addEventListener('mouseenter', () => {
        gsap.killTweensOf(strokes);
        gsap.to(strokes, { opacity: 0.95, strokeDashoffset: 0, duration: 0.28, ease: 'power3.out' });
      });
      card.addEventListener('mouseleave', () => {
        gsap.killTweensOf(strokes);
        gsap.to(strokes, { opacity: 0, strokeDashoffset: 24, duration: 0.22, ease: 'power2.in' });
      });
    });
  }

  function attachArrowPassLinks() {
    if (reducedMotion) return;
    const links = document.querySelectorAll('.research-link, #projects .project-links a, .arena-link, .blog-title a, .scratchpad-link');
    links.forEach((link) => {
      if (link.dataset.arrowPass === '1') return;
      link.dataset.arrowPass = '1';
      const icon = link.querySelector('i');
      if (!icon) return;

      const isDiag = icon.classList.contains('fa-external-link-alt') || icon.classList.contains('fa-arrow-up-right-from-square');
      const dx = isDiag ? 7 : 8;
      const dy = isDiag ? -7 : 0;

      link.addEventListener('mouseenter', () => {
        gsap.killTweensOf(icon);
        gsap.timeline()
          .to(icon, { x: dx, y: dy, opacity: 0, duration: 0.16, ease: 'power2.in' })
          .set(icon, { x: -dx, y: -dy })
          .to(icon, { x: 0, y: 0, opacity: 1, duration: 0.22, ease: 'power3.out' });
      });
    });
  }

  function attachContactPingCopy() {
    const items = document.querySelectorAll('#contact .contact-item');
    items.forEach((item) => {
      if (item.dataset.pingBound === '1') return;
      item.dataset.pingBound = '1';
      const link = item.querySelector('a[href^="mailto:"]');
      if (!link) return;

      const email = link.textContent.trim();
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'contact-copy-chip';
      copyBtn.textContent = 'copy';
      copyBtn.setAttribute('aria-label', `Copy ${email}`);
      item.appendChild(copyBtn);

      const icon = item.querySelector('i');
      if (icon && !reducedMotion) {
        item.addEventListener('mouseenter', () => {
          gsap.fromTo(icon, { rotate: 0 }, { rotate: 14, duration: 0.08, yoyo: true, repeat: 3, ease: 'power1.inOut', clearProps: 'rotate' });
        });
      }

      copyBtn.addEventListener('click', () => {
        const done = () => {
          copyBtn.textContent = 'copied ✓';
          copyBtn.classList.add('copied');
          if (!reducedMotion) {
            gsap.fromTo(copyBtn, { scale: 0.92 }, { scale: 1, duration: 0.22, ease: 'back.out(2)' });
          }
          setTimeout(() => {
            copyBtn.textContent = 'copy';
            copyBtn.classList.remove('copied');
          }, 1500);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(email).then(done).catch(done);
        } else {
          done();
        }
      });
    });
  }

  function attachScrollStaggers() {
    if (reducedMotion || !window.ScrollTrigger || initialized) return;
    initialized = true;

    const groups = [
      '#projects .project-card',
      '.arena-card',
      '.skills-category',
      '.education-item',
      '.experience-item',
      '.blog-card',
      '.volunteering-item'
    ];
    groups.forEach((sel) => {
      const els = document.querySelectorAll(sel);
      if (!els.length) return;
      ScrollTrigger.batch(els, {
        start: 'top 92%',
        once: true,
        onEnter: (batch) => {
          gsap.fromTo(batch,
            { y: 14, opacity: 0.25 },
            { y: 0, opacity: 1, duration: 0.42, stagger: 0.055, ease: 'power3.out', clearProps: 'transform' }
          );
        }
      });
    });
  }

  /* ── 7. Animated SVG + GSAP Cross-Chain Packet Bridge Footer ── */
  function initFooterBridge() {
    const wrap = document.getElementById('footerBridge');
    if (!wrap) return;
    const svg = wrap.querySelector('.footer-bridge-svg');
    const caption = document.getElementById('footerBridgeCaption');
    const pktA = document.getElementById('bridgePktA');
    const pktB = document.getElementById('bridgePktB');
    const ack = document.getElementById('bridgeAck');
    const beacons = svg.querySelectorAll('.bridge-beacon');
    const draws = svg.querySelectorAll('.bridge-draw');

    if (reducedMotion) return;

    // Draw bridge architecture cleanly when footer comes into view
    draws.forEach((el) => {
      if (typeof el.getTotalLength !== 'function') return;
      const len = el.getTotalLength();
      gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
    });

    if (window.ScrollTrigger) {
      gsap.to(draws, {
        strokeDashoffset: 0,
        duration: 1.05,
        stagger: 0.05,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: wrap,
          start: 'top 95%',
          once: true
        }
      });
    } else {
      gsap.to(draws, { strokeDashoffset: 0, duration: 1.0, stagger: 0.05, ease: 'power2.out' });
    }

    // Continuous smooth packet relay across L1 -> L2 deck + return ACK
    const flowA = gsap.fromTo(pktA,
      { x: 0, opacity: 0 },
      { x: 498, opacity: 1, duration: 3.4, repeat: -1, ease: 'none', keyframes: [
        { x: 0, opacity: 0, duration: 0 },
        { x: 24, opacity: 1, duration: 0.25 },
        { x: 472, opacity: 1, duration: 2.85 },
        { x: 498, opacity: 0, duration: 0.3 }
      ] }
    );
    const flowB = gsap.fromTo(pktB,
      { x: 0, opacity: 0 },
      { x: 502, duration: 3.4, delay: 1.7, repeat: -1, ease: 'none', keyframes: [
        { x: 0, opacity: 0, duration: 0 },
        { x: 24, opacity: 0.8, duration: 0.25 },
        { x: 476, opacity: 0.8, duration: 2.85 },
        { x: 502, opacity: 0, duration: 0.3 }
      ] }
    );
    gsap.fromTo(ack,
      { x: 0, opacity: 0 },
      { x: -512, duration: 4.4, repeat: -1, ease: 'none', keyframes: [
        { x: 0, opacity: 0, duration: 0 },
        { x: -30, opacity: 0.85, duration: 0.3 },
        { x: -480, opacity: 0.85, duration: 3.8 },
        { x: -512, opacity: 0, duration: 0.3 }
      ] }
    );
    gsap.to(beacons, {
      opacity: 0.3,
      duration: 1.1,
      stagger: 0.4,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    });

    // Interactive Easter egg on click: brief covert packet intercept pulse
    let intercepting = false;
    const triggerIntercept = () => {
      if (intercepting) return;
      intercepting = true;
      wrap.classList.add('is-intercepted');
      if (caption) caption.textContent = '// covert packet intercepted · try `challenge` in >_';
      flowA.timeScale(2.2);
      flowB.timeScale(2.2);
      gsap.fromTo(beacons, { attr: { r: 2.6 } }, { attr: { r: 4.4 }, duration: 0.22, yoyo: true, repeat: 5, ease: 'power1.inOut' });
      setTimeout(() => {
        wrap.classList.remove('is-intercepted');
        if (caption) caption.textContent = caption.dataset.default || 'L1 ── packet relay ── L2';
        flowA.timeScale(1);
        flowB.timeScale(1);
        intercepting = false;
      }, 2400);
    };

    wrap.addEventListener('click', triggerIntercept);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerIntercept(); }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMotion);
  } else {
    bootMotion();
  }
})();
