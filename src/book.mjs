import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { homedir } from 'node:os';

export const KINDS = ['law', 'case', 'lens', 'knowledge', 'reference'];
export const LINK_TYPES = ['derived_from', 'example_of', 'related', 'supersedes', 'superseded_by', 'amends', 'exception_to', 'contradicts'];
export const FORCES = ['never', 'always', 'default', 'maybe', 'spec'];
export const BASES = ['taste', 'consensus', 'both'];
export const ROLES = { personal: 1, team: .9, pack: .75 };
export const KIND_DIR = { law: 'laws', case: 'cases', lens: 'lenses', knowledge: 'knowledge', reference: 'references' };

const REGISTRY = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'larp', 'books.json');

export function readRegistry() {
  return existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : { books: [] };
}
export function writeRegistry(reg) {
  mkdirSync(dirname(REGISTRY), { recursive: true });
  writeFileSync(REGISTRY, JSON.stringify(reg, null, 2) + '\n');
}
export const registryPath = () => REGISTRY;

export function findBookRoot(from = process.cwd()) {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, 'larp.json'))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function openBook(root, role = 'personal') {
  const config = JSON.parse(readFileSync(join(root, 'larp.json'), 'utf8'));
  const nervesPath = join(root, 'nerves.json');
  const nerves = existsSync(nervesPath) ? JSON.parse(readFileSync(nervesPath, 'utf8')) : {};
  return { root, role, config, nerves, name: config.name || root.split('/').pop() };
}

// The books a command reads: --book wins; otherwise the book you are standing in plus every registered book.
// The first is the "home" book, where new atoms are written.
export function resolveBooks({ book } = {}) {
  if (book) return [openBook(resolve(book.replace(/^~/, homedir())))];
  const here = findBookRoot();
  const reg = readRegistry().books.filter((b) => existsSync(join(b.path, 'larp.json')));
  const list = [];
  if (here) list.push(openBook(here, reg.find((b) => resolve(b.path) === here)?.as || 'personal'));
  for (const b of reg) if (!list.some((x) => x.root === resolve(b.path))) list.push(openBook(resolve(b.path), b.as));
  list.sort((a, b) => (a.root === here ? -1 : b.root === here ? 1 : ROLES[b.role] - ROLES[a.role]));
  return list;
}

// ---------- atoms ----------
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : n.endsWith('.md') && n !== 'TEMPLATE.md' ? [p] : [];
  });
}
const parseValue = (v) => {
  v = v.trim();
  if (v.startsWith('[') && v.endsWith(']')) return v.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  if (v.startsWith('"') && v.endsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  return v.replace(/^'|'$/g, '');
};
export function parseAtom(path) {
  const text = readFileSync(path, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${path}: no header`);
  const meta = { links: {} };
  let inLinks = false;
  for (const line of m[1].split('\n')) {
    if (!line.trim()) continue;
    if (/^links:\s*$/.test(line)) { inLinks = true; continue; }
    const nested = line.match(/^\s+(\w+):\s*(.*)$/);
    if (inLinks && nested) { meta.links[nested[1]] = parseValue(nested[2]); continue; }
    inLinks = false;
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = parseValue(kv[2]);
  }
  for (const t of LINK_TYPES) meta.links[t] ??= [];
  meta.keywords ??= []; meta.projects ??= [];
  return { ...meta, body: m[2].replace(/<!--[\s\S]*?-->/g, '').trim(), path };
}
const list = (a) => `[${(a || []).join(', ')}]`;
const scalar = (v) => (/[:#\[\]{}"]/.test(String(v)) ? JSON.stringify(String(v)) : v);
export function serialise(a) {
  const head = [
    `id: ${a.id}`, `kind: ${a.kind}`, `title: ${scalar(a.title)}`,
    a.domain ? `domain: ${a.domain}` : null, `status: ${a.status}`, a.since ? `since: ${a.since}` : null,
    `keywords: ${list(a.keywords)}`, `projects: ${list(a.projects)}`,
    a.force ? `force: ${a.force}` : null, a.scope ? `scope: ${scalar(a.scope)}` : null, a.basis ? `basis: ${a.basis}` : null,
    a.confidence ? `confidence: ${a.confidence}` : null, a.sources?.length ? `sources: ${list(a.sources)}` : null,
    a.legacy ? `legacy: ${JSON.stringify(String(a.legacy))}` : null,
    'links:', ...LINK_TYPES.map((t) => `  ${t}: ${list(a.links?.[t])}`),
  ].filter((x) => x != null);
  return `---\n${head.join('\n')}\n---\n\n${a.body.trim()}\n`;
}

export function loadAtoms(books) {
  const atoms = [];
  for (const book of books) for (const p of walk(join(book.root, 'atoms'))) atoms.push({ ...parseAtom(p), book });
  const multi = books.length > 1;
  for (const a of atoms) a.ref = multi ? `${a.book.name}:${a.id}` : a.id;
  const byId = new Map();
  for (const a of atoms) { byId.set(a.ref, a); if (!byId.has(a.id)) byId.set(a.id, a); }
  return { atoms, byId };
}

export function slugify(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim().split(/\s+/).slice(0, 8).join('-');
}
export const rel = (book, p) => relative(book.root, p);
