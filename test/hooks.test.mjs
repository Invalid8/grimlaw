import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-hooks-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config'), CLAUDE_CONFIG_DIR: join(home, 'claude') };
const grimlaw = (args, input) => execFileSync('node', [BIN, ...args], { cwd: home, env, encoding: 'utf8', input });

test('the prompt hook speaks only for reactions, and never fails', () => {
  grimlaw(['init', join(home, 'book'), '--owner', 'Ada']);
  const out = grimlaw(['hook', 'prompt'], JSON.stringify({ prompt: 'the header feels too heavy on the left' }));
  const ctx = JSON.parse(out).hookSpecificOutput;
  assert.equal(ctx.hookEventName, 'UserPromptSubmit');
  assert.match(ctx.additionalContext, /Ada may be reacting[\s\S]*grimlaw capture --book ".*book"/);
  assert.equal(grimlaw(['hook', 'prompt'], JSON.stringify({ prompt: 'run the tests and push the branch' })), '');
  assert.equal(grimlaw(['hook', 'prompt'], JSON.stringify({ prompt: '/review the sidebar' })), '');
  assert.equal(grimlaw(['hook', 'prompt'], 'not json'), '');
});

test('in Antigravity the reminder speaks once for each message, in its own format', () => {
  const ask = (invocationNum, lastUserInput) => grimlaw(['hook', 'prompt', 'PreInvocation'], JSON.stringify({ invocationNum, lastUserInput }));
  const { injectSteps } = JSON.parse(ask(0, 'the header feels too heavy on the left'));
  assert.match(injectSteps[0].systemMessage.systemMessage, /Ada may be reacting[\s\S]*grimlaw capture/);
  assert.equal(ask(1, 'the header feels too heavy on the left'), '');
  assert.equal(ask(0, 'run the tests and push the branch'), '');
});

test('hooks install and remove keep the rest of the settings', () => {
  const file = join(home, 'claude', 'settings.json');
  mkdirSync(join(home, 'claude'), { recursive: true });
  writeFileSync(file, JSON.stringify({ theme: 'dark', hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'other' }] }] } }));
  assert.match(grimlaw(['hooks']), /Not installed/);
  grimlaw(['hooks', 'install']);
  grimlaw(['hooks', 'install']);
  let s = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(s.theme, 'dark');
  assert.equal(s.hooks.UserPromptSubmit.length, 2);
  assert.match(s.hooks.UserPromptSubmit[1].hooks[0].command, /grimlaw\.mjs" hook prompt$/);
  assert.match(grimlaw(['hooks']), /Installed/);
  grimlaw(['hooks', 'remove']);
  s = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(s, { theme: 'dark', hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: 'other' }] }] } });
});
