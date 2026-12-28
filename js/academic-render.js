// Static portfolio and live editor preview.
// Used by scripts/build.mjs (static pre-render) and by index.html in editor preview mode.
// Fields that intentionally allow inline HTML (author-controlled): classic.bio, classic.news[].text,
// classic.currentWork[].text, classic.honors[].text, about.paragraphs. Everything else is escaped.
// Every field is optional: normalize() fills defaults, so an emptied section never breaks the page.

const OWN_NAME = /\bD\.\s?Majumdar\b/g;

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return ''; // block javascript:, data:, etc.
  return u; // relative
}

// Minimal allow-list sanitizer for trusted-but-HTML fields: keeps a, em, strong, i, b, br, code.
function richText(html) {
  return String(html ?? '').replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name, attrs) => {
    const n = name.toLowerCase();
    if (!['a', 'em', 'strong', 'i', 'b', 'br', 'code'].includes(n)) return '';
    if (tag.startsWith('</')) return `</${n}>`;
    if (n === 'a') {
      const m = attrs.match(/href\s*=\s*"([^"]*)"/i) || attrs.match(/href\s*=\s*'([^']*)'/i);
      const href = safeUrl(m ? m[1] : '');
      const external = /^https?:/i.test(href);
      return href
        ? `<a href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>`
        : '<a>';
    }
    return `<${n}>`;
  });
}

function link(url, text, cls = '') {
  const href = safeUrl(url);
  if (!href) return '';
  const external = /^https?:/i.test(href);
  return `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(text)}</a>`;
}

const list = (x) => (Array.isArray(x) ? x.filter((i) => i !== null && i !== undefined) : []);
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

// Fill every field the renderer touches so missing or emptied sections degrade gracefully.
export function normalize(input) {
  const d = obj(input);
  const classic = obj(d.classic);
  return {
    ...d,
    personal: obj(d.personal),
    about: { ...obj(d.about), paragraphs: list(obj(d.about).paragraphs) },
    researchInterests: obj(d.researchInterests),
    education: list(d.education).map(obj),
    experience: list(d.experience).map((e) => ({ ...obj(e), responsibilities: list(obj(e).responsibilities) })),
    projects: list(d.projects).map(obj),
    research: list(d.research).map(obj),
    blogs: list(d.blogs).map(obj),
    volunteering: list(d.volunteering).map(obj),
    socialLinks: list(d.socialLinks).map(obj),
    cyberArena: { ...obj(d.cyberArena), platforms: list(obj(d.cyberArena).platforms).map(obj) },
    contact: { ...obj(d.contact), emails: list(obj(d.contact).emails).filter((e) => String(e).trim()) },
    scratchpad: obj(d.scratchpad),
    footer: obj(d.footer),
    classic: {
      ...classic,
      bio: list(classic.bio),
      news: list(classic.news).map(obj),
      honors: list(classic.honors).map(obj),
      currentWork: list(classic.currentWork).map(obj),
      deskThoughts: list(classic.deskThoughts).map(obj),
    },
  };
}

export function pageMeta(input) {
  const d = normalize(input);
  const name = d.personal.name || 'Portfolio';
  const title = d.personal.title ? `${name} — ${d.personal.title}` : name;
  return {
    title,
    description: d.classic.bio.map((x) => String(x).replace(/<[^>]+>/g, '')).join(' '),
  };
}

const chevron = `<svg class="chev" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6 8 10.5 12.5 6"/></svg>`;
const fold = (title, body, id = '') => body && `<details${id ? ` id="${id}"` : ''}><summary>${title}</summary><div class="inside">${body}</div></details>`;
const section = (id, label, body) => `<section id="${id}"><h2>${label}</h2><div>${body}</div></section>`;
const outbound = (url, title) => link(url, title, 'out');

function expandable(itemsHtml, maxVisible, labelMore = '') {
  if (!itemsHtml.length) return '';
  const head = itemsHtml.slice(0, maxVisible).join('');
  const tail = itemsHtml.slice(maxVisible);
  if (!tail.length) return head;
  const moreText = labelMore || `Show ${tail.length} more`;
  return `<div class="expandable"><div class="exp-head">${head}</div><div class="exp-rest" hidden>${tail.join('')}</div><button type="button" class="exp-toggle" aria-expanded="false" data-more="${esc(moreText)}" data-less="Show less"><span class="exp-label">${esc(moreText)}</span>${chevron}</button></div>`;
}

