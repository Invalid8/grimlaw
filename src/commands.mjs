import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAtom, parseHeader, KINDS, LINK_TYPES, FORCES, BASES, KIND_DIR, resolveBooks, loadAtoms, serialise, slugify, slugOf, rel, readRegistry, registryPath, openBook } from './book.mjs';
import { composeBrief, badge, firstSentence } from './brief.mjs';
import { importRules, readText, rulesIn } from './import.mjs';
import { addBook, expand, fromGit, homeRoot, peekUpdate, readBook, removeBook, shelf, skipRule, takeUpdate } from './shelf.mjs';
import { openPack, planPack, writePack } from './pack.mjs';
import { problemsIn, scopeFits, unwritten } from './problems.mjs';
import { renderView } from './view.mjs';
import { sync as syncBook, isRepo, remoteOf } from './sync.mjs';
import { hostname } from 'node:os';
import { concepts, conceptsIn, tagAtoms, buildIndex, score, queryTerms, tokens, realMatch, saysWhy } from './search.mjs';

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const today = () => new Date().toISOString().slice(0, 10);

const media = (book) => book.config.media || {};
const scopeOk = (scope, book) => scopeFits(scope, media(book));
const scopeTier = (s = 'universal') => (s === 'universal' ? 0 : s.startsWith('project:') ? 2 : 1);
const short = (a) => `${badge(a)}${a.ref}  ${a.title}${a.status !== 'approved' ? `  (${a.status})` : ''}`;

function open(opts) {
  const books = resolveBooks(opts);
  if (!books.length) throw new Error('No book here. Run `grimlaw init` in a folder to start one, or `grimlaw books add <path>`.');
  const db = loadAtoms(books);
  tagAtoms(db.atoms, concepts(books));
  return { books, home: books[0], ...db, C: concepts(books) };
}
function homeOnly(opts) {
  const root = homeRoot(opts);
  if (!root) throw new Error('No book of your own yet. Make one with grimlaw init <folder> --owner <name>, or pass --book <path>.');
  const book = openBook(root);
  const db = loadAtoms([book]);
  tagAtoms(db.atoms, concepts([book]));
  return { books: [book], home: book, ...db, C: concepts([book]) };
}
function ordered(laws, book) {
  return [...laws].sort((x, y) => scopeTier(x.scope) - scopeTier(y.scope) || FORCES.indexOf(x.force) - FORCES.indexOf(y.force) || (y.strength || 0) - (x.strength || 0) || x.title.localeCompare(y.title));
}

const MIRROR = { supersedes: 'superseded_by', superseded_by: 'supersedes', example_of: 'derived_from', derived_from: 'example_of', contradicts: 'contradicts', related: 'related' };
const save = (a) => writeFileSync(a.path, serialise(a));
function need(byId, id) { const a = byId.get(id); if (!a) throw new Error(`no atom ${id} in this book`); return a; }
function validLaw(a, home) {
  const errs = [];
  if (!FORCES.includes(a.force)) errs.push(`force (${FORCES.join('|')})`);
  if (!scopeOk(a.scope, home)) errs.push(`scope (universal, project:<Name>, or ${Object.keys(media(home)).join('|')})`);
  if (!BASES.includes(a.basis)) errs.push(`basis (${BASES.join('|')})`);
  if (unwritten(a)) errs.push('body (it still has the placeholder text, not a rule)');
  return errs;
}

// ---------- similarity for distill ----------
function vectors(items, text, C) {
  const docs = items.map((x) => { const t = text(x); const cs = conceptsIn(t, C).map((c) => `~${c}`); return [...tokens(t), ...cs, ...cs, ...cs]; });
  const df = new Map();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) || 0) + 1);
  return docs.map((d) => {
    const v = new Map();
    for (const t of d) v.set(t, (v.get(t) || 0) + 1);
    let norm = 0;
    for (const [t, n] of v) { const w = t.startsWith('~') ? 1 + Math.log(n) : (1 + Math.log(n)) * Math.log(1 + items.length / df.get(t)); v.set(t, w); norm += w * w; }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  });
}
const cosine = (a, b) => { let s = 0; for (const [t, w] of a) { const o = b.get(t); if (o) s += w * o; } return s; };
const caseText = (c) => `${c.body.replace(/## (Lesson|Change)[\s\S]*$/, '').replace(/^## Shown\s*\n[^\n:]*:/m, '## Shown\n')}`;
const quotes = (c) => [...c.body.matchAll(/^> (.+)$/gm)].map((m) => m[1]).filter((q) => q.trim());

// numbers from the last review stand in for ids, so nobody types long ids
function remember(home, ids) {
  mkdirSync(join(home.root, '.grimlaw'), { recursive: true });
  writeFileSync(join(home.root, '.grimlaw', 'last-review.json'), JSON.stringify(ids));
}
function recall(home, args) {
  const p = join(home.root, '.grimlaw', 'last-review.json');
  const last = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : [];
  return args.map((x) => {
    if (!/^\d+$/.test(x)) return x;
    if (!last[+x - 1]) throw new Error(`no item ${x} in the last review; run grimlaw review first`);
    return last[+x - 1];
  });
}

