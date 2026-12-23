import { realpathSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { basename, join, dirname, resolve, relative } from 'node:path';
import { homedir } from 'node:os';
import { ROLES } from './book-roles.mjs';

export const KINDS = ['law', 'case', 'lens', 'knowledge', 'reference'];
export const LINK_TYPES = ['derived_from', 'example_of', 'related', 'supersedes', 'superseded_by', 'amends', 'exception_to', 'contradicts'];
export const FORCES = ['never', 'always', 'default', 'maybe', 'spec'];
export const BASES = ['taste', 'consensus', 'both'];
export { ROLES } from './book-roles.mjs';
export const KIND_DIR = { law: 'laws', case: 'cases', lens: 'lenses', knowledge: 'knowledge', reference: 'references' };

const CONFIG_HOME = process.env.XDG_CONFIG_HOME || (process.platform === 'win32' ? process.env.APPDATA || join(homedir(), 'AppData', 'Roaming') : join(homedir(), '.config'));
const DATA_HOME = process.env.XDG_DATA_HOME || (process.platform === 'win32' ? process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local') : join(homedir(), '.local', 'share'));
const REGISTRY = join(CONFIG_HOME, 'grimlaw', 'books.json');
export const STATE_DIR = join(DATA_HOME, 'grimlaw');
export const PACKS_DIR = join(DATA_HOME, 'grimlaw', 'packs');

export function readRegistry() {
  return existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : { books: [] };
}
export function writeRegistry(reg) {
  mkdirSync(dirname(REGISTRY), { recursive: true });
  writeFileSync(REGISTRY, JSON.stringify(reg, null, 2) + '\n');
}
// The same folder can be reached by more than one path: through a link, or a short name on Windows.
const real = (p) => { try { return realpathSync.native(p); } catch { return resolve(p); } };
export const same = (a, b) => !!a && !!b && (resolve(a) === resolve(b) || real(a) === real(b));
export const registryPath = () => REGISTRY;

export function findBookRoot(from = process.cwd()) {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, 'grimlaw.json'))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function openBook(root, role = 'personal', skip = []) {
  const config = JSON.parse(readFileSync(join(root, 'grimlaw.json'), 'utf8'));
  const nervesPath = join(root, 'nerves.json');
  const nerves = existsSync(nervesPath) ? JSON.parse(readFileSync(nervesPath, 'utf8')) : {};
  return { root, role, skip, config, nerves, name: config.name || basename(root) };
}

// The books a command reads: --book wins; otherwise the book you are standing in plus every registered book
// you have not switched off. The first is the "home" book, where new atoms are written.
export function resolveBooks({ book, stack } = {}) {
  const only = book && resolve(book.replace(/^~/, homedir()));
  if (only && !stack) return [openBook(only)];
  const here = only || findBookRoot();
  const reg = readRegistry().books.filter((b) => existsSync(join(b.path, 'grimlaw.json')));
  const list = [];
  if (here) list.push(openBook(here, reg.find((b) => same(b.path, here))?.as || 'personal'));
  for (const b of reg) if (!b.off && !list.some((x) => same(x.root, b.path))) list.push(openBook(resolve(b.path), b.as, b.skip));
  list.sort((a, b) => (a.root === here ? -1 : b.root === here ? 1 : ROLES[b.role] - ROLES[a.role]));
  return list;
}

// ---------- atoms ----------
export function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : n.endsWith('.md') && n !== 'TEMPLATE.md' ? [p] : [];
  });
}
// ---------- header: a small, strict subset of YAML ----------
// scalars (plain, "double" or 'single' quoted), inline lists [a, "b, c"], block lists (- item),
// and one nested map (links:). Comments (# …) outside quotes are ignored.
function splitInline(src) {
  const out = []; let cur = '', q = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { cur += c; if (c === '\\' && q === '"') { cur += src[++i] ?? ''; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === ',') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (q) throw new Error(`unclosed quote in [${src}]`);
  if (cur.trim() || out.length) out.push(cur);
  return out.map((x) => unquote(x.trim())).filter((x) => x !== '');
}
function stripComment(v) {
  let q = null;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(v[i - 1]))) return v.slice(0, i);
  }
  return v;
}
function unquote(v) {
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) return JSON.parse(v);
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}
function parseValue(raw) {
  const v = stripComment(raw).trim();
  if (v.startsWith('[')) {
    if (!v.endsWith(']')) throw new Error(`unclosed list: ${v}`);
    return splitInline(v.slice(1, -1));
  }
  return unquote(v);
}
export function parseHeader(src, where = 'header') {
  const meta = {};
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const kv = line.match(/^([A-Za-z_][\w-]*):(?:\s+(.*)|\s*)$/);
    if (!kv) throw new Error(`${where}: can't read line ${i + 1}: ${line}`);
    const [, key, rest = ''] = kv;
    if (rest.trim()) { meta[key] = parseValue(rest); continue; }
    // block: nested map or block list
    const block = [];
    while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || !lines[i + 1].trim())) block.push(lines[++i]);
    const items = block.filter((l) => l.trim() && !/^\s*#/.test(l));
    if (items.length && items.every((l) => /^\s+-\s/.test(l))) meta[key] = items.map((l) => parseValue(l.replace(/^\s+-\s/, '')));
    else {
      const map = {};
      for (const l of items) {
        const m = l.match(/^\s+([A-Za-z_][\w-]*):(?:\s+(.*)|\s*)$/);
        if (!m) throw new Error(`${where}: can't read "${l.trim()}" under ${key}`);
        map[m[1]] = m[2] ? parseValue(m[2]) : [];
      }
      meta[key] = map;
    }
  }
  return meta;
}
export function parseAtom(path) {
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n([\s\S]*))?$/);
  if (!m) throw new Error(`${path}: no header (the file must start with a --- block)`);
  const meta = parseHeader(m[1], path);
  meta.links = typeof meta.links === 'object' && !Array.isArray(meta.links) ? meta.links : {};
  for (const t of LINK_TYPES) meta.links[t] = [].concat(meta.links[t] ?? []);
  for (const k of ['keywords', 'projects', 'sources']) if (meta[k] != null) meta[k] = [].concat(meta[k]);
  meta.keywords ??= []; meta.projects ??= [];
  for (const k of ['id', 'kind', 'title', 'status']) if (meta[k] != null) meta[k] = String(meta[k]);
  return { ...meta, body: (m[2] || '').replace(/<!--[\s\S]*?-->/g, '').trim(), path };
}
const needsQuote = (v) => v === '' || /^[\s"'\[\]{}>|*&!%@`#-]|[:#,\[\]]|\s$/.test(v) || /^(true|false|null|yes|no|~|\d[\d.eE+-]*)$/i.test(v);
const scalar = (v) => (needsQuote(String(v)) ? JSON.stringify(String(v)) : String(v));
const list = (a) => `[${(a || []).map((x) => (needsQuote(String(x)) || String(x).includes(' ') && /[,]/.test(String(x)) ? JSON.stringify(String(x)) : String(x))).join(', ')}]`;
export function serialise(a) {
  const head = [
    `id: ${a.id}`, `kind: ${a.kind}`, `title: ${scalar(a.title)}`,
    a.domain ? `domain: ${a.domain}` : null, `status: ${a.status}`, a.since ? `since: ${a.since}` : null,
    `keywords: ${list(a.keywords)}`, `projects: ${list(a.projects)}`,
    a.by ? `by: ${scalar(a.by)}` : null,
    a.force ? `force: ${a.force}` : null, a.scope ? `scope: ${scalar(a.scope)}` : null, a.basis ? `basis: ${a.basis}` : null,
    a.confidence ? `confidence: ${a.confidence}` : null, a.sources?.length ? `sources: ${list(a.sources)}` : null,
    a.legacy ? `legacy: ${JSON.stringify(String(a.legacy))}` : null,
    'links:', ...LINK_TYPES.map((t) => `  ${t}: ${list(a.links?.[t])}`),
  ].filter((x) => x != null);
  return `---\n${head.join('\n')}\n---\n\n${a.body.trim()}\n`;
}

export function loadAtoms(books) {
  const atoms = [];
  for (const book of books) for (const p of walk(join(book.root, 'atoms'))) { const a = parseAtom(p); if (!book.skip?.includes(a.id)) atoms.push({ ...a, book }); }
  const multi = books.length > 1;
  for (const a of atoms) a.ref = multi ? `${a.book.name}:${a.id}` : a.id;
  const byId = new Map();
  for (const a of atoms) { byId.set(`${a.book.name}:${a.id}`, a); if (!byId.has(a.id)) byId.set(a.id, a); }
  return { atoms, byId };
}

export function slugify(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '').normalize('NFC').trim().split(/\s+/).slice(0, 8).join('-').slice(0, 60);
}
export const slugOf = (title) => slugify(title) || 'untitled';
export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
export const rel = (book, p) => relative(book.root, p);
