// Pre-renders the portfolio from data/portfolio-data.json.
// Run: node scripts/build.mjs        (also runs in .github/workflows/build.yml on every push)
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { renderMain, pageMeta, esc } from '../js/academic-render.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(await readFile(path.join(root, 'data/portfolio-data.json'), 'utf8'));
const template = await readFile(path.join(root, 'templates/academic.html'), 'utf8');

const { title, description } = pageMeta(data);
const p = data.personal || {};
const jsonld = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: p.name,
  alternateName: p.alias,
  url: 'https://asokakrsna.github.io/',
  image: 'https://asokakrsna.github.io/' + (p.profileImage || ''),
  jobTitle: (data.classic && data.classic.role) || p.title,
  affiliation: { '@type': 'CollegeOrUniversity', name: 'Indian Institute of Technology Patna' },
  sameAs: (data.socialLinks || []).filter((s) => s.academic !== false).map((s) => s.url),
};

const main = renderMain(data);
const hash = createHash('sha256');
for (const file of ['css/academic.css','js/portfolio.js','js/academic-render.js']) {
  hash.update(await readFile(path.join(root,file)));
}
const common = {
  V:hash.digest('hex').slice(0,10), TITLE:esc(title), DESCRIPTION:esc(description),
  NAME:esc(p.name), PHOTO:esc(p.profileImage), ALIAS:esc(p.alias),
  JSONLD:JSON.stringify(jsonld).replace(/</g,'\\u003c'), MAIN:main
};
const html = template.replace(/{{(\w+)}}/g,(_,key)=>common[key]).replace(/[ \t]+$/gm,'');
await writeFile(path.join(root,'index.html'),html);
console.log('index.html',Buffer.byteLength(html),'bytes');

// Stamp each local css/js link in nerd.html with a hash of the file it points to
const nerdPath = path.join(root, 'nerd.html');
let nerd = await readFile(nerdPath, 'utf8');
const linkRe = /(src|href)="((?:js|css)\/[^"?]+)(?:\?v=[^"]*)?"/g;
const files = [...new Set([...nerd.matchAll(linkRe)].map((m) => m[2]))];
const hashes = {};
for (const f of files) {
  hashes[f] = createHash('sha256').update(await readFile(path.join(root, f))).digest('hex').slice(0, 10);
}
nerd = nerd.replace(linkRe, (_, attr, f) => `${attr}="${f}?v=${hashes[f]}"`);
await writeFile(nerdPath, nerd);
console.log(`nerd.html: stamped ${files.length} asset links`);
