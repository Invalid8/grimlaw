import { ROLES } from './book-roles.mjs';
import { unwritten } from './problems.mjs';
import { queryTerms, buildIndex, score, mentions, tokens, realMatch } from './search.mjs';

export const BUDGET = 9000;
const BADGE = { never: 'NEVER', always: 'ALWAYS', default: 'DEFAULT', maybe: 'MAYBE', spec: 'SPEC' };
export const badge = (a) => a.kind !== 'law' ? '' : `[${BADGE[a.force] || '?'}${a.scope && a.scope !== 'universal' ? ` · ${a.scope.replace('project:', '')}` : ''}${a.basis === 'consensus' ? ' · industry' : ''}] `;
// The first whole sentence. One too long to fit ends at a clause or a word, never inside one.
export function firstSentence(s, max = 320) {
  const t = s.replace(/^#+ .*$/gm, '').replace(/\s+/g, ' ').trim(), whole = t.match(/^.{20,}?(?<!\b(?:Fig|fig|e\.g|i\.e|vs|etc|No|St|Dr|Mr|Ms))[.!?](?=\s+["“‘(]?[\p{Lu}\p{N}]|$)/u)?.[0] || t;
  if (whole.length <= max) return whole;
  const cut = whole.slice(0, max), clause = Math.max(cut.lastIndexOf('; '), cut.lastIndexOf(': '), cut.lastIndexOf(', '));
  return `${cut.slice(0, clause > max * .5 ? clause : cut.lastIndexOf(' '))}…`;
}
const said = (c) => { const q = [...c.body.matchAll(/^>[ \t]*(\S.*)$/gm)].map((m) => m[1].replace(/^["“]|["”]$/g, '').trim()).sort((x, y) => tokens(y).length - tokens(x).length)[0] || ''; return q.length > 160 ? q.slice(0, q.lastIndexOf(' ', 160)) + '…' : q; };

const moment = (c) => [c.keywords.includes('reject') ? 'rejected' : c.keywords.includes('praise') ? 'praised' : '', (c.projects || [])[0]].filter(Boolean).join(', ');

const same = (x, y) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === y.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// What a law adds to its title: when the first sentence only repeats it, the ones after it.
function gist(a, max) {
  const first = firstSentence(a.body, max), text = a.body.replace(/\s+/g, ' ').trim();
  return (same(first, a.title) && text.startsWith(first) && firstSentence(text.slice(first.length), max)) || first;
}
// Whether a book is about things people look at; a book on code or writing has other areas.
const LOOKS = /^(visual|layout|motion|screens|brand|video|interaction)$/;

// Words that say "make something" without saying what. They rank nothing.
const FILLER = new Set(tokens('app application build building create creating design designing develop developing implement make making new product project ship something start thing write work tool simple nice good better great please want need help my me us some i live desktop about'));

// What the task is made for. A medium called by its own name leads; other words only hint at one ("phone"),
// and say nothing right after a name ("web app" is not a phone app). A dashboard can also be a web page (mediaWithin).
function mediaOf(task, media, within) {
  const all = Object.keys(media), names = (m) => [m, m.replace(/-/g, ' ')], wide = (list) => [...new Set([...list, ...list.flatMap((m) => within[m] || [])])];
  const words = task.split(/\s+/), kept = words.filter((w, i) => !i || !all.some((m) => mentions(words[i - 1], names(m)) && all.some((o) => o !== m && mentions(w, media[o])))).join(' ');
  const named = all.filter((m) => mentions(task, names(m))), hinted = all.filter((m) => mentions(kept, media[m]));
  return { sure: named.length > 0, lead: wide(named.length ? named : hinted), named: wide([...named, ...hinted]) };
}

export function composeBrief({ books, atoms, byId, C }, task, budget = BUDGET) {
  const t = ` ${task.toLowerCase()} `;
  const allMedia = Object.assign({}, ...books.map((b) => b.config.media || {}));
  const { sure, lead, named } = mediaOf(task, allMedia, Object.assign({}, ...books.map((b) => b.config.mediaWithin || {})));
  const mediumOf = (a) => (a.scope in allMedia ? a.scope : a.scope === 'universal' && a.domain in allMedia ? a.domain : '');
  const inPlace = (a) => (a.scope || '').startsWith('project:') ? t.includes(a.scope.slice(8).toLowerCase()) : !sure || !(a.scope in allMedia) || named.includes(a.scope);
  const places = new Set(atoms.flatMap((a) => ((a.scope || '').startsWith('project:') ? [a.scope.slice(8).toLowerCase()] : [])));
  const ownPlace = (a) => places.has((a.domain || '').toLowerCase()) && !t.includes(a.domain.toLowerCase());
  // A product the task names may already have an approved design. Only the owner knows whether this work continues it.
  const product = atoms.filter((a) => a.kind === 'law' && a.status === 'approved' && (a.scope || '').startsWith('project:')).map((a) => a.scope.slice(8)).find((p) => mentions(task, [p]));
  const fresh = !!product && mentions(task, ['new direction', 'from scratch', 'start over']);
  const old = (a) => fresh && (a.scope === `project:${product}` || a.domain === product.toLowerCase() || (a.kind === 'case' && a.projects.includes(product)));
  const fits = (a) => !old(a) && (a.kind !== 'law' || inPlace(a));
  // A draft waits behind the approved rule it clashes with, and an atom nobody has written yet says nothing.
  const outranked = (a) => a.status === 'draft' && a.links.contradicts.some((id) => (byId.get(`${a.book.name}:${id}`) || byId.get(id))?.status === 'approved');
  const live = atoms.filter((a) => a.status !== 'retired' && !a.links.superseded_by.length && !unwritten(a) && !outranked(a) && fits(a));
  const amendedBy = new Map();
  for (const a of atoms) for (const id of a.links.amends) (amendedBy.get(id) || amendedBy.set(id, []).get(id)).push(a.ref);
  const once = (list) => list.filter((a, i) => list.findIndex((b) => b.title.toLowerCase() === a.title.toLowerCase()) === i);
  const mediumWords = new Set(named.flatMap((m) => tokens([m, ...(allMedia[m] || [])].join(' '))));
  const subject = task.split(/\s+/).filter((w) => tokens(w).some((x) => !FILLER.has(x) && !mediumWords.has(x))).join(' ');
  const terms = queryTerms(subject, C);
  for (const w of tokens(task)) if (mediumWords.has(w) && !terms.has(w)) terms.set(w, { weight: subject ? .3 : 1 });
  const ranked = (kind) => {
    const index = buildIndex(live.filter((a) => a.kind === kind)), real = realMatch(index, terms, Math.max(index.N, live.filter((a) => a.kind === 'law').length));
    const res = score(index, terms, byId).filter((r) => kind === 'case' || kind === 'lens' || real(r.s));
    for (const r of res) if (kind === 'law') r.s *= (mediumOf(r.a) ? (named.includes(mediumOf(r.a)) ? 1.3 : .45) : 1) * (ownPlace(r.a) ? .45 : 1);
    return res.sort((x, y) => y.s - x.s);
  };
  const pick = (kind, n) => once(ranked(kind).map((r) => r.a)).slice(0, n);

  // How much a law holds up whatever the task: how hard it is, how many questions guard it, how many moments taught it.
  const guards = new Map();
  for (const l of live) if (l.kind === 'lens' && l.status === 'approved') for (const id of l.links.derived_from) {
    const law = byId.get(`${l.book.name}:${id}`) || byId.get(id);
    if (law) guards.set(law.ref, (guards.get(law.ref) || 0) + (l.keywords.includes('always') ? 2 : 1));
  }
  const hard = (a) => a.force === 'never' || a.force === 'always';
  const weight = (a) => ((hard(a) ? 2 : 0) + (a.force === 'never' ? .5 : 0) + (guards.get(a.ref) || 0) + Math.min(2, a.links.derived_from.length) * .5) * ROLES[a.book.role];
  const byWeight = (list) => once([...list].sort((x, y) => weight(y) - weight(x) || x.title.localeCompare(y.title)));
  const settled = live.filter((a) => a.kind === 'law' && a.status === 'approved' && !ownPlace(a));

  const lawIndex = buildIndex(live.filter((a) => a.kind === 'law')), strong = realMatch(lawIndex, terms, lawIndex.N, .5);
  const hits = subject ? ranked('law') : [], floor = (hits[0]?.s || 0) * .3;
  const close = once(hits.filter((r) => r.s >= floor).map((r) => r.a)).slice(0, 10);
  const ofMedium = lead.flatMap((m) => byWeight(settled.filter((a) => a.scope === m && (!subject || hard(a)))));
  // A book holds what its owner has reacted to. When little of it touches this task, say so, and lead with asking for a reference.
  const strongHits = subject ? score(lawIndex, terms, byId).filter((r) => strong(r.s)).length : 0, thin = !settled.length || (strongHits < 2 && (books[0].config.domains || []).some((d) => LOOKS.test(d)));
  const askFirst = thin ? byWeight(settled.filter((a) => a.scope === 'universal' && mentions(`${a.title} ${a.body}`, ['reference', 'references', 'the example']))).slice(0, 2) : [];
  const law = once([...askFirst, ...close, ...ofMedium]).slice(0, Math.max(close.length, subject ? 8 : 10));
  const base = byWeight(settled.filter((a) => hard(a) && a.scope === 'universal' && !mediumOf(a) && !law.includes(a))).slice(0, Math.max(8, 14 - law.length));
  const draft = (a) => a.status === 'draft' ? ' (draft, not approved yet)' : '';
  const note = (a) => [a.links.exception_to.length ? ` Exception to ${a.links.exception_to.join(', ')}.` : '', amendedBy.get(a.id) ? ` Partly changed by ${amendedBy.get(a.id).join(', ')}; read those first.` : '', books.length > 1 && a.book.role !== 'personal' ? ` (from ${a.book.role} book ${a.book.name})` : '', draft(a)].join('');
  const owners = [...new Set(books.map((b) => b.config.owner).filter(Boolean))].join(' and ') || 'the owner';
  const full = (a, max) => `- ${badge(a)}**${a.title}** (${a.ref}): ${gist(a, max)}${a.kind === 'law' ? note(a) : draft(a)}`;
  // Agents learn as much from what won as from what was rejected: when no close moment is praise, add the best praised one for this medium.
  const praised = (c) => c.keywords.includes('praise');
  const withPraise = (list) => {
    if (!sure || list.some(praised)) return list;
    const scored = new Map(ranked('case').map((r) => [r.a, r.s]));
    const win = live.filter((c) => c.kind === 'case' && praised(c) && lead.some((m) => mentions(`${c.title} ${c.body.split('## Verdict')[0]}`, [m, ...(allMedia[m] || [])])))
      .sort((x, y) => (scored.get(y) || 0) - (scored.get(x) || 0) || (y.since || '').localeCompare(x.since || ''))[0];
    return win ? [...list.slice(0, 3), win] : list;
  };
  const brief = {
    law,
    base,
    lens: once([...pick('lens', 4), ...live.filter((a) => a.kind === 'lens' && a.keywords.includes('always'))]),
    case: withPraise(once(ranked('case').map((r) => ({ ...r, s: r.s * (r.a.links.example_of.some((id) => law.some((l) => l.id === id)) ? 1.5 : 1) })).sort((x, y) => y.s - x.s).map((r) => r.a)).slice(0, 4)),
    knowledge: pick('knowledge', 4),
    reference: pick('reference', 3),
  };
  const out = [`# grimlaw brief: ${task}`, '', `How ${owners} judge${owners.includes(' and ') ? '' : 's'} this kind of work. Follow the laws, check your work against the lenses before showing it, and read a case or source in full when it is close to your task. NEVER and ALWAYS are hard rules; DEFAULT holds unless you have a reason; SPEC applies only to the project named.`, ''];
  const add = (title, list, render) => { if (list.length) out.push(`## ${title}`, '', ...list.map(render), ''); };
  if (fresh) out.push('## A new direction', '', `${owners} wants something new, so the approved design of ${product} is left out of this brief. Do not reuse its layout, art, type, colours or words: a new skin on the same skeleton is not new. Keep only the facts about it. Ask ${owners} for an example they like before you start.`, '');
  else if (product) out.push('## Ask this first', '', `${owners} already has an approved design for ${product}. If you are making something new for it, not changing what is there, ask one question before you start: should it continue that design, or be a new direction? If it is new, run \`grimlaw brief "a new direction: <the task>"\` and follow that instead.`, '');
  if (thin && !fresh) out.push('## What the book does not know', '', !settled.length ? `${owners}'s book is new and has no approved rules yet. Before you start, ask ${owners} for an example they like, or one of their own past works, and follow it. Do not fill the gap with your own default style. When they react to your work, save it: that is how the book grows.` : `${subject ? `${owners}'s book has little made for this task` : `This task does not say what it is about, so ${owners}'s book can only give general rules`}. The rules it has are about details: they cannot give the work its overall look. Before you design, ask ${owners} for a reference (an app or site they like, or one of their own past projects) and follow it. Do not fill the gap with your own default style.`, '');
  add('Laws for this task', brief.law, (a) => full(a));
  add('Hard rules, whatever you make', brief.base, (a) => full(a, 260));
  add('Lenses (run these before you show anything)', brief.lens, (a) => full(a));
  add('Closest cases (one moment each; the laws above are the rules)', brief.case, (a) => `- ${a.title} (${a.ref})${said(a) ? `: ${moment(a) ? `${moment(a)}: ` : ''}“${said(a)}”` : ''}`);
  add('Research', brief.knowledge, (a) => full(a));
  add('References', brief.reference, (a) => `- ${a.title} (${a.ref})`);
  let text = out.join('\n');
  const cut = text.length > budget;
  if (cut) text = text.slice(0, budget).replace(/\n[^\n]*$/, '\n…');
  const picked = Object.fromEntries(Object.entries(brief).map(([kind, list]) => [kind, list.filter((a) => text.includes(`(${a.ref})`)).map((a) => a.ref)]));
  return { text: `${text}\nFull text: \`grimlaw show <id>\`.`, picked, thin, length: text.length, budget, cut };
}
