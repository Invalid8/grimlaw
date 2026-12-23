import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { PACKS_DIR, ROLES, findBookRoot, loadAtoms, openBook, readRegistry, same, slugify, writeRegistry } from './book.mjs';
import { compareAtoms, isSame } from './pack.mjs';

const HOME = homedir();
export const expand = (p) => resolve(p.trim().replace(/^~(?=$|[\\/])/, HOME));
export const tilde = (p) => (p === HOME || p.startsWith(HOME + sep) ? `~${p.slice(HOME.length)}` : p);
const isBook = (root) => existsSync(join(root, 'grimlaw.json'));
const roleOf = (as) => { if (!Object.hasOwn(ROLES, as)) throw new Error(`--as must be ${Object.keys(ROLES).join('|')}`); return as; };
const GIT_URL = /^(github:|gitlab:|https?:\/\/|file:\/\/|git@|ssh:\/\/)/;

export const bookTitle = (book) => (book.role === 'personal' && book.config.owner ? `${book.config.owner}’s grimoire` : book.name);

// Every book on this machine's list, plus the one the app was opened on, in reading order.
export function shelf(root) {
  const listed = readRegistry().books.map((b) => ({ ...b, path: resolve(b.path) })).filter((b) => isBook(b.path));
  if (root && !listed.some((b) => same(b.path, root))) listed.unshift({ path: root, as: 'personal' });
  const books = listed.map((b) => ({ ...openBook(b.path, b.as), muted: b.skip || [], source: b.source || '', read: !b.off }));
  books.sort((a, b) => ROLES[b.role] - ROLES[a.role]);
  for (const b of books) b.id = slugify(b.name) || 'book';
  const count = (id) => books.filter((b) => b.id === id).length;
  const twins = new Set(books.map((b) => b.id).filter((id) => count(id) > 1));
  for (const b of books) if (twins.has(b.id)) b.id += `-${createHash('sha1').update(b.root).digest('hex').slice(0, 4)}`;
  return books;
}

function change(fn) {
  const reg = readRegistry();
  reg.books = fn(reg.books);
  writeRegistry(reg);
}
const named = (name) => {
  const root = expand(name || '.');
  const hit = readRegistry().books.find((b) => same(b.path, root)) || shelf().find((b) => b.name === name || b.id === name || b.source === name);
  if (!hit) throw new Error(`${name} is not on your list of books`);
  return resolve(hit.path || hit.root);
};

function git(source, args) {
  try {
    execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || 'ssh -o BatchMode=yes' } });
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('git is not installed');
    const why = String(e.stderr || e.message).trim();
    if (/could not resolve host|unable to access|timed out/i.test(why)) throw new Error(`Could not reach ${source}. Check your internet connection.`);
    if (/not possible to fast-forward|local changes|would be overwritten/i.test(why)) throw new Error(`${source} changed in a way that does not fit the copy on this computer. Remove it and add it again.`);
    throw new Error(`No book found at ${source}. Check the address, and that git on this computer is allowed to read it.`);
  }
}

export function addBook(from, as) {
  if (as) roleOf(as);
  const where = from.trim();
  if (!GIT_URL.test(where)) {
    const root = expand(where);
    if (!isBook(root)) throw new Error(`${tilde(root)} is not a grimlaw book (it has no grimlaw.json)`);
    const role = as || readRegistry().books.find((b) => same(b.path, root))?.as || 'personal';
    change((books) => books.filter((b) => !same(b.path, root)).concat({ path: root, as: role }));
    return { root, as: role };
  }
  const source = where.replace(/^github:/, 'https://github.com/').replace(/^gitlab:/, 'https://gitlab.com/');
  const root = join(PACKS_DIR, source.replace(/\.git$/, '').split(/[\\/:]/).slice(-2).join('-'));
  mkdirSync(PACKS_DIR, { recursive: true });
  git(where, existsSync(root) ? ['-C', root, 'pull', '--ff-only', '-q'] : ['clone', '--depth', '1', '-q', source, root]);
  if (!isBook(root)) throw new Error(`${source} has no grimlaw.json at its root, so it isn't a grimlaw book`);
  change((books) => books.filter((b) => !same(b.path, root)).concat({ path: root, as: as || 'pack', source }));
  return { root, as: as || 'pack', source };
}
export function removeBook(name) { const root = named(name); change((books) => books.filter((b) => !same(b.path, root))); return root; }
export function readBook(name, on) {
  const root = named(name);
  change((books) => books.map((b) => (same(b.path, root) ? { ...b, off: on ? undefined : true } : b)));
  return root;
}
export function setRole(name, as) { const root = named(name); roleOf(as); change((books) => books.map((b) => (same(b.path, root) ? { ...b, as } : b))); }
export function orderBooks(roots) { change((books) => [...books].sort((a, b) => roots.findIndex((r) => same(r, a.path)) - roots.findIndex((r) => same(r, b.path)))); }
export function skipRule(name, id, off) {
  const root = named(name);
  change((books) => books.map((b) => (same(b.path, root) ? { ...b, skip: off ? [...new Set([...(b.skip || []), id])] : (b.skip || []).filter((x) => x !== id) } : b)));
}

