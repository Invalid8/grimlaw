import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { handle, run } from './mcp.mjs';
import { commands } from './commands.mjs';
import { findBookRoot, loadAtoms, openBook, walk } from './book.mjs';
import { addBook, bookTitle, browse as browseFiles, expand, homeRoot, orderBooks, readBook, removeBook, setRole, shelf, tilde, updateBooks } from './shelf.mjs';
import { bookData, renderView, withServer } from './view.mjs';
import { withSync } from './sync.mjs';

const OWNER_COMMANDS = new Set(['approve', 'retire', 'set', 'link', 'unlink', 'supersede']);
const SRC = fileURLToPath(new URL('./', import.meta.url)), BIN = fileURLToPath(new URL('../bin/larp.mjs', import.meta.url));
const VIEW_DIR = fileURLToPath(new URL('./view/', import.meta.url));
const VIEW_SOURCES = [...['view', 'shelf', 'brief', 'search', 'book-roles'].map((n) => fileURLToPath(new URL(`./${n}.mjs`, import.meta.url))), ...readdirSync(VIEW_DIR).map((n) => join(VIEW_DIR, n))];

function bookStamp(root) {
  const files = [...walk(join(root, 'atoms')), join(root, 'larp.json'), join(root, 'nerves.json'), join(root, 'views', 'book.html'), ...VIEW_SOURCES];
  return files.map((f) => { try { const s = statSync(f); return `${f}:${s.mtimeMs}:${s.size}`; } catch { return `${f}:-`; } }).join('\n');
}

