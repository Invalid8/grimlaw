import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createBookServer } from '../src/serve.mjs';
import { appSource } from '../src/view.mjs';

const BIN = fileURLToPath(new URL('../bin/larp.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'larp-view-'));
const env = { ...process.env, XDG_CONFIG_HOME: join(home, 'config') };
const larp = (cwd, ...args) => execFileSync('node', [BIN, ...args], { cwd, env, encoding: 'utf8' });

test('the book page is rebuilt only when the book changed', async () => {
  const book = join(home, 'ada');
  larp(home, 'init', book, '--owner', 'Ada');
  const server = createBookServer({ book });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const page = () => fetch(`http://127.0.0.1:${server.address().port}/`).then((r) => r.text());
  const built = () => statSync(join(book, 'views', 'book.html')).mtimeMs;
  try {
    await page();
    const first = built();
    await page();
    assert.equal(built(), first);
    larp(book, 'new', 'law', '--domain', 'motion', 'Slide sheets from their edge');
    assert.match(await page(), /Slide sheets from their edge/);
    assert.notEqual(built(), first);
  } finally { server.close(); }
});

const bigBook = (atoms) => JSON.stringify({ book: { name: 'big', owner: 'Ada', domains: ['motion'], media: {}, nerves: {} }, atoms, icons: { hash: '' } });

function openApp(data) {
  let app;
  const document = { getElementById: () => ({ textContent: data }), addEventListener: (_, start) => start() };
  const Alpine = { directive() {}, data: (_, make) => { app = make(); } };
  app = null;
  const context = { document, Alpine, URL, URLSearchParams, Path2D: class { moveTo() {} lineTo() {} bezierCurveTo() {} } };
  runInNewContext(`${appSource()}\nglobalThis.layout = (data) => layoutGraph(settleDomains(data), data, 1.4);`, context);
  app.layout = context.layout;
  return app;
}

const atom = (kind, i, links = {}) => ({ id: `${kind}.motion-number-${i}`, kind, title: `${kind} ${i}`, domain: 'motion', status: 'approved', since: '2026-01-01', force: 'always', scope: 'universal', basis: 'taste', confidence: '', projects: [], keywords: [], sources: [], strength: 0, path: '', body: `Rule ${i}.\n\n## Verdict\n\n> said ${i}`, links });

test('a large book renders every list and page without rescanning the book per row', () => {
  const n = 1000;
  const app = openApp(bigBook([
    ...Array.from({ length: n }, (_, i) => atom('law', i)),
    ...Array.from({ length: n }, (_, i) => atom('case', i, { example_of: [`law.motion-number-${i}`] })),
  ]));
  const start = performance.now();
  for (const kind of ['law', 'case']) {
    app.kind = kind;
    assert.equal(app.rowsHtml.match(/data-id=/g).length, n);
    for (const a of app.shown) app.detailHtml(a);
  }
  assert.ok(performance.now() - start < 1500);
  assert.equal(app.shown, app.shown);
  assert.equal(app.current, app.shown[0]);
});

test('a changed atom shows everywhere it is used', () => {
  const app = openApp(bigBook([atom('law', 1), atom('case', 1, { example_of: ['law.motion-number-1'] })]));
  const law = app.get('law.motion-number-1');
  assert.match(app.rowsHtml, /law 1.*1 case/s);
  app.replace({ [law.id]: () => ({ title: 'Renamed' }) });
  assert.match(app.rowsHtml, /Renamed/);
  assert.match(app.detailHtml(app.get('case.motion-number-1')), /Renamed/);
  assert.equal(law.title, 'law 1');
});

test('the graph joins laws, cases and lenses by their real links, with no two dots on top of each other', () => {
  const laws = Array.from({ length: 40 }, (_, i) => atom('law', i, i === 1 ? { related: ['law.motion-number-0'] } : {}));
  const cases = Array.from({ length: 50 }, (_, i) => atom('case', i, { example_of: [`law.motion-number-${i % 30}`] }));
  const shared = atom('case', 99, { example_of: ['law.motion-number-2', 'law.motion-number-3'] });
  const lens = atom('lens', 0, { derived_from: ['law.motion-number-0'] });
  const app = openApp(bigBook([...laws, ...cases, shared, lens]));
  const data = app.graphData;
  assert.equal(data.edges.length, 1 + 50 + 2 + 1);
  assert.deepEqual([...data.near[shared.id]], ['law.motion-number-2', 'law.motion-number-3']);
  assert.ok(data.near['law.motion-number-0'].includes(lens.id));
  const { nodes, lines } = app.layout(data);
  assert.equal(lines.length, data.edges.length);
  assert.equal(nodes.length, 40 + 51 + 1);
  for (const [i, a] of nodes.entries()) for (const b of nodes.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r, `${a.id} overlaps ${b.id}`);
});

test('the Brief page gives word for word what larp brief gives an agent', async () => {
  const book = fileURLToPath(new URL('../examples/demo-book', import.meta.url));
  const copy = join(home, 'demo');
  cpSync(book, copy, { recursive: true });
  larp(copy, 'capture', '--said', 'this bounce is too much', '--shown', 'a sheet that bounces in', 'Sheet bounce');
  larp(copy, 'new', 'law', '--domain', 'motion', 'Sheets never bounce');
  larp(copy, 'index');
  const page = readFileSync(join(copy, 'views', 'book.html'), 'utf8');
  const app = openApp(page.match(/<script id="larp-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  for (const task of ['onboarding transitions for a mobile app', 'a sheet that bounces in', 'settings page for Orbit', 'zzqx']) {
    assert.equal(`${app.briefOf(task).text}\n`, larp(copy, 'brief', '--book', copy, task));
  }
  const { text } = app.briefOf('a sheet that bounces in');
  assert.match(text, /Sheet bounce \(case\.[^)]+\): (rejected: )?“this bounce is too much”/);
  assert.match(text, /Sheets never bounce.*draft, not approved yet/);
  assert.doesNotMatch(text, /: ##/);
});

test('the app lists your books, switches between them, and only its owner can', async () => {
  const at = join(home, 'shelf'), here = { ...env, XDG_CONFIG_HOME: join(at, 'config'), XDG_DATA_HOME: join(at, 'data'), XDG_CACHE_HOME: at };
  const run = (...args) => execFileSync('node', [BIN, ...args], { cwd: home, env: here, encoding: 'utf8' });
  run('init', join(at, 'mine'), '--owner', 'Ada');
  run('init', join(at, 'crew'), '--owner', 'Crew', '--name', 'The crew', '--as', 'team');
  const child = spawn('node', [BIN, 'view', '--server', '--port', '0', '--book', join(at, 'mine')], { env: here, stdio: 'ignore' });
  try {
    const running = join(at, 'mine', '.larp', 'view.json');
    for (let i = 0; i < 200 && !existsSync(running); i++) await new Promise((r) => setTimeout(r, 50));
    const base = `http://127.0.0.1:${JSON.parse(readFileSync(running, 'utf8')).port}`;
    const cookie = `larp_owner=${readFileSync(join(at, 'mine', '.larp', 'owner-key'), 'utf8')}`;
    const get = (path, headers = { cookie }) => fetch(base + path, { headers });
    const send = (job) => fetch(`${base}/api/books`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(job) }).then(async (r) => ({ status: r.status, ...await r.json() }));

    const shelf = await (await get('/api/books')).json();
    assert.deepEqual(shelf.books.map((b) => [b.id, b.title, b.role, b.read]), [['mine', 'Ada’s grimoire', 'personal', true], ['the-crew', 'The crew', 'team', true]]);
    assert.equal(shelf.also.length, 1);
    assert.match(await (await get('/b/the-crew/')).text(), /"here":"the-crew"/);

    assert.equal((await send({ do: 'read', id: 'the-crew', on: false })).also.length, 0);
    assert.match(run('books'), /crew.*off: agents do not read it/);
    assert.doesNotMatch(run('stats'), /The crew/);

    assert.equal((await send({ do: 'add', from: join(at, 'nowhere') })).status, 400);
    assert.equal((await send({ do: 'constructor' })).status, 400);
    assert.deepEqual((await send({ do: 'remove', id: 'the-crew' })).books.map((b) => b.id), ['mine']);
    assert.ok(existsSync(join(at, 'crew', 'larp.json')));

    assert.equal((await get('/api/books', {})).status, 403);
    assert.equal((await get('/api/browse?for=book&path=', {})).status, 403);
    assert.equal((await get('/b/mine/', {})).status, 404);
    assert.doesNotMatch(await (await get('/', {})).text(), /"books":/);
  } finally { child.kill(); }
});
