const KINDS = ['law', 'case', 'lens', 'knowledge', 'reference'], FORCES = ['never', 'always', 'default', 'maybe', 'spec'], BASES = ['taste', 'consensus', 'both'];
const FONTS = (config) => new RegExp(`\\b(${(config.leakCheck?.fonts || []).map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)'})\\b`, 'gi');
// Text a new atom starts with, before anyone has written it.
export const unwritten = (a) => /^(The rule in one or two sentences\. Then what was rejected|Write the rule these cases share in one or two sentences|The question to ask\.|What it is, where to see it, what to take from it)/.test(a.body);
const CLASHED = /^(<{7} |>{7} )/m;
export const scopeFits = (scope, media) => scope === 'universal' || Object.hasOwn(media, scope) || /^project:\S/.test(scope || '');

// Everything in a book that can send an agent the wrong way. grimlaw check prints each `say`; the app turns them into fixes.
export function problemsIn(atoms, config) {
  const out = [], seen = new Map(), ids = new Set(atoms.map((a) => a.id)), fonts = FONTS(config), media = config.media || {};
  const add = (type, a, say, more) => out.push({ type, a, say, ...more });
  for (const a of atoms) {
    if (seen.has(a.id)) add('twin', a, `duplicate id ${a.id}: ${a.path} and ${seen.get(a.id)}`, { other: seen.get(a.id) });
    seen.set(a.id, a.path);
    if (!KINDS.includes(a.kind)) add('label', a, `${a.id}: unknown kind ${a.kind}`, { field: 'kind' });
    if (CLASHED.test(a.body)) add('text', a, `${a.id}: a sync clash was never resolved (it has <<<<<<< lines). Keep the words you want and delete the marker lines.`, { clash: true });
    if (a.status === 'approved' && unwritten(a)) add('text', a, `${a.id}: approved, but it still has the placeholder text. Write it, or retire it.`);
    for (const f of ['title', 'status']) if (!a[f]) add('label', a, `${a.id}: missing ${f}`, { field: f });
    for (const [t, list] of Object.entries(a.links)) for (const id of list) if (!ids.has(id) && !id.includes(':')) add('link', a, `${a.id}: ${t} points at missing ${id}`, { link: t, to: id });
    if (a.kind === 'knowledge' && !(a.sources || []).length) add('source', a, `${a.id}: knowledge with no sources`);
    for (const id of a.links.contradicts || []) add('fight', a, `contradiction to resolve: ${a.id} ↔ ${id}`);
    if (a.kind !== 'law') continue;
    if (!FORCES.includes(a.force)) add('label', a, `${a.id}: force must be one of ${FORCES.join('|')}`, { field: 'strength' });
    if (!scopeFits(a.scope, media)) add('label', a, `${a.id}: scope must be universal, project:<Name>, or a medium from grimlaw.json (${Object.keys(media).join(', ') || 'none defined'})`, { field: 'scope' });
    if (!BASES.includes(a.basis)) add('label', a, `${a.id}: basis must be one of ${BASES.join('|')}`, { field: 'basis' });
    if (a.scope !== 'universal' || a.keywords.includes('example-values')) continue;
    const rule = a.body.replace(/\([^()]*\)/g, ''), colours = [...new Set(rule.match(/#[0-9a-fA-F]{6}\b/g) || [])], type = [...new Set(rule.match(fonts) || [])];
    if (colours.length || type.length) add('leak', a, `possible project fact in universal law ${a.id}: ${[...colours, ...type].join(', ')}. Move it to a project-scoped spec, or add the keyword example-values if it is only an example.`, { colours, fonts: type });
  }
  return out;
}

const words = (id) => new Set(id.split(/[.-]/));
export function closest(id, atoms) {
  const want = words(id), kind = id.startsWith('case.') ? 'case' : id.startsWith('lens.') ? 'lens' : 'law';
  let best = null, top = .5;
  for (const a of atoms) {
    if (a.kind !== kind || a.status === 'retired') continue;
    const has = words(a.id), same = [...want].filter((w) => has.has(w)).length, near = same / (want.size + has.size - same);
    if (near >= top) { best = a; top = near; }
  }
  return best;
}