// one draft at a time, one key per decision
async function reviewInteractive(home, drafts, byId) {
  const { emitKeypressEvents, createInterface } = await import('node:readline');
  const { spawnSync } = await import('node:child_process');
  emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  const key = () => new Promise((res) => process.stdin.once('keypress', (str, k) => { if (k?.ctrl && k.name === 'c') { process.stdin.setRawMode(false); process.exit(130); } res(str || k?.name); }));
  const choose = async (label, options) => {
    process.stdout.write(`\n  ${label}: ${options.map((o, i) => `${i + 1} ${o}`).join('   ')}  `);
    const k = await key();
    return options[+k - 1];
  };
  const W = Math.min(process.stdout.columns || 80, 92);
  const wrap = (t, pad = '  ') => t.split('\n').flatMap((line) => { const out = []; let cur = ''; for (const w of line.split(' ')) { if ((cur + ' ' + w).trim().length > W - pad.length) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } out.push(cur); return out; }).map((l) => pad + l).join('\n');
  const dim = (t) => `\x1b[2m${t}\x1b[0m`, bold = (t) => `\x1b[1m${t}\x1b[0m`;
  const scopes = ['universal', ...Object.keys(media(home)), 'project…'];
  let done = 0;
  const finish = (msg) => { process.stdin.setRawMode(false); console.clear(); console.log(msg); process.exit(0); };
  for (let i = 0; i < drafts.length; i++) {
    const a = parseAtom(drafts[i].path);
    for (;;) {
      console.clear();
      const why = a.links.derived_from.map((id) => byId.get(id)).filter(Boolean);
      console.log(`\n  ${dim(`${i + 1} of ${drafts.length} · draft ${a.kind}${a.domain ? ` · ${a.domain}` : ''}`)}\n`);
      console.log(`  ${bold(a.title)}`);
      if (a.kind === 'law') console.log(`  ${dim(`${(a.force || '?').toUpperCase()} · ${a.scope || '?'} · ${a.basis || '?'}`)}`);
      console.log(`\n${wrap(a.body.split('\n').slice(0, 14).join('\n'))}`);
      if (why.length) { console.log(`\n  ${dim('From')}`); for (const c of why.slice(0, 4)) console.log(wrap(`${c.title}${quotes(c)[0] ? `: "${quotes(c)[0]}"` : ''}`, '    ')); }
      const bad = a.kind === 'law' ? validLaw(a, home) : [];
      if (bad.length) console.log(`\n  \x1b[33mSet ${bad.join(', ')} before approving.\x1b[0m`);
      console.log(`\n  ${bold('a')} approve   ${bold('r')} retire   ${a.kind === 'law' ? `${bold('f')} strength   ${bold('s')} scope   ${bold('b')} basis   ` : ''}${bold('e')} edit   ${bold('n')} next   ${bold('q')} quit`);
      const k = await key();
      if (k === 'q') finish(`${done} decided. Run grimlaw index when you're done.`);
      if (k === 'n' || k === 'right' || k === 'return') break;
      if (k === 'a') { if (bad.length) continue; a.status = 'approved'; save(a); done++; break; }
      if (k === 'r') { a.status = 'retired'; a.body += `\n\n## Retired ${today()}\n\nNot adopted at review.`; save(a); done++; break; }
      if (k === 'f' && a.kind === 'law') { const v = await choose('Strength', FORCES); if (v) { a.force = v; save(a); } }
      if (k === 'b' && a.kind === 'law') { const v = await choose('Basis', BASES); if (v) { a.basis = v; save(a); } }
      if (k === 's' && a.kind === 'law') {
        let v = await choose('Scope', scopes);
        if (v === 'project…') {
          process.stdin.setRawMode(false);
          const rl = createInterface({ input: process.stdin, output: process.stdout });
          v = await new Promise((res) => rl.question('\n  Project name: ', (x) => { rl.close(); res(x.trim() ? `project:${x.trim()}` : null); }));
          process.stdin.setRawMode(true);
        }
        if (v) { a.scope = v; save(a); }
      }
      if (k === 'e') {
        process.stdin.setRawMode(false);
        spawnSync(process.env.VISUAL || process.env.EDITOR || (process.platform === 'win32' ? 'notepad' : 'nano'), [a.path], { stdio: 'inherit' });
        process.stdin.setRawMode(true);
        Object.assign(a, parseAtom(a.path));
      }
    }
  }
  finish(`Reviewed ${drafts.length}: ${done} decided. Run grimlaw index to update the views.`);
}

const notIn = (atoms) => { const have = new Set(atoms.filter((a) => a.kind === 'law').map((a) => `${a.title}\n${a.body.trim()}`)); return (l) => !have.has(`${l.title}\n${l.body.trim()}`); };

export function planImport(file, opts) {
  const { home, atoms, byId } = homeOnly(opts);
  const all = importRules(expand(file), { domain: opts.domain }).laws, laws = all.filter(notIn(atoms));
  return { home, byId, laws, cases: laws.flatMap((l) => l.cases), have: all.length - laws.length };
}

export function planAbsorb(target, opts) {
  const { home, atoms, byId, C } = homeOnly(opts);
  const root = expand(target);
  const files = statSync(root).isDirectory()
    ? (function walk(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n.startsWith('.') || n === 'node_modules' ? [] : walk(p)) : /\.mdx?$/i.test(n) && !/^(license|changelog|readme)/i.test(n) ? [p] : []; }); })(root)
    : [root];
  const skillFile = files.find((f) => /SKILL\.md$/i.test(f)) || files[0];
  if (!skillFile) throw new Error(`no markdown found in ${target}`);
  const head = readText(skillFile).match(/^---\n([\s\S]*?)\n---/);
  let meta = {};
  if (head) { try { meta = parseHeader(head[1]); } catch { meta = Object.fromEntries(head[1].split('\n').map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]])); } }
  const name = String(meta.name || (statSync(root).isDirectory() ? root : dirname(root)).split(/[\\/]/).pop());
  const domain = opts.domain || slugify(name);
  const found = [];
  for (const f of files) for (const l of rulesIn(readText(f).replace(/^---\n[\s\S]*?\n---\n/, ''), { domain }).laws) found.push({ ...l, file: f });
  const all = found.length, fresh = found.filter(notIn(atoms));
  const own = atoms.filter((a) => a.kind === 'law' && !a.keywords.includes('absorbed') && a.status !== 'retired');
  const vec = vectors([...fresh.map((l) => ({ title: l.title, body: l.body })), ...own], (x) => `${x.title}. ${x.title}. ${x.body.replace(/\([^()]*\)/g, ' ')}`, C);
  const fv = vec.slice(0, fresh.length), ov = vec.slice(fresh.length);
  const opposite = (a, b) => (a === 'never') !== (b === 'never') && [a, b].some((x) => x === 'never') && [a, b].some((x) => x === 'always' || x === 'default');
  const report = fresh.map((l, i) => {
    let best = null;
    own.forEach((o, k) => { const sim = cosine(fv[i], ov[k]); if (sim >= .3 && (!best || sim > best.sim)) best = { o, sim }; });
    return { l, best, clash: best && opposite(l.force, best.o.force) };
  });
  return { home, byId, files, name, meta, domain, found: fresh, report, have: all - fresh.length };
}

function packRule(ref) {
  const at = ref.indexOf(':'), book = shelf().find((b) => b.name === ref.slice(0, at) || b.id === ref.slice(0, at)), id = ref.slice(at + 1);
  if (at < 0 || !book) throw new Error(`${ref} is not a rule from a book on your list. Use the id a brief gives, like pack:motion.ease-out`);
  if (book.role === 'personal') throw new Error('That is your own rule. Retire it instead: grimlaw retire <id>');
  const law = loadAtoms([openBook(book.root)]).byId.get(id);
  if (law?.kind !== 'law') throw new Error(`no law ${id} in ${book.name}`);
  return { book, id, law };
}

