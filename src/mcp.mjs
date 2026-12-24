import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';
import { commands } from './commands.mjs';
import { parseAtom, serialise, openBook, VERSION } from './book.mjs';
import { homeRoot } from './shelf.mjs';
import { withSync } from './sync.mjs';

// MCP over stdio: newline-delimited JSON-RPC. Agents can read, capture and draft; approving,
// retiring and superseding stay with the owner, so those are deliberately not exposed.
const TOOLS = [
  { name: 'grimlaw_brief', description: 'Read this before starting any task the book covers. Returns the laws to follow (with strength badges), the lenses to check your work against before showing it, the closest past cases and relevant research.', inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The task in plain words' }, chars: { type: 'number', description: 'Size budget, default 7000' } }, required: ['task'] } },
  { name: 'grimlaw_find', description: 'Search the book.', inputSchema: { type: 'object', properties: { query: { type: 'string' }, kind: { type: 'string', enum: ['law', 'case', 'lens', 'knowledge', 'reference'] }, n: { type: 'number' } }, required: ['query'] } },
  { name: 'grimlaw_show', description: 'Read atoms in full by id.', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] } },
  { name: 'grimlaw_capture', description: "Record a moment the owner praised or rejected something, in their exact words. Do this the same day it happens. Link it to the law it supports when one exists.", inputSchema: { type: 'object', properties: { said: { type: 'string', description: "The owner's exact words" }, shown: { type: 'string', description: 'What they were looking at' }, title: { type: 'string' }, verdict: { type: 'string', enum: ['praise', 'reject'] }, project: { type: 'string' }, law: { type: 'string', description: 'Id of the law this case supports' }, add: { type: 'string', description: 'Id of an existing case: adds more of their words to it instead of making a new one' } }, required: ['said'] } },
  { name: 'grimlaw_draft_law', description: 'Draft a new law when no existing law covers a case. It stays a draft until the owner approves it.', inputSchema: { type: 'object', properties: { title: { type: 'string' }, domain: { type: 'string' }, rule: { type: 'string', description: 'The rule in one or two sentences, then what was rejected, what won and why' }, force: { type: 'string', enum: ['never', 'always', 'default', 'maybe', 'spec'] }, scope: { type: 'string', description: 'universal, a medium from grimlaw.json, or project:<Name>' }, basis: { type: 'string', enum: ['taste', 'consensus', 'both'] }, derived_from: { type: 'array', items: { type: 'string' }, description: 'Case or knowledge ids it comes from' } }, required: ['title', 'domain', 'rule', 'force', 'scope', 'basis'] } },
  { name: 'grimlaw_link', description: 'Link atoms. Pairs (example_of/derived_from, supersedes/superseded_by, related, contradicts) are mirrored automatically.', inputSchema: { type: 'object', properties: { from: { type: 'string' }, type: { type: 'string', enum: ['derived_from', 'example_of', 'related', 'amends', 'exception_to', 'contradicts'] }, to: { type: 'array', items: { type: 'string' } } }, required: ['from', 'type', 'to'] } },
  { name: 'grimlaw_review', description: 'What is waiting for the owner: draft laws, cases not linked to a law, contradictions.', inputSchema: { type: 'object', properties: {} } },
  { name: 'grimlaw_distill', description: 'Group cases that say the same thing and find or draft their law; with all=true, find laws that say the same thing.', inputSchema: { type: 'object', properties: { all: { type: 'boolean' } } } },
];

const TOOL_CMD = { grimlaw_brief: 'brief', grimlaw_find: 'find', grimlaw_show: 'show', grimlaw_capture: 'capture', grimlaw_draft_law: 'new', grimlaw_link: 'link', grimlaw_review: 'review', grimlaw_distill: 'distill' };
function homeBook(opts) {
  const root = homeRoot(opts);
  return root ? openBook(root) : null;
}

export async function run(fn) {
  const out = [], log = console.log, err = console.error, code = process.exitCode;
  console.log = (...a) => out.push(a.join(' '));
  console.error = (...a) => out.push(a.join(' '));
  process.exitCode = 0;
  try { await fn(); return { text: out.join('\n'), isError: !!process.exitCode }; }
  catch (e) { return { text: [...out, e.message].join('\n'), isError: true }; }
  finally { console.log = log; console.error = err; process.exitCode = code; }
}

function call(name, a, base) {
  const book = homeBook(base);
  return withSync(book, TOOL_CMD[name] || '', [], () => dispatch(name, a, base), () => run(() => commands.index([], base)));
}

function dispatch(name, a, base) {
  const o = { ...base };
  switch (name) {
    case 'grimlaw_brief': return run(() => commands.brief([a.task], { ...o, chars: a.chars }));
    case 'grimlaw_find': return run(() => commands.find([a.query], { ...o, kind: a.kind, n: a.n }));
    case 'grimlaw_show': return run(() => commands.show(a.ids, o));
    case 'grimlaw_capture': return run(() => commands.capture(a.title ? [a.title] : [], { ...o, add: a.add, said: a.said, shown: a.shown, verdict: a.verdict, project: a.project, law: a.law }));
    case 'grimlaw_draft_law': return run(() => {
      let path = '';
      const log = console.log;
      console.log = (p) => { path = p; };
      try { commands.new(['law', a.title], { ...o, domain: a.domain, force: a.force, scope: a.scope, basis: a.basis }); } finally { console.log = log; }
      const atom = parseAtom(path);
      atom.body = a.rule;
      atom.links.derived_from = a.derived_from || [];
      writeFileSync(path, serialise(atom));
      console.log(`Drafted ${atom.id} (${path}). It stays a draft until the owner approves it.`);
    });
    case 'grimlaw_link': return run(() => commands.link([a.from, a.type, ...a.to], o));
    case 'grimlaw_review': return run(() => commands.review([], o));
    case 'grimlaw_distill': return run(() => commands.distill([], { ...o, all: a.all ? true : undefined }));
    default: return Promise.resolve({ text: `unknown tool ${name}`, isError: true });
  }
}

// Some agents, like Cursor, see only this text about the book, so it names what the book covers.
function instructions(book) {
  const owner = book?.config.owner || 'The owner', covers = (book?.config.domains || []).join(', ');
  return `${owner} keeps how they judge work in this grimlaw book. First, before you plan, design, build, write or advise on anything ${covers ? `in these areas: ${covers}` : 'the book covers'}, call grimlaw_brief with the task, even for a quick plan or a small change. Follow its laws, and check your work against its questions before showing it. An answer without it is your taste, not ${owner}'s. They talk in plain words and never need to know a tool or command, so pick the right one for them. When they praise or reject your work, call grimlaw_capture with their exact words.`;
}

export async function handle(msg, opts) {
  const { id, method, params = {} } = msg || {};
  if (id === undefined) return null;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') return ok({ protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'grimlaw', version: VERSION }, instructions: instructions(homeBook(opts)) });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'tools/call') {
    const r = await call(params.name, params.arguments || {}, { book: opts.book, stack: opts.stack });
    return ok({ content: [{ type: 'text', text: r.text || '(no output)' }], isError: r.isError });
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } };
}

export function serve(opts) {
  const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
  const rl = createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
    const reply = await handle(msg, { ...opts, stack: true });
    if (reply) send(reply);
  });
}
