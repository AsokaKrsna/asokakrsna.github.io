// Pure helpers for the portfolio editor (simpleedit.html). No DOM, no network: unit-tested by scripts/check.mjs.
// Loaded as a classic script, so everything below is a global function.

/* ───────── Utilities ───────── */
function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function list(x) { return Array.isArray(x) ? x : []; }
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function safePath(path) { return String(path || '').split('.').every((k) => !UNSAFE_KEYS.has(k)); }
function stripTags(s) { return String(s ?? '').replace(/<[^>]*>/g, ''); }
function clone(o) { return JSON.parse(JSON.stringify(o ?? {})); }
function getPath(obj, path) {
  if (!path) return obj;
  if (!safePath(path)) return undefined;
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj, path, value) {
  if (!safePath(path)) return;
  const keys = path.split('.');
  let cur = obj;
  keys.slice(0, -1).forEach((k, i) => {
    if (cur[k] == null) cur[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    cur = cur[k];
  });
  cur[keys[keys.length - 1]] = value;
}
function deletePath(obj, path) {
  if (!safePath(path)) return;
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur == null) return;
    cur = cur[keys[i]];
  }
  if (cur == null) return;
  const last = keys[keys.length - 1];
  if (Array.isArray(cur) && /^\d+$/.test(last)) cur.splice(Number(last), 1);
  else delete cur[last];
}
function join(...parts) { return parts.filter((p) => p !== '' && p != null).join('.'); }
function b64encodeUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decodeUtf8(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function isValidUrl(u) { return !u || /^(https?:\/\/|mailto:|tel:)\S+$/i.test(u) || /^[\w./#?=&-]+$/.test(u); }
function sanitizePreviewHtml(html) {
  return String(html ?? '').replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name, attrs) => {
    const n = name.toLowerCase();
    if (!['a', 'em', 'strong', 'i', 'b', 'br', 'code'].includes(n)) return '';
    if (tag.startsWith('</')) return `</${n}>`;
    if (n === 'a') {
      const m = attrs.match(/href\s*=\s*"([^"]*)"/i) || attrs.match(/href\s*=\s*'([^']*)'/i);
      const href = m && /^(https?:|mailto:|\/|#)/i.test(m[1]) ? m[1] : '';
      return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">` : '<a>';
    }
    return `<${n}>`;
  });
}

/* ───────── BibTeX Parser (for fast academic paper entry) ───────── */
function parseBibtex(raw) {
  const src = String(raw || '').trim();
  const head = src.match(/^@(\w+)\s*\{\s*([^,\s]*)\s*,/i);
  if (!head) return null;
  const entryType = head[1].toLowerCase();
  const body = src.slice(head[0].length).replace(/\}\s*$/, '');
  const fields = {};
  let i = 0;
  const len = body.length;
  while (i < len) {
    while (i < len && /[\s,]/.test(body[i])) i++;
    const kStart = i;
    while (i < len && /[a-zA-Z0-9_-]/.test(body[i])) i++;
    const key = body.slice(kStart, i).toLowerCase();
    while (i < len && /\s/.test(body[i])) i++;
    if (!key || body[i] !== '=') { i++; continue; }
    i++;
    while (i < len && /\s/.test(body[i])) i++;
    let val = '';
    if (body[i] === '{') {
      let depth = 0; i++;
      const vStart = i;
      while (i < len) {
        if (body[i] === '{') depth++;
        else if (body[i] === '}') { if (depth === 0) break; depth--; }
        i++;
      }
      val = body.slice(vStart, i);
      i++;
    } else if (body[i] === '"') {
      i++;
      const vStart = i;
      while (i < len && !(body[i] === '"' && body[i - 1] !== '\\')) i++;
      val = body.slice(vStart, i);
      i++;
    } else {
      const vStart = i;
      while (i < len && body[i] !== ',' && body[i] !== '\n') i++;
      val = body.slice(vStart, i).trim();
    }
    fields[key] = val.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  }
  if (!fields.title && !fields.author) return null;

  const formatAuthor = (name) => {
    const clean = name.trim();
    if (!clean) return '';
    let first = '', last = '';
    if (clean.includes(',')) {
      const parts = clean.split(',').map((s) => s.trim());
      last = parts[0];
      first = parts.slice(1).join(' ');
    } else {
      const parts = clean.split(/\s+/);
      last = parts.pop() || '';
      first = parts.join(' ');
    }
    const initials = first.split(/\s+/).filter(Boolean).map((p) => p.replace(/\.$/, '')[0].toUpperCase() + '.').join(' ');
    return [initials, last].filter(Boolean).join(' ');
  };

  const authors = fields.author
    ? fields.author.split(/\s+and\s+/i).map(formatAuthor).filter(Boolean).join(', ')
    : 'D. Majumdar';
  const venue = fields.booktitle || fields.journal || fields.howpublished || fields.publisher || '';
  const year = (fields.year || '').match(/\d{4}/)?.[0] || String(new Date().getFullYear());
  const doi = (fields.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  const url = fields.url || (doi ? `https://doi.org/${doi}` : '');
  const isPreprint = entryType === 'misc' || /arxiv|preprint|research square|biorxiv/i.test(venue + ' ' + (fields.eprint || ''));
  const status = isPreprint ? 'preprint' : 'published';
  const shortPub = venue.length > 44 ? venue.slice(0, 42).trim() : venue;

  return {
    title: fields.title || '',
    authors,
    venue,
    publication: shortPub ? `${shortPub}${year && !shortPub.includes(year) ? ' ' + year : ''}` : '',
    year,
    date: fields.month ? `${fields.month} ${year}` : year,
    status,
    type: status,
    doi,
    url,
    pdf: '',
    code: '',
    tldr: '',
    description: fields.abstract || '',
    yourRole: /^D\.\s*Majumdar\b/.test(authors) ? (authors.includes(',') ? 'Lead Author' : 'Sole Author') : 'Co-Author',
    impactArea: '',
    academic: true,
  };
}

/* ───────── Change detection ───────── */
function itemLabel(x) {
  if (x == null) return '';
  if (typeof x === 'string') return x.slice(0, 60);
  const raw = x.title || x.institution || x.organization || x.platform || x.category || x.name || x.label || x.text || '';
  return stripTags(raw).slice(0, 64) || 'Untitled';
}

function diffPaths(a, b, path = '', out = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  const isObj = (x) => x && typeof x === 'object';
  if (Array.isArray(a) && Array.isArray(b)) {
    const objs = a.every((x) => isObj(x) && !Array.isArray(x)) && b.every((x) => isObj(x) && !Array.isArray(x));
    if (objs && (a.length !== b.length || JSON.stringify(a.map(itemLabel)) !== JSON.stringify(b.map(itemLabel)))) {
      const usedA = new Set();
      const matchedB = new Map();
      // Match unchanged or edited items by identity so prepending/removing 1 item stays 1 diff
      b.forEach((itemB, ib) => {
        const exact = a.findIndex((itemA, ia) => !usedA.has(ia) && JSON.stringify(itemA) === JSON.stringify(itemB));
        if (exact !== -1) { usedA.add(exact); matchedB.set(ib, exact); }
      });
      b.forEach((itemB, ib) => {
        if (matchedB.has(ib)) return;
        const lbl = itemLabel(itemB);
        if (!lbl || lbl === 'Untitled') return;
        const byLbl = a.findIndex((itemA, ia) => !usedA.has(ia) && itemLabel(itemA) === lbl);
        if (byLbl !== -1) { usedA.add(byLbl); matchedB.set(ib, byLbl); }
      });
      let addedOrRemoved = false;
      const startLen = out.length;
      b.forEach((itemB, ib) => {
        if (!matchedB.has(ib)) {
          addedOrRemoved = true;
          out.push({ path: `${path}.${ib}`, added: true, from: undefined, to: `Added: ${itemLabel(itemB)}` });
        } else {
          const ia = matchedB.get(ib);
          if (JSON.stringify(a[ia]) !== JSON.stringify(itemB)) {
            diffPaths(a[ia], itemB, `${path}.${ib}`, out);
          }
        }
      });
      a.forEach((itemA, ia) => {
        if (!usedA.has(ia)) {
          addedOrRemoved = true;
          out.push({ path, revertTarget: path, from: `Removed: ${itemLabel(itemA)}`, to: undefined });
        }
      });
      if (!addedOrRemoved && out.length === startLen) {
        out.push({ path, revertTarget: path, from: 'Original order', to: 'Reordered list' });
      }
      return out;
    }
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) diffPaths(a[i], b[i], path ? `${path}.${i}` : String(i), out);
    return out;
  }
  if (isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    keys.forEach((k) => diffPaths(a[k], b[k], path ? `${path}.${k}` : k, out));
  } else {
    out.push({ path: path || '(root)', from: a, to: b });
  }
  return out;
}