function glimpseBlock(title, itemsHtml, visibleCount, id = '') {
  if (!itemsHtml.length) return '';
  return `<div class="glimpse-group"${id ? ` id="${id}"` : ''}><div class="glimpse-title">${title}</div>${expandable(itemsHtml, visibleCount)}</div>`;
}

function jobItems(d, kind) {
  return d.experience
    .filter((e) => e.kind === kind && e.academic !== false)
    .map((e) => `<article class="compact-item"><small>${esc(e.period)}</small><h3>${esc([e.title, e.company].filter(Boolean).join(', '))}</h3>${e.responsibilities.map((r) => `<p>${esc(r)}</p>`).join('')}</article>`);
}

function eduDetails(text) {
  if (!text) return '';
  const parts = String(text).split(/(?<!\bDr)(?<!\b[A-Z])\.\s+/).map((s) => s.replace(/\.$/, '').trim()).filter(Boolean);
  if (!parts.length) return '';
  return `<ul class="edu-list">${parts.map((item) => {
    const idx = item.indexOf(':');
    if (idx > 0 && idx < 18) {
      const label = item.slice(0, idx + 1);
      const val = item.slice(idx + 1).trim();
      const cls = /^scholarship/i.test(label) ? ' class="edu-scholar"' : '';
      return `<li${cls}><strong>${esc(label)}</strong> ${esc(val)}</li>`;
    }
    return `<li>${esc(item)}</li>`;
  }).join('')}</ul>`;
}

function background(d) {
  const intro = d.about.paragraphs[0];
  return `<div class="study"><div>
      ${d.education.map((e) => `<article><small>${esc(e.period)}</small><h3>${esc(e.institution)}</h3><p>${esc(e.degree)}</p>${e.grade ? `<p class="edu-grade">${esc(e.grade)}</p>` : ''}${eduDetails(e.details)}</article>`).join('')}
    </div><div>
      ${intro ? `<p class="study-intro">${richText(intro)}</p>` : ''}
      ${glimpseBlock('Research experience', jobItems(d, 'research'), 2, 'experience')}
    </div></div>`;
}

function latestNotch(d) {
  const items = d.classic.news.filter((n) => n.text);
  if (!items.length) return '';
  const top = items[0];
  const plainTop = String(top.text).replace(/<[^>]+>/g, '');
  const extraCount = items.length - 1;
  return `<div class="latest-wrap"><div class="latest-notch" data-expanded="false">
    <button type="button" class="latest-trigger" aria-expanded="false">
      <span class="latest-dot" aria-hidden="true"></span>
      <span class="latest-tag">Latest</span>
      <span class="latest-date">${esc(top.date)}</span>
      <span class="latest-preview">${esc(plainTop)}</span>
      ${extraCount > 0 ? `<span class="latest-count">+${extraCount}</span>` : ''}
      ${chevron}
    </button>
    <div class="latest-panel" hidden>
      ${items.map((x) => `<div class="latest-item"><small>${esc(x.date)}</small><p>${richText(x.text)}</p></div>`).join('')}
    </div>
  </div></div>`;
}

function honorsSection(d) {
  return d.classic.honors
    .filter((x) => x.text)
    .map((x) => `<article class="ledger-row"><small>${esc(x.year)}</small><p>${richText(x.text)}</p></article>`)
    .join('');
}

const underline = `<svg class="underline" viewBox="0 0 200 18" aria-hidden="true"><path pathLength="1" d="M3 14Q105 -3 197 7"/><path pathLength="1" d="M15 12Q75 13 150 8"/></svg>`;

