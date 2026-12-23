import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
function place(change = {}) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'grimlaw-safety-')));
  const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config'), XDG_DATA_HOME: join(home, 'data'), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_EDITOR: 'true', ...change };
  const run = (cwd, ...args) => { const r = spawnSync('node', [BIN, ...args], { cwd, env, encoding: 'utf8', timeout: 60_000 }); assert.ok(!r.error, `grimlaw ${args.join(' ')}: ${r.error?.code}\n${r.stdout}${r.stderr}`); return { code: r.status, out: r.stdout + r.stderr }; };
  const ok = (cwd, ...args) => { const r = run(cwd, ...args); assert.equal(r.code, 0, r.out); return r.out; };
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
  return { home, run, ok, git, book: join(home, 'book') };
}
const write = (p, text) => writeFileSync(p, text), read = (p) => readFileSync(p, 'utf8');

test('init never replaces files that are already there', () => {
  const { home, run } = place(), project = join(home, 'project');
  mkdirSync(project);
  write(join(project, 'AGENTS.md'), 'mine\n');
  write(join(project, '.gitignore'), '.env\n');
  const { code, out } = run(project, 'init', '.', '--owner', 'Ada');
  assert.equal(code, 1);
  assert.match(out, /already has .*AGENTS\.md/);
  assert.match(out, /\.gitignore/);
  assert.equal(read(join(project, 'AGENTS.md')), 'mine\n');
  assert.equal(read(join(project, '.gitignore')), '.env\n');
  assert.deepEqual(readdirSync(project).sort(), ['.gitignore', 'AGENTS.md']);
});

test('asking for help or the version never runs the command', () => {
  const { home, run, ok } = place();
  assert.match(ok(home, 'init', '--help'), /grimlaw init \[dir\]/);
  assert.ok(!existsSync(join(home, '--help')));
  assert.equal(ok(home, '--version').trim(), version);
  assert.match(run(home, 'nonsense').out, /no command nonsense/);
  assert.match(run(home, 'init', '--ownr', 'Ada').out, /no option --ownr/);
  assert.ok(!existsSync(join(home, 'config')));
});

function clash() {
  const p = place(), { home, ok, git } = p, remote = join(home, 'remote.git'), a = join(home, 'a'), b = join(home, 'b');
  git(home, 'init', '-q', '--bare', '-b', 'main', remote);
  ok(home, 'init', a, '--owner', 'Ada');
  git(a, 'init', '-q', '-b', 'main');
  git(a, 'remote', 'add', 'origin', remote);
  const law = ok(a, 'new', 'law', '--domain', 'motion', 'Slide in').trim(), file = law.slice(a.length + 1);
  ok(a, 'set', 'motion.slide-in', 'body', 'Things slide.');
  ok(a, 'sync');
  git(home, 'clone', '-q', remote, b);
  ok(b, 'set', 'motion.slide-in', 'body', 'Things slide fast.');
  ok(b, 'sync');
  ok(a, 'set', 'motion.slide-in', 'body', 'Things slide slowly.');
  const first = p.run(a, 'sync');
  assert.match(first.out, /changed on both machines: atoms\/laws\/motion\/slide-in\.md/);
  assert.match(first.out, /git pull --rebase/);
  const pull = (...args) => assert.throws(() => git(a, 'pull', ...args, 'origin', 'main'));
  const settle = () => { write(join(a, file), read(join(a, file)).replace(/<{7}[\s\S]*>{7}[^\n]*/, 'Things slide.')); git(a, 'add', file); };
  const pushed = () => git(home, '--git-dir', remote, 'show', `main:${file.replaceAll('\\', '/')}`);
  return { ...p, a, file, pull, settle, pushed };
}

test('a sync clash resolved with a merge is pushed', () => {
  const { a, ok, git, pull, settle, pushed } = clash();
  pull('--no-rebase');
  settle();
  git(a, 'commit', '-q', '-m', 'both');
  assert.match(ok(a, 'sync'), /pushed to/);
  assert.match(pushed(), /Things slide\.\n/);
});