export function createBookServer(opts) {
  const root = opts.book ? resolve(opts.book) : findBookRoot();
  if (!root) throw new Error('Run this inside a book, or pass --book <path>.');
  const token = opts.token || process.env.LARP_TOKEN || '';
  const ownerToken = opts.ownerToken || process.env.LARP_OWNER_TOKEN || '';
  const same = (a, b) => !!a && !!b && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const cookie = (req, name) => decodeURIComponent((req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))?.[1] || '');
  const isOwner = (req) => same(cookie(req, 'larp_owner') || req.headers['x-larp-owner'] || '', ownerToken);
  const isAgent = (req) => !token || same((req.headers.authorization || '').replace(/^Bearer\s+/i, '') || cookie(req, 'larp_token'), token);
  const send = (res, status, type, body, headers = {}) => { res.writeHead(status, { 'content-type': type, ...headers }); res.end(body); };
  const sendJson = (res, status, value, headers) => send(res, status, 'application/json', JSON.stringify(value), headers);
  const readJson = async (req) => { let raw = ''; for await (const chunk of req) raw += chunk; return JSON.parse(raw); };
  const quiet = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };

  const built = new Map(), read = new Map();
  async function pageOf(book) {
    if (book.source) return renderView(book, contents(book).raw);
    if (bookStamp(book.root) !== built.get(book.root)) {
      await quiet(() => commands.index([], { book: book.root }));
      built.set(book.root, bookStamp(book.root));
    }
    return readFileSync(join(book.root, 'views', 'book.html'), 'utf8');
  }
  function contents(book) {
    const stamp = bookStamp(book.root);
    if (read.get(book.root)?.stamp !== stamp) {
      const raw = loadAtoms([book]).atoms;
      read.set(book.root, { stamp, raw, atoms: bookData(book, raw).atoms });
    }
    return read.get(book.root);
  }

  const link = (b) => (b.root === root ? '/' : `/b/${b.id}/`);
  function library(here) {
    const books = shelf(root), titles = new Map();
    for (const b of books) titles.set(b, [...titles.values()].includes(bookTitle(b)) ? b.name : bookTitle(b));
    const laws = (b) => contents(b).atoms.filter((a) => a.kind === 'law' && a.status === 'approved' && !a.links.superseded_by.length).length;
    return {
      here: books.find((b) => b.root === here)?.id,
      books: books.map((b) => ({ id: b.id, title: titles.get(b), role: b.role, read: b.read, source: b.source, path: tilde(b.root), href: link(b), home: b.root === root, laws: laws(b), cases: contents(b).atoms.filter((a) => a.kind === 'case' && a.status !== 'retired').length })),
      also: books.filter((b) => b.read && b.root !== here).map((b) => ({ name: b.name, title: titles.get(b), role: b.role, href: link(b), config: b.config, nerves: b.nerves, atoms: contents(b).atoms })),
    };
  }
  const rootOf = (id) => { const b = shelf(root).find((x) => x.id === id); if (!b) throw new Error('that book is not on your list any more'); return b.root; };
  const ownedByOther = (from) => { const path = expand(from); return !shelf().some((b) => b.root === path) && existsSync(join(path, 'larp.json')) && openBook(path).config.owner !== openBook(root).config.owner; };
  const SHELF = {
    add: ({ from, as }) => addBook(from, as || (ownedByOther(from) ? 'team' : undefined)),
    read: ({ id, on }) => readBook(rootOf(id), on),
    role: ({ id, as }) => setRole(rootOf(id), as),
    order: ({ ids }) => orderBooks(ids.map(rootOf)),
    update: ({ id }) => updateBooks(rootOf(id)),
    remove: ({ id }) => removeBook(rootOf(id)),
  };

  async function act(root, steps) {
    if (!Array.isArray(steps) || !steps.length || steps.some((s) => !OWNER_COMMANDS.has(s?.cmd) || !Array.isArray(s.args))) throw new Error('unknown action');
    const book = openBook(root);
    const done = [];
    await withSync(book, steps[0].cmd, steps.map((s) => s.args[0]), async () => {
      for (const s of steps) {
        const r = await run(() => commands[s.cmd](s.args.map(String), { book: root, reason: s.reason }));
        if (r.isError) throw new Error(r.text);
        done.push(r.text);
      }
    }, () => quiet(() => commands.index([], { book: root })));
    return done.join('\n');
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health') return sendJson(res, 200, { ok: true });
    const handoff = [['token', 'larp_token', token], ['owner', 'larp_owner', ownerToken]].filter(([q, , secret]) => same(url.searchParams.get(q) || '', secret));
    if (req.method === 'GET' && handoff.length) {
      const cookies = handoff.map(([, name, secret]) => `${name}=${encodeURIComponent(secret)}; HttpOnly; SameSite=Strict; Path=/`);
      return send(res, 303, 'text/plain', '', { location: url.pathname, 'set-cookie': cookies });
    }
    const owner = isOwner(req), keeper = owner && !!opts.local;
    if (!owner && !isAgent(req)) return sendJson(res, 401, { error: 'unauthorised' }, { 'www-authenticate': 'Bearer' });
    try {
      if (req.method === 'POST' && url.pathname === '/mcp') {
        let msg;
        try { msg = await readJson(req); } catch { return sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
        const batch = Array.isArray(msg);
        const replies = (await Promise.all((batch ? msg : [msg]).map((m) => handle(m, { book: root })))).filter(Boolean);
        if (!replies.length) return send(res, 202, 'application/json', '');
        return sendJson(res, 200, batch ? replies : replies[0]);
      }
      const [, id, path] = url.pathname.match(/^\/b\/([\w-]+)(\/.*)$/) || [null, '', url.pathname];
      const book = id ? keeper && shelf(root).find((b) => b.id === id) : shelf(root).find((b) => b.root === root);
      if (!book) return sendJson(res, 404, { error: 'not found' });
      const here = book.root, mine = owner && !book.source;
      const body = async () => {
        if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Error('send JSON');
        return readJson(req);
      };
      if (req.method === 'GET' && path === '/api/me') return sendJson(res, 200, { owner });
      if (req.method === 'POST' && path === '/api/act') {
        if (!owner) return sendJson(res, 403, { error: 'Only the owner can decide. Open the link larp view printed.' });
        if (!mine) return sendJson(res, 403, { error: `This book comes from ${book.source}. Change it there.` });
        try { return sendJson(res, 200, { ok: true, text: await act(here, (await body()).steps) }); }
        catch (e) { return sendJson(res, 400, { error: e.message }); }
      }
      if (path === '/api/books' || path === '/api/browse') {
        if (!keeper) return sendJson(res, 403, { error: 'Only the owner can do this, in the app on their own computer.' });
        try {
          if (path === '/api/browse') return sendJson(res, 200, browseFiles(url.searchParams.get('for'), url.searchParams.get('path') || ''));
          if (req.method === 'POST') {
            const job = await body();
            if (!Object.hasOwn(SHELF, job.do)) throw new Error('unknown action');
            const done = SHELF[job.do](job);
            return sendJson(res, 200, { ...library(here), added: job.do === 'add' ? link(shelf(root).find((b) => b.root === done.root)) : undefined });
          }
          return sendJson(res, 200, library(here));
        } catch (e) { return sendJson(res, 400, { error: e.message }); }
      }
      if (req.method === 'GET' && (path === '/' || path === '/book.html')) {
        const html = withServer(await pageOf(book), { owner: mine, ...(keeper ? library(here) : {}) });
        return send(res, 200, 'text/html; charset=utf-8', html, { 'cache-control': 'no-store' });
      }
      return sendJson(res, 404, { error: 'not found' });
    } catch (e) {
      return sendJson(res, 500, { error: e.message });
    }
  });
}