function interests(d) {
  const word = String(d.classic.marginNoteWord || 'assume').trim();
  const statement = esc(d.researchInterests.statement);
  const target = `“${esc(word)}”`;
  const quote = word && statement.includes(target)
    ? statement.replace(target, `<em class="assume-trigger" title="Click to read a note in the margin">${target}${underline}</em>`)
    : statement;
  const prompt = d.classic.marginNotePrompt || 'What if that changes?';
  const work = d.classic.currentWork.filter((x) => x.title || x.text);
  if (!quote && !work.length) return '';
  return `<div class="questions">
    <div class="quote-wrap"><blockquote>${quote}</blockquote>
    <button class="readnote" hidden aria-haspopup="dialog">${esc(prompt)}
      <svg class="note-arrow" viewBox="0 0 85 38" aria-hidden="true"><path pathLength="1" d="M3 30Q37 41 76 7"/><path pathLength="1" d="M56 9L78 5 71 23"/></svg>
    </button></div>
    <div>${work.map((x) => fold(esc(x.title), `<p>${richText(x.text)}</p>`)).join('')}</div>
  </div>`;
}

function beyond(d) {
  const serviceItems = [
    ...jobItems(d, 'service'),
    ...d.volunteering.filter((v) => v.academic !== false).map((v) => `<p class="dated-row"><small>${esc(v.period)}</small><span><strong>${esc(v.role)}</strong> · ${esc(v.organization)}</span></p>`),
  ];
  const caption = d.classic.ctfCaption || 'Capture the flag';
  const flag = d.classic.ctfFlag || '';
  return `<div class="outside"><div>
    ${d.about.paragraphs.slice(1).map((t) => `<p>${richText(t)}</p>`).join('')}
    <div class="links">${d.cyberArena.platforms.map((p) => outbound(p.url, p.name)).join('')}</div>
    ${glimpseBlock('Teaching and mentoring', jobItems(d, 'teaching'), 1, 'teaching')}
    ${glimpseBlock('Community and leadership', serviceItems, 1, 'service')}
  </div>
  <figure class="ctf-figure">
    <button type="button" class="ctf-btn" aria-label="${esc(caption)} illustration" title="Click the flag">
      <svg class="summit" viewBox="0 0 340 185" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true">
        <path class="mtn-outline" pathLength="1" d="M19 157l35-30 13 4 50-47 19 18 55-58 28 37 8-4 27 41 10-4 45 36M55 160l34-33 12 4 35-29m-26 55 42-34 5-15 34-64m-42 110 40-49 9-6 9-16 12-2m-12 2-16-39m-6 15-24 58 14-17-10 23 32-56m-95 50 15-33-3 22 7-7 5 9M227 77l14 43 10 12M27 163q140-6 288-4m-235 8 146-2m-66 7 94-4"/>
        <path class="mtn-shade" pathLength="1" d="M153 91l-20 32m30-43-29 51m13-14-23 24m34-32-8 17m45-66 8 30m-4-26 6 21m-97 12-16 24m132-33 10 29m3-15 9 20m52 30-32-29 16 22-9-5 6 8M64 134l-23 18m33-17-14 13m98 4 40-49m-26 44 25-34m-9 19 6-4" stroke-width="1"/>
        <path class="flag-pole" pathLength="1" d="M191 47l-3-42" stroke-width="2.6"/>
        <g class="flag-cloth">
          <path fill="var(--accent)" stroke="var(--accent)" d="M189 6c16-8 26 11 50 3l-13 10 10 9c-20 8-30-10-46-2z"/>
        </g>
        <path class="climb-trail" d="M10 146C-1 78 105 35 95 72 86 100 35 48 156 29" stroke="var(--accent)" stroke-dasharray="4 6"/>
        <path class="climb-head" pathLength="1" d="M140 23l18 6-13 10" stroke="var(--accent)"/>
      </svg>
    </button>
    <figcaption class="ctf-caption" data-caption="${esc(caption)}" data-flag="${esc(flag)}">${esc(caption)}</figcaption>
  </figure></div>`;
}

