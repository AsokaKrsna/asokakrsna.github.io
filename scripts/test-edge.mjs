// Edge-case tests. Run: npm test   (node scripts/test-edge.mjs)
// No dependencies. Covers: renderer robustness + XSS, editor logic (js/editor-core.js), CV generator,
// generated-page consistency, and "every JSON field can be edited in simpleedit.html".
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile, writeFile, mkdtemp, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMain, pageMeta, normalize } from '../js/academic-render.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFile(path.join(root, f), 'utf8');
const data = JSON.parse(await read('data/portfolio-data.json'));

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed++; } catch (e) { failures.push(`${name}\n      ${String(e.message).split('\n').slice(0, 4).join('\n      ')}`); }
}
const group = (title) => console.log(`\n${title}`);

const BAD = ['undefined', 'null', '[object', 'NaN'];
const cleanOutput = (html, label) => {
  for (const bad of BAD) assert(!html.includes(bad), `${label}: output contains "${bad}"`);
};

// ───────────────────────── renderer: malformed and empty data ─────────────────────────
group('Renderer: missing, empty and malformed data');
const hostile = [
  ['undefined', undefined], ['null', null], ['empty object', {}], ['array root', []], ['string root', 'x'],
  ['sections are null', { personal: null, about: null, education: null, experience: null, projects: null, research: null, blogs: null, classic: null, contact: null, cyberArena: null, volunteering: null, socialLinks: null, scratchpad: null, footer: null }],
  ['sections are wrong type', { personal: 'x', about: [], education: 'x', experience: 5, projects: {}, research: 'x', blogs: 1, classic: [], contact: 'x', cyberArena: [], volunteering: false, socialLinks: 'x', researchInterests: 3 }],
  ['items are not objects', { education: ['x', 1, null], experience: [null, 'x'], projects: [1, 'x'], research: [null, 4, 'x'], blogs: ['x'], classic: { news: ['x', null], honors: [1], currentWork: ['x'], deskThoughts: ['x', null, 1] } }],
  ['experience without responsibilities', { experience: [{ title: 'T', kind: 'research' }, { kind: 'teaching' }, { kind: 'service', responsibilities: 'oops' }] }],
  ['only a name', { personal: { name: 'Solo' } }],
  ['single-word name', { personal: { name: 'Cher' } }],
  ['emails are blank', { contact: { emails: ['', '  ', null] } }],
];
for (const [label, input] of hostile) {
  await test(`renders without throwing or printing undefined: ${label}`, () => {
    const html = renderMain(input);
    assert.equal(typeof html, 'string');
    cleanOutput(html, label);
    const meta = pageMeta(input);
    assert(meta.title.length > 0);
    cleanOutput(meta.title + meta.description, label + ' meta');
  });
}
await test('required sections always exist, in order', () => {
  const html = renderMain({});
  const ids = ['about', 'research', 'publications', 'projects', 'background', 'honors', 'writing', 'beyond', 'contact'];
  let last = -1;
  for (const id of ids) {
    const at = html.indexOf(`id="${id}"`);
    assert(at > last, `${id} missing or out of order`);
    last = at;
  }
});
await test('no mailto:undefined and no empty links for empty contact', () => {
  const html = renderMain({ contact: { emails: [] } });
  assert(!/mailto:\s*"/.test(html) && !html.includes('mailto:undefined'));
});
await test('single-word name renders heading without a break', () => {
  assert(/<h1>Cher<span>\.<\/span><\/h1>/.test(renderMain({ personal: { name: 'Cher' } })));
});

// ───────────────────────── renderer: hostile strings ─────────────────────────
group('Renderer: injection and odd content');
const evil = '<img src=x onerror=alert(1)>"\'<script>alert(1)</script>';
const evilData = structuredClone(data);
evilData.personal.name = `Eve ${evil}`;
evilData.personal.tagline = evil;
evilData.classic.seekingText = evil;
evilData.classic.heroImage = '" onload="alert(1)';
evilData.classic.ctfCaption = evil;
evilData.classic.ctfFlag = evil;
evilData.classic.marginNotePrompt = evil;
evilData.classic.deskThoughts = [{ slot: 'ai', title: evil, body: evil, href: 'javascript:alert(1)', cta: evil }];
evilData.research.push({ title: evil, authors: evil, venue: evil, year: evil, status: evil, url: 'javascript:alert(1)', pdf: 'data:text/html,x', code: 'vbscript:x', doi: evil, description: evil });
evilData.projects.push({ title: evil, description: evil, liveUrl: 'javascript:alert(1)', githubUrl: ' JaVaScRiPt:alert(1)', status: evil });
evilData.classic.news.unshift({ date: evil, text: `${evil}<a href="javascript:alert(1)" onclick="x()">x</a><b onmouseover=1>ok</b>` });
evilData.classic.bio = [`<script>alert(1)</script><a href='javascript:alert(2)'>bio</a><iframe src=x></iframe>`];
evilData.footer.classicText = evil;
const evilHtml = renderMain(evilData);
await test('no executable markup survives', () => {
  assert(!/<script/i.test(evilHtml), 'script tag present');
  assert(!/<iframe/i.test(evilHtml), 'iframe present');
  const tags = evilHtml.match(/<[a-zA-Z][^>]*>/g) || [];
  for (const tag of tags) assert(!/\son\w+\s*=/i.test(tag.replace(/"[^"]*"/g, '""')), 'inline handler in ' + tag.slice(0, 80));
  assert(!/href="\s*(javascript|vbscript|data):/i.test(evilHtml), 'dangerous href present');
  assert(!/<img src=x/i.test(evilHtml), 'raw img injected');
});
await test('hero image value cannot break out of its attribute', () => {
  assert(!evilHtml.includes('" onload="'), 'attribute breakout');
});
await test('unknown thought slot is ignored, not rendered', () => {
  const html = renderMain({ classic: { deskThoughts: [{ slot: 'nope', title: 'X' }, { slot: 'ai', title: 'Y' }] } });
  assert(!html.includes('t-nope') && html.includes('t-ai'));
});
await test('very long text and many items render quickly', () => {
  const big = structuredClone(data);
  big.research = Array.from({ length: 800 }, (_, i) => ({ title: 'Paper ' + i + ' ' + 'x'.repeat(2000), authors: 'D. Majumdar, A. B', year: String(1990 + (i % 40)), venue: 'V', status: 'published' }));
  big.projects = Array.from({ length: 400 }, (_, i) => ({ title: 'P' + i, description: 'd'.repeat(5000), academic: i % 2 === 0 }));
  const t0 = performance.now();
  const html = renderMain(big);
  assert(performance.now() - t0 < 2500, 'too slow');
  assert(html.includes('Show 795 more'));
});
await test('unicode, emoji and RTL text pass through intact', () => {
  const d = structuredClone(data);
  d.research[0].title = 'ক্রস-চেইন সেতু 🔐 جسر — naïve café';
  assert(renderMain(d).includes('ক্রস-চেইন সেতু 🔐 جسر — naïve café'));
});
await test('papers: numeric year, missing year, repeated status in venue', () => {
  const html = renderMain({ research: [{ title: 'A', year: 2024, authors: 'X', venue: 'IEEE 2024' }, { title: 'B', authors: 'X' }, { title: 'C', year: '2025', status: 'preprint', publication: 'Preprint, arXiv', authors: 'D. Majumdar' }] });
  assert(html.includes('<strong>D. Majumdar</strong>'));
  assert(!html.includes('preprint · Preprint'), 'status duplicated');
  cleanOutput(html, 'papers');
});
await test('margin note: missing word keeps the quote, present word wires the trigger', () => {
  const miss = renderMain({ researchInterests: { statement: 'No quoted word here.' } });
  assert(miss.includes('No quoted word here.') && !miss.includes('assume-trigger'));
  const hit = renderMain({ classic: { marginNoteWord: 'trust' }, researchInterests: { statement: 'I stop at “trust” always.' } });
  assert(hit.includes('assume-trigger') && hit.includes('“trust”'));
  const tricky = renderMain({ classic: { marginNoteWord: 'a&b' }, researchInterests: { statement: 'x “a&b” y' } });
  assert(tricky.includes('assume-trigger'));
});
await test('education: Dr. and initials never split a line; scholarship is marked', () => {
  const html = renderMain({ education: [{ institution: 'I', details: 'Supervisor: Dr. Suryakanth V. Gangashetty. Scholarship: SII Scholar.' }] });
  assert(html.includes('Dr. Suryakanth V. Gangashetty') && html.includes('edu-scholar'));
});
await test('news: items without text are skipped, no empty notch', () => {
  assert(!renderMain({ classic: { news: [{ date: '2026' }] } }).includes('latest-notch'));
});

// ───────────────────────── generated pages ─────────────────────────
group('Generated pages');
const index = await read('index.html');
const nerd = await read('nerd.html');
await test('index.html: no leftover placeholders, ids unique', () => {
  assert(!/{{\w+}}/.test(index));
  const ids = [...index.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, new Set(ids).size);
});
await test('index.html: every in-page link target exists (including desk thoughts)', () => {
  const ids = new Set([...index.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of index.matchAll(/(?:href|data-href)="#([^"]+)"/g)) assert(ids.has(m[1]), `#${m[1]} has no target`);
});
await test('index.html: canonical, og:image and JSON-LD come from the data', () => {
  const site = (data.personal.siteUrl || '').replace(/\/?$/, '/');
  assert(index.includes(`rel="canonical" href="${site}"`));
  assert(index.includes('property="og:image" content="' + site + String(data.personal.ogImage).replace(/^\.?\//, '')));
  const ld = JSON.parse(index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.name, data.personal.name);
});
await test('nerd.html: JSON-LD is valid and in sync with the data', () => {
  const ld = JSON.parse(nerd.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.name, data.personal.name);
  assert.equal(ld.alternateName, data.personal.alias);
  assert(ld.sameAs.length >= 1);
});
await test('nerd.html: asset hashes match file contents', async () => {
  for (const m of nerd.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)\?v=([0-9a-f]+)"/g)) {
    const h = createHash('sha256').update(await readFile(path.join(root, m[1]))).digest('hex').slice(0, 10);
    assert.equal(m[2], h, `${m[1]} hash is stale, run npm run build`);
  }
});
await test('nerd.html: every local script, style and image exists', async () => {
  for (const m of nerd.matchAll(/(?:src|href)="((?:js|css|images)\/[^"?]+)/g)) await access(path.join(root, m[1]));
});
await test('every JS file parses', () => {
  for (const f of ['js/main.js', 'js/data-loader.js', 'js/nerd-motion.js', 'js/mode-switch.js', 'js/portfolio.js', 'js/editor-core.js']) {
    execFileSync(process.execPath, ['--check', path.join(root, f)]);
  }
});
await test('desk thought slots are valid and unique', () => {
  const slots = (data.classic.deskThoughts || []).map((t) => t.slot);
  assert.equal(slots.length, new Set(slots).size, 'duplicate slot');
  for (const s of slots) assert(['ai', 'audit', 'chain', 'lock', 'shield'].includes(s), s);
});

// ───────────────────────── editor logic (js/editor-core.js) ─────────────────────────
group('Editor core (simpleedit logic)');
const ctx = vm.createContext({ console });
vm.runInContext(await read('js/editor-core.js'), ctx);
const E = ctx;
const j = (x) => JSON.stringify(x);

await test('getPath / setPath / deletePath basics, including arrays and missing parents', () => {
  const o = {};
  E.setPath(o, 'a.b.0.c', 5);
  assert.equal(j(o), '{"a":{"b":[{"c":5}]}}');
  assert.equal(E.getPath(o, 'a.b.0.c'), 5);
  assert.equal(E.getPath(o, 'a.x.y.z'), undefined);
  assert.equal(E.getPath(null, 'a'), undefined);
  E.deletePath(o, 'a.b.0');
  assert.equal(j(o), '{"a":{"b":[]}}');
  E.deletePath(o, 'nope.deeper.still');
  E.deletePath(null, 'x');
});
await test('prototype pollution is blocked', () => {
  vm.runInContext("setPath({}, '__proto__.polluted', 1); setPath({}, 'constructor.prototype.polluted2', 1); setPath({}, 'a.__proto__.p3', 1);", ctx);
  assert.equal(vm.runInContext('({}).polluted', ctx), undefined);
  assert.equal(vm.runInContext('({}).polluted2', ctx), undefined);
  assert.equal(vm.runInContext('({}).p3', ctx), undefined);
  assert.equal(E.getPath({}, '__proto__.toString'), undefined);
});
await test('clone is deep and tolerates undefined', () => {
  const a = { x: [1, { y: 2 }] };
  const b = E.clone(a); b.x[1].y = 9;
  assert.equal(a.x[1].y, 2);
  assert.equal(j(E.clone(undefined)), '{}');
});
await test('esc escapes quotes and angle brackets, join skips blanks', () => {
  assert.equal(E.esc(`<a href="x" onclick='y'>&`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;');
  assert.equal(E.esc(null), '');
  assert.equal(E.join('a', '', null, 'b'), 'a.b');
});
await test('base64 round-trips unicode, emoji and large files', () => {
  const text = JSON.stringify({ t: 'ক্রস 🔐 café — “quotes”', big: 'x'.repeat(200000) });
  vm.runInContext('globalThis.btoa = (s) => Buffer.from(s, "binary").toString("base64"); globalThis.atob = (s) => Buffer.from(s, "base64").toString("binary");', Object.assign(ctx, { Buffer, TextEncoder, TextDecoder }));
  assert.equal(E.b64decodeUtf8(E.b64encodeUtf8(text)), text);
  assert.equal(E.b64decodeUtf8('aGk=\n'), 'hi');
});
await test('isValidUrl accepts real links, rejects script-ish and spaced input', () => {
  for (const ok of ['', 'https://a.b/c?d=1#e', 'http://x.y', 'mailto:a@b.c', 'CV.pdf', './images/a.ico', '#research']) assert(E.isValidUrl(ok), ok);
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'not a url', 'ftp://x', 'https://a b']) assert(!E.isValidUrl(bad), bad);
});
await test('sanitizePreviewHtml keeps formatting, drops scripts, handlers and bad links', () => {
  const out = E.sanitizePreviewHtml(`<strong>a</strong><script>x</script><em onclick="y">b</em><a href="javascript:z">c</a><a href="https://ok.dev/p?q=1">d</a><img src=x onerror=1>`);
  assert(out.includes('<strong>a</strong>') && out.includes('<em>b</em>'));
  assert(!/script|onclick|javascript|<img/i.test(out));
  assert(out.includes('href="https://ok.dev/p?q=1"'));
});

group('Editor core: change detection');
const base = { research: [{ title: 'A', year: '2024' }, { title: 'B', year: '2023' }, { title: 'C', year: '2022' }], honors: ['x', 'y'], n: 1 };
const d = (next, from = base) => E.diffPaths(from, next);
await test('identical data has no changes', () => assert.equal(d(structuredClone(base)).length, 0));
await test('editing one field is one change at the right path', () => {
  const n = structuredClone(base); n.research[1].year = '2020';
  const r = d(n); assert.equal(r.length, 1); assert.equal(r[0].path, 'research.1.year');
});
await test('prepending an item is ONE change (not one per shifted index)', () => {
  const n = structuredClone(base); n.research.unshift({ title: 'New', year: '2026' });
  const r = d(n); assert.equal(r.length, 1); assert(r[0].added && r[0].path === 'research.0');
});
await test('removing an item is one change', () => {
  const n = structuredClone(base); n.research.splice(1, 1);
  const r = d(n); assert.equal(r.length, 1); assert.equal(r[0].revertTarget, 'research');
});
await test('reordering reports a reorder, not a rewrite', () => {
  const n = structuredClone(base); n.research.reverse();
  const r = d(n); assert.equal(r.length, 1); assert.equal(r[0].to, 'Reordered list');
});
await test('add + edit together are two changes', () => {
  const n = structuredClone(base); n.research.unshift({ title: 'New' }); n.research[2].year = '1999';
  assert.equal(d(n).length, 2);
});
await test('primitive arrays, null and type changes are handled', () => {
  const a = structuredClone(base); a.honors.push('z'); assert.equal(d(a).length, 1);
  const b = structuredClone(base); b.n = null; assert.equal(d(b).length, 1);
  const c = structuredClone(base); c.research = 'oops'; assert.equal(d(c).length, 1);
  assert.equal(E.diffPaths(undefined, undefined).length, 0);
  assert.equal(E.diffPaths({}, { a: undefined }).length, 0);
});
await test('empty array to full array and back', () => {
  assert.equal(E.diffPaths({ a: [] }, { a: [{ title: 'x' }, { title: 'y' }] }).length, 2);
  assert.equal(E.diffPaths({ a: [{ title: 'x' }] }, { a: [] }).length, 1);
});
await test('items with no title still diff by identity', () => {
  const r = E.diffPaths({ a: [{ q: 1 }] }, { a: [{ q: 0 }, { q: 1 }] });
  assert.equal(r.length, 1); assert(r[0].added);
});

group('Editor core: BibTeX import');
const bib = (s) => E.parseBibtex(s);
await test('IEEE-style entry', () => {
  const p = bib(`@inproceedings{x, author={Durjoy Majumdar and Ankur Jain and Somanath Tripathy}, title={Broken {Logic} or Stolen Keys?}, booktitle={IEEE S\\&P}, year={2026}, doi={10.1109/abc.2026.1}}`);
  assert.equal(p.authors, 'D. Majumdar, A. Jain, S. Tripathy');
  assert.equal(p.title, 'Broken Logic or Stolen Keys?');
  assert.equal(p.year, '2026'); assert.equal(p.doi, '10.1109/abc.2026.1');
  assert.equal(p.url, 'https://doi.org/10.1109/abc.2026.1'); assert.equal(p.status, 'published'); assert.equal(p.academic, true);
});
await test('"Last, First" authors, quoted values, multi-line, doi URL, month', () => {
  const p = bib(`@article{k,\n  author = "Majumdar, Durjoy Kumar and Smith, J.",\n  title = "Quoted title",\n  journal = "IEEE Access",\n  year = 2025,\n  month = jan,\n  doi = {https://doi.org/10.1/xyz}\n}`);
  assert.equal(p.authors, 'D. K. Majumdar, J. Smith');
  assert.equal(p.doi, '10.1/xyz'); assert.equal(p.year, '2025'); assert.equal(p.title, 'Quoted title');
});
await test('preprint detection and missing optional fields', () => {
  assert.equal(bib('@misc{a, title={T}, author={A B}, howpublished={arXiv preprint}, year={2024}}').status, 'preprint');
  const p = bib('@misc{a, title={Only a title}}'); assert(p.authors && p.year);
});
await test('garbage never throws and returns null', () => {
  for (const g of ['', '   ', 'hello', '@', '@article{', '@article{k,', '@article{k, = =, ,}', '{{{{', null, undefined, '@a{b,title={unbalanced {brace}']) {
    assert.doesNotThrow(() => bib(g));
  }
  assert.equal(bib('hello world'), null);
  assert.equal(bib(''), null);
});
await test('huge input stays fast', () => {
  const t0 = performance.now();
  bib('@article{k, title={' + 'a'.repeat(300000) + '}, author={A B}, year={2020}}');
  assert(performance.now() - t0 < 1500);
});

// ───────────────────────── CV generator ─────────────────────────
group('CV generator');
const tmp = await mkdtemp(path.join(tmpdir(), 'cvtest-'));
const runCv = async (input) => {
  const inFile = path.join(tmp, 'in.json'), outFile = path.join(tmp, 'out.tex');
  await writeFile(inFile, JSON.stringify(input));
  execFileSync(process.execPath, [path.join(root, 'scripts/build-cv.mjs')], { env: { ...process.env, PORTFOLIO_DATA: inFile, CV_OUT: outFile }, stdio: 'pipe' });
  return readFile(outFile, 'utf8');
};
await test('real data produces a complete document', async () => {
  const tex = await runCv(data);
  assert(tex.includes('\\begin{document}') && tex.includes('\\end{document}'));
  for (const s of ['Publications', 'Education', 'Research Experience', 'Honours and Awards']) assert(tex.includes(`\\section{${s}}`), s);
  cleanOutput(tex.replace(/\\undefined/g, ''), 'cv');
});
await test('minimal data does not crash', async () => {
  const tex = await runCv({ personal: { name: 'Solo' } });
  assert(tex.includes('Solo') && tex.includes('\\end{document}'));
});
await test('LaTeX special characters are escaped everywhere they appear', async () => {
  const nasty = 'R&D 100% #1 _x_ {y} ~z ^w \\ $5';
  const tex = await runCv({ personal: { name: nasty }, cv: { headline: nasty, interests: nasty }, research: [{ title: nasty, authors: nasty, venue: nasty, year: '2026', status: 'published' }], projects: [{ title: nasty, description: nasty, academic: true }], experience: [{ title: nasty, company: nasty, kind: 'research', responsibilities: [nasty] }] });
  const body = tex.slice(tex.indexOf('\\begin{document}'));
  assert(!/(^|[^\\])&(?!\s*#3)/.test(body.replace(/\\&/g, '')), 'unescaped &');
  assert(!/(^|[^\\])%(?!\s)/.test(body.replace(/\\%/g, '').replace(/^%.*$/gm, '')), 'unescaped %');
  assert(body.includes('R\\&D 100\\% \\#1 \\_x\\_ \\{y\\} \\textasciitilde{}z \\textasciicircum{}w \\textbackslash{} \\$5'));
});
await test('keywords come from the data', async () => {
  const tex = await runCv({ personal: { name: 'K' }, cv: { keywords: ['zero knowledge', 'MEV'] } });
  assert(tex.includes('zero knowledge') && tex.includes('MEV'));
});

// ───────────────────────── editor coverage ─────────────────────────
group('Editor coverage');
const editor = await read('simpleedit.html');
await test('simpleedit loads its core script before the app script', () => {
  const core = editor.indexOf('src="js/editor-core.js"');
  assert(core > 0 && core < editor.indexOf('Portfolio Publishing Desk'));
});
await test('every field in the data file can be edited in simpleedit (no code edits needed)', () => {
  const leaves = new Set();
  (function walk(v, p) {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, p));
    if (v && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => walk(x, p ? `${p}.${k}` : k));
    leaves.add(p);
  })(data, '');
  // derived or auto-synced values: kept consistent by the editor itself
  const derived = new Set(['research.type', 'footer.text']);
  const missing = [...leaves].filter((leaf) => {
    if (derived.has(leaf)) return false;
    const parts = leaf.split('.');
    for (let n = 1; n <= Math.min(3, parts.length); n++) {
      const tail = parts.slice(-n).join('.');
      if (editor.includes(`'${tail}'`)) return false;
    }
    return true;
  });
  assert.equal(missing.length, 0, 'not editable in simpleedit: ' + missing.join(', '));
});
await test('editor has no leftover references to removed helpers or flags', () => {
  for (const dead of ['showCyberArena', 'showScratchpad', 'data-whisper']) assert(!editor.includes(dead), dead);
});
await test('simpleedit has no read-only / offline mode', () => {
  for (const gone of ['readOnly', 'offline-btn', 'read-only', 'Read-only', 'preserveLocal', 'signInFromApp']) assert(!editor.includes(gone), gone);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log('\nFailures:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
