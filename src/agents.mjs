import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { findBookRoot, openBook, registryPath, resolveBooks, same } from './book.mjs';
import { readSettings, setHook, setNamedHook, writeSettings } from './hooks.mjs';
import { addBook, shelf } from './shelf.mjs';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const at = (variable, ...path) => process.env[variable] || join(homedir(), ...path);
const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : '');
const write = (p, text) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
const writeOrRemove = (p, text) => (text ? write(p, text) : rmSync(p));

function known() {
  const claude = at('CLAUDE_CONFIG_DIR', '.claude'), codex = at('CODEX_HOME', '.codex'), gemini = join(homedir(), '.gemini');
  const copilot = at('COPILOT_HOME', '.copilot'), cursor = join(homedir(), '.cursor');
  const antigravity = join(gemini, 'antigravity-cli'), onlyAntigravity = existsSync(antigravity) && !existsSync(join(gemini, 'settings.json'));
  const opencode = join(at('XDG_CONFIG_HOME', '.config'), 'opencode');
  const codexRules = read(join(codex, 'AGENTS.override.md')).trim() ? 'AGENTS.override.md' : 'AGENTS.md';
  const borrows = !existsSync(join(opencode, 'AGENTS.md')) && existsSync(join(claude, 'CLAUDE.md'));
  return [
    { name: 'Claude Code', home: claude, rules: join(claude, 'CLAUDE.md'), hook: [join(claude, 'settings.json'), 'UserPromptSubmit'] },
    { name: 'Codex', home: codex, rules: join(codex, codexRules), hook: [join(codex, 'hooks.json'), 'UserPromptSubmit'], after: 'it will ask you to trust the reminder once' },
    ...(onlyAntigravity ? [] : [{ name: 'Gemini CLI', home: gemini, rules: join(gemini, 'GEMINI.md'), hook: [join(gemini, 'settings.json'), 'BeforeAgent'] }]),
    { name: 'Antigravity', home: antigravity, rules: join(gemini, 'GEMINI.md'), namedHook: join(gemini, 'config', 'hooks.json'), sandbox: join(antigravity, 'settings.json') },
    { name: 'OpenCode', home: opencode, rules: borrows ? null : join(opencode, 'AGENTS.md'), reads: 'reads Claude Code’s instructions' },
    { name: 'Copilot CLI', home: copilot, rules: join(copilot, 'copilot-instructions.md') },
    { name: 'Cursor', home: cursor, mcp: join(cursor, 'mcp.json') },
  ].filter((a) => existsSync(a.home));
}

const BLOCK = /\n*<!-- grimlaw:start[\s\S]*?<!-- grimlaw:end -->\n*/;
const tidy = (s) => (s.trim() ? `${s.trim()}\n` : '');

function block(book) {
  const owner = book.config.owner || 'The owner', covers = (book.config.domains || []).join(', ');
  return `<!-- grimlaw:start · written by grimlaw connect, removed by grimlaw disconnect -->
## ${owner}'s grimlaw book

${owner} keeps how they judge work in a grimlaw book at \`${book.root}\`. You run grimlaw for them: they talk in plain words and never need to know a command.

- **First, before you plan, design, build, write or advise on anything in these areas**${covers ? `: ${covers}` : ' the book covers'}. Run \`grimlaw brief "<the task>"\` before you answer, even for a quick plan or a small change. Follow its laws, and check your work against its questions before showing it. An answer without it is your taste, not ${owner}'s.
- **Before you show ${owner} anything you made that people will look at (a page, an app, a design), look at it yourself**: run \`grimlaw look <file or url>\` (phone and desktop, light and dark), open every screenshot, and check them against the brief's questions; fix what fails and look again. Look at every screen, not only the first: give each screen its own address (\`index.html#/group/trip\`), pass them all to \`grimlaw look\`, and add \`--storage test.json\` to fill the app with test data for the look only. Never ship that data. If a sandbox blocks it, ask to run it outside the sandbox. If you still cannot see it, say so and stop. Never hand over work you have not seen.
- **When ${owner} gives you a reference** (an app, a site, a screenshot, their own past work): save it the same day with \`grimlaw new reference <title>\`, saying where it is and what to take from it and what not to, so the next agent has it too. Copy a screenshot into the book's \`atoms/references/\` folder and name it in the reference.
- **When they ask what they think about something**: run \`grimlaw find --kind law <words>\`, read the closest with \`grimlaw show\`, and answer from those laws. A quote in a case is about one piece of work on one day, never the general answer.
- **When ${owner} praises or rejects your work**: save it the same day, in their exact words, with \`grimlaw capture\`.
- **When they ask for anything about the book** ("open my book", "what's waiting for me", "add a rule", "why do we do it this way"), and before your first \`grimlaw capture\`: run \`grimlaw guide --book "${book.root}"\`. It says what to run.

If \`grimlaw\` is not found, use \`"${process.execPath}" "${BIN}"\`.
<!-- grimlaw:end -->`;
}

