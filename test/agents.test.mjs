import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-agents-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config'), CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '' };
const grimlaw = (...args) => execFileSync('node', [BIN, ...args], { cwd: home, env, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const file = (...p) => readFileSync(join(home, ...p), 'utf8');
const json = (...p) => JSON.parse(file(...p));
const book = join(home, 'grimoire');
after(() => grimlaw('close', '--book', book));

test('the guide walks an agent through a first book, then through everything else', () => {
  assert.match(grimlaw('guide'), /grimlaw init <folder> --owner/);
  for (const d of ['.claude', '.codex', '.gemini', '.copilot', '.cursor', join('.config', 'opencode')]) mkdirSync(join(home, d), { recursive: true });
  assert.match(grimlaw('init', book, '--owner', 'Ada'), /ask the owner whether Claude Code, Codex, Gemini CLI, OpenCode, Copilot CLI, Cursor should know this book/);
  assert.ok(!existsSync(join(home, '.codex', 'AGENTS.md')));
  const guide = grimlaw('guide');
  assert.match(guide, /"open my book".*grimlaw open/);
  assert.match(guide, /Ada never needs to know a grimlaw command/);
  assert.doesNotMatch(guide, /\{\{owner\}\}/);
});

test('connect teaches every agent in its own place and disconnect leaves no trace', () => {
  const rules = '# My rules\n\n- Be brief.\n';
  writeFileSync(join(home, '.codex', 'AGENTS.md'), rules);
  writeFileSync(join(home, '.claude', 'CLAUDE.md'), '- My taste lives in my grimlaw book.\n');
  writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ theme: 'dark' }));
  writeFileSync(join(home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
  grimlaw('connect');
  const out = grimlaw('connect');
  assert.match(out, /Claude Code\s+already has your own words about grimlaw/);
  assert.match(out, /OpenCode\s+reads Claude Code’s instructions/);
  assert.equal(file('.claude', 'CLAUDE.md'), '- My taste lives in my grimlaw book.\n');
  assert.ok(!existsSync(join(home, '.config', 'opencode', 'AGENTS.md')));
  for (const f of [['.codex', 'AGENTS.md'], ['.gemini', 'GEMINI.md'], ['.copilot', 'copilot-instructions.md']]) {
    assert.equal(file(...f).match(/grimlaw:start/g).length, 1, f.join('/'));
    assert.ok(file(...f).includes(`grimlaw guide --book "${book}"`));
  }
  assert.ok(file('.codex', 'AGENTS.md').startsWith(rules));
  assert.match(json('.codex', 'hooks.json').hooks.UserPromptSubmit[0].hooks[0].command, /hook prompt$/);
  assert.equal(json('.gemini', 'settings.json').hooks.BeforeAgent.length, 1);
  assert.deepEqual(Object.keys(json('.cursor', 'mcp.json').mcpServers), ['other', 'grimlaw']);

  const fresh = file('.codex', 'AGENTS.md');
  writeFileSync(join(home, '.codex', 'AGENTS.md'), fresh.replace(/- \*\*Before you show[^\n]*\n/, '- An old line from an older grimlaw.\n'));
  execFileSync('node', [BIN, 'hook', 'prompt'], { cwd: home, env, input: '{"prompt":"what time is it"}' });
  assert.equal(file('.codex', 'AGENTS.md'), fresh);
  assert.equal(file('.claude', 'CLAUDE.md'), '- My taste lives in my grimlaw book.\n');

  const said = execFileSync('node', [BIN, 'hook', 'prompt', 'BeforeAgent'], { cwd: home, env, encoding: 'utf8', input: JSON.stringify({ prompt: 'this looks sloppy' }) });
  assert.equal(JSON.parse(said).hookSpecificOutput.hookEventName, 'BeforeAgent');

  grimlaw('disconnect');
  assert.equal(file('.codex', 'AGENTS.md'), rules);
  assert.ok(!existsSync(join(home, '.gemini', 'GEMINI.md')));
  assert.deepEqual(json('.gemini', 'settings.json'), { theme: 'dark' });
  assert.deepEqual(json('.cursor', 'mcp.json'), { mcpServers: { other: { command: 'x' } } });
});

const filesIn = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true })
  .filter((f) => statSync(join(dir, f)).isFile()).sort().map((f) => [f, readFileSync(join(dir, f), 'utf8')]));

