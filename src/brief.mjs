import { queryTerms, buildIndex, score, mentions } from './search.mjs';

export const BUDGET = 7000;
const BADGE = { never: 'NEVER', always: 'ALWAYS', default: 'DEFAULT', maybe: 'MAYBE', spec: 'SPEC' };
export const badge = (a) => a.kind !== 'law' ? '' : `[${BADGE[a.force] || '?'}${a.scope && a.scope !== 'universal' ? ` · ${a.scope.replace('project:', '')}` : ''}${a.basis === 'consensus' ? ' · industry' : ''}] `;
export const firstSentence = (s) => { const t = s.replace(/^#+ .*$/gm, '').replace(/\s+/g, ' ').trim(); return (t.match(/^.{20,240}?[.!?](\s|$)/)?.[0] || t.slice(0, 200)).trim(); };
const said = (c) => { const q = c.body.match(/^>\s*(\S.*)$/m)?.[1].replace(/^["“]|["”]$/g, '').trim() || ''; return q.length > 160 ? q.slice(0, q.lastIndexOf(' ', 160)) + '…' : q; };

const moment = (c) => [c.keywords.includes('reject') ? 'rejected' : c.keywords.includes('praise') ? 'praised' : '', (c.projects || [])[0]].filter(Boolean).join(', ');

export function composeBrief({ books, atoms, byId, C }, task, budget = BUDGET) {
  const t = ` ${task.toLowerCase()} `;
  const allMedia = Object.assign({}, ...books.map((b) => b.config.media || {}));
  const named = Object.keys(allMedia).filter((m) => mentions(task, allMedia[m]));
  const fits = (a) => !(a.scope || '').startsWith('project:') || t.includes(a.scope.slice(8).toLowerCase());
  const live = atoms.filter((a) => a.status !== 'retired' && !a.links.superseded_by.length && fits(a));
  const amendedBy = new Map();
  for (const a of atoms) for (const id of a.links.amends) (amendedBy.get(id) || amendedBy.set(id, []).get(id)).push(a.ref);
  const once = (list) => list.filter((a, i) => list.findIndex((b) => b.title.toLowerCase() === a.title.toLowerCase()) === i);
  const terms = queryTerms(task, C);
  const pick = (kind, n) => {
    const res = score(buildIndex(live.filter((a) => a.kind === kind)), terms, byId);
    for (const r of res) if (r.a.scope && r.a.scope in allMedia && !named.includes(r.a.scope)) r.s *= .45;
    return once(res.sort((x, y) => y.s - x.s).map((r) => r.a)).slice(0, n);
  };
  const draft = (a) => a.status === 'draft' ? ' (draft, not approved yet)' : '';
  const note = (a) => [a.links.exception_to.length ? ` Exception to ${a.links.exception_to.join(', ')}.` : '', amendedBy.get(a.id) ? ` Partly changed by ${amendedBy.get(a.id).join(', ')}; read those first.` : '', books.length > 1 && a.book.role !== 'personal' ? ` (from ${a.book.role} book ${a.book.name})` : '', draft(a)].join('');
  const owners = [...new Set(books.map((b) => b.config.owner).filter(Boolean))].join(' and ') || 'the owner';
  const full = (a) => `- ${badge(a)}**${a.title}** (${a.ref}): ${firstSentence(a.body)}${a.kind === 'law' ? note(a) : draft(a)}`;
  const brief = {
    law: pick('law', 10),
    lens: once([...pick('lens', 4), ...live.filter((a) => a.kind === 'lens' && a.keywords.includes('always'))]),
    case: pick('case', 4),
    knowledge: pick('knowledge', 4),
    reference: pick('reference', 3),
  };
  const out = [`# larp brief: ${task}`, '', `How ${owners} judge${owners.includes(' and ') ? '' : 's'} this kind of work. Follow the laws, check your work against the lenses before showing it, and read a case or source in full when it is close to your task. NEVER and ALWAYS are hard rules; DEFAULT holds unless you have a reason; SPEC applies only to the project named.`, ''];
  const add = (title, list, render) => { if (list.length) out.push(`## ${title}`, '', ...list.map(render), ''); };
  add('Laws', brief.law, full);
  add('Lenses (run these before you show anything)', brief.lens, full);
  add('Closest cases (one moment each, about one screen; the laws above are the rules)', brief.case, (a) => `- ${a.title} (${a.ref})${said(a) ? `: ${moment(a) ? `${moment(a)}: ` : ''}“${said(a)}”` : ''}`);
  add('Research', brief.knowledge, full);
  add('References', brief.reference, (a) => `- ${a.title} (${a.ref})`);
  let text = out.join('\n');
  const cut = text.length > budget;
  if (cut) text = text.slice(0, budget).replace(/\n[^\n]*$/, '\n…');
  const picked = Object.fromEntries(Object.entries(brief).map(([kind, list]) => [kind, list.filter((a) => text.includes(`(${a.ref})`)).map((a) => a.ref)]));
  return { text: `${text}\nFull text: \`larp show <id>\`.`, picked, length: text.length, budget, cut };
}
