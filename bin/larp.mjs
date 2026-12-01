#!/usr/bin/env node
import { commands, HELP } from '../src/commands.mjs';

const VALUE_FLAGS = new Set(['book', 'kind', 'n', 'chars', 'domain', 'force', 'scope', 'basis', 'said', 'shown', 'verdict', 'project', 'law', 'owner', 'name', 'as', 'reason', 'threshold']);
const BOOL_FLAGS = new Set(['write', 'all', 'approve', 'list']);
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
} else if (!cmd || cmd === 'help' || cmd === '--help' || !commands[cmd]) {
  console.log(HELP);
  process.exit(cmd && !['help', '--help'].includes(cmd) ? 1 : 0);
} else {
  try {
    await commands[cmd](args, opts);
  } catch (e) {
    console.error(`larp ${cmd}: ${e.message}`);
    process.exit(1);
  }
}
