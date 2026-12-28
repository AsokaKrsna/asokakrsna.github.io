// Pre-renders the portfolio from data/portfolio-data.json.
// Run: node scripts/build.mjs        (also runs in .github/workflows/build.yml on every push)
//   index.html  ← templates/academic.html + js/academic-render.js
//   nerd.html   ← asset hashes, JSON-LD, canonical/og tags and mode-switch identity are re-stamped
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { renderMain, pageMeta, normalize, esc } from '../js/academic-render.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = JSON.parse(await readFile(path.join(root, 'data/portfolio-data.json'), 'utf8'));
const data = normalize(raw);
const template = await readFile(path.join(root, 'templates/academic.html'), 'utf8');

const p = data.personal;
const siteUrl = (p.siteUrl || 'https://asokakrsna.github.io/').replace(/\/?$/, '/');
const absolute = (rel) => (/^https?:/i.test(rel || '') ? rel : siteUrl + String(rel || '').replace(/^\.?\//, ''));
const host = new URL(siteUrl).host;
const handle = String(p.name || 'guest').split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'guest';
const ssh = `${handle}@${host}`;
const institution = (data.education[0] && data.education[0].institution) || '';

const jobTitle = data.classic.role || p.title || '';
const sameAs = data.socialLinks.filter((s) => s.academic !== false && s.url).map((s) => s.url);
const jsonld = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: p.name,
  alternateName: p.alias,
  url: siteUrl,
  image: absolute(p.profileImage),
  jobTitle,
  ...(institution ? { affiliation: { '@type': 'CollegeOrUniversity', name: institution } } : {}),
  sameAs,
};
const jsonldText = JSON.stringify(jsonld).replace(/</g, '\\u003c');

const { title, description } = pageMeta(data);
const main = renderMain(data);
const hash = createHash('sha256');
for (const file of ['css/academic.css', 'js/portfolio.js', 'js/academic-render.js']) {
  hash.update(await readFile(path.join(root, file)));
}

const f = data.footer;
const footerParts = [f.classicText || p.name, f.copyright, f.lastUpdated && `Last updated ${f.lastUpdated}`].filter(Boolean);
const footer = footerParts.map((t) => `<span>${esc(t)}</span>`).join('\n      ');

const common = {
  V: hash.digest('hex').slice(0, 10),
  TITLE: esc(title),
  DESCRIPTION: esc(description),
  NAME: esc(p.name),
  ALIAS: esc(p.alias),
  SITEURL: esc(siteUrl),
  OGIMAGE: esc(absolute(p.ogImage || p.profileImage)),
  SSH: esc(ssh),
  FOOTER: footer,
  JSONLD: jsonldText,
  MAIN: main,
};
const html = template
  .replace(/{{(\w+)}}/g, (_, key) => (key in common ? common[key] : ''))
  .replace(/[ \t]+$/gm, '');
await writeFile(path.join(root, 'index.html'), html);
console.log('index.html', Buffer.byteLength(html), 'bytes');

// nerd.html: stamp asset hashes plus the metadata that cannot be filled in by JavaScript
const nerdPath = path.join(root, 'nerd.html');
let nerd = await readFile(nerdPath, 'utf8');
const linkRe = /(src|href)="((?:js|css)\/[^"?]+)(?:\?v=[^"]*)?"/g;
const files = [...new Set([...nerd.matchAll(linkRe)].map((m) => m[2]))];
const hashes = {};
for (const file of files) {
  hashes[file] = createHash('sha256').update(await readFile(path.join(root, file))).digest('hex').slice(0, 10);
}
nerd = nerd.replace(linkRe, (_, attr, file) => `${attr}="${file}?v=${hashes[file]}"`);

const nerdLd = {
  ...jsonld,
  ...(data.contact.emails[0] ? { email: 'mailto:' + data.contact.emails[0] } : {}),
};
nerd = nerd
  .replace(/(<script type="application\/ld\+json">)[\s\S]*?(<\/script>)/, `$1\n    ${JSON.stringify(nerdLd).replace(/</g, '\\u003c').replace(/\$/g, '$$$$')}\n    $2`)
  .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${esc(absolute(p.ogImage || p.profileImage))}$2`)
  .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${esc(siteUrl + 'nerd.html')}$2`)
  .replace(/<nav class="mode-switch[^>]*>/, (tag) => tag
    .replace(/ data-name="[^"]*"/, '').replace(/ data-ssh="[^"]*"/, '')
    .replace(/>$/, ` data-name="${esc(p.name)}" data-ssh="${esc(ssh)}">`));
await writeFile(nerdPath, nerd);
console.log(`nerd.html: stamped ${files.length} asset links + metadata`);