export const commands = {
  find(args, opts) {
    const { atoms, byId, C } = open(opts);
    const pool = opts.kind ? atoms.filter((a) => a.kind === opts.kind) : atoms;
    for (const r of score(buildIndex(pool), queryTerms(args.join(' '), C), byId).slice(0, +(opts.n || 12)))
      console.log(`${r.s.toFixed(1).padStart(5)}  ${short(r.a)}\n       ${firstSentence(r.a.body)}\n       ${r.a.book.root}/${rel(r.a.book, r.a.path)}`);
  },

  brief(args, opts) {
    const task = args.join(' ');
    if (!task) throw new Error('usage: grimlaw brief "<the task in plain words>"');
    console.log(composeBrief(open(opts), task, +opts.chars || undefined).text);
  },

  show(args, opts) {
    const { byId } = open(opts);
    for (const id of args) { const a = byId.get(id); if (!a) console.error(`no atom ${id}`); else console.log(readFileSync(a.path, 'utf8')); }
  },

  new(args, opts) {
    const { home } = homeOnly(opts);
    const [kind, ...rest] = args;
    const title = rest.join(' ');
    if (!KINDS.includes(kind) || !title) throw new Error('usage: grimlaw new <law|case|lens|knowledge|reference> [--domain d] <title>');
    const domain = opts.domain || 'general', slug = slugOf(title), d = today();
    const id = { law: `${domain}.${slug}`, case: `case.${d}-${slug}`, lens: `lens.${slug}`, knowledge: `know.${domain}.${slug}`, reference: `ref.${slug}` }[kind];
    const dir = join(home.root, 'atoms', KIND_DIR[kind], kind === 'law' || kind === 'knowledge' ? domain : '');
    const path = join(dir, `${kind === 'case' ? `${d}-${slug}` : slug}.md`);
    if (existsSync(path)) throw new Error(`exists: ${path}`);
    mkdirSync(dir, { recursive: true });
    const body = { law: 'The rule in one or two sentences. Then what was rejected, what won, and why.', case: '## Shown\n\n## Verdict\n\n> \n\n## Change\n\n## Lesson\n', lens: 'The question to ask.\n\n## How to check\n\n## What failing looks like\n', knowledge: '## In short\n\n## Detail\n\n## For the owner\n\n## Sources\n', reference: 'What it is, where to see it, what to take from it and what not to.' }[kind];
    const law = kind === 'law' ? { force: opts.force || 'default', scope: opts.scope || 'universal', basis: opts.basis || 'taste' } : {};
    writeFileSync(path, serialise({ id, kind, title, domain: kind === 'law' || kind === 'knowledge' ? domain : undefined, status: 'draft', since: d, keywords: [], projects: [], links: {}, body, ...law }));
    console.log(path);
  },

  capture(args, opts) {
    const { home, atoms, byId, C } = homeOnly(opts);
    const title = args.join(' ');
    if (opts.add && opts.said) {
      const c = need(byId, opts.add);
      if (c.kind !== 'case') throw new Error(`${opts.add} is not a case`);
      c.body = c.body.replace(/(## Verdict\n[\s\S]*?)\s*(?=\n## |$)/, (_, said) => `${said.trimEnd()}\n>\n> ${opts.said}\n`);
      save(c);
      return console.log(`Added their words to ${opts.add}. Fill in its ## Lesson from them, then link it to a law if one says the same.`);
    }
    if (!opts.said || !title) throw new Error('usage: grimlaw capture --said "their exact words" --shown "what they were looking at" [--verdict praise|reject] [--project P] [--law id] <short title>');
    const law = opts.law && need(byId, opts.law).id;
    const d = today(), dir = join(home.root, 'atoms/cases'), name = slugOf(title);
    let slug = name;
    for (let n = 2; existsSync(join(dir, `${d}-${slug}.md`)); n++) slug = `${name}-${n}`;
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${d}-${slug}.md`);
    writeFileSync(path, serialise({ id: `case.${d}-${slug}`, kind: 'case', title, status: 'approved', since: d, by: opts.machine || home.config.machine || hostname(), keywords: opts.verdict ? [opts.verdict] : [], projects: opts.project ? [opts.project] : [], links: { example_of: law ? [law] : [] },
      body: `## Shown\n\n${opts.shown || ''}\n\n## Verdict\n\n> ${opts.said}\n\n## Change\n\n## Lesson\n` }));
    console.log(path);
    if (!saysWhy(opts.said)) console.log(`\nTheir words don't say what ${opts.verdict === 'reject' ? 'was wrong' : 'worked'}. Ask them one short question now ("${opts.verdict === 'reject' ? 'What bothers you most about it?' : 'What did you like most about it?'}"), then save the answer: grimlaw capture --add case.${d}-${slug} --said "their answer"`);
    if (!opts.law && !saysWhy(opts.said)) return;
    if (opts.law) return console.log('Linked. Run `grimlaw index` to strengthen the law.');
    const laws = atoms.filter((a) => a.kind === 'law' && a.status !== 'retired' && !a.links.superseded_by.length);
    const index = buildIndex(laws), terms = queryTerms(`${title} ${opts.said} ${opts.shown || ''}`, C), real = realMatch(index, terms);
    const hits = score(index, terms, byId).filter((r, i, all) => real(r.s) && r.s >= all[0].s * .7).slice(0, 3);
    if (!hits.length) return console.log('\nNo law is close to this, so leave it unlinked. When another case says the same thing, `grimlaw distill --write` drafts one.');
    console.log('\nNot linked yet. The closest laws, if one says the same thing:');
    hits.forEach((r, i) => console.log(`  ${i + 1}. ${short(r.a)}\n     ${firstSentence(r.a.body)}`));
    console.log(`\nLink the one that does: grimlaw link case.${d}-${slug} example_of <law id>. If none does, leave it; \`grimlaw distill\` finds its law once another case says the same.`);
  },

  index(args, opts) {
    const { home, atoms, byId } = homeOnly(opts);
    for (const a of atoms) a.strength = 0;
    for (const c of atoms.filter((a) => a.kind === 'case')) for (const id of c.links.example_of) {
      const l = byId.get(id); if (!l) continue;
      l.strength++;
      if (!l.links.derived_from.includes(c.id)) { l.links.derived_from.push(c.id); writeFileSync(l.path, serialise(l)); }
    }
    const keywords = {};
    for (const a of atoms) for (const k of new Set([...a.keywords, ...a.auto])) (keywords[k] ??= []).push(a.id);
    const graph = Object.fromEntries(atoms.map((a) => [a.id, Object.fromEntries(LINK_TYPES.map((t) => [t, a.links[t]]).filter(([, v]) => v.length))]));
    const views = join(home.root, 'views');
    mkdirSync(views, { recursive: true });
    writeFileSync(join(views, 'keywords.json'), JSON.stringify(keywords, null, 1));
    writeFileSync(join(views, 'graph.json'), JSON.stringify(graph, null, 1));
    const of = (k) => atoms.filter((a) => a.kind === k);
    const order = home.config.domains || [];
    const domains = [...new Set(of('law').map((a) => a.domain))].sort((x, y) => (order.indexOf(x) + 1 || 999) - (order.indexOf(y) + 1 || 999) || x.localeCompare(y));
    const amendedBy = new Map();
    for (const a of atoms) for (const id of a.links.amends) (amendedBy.get(id) || amendedBy.set(id, []).get(id)).push(a.id);
    const idx = ['# Index', '', `${atoms.length} atoms: ${KINDS.map((k) => `${of(k).length} ${k}`).join(', ')}. Generated by \`grimlaw index\`; do not edit.`, ''];
    for (const d of domains) {
      idx.push(`## ${d}`, '');
      for (const a of ordered(of('law').filter((x) => x.domain === d))) idx.push(`- ${badge(a)}[${a.title}](../${rel(home, a.path)}) \`${a.id}\`${a.status !== 'approved' ? ` *${a.status}*` : ''}`);
      idx.push('');
    }
    for (const k of ['lens', 'knowledge', 'reference']) if (of(k).length) idx.push(`## ${k}`, '', ...of(k).map((a) => `- [${a.title}](../${rel(home, a.path)}) \`${a.id}\``), '');
    writeFileSync(join(views, 'INDEX.md'), idx.join('\n'));
    const title = home.config.lawsTitle || `${home.config.owner ? `${home.config.owner}'s` : 'The'} laws`;
    const laws = [`# ${title}`, '', 'Generated by grimlaw; do not edit. Change the atoms, then run `grimlaw index`. Search with `grimlaw find <words>`; before a task, run `grimlaw brief "<task>"`.', '',
      'Tags read [force · scope · basis]. NEVER and ALWAYS are hard rules; DEFAULT holds unless there is a reason; MAYBE is worth trying; SPEC is an approved design for one project only. A scope names the medium or project a law is limited to; none means everywhere. "industry" marks common practice rather than the owner\'s own taste.', ''];
    for (const d of domains) {
      laws.push(`## ${d}`, '');
      for (const a of ordered(of('law').filter((x) => x.domain === d && x.status === 'approved' && !x.links.superseded_by.length))) {
        const extra = [a.links.exception_to.length ? `Exception to ${a.links.exception_to.join(', ')}.` : '', amendedBy.get(a.id) ? `Partly changed by ${amendedBy.get(a.id).join(', ')}.` : ''].filter(Boolean).join(' ');
        laws.push(`- ${badge(a)}**${a.title.replace(/\.$/, '')}.** ${a.body.replace(/\s*\n\s*/g, ' ')}${extra ? ` *${extra}*` : ''} \`${a.id}\``);
      }
      laws.push('');
    }
    writeFileSync(join(views, 'laws.md'), laws.join('\n'));
    writeFileSync(join(views, 'book.html'), renderView(home, atoms));
    console.log(`indexed ${atoms.length} atoms, ${Object.keys(keywords).length} keywords`);
  },

  check(args, opts) {
    const { home, atoms } = homeOnly(opts);
    const problems = problemsIn(atoms.map((a) => ({ ...a, path: rel(home, a.path) })), home.config).map((p) => p.say);
    console.log(problems.length ? problems.join('\n') : 'no problems');
    const unbacked = atoms.filter((a) => a.kind === 'law' && !a.links.derived_from.length).length;
    if (unbacked) console.log(`${unbacked} laws have no case or source behind them yet.`);
    if (problems.length) process.exitCode = 1;
  },

  eval(args, opts) {
    const { home, atoms, byId, C } = homeOnly(opts);
    const path = join(home.root, 'evals', 'queries.json');
    const qs = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
    if (!qs.length) return console.log('No evals yet. Add {"q": "...", "expect": ["id"]} (a search) or {"task": "...", "expect": ["id"], "never": ["id"]} (a brief) to evals/queries.json.');
    const index = buildIndex(atoms);
    let hit = 0, total = 0, right = 0, wanted = 0;
    for (const { task, expect = [], never = [] } of qs.filter((x) => x.task)) {
      const { law, base } = composeBrief({ books: [home], atoms, byId, C }, task).picked, got = [...law, ...base];
      const missing = expect.filter((id) => !got.includes(id)), wrong = never.filter((id) => got.includes(id));
      wanted += expect.length + never.length; right += expect.length + never.length - missing.length - wrong.length;
      if (missing.length || wrong.length) console.log(`BRIEF "${task}":${missing.length ? ` left out ${missing.join(', ')}` : ''}${missing.length && wrong.length ? ';' : ''}${wrong.length ? ` should not have ${wrong.join(', ')}` : ''}`);
    }
    for (const { q, expect, within = 5 } of qs.filter((x) => x.q)) {
      const got = score(index, queryTerms(q, C), byId).slice(0, within).map((r) => r.a.id);
      const ok = expect.filter((id) => got.includes(id));
      hit += ok.length; total += expect.length;
      if (ok.length < expect.length) console.log(`MISS "${q}": wanted ${expect.filter((id) => !got.includes(id)).join(', ')}\n      got ${got.join(', ')}`);
    }
    if (total) console.log(`recall ${hit}/${total} (${Math.round(100 * hit / total)}%)`);
    if (wanted) console.log(`briefs ${right}/${wanted} (${Math.round(100 * right / wanted)}%)`);
  },

  review(args, opts) {
    const { home, atoms, byId } = homeOnly(opts);
    const drafts = atoms.filter((a) => a.status === 'draft');
    const loose = atoms.filter((a) => a.kind === 'case' && !a.links.example_of.length && a.status !== 'retired');
    const fights = atoms.filter((a) => a.links.contradicts.length && a.status !== 'retired');
    const thin = atoms.filter((a) => a.kind === 'knowledge' && !(a.sources || []).length);
    if (process.stdin.isTTY && process.stdout.isTTY && opts.list === undefined && drafts.length) return reviewInteractive(home, drafts, byId);
    remember(home, drafts.map((a) => a.id));
    const sec = (title, list, line) => { if (!list.length) return; console.log(`\n## ${title} (${list.length})\n`); list.forEach((a, i) => console.log(line(a, i))); };
    console.log(`# Review: ${home.name}`);
    sec('Drafts waiting for the owner', drafts, (a, i) => {
      const bad = a.kind === 'law' ? validLaw(a, home) : [];
      return `${String(i + 1).padStart(3)}. ${badge(a)}${a.title}\n     ${firstSentence(a.body)}${bad.length ? `\n     needs ${bad.join(', ')} before it can be approved` : ''}`;
    });
    if (drafts.length) console.log(`\n  Approve by number: grimlaw approve 1 3   ·   retire: grimlaw retire 2   ·   or run grimlaw review in a terminal to go through them one by one.`);
    sec('Cases not linked to any law', loose, (a) => `   - ${a.title}${quotes(a)[0] ? `\n     > ${quotes(a)[0]}` : ''}`);
    if (loose.length) console.log('\n  Run `grimlaw distill` to group them and find or draft their laws.');
    sec('Contradictions to resolve', fights, (a) => `   - ${a.title}  ↔  ${a.links.contradicts.map((id) => byId.get(id)?.title || id).join(', ')}`);
    sec('Knowledge without sources', thin, (a) => `   - ${a.title}`);
    if (!drafts.length && !loose.length && !fights.length && !thin.length) console.log('\nNothing waiting.');
  },

  approve(args, opts) {
    const { home, byId } = homeOnly(opts);
    if (!args.length) throw new Error('usage: grimlaw approve <number from grimlaw review, or id> …');
    for (const id of recall(home, args)) {
      const a = need(byId, id);
      if (a.kind !== 'law' && unwritten(a)) { console.error(`${id}: it still has the placeholder text. Write it first, e.g. grimlaw set ${id} body "…"`); process.exitCode = 1; continue; }
      const bad = a.kind === 'law' ? validLaw(a, home) : [];
      if (bad.length) { console.error(`${id}: set ${bad.join(', ')} first, e.g. grimlaw set ${id} ${unwritten(a) ? 'body "the rule in your words"' : 'force always'}`); process.exitCode = 1; continue; }
      if (a.kind === 'knowledge' && !(a.sources || []).length) { console.error(`${id}: add sources first`); process.exitCode = 1; continue; }
      a.status = 'approved'; save(a);
      console.log(`approved ${id}`);
    }
  },

  retire(args, opts) {
    const { byId } = homeOnly(opts);
    if (!args.length) throw new Error('usage: grimlaw retire <number from grimlaw review, or id> [--reason "why"]');
    for (const id of recall(homeOnly(opts).home, args)) {
      const a = need(byId, id);
      a.status = 'retired';
      if (opts.reason) a.body += `\n\n## Retired ${today()}\n\n${opts.reason}`;
      save(a);
      console.log(`retired ${id}`);
    }
  },

  set(args, opts) {
    const { home, byId } = homeOnly(opts);
    const [id, field, ...value] = args;
    const v = value.join(' ');
    const FIELDS = ['title', 'body', 'status', 'force', 'scope', 'basis', 'domain', 'since', 'confidence', 'keywords', 'projects', 'sources'];
    if (!id || !FIELDS.includes(field) || !v) throw new Error(`usage: grimlaw set <id> <${FIELDS.join('|')}> <value>  (lists: comma-separated)`);
    const a = need(byId, id);
    if (field === 'status' && !['draft', 'approved', 'retired'].includes(v)) throw new Error('status must be draft|approved|retired');
    if (field === 'force' && !FORCES.includes(v)) throw new Error(`force must be ${FORCES.join('|')}`);
    if (field === 'basis' && !BASES.includes(v)) throw new Error(`basis must be ${BASES.join('|')}`);
    if (field === 'scope' && !scopeOk(v, home)) throw new Error(`scope must be universal, project:<Name>, or ${Object.keys(media(home)).join('|')}`);
    if (field === 'confidence' && !['high', 'medium', 'low'].includes(v)) throw new Error('confidence must be high|medium|low');
    a[field] = ['keywords', 'projects', 'sources'].includes(field) ? v.split(',').map((x) => x.trim()).filter(Boolean) : field === 'body' ? v.trim() : v;
    save(a);
    console.log(field === 'body' ? `${id}: body updated` : `${id}: ${field} = ${Array.isArray(a[field]) ? a[field].join(', ') : a[field]}`);
  },

  link(args, opts) {
    const { byId } = homeOnly(opts);
    const [from, type, ...to] = args;
    if (!from || !LINK_TYPES.includes(type) || !to.length) throw new Error(`usage: grimlaw link <id> <${LINK_TYPES.join('|')}> <id> [<id>…]`);
    const a = need(byId, from);
    for (const ref of to) {
      const b = byId.get(ref) || (ref.includes(':') ? null : need(byId, ref)), t = b?.id || ref;
      if (t === a.id) throw new Error('an atom cannot link to itself');
      if (!a.links[type].includes(t)) a.links[type].push(t);
      if (b && MIRROR[type] && !b.links[MIRROR[type]].includes(a.id)) { b.links[MIRROR[type]].push(a.id); save(b); }
      console.log(`${a.id} ${type} ${t}${b && MIRROR[type] ? `  (and ${t} ${MIRROR[type]} ${a.id})` : ''}`);
    }
    save(a);
  },

  unlink(args, opts) {
    const { byId } = homeOnly(opts);
    const [from, type, ...to] = args;
    if (!from || !LINK_TYPES.includes(type) || !to.length) throw new Error(`usage: grimlaw unlink <id> <${LINK_TYPES.join('|')}> <id> [<id>…]`);
    const a = need(byId, from);
    for (const ref of to) {
      const b = byId.get(ref), t = b?.id || ref;
      a.links[type] = a.links[type].filter((x) => x !== t && x !== ref);
      if (b && MIRROR[type]) { b.links[MIRROR[type]] = b.links[MIRROR[type]].filter((x) => x !== a.id); save(b); }
      console.log(`removed ${a.id} ${type} ${t}`);
    }
    save(a);
  },

  supersede(args, opts) {
    const [oldId, newId] = args;
    if (!oldId || !newId) throw new Error('usage: grimlaw supersede <old id> <new id>   (the new atom replaces the old; the old stays for history)');
    commands.link([newId, 'supersedes', oldId], opts);
    console.log(`${oldId} now drops out of briefs; ${newId} takes its place.`);
  },

  distill(args, opts) {
    const { home, atoms, byId, C } = homeOnly(opts);
    const all = opts.all !== undefined;
    const laws = atoms.filter((a) => a.kind === 'law' && a.status !== 'retired' && !a.links.superseded_by.length);
    const projects = [...new Set(atoms.flatMap((a) => a.projects))].map((p) => p.toLowerCase());
    const ruleText = (l) => { let t = `${l.title}. ${l.title}. ${l.body.replace(/\([^()]*\)/g, ' ')}`.toLowerCase(); for (const p of projects) t = t.split(p).join(' '); return t; };
    if (all) {
      const threshold = +(opts.threshold || .3);
      const lv = vectors(laws, ruleText, C);
      const pairs = [];
      for (let i = 0; i < laws.length; i++) for (let j = i + 1; j < laws.length; j++) {
        if (laws[i].links.related.includes(laws[j].id) || laws[j].links.related.includes(laws[i].id)) continue;
        const sim = cosine(lv[i], lv[j]);
        if (sim >= threshold) pairs.push({ a: laws[i], b: laws[j], sim });
      }
      if (!pairs.length) return console.log(`No two laws look alike above ${threshold} (--threshold to adjust).`);
      console.log(`# Laws that may say the same thing (${pairs.length})\n\nFor each pair: if it's one rule, keep the stronger and \`grimlaw supersede <weaker> <stronger>\`; if they're siblings, \`grimlaw link <a> related <b>\` and they stop showing here.\n`);
      for (const { a, b, sim } of pairs.sort((x, y) => y.sim - x.sim).slice(0, +(opts.n || 15))) {
        console.log(`${sim.toFixed(2)}  ${badge(a)}${a.id}\n      ${firstSentence(a.body)}\n      ${badge(b)}${b.id}\n      ${firstSentence(b.body)}\n`);
      }
      return;
    }
    const threshold = +(opts.threshold || .3);
    const cases = atoms.filter((a) => a.kind === 'case' && a.status !== 'retired' && !a.links.example_of.length);
    if (!cases.length) return console.log('Every case is linked to a law. Try `grimlaw distill --all` to look for laws that say the same thing.');
    const vec = vectors([...cases, ...laws], (x) => (x.kind === 'case' ? caseText(x) : `${x.title} ${x.body}`), C);
    const cv = vec.slice(0, cases.length), lv = vec.slice(cases.length);
    // group cases: union-find over pairs above the threshold
    const parent = cases.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < cases.length; i++) for (let j = i + 1; j < cases.length; j++) {
      if (cosine(cv[i], cv[j]) >= threshold) parent[find(i)] = find(j);
    }
    const groups = new Map();
    cases.forEach((c, i) => (groups.get(find(i)) || groups.set(find(i), []).get(find(i))).push(i));
    const nearestLaw = (idx) => {
      let best = null;
      laws.forEach((l, k) => { const s = idx.reduce((sum, i) => sum + cosine(cv[i], lv[k]), 0) / idx.length; if (!best || s > best.s) best = { l, s }; });
      return best;
    };
    let shown = 0;
    for (const idx of [...groups.values()].sort((x, y) => y.length - x.length)) {
      const group = idx.map((i) => cases[i]);
      const near = nearestLaw(idx);
      const shared = conceptsIn(group.map(caseText).join(' '), C).filter((c) => group.every((g) => conceptsIn(caseText(g), C).includes(c)));
      shown++;
      if (near && near.s >= .28) {
        console.log(`\n## ${group.length > 1 ? `${group.length} cases` : '1 case'} that ${near.l.id} already covers (similarity ${near.s.toFixed(2)})\n`);
        for (const c of group) console.log(`- ${c.id}${quotes(c)[0] ? `: "${quotes(c)[0]}"` : ''}`);
        console.log(`  grimlaw link ${group.map((c) => c.id).join(' ')} … — run once per case: grimlaw link <case> example_of ${near.l.id}`);
      } else if (group.length > 1) {
        console.log(`\n## A new law in the making: ${group.length} cases${shared.length ? ` about ${shared.slice(0, 4).join(', ')}` : ''}\n`);
        for (const c of group) console.log(`- ${c.id}${quotes(c)[0] ? `: "${quotes(c)[0]}"` : ''}`);
        if (opts.write !== undefined) {
          const title = `Draft from ${group.length} cases: ${group[0].title}`.slice(0, 90);
          const slug = slugOf(group[0].title);
          const dir = join(home.root, 'atoms', 'laws', opts.domain || 'general');
          mkdirSync(dir, { recursive: true });
          const path = join(dir, `${slug}.md`);
          const id = `${opts.domain || 'general'}.${slug}`;
          if (byId.has(id) || existsSync(path)) { console.log(`  (a draft already exists: ${id})`); continue; }
          writeFileSync(path, serialise({ id, kind: 'law', title, domain: opts.domain || 'general', status: 'draft', since: today(), keywords: [], projects: [...new Set(group.flatMap((c) => c.projects))], force: 'default', scope: 'universal', basis: 'taste', links: { derived_from: group.map((c) => c.id) },
            body: `Write the rule these cases share in one or two sentences, then what was rejected and what won. Set force, scope and basis, rename the title, then ask the owner to approve it.\n\nWhat the owner said:\n\n${group.flatMap(quotes).map((q) => `> ${q}`).join('\n>\n')}` }));
          for (const c of group) { c.links.example_of.push(id); save(c); }
          console.log(`  wrote draft ${id} (${path})`);
        } else console.log('  Run again with --write [--domain d] to create a draft law from them.');
      } else {
        console.log(`\n## A case with no law yet\n\n- ${group[0].id}${quotes(group[0])[0] ? `: "${quotes(group[0])[0]}"` : ''}\n  One case is not a pattern yet. Link it if a law fits (nearest: ${near?.l.id || 'none'}), or wait for another like it.`);
      }
    }
    if (!shown) console.log('Nothing to distill.');
  },

  view(args, opts) {
    commands.index([], opts);
    const { home } = homeOnly(opts);
    console.log(`open ${join(home.root, 'views', 'book.html')}`);
  },

  import(args, opts) {
    const [file] = args;
    if (!file) throw new Error('usage: grimlaw import <rules.md> [--domain d] [--write] [--approve]   (CLAUDE.md, AGENTS.md, .cursorrules or any markdown list of rules)');
    const { home, byId, laws, cases, have } = planImport(file, opts);
    const byDomain = {};
    for (const l of laws) byDomain[l.domain] = (byDomain[l.domain] || 0) + 1;
    console.log(`${laws.length} laws and ${cases.length} cases found in ${file}${have ? `, and ${have} more that are already in your book` : ''}`);
    for (const [d, n] of Object.entries(byDomain)) console.log(`  ${d.padEnd(28)} ${n}`);
    if (opts.write === undefined) return console.log('\nNothing written. Run again with --write to add them as drafts (--approve if these are your own rules and you have read them).');
    const used = new Set(byId.keys());
    const unique = (id) => { let x = id; for (let k = 2; used.has(x); k++) x = `${id}-${k}`; used.add(x); return x; };
    const status = opts.approve !== undefined ? 'approved' : 'draft';
    let nl = 0, nc = 0;
    for (const l of laws) {
      const id = unique(`${l.domain}.${slugOf(l.title)}`);
      const law = { id, kind: 'law', title: l.title, domain: l.domain, status, since: l.since, keywords: ['imported'], projects: [], force: l.force, scope: 'universal', basis: 'taste', links: { derived_from: [] }, body: l.body };
      for (const c of l.cases) {
        const cid = unique(`case.${c.date}-${slugOf(c.context)}`);
        mkdirSync(join(home.root, 'atoms/cases'), { recursive: true });
        writeFileSync(join(home.root, 'atoms/cases', `${cid.slice(5)}.md`), serialise({ id: cid, kind: 'case', title: `${c.context}: ${l.title}`, status: 'approved', since: c.date, keywords: [], projects: [], links: { example_of: [id] },
          body: `## Shown\n\n${c.shown}.\n\n## Verdict\n\n${c.quotes.map((q) => `> ${q}`).join('\n>\n')}\n\n## Lesson\n\nSee ${id}.` }));
        law.links.derived_from.push(cid); nc++;
      }
      const dir = join(home.root, 'atoms/laws', l.domain);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${id.slice(l.domain.length + 1)}.md`), serialise(law));
      nl++;
    }
    console.log(`\nWrote ${nl} laws (${status}) and ${nc} cases.\nForce is guessed from wording and every scope starts as universal, so go through them: \`grimlaw review\`, \`grimlaw set <id> force|scope|basis <value>\`, then \`grimlaw distill --all\` for duplicates and \`grimlaw index\`.`);
  },

  absorb(args, opts) {
    const [target] = args;
    if (!target) throw new Error('usage: grimlaw absorb <SKILL.md | skill folder> [--domain d] [--write]   (turn a skill into draft laws in your book)');
    const { home, byId, files, name, meta, domain, found, report, have } = planAbsorb(target, opts);
    console.log(`Skill "${name}": ${found.length} rules in ${files.length} file${files.length > 1 ? 's' : ''}${have ? `, ${have} more already in your book` : ''}${meta.description ? `\n${String(meta.description).slice(0, 220)}` : ''}`);
    const overlaps = report.filter((r) => r.best);
    if (overlaps.length) {
      console.log(`\n${overlaps.length} already touch laws in your book:`);
      for (const r of overlaps.sort((a, b) => b.best.sim - a.best.sim).slice(0, 20)) console.log(`  ${r.clash ? 'MAY CLASH ' : 'overlaps  '} ${r.l.title.slice(0, 60)}\n             ↔ ${r.best.o.id} (${r.best.sim.toFixed(2)})`);
    }
    console.log(`\n${found.length - overlaps.length} are new to your book.`);
    if (opts.write === undefined) return console.log('\nNothing written. Run again with --write to absorb them as drafts. Your own laws keep priority until you approve what you take.');
    const refId = `ref.skill-${slugify(name)}`;
    const used = new Set(byId.keys());
    const unique = (id) => { let x = id; for (let k = 2; used.has(x); k++) x = `${id}-${k}`; used.add(x); return x; };
    mkdirSync(join(home.root, 'atoms', 'references'), { recursive: true });
    writeFileSync(join(home.root, 'atoms', 'references', `skill-${slugify(name)}.md`), serialise({ id: refId, kind: 'reference', title: `Skill: ${name}`, status: 'approved', since: today(), keywords: ['skill', 'absorbed'], projects: [], links: {},
      body: `${meta.description ? `${meta.description}\n\n` : ''}Absorbed from \`${target}\` on ${today()}: ${found.length} rules became draft laws in the ${domain} domain. Approve the ones you agree with (\`grimlaw approve\`), change them to fit you, and retire the rest.` }));
    let n = 0;
    for (const r of report) {
      const id = unique(`${domain}.${slugOf(r.l.title)}`);
      const links = { derived_from: [refId], related: r.best && !r.clash ? [r.best.o.id] : [], contradicts: r.clash ? [r.best.o.id] : [] };
      const dir = join(home.root, 'atoms', 'laws', domain);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${id.slice(domain.length + 1)}.md`), serialise({ id, kind: 'law', title: r.l.title, domain, status: 'draft', since: today(), keywords: ['absorbed', `skill:${slugify(name)}`], projects: [], force: r.l.force, scope: 'universal', basis: 'consensus', links, body: r.l.body }));
      n++;
    }
    console.log(`\nAbsorbed ${n} draft laws into ${domain}, linked to ${refId}. Possible clashes are marked as contradictions so \`grimlaw review\` shows them; overlaps are linked as related.\nNext: \`grimlaw review\`, approve what you agree with (set basis to taste when you adopt it), retire the rest, then \`grimlaw index\`.`);
  },

  sync(args, opts) {
    const { home } = homeOnly(opts);
    const r = syncBook(home.root, args.length ? args.join(' ') : 'grimlaw sync');
    if (!r.remote) return console.log(`${r.committed ? 'Committed your changes. ' : 'Nothing new to commit. '}This book has no remote yet: add a private one with git remote add origin <url>, then run grimlaw sync again.`);
    console.log(`${r.committed ? 'Committed, ' : ''}${r.pulled ? 'pulled new work, ' : 'up to date, '}pushed to ${r.remote}.`);
    if (r.pulled) commands.index([], opts);
    if (!home.config.sync?.auto) console.log('Tip: set "sync": { "auto": true } in grimlaw.json to do this after every change.');
  },

  stats(args, opts) {
    const { books, atoms } = open(opts);
    for (const b of books) {
      const mine = atoms.filter((a) => a.book === b);
      console.log(`${b.name} (${b.role}) ${b.root}\n  ${KINDS.map((k) => `${mine.filter((a) => a.kind === k).length} ${k}`).join(' · ')} · ${mine.filter((a) => a.status === 'draft').length} drafts`);
    }
  },

  init(args, opts) {
    const dir = expand(args[0] || '.');
    if (existsSync(join(dir, 'grimlaw.json'))) throw new Error(`${dir} is already a book`);
    const files = readdirSync(join(TEMPLATES, 'book')).map((name) => ({ name, to: name.replace(/^git/, '.git') })), taken = files.filter(({ to }) => existsSync(join(dir, to))).map(({ to }) => to);
    if (taken.length) throw new Error(`${dir} already has ${taken.join(', ')}, and a book would replace ${taken.length > 1 ? 'them' : 'it'}. Give the book a folder of its own, e.g. grimlaw init ~/grimoire`);
    mkdirSync(dir, { recursive: true });
    for (const { name, to } of files) cpSync(join(TEMPLATES, 'book', name), join(dir, to), { recursive: true });
    const cfgPath = join(dir, 'grimlaw.json');
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    cfg.name = opts.name || basename(dir);
    if (opts.owner) cfg.owner = opts.owner;
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
    const agents = join(dir, 'AGENTS.md');
    writeFileSync(agents, readFileSync(agents, 'utf8').replaceAll('{{owner}}', cfg.owner || 'the owner'));
    for (const k of KINDS) mkdirSync(join(dir, 'atoms', KIND_DIR[k]), { recursive: true });
    commands.books(['add', dir], { as: opts.as || 'personal' });
    console.log(`New book "${cfg.name}" at ${dir}.\nNext: ${cfg.owner ? '' : 'set "owner" in grimlaw.json, '}bring in rules they already have (grimlaw import <file>) or let the book grow from their reactions, and let their agents know it (grimlaw connect).`);
  },

  pack(args, opts) {
    const [folder] = args;
    if (!folder) throw new Error('usage: grimlaw pack <folder> [--name "Motion school"] [--domain motion,layout] [--law <id>,<id>] [--skip <id>,<id>] [--write]   (a clean copy of your general rules for other people)');
    const { home, atoms } = homeOnly(opts), dir = expand(folder), list = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean), old = openPack(dir)?.config.pack || {};
    const pick = { domains: opts.domain ? list(opts.domain) : old.domains || [], ids: opts.law ? list(opts.law) : old.ids || [], skip: [...new Set([...(old.skip || []), ...list(opts.skip)])] };
    for (const id of [...pick.ids, ...list(opts.skip)]) if (!atoms.some((a) => a.id === id)) throw new Error(`no atom ${id}`);
    const plan = planPack({ home, atoms }, pick), laws = plan.atoms.filter((a) => a.kind === 'law');
    if (!laws.length) throw new Error('No rule of yours can go in a pack like this. Approve some general rules first, or pick other domains.');
    if (opts.write === undefined) {
      console.log(`# ${opts.name || 'Pack'}: exactly what others would read\n\n${laws.length} rules and ${plan.atoms.length - laws.length} questions. No cases, no quotes, no project names. Nothing is written yet.\n`);
      for (const a of plan.atoms) console.log(`## ${badge(a)}${a.title}\n\`${a.id}\`${a.trimmed ? ' · shortened to keep your own words and projects out' : ''}\n\n${a.body}\n`);
      if (plan.names.length) console.log(`# Names still in the text: is each one fine to be public?\n\n${plan.names.map((n) => `- ${n.name}: ${n.ids.join(', ')}`).join('\n')}\n\nLeave a rule out with --skip <id>. To keep a name out of every pack, add it to "private": ["…"] in grimlaw.json.\n`);
      if (plan.kept.length) console.log(`# Kept back (${plan.kept.length})\n\n${plan.kept.map((k) => `- ${k.title}: ${k.why}`).join('\n')}\n`);
      return console.log('Show the owner all of it. When they agree, run the same command with --write.');
    }
    mkdirSync(dir, { recursive: true });
    const { version, news, same } = writePack(dir, { home, plan, pick, name: opts.name, nerves: readFileSync(join(TEMPLATES, 'book', 'nerves.json'), 'utf8'), date: today() });
    if (same) return console.log(`${dir} already has exactly these rules (version ${version}).`);
    console.log(`Wrote version ${version} to ${dir}: ${news.added.length} new, ${news.changed.length} changed, ${news.gone.length} gone. It is only a folder on this computer.\nTo share it, put the folder in its own public git repository. Anyone can then run: grimlaw books add github:<user>/<repo>`);
  },

  adopt(args, opts) {
    if (!args.length) throw new Error('usage: grimlaw adopt <pack>:<id> …   (copy a rule from a team book or pack into yours, as a draft)');
    const root = homeRoot(opts);
    if (!root) throw new Error('No book of your own yet. Make one first with grimlaw init.');
    const { home, atoms, byId } = homeOnly({ book: root });
    for (const ref of args) {
      const { book, law: a } = packRule(ref);
      if (atoms.some((x) => x.kind === 'law' && x.status !== 'retired' && x.title.toLowerCase() === a.title.toLowerCase())) throw new Error(`You already have a law called ${a.title}`);
      let id = a.id;
      for (let k = 2; byId.has(id); k++) id = `${a.id}-${k}`;
      const dir = join(home.root, 'atoms', 'laws', a.domain);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${id.slice(a.domain.length + 1)}.md`), serialise({ id, kind: 'law', title: a.title, domain: a.domain, status: 'draft', since: today(), keywords: [`from:${slugify(book.name)}`], projects: [], force: a.force, scope: scopeOk(a.scope, home) ? a.scope : 'universal', basis: 'taste', links: {}, body: a.body }));
      console.log(`Copied into ${home.name} as a draft: ${id}. Change it to fit, then approve it.`);
    }
  },

  mute(args, opts) { for (const ref of args) { const { book, id } = packRule(ref); skipRule(book.root, id, true); console.log(`Agents no longer follow ${ref}. grimlaw unmute "${ref}" brings it back.`); } },
  unmute(args, opts) { for (const ref of args) { const { book, id } = packRule(ref); skipRule(book.root, id, false); console.log(`Agents follow ${ref} again.`); } },

  books(args, opts) {
    const [sub, name] = args;
    if (sub === 'add') { const b = addBook(name || '.', opts.as); return console.log(`added ${b.source || b.root} as ${b.as}${b.source ? ` (${b.root})` : ''}`); }
    if (sub === 'remove') { removeBook(name); return console.log('removed from your list; its files are untouched'); }
    if (sub === 'on' || sub === 'off') { readBook(name, sub === 'on'); return console.log(sub === 'on' ? 'agents read it again' : 'agents no longer read it'); }
    if (sub === 'update' || sub === 'news') {
      const books = fromGit(name);
      if (!books.length) return console.log('No books came from git. Add one with `grimlaw books add github:user/repo`.');
      for (const b of books) {
        const news = peekUpdate(b);
        if (sub === 'update') takeUpdate(b, news.to);
        console.log(news.same ? `${b.source} is up to date` : `${sub === 'update' ? 'updated' : 'newer rules in'} ${b.source}`);
        for (const a of news.added) console.log(`  new      ${badge(a)}${a.title}`);
        for (const a of news.changed) console.log(`  changed  ${badge(a)}${a.title}\n           was: ${firstSentence(a.was.body)}\n           now: ${firstSentence(a.body)}`);
        for (const a of news.gone) console.log(`  gone     ${badge(a)}${a.title}`);
      }
      return sub === 'news' ? console.log('\nNothing changed yet. grimlaw books update takes the newer rules.') : undefined;
    }
    const { books } = readRegistry();
    if (!books.length) return console.log(`No books registered (${registryPath()}). Add one with \`grimlaw books add <path> --as personal|team|pack\`.`);
    for (const b of books) console.log(`${b.as.padEnd(9)} ${b.path}${b.source ? `  (from ${b.source})` : ''}${b.off ? '  (off: agents do not read it)' : ''}`);
  },
};

