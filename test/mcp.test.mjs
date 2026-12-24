import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-mcp-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config') };
const book = join(home, 'b');

function session(messages) {
  return new Promise((resolve, reject) => {
    const p = spawn('node', [BIN, 'mcp', '--book', book], { env });
    const replies = new Map();
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d;
      for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { const m = JSON.parse(buf.slice(0, i)); replies.set(m.id, m); }
      if (messages.filter((m) => m.id !== undefined).every((m) => replies.has(m.id))) { p.kill(); resolve(replies); }
    });
    p.on('error', reject);
    for (const m of messages) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
    setTimeout(() => { p.kill(); reject(new Error('timeout')); }, 8000);
  });
}

test('mcp: handshake, tools, draft and capture; approving is not exposed', async () => {
  execFileSync('node', [BIN, 'init', book, '--owner', 'Ada'], { env });
  const r = await session([
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'grimlaw_draft_law', arguments: { title: 'Calm not springy', domain: 'motion', rule: 'Sheets slide in with ease-out and no overshoot.', force: 'always', scope: 'universal', basis: 'taste' } } },
    { id: 4, method: 'tools/call', params: { name: 'grimlaw_capture', arguments: { said: 'too bouncy', shown: 'toast with a spring', title: 'Toast spring', verdict: 'reject', law: 'motion.calm-not-springy' } } },
    { id: 5, method: 'tools/call', params: { name: 'grimlaw_find', arguments: { query: 'bounce overshoot' } } },
    { id: 6, method: 'tools/call', params: { name: 'grimlaw_approve', arguments: { ids: ['motion.calm-not-springy'] } } },
    { id: 7, method: 'nope' },
  ]);
  assert.equal(r.get(1).result.serverInfo.name, 'grimlaw');
  const { domains } = JSON.parse(readFileSync(join(book, 'grimlaw.json'), 'utf8'));
  assert.ok(domains.length);
  assert.ok(r.get(1).result.instructions.startsWith('Ada keeps how they judge work'));
  assert.ok(r.get(1).result.instructions.includes(`in these areas: ${domains.join(', ')}, call grimlaw_brief`));
  const names = r.get(2).result.tools.map((t) => t.name);
  assert.ok(names.includes('grimlaw_brief') && names.includes('grimlaw_capture'));
  assert.ok(!names.includes('grimlaw_approve') && !names.includes('grimlaw_retire'));
  assert.match(r.get(3).result.content[0].text, /Drafted motion\.calm-not-springy/);
  assert.match(readFileSync(join(book, 'atoms/laws/motion/calm-not-springy.md'), 'utf8'), /status: draft[\s\S]*Sheets slide in/);
  assert.match(r.get(4).result.content[0].text, /Linked/);
  assert.match(r.get(5).result.content[0].text, /motion\.calm-not-springy/);
  assert.equal(r.get(6).result.isError, true);
  assert.equal(r.get(7).error.code, -32601);
});
