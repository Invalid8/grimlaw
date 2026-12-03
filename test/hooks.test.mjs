import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/larp.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'larp-hooks-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config'), CLAUDE_CONFIG_DIR: join(home, 'claude') };
const larp = (args, input) => execFileSync('node', [BIN, ...args], { cwd: home, env, encoding: 'utf8', input });

test('the prompt hook speaks only for reactions, and never fails', () => {
  larp(['init', join(home, 'book'), '--owner', 'Ada']);
  const out = larp(['hook', 'prompt'], JSON.stringify({ prompt: 'the header feels too heavy on the left' }));
  const ctx = JSON.parse(out).hookSpecificOutput;
  assert.equal(ctx.hookEventName, 'UserPromptSubmit');
  assert.match(ctx.additionalContext, /Ada may be reacting[\s\S]*larp capture --book ".*book"/);
  assert.equal(larp(['hook', 'prompt'], JSON.stringify({ prompt: 'run the tests and push the branch' })), '');
  assert.equal(larp(['hook', 'prompt'], JSON.stringify({ prompt: '/review the sidebar' })), '');
  assert.equal(larp(['hook', 'prompt'], 'not json'), '');
});

test('hooks install and remove keep the rest of the settings', () => {
  const file = join(home, 'claude', 'settings.json');
  mkdirSync(join(home, 'claude'), { recursive: true });
  writeFileSync(file, JSON.stringify({ theme: 'dark', hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'other' }] }] } }));
  assert.match(larp(['hooks']), /Not installed/);
  larp(['hooks', 'install']);
  larp(['hooks', 'install']);
  let s = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(s.theme, 'dark');
  assert.equal(s.hooks.UserPromptSubmit.length, 2);
  assert.match(s.hooks.UserPromptSubmit[1].hooks[0].command, /larp\.mjs" hook prompt$/);
  assert.match(larp(['hooks']), /Installed/);
  larp(['hooks', 'remove']);
  s = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(s, { theme: 'dark', hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'other' }] }] } });
});