export const HELP = `grimlaw: your judgement, written down once and followed by every agent

Read
  grimlaw brief "<task>"         what an agent reads before starting a task
  grimlaw find <words>           search (--kind law|case|lens|knowledge|reference, --n 20)
  grimlaw show <id>              print an atom
Grow
  grimlaw capture --said "…" --shown "…" [--verdict praise|reject] [--project P] [--law id] <title>
  grimlaw capture --add <case> --said "…"          add more of their words to a case
  grimlaw new <kind> [--domain d] [--force f --scope s --basis b] <title>
Start
  grimlaw import <rules.md> [--domain d] [--write] [--approve]   turn CLAUDE.md, AGENTS.md or .cursorrules into a book
  grimlaw absorb <SKILL.md | skill folder> [--domain d] [--write]   take a skill into your book as draft laws
Review
  grimlaw review                 go through drafts one by one (in a terminal), or list what is waiting (--list)
  grimlaw approve 1 3            approve by number from the last review (ids work too)
  grimlaw retire 2 [--reason "…"]
  grimlaw set <id> <field> <value>         title|body|status|force|scope|basis|domain|since|confidence|keywords|projects|sources
  grimlaw link <id> <type> <id>…           derived_from|example_of|related|supersedes|superseded_by|amends|exception_to|contradicts
  grimlaw unlink <id> <type> <id>…         grimlaw supersede <old> <new>
  grimlaw distill [--write] [--domain d]   group unlinked cases; find their law or draft one
  grimlaw distill --all                    find laws whose cases say the same thing
Maintain
  grimlaw view                   open your book in the browser to browse, approve and resolve (--file: just build views/book.html)
  grimlaw index                  tag atoms, link cases to laws, rebuild views/
  grimlaw check                  broken links, duplicates, contradictions, leaked project facts
  grimlaw eval                   your exam: what searches find and what briefs bring up (evals/queries.json)
  grimlaw stats
Agents (you talk, they run grimlaw)
  grimlaw connect                teach every agent on this machine about your book and remind them to save your reactions
  grimlaw disconnect             take that out of every agent again
  grimlaw guide                  what an agent should run for anything you ask; also how to set up a first book
  grimlaw look <file|url>        phone and desktop screenshots, light and dark, so an agent sees its work before showing it
  grimlaw open                   open the app in the browser and keep it running in the background (grimlaw close stops it)

Sync and serve
  grimlaw sync                   commit, pull and push the book (auto with "sync": {"auto": true} in grimlaw.json)
  grimlaw serve [--port 7337] [--host 127.0.0.1] [--token T] [--owner-token O]   MCP over HTTP at /mcp and the book page at /; the owner token also allows approving
Agents without a shell
  grimlaw mcp --book <path>      MCP server over stdio (read, capture, draft; approving stays with the owner)
Books
  grimlaw pack <folder> [--name N] [--domain d,d] [--write]   a clean copy of your general rules to share: no cases, quotes or project names
  grimlaw adopt <pack:id>        copy a rule from a pack into your book as a draft
  grimlaw mute <pack:id>         stop agents following one rule of a pack (grimlaw unmute brings it back)
  grimlaw init [dir] [--owner Name] [--as personal|team|pack]
  grimlaw books [add <path|github:user/repo|git url> --as personal|team|pack | remove <book> | on <book> | off <book> | news | update]

Options: --book <path> reads only that book. --version prints the version.
Outside a book folder, commands use your personal book.`;
