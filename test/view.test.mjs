import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createBookServer } from '../src/serve.mjs';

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

function openApp(atoms) {
  const data = JSON.stringify({ book: { name: 'big', owner: 'Ada', domains: ['motion'], media: {} }, atoms, icons: { hash: '' } });
  let app;
  const document = { getElementById: () => ({ textContent: data }), addEventListener: (_, start) => start() };
  const Alpine = { directive() {}, data: (_, make) => { app = make(); } };
  runInNewContext(readFileSync(new URL('../src/view/app.js', import.meta.url), 'utf8'), { document, Alpine, URL, URLSearchParams });
  return app;
}

const atom = (kind, i, links = {}) => ({ id: `${kind}.motion-number-${i}`, kind, title: `${kind} ${i}`, domain: 'motion', status: 'approved', since: '2026-01-01', force: 'always', scope: 'universal', basis: 'taste', confidence: '', projects: [], keywords: [], sources: [], strength: 0, path: '', body: `Rule ${i}.\n\n## Verdict\n\n> said ${i}`, links });

test('a large book renders every list and page without rescanning the book per row', () => {
  const n = 1000;
  const app = openApp([
    ...Array.from({ length: n }, (_, i) => atom('law', i)),
    ...Array.from({ length: n }, (_, i) => atom('case', i, { example_of: [`law.motion-number-${i}`] })),
  ]);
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
  const app = openApp([atom('law', 1), atom('case', 1, { example_of: ['law.motion-number-1'] })]);
  const law = app.get('law.motion-number-1');
  assert.match(app.rowsHtml, /law 1.*1 case/s);
  app.replace({ [law.id]: () => ({ title: 'Renamed' }) });
  assert.match(app.rowsHtml, /Renamed/);
  assert.match(app.detailHtml(app.get('case.motion-number-1')), /Renamed/);
  assert.equal(law.title, 'law 1');
});
