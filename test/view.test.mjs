import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createBookServer } from '../src/serve.mjs';
import { appSource } from '../src/view.mjs';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-view-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config') };
const grimlaw = (cwd, ...args) => execFileSync('node', [BIN, ...args], { cwd, env, encoding: 'utf8' });

test('the book page is rebuilt only when the book changed', async () => {
  const book = join(home, 'ada');
  grimlaw(home, 'init', book, '--owner', 'Ada');
  const server = createBookServer({ book });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const page = () => fetch(`http://127.0.0.1:${server.address().port}/`).then((r) => r.text());
  const built = () => statSync(join(book, 'views', 'book.html')).mtimeMs;
  try {
    await page();
    const first = built();
    await page();
    assert.equal(built(), first);
    grimlaw(book, 'new', 'law', '--domain', 'motion', 'Slide sheets from their edge');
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

test('the Brief page gives word for word what grimlaw brief gives an agent', async () => {
  const book = fileURLToPath(new URL('../examples/demo-book', import.meta.url));
  const copy = join(home, 'demo');
  cpSync(book, copy, { recursive: true });
  grimlaw(copy, 'capture', '--said', 'this bounce is too much', '--shown', 'a sheet that bounces in', 'Sheet bounce');
  grimlaw(copy, 'new', 'law', '--domain', 'motion', 'Sheets never bounce');
  grimlaw(copy, 'set', 'motion.sheets-never-bounce', 'body', 'A sheet slides in and stops.');
  grimlaw(copy, 'index');
  const page = readFileSync(join(copy, 'views', 'book.html'), 'utf8');
  const app = openApp(page.match(/<script id="grimlaw-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  for (const task of ['onboarding transitions for a mobile app', 'a sheet that bounces in', 'settings page for Orbit', 'zzqx']) {
    assert.equal(`${app.briefOf(task).text}\n`, grimlaw(copy, 'brief', '--book', copy, task));
  }
  const { text } = app.briefOf('a sheet that bounces in');
  assert.match(text, /Sheet bounce \(case\.[^)]+\): (rejected: )?“this bounce is too much”/);
  assert.match(text, /Sheets never bounce.*draft, not approved yet/);
  assert.doesNotMatch(text, /: ##/);
});

test('the Check page groups broken links, finds the law they meant, and says when nothing is wrong', () => {
  const good = { ...atom('law', 1), projects: ['Orbit'], body: 'Use #2563EB (seen as #7CA9FF).' };
  const lost = (i) => atom('case', i, { example_of: ['law.motion-number-one-1'] });
  const app = openApp(bigBook([good, { ...atom('law', 2), basis: 'vibes' }, lost(1), lost(2)]));
  const found = app.problems;
  assert.deepEqual([...found].map((p) => p.key.split(':')[0]), ['leak', 'link', 'label']);
  assert.match(found[0].line, /mentions #2563EB\. /);
  assert.deepEqual([...found[0].projects], ['Orbit']);
  assert.equal(found[1].near.id, good.id);
  assert.equal(found[1].from.length, 2);
  assert.equal(openApp(bigBook([atom('law', 1)])).problems.length, 0);
});

test('the app lists your books, switches between them, and only its owner can', async () => {
  const at = join(home, 'shelf'), here = { ...env, XDG_CONFIG_HOME: join(at, 'config'), XDG_DATA_HOME: join(at, 'data'), XDG_CACHE_HOME: at };
  const run = (...args) => execFileSync('node', [BIN, ...args], { cwd: home, env: here, encoding: 'utf8' });
  run('init', join(at, 'mine'), '--owner', 'Ada');
  run('init', join(at, 'crew'), '--owner', 'Crew', '--name', 'The crew', '--as', 'team');
  const child = spawn('node', [BIN, 'view', '--server', '--port', '0', '--book', join(at, 'mine')], { env: here, stdio: 'ignore' });
  try {
    const running = join(at, 'mine', '.grimlaw', 'view.json');
    for (let i = 0; i < 200 && !existsSync(running); i++) await new Promise((r) => setTimeout(r, 50));
    const base = `http://127.0.0.1:${JSON.parse(readFileSync(running, 'utf8')).port}`;
    const cookie = `grimlaw_owner=${readFileSync(join(at, 'mine', '.grimlaw', 'owner-key'), 'utf8')}`;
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
    assert.ok(existsSync(join(at, 'crew', 'grimlaw.json')));

    assert.equal((await get('/api/books', {})).status, 403);
    assert.equal((await get('/api/browse?for=book&path=', {})).status, 403);
    assert.equal((await get('/b/mine/', {})).status, 404);
    assert.doesNotMatch(await (await get('/', {})).text(), /"books":/);
  } finally { child.kill(); }
});

test('with no book yet the app makes one, then previews and imports a rules file', async () => {
  const at = join(home, 'first'), here = { ...env, HOME: at, USERPROFILE: at, XDG_CONFIG_HOME: join(at, 'config'), XDG_DATA_HOME: join(at, 'data') };
  mkdirSync(at);
  const rules = join(at, 'CLAUDE.md');
  writeFileSync(rules, '# Motion\r\n\r\n- **Never bounce.** Ease out. (Orbit, 2 Nov 2026: "too springy")\r\n- Always answer a press at once.\r\n\r\n<!-- grimlaw:start -->\r\n- Run grimlaw brief first.\r\n<!-- grimlaw:end -->\r\n');
  const child = spawn('node', [BIN, 'view', '--server', '--port', '0'], { cwd: at, env: here, stdio: 'ignore' });
  try {
    const running = join(at, 'data', 'grimlaw', 'view.json');
    for (let i = 0; i < 200 && !existsSync(running); i++) await new Promise((r) => setTimeout(r, 50));
    const base = `http://127.0.0.1:${JSON.parse(readFileSync(running, 'utf8')).port}`;
    const cookie = `grimlaw_owner=${readFileSync(join(at, 'data', 'grimlaw', 'owner-key'), 'utf8')}`;
    const get = (path) => fetch(base + path, { headers: { cookie }, redirect: 'manual' });
    const send = (path, job, headers = { cookie }) => fetch(base + path, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(job) });

    assert.match(await (await get('/')).text(), /"first":true/);
    assert.equal((await send('/api/books', { do: 'create', owner: 'Ada', folder: at })).status, 400);
    const { added } = await (await send('/api/books', { do: 'create', owner: 'Ada', folder: join(at, 'grimoire') })).json();
    assert.equal(added, '/b/grimoire/');
    assert.equal((await get('/')).headers.get('location'), added);

    const preview = `${added}api/preview?${new URLSearchParams({ do: 'import', path: rules })}`;
    assert.deepEqual(await (await get(preview)).json(), { laws: 2, cases: 1, have: 0, forces: [{ name: 'never', n: 1 }, { name: 'always', n: 1 }], domains: [{ name: 'motion', n: 2 }] });
    assert.equal((await send(`${added}api/start`, { do: 'import', path: rules }, {})).status, 404);
    assert.equal((await send(`${added}api/start`, { do: 'import', path: rules })).status, 200);
    const again = await (await get(preview)).json();
    assert.deepEqual([again.laws, again.have], [0, 2]);

    const law = await (await send(`${added}api/law`, { title: 'Sheets come from their edge', body: 'They slide in.', domain: 'Motion', force: 'always', scope: 'universal', basis: 'taste' })).json();
    assert.deepEqual([law.id, law.status, law.force], ['motion.sheets-come-from-their-edge', 'approved', 'always']);
    assert.equal((await send(`${added}api/law`, { title: 'Sheets come from their edge', body: 'Again.', domain: 'motion' })).status, 400);
    assert.equal((await get(`${added}api/preview?do=import&path=${encodeURIComponent(join(at, 'gone.md'))}`)).status, 400);
  } finally { child.kill(); }
});
