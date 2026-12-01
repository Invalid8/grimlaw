import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, LINK_TYPES, FORCES, BASES, ROLES, KIND_DIR, resolveBooks, loadAtoms, serialise, slugify, rel, readRegistry, writeRegistry, registryPath, findBookRoot, openBook } from './book.mjs';
import { concepts, tagAtoms, buildIndex, score, queryTerms } from './search.mjs';

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const today = () => new Date().toISOString().slice(0, 10);
const BADGE = { never: 'NEVER', always: 'ALWAYS', default: 'DEFAULT', maybe: 'MAYBE', spec: 'SPEC' };

const media = (book) => book.config.media || {};
const scopeOk = (scope, book) => scope === 'universal' || Object.hasOwn(media(book), scope) || /^project:\S/.test(scope || '');
const scopeTier = (s = 'universal') => (s === 'universal' ? 0 : s.startsWith('project:') ? 2 : 1);
const badge = (a) => a.kind !== 'law' ? '' : `[${BADGE[a.force] || '?'}${a.scope && a.scope !== 'universal' ? ` · ${a.scope.replace('project:', '')}` : ''}${a.basis === 'consensus' ? ' · industry' : ''}] `;
const firstSentence = (s) => (s.replace(/\s+/g, ' ').match(/^.{20,240}?[.!?](\s|$)/)?.[0] || s.slice(0, 200)).trim();
const short = (a) => `${badge(a)}${a.ref}  ${a.title}${a.status !== 'approved' ? `  (${a.status})` : ''}`;

