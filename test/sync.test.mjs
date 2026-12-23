import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-sync-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config'), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const grimlaw = (cwd, ...args) => execFileSync('node', [BIN, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' });
const remote = join(home, 'remote.git'), pc = join(home, 'pc'), vps = join(home, 'vps');

test('a book syncs between two machines through a private remote', () => {
  git(home, 'init', '-q', '--bare', '-b', 'main', remote);
  grimlaw(home, 'init', pc, '--owner', 'Ada');
  const cfg = JSON.parse(readFileSync(join(pc, 'grimlaw.json'), 'utf8'));
  cfg.sync = { auto: true };
  writeFileSync(join(pc, 'grimlaw.json'), JSON.stringify(cfg, null, 2));
  git(pc, 'init', '-q', '-b', 'main');
  git(pc, 'remote', 'add', 'origin', remote);
  assert.match(grimlaw(pc, 'sync', 'Open the book'), /Committed, up to date, pushed to/);
  git(home, 'clone', '-q', remote, vps);
  assert.ok(readFileSync(join(pc, '.gitignore'), 'utf8').includes('views/'));

  grimlaw(vps, 'capture', '--said', 'feels too fady', '--shown', 'crossfade', '--machine', 'vps', 'Welcome buttons');
  const pushed = git(home, '--git-dir', remote, 'log', '--oneline', '-1');
  assert.match(pushed, /grimlaw capture: Welcome buttons/);

  rmSync(join(pc, '.grimlaw', 'last-pull'), { force: true });
  assert.match(grimlaw(pc, 'find', 'fady'), /Welcome buttons/);
  const caseFile = readdirSync(join(pc, 'atoms', 'cases'))[0];
  assert.match(readFileSync(join(pc, 'atoms', 'cases', caseFile), 'utf8'), /by: vps/);
  assert.ok(!git(pc, 'ls-files').includes('views/'));
});

test('two concurrent syncs of the same book both push successfully', async () => {
  const book = join(home, 'concurrent'), origin = join(home, 'concurrent.git');
  git(home, 'init', '-q', '--bare', '-b', 'main', origin);
  grimlaw(home, 'init', book, '--owner', 'Ada');
  git(book, 'init', '-q', '-b', 'main');
  git(book, 'remote', 'add', 'origin', origin);
  grimlaw(book, 'sync');
  assert.equal(git(book, 'check-ignore', '.grimlaw/sync.lock').trim(), '.grimlaw/sync.lock');
  writeFileSync(join(book, 'README.md'), 'Concurrent edit\n');
  const sync = () => promisify(execFile)('node', [BIN, 'sync'], { cwd: book, env });
  const results = await Promise.all([sync(), sync()]);
  for (const { stdout } of results) assert.match(stdout, /pushed to/);
  assert.equal(git(origin, 'show', 'HEAD:README.md'), 'Concurrent edit\n');
  assert.ok(!existsSync(join(book, '.grimlaw', 'sync.lock')));
  grimlaw(home, 'books', 'remove', book);
});

test('what an agent saved without git is pushed by the next grimlaw that can', async () => {
  const last = () => git(home, '--git-dir', remote, 'log', '-1', '--name-only', '--format=%s');
  grimlaw(vps, 'capture', '--no-sync', '--said', 'love the press', '--shown', 'a button', 'Press effect');
  assert.doesNotMatch(last(), /press-effect/);
  rmSync(join(vps, '.grimlaw', 'last-pull'), { force: true });
  grimlaw(vps, 'find', 'press');
  assert.match(last(), /saved by an agent[\s\S]*press-effect/);

  grimlaw(vps, 'capture', '--no-sync', '--said', 'too heavy', '--shown', 'a button', 'Heavy button');
  grimlaw(home, 'books', 'remove', pc);
  grimlaw(home, 'books', 'add', vps);
  execFileSync('node', [BIN, 'hook', 'prompt'], { cwd: home, env, input: '{"prompt":"what time is it"}' });
  for (let i = 0; i < 300 && !/heavy-button/.test(last()); i++) await new Promise((r) => setTimeout(r, 100));
  assert.match(last(), /heavy-button/);
  grimlaw(pc, 'sync');
});