const machine = (...dirs) => {
  const at = mkdtempSync(join(tmpdir(), 'grimlaw-machine-')), config = join(at, '.config');
  const here = { ...env, HOME: at, USERPROFILE: at, XDG_CONFIG_HOME: config, XDG_DATA_HOME: join(at, 'data') };
  for (const d of dirs) mkdirSync(join(at, d), { recursive: true });
  const run = (args, input) => execFileSync('node', [BIN, ...args], { cwd: at, env: here, encoding: 'utf8', input });
  run(['init', join(at, 'grimoire'), '--owner', 'Ada']);
  return { at, config, run, read: (...p) => JSON.parse(readFileSync(join(at, ...p), 'utf8')) };
};

test('connect teaches Antigravity, lets its sandbox read the books and nothing else, and disconnect undoes it', () => {
  const { at, config, run, read } = machine('.gemini/antigravity-cli', '.gemini/config');
  const settings = ['.gemini', 'antigravity-cli', 'settings.json'], hooks = ['.gemini', 'config', 'hooks.json'];
  const mine = { model: 'x', permissions: { allow: ['command(git)', 'read_file(/var/log/app)'], deny: ['command(sudo)'] } };
  const lint = { lint: { PostToolUse: [{ matcher: 'run_command', hooks: [{ command: './lint.sh' }] }] } };
  writeFileSync(join(at, ...settings), `${JSON.stringify(mine, null, 2)}\n`);
  writeFileSync(join(at, ...hooks), `${JSON.stringify(lint, null, 2)}\n`);
  const before = filesIn(join(at, '.gemini'));

  run(['connect']);
  const out = run(['connect']);
  assert.match(out, /Antigravity\s+knows your book, can read it from its sandbox, and is reminded to save your reactions/);
  assert.doesNotMatch(out, /Gemini CLI/);
  assert.equal(readFileSync(join(at, '.gemini', 'GEMINI.md'), 'utf8').match(/grimlaw:start/g).length, 1);
  assert.deepEqual(read(...settings), { ...mine, permissions: { ...mine.permissions, allow: [...mine.permissions.allow, `read_file(${join(config, 'grimlaw')})`, `read_file(${join(at, 'grimoire')})`] } });
  assert.deepEqual(read(...hooks).lint, lint.lint);
  assert.match(read(...hooks).grimlaw.PreInvocation[0].command, /hook prompt PreInvocation$/);

  run(['init', join(at, 'team'), '--owner', 'Team']);
  run(['books', 'add', join(at, 'team'), '--as', 'team']);
  run(['hook', 'prompt', 'PreInvocation'], '{"lastUserInput":"what time is it","invocationNum":0}');
  assert.ok(read(...settings).permissions.allow.includes(`read_file(${join(at, 'team')})`));

  run(['disconnect']);
  assert.deepEqual(filesIn(join(at, '.gemini')), before);
});

test('disconnect leaves no file behind that connect made', () => {
  const { at, run } = machine('.claude', '.codex', '.gemini/antigravity-cli', '.copilot', '.cursor', '.config/opencode');
  writeFileSync(join(at, '.gemini', 'settings.json'), '{\n  "theme": "dark"\n}\n');
  const agents = ['.claude', '.codex', '.gemini', '.copilot', '.cursor', '.config/opencode'], all = () => agents.map((d) => filesIn(join(at, d)));
  const before = all();
  assert.match(run(['connect']), /Gemini CLI[\s\S]*Antigravity/);
  assert.notDeepEqual(all(), before);
  run(['disconnect']);
  assert.deepEqual(all(), before);
});

test('an agent can open the app, which keeps running and is reused', async () => {
  const port = String(7900 + Math.floor(Math.random() * 400));
  const url = (out) => out.match(/http:\/\/localhost:\d+\//)[0];
  const first = grimlaw('open', '--no-open', '--book', book, '--port', port);
  assert.doesNotMatch(first, /owner=/);
  assert.equal(url(grimlaw('open', '--no-open', '--book', book)), url(first));
  assert.match(await (await fetch(url(first).replace('localhost', '127.0.0.1'))).text(), /Ada’s grimoire/);
  assert.match(grimlaw('close', '--book', book), /Stopped/);
  assert.match(grimlaw('close', '--book', book), /not running/);
});

test('an app started before there was a book still closes once the book exists', () => {
  const at = join(home, 'first'), here = { ...env, HOME: at, USERPROFILE: at, XDG_CONFIG_HOME: join(at, 'config'), XDG_DATA_HOME: join(at, 'data') };
  mkdirSync(at);
  const run = (...args) => execFileSync('node', [BIN, ...args], { cwd: at, env: here, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  assert.match(run('open', '--no-open', '--port', String(8400 + Math.floor(Math.random() * 400))), /The app is running at/);
  run('init', join(at, 'grimoire'), '--owner', 'Ada');
  assert.match(run('close'), /Stopped/);
  assert.match(run('close'), /not running/);
});