// Antigravity's sandbox hides every folder it was not told about. These rules let it read the books, and nothing more.
const readRule = (path) => `read_file(${path})`;
const isReadRule = (rule) => {
  const path = rule.match(/^read_file\((.+)\)$/)?.[1];
  return !!path && (path === dirname(registryPath()) || existsSync(join(path, 'grimlaw.json')));
};

function allowReading(p) {
  const s = readSettings(p), allow = s.permissions?.allow || [];
  const missing = [dirname(registryPath()), ...shelf().map((b) => b.root)].map(readRule).filter((rule) => !allow.includes(rule));
  if (missing.length) writeSettings(p, { ...s, permissions: { ...s.permissions, allow: [...allow, ...missing] } });
}

function stopReading(p) {
  const s = readSettings(p), allow = s.permissions?.allow || [], rest = allow.filter((rule) => !isReadRule(rule));
  if (rest.length === allow.length) return;
  if (rest.length) s.permissions.allow = rest; else delete s.permissions.allow;
  if (!Object.keys(s.permissions).length) delete s.permissions;
  writeSettings(p, s);
}

function teach(agent, book) {
  if (agent.mcp) {
    const s = readSettings(agent.mcp);
    s.mcpServers = { ...s.mcpServers, grimlaw: { command: process.execPath, args: [BIN, 'mcp', '--book', book.root] } };
    writeSettings(agent.mcp, s);
    return 'can use your book through MCP';
  }
  if (!agent.rules) return agent.reads;
  const before = read(agent.rules), rest = before.replace(BLOCK, '\n\n');
  if (/\bgrimlaw\b/i.test(rest)) return 'already has your own words about grimlaw, left as they are';
  write(agent.rules, `${tidy(rest)}${rest.trim() ? '\n' : ''}${block(book)}\n`);
  return 'knows your book';
}

function forget(agent) {
  if (agent.rules && BLOCK.test(read(agent.rules))) writeOrRemove(agent.rules, tidy(read(agent.rules).replace(BLOCK, '\n\n')));
  if (agent.hook) setHook(...agent.hook, false);
  if (agent.namedHook) setNamedHook(agent.namedHook, false);
  if (agent.sandbox) stopReading(agent.sandbox);
  if (agent.mcp && read(agent.mcp)) {
    const s = readSettings(agent.mcp);
    if (s.mcpServers?.grimlaw) {
      delete s.mcpServers.grimlaw;
      if (!Object.keys(s.mcpServers).length) delete s.mcpServers;
      writeSettings(agent.mcp, s);
    }
  }
}

// One agent that cannot be changed never stops the others.
function each(agents, change) {
  for (const agent of agents) {
    try { change(agent); } catch (e) {
      process.exitCode = 1;
      console.log(`${agent.name.padEnd(12)} not finished: ${/EROFS|EACCES|EPERM/.test(e.code) ? `could not write ${e.path}. If a sandbox blocks it, ask to run this outside the sandbox` : e.message}.`);
    }
  }
}

