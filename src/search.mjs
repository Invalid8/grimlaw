import { ROLES } from './book-roles.mjs';

const STOP = new Set('a an the and or of to in on at for with by is it its be as that this from not no never every one are was his he her we our you your into than then so do does what when how all any'.split(' '));
const stem = (w) => w.replace(/(ings|ing|edly|ed|es|s|ly)$/, '') || w;
export const tokens = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/[\s-]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);

// nerves: concept → words that should lead to it, merged across books
export function concepts(books) {
  const map = new Map();
  for (const b of books) for (const [concept, aliases] of Object.entries(b.nerves)) {
    if (concept.startsWith('_') || !Array.isArray(aliases)) continue;
    const set = map.get(concept) || new Set([concept.toLowerCase()]);
    for (const a of aliases) set.add(a.toLowerCase());
    map.set(concept, set);
  }
  return [...map].map(([concept, set]) => ({ concept, aliases: [...set] }));
}
// whole words in any form: "tap" finds "tapped", and "ios" does not find "kiosk"
const LETTER = /[\p{L}\p{N}]/u;
const ENDS_WORD = /(?:s|es|d|[a-z]?ed|[a-z]?ing)?(?![\p{L}\p{N}])/uy;
function hasWord(text, word) {
  const opens = LETTER.test(word[0]), closes = LETTER.test(word.at(-1));
  for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) {
    if (opens && i && LETTER.test(text[i - 1])) continue;
    ENDS_WORD.lastIndex = i + word.length;
    if (!closes || ENDS_WORD.test(text)) return true;
  }
  return false;
}
export function mentions(text, words) {
  const t = ` ${text.toLowerCase()} `;
  return words.some((w) => w && hasWord(t, w.toLowerCase()));
}
export const conceptsIn = (text, C) => C.filter((c) => mentions(text, c.aliases)).map((c) => c.concept);
// Praise or a complaint that says nothing about what earned it, like "great work" or "this is ugly".
const VERDICTS = new Set(tokens('great good nice love like perfect beautiful amazing awesome excellent clean best better much really very so such work job done well yes ok okay this that looks look feels feel bad ugly awful terrible horrible poor hate wrong off weird ass not no more i you me my just omg wow fire insane crazy sick damn thing stuff them here there now is'));
export const saysWhy = (said) => tokens(said).some((w) => !VERDICTS.has(w));
export function tagAtoms(atoms, C) {
  for (const a of atoms) a.auto = conceptsIn(`${a.title} ${a.body}`, C);
  return atoms;
}

export function queryTerms(q, C) {
  const terms = new Map();
  for (const t of tokens(q)) terms.set(t, { weight: 1 });
  for (const c of conceptsIn(q, C)) {
    if (!terms.has(stem(c)) || terms.get(stem(c)).concept) terms.set(stem(c), { weight: .9 });
    for (const al of C.find((x) => x.concept === c).aliases) for (const t of tokens(al)) if (!terms.has(t)) terms.set(t, { weight: .35, concept: c });
  }
  return terms;
}

const read = new WeakMap();
function docOf(a) {
  if (!read.has(a)) {
    const fields = { title: tokens(a.title), keywords: tokens([...a.keywords, ...(a.auto || []), a.domain || ''].join(' ')), body: tokens(a.body) };
    read.set(a, { a, fields, len: fields.title.length * 3 + fields.keywords.length * 2 + fields.body.length });
  }
  return read.get(a);
}
export function buildIndex(atoms) {
  const docs = atoms.map(docOf);
  const df = new Map();
  for (const d of docs) for (const t of new Set([...d.fields.title, ...d.fields.keywords, ...d.fields.body])) df.set(t, (df.get(t) || 0) + 1);
  return { docs, df, avg: docs.reduce((s, d) => s + d.len, 0) / Math.max(1, docs.length), N: docs.length };
}

// Whether a score is a real match: it stands for at least a quarter of what was said, where 1 is every word found once.
// A small book has few words to find, so less is asked of it.
export function realMatch(index, terms, size = index.N, share = .25) {
  let most = 0;
  for (const [t, { weight }] of terms) if (weight === 1) { const n = index.df.get(t) || 0; most += Math.log(1 + (index.N - n + .5) / (n + .5)); }
  return (s) => s > 0 && s >= most * share * Math.min(1, size / 50);
}

const KIND_WEIGHT = { law: 1, lens: .75, knowledge: .9, reference: .7, case: .55 };

// BM25 over title, keywords and body, where the other words of a concept count once, by the best of them; a strong case or link passes score to the law it points at;
// drafts and retired atoms sink; laws backed by more cases rise; books weigh by role.
export function score(index, terms, byId) {
  const { docs, df, avg, N } = index, k1 = 1.2, b = .75;
  const res = [];
  for (const d of docs) {
    let s = 0;
    const widened = new Map();
    for (const [t, { weight, concept }] of terms) {
      const n = df.get(t); if (!n) continue;
      const idf = Math.log(1 + (N - n + .5) / (n + .5));
      const tf = d.fields.title.filter((x) => x === t).length * 3 + d.fields.keywords.filter((x) => x === t).length * 2 + d.fields.body.filter((x) => x === t).length;
      if (!tf) continue;
      const gain = weight * idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * d.len / avg));
      if (concept) widened.set(concept, Math.max(widened.get(concept) || 0, gain)); else s += gain;
    }
    for (const gain of widened.values()) s += gain;
    if (s > 0) res.push({ a: d.a, s });
  }
  const top = new Map(res.map((r) => [r.a.ref, r]));
  const inScope = new Set(docs.map((d) => d.a.ref));
  for (const r of [...res].sort((x, y) => y.s - x.s).slice(0, 12)) {
    const share = r.a.kind === 'case' ? .6 : .15;
    for (const t of ['derived_from', 'example_of', 'related']) for (const id of r.a.links[t]) {
      const target = byId.get(`${r.a.book.name}:${id}`) || byId.get(id);
      if (!target || !inScope.has(target.ref)) continue;
      const o = top.get(target.ref);
      if (o) o.s += r.s * share; else { const n = { a: target, s: r.s * share }; top.set(target.ref, n); res.push(n); }
    }
  }
  for (const r of res) {
    r.s *= KIND_WEIGHT[r.a.kind] ?? 1;
    r.s *= ROLES[r.a.book.role] ?? 1;
    if (r.a.status === 'retired') r.s *= .2;
    if (r.a.status === 'draft') r.s *= .8;
    if (r.a.keywords.includes('absorbed') && r.a.status !== 'approved') r.s *= .7;
    if (r.a.kind === 'law') r.s *= 1 + Math.min(.3, Math.log2(1 + (r.a.strength ?? r.a.links.derived_from.length)) * .1);
  }
  return res.sort((x, y) => y.s - x.s);
}