test('syncing in the middle of a clash saves no markers and undoes no work', () => {
  const { a, file, run, ok, git, pull, settle, pushed } = clash();
  pull('--rebase');
  const half = read(join(a, file));
  const { code, out } = run(a, 'sync');
  assert.equal(code, 1);
  assert.match(out, /still being resolved[\s\S]*git rebase --continue/);
  assert.equal(read(join(a, file)), half);
  settle();
  git(a, 'rebase', '--continue');
  ok(a, 'sync');
  assert.doesNotMatch(pushed(), /<<<<<<<|>>>>>>>/);
});

test('leftover clash markers are never pushed, and check names them', () => {
  const { a, file, run, git, pushed, pull } = clash();
  pull('--no-rebase');
  git(a, 'add', file);
  git(a, 'commit', '-q', '-m', 'forgot the markers');
  assert.match(run(a, 'sync').out, /both sides of a clash/);
  assert.doesNotMatch(pushed(), /<<<<<<</);
  assert.match(run(a, 'check').out, /motion\.slide-in: a sync clash was never resolved/);
});

test('one unreadable settings file never stops the other agents, and is named', () => {
  const { home, book, run, ok } = place();
  for (const d of ['.codex', '.gemini', '.cursor']) mkdirSync(join(home, d));
  const settings = join(home, '.gemini', 'settings.json'), mine = '{\n  // my note\n  "theme": "dark"\n}\n';
  write(settings, mine);
  ok(home, 'init', book, '--owner', 'Ada');
  const on = run(home, 'connect');
  assert.equal(on.code, 1);
  assert.match(on.out, /Gemini CLI\s+not finished: .*settings\.json/);
  assert.match(on.out, /Codex\s+knows your book/);
  assert.match(on.out, /Cursor\s+can use your book/);
  const off = run(home, 'disconnect');
  assert.match(off.out, /Gemini CLI\s+not finished/);
  assert.doesNotMatch(read(join(home, '.gemini', 'GEMINI.md')), /grimlaw:start/);
  assert.doesNotMatch(read(join(home, '.codex', 'AGENTS.md')), /grimlaw:start/);
  assert.equal(read(settings), mine);
});

test('outside a book, commands use the personal book', () => {
  const { home, book, run, ok } = place(), project = join(home, 'project');
  mkdirSync(project);
  assert.match(run(project, 'capture', '--said', 'too tight', 'Row').out, /No book of your own yet/);
  ok(home, 'init', book, '--owner', 'Ada');
  ok(project, 'capture', '--said', 'the row is too tight', 'Tight row');
  assert.equal(readdirSync(join(book, 'atoms', 'cases')).length, 1);
  assert.deepEqual(readdirSync(project), []);
});

test('the id a brief prints works in every command that changes the book', () => {
  const { home, book, ok } = place(), team = join(home, 'team'), name = 'My book';
  ok(home, 'init', book, '--owner', 'Ada', '--name', name);
  ok(home, 'init', team, '--name', 'Crew', '--as', 'team');
  ok(book, 'new', 'law', '--domain', 'motion', 'Slide in');
  const id = `${name}:motion.slide-in`;
  ok(book, 'set', id, 'body', 'Things slide into place on a phone.');
  ok(book, 'approve', id);
  assert.match(ok(home, 'brief', 'slide a phone screen into place'), new RegExp(id));
  const path = ok(book, 'capture', '--said', 'love how it slides', '--law', id, 'Sheet').split('\n')[0];
  assert.match(read(path), /example_of: \[motion\.slide-in\]/);
  ok(book, 'new', 'law', '--domain', 'motion', 'Ease out');
  ok(book, 'link', id, 'related', `${name}:motion.ease-out`);
  assert.match(read(join(book, 'atoms', 'laws', 'motion', 'ease-out.md')), /related: \[motion\.slide-in\]/);
  assert.match(read(join(book, 'atoms', 'laws', 'motion', 'slide-in.md')), /related: \[motion\.ease-out\]/);
  ok(book, 'unlink', id, 'related', `${name}:motion.ease-out`);
  assert.match(read(join(book, 'atoms', 'laws', 'motion', 'ease-out.md')), /related: \[\]/);
});