export function serve(opts) {
  const host = opts.host || '127.0.0.1';
  const port = +(opts.port || process.env.PORT || 7337);
  const token = opts.token || process.env.LARP_TOKEN || '';
  if (!token && host !== '127.0.0.1' && host !== 'localhost') throw new Error('Refusing to serve beyond this machine without a token. Pass --token or set LARP_TOKEN.');
  const server = createBookServer({ ...opts, ownerToken: opts['owner-token'] });
  server.listen(port, host, () => process.stderr.write(`larp: serving at http://${host}:${port}  (MCP at /mcp${token ? ', token required' : ''}${opts['owner-token'] || process.env.LARP_OWNER_TOKEN ? ', owner key set' : ''})\n`));
  return server;
}

function ownerKey(root) {
  const file = join(root, '.larp', 'owner-key');
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(24).toString('hex'), { mode: 0o600 });
  }
  return readFileSync(file, 'utf8').trim();
}
function browse(url) {
  const [bin, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(bin, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
const codeStamp = () => statSync(BIN).mtimeMs + readdirSync(SRC).reduce((n, f) => Math.max(n, statSync(join(SRC, f)).mtimeMs), 0);
const runningFile = (root) => join(root, '.larp', 'view.json');
const alive = (port) => fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok).catch(() => false);

export function viewBook(opts) {
  const root = opts.book ? resolve(opts.book) : findBookRoot();
  if (!root) throw new Error('Run larp view inside a book, or pass --book <path>.');
  const ownerToken = ownerKey(root);
  const server = createBookServer({ book: root, ownerToken, local: true });
  const announce = () => {
    const { port } = server.address(), url = `http://localhost:${port}/?owner=${ownerToken}`;
    writeFileSync(runningFile(root), JSON.stringify({ port, pid: process.pid, code: codeStamp() }));
    if (opts.server) return;
    console.log(`Your book is open at ${url}\nApprove, retire and resolve right there. Ctrl+C to stop.`);
    if (!opts['no-open']) browse(url);
  };
  server.once('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    server.listen(0, '127.0.0.1', announce);
  });
  server.listen(+(opts.port || process.env.PORT || 7338), '127.0.0.1', announce);
  return server;
}

export async function openApp(opts) {
  const root = homeRoot(opts);
  if (!root) throw new Error('No book yet. Make one first with larp init <folder> --owner <name>.');
  const running = () => (existsSync(runningFile(root)) ? JSON.parse(readFileSync(runningFile(root), 'utf8')) : null);
  let now = running();
  const up = now && await alive(now.port);
  if (up && now.code !== codeStamp()) { process.kill(now.pid); now = null; }
  if (!up || !now) {
    rmSync(runningFile(root), { force: true });
    spawn(process.execPath, [BIN, 'view', '--server', '--book', root, ...(opts.port ? ['--port', String(opts.port)] : [])], { stdio: 'ignore', detached: true, windowsHide: true }).unref();
    for (let i = 0; i < 100 && !(now = running()); i++) await new Promise((r) => setTimeout(r, 50));
    if (!now) throw new Error('The app did not start. Run larp view to see why.');
  }
  if (!opts['no-open']) browse(`http://localhost:${now.port}/?owner=${ownerKey(root)}`);
  console.log(`The book is open in the browser at http://localhost:${now.port}/ and keeps running in the background. larp close stops it.`);
}

export async function closeApp(opts) {
  const root = homeRoot(opts);
  const now = root && existsSync(runningFile(root)) ? JSON.parse(readFileSync(runningFile(root), 'utf8')) : null;
  if (!now || !await alive(now.port)) return console.log('The app is not running.');
  process.kill(now.pid);
  rmSync(runningFile(root), { force: true });
  console.log('Stopped.');
}