// Decorative SVG micro-interaction for each hover target on the desk illustration.
const THOUGHT_FX = {
  ai: '<svg class="fx fx-pulse" viewBox="0 0 100 80" aria-hidden="true"><path class="sig-path" pathLength="1" d="M16 44 L50 20 L84 30"/><path class="sig-path sig-2" pathLength="1" d="M16 24 L52 58 L84 48"/></svg>',
  audit: '<svg class="fx fx-lens" viewBox="0 0 80 80" aria-hidden="true"><path pathLength="1" d="M44 46 L58 32"/><path pathLength="1" d="M49 51 L62 38"/></svg>',
  chain: '<svg class="fx fx-spark" viewBox="0 0 80 80" aria-hidden="true"><path pathLength="1" d="M36 22 L32 10 M46 24 L54 14 M34 54 L28 66 M48 52 L58 62"/></svg>',
  lock: '<svg class="fx fx-unlock" viewBox="0 0 80 80" aria-hidden="true"><path pathLength="1" d="M22 14 Q36 2 50 14"/><path pathLength="1" d="M58 38 Q68 46 60 58"/></svg>',
  shield: '<svg class="fx fx-shield" viewBox="0 0 60 60" aria-hidden="true"><path pathLength="1" d="M44 10 L52 4 M48 18 L56 16 M46 26 L54 30"/></svg>',
};

function thoughtButtons(d) {
  return d.classic.deskThoughts
    .filter((t) => THOUGHT_FX[t.slot] && t.title)
    .map((t) => `<button type="button" class="thought t-${t.slot}" data-title="${esc(t.title)}" data-body="${esc(t.body)}" data-href="${esc(safeUrl(t.href) || '#research')}" data-cta="${esc(t.cta || 'Explore')}" aria-label="${esc(t.title)}">${THOUGHT_FX[t.slot]}</button>`)
    .join('\n          ');
}

function opening(d) {
  const { personal: p, classic: c, socialLinks, contact } = d;
  const social = (name) => outbound((socialLinks.find((s) => s.platform === name) || {}).url, name);
  const name = p.name || 'Portfolio';
  const [first, ...rest] = name.split(' ');
  const heading = rest.length ? `${esc(first)}<br>${esc(rest.join(' '))}` : esc(first);
  const email = contact.emails[0];
  const hero = safeUrl(c.heroImage) || 'images/hero-desk.png';
  return `<div id="about">
    <div class="identity">
      ${c.seekingText ? `<div class="status">${esc(c.seekingText)}</div>` : ''}
      <h1>${heading}<span>.</span></h1>
      ${c.bio.map((t) => `<p>${richText(t)}</p>`).join('')}
      <div class="links">${link(p.resumeLink, 'View CV', 'cv out')}${social('Google Scholar')}${social('GitHub')}</div>
    </div>
    <div class="portrait-stage">
      <div class="portrait">
        <img src="${esc(hero)}" alt="Hand-drawn editorial ink illustration of ${esc(name)} writing at his desk surrounded by research thoughts" width="1044" height="744" fetchpriority="high">
        <div class="thoughts" aria-label="Interactive research thoughts">
          <button type="button" class="thought t-idea curious" data-dialog="1" aria-haspopup="dialog" aria-label="Read a note in the margin">
            <svg class="fx fx-rays" viewBox="0 0 80 80" aria-hidden="true"><path pathLength="1" d="M34 8 V2 M15 15 L9 9 M7 34 H1 M53 15 L59 9 M61 34 H67 M15 52 L10 57"/></svg>
          </button>
          ${thoughtButtons(d)}
          <button type="button" class="thought t-term" data-navigate="nerd.html" aria-label="Open Nerd Mode terminal">
            <svg class="fx fx-term" viewBox="0 0 80 80" aria-hidden="true"><path pathLength="1" d="M52 60 H64"/></svg>
          </button>
          <button type="button" class="thought t-laptop" data-navigate="nerd.html" aria-label="Switch to Nerd Mode">
            <span class="laptop-prompt" aria-hidden="true">&gt;_</span>
          </button>
        </div>
        <div class="thought-popover" hidden role="status" aria-live="polite">
          <button type="button" class="tp-close" aria-label="Close thought">×</button>
          <strong class="tp-title"></strong>
          <p class="tp-body"></p>
          <a class="tp-link out" href="#research"></a>
        </div>
      </div>
    </div>
  </div>
  <dialog aria-labelledby="noteTitle">
    <form method="dialog"><button aria-label="Close note">×</button></form>
    <small>In the margin</small>
    <h2 id="noteTitle">${esc(p.tagline)}</h2>
    ${d.researchInterests.statement ? `<p>${esc(d.researchInterests.statement)}</p>` : ''}
    ${d.researchInterests.futureGoals ? `<p>${esc(d.researchInterests.futureGoals)}</p>` : ''}
    ${email ? link('mailto:' + email, 'Write to me', 'out') : ''}
  </dialog>`;
}