test('a rule nobody wrote is never approved and never reaches an agent', () => {
  const { home, book, run, ok } = place();
  ok(home, 'init', book, '--owner', 'Ada');
  const path = ok(book, 'new', 'law', '--domain', 'words', '--force', 'always', 'Say it plainly').trim();
  const { code, out } = run(book, 'approve', 'words.say-it-plainly');
  assert.equal(code, 1);
  assert.match(out, /placeholder/);
  write(path, read(path).replace('status: draft', 'status: approved'));
  assert.doesNotMatch(ok(book, 'brief', 'say it plainly in the words'), /Say it plainly/);
  assert.match(run(book, 'check').out, /words\.say-it-plainly: approved, but it still has the placeholder/);
});

test('a draft from a skill waits behind the approved rule it clashes with', () => {
  const { home, book, ok } = place();
  ok(home, 'init', book, '--owner', 'Ada');
  write(join(home, 'mine.md'), '- Never use bounce easing on buttons.\n');
  write(join(home, 'SKILL.md'), '- Always use bounce easing on buttons.\n');
  ok(book, 'import', join(home, 'mine.md'), '--domain', 'motion', '--write', '--approve');
  assert.match(ok(book, 'absorb', join(home, 'SKILL.md'), '--domain', 'skill', '--write'), /MAY CLASH/);
  const brief = ok(book, 'brief', 'bounce easing on buttons');
  assert.match(brief, /Never use bounce easing/);
  assert.doesNotMatch(brief, /Always use bounce easing/);
});

test('titles in any script get their own ids', () => {
  const { home, book, ok } = place();
  ok(home, 'init', book, '--owner', 'Ada');
  for (const title of ['漢字を使う', '余白を広く', 'Òfin tó dára', '🎉']) ok(book, 'new', 'law', '--domain', 'words', title);
  assert.deepEqual(readdirSync(join(book, 'atoms', 'laws', 'words')).sort(), ['ofin-to-dara.md', 'untitled.md', '余白を広く.md', '漢字を使う.md'].map((n) => n.normalize('NFC')).sort());
  assert.match(ok(book, 'show', 'words.余白を広く'), /title: 余白を広く/);
  ok(book, 'capture', '--said', '余白が狭いのが嫌だ', '余白');
  assert.match(readdirSync(join(book, 'atoms', 'cases'))[0], /余白\.md$/);
  ok(book, 'check');
});

test('pack says why it will not write into a folder that is not a pack', () => {
  const { home, book, run, ok } = place(), folder = join(home, 'site');
  ok(home, 'init', book, '--owner', 'Ada');
  write(join(home, 'mine.md'), '- Never use bounce easing on buttons.\n');
  ok(book, 'import', join(home, 'mine.md'), '--domain', 'motion', '--write', '--approve');
  mkdirSync(folder);
  write(join(folder, 'README.md'), 'mine\n');
  assert.match(run(book, 'pack', folder).out, /not a pack grimlaw made/);
  assert.equal(read(join(folder, 'README.md')), 'mine\n');
});

test('look keeps its screenshots beside the work and out of its git', (t) => {
  // Chrome on Windows never starts under a made-up user folder.
  const { home, run, git } = place({ USERPROFILE: process.env.USERPROFILE });
  git(home, 'init', '-q');
  write(join(home, 'page.html'), '<p>hello');
  const { out } = run(home, 'look', 'page.html');
  if (/No Chrome/.test(out)) return t.skip('no browser on this machine');
  const shot = out.split('\n')[0];
  assert.ok(shot.startsWith(join(home, '.grimlaw', 'look')), out);
  assert.ok(existsSync(shot));
  assert.equal(git(home, 'status', '--porcelain', '--untracked-files=all', '--', '.grimlaw'), '');
});