function open(opts) {
  const books = resolveBooks(opts);
  if (!books.length) throw new Error('No book here. Run `larp init` in a folder to start one, or `larp books add <path>`.');
  const db = loadAtoms(books);
  tagAtoms(db.atoms, concepts(books));
  return { books, home: books[0], ...db, C: concepts(books) };
}
function homeOnly(opts) {
  const root = opts.book ? resolve(opts.book) : findBookRoot();
  if (!root) throw new Error('Run this inside a book (a folder with larp.json), or pass --book <path>.');
  const book = openBook(root);
  const db = loadAtoms([book]);
  tagAtoms(db.atoms, concepts([book]));
  return { books: [book], home: book, ...db, C: concepts([book]) };
}
function ordered(laws, book) {
  return [...laws].sort((x, y) => scopeTier(x.scope) - scopeTier(y.scope) || FORCES.indexOf(x.force) - FORCES.indexOf(y.force) || (y.strength || 0) - (x.strength || 0) || x.title.localeCompare(y.title));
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
    if (!task) throw new Error('usage: larp brief "<the task in plain words>"');
    const { books, atoms, byId, C } = open(opts);
    const t = ` ${task.toLowerCase()} `;
    const allMedia = Object.assign({}, ...books.map(media));
    const named = Object.keys(allMedia).filter((m) => allMedia[m].some((w) => t.includes(w.toLowerCase())));
    const fits = (a) => !(a.scope || '').startsWith('project:') || t.includes(a.scope.slice(8).toLowerCase());
    const live = atoms.filter((a) => a.status !== 'retired' && !a.links.superseded_by.length && fits(a));
    const amendedBy = new Map();
    for (const a of atoms) for (const id of a.links.amends) (amendedBy.get(id) || amendedBy.set(id, []).get(id)).push(a.ref);
    const pick = (kind, n) => {
      const res = score(buildIndex(live.filter((a) => a.kind === kind)), queryTerms(task, C), byId);
      for (const r of res) if (r.a.scope && r.a.scope in allMedia && !named.includes(r.a.scope)) r.s *= .45;
      return res.sort((x, y) => y.s - x.s).slice(0, n).map((r) => r.a);
    };
    const note = (a) => [a.links.exception_to.length ? ` Exception to ${a.links.exception_to.join(', ')}.` : '', amendedBy.get(a.id) ? ` Partly changed by ${amendedBy.get(a.id).join(', ')}; read those first.` : '', books.length > 1 && a.book.role !== 'personal' ? ` (from ${a.book.role} book ${a.book.name})` : ''].join('');
    const lenses = [...new Set([...pick('lens', 4), ...live.filter((a) => a.kind === 'lens' && a.keywords.includes('always'))])];
    const owners = [...new Set(books.map((b) => b.config.owner).filter(Boolean))].join(' and ') || 'the owner';
    const out = [`# larp brief: ${task}`, '', `How ${owners} judge${owners.includes(' and ') ? '' : 's'} this kind of work. Follow the laws, check your work against the lenses before showing it, and read a case or source in full when it is close to your task. NEVER and ALWAYS are hard rules; DEFAULT holds unless you have a reason; SPEC applies only to the project named.`, ''];
    const add = (title, list, render) => { if (!list.length) return; out.push(`## ${title}`, '', ...list.map(render), ''); };
    add('Laws', pick('law', 10), (a) => `- ${badge(a)}**${a.title}** (${a.ref}): ${firstSentence(a.body)}${note(a)}`);
    add('Lenses (run these before you show anything)', lenses, (a) => `- **${a.title}** (${a.ref}): ${firstSentence(a.body)}`);
    add('Closest cases', pick('case', 4), (a) => `- ${a.title} (${a.ref})`);
    add('Research', pick('knowledge', 4), (a) => `- **${a.title}** (${a.ref}): ${firstSentence(a.body)}`);
    add('References', pick('reference', 3), (a) => `- ${a.title} (${a.ref})`);
    let text = out.join('\n');
    const budget = +(opts.chars || 7000);
    if (text.length > budget) text = text.slice(0, budget).replace(/\n[^\n]*$/, '\n…');
    console.log(`${text}\nFull text: \`larp show <id>\`.`);
  },

  show(args, opts) {
    const { byId } = open(opts);
    for (const id of args) { const a = byId.get(id); if (!a) console.error(`no atom ${id}`); else console.log(readFileSync(a.path, 'utf8')); }
  },

  new(args, opts) {
    const { home } = homeOnly(opts);
    const [kind, ...rest] = args;
    const title = rest.join(' ');
    if (!KINDS.includes(kind) || !title) throw new Error('usage: larp new <law|case|lens|knowledge|reference> [--domain d] <title>');
    const domain = opts.domain || 'general', slug = slugify(title), d = today();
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
    const { home } = homeOnly(opts);
    const title = args.join(' ');
    if (!opts.said || !title) throw new Error('usage: larp capture --said "their exact words" --shown "what they were looking at" [--verdict praise|reject] [--project P] [--law id] <short title>');
    const d = today(), slug = slugify(title);
    mkdirSync(join(home.root, 'atoms/cases'), { recursive: true });
    const path = join(home.root, 'atoms/cases', `${d}-${slug}.md`);
    writeFileSync(path, serialise({ id: `case.${d}-${slug}`, kind: 'case', title, status: 'approved', since: d, keywords: opts.verdict ? [opts.verdict] : [], projects: opts.project ? [opts.project] : [], links: { example_of: opts.law ? [opts.law] : [] },
      body: `## Shown\n\n${opts.shown || ''}\n\n## Verdict\n\n> ${opts.said}\n\n## Change\n\n## Lesson\n` }));
    console.log(path);
    console.log(opts.law ? 'Linked. Run `larp index` to strengthen the law.' : 'No law linked. If another case says the same thing, draft a law with `larp new law`.');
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
    const idx = ['# Index', '', `${atoms.length} atoms: ${KINDS.map((k) => `${of(k).length} ${k}`).join(', ')}. Generated by \`larp index\`; do not edit.`, ''];
    for (const d of domains) {
      idx.push(`## ${d}`, '');
      for (const a of ordered(of('law').filter((x) => x.domain === d))) idx.push(`- ${badge(a)}[${a.title}](../${rel(home, a.path)}) \`${a.id}\`${a.status !== 'approved' ? ` *${a.status}*` : ''}`);
      idx.push('');
    }
    for (const k of ['lens', 'knowledge', 'reference']) if (of(k).length) idx.push(`## ${k}`, '', ...of(k).map((a) => `- [${a.title}](../${rel(home, a.path)}) \`${a.id}\``), '');
    writeFileSync(join(views, 'INDEX.md'), idx.join('\n'));
    const title = home.config.lawsTitle || `${home.config.owner ? `${home.config.owner}'s` : 'The'} laws`;
    const laws = [`# ${title}`, '', 'Generated by larp; do not edit. Change the atoms, then run `larp index`. Search with `larp find <words>`; before a task, run `larp brief "<task>"`.', '',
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
    console.log(`indexed ${atoms.length} atoms, ${Object.keys(keywords).length} keywords`);
  },

  check(args, opts) {
    const { home, atoms, byId } = homeOnly(opts);
    const problems = [], seen = new Map();
    const fonts = new RegExp(`\\b(${(home.config.leakCheck?.fonts || []).map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)'})\\b`, 'gi');
    for (const a of atoms) {
      if (seen.has(a.id)) problems.push(`duplicate id ${a.id}: ${rel(home, a.path)} and ${rel(home, seen.get(a.id))}`);
      seen.set(a.id, a.path);
      if (!KINDS.includes(a.kind)) problems.push(`${a.id}: unknown kind ${a.kind}`);
      for (const f of ['title', 'status']) if (!a[f]) problems.push(`${a.id}: missing ${f}`);
      for (const t of LINK_TYPES) for (const id of a.links[t]) if (!byId.has(id) && !id.includes(':')) problems.push(`${a.id}: ${t} points at missing ${id}`);
      if (a.kind === 'knowledge' && !(a.sources || []).length) problems.push(`${a.id}: knowledge with no sources`);
      for (const id of a.links.contradicts) problems.push(`contradiction to resolve: ${a.id} ↔ ${id}`);
      if (a.kind === 'law') {
        if (!FORCES.includes(a.force)) problems.push(`${a.id}: force must be one of ${FORCES.join('|')}`);
        if (!scopeOk(a.scope, home)) problems.push(`${a.id}: scope must be universal, project:<Name>, or a medium from larp.json (${Object.keys(media(home)).join(', ') || 'none defined'})`);
        if (!BASES.includes(a.basis)) problems.push(`${a.id}: basis must be one of ${BASES.join('|')}`);
        if (a.scope === 'universal' && !a.keywords.includes('example-values')) {
          const rule = a.body.replace(/\([^()]*\)/g, '');
          const hits = [...new Set([...(rule.match(/#[0-9a-fA-F]{6}\b/g) || []), ...(rule.match(fonts) || [])])];
          if (hits.length) problems.push(`possible project fact in universal law ${a.id}: ${hits.join(', ')}. Move it to a project-scoped spec, or add the keyword example-values if it is only an example.`);
        }
      }
    }
    console.log(problems.length ? problems.join('\n') : 'no problems');
    const unbacked = atoms.filter((a) => a.kind === 'law' && !a.links.derived_from.length).length;
    if (unbacked) console.log(`${unbacked} laws have no case or source behind them yet.`);
    if (problems.length) process.exitCode = 1;
  },

  eval(args, opts) {
    const { home, atoms, byId, C } = homeOnly(opts);
    const path = join(home.root, 'evals', 'queries.json');
    const qs = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
    if (!qs.length) return console.log('No evals yet. Add {"q": "...", "expect": ["id"]} entries to evals/queries.json.');
    const index = buildIndex(atoms);
    let hit = 0, total = 0;
    for (const { q, expect, within = 5 } of qs) {
      const got = score(index, queryTerms(q, C), byId).slice(0, within).map((r) => r.a.id);
      const ok = expect.filter((id) => got.includes(id));
      hit += ok.length; total += expect.length;
      if (ok.length < expect.length) console.log(`MISS "${q}": wanted ${expect.filter((id) => !got.includes(id)).join(', ')}\n      got ${got.join(', ')}`);
    }
    console.log(`recall ${hit}/${total} (${Math.round(100 * hit / total)}%)`);
  },

  stats(args, opts) {
    const { books, atoms } = open(opts);
    for (const b of books) {
      const mine = atoms.filter((a) => a.book === b);
      console.log(`${b.name} (${b.role}) ${b.root}\n  ${KINDS.map((k) => `${mine.filter((a) => a.kind === k).length} ${k}`).join(' · ')} · ${mine.filter((a) => a.status === 'draft').length} drafts`);
    }
  },

  init(args, opts) {
    const dir = resolve(args[0] || '.');
    if (existsSync(join(dir, 'larp.json'))) throw new Error(`${dir} is already a book`);
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(join(TEMPLATES, 'book'))) cpSync(join(TEMPLATES, 'book', name), join(dir, name), { recursive: true });
    const cfgPath = join(dir, 'larp.json');
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    cfg.name = opts.name || dir.split('/').pop();
    if (opts.owner) cfg.owner = opts.owner;
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
    const agents = join(dir, 'AGENTS.md');
    writeFileSync(agents, readFileSync(agents, 'utf8').replaceAll('{{owner}}', cfg.owner || 'the owner'));
    for (const k of KINDS) mkdirSync(join(dir, 'atoms', KIND_DIR[k]), { recursive: true });
    commands.books(['add', dir], { as: opts.as || 'personal' });
    console.log(`New book "${cfg.name}" at ${dir}.\nNext: set "owner" in larp.json, add your first law with \`larp new law --domain <domain> <title>\`, and point your agents at ${agents}.`);
  },

  books(args, opts) {
    const [sub, path] = args;
    const reg = readRegistry();
    if (sub === 'add') {
      const root = resolve(path || '.');
      if (!existsSync(join(root, 'larp.json'))) throw new Error(`${root} has no larp.json`);
      const as = opts.as || 'personal';
      if (!(as in ROLES)) throw new Error(`--as must be ${Object.keys(ROLES).join('|')}`);
      reg.books = reg.books.filter((b) => resolve(b.path) !== root).concat({ path: root, as });
      writeRegistry(reg);
      return console.log(`added ${root} as ${as}`);
    }
    if (sub === 'remove') {
      reg.books = reg.books.filter((b) => resolve(b.path) !== resolve(path || '.'));
      writeRegistry(reg);
      return console.log('removed');
    }
    if (!reg.books.length) return console.log(`No books registered (${registryPath()}). Add one with \`larp books add <path> --as personal|team|pack\`.`);
    for (const b of reg.books) console.log(`${b.as.padEnd(9)} ${b.path}`);
  },
};

export const HELP = `larp: Learned Agent Reasoning Patterns

Read
  larp brief "<task>"         what an agent reads before starting a task
  larp find <words>           search (--kind law|case|lens|knowledge|reference, --n 20)
  larp show <id>              print an atom
Grow
  larp capture --said "…" --shown "…" [--verdict praise|reject] [--project P] [--law id] <title>
  larp new <kind> [--domain d] [--force f --scope s --basis b] <title>
Maintain
  larp index                  tag atoms, link cases to laws, rebuild views/
  larp check                  broken links, duplicates, contradictions, leaked project facts
  larp eval                   search recall on evals/queries.json
  larp stats
Books
  larp init [dir] [--owner Name] [--as personal|team|pack]
  larp books [add <path> --as personal|team|pack | remove <path>]

Options: --book <path> reads only that book.`;
