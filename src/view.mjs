// A single self-contained HTML page for browsing a book. No network, no build step.
export function renderView(book, atoms) {
  const data = atoms.map((a) => ({
    id: a.id, kind: a.kind, title: a.title, domain: a.domain || '', status: a.status, since: a.since || '',
    force: a.force || '', scope: a.scope || '', basis: a.basis || '', projects: a.projects, strength: a.strength || 0,
    body: a.body, links: Object.fromEntries(Object.entries(a.links).filter(([, v]) => v.length)),
  }));
  const meta = { name: book.config.name || book.name, owner: book.config.owner || '', description: book.config.description || '', domains: book.config.domains || [] };
  const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.owner ? `${meta.owner}'s book` : meta.name)} · larp</title>
<style>
:root{--paper:#fff;--ink:#121417;--soft:#5d636b;--faint:#8b9098;--rule:#e7e8ea;--wash:#f5f6f7;--accent:#0f766e;--never:#b42318;--always:#121417;--font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--paper:#0f1113;--ink:#eceef0;--soft:#a3a8ae;--faint:#757b82;--rule:#24272b;--wash:#171a1d;--accent:#2dd4bf;--never:#f97066;--always:#eceef0;color-scheme:dark}}
*{box-sizing:border-box}
html{overscroll-behavior:none}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 var(--font);-webkit-font-smoothing:antialiased}
.wrap{max-width:760px;margin:0 auto;padding:0 24px}
header.top{padding:72px 0 28px}
.eyebrow{font:500 13px/1 var(--mono);color:var(--faint);letter-spacing:.02em}
.big{font-size:clamp(64px,12vw,112px);font-weight:300;letter-spacing:-.05em;line-height:.9;margin:20px 0 14px;font-variant-numeric:tabular-nums}
.lede{color:var(--soft);font-size:18px;max-width:52ch;margin:0}
.bar{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--paper) 88%,transparent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--rule);padding:14px 0 12px}
.search{width:100%;font:inherit;font-size:17px;color:var(--ink);background:var(--wash);border:1px solid transparent;border-radius:12px;padding:12px 14px;outline:none}
.search:focus{border-color:var(--accent)}
.rows{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:12px;align-items:center}
.seg{display:flex;flex-wrap:wrap;gap:4px}
.seg button,.chip{font:500 13px/1 var(--font);color:var(--soft);background:none;border:1px solid var(--rule);border-radius:999px;padding:7px 11px;cursor:pointer;white-space:nowrap}
.seg button[aria-pressed=true]{color:var(--paper);background:var(--ink);border-color:var(--ink)}
select{font:500 13px/1 var(--font);color:var(--soft);background:var(--paper);border:1px solid var(--rule);border-radius:999px;padding:7px 10px;cursor:pointer}
.count{margin-left:auto;font:13px/1 var(--mono);color:var(--faint)}
main{padding:8px 0 120px}
h2.domain{font:600 13px/1 var(--mono);color:var(--faint);text-transform:uppercase;letter-spacing:.06em;margin:40px 0 4px}
a.item{display:grid;grid-template-columns:1fr auto;gap:2px 16px;padding:16px 0;border-top:1px solid var(--rule);color:inherit;text-decoration:none}
a.item:hover .t{color:var(--accent)}
.t{font-weight:600;font-size:17px;line-height:1.35}
.s{grid-column:1/-1;color:var(--soft);font-size:15px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.badge{font:600 11px/1 var(--mono);letter-spacing:.04em;color:var(--faint);white-space:nowrap;align-self:start;margin-top:4px}
.badge.never{color:var(--never)}.badge.always{color:var(--always)}
.empty{color:var(--soft);padding:48px 0}
article{padding:40px 0 120px}
.back{font:500 14px/1 var(--font);color:var(--soft);text-decoration:none;cursor:pointer}
.back:hover{color:var(--ink)}
article h1{font-size:clamp(30px,5vw,44px);font-weight:600;letter-spacing:-.02em;line-height:1.1;margin:24px 0 14px}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:28px}
.tag{font:500 12px/1 var(--mono);color:var(--soft);background:var(--wash);border-radius:6px;padding:6px 8px}
.tag.never{color:var(--never)}
.body{font-size:17px;line-height:1.65}
.body h3{font-size:13px;font-family:var(--mono);text-transform:uppercase;letter-spacing:.06em;color:var(--faint);margin:32px 0 8px}
.body blockquote{margin:12px 0;padding:0 0 0 16px;border-left:2px solid var(--accent);font-size:19px;color:var(--ink)}
.body code{font:14px var(--mono);background:var(--wash);border-radius:4px;padding:1px 5px}
.body a{color:var(--accent)}
section.links{margin-top:44px}
.links h3{font:600 13px/1 var(--mono);color:var(--faint);text-transform:uppercase;letter-spacing:.06em;margin:28px 0 4px}
.quote{font-size:15px;color:var(--soft);margin-top:4px}
footer{color:var(--faint);font:13px/1.6 var(--mono);padding:0 0 48px}
@media (max-width:560px){header.top{padding-top:48px}.count{margin-left:0;width:100%}}
@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style>
</head>
<body>
<div class="wrap" id="app"></div>
<script>
const BOOK = ${json(meta)};
const ATOMS = ${json(data)};
const byId = new Map(ATOMS.map((a) => [a.id, a]));
const FORCES = ['never', 'always', 'default', 'maybe', 'spec'];
const KINDS = [['law', 'Laws'], ['lens', 'Lenses'], ['case', 'Cases'], ['knowledge', 'Knowledge'], ['reference', 'References']];
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inline = (s) => esc(s).replace(/\`([^\`]+)\`/g, '<code>$1</code>').replace(/\\*\\*([^*]+)\\*\\*/g, '<b>$1</b>').replace(/\\*([^*]+)\\*/g, '<i>$1</i>').replace(/\\[([^\\]]+)\\]\\((https?:[^)]+)\\)/g, '<a href="$2">$1</a>').replace(/(^|[\\s(])((?:case|lens|know|ref)\\.[\\w.-]+|[a-z-]+\\.[a-z0-9-]{6,})/g, (m, pre, id) => byId.has(id) ? pre + '<a href="#/' + id + '">' + id + '</a>' : m);
function md(src) {
  return src.split(/\\n{2,}/).map((block) => {
    if (/^## /.test(block)) return '<h3>' + inline(block.slice(3)) + '</h3>';
    if (/^> /.test(block)) return '<blockquote>' + block.split('\\n').map((l) => inline(l.replace(/^> ?/, ''))).filter(Boolean).join('<br>') + '</blockquote>';
    if (/^- /.test(block)) return '<ul>' + block.split('\\n').map((l) => '<li>' + inline(l.replace(/^- /, '')) + '</li>').join('') + '</ul>';
    return '<p>' + inline(block).replace(/\\n/g, ' ') + '</p>';
  }).join('');
}
const first = (s) => (s.replace(/\\s+/g, ' ').replace(/^## \\w+ /, '').match(/^.{20,240}?[.!?](\\s|$)/) || [s.slice(0, 200)])[0];
const badge = (a) => a.kind !== 'law' ? (a.status !== 'approved' ? a.status.toUpperCase() : '') : [a.force.toUpperCase(), a.scope && a.scope !== 'universal' ? a.scope.replace('project:', '') : '', a.basis === 'consensus' ? 'INDUSTRY' : ''].filter(Boolean).join(' · ');
const state = Object.assign({ q: '', kind: 'law', force: '', scope: '' }, JSON.parse(sessionStorage.getItem('larp') || '{}'));
const save = () => { try { sessionStorage.setItem('larp', JSON.stringify(state)); } catch {} };
const words = (s) => s.toLowerCase().split(/\\s+/).filter(Boolean);
function matches(a) {
  if (a.kind !== state.kind) return false;
  if (state.force && a.force !== state.force) return false;
  if (state.scope && (a.scope || 'universal') !== state.scope) return false;
  const hay = (a.title + ' ' + a.body + ' ' + a.id + ' ' + a.projects.join(' ')).toLowerCase();
  return words(state.q).every((w) => hay.includes(w));
}
function list() {
  const laws = ATOMS.filter((a) => a.kind === 'law' && a.status === 'approved');
  const cases = ATOMS.filter((a) => a.kind === 'case').length, lenses = ATOMS.filter((a) => a.kind === 'lens').length;
  const scopes = [...new Set(ATOMS.filter((a) => a.kind === 'law').map((a) => a.scope || 'universal'))].sort((a, b) => (a === 'universal' ? -1 : b === 'universal' ? 1 : a.localeCompare(b)));
  const hits = ATOMS.filter(matches);
  const order = BOOK.domains;
  const groups = new Map();
  for (const a of hits.sort((x, y) => (FORCES.indexOf(x.force) - FORCES.indexOf(y.force)) || (y.strength - x.strength) || x.title.localeCompare(y.title))) {
    const g = a.kind === 'law' || a.kind === 'knowledge' ? a.domain || 'general' : '';
    (groups.get(g) || groups.set(g, []).get(g)).push(a);
  }
  const keys = [...groups.keys()].sort((x, y) => ((order.indexOf(x) + 1) || 999) - ((order.indexOf(y) + 1) || 999) || x.localeCompare(y));
  app.innerHTML = '<header class="top"><div class="eyebrow">' + esc(BOOK.owner ? BOOK.owner + '’s book' : BOOK.name) + ' · larp</div><div class="big">' + laws.length + '</div><p class="lede">laws, drawn from ' + cases + ' moments and checked with ' + lenses + ' questions' + (BOOK.description ? '. ' + esc(BOOK.description) : '.') + '</p></header>'
    + '<div class="bar"><input class="search" type="search" placeholder="Search the book" value="' + esc(state.q) + '" aria-label="Search">'
    + '<div class="rows"><div class="seg" role="group" aria-label="Kind">' + KINDS.map(([k, l]) => '<button data-kind="' + k + '" aria-pressed="' + (state.kind === k) + '">' + l + '</button>').join('') + '</div>'
    + (state.kind === 'law' ? '<div class="seg" role="group" aria-label="Strength"><button data-force="" aria-pressed="' + !state.force + '">Any</button>' + FORCES.map((f) => '<button data-force="' + f + '" aria-pressed="' + (state.force === f) + '">' + f[0].toUpperCase() + f.slice(1) + '</button>').join('') + '</div><select aria-label="Scope"><option value="">Everywhere</option>' + scopes.map((s) => '<option value="' + esc(s) + '"' + (state.scope === s ? ' selected' : '') + '>' + esc(s.replace('project:', '')) + '</option>').join('') + '</select>' : '')
    + '<span class="count">' + hits.length + ' shown</span></div></div>'
    + '<main>' + (hits.length ? keys.map((g) => (g ? '<h2 class="domain">' + esc(g) + '</h2>' : '') + groups.get(g).map((a) => '<a class="item" href="#/' + esc(a.id) + '"><span class="t">' + esc(a.title) + '</span><span class="badge ' + esc(a.force) + '">' + esc(badge(a)) + '</span><span class="s">' + esc(first(a.body)) + '</span></a>').join('')).join('') : '<p class="empty">Nothing matches. Try fewer words.</p>') + '</main>'
    + '<footer>Generated by larp. Edit the atoms, then run larp index.</footer>';
  const input = app.querySelector('.search');
  input.addEventListener('input', () => { state.q = input.value; save(); const pos = input.selectionStart; list(); const i = app.querySelector('.search'); i.focus(); i.setSelectionRange(pos, pos); });
  app.querySelectorAll('[data-kind]').forEach((b) => b.onclick = () => { state.kind = b.dataset.kind; state.force = ''; state.scope = ''; save(); list(); });
  app.querySelectorAll('[data-force]').forEach((b) => b.onclick = () => { state.force = b.dataset.force; save(); list(); });
  const sel = app.querySelector('select'); if (sel) sel.onchange = () => { state.scope = sel.value; save(); list(); };
}
const LINK_NAMES = { derived_from: 'Comes from', example_of: 'Shows the law', related: 'Related', supersedes: 'Replaces', superseded_by: 'Replaced by', amends: 'Changes part of', exception_to: 'Exception to', contradicts: 'Pulls against' };
function show(id) {
  const a = byId.get(id);
  if (!a) { location.hash = ''; return; }
  const incoming = ATOMS.filter((o) => o.links.amends && o.links.amends.includes(id)).map((o) => o.id);
  const links = Object.entries(a.links).concat(incoming.length ? [['changed_by', incoming]] : []);
  const tags = [a.kind, a.force && a.force, a.scope && a.scope !== 'universal' && a.scope, a.basis === 'consensus' && 'industry practice', a.status !== 'approved' && a.status, a.since && 'since ' + a.since, a.strength && a.strength + (a.strength === 1 ? ' case' : ' cases')].filter(Boolean);
  app.innerHTML = '<article><a class="back" href="#">← All ' + esc((KINDS.find(([k]) => k === a.kind) || [, 'items'])[1].toLowerCase()) + '</a><h1>' + esc(a.title) + '</h1><div class="tags">' + tags.map((t) => '<span class="tag ' + esc(t) + '">' + esc(t) + '</span>').join('') + '</div><div class="body">' + md(a.body) + '</div>'
    + (links.length ? '<section class="links">' + links.map(([type, ids]) => '<h3>' + esc(type === 'changed_by' ? 'Partly changed by' : LINK_NAMES[type] || type) + '</h3>' + ids.map((i) => { const o = byId.get(i); const q = o && o.kind === 'case' ? (o.body.match(/^> (.+)$/m) || [])[1] : ''; return '<a class="item" href="#/' + esc(i) + '"><span class="t">' + esc(o ? o.title : i) + '</span><span class="badge ' + esc(o && o.force || '') + '">' + esc(o ? badge(o) : 'other book') + '</span>' + (q ? '<span class="s quote">“' + esc(q) + '”</span>' : '') + '</a>'; }).join('')).join('') + '</section>' : '')
    + '</article>';
  window.scrollTo(0, 0);
}
function route() { const id = decodeURIComponent(location.hash.replace(/^#\\/?/, '')); if (id) show(id); else list(); }
addEventListener('hashchange', route);
route();
</script>
</body>
</html>
`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