function paper(p) {
  const year = p.year === undefined || p.year === null ? '' : String(p.year);
  const venue = String(p.publication || p.venue || '').replace(year, '').replace(/[, ]+$/, '');
  const status = String(p.status || '');
  const label = status && status.toLowerCase() !== 'published' && !venue.toLowerCase().includes(status.toLowerCase()) ? [status, venue].filter(Boolean).join(' · ') : venue;
  const url = p.url || p.pdf || (p.doi && 'https://doi.org/' + p.doi);
  return `<article class="paper">
    <div class="when"><small>${esc(year)}</small><span>${esc(label)}</span></div>
    <div><h3>${outbound(url, p.title) || esc(p.title)}</h3>
    <div class="authors">${esc(p.authors).replace(OWN_NAME, '<strong>$&</strong>')}</div>
    <div class="resources">${fold('Summary', p.description ? `<p>${esc(p.description)}</p>` : '')}
    ${outbound(p.code, 'Code and data')}${p.url ? outbound(p.pdf, 'PDF') : ''}</div></div>
  </article>`;
}

function project(p) {
  return `<article class="project"><h3>${outbound(p.liveUrl || p.githubUrl, p.title) || esc(p.title)}</h3>
    <p>${esc(p.description)}</p>${p.status ? `<small>${esc(p.status)}</small>` : ''}</article>`;
}

export function renderMain(input) {
  const d = normalize(input);
  const { contact } = d;
  const papers = d.research.filter((p) => p.academic !== false).sort((a, b) => Number(b.year) - Number(a.year));
  const work = d.projects.filter((p) => p.academic !== false);
  const more = d.projects.filter((p) => p.academic === false);
  const allProjects = [...work, ...more].map(project);
  const blogPosts = d.blogs.map((b) => `<article class="post"><small>${esc(b.date)}</small>${outbound(b.url, b.title) || esc(b.title)}</article>`);
  const writingIntro = d.scratchpad.intro || d.scratchpad.url
    ? `<div class="blog"><p>${esc(d.scratchpad.intro)}</p>${outbound(d.scratchpad.url, d.scratchpad.linkText || 'Read more')}</div>`
    : '';
  const primary = contact.emails[0];
  const social = d.socialLinks.filter((s) => s.academic !== false);
  return opening(d)
    + latestNotch(d)
    + section('research', 'Research interests', interests(d))
    + section('publications', 'Publications', expandable(papers.map(paper), 5))
    + section('projects', 'Projects', expandable(allProjects, 4))
    + section('background', 'Education &amp; experience', background(d))
    + section('honors', 'Honours &amp; awards', honorsSection(d))
    + section('writing', 'Writing', writingIntro + expandable(blogPosts, 5))
    + section('beyond', 'Beyond research', beyond(d))
    + section('contact', 'Get in touch', `<button type="button" class="plane-btn" aria-label="Launch paper plane" title="Click to fly the paper plane"><svg class="plane" viewBox="0 0 220 115" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.9">
      <path class="plane-trail" stroke="var(--accent)" stroke-dasharray="5 6" d="M2 78C76 133 110 52 72 61 39 69 99 131 139 65"/>
      <g class="plane-body">
        <path d="M92 37 211 7 158 89 145 61 124 74 128 51Z" fill="var(--paper)"/>
        <path d="M124 74l15-18 72-49-83 44m11 5 6 5m-17 4 8-11 58-37M153 67l5 15m-1-11 3 7M92 41l27 10"/>
      </g>
    </svg></button>${contact.description ? `<p>${esc(contact.description)}</p>` : ''}
    <div class="links">${primary ? link('mailto:' + primary, primary, 'out') : ''}${contact.emails.slice(1).map((e) => link('mailto:' + e, 'Institute email', 'out')).join('')}${social.map((s) => outbound(s.url, s.platform)).join('')}</div>`);
}