test('a clash between machines keeps both sides safe and says which file', () => {
  const file = readdirSync(join(vps, 'atoms', 'cases'))[0];
  const pcPath = join(pc, 'atoms', 'cases', file), vpsPath = join(vps, 'atoms', 'cases', file);
  writeFileSync(vpsPath, readFileSync(vpsPath, 'utf8').replace('## Change\n', '## Change\n\nMorphed the button on the VPS.\n'));
  grimlaw(vps, 'sync', 'vps edit');
  writeFileSync(pcPath, readFileSync(pcPath, 'utf8').replace('## Change\n', '## Change\n\nRolled the label on the PC.\n'));
  let out = '';
  try { grimlaw(pc, 'sync', 'pc edit'); } catch (e) { out = e.stdout + e.stderr; }
  assert.match(out, /changed on both machines: atoms\/cases\//);
  assert.match(readFileSync(pcPath, 'utf8'), /Rolled the label on the PC/);
  assert.ok(!existsSync(join(pc, '.git', 'rebase-merge')));
});

test('grimlaw serve speaks MCP over HTTP and guards it with a token', async () => {
  const port = 7400 + Math.floor(Math.random() * 400);
  const p = spawn('node', [BIN, 'serve', '--book', vps, '--port', String(port), '--token', 's3cret'], { env });
  await new Promise((r) => p.stderr.once('data', r));
  const post = (body, token) => fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 200);
    assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401);
    assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'wrong')).status, 401);
    const list = await (await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 's3cret')).json();
    assert.ok(list.result.tools.some((t) => t.name === 'grimlaw_brief'));
    const found = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'grimlaw_find', arguments: { query: 'fady' } } }, 's3cret')).json();
    assert.match(found.result.content[0].text, /Welcome buttons/);
    const handoff = await fetch(`http://127.0.0.1:${port}/?token=s3cret`, { redirect: 'manual' });
    assert.equal(handoff.status, 303);
    const cookie = (handoff.headers.get('set-cookie') || '').split(';')[0];
    assert.match(cookie, /^grimlaw_token=/);
    const page = await fetch(`http://127.0.0.1:${port}/`, { headers: { cookie } });
    assert.match(await page.text(), /<title>Ada’s grimoire/);
    const me = await (await fetch(`http://127.0.0.1:${port}/api/me`, { headers: { cookie } })).json();
    assert.equal(me.owner, false);
    const act = await fetch(`http://127.0.0.1:${port}/api/act`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ steps: [{ cmd: 'retire', args: ['motion.fluid-over-fady'] }] }) });
    assert.equal(act.status, 403);
  } finally { p.kill(); }
});

test('serve refuses to listen beyond this machine without a token', () => {
  let out = '';
  try { execFileSync('node', [BIN, 'serve', '--book', vps, '--host', '0.0.0.0'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000 }); } catch (e) { out = e.stderr; }
  assert.match(out, /without a token/);
});

test('the owner key decides from the page; agents cannot', async () => {
  const port = 7400 + Math.floor(Math.random() * 400);
  grimlaw(vps, 'new', 'law', '--domain', 'motion', 'Slide sheets from their edge');
  grimlaw(vps, 'set', 'motion.slide-sheets-from-their-edge', 'body', 'A sheet enters from the edge it lives on.');
  const p = spawn('node', [BIN, 'serve', '--book', vps, '--port', String(port), '--token', 'agent', '--owner-token', 'owner'], { env });
  await new Promise((r) => p.stderr.once('data', r));
  const act = (headers, steps) => fetch(`http://127.0.0.1:${port}/api/act`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ steps }) });
  try {
    assert.equal((await act({ authorization: 'Bearer agent' }, [{ cmd: 'approve', args: ['motion.slide-sheets-from-their-edge'] }])).status, 403);
    const handoff = await fetch(`http://127.0.0.1:${port}/?owner=owner`, { redirect: 'manual' });
    const cookie = (handoff.headers.get('set-cookie') || '').split(';')[0];
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/me`, { headers: { cookie } })).json()).owner, true);
    assert.equal((await act({ cookie }, [{ cmd: 'rm', args: ['x'] }])).status, 400);
    const bad = await act({ cookie }, [{ cmd: 'set', args: ['motion.slide-sheets-from-their-edge', 'force', 'loud'] }]);
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /force must be/);
    const ok = await act({ cookie }, [{ cmd: 'set', args: ['motion.slide-sheets-from-their-edge', 'force', 'always'] }, { cmd: 'approve', args: ['motion.slide-sheets-from-their-edge'] }]);
    assert.equal(ok.status, 200);
    assert.match(readFileSync(join(vps, 'atoms', 'laws', 'motion', 'slide-sheets-from-their-edge.md'), 'utf8'), /status: approved[\s\S]*force: always/);
    assert.match(git(home, '--git-dir', remote, 'log', '--oneline', '-1'), /grimlaw set/);
  } finally { p.kill(); }
});
