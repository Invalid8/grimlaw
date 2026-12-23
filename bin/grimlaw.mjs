#!/usr/bin/env node
import { resolve } from 'node:path';
import { commands, HELP } from '../src/commands.mjs';
import { findBookRoot, openBook } from '../src/book.mjs';
import { withSync } from '../src/sync.mjs';

const VALUE_FLAGS = new Set(['owner-token', 'book', 'kind', 'n', 'chars', 'domain', 'force', 'scope', 'basis', 'said', 'shown', 'verdict', 'add', 'project', 'law', 'skip', 'owner', 'name', 'as', 'reason', 'threshold', 'port', 'host', 'token', 'machine', 'out', 'storage']);
const BOOL_FLAGS = new Set(['write', 'all', 'approve', 'list', 'no-sync', 'file', 'no-open', 'server']);
const [cmd, ...rest] = process.argv.slice(2);
const args = [], opts = {};
for (let i = 0; i < rest.length; i++) {
  const m = rest[i].match(/^--?([\w-]+)$/);
  if (m && VALUE_FLAGS.has(m[1])) opts[m[1]] = rest[++i];
  else if (m && BOOL_FLAGS.has(m[1])) opts[m[1]] = true;
  else args.push(rest[i]);
}
if (cmd === 'mcp') {
  const { serve } = await import('../src/mcp.mjs');
  serve(opts);
} else if (cmd === 'serve') {
  const { serve } = await import('../src/serve.mjs');
  try { serve(opts); } catch (e) { console.error(`grimlaw serve: ${e.message}`); process.exit(1); }
} else if (cmd === 'hook' && args[0] === 'prompt') {
  const { promptHook } = await import('../src/hooks.mjs');
  await promptHook(args[1]);
} else if (cmd === 'hooks') {
  const { hooks } = await import('../src/hooks.mjs');
  try { hooks(args); } catch (e) { console.error(`grimlaw hooks: ${e.message}`); process.exit(1); }
} else if (['connect', 'disconnect', 'guide'].includes(cmd)) {
  const agents = await import('../src/agents.mjs');
  try { agents[cmd](opts); } catch (e) { console.error(`grimlaw ${cmd}: ${e.message}`); process.exit(1); }
} else if (cmd === 'look') {
  const { look } = await import('../src/look.mjs');
  if (!args[0]) { console.error('usage: grimlaw look <page[#screen]> … [--storage test-data.json] [--out folder]   (phone and desktop screenshots, light and dark, of every screen)'); process.exit(1); }
  try { console.log(`${(await look(args, { out: opts.out && resolve(opts.out), storage: opts.storage })).join('\n')}\nOpen every one of these and look hard before you show the work.`); } catch (e) { console.error(`grimlaw look: ${e.message}`); process.exit(1); }
} else if (cmd === 'open' || cmd === 'close') {
  const { openApp, closeApp } = await import('../src/serve.mjs');
  try { await (cmd === 'open' ? openApp : closeApp)(opts); } catch (e) { console.error(`grimlaw ${cmd}: ${e.message}`); process.exit(1); }
} else if (cmd === 'view' && (process.stdout.isTTY || opts.server) && !opts.file) {
  const { viewBook } = await import('../src/serve.mjs');
  try { viewBook(opts); } catch (e) { console.error(`grimlaw view: ${e.message}`); process.exit(1); }
} else if (!cmd || cmd === 'help' || cmd === '--help' || !commands[cmd]) {
  console.log(HELP);
  process.exit(cmd && !['help', '--help'].includes(cmd) ? 1 : 0);
} else {
  try {
    const root = opts.book ? resolve(opts.book) : findBookRoot();
    const book = root && !opts['no-sync'] ? openBook(root) : null;
    const quietIndex = async () => { const log = console.log; console.log = () => {}; try { commands.index([], opts); } finally { console.log = log; } };
    await withSync(book, cmd, args, () => commands[cmd](args, opts), quietIndex);
    if (cmd === 'init') await offerAgents(resolve(args[0] || '.'));
  } catch (e) {
    console.error(`grimlaw ${cmd}: ${e.message}`);
    process.exit(1);
  }
}

async function offerAgents(book) {
  const { agentNames, connect } = await import('../src/agents.mjs');
  const names = agentNames();
  if (!names.length) return;
  if (!process.stdin.isTTY || !process.stdout.isTTY) return console.log(`If you are an agent, ask the owner whether ${names.join(', ')} should know this book. On a yes, run: grimlaw connect --book "${book}"`);
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`\nLet ${names.join(', ')} use this book? You won't need to remember any commands. [Y/n] `)).trim();
  rl.close();
  if (!/^n/i.test(answer)) connect({ book });
}
