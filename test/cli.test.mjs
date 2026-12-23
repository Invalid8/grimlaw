import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-test-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config') };
const grimlaw = (cwd, ...args) => execFileSync('node', [BIN, ...args], { cwd, env, encoding: 'utf8' });
const fails = (cwd, ...args) => { try { grimlaw(cwd, ...args); return null; } catch (e) { return e.stdout + e.stderr; } };

const ada = join(home, 'ada');
const pack = join(home, 'pack');

function law(book, path, header, body) {
  writeFileSync(join(book, 'atoms', 'laws', path), `---\n${header}\nlinks:\n  derived_from: []\n---\n\n${body}\n`);
}

test('init creates a registered book with an owner', () => {
  const out = grimlaw(home, 'init', ada, '--owner', 'Ada');
  assert.match(out, /New book "ada"/);
  assert.equal(JSON.parse(readFileSync(join(ada, 'grimlaw.json'), 'utf8')).owner, 'Ada');
  assert.match(readFileSync(join(ada, 'AGENTS.md'), 'utf8'), /Ada's skill book/);
  assert.match(grimlaw(home, 'books'), /personal\s+.*ada/);
  assert.match(readFileSync(join(ada, '.gitignore'), 'utf8'), /^\.grimlaw\/$/m);
  assert.match(readFileSync(join(ada, '.gitattributes'), 'utf8'), /eol=lf/);
});

test('new, capture and index link a case to its law', () => {
  const path = grimlaw(ada, 'new', 'law', '--domain', 'motion', '--force', 'always', 'Fluid over fady').trim();
  writeFileSync(path, readFileSync(path, 'utf8').replace('status: draft', 'status: approved').replace(/The rule in one or two sentences\..*/s, 'Things move into place; a crossfade between layouts is never enough.\n'));
  grimlaw(ada, 'capture', '--said', 'feels too fady', '--shown', 'a crossfade between button sets', '--verdict', 'reject', '--law', 'motion.fluid-over-fady', 'Welcome buttons');
  grimlaw(ada, 'index');
  assert.match(readFileSync(path, 'utf8'), /derived_from: \[case\.\d{4}-\d\d-\d\d-welcome-buttons\]/);
  assert.match(readFileSync(join(ada, 'views', 'laws.md'), 'utf8'), /\[ALWAYS\] \*\*Fluid over fady\.\*\*/);
});

test('an unlinked capture points to the closest law with a ready link line', () => {
  const out = grimlaw(ada, 'capture', '--said', 'the steps just crossfade', '--shown', 'onboarding buttons fading between steps', 'Onboarding steps');
  assert.match(out, /closest laws[\s\S]*motion\.fluid-over-fady/);
  assert.match(out, /grimlaw link case\.\d{4}-\d\d-\d\d-onboarding-steps example_of <law id>/);
});

test('find widens through nerves', () => {
  assert.match(grimlaw(ada, 'find', 'opacity transition'), /motion\.fluid-over-fady/);
});

test('check flags a project fact inside a universal law', () => {
  law(ada, 'motion/accent.md', 'id: visual.accent\nkind: law\ntitle: Use the accent\ndomain: visual\nstatus: approved\nforce: always\nscope: universal\nbasis: taste', 'Buttons use #2563EB with Inter.');
  const out = fails(ada, 'check');
  assert.match(out, /possible project fact in universal law visual\.accent: #2563EB, Inter/);
});

test('briefs keep project specs to their project, and books stack by role', () => {
  writeFileSync(join(ada, 'atoms', 'laws', 'motion', 'accent.md'), readFileSync(join(ada, 'atoms', 'laws', 'motion', 'accent.md'), 'utf8').replace('scope: universal', 'scope: project:Orbit').replace('force: always', 'force: spec'));
  grimlaw(home, 'init', pack, '--owner', 'Motion school', '--as', 'pack');
  law(pack, 'motion.md', 'id: motion.ease-out-entrances\nkind: law\ntitle: Entrances ease out\ndomain: motion\nstatus: approved\nforce: default\nscope: universal\nbasis: consensus', 'Things entering the screen decelerate into place with an ease-out curve.');
  const other = grimlaw(ada, 'brief', 'button colour and entrance animation for a checkout page');
  assert.doesNotMatch(other, /visual\.accent/);
  assert.match(other, /pack:motion\.ease-out-entrances/);
  assert.match(other, /from pack book pack/);
  assert.match(grimlaw(ada, 'brief', 'button colour for Orbit'), /SPEC · Orbit/);
});

test('eval reports recall', () => {
  writeFileSync(join(ada, 'evals', 'queries.json'), JSON.stringify([{ q: 'crossfade looks weak', expect: ['motion.fluid-over-fady'] }]));
  assert.match(grimlaw(ada, 'eval'), /recall 1\/1/);
});

test('every command explains itself when used wrongly', () => {
  const cases = readdirSync(join(ada, 'atoms', 'cases')).length;
  assert.match(fails(home, 'new', 'law'), /inside a book/);
  assert.match(fails(ada, 'new', 'law'), /usage: grimlaw new/);
  assert.match(fails(home, 'brief'), /usage: grimlaw brief/);
  assert.match(grimlaw(home, 'help'), /grimlaw brief "<task>"/);
  assert.equal(readdirSync(join(ada, 'atoms', 'cases')).length, cases);
});

test('books add clones a git book as a pack, and update pulls it', () => {
  const src = join(home, 'pack-src');
  grimlaw(home, 'init', src, '--owner', 'Pack', '--as', 'pack');
  execFileSync('git', ['init', '-q', src]);
  execFileSync('git', ['-C', src, 'add', '-A']);
  execFileSync('git', ['-C', src, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init']);
  const envData = { ...env, XDG_DATA_HOME: join(home, 'data') };
  const out = execFileSync('node', [BIN, 'books', 'add', `file://${src}`], { cwd: home, env: envData, encoding: 'utf8' });
  assert.match(out, /added file:\/\/.* as pack/);
  assert.match(execFileSync('node', [BIN, 'books'], { cwd: home, env: envData, encoding: 'utf8' }), /\(from file:\/\//);
  assert.match(execFileSync('node', [BIN, 'books', 'update'], { cwd: home, env: envData, encoding: 'utf8' }), /file:\/\/.* is up to date/);
});

test('index writes a browse page with the book embedded', () => {
  grimlaw(ada, 'index');
  const html = readFileSync(join(ada, 'views', 'book.html'), 'utf8');
  assert.match(html, /<title>Ada’s grimoire · grimlaw<\/title>/);
  assert.match(html, /"id":"motion\.fluid-over-fady"/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="?https?:|url\(https?:/);
  assert.match(html, /font\/woff2;base64/);
});

test('a book reached through a linked folder is still one book', () => {
  const linked = join(home, 'linked');
  symlinkSync(ada, linked, 'junction');
  const own = (cwd, ...args) => grimlaw(cwd, ...args).match(/^ada \(personal\)/gm);
  assert.equal(own(linked, 'stats').length, 1);
  grimlaw(home, 'books', 'add', linked);
  assert.equal(grimlaw(home, 'books').match(/^personal/gm).length, 1);
  assert.equal(own(home, 'stats').length, 1);
});

test('a capture never replaces another, and never links to a law that is not there', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'grimlaw-capture-')), 'book');
  grimlaw(tmpdir(), 'init', dir, '--owner', 'Ada');
  for (const said of ['the first words', 'the second words']) grimlaw(dir, 'capture', '--said', said, '--shown', 'a page', 'Same title');
  const cases = readdirSync(join(dir, 'atoms/cases')).map((f) => readFileSync(join(dir, 'atoms/cases', f), 'utf8')).join('');
  assert.match(cases, /the first words[\s\S]*the second words|the second words[\s\S]*the first words/);
  assert.throws(() => execFileSync('node', [BIN, 'capture', '--said', 'x', '--law', 'motion.gone', 'Other'], { cwd: dir, env, stdio: 'pipe' }), /no atom motion.gone/);
});
