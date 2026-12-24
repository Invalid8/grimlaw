import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { KIND_DIR, loadAtoms, openBook, serialise } from './book.mjs';

const DATE = /\b(\d{4}-\d{2}-\d{2}|\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?: \d{4})?)\b/i;
const PRIVATE = [[/[\w.+-]+@[\w-]+\.[\w.]+/, 'an email address'], [/https?:\/\/\S+/, 'a link'], [/(?:~|\/home|\/Users|[A-Z]:\\)[\\/][\w.-]+/, 'a path on your computer'], [/#[0-9a-f]{6}\b/i, 'a colour'], [DATE, 'a date']];
const PERSON = /(?<![\p{L}\p{N}"“'’])(?:I|I'm|I've|my|me|he|she|his|him|her|hers)(?![\p{L}\p{N}'’])/iu;
const plain = (s) => s.toLowerCase().replace(/[“”"‘’'….,!?]/g, '').replace(/\s+/g, ' ').trim();

// What must never leave a book: the owner, their projects, and anything they said.
function secretsOf(home, atoms) {
  const names = [...new Set([home.config.owner, ...(home.config.private || []), ...atoms.flatMap((a) => [...a.projects, ...((a.scope || '').startsWith('project:') ? [a.scope.slice(8)] : [])])])].filter((n) => n && n.length > 2);
  const name = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'iu') : /(?!)/;
  const said = plain(atoms.filter((a) => a.kind === 'case').flatMap((c) => [...c.body.matchAll(/^> ?(.+)$/gm)].map((m) => m[1])).join(' | '));
  const spoken = (text) => [...text.matchAll(/["“]([^"”]+)["”]/g)].some(([, q]) => { const words = plain(q).split(' ').length; return words > 4 || (words > 1 && said.includes(plain(q))); });
  return { name, spoken, tells: (text) => name.test(text) || PERSON.test(text.replace(/["“][^"”]*["”]/g, '""')) || spoken(text) || DATE.test(text) };
}

const QUOTED = /(?:[^\n.!?]*:[ \t]*\n(?:[ \t]*\n)*)?^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?>[^\n]*(?:\n(?![ \t]*(?:\n|$))[^\n]+)*/gm;

function clean(body, secrets) {
  const rule = body.replace(QUOTED, '').replace(/\s*\(([^()]*)\)/g, (all, inside) => (secrets.tells(inside) ? '' : all));
  return rule.split(/\n{2,}/).map((block) => block.replace(/\s*\n\s*/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => !secrets.tells(s)).join(' ')).filter(Boolean).join('\n\n').replace(/\s+([.,;:])/g, '$1').trim();
}

// Capitalised words inside a sentence that only a rule or two uses: often a brand, a person or a place.
function namesIn(atoms) {
  const found = new Map();
  for (const a of atoms) for (const [, w] of a.body.matchAll(/(?<=[\p{Ll},;:(] )(\p{Lu}[\p{L}\p{N}.&-]*\p{L}(?: \p{Lu}[\p{L}\p{N}-]+)*)/gu)) found.set(w, (found.get(w) || new Set()).add(a.id));
  return [...found].filter(([, ids]) => ids.size < 3).map(([name, ids]) => ({ name, ids: [...ids] }));
}

// The rules a pack would hold, word for word as others will read them, and the ones kept back with the reason.
export function planPack({ home, atoms }, { domains = [], ids = [], skip = [] } = {}) {
  const secrets = secretsOf(home, atoms), media = home.config.media || {}, rules = [], kept = [];
  const places = new Set(atoms.flatMap((a) => ((a.scope || '').startsWith('project:') ? [a.scope.slice(8).toLowerCase()] : [])));
  const wanted = (a) => (domains.length || ids.length ? domains.includes(a.domain) || ids.includes(a.id) : true);
  for (const a of atoms) {
    if (a.kind !== 'law' || a.status !== 'approved' || a.links.superseded_by.length || !wanted(a)) continue;
    const back = (why) => kept.push({ id: a.id, title: a.title, why });
    if (skip.includes(a.id)) { back('you left it out'); continue; }
    if (a.scope.startsWith('project:')) { back('it belongs to one project'); continue; }
    if (places.has(a.domain)) { back('it is about one of your projects'); continue; }
    if (a.scope !== 'universal' && !(a.scope in media)) { back('its scope is not a known medium'); continue; }
    if (secrets.name.test(a.id.replace(/[.-]/g, ' '))) { back('its id names someone or something of yours'); continue; }
    if (secrets.tells(a.title)) { back('its title names someone or something of yours'); continue; }
    const body = clean(a.body, secrets), left = PRIVATE.find(([re]) => re.test(`${a.title} ${body}`));
    if (left) { back(`it still has ${left[1]} in it`); continue; }
    if (body.length < 20) { back('nothing is left of it without your own words'); continue; }
    rules.push({ ...a, body, trimmed: body !== a.body.trim() });
  }
  const ours = new Set(rules.map((r) => r.id));
  const lenses = atoms.filter((a) => a.kind === 'lens' && a.status === 'approved' && !skip.includes(a.id) && !secrets.tells(a.title) && !secrets.name.test(a.id.replace(/[.-]/g, ' ')) && a.links.derived_from.some((id) => ours.has(id))).map((a) => {
    const check = a.body.match(/## How to check\n+([\s\S]*?)(?=\n## |$)/)?.[1] || '', intro = clean(a.body.split(/^## /m)[0], secrets), how = clean(check, secrets);
    return { ...a, body: intro + (how ? `\n\n## How to check\n\n${how}` : '') };
  }).filter((a) => a.body.length > 20 && !PRIVATE.some(([re]) => re.test(a.body)));
  const out = [...rules, ...lenses], all = new Set(out.map((a) => a.id)), only = (list) => list.filter((id) => all.has(id));
  const pub = Object.fromEntries(Object.entries(media).filter(([m]) => !secrets.name.test(m)).map(([m, words]) => [m, words.filter((w) => !secrets.name.test(w))]));
  return {
    kept,
    media: pub,
    names: namesIn(out),
    atoms: out.map(({ id, kind, title, domain, status, force, scope, basis, keywords, body, links, trimmed }) => ({
      id, kind, title, domain, status, force, scope, basis, projects: [], trimmed, body,
      keywords: keywords.filter((k) => k === 'always' || k === 'example-values'),
      links: { derived_from: kind === 'lens' ? only(links.derived_from) : [], related: only(links.related), exception_to: only(links.exception_to), amends: only(links.amends) },
    })),
  };
}

const face = (a) => JSON.stringify([a.kind, a.title, a.body.trim(), a.force || '', a.scope || '']);
export function compareAtoms(before, after) {
  const old = new Map(before.map((a) => [a.id, a])), now = new Map(after.map((a) => [a.id, a]));
  const brief = (a) => ({ id: a.id, kind: a.kind, title: a.title, force: a.force || '', body: a.body.trim() });
  return {
    added: after.filter((a) => !old.has(a.id)).map(brief),
    changed: after.filter((a) => old.has(a.id) && face(a) !== face(old.get(a.id))).map((a) => ({ ...brief(a), was: brief(old.get(a.id)) })),
    gone: before.filter((a) => !now.has(a.id)).map(brief),
  };
}
export const isSame = (d) => !d.added.length && !d.changed.length && !d.gone.length;

const fileOf = (a) => join('atoms', KIND_DIR[a.kind], ...(a.kind === 'law' ? [a.domain, `${a.id.slice(a.domain.length + 1)}.md`] : [`${a.id.replace(/^lens\./, '')}.md`]));
export function openPack(dir) {
  if (!existsSync(dir) || !readdirSync(dir).filter((n) => n !== '.git').length) return null;
  const book = existsSync(join(dir, 'grimlaw.json')) && openBook(dir, 'pack');
  if (!book || !book.config.pack) throw new Error(`${dir} has files that are not a pack grimlaw made. Pick an empty folder.`);
  return { ...book, atoms: loadAtoms([book]).atoms };
}

export function writePack(dir, { home, plan, pick, name, nerves, date }) {
  const old = openPack(dir), news = compareAtoms(old?.atoms || [], plan.atoms);
  if (old && isSame(news)) return { version: old.config.pack.version, news, same: true };
  const version = (old?.config.pack.version || 0) + 1, title = name || old?.name || 'pack';
  const write = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
  rmSync(join(dir, 'atoms'), { recursive: true, force: true });
  for (const { trimmed, ...a } of plan.atoms) write(fileOf(a), serialise(a));
  const laws = plan.atoms.filter((a) => a.kind === 'law'), lenses = plan.atoms.filter((a) => a.kind === 'lens'), domains = (home.config.domains || []).filter((d) => laws.some((l) => l.domain === d));
  for (const l of laws) if (!domains.includes(l.domain)) domains.push(l.domain);
  write('grimlaw.json', `${JSON.stringify({ name: title, description: `${laws.length} rules about ${domains.join(', ')}.`, domains, media: plan.media, mediaWithin: home.config.mediaWithin, pack: { version, ...pick } }, null, 2)}\n`);
  write('nerves.json', nerves);
  write('.gitignore', 'views/\n.grimlaw/\n');
  write('README.md', `# ${title}\n\nA [grimlaw](https://github.com/Invalid8/grimlaw) pack: ${laws.length} rules${lenses.length ? ` and ${lenses.length} questions to check work against` : ''}, for any agent that reads a grimlaw book.\n\nAdd it with \`grimlaw books add github:<user>/<this repo>\`, or tell your agent to. Your own rules always outrank it, and you can switch off any rule you disagree with.\n\n${domains.map((d) => `## ${d}\n\n${laws.filter((l) => l.domain === d).map((l) => `- **${l.title}** (${l.force})`).join('\n')}`).join('\n\n')}\n`);
  const part = (head, list) => (list.length ? `${head}:\n${list.map((a) => `- ${a.title}`).join('\n')}\n\n` : '');
  const entry = `## Version ${version} · ${date}\n\n${version === 1 ? `First version: ${laws.length} rules.\n\n` : part('New', news.added) + part('Changed', news.changed) + part('Gone', news.gone)}`;
  const log = join(dir, 'CHANGELOG.md'), past = existsSync(log) ? readFileSync(log, 'utf8').replace(/\r\n/g, '\n').replace(/^# Changes\n+/, '') : '';
  write('CHANGELOG.md', `# Changes\n\n${entry}${past}`);
  return { version, news, same: false };
}