const findBook = (opts) => {
  const root = opts.book ? resolve(opts.book) : findBookRoot();
  return root ? openBook(root) : resolveBooks().find((b) => b.role === 'personal');
};
const bookFor = (opts) => {
  const book = findBook(opts);
  if (!book) throw new Error('No book yet. Make one first with grimlaw init <folder> --owner <name>.');
  return book;
};

// A note written by an older grimlaw goes stale as grimlaw learns. Notes that are there get the current words; none is added.
// It keeps the book the note already names: a note is only ever pointed at a book by grimlaw connect.
export function refresh() {
  for (const agent of known()) {
    const text = agent.rules && read(agent.rules), root = text && text.match(BLOCK)?.[0].match(/grimlaw book at `([^`]+)`/)?.[1];
    if (!root || !existsSync(join(root, 'grimlaw.json'))) continue;
    const now = block(openBook(root));
    if (!text.includes(now)) write(agent.rules, text.replace(BLOCK, (old) => `${old.match(/^\n*/)[0]}${now}${old.match(/\n*$/)[0]}`));
    if (agent.sandbox) allowReading(agent.sandbox);
  }
}

export const agentNames = () => known().map((a) => a.name);

export function connect(opts = {}) {
  const book = bookFor(opts), agents = known();
  if (!shelf().some((b) => same(b.root, book.root))) addBook(book.root, book.role);
  if (!agents.length) return console.log(`No agents found on this machine. Any agent that can run a command can still use the book: tell it to run \`grimlaw guide --book "${book.root}"\`.`);
  each(agents, (agent) => {
    const taught = teach(agent, book);
    if (agent.hook) setHook(...agent.hook, true);
    if (agent.namedHook) setNamedHook(agent.namedHook, true);
    if (agent.sandbox) allowReading(agent.sandbox);
    console.log(`${agent.name.padEnd(12)} ${taught}${agent.sandbox ? ', can read it from its sandbox' : ''}${agent.hook || agent.namedHook ? `, and is reminded to save your reactions${agent.after ? ` (${agent.after})` : ''}` : ''}`);
  });
  console.log('\nStart a new session in each and talk normally. Undo with grimlaw disconnect.');
}

export function disconnect() {
  each(known(), forget);
  console.log(process.exitCode ? 'Removed from the other agents. Your book is untouched.' : 'Removed from every agent on this machine. Your book is untouched.');
}

const FIRST = `# Setting up grimlaw for someone

grimlaw keeps how a person judges work (their rules, and the moments behind them) in a book any agent can read. There is no book on this machine yet. Do this for them; they should not have to type a command. If they would rather click, run \`grimlaw open\`: it walks them through the same steps in the browser.

1. Ask what name to use and where to keep the book (suggest \`~/grimoire\`).
2. Run \`grimlaw init <folder> --owner "<name>"\`. If \`grimlaw\` is not installed, use \`npm i -g grimlaw\` first.
3. Ask whether they already have a rules file or a skill they like. If so, run \`grimlaw import <file>\` or \`grimlaw absorb <folder>\` from the book, tell them in plain words what it found, and add \`--write\` when they agree.
4. Ask whether their other agents on this machine should know the book too. On a yes, run \`grimlaw connect\`.
5. Run \`grimlaw guide\` again and follow it from now on. \`grimlaw open\` shows them their book.
`;

export function guide(opts = {}) {
  const book = findBook(opts);
  if (!book) return console.log(FIRST);
  const text = read(fileURLToPath(new URL('../templates/book/AGENTS.md', import.meta.url))).replace(/\r\n/g, '\n');
  console.log(text.replaceAll('{{owner}}', book.config.owner || 'the owner').replace('This folder is', `\`${book.root}\` is`)
    + `\nRun every command from \`${book.root}\`, or add \`--book "${book.root}"\`.`);
}