const ask = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const atomsAt = (root) => loadAtoms([openBook(root, 'pack')]).atoms;

// What a newer version of a book from git would change, read without touching the copy in use.
export function peekUpdate(b) {
  if (ask(b.path, 'status', '--porcelain', '--untracked-files=no')) throw new Error(`The copy at ${tilde(b.path)} has changes of its own, so it can't be updated. Take the book off your list, delete that folder and add it again.`);
  git(b.source, ['-C', b.path, 'fetch', '--depth', '1', '-q', 'origin', 'HEAD']);
  const to = ask(b.path, 'rev-parse', 'FETCH_HEAD');
  if (to === ask(b.path, 'rev-parse', 'HEAD')) return { ...b, to, same: true, added: [], changed: [], gone: [] };
  const next = mkdtempSync(join(tmpdir(), 'grimlaw-next-'));
  try {
    git(b.source, ['-C', b.path, 'worktree', 'add', '--detach', '-f', '-q', next, to]);
    if (!isBook(next)) throw new Error(`The newest version of ${b.source} is not a grimlaw book any more. You keep the one you have.`);
    const diff = compareAtoms(atomsAt(b.path), atomsAt(next));
    return { ...b, to, same: isSame(diff), ...diff };
  } finally {
    rmSync(next, { recursive: true, force: true });
    ask(b.path, 'worktree', 'prune');
  }
}
export const takeUpdate = (b, to) => git(b.source, ['-C', b.path, 'reset', '--hard', '-q', to]);
export function fromGit(name) {
  const root = name && named(name);
  return readRegistry().books.filter((b) => b.source && (!root || same(b.path, root)));
}

const list = (dir) => { try { return readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const folders = (dir) => list(dir).filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules').map((d) => join(dir, d.name));
const nearby = () => { const top = folders(HOME); return [HOME, ...top, ...top.flatMap(folders)]; };

const RULES = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md', '.cursorrules', '.windsurfrules', 'copilot-instructions.md'];
const isFile = (p) => existsSync(p) && statSync(p).isFile();
const isSkill = (p) => existsSync(join(p, 'SKILL.md'));
const agentHomes = ['.claude', '.codex', '.gemini', '.copilot', '.agents', join('.config', 'opencode')].map((d) => join(HOME, d));
const FINDERS = {
  book: { is: isBook, found: () => nearby().filter(isBook) },
  rules: { is: (p) => /(\.mdc?|\.txt|rules)$/i.test(p) && isFile(p), found: () => [...agentHomes, ...nearby()].filter((d) => !isBook(d)).flatMap((d) => RULES.map((n) => join(d, n))).filter(isFile) },
  skill: { is: (p) => isSkill(p) || (/SKILL\.md$/i.test(p) && isFile(p)), found: () => [...agentHomes, ...nearby().map((d) => join(d, '.claude'))].flatMap((d) => folders(join(d, 'skills'))).filter(isSkill) },
};

// What the app shows when you pick something from this computer: what grimlaw already found, and the folder you are typing.
export function browse(kind, typed) {
  const finder = FINDERS[kind];
  if (!finder) throw new Error('unknown kind');
  const path = typed.trim();
  if (!path) return { found: [...new Set(finder.found())].map((p) => ({ path: tilde(p), pick: true })), entries: [] };
  const full = expand(path), dir = /[\\/]$/.test(path) || path === '~' ? full : dirname(full), part = dir === full ? '' : full.slice(dir.length).replace(/^[\\/]/, '').toLowerCase();
  const entries = list(dir).filter((d) => (part.startsWith('.') || !d.name.startsWith('.') || finder.is(join(dir, d.name))) && d.name.toLowerCase().startsWith(part))
    .map((d) => ({ path: tilde(join(dir, d.name)), folder: d.isDirectory(), pick: finder.is(join(dir, d.name)) }))
    .filter((d) => d.folder || d.pick).sort((a, b) => b.pick - a.pick || a.path.localeCompare(b.path)).slice(0, 200);
  return { found: finder.is(full) ? [{ path: tilde(full), pick: true }] : [], entries };
}
export const homeRoot = (opts) => (opts.book ? expand(opts.book) : findBookRoot() || shelf().find((b) => b.role === 'personal')?.root);
