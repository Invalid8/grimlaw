#!/usr/bin/env node
import { resolve } from 'node:path';
import { commands, HELP } from '../src/commands.mjs';
import { findBookRoot, openBook } from '../src/book.mjs';
import { withSync } from '../src/sync.mjs';

const VALUE_FLAGS = new Set(['owner-token', 'book', 'kind', 'n', 'chars', 'domain', 'force', 'scope', 'basis', 'said', 'shown', 'verdict', 'project', 'law', 'owner', 'name', 'as', 'reason', 'threshold', 'port', 'host', 'token', 'machine']);
const BOOL_FLAGS = new Set(['write', 'all', 'approve', 'list', 'no-sync', 'file', 'no-open']);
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
  try { serve(opts); } catch (e) { console.error(`larp serve: ${e.message}`); process.exit(1); }
} else if (cmd === 'hook' && args[0] === 'prompt') {
  const { promptHook } = await import('../src/hooks.mjs');
  await promptHook();
} else if (cmd === 'hooks') {
  const { hooks } = await import('../src/hooks.mjs');
  try { hooks(args); } catch (e) { console.error(`larp hooks: ${e.message}`); process.exit(1); }
} else if (cmd === 'view' && process.stdout.isTTY && !opts.file) {
  const { viewBook } = await import('../src/serve.mjs');
  try { viewBook(opts); } catch (e) { console.error(`larp view: ${e.message}`); process.exit(1); }
} else if (!cmd || cmd === 'help' || cmd === '--help' || !commands[cmd]) {
  console.log(HELP);
  process.exit(cmd && !['help', '--help'].includes(cmd) ? 1 : 0);
} else {
  try {
    const root = opts.book ? resolve(opts.book) : findBookRoot();
    const book = root && !opts['no-sync'] ? openBook(root) : null;
    const quietIndex = async () => { const log = console.log; console.log = () => {}; try { commands.index([], opts); } finally { console.log = log; } };
    await withSync(book, cmd, args, () => commands[cmd](args, opts), quietIndex);
  } catch (e) {
    console.error(`larp ${cmd}: ${e.message}`);
    process.exit(1);
  }
}
