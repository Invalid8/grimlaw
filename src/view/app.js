const DATA = JSON.parse(document.getElementById('grimlaw-data').textContent);
const SERVER = JSON.parse(document.getElementById('grimlaw-server').textContent) || {};
const ICONS = DATA.icons;
const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };

let ATOMS = [], BY_ID = new Map(), CASES = new Map(), CITED = new Map(), AMENDED = new Map();
const cache = new Map();
function load(list) {
  ATOMS = freeze(list);
  BY_ID = new Map(ATOMS.map((a) => [a.id, a]));
  CASES = new Map(); CITED = new Map(); AMENDED = new Map();
  const push = (map, key, v) => { const l = map.get(key); if (!l) map.set(key, [v]); else if (!l.includes(v)) l.push(v); };
  for (const a of ATOMS) {
    if (a.kind === 'law') for (const id of a.links.derived_from || []) if (BY_ID.get(id)?.kind === 'case') push(CASES, a.id, BY_ID.get(id));
    if (a.kind === 'law') for (const id of Object.values(a.links).flat()) if (id !== a.id) push(CITED, id, a);
    for (const id of a.links.amends || []) push(AMENDED, id, a.id);
  }
  for (const a of ATOMS) if (a.kind === 'case') for (const id of a.links.example_of || []) push(CASES, id, a);
  cache.clear();
}
load(DATA.atoms);
let ALSO = freeze(SERVER.also || []);
const FORCES = ['never', 'always', 'default', 'maybe', 'spec'];
const KINDS = [['law', 'Laws'], ['case', 'Cases'], ['lens', 'Lenses'], ['knowledge', 'Knowledge'], ['reference', 'Refs']];
const KIND_TITLE = { law: 'Laws', case: 'Cases', lens: 'Lenses', knowledge: 'Knowledge', reference: 'References' };
const NOUN = { law: ['law', 'laws'], case: ['case', 'cases'], lens: ['question', 'questions'], knowledge: ['note', 'notes'], reference: ['reference', 'references'] };
const KIND_ICON = { law: 'scale', case: 'message-square-quote', lens: 'scan-eye', knowledge: 'lightbulb', reference: 'book-open-text' };
const DOMAIN_ICON = { process: 'route', visual: 'palette', layout: 'layout-grid', motion: 'wind', interaction: 'pointer', words: 'type', typography: 'type', states: 'loader-circle', screens: 'monitor-smartphone', video: 'clapperboard', brand: 'stamp', 'data-viz': 'chart-column', 'kiosk-voice': 'mic', voice: 'mic', web: 'globe', portfolio: 'user-round', product: 'app-window', products: 'app-window', skill: 'sparkles', skills: 'sparkles' };
const BASIS = { taste: 'your taste', consensus: 'industry', both: 'taste + industry' };
const LINK_NAMES = { derived_from: 'Comes from', related: 'Related', supersedes: 'Replaces', superseded_by: 'Replaced by', amends: 'Changes part of', amended_by: 'Partly changed by', exception_to: 'Exception to', contradicts: 'Pulls against' };
const SLUG = { law: 'laws', case: 'cases', lens: 'lenses', knowledge: 'knowledge', reference: 'refs' };
const KIND_OF = Object.fromEntries(Object.entries(SLUG).map(([k, v]) => [v, k]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : '';
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, t.lastIndexOf(' ', n) > n * .6 ? t.lastIndexOf(' ', n) : n).replace(/[\s,;:.]+$/, '') + '…' : t; };
const run = (qs) => qs.join('\u201D \u00B7 \u201C');
const plural = (n, [one, many]) => `${n} ${n === 1 ? one : many}`;
const date = (s, year = true) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${+m[3]} ${MONTHS[m[2] - 1]}${year ? ' ' + m[1] : ''}` : ''; };
const firstSentence = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return (t.match(/^.{12,220}?[.!?](\s|$)/) || [t.slice(0, 160)])[0].trim(); };
const scopeLabel = (s) => !s || s === 'universal' ? 'universal' : s.replace(/^project:/, '');
const domainLabel = (d) => cap(d || 'general');
const svg = (name, size, cls = '') => `<svg class="i${cls ? ' ' + cls : ''}" width="${size}" height="${size}" viewBox="0 0 24 24">${ICONS[name] || ICONS.hash}</svg>`;
const onScreen = (sel) => [...document.querySelectorAll(sel)].find((el) => el.checkVisibility());
function paint(el, html, on) {
  el._x_ignoreMutationObserver = true;
  if (el.grimlawHtml !== html) {
    const { key, v } = el.contains(document.activeElement) ? document.activeElement.dataset : {};
    el.innerHTML = html;
    el.grimlawHtml = html;
    if (key) [...el.querySelectorAll('[data-key]')].find((x) => x.dataset.key === key && x.dataset.v === v)?.focus({ preventScroll: true });
  }
  if (on === undefined) return;
  el.querySelector('.on')?.classList.remove('on');
  if (on) el.querySelector(`[data-id="${CSS.escape(on)}"]`)?.classList.add('on');
}
const section = (head, body, cls = '') => `<div class="section${cls}"><span class="mono">${esc(head)}</span>${body}</div>`;
const prose = (size, html) => `<div class="prose ${size}">${html}</div>`;
const tags = (list) => `<div class="tags">${list.map((t) => `<span class="tag mono${t.cls ? ' ' + t.cls : ''}">${esc(t.t)}</span>`).join('')}</div>`;
const head = (eyebrow, title, size, extra = '') => `<div class="head g12"><span class="crumbs mono">${esc(eyebrow)}</span><h1 class="${size}">${esc(title)}</h1>${extra}</div>`;
const host = (u) => { try { const x = new URL(u); return (x.host + x.pathname).replace(/\/$/, '').replace(/^www\./, ''); } catch { return u; } };

const byRef = (atoms) => { const map = new Map(); for (const a of atoms) { map.set(a.ref, a); if (!map.has(a.id)) map.set(a.id, a); } return map; };
function sections(body) {
  const parts = String(body || '').replace(/<!--[\s\S]*?-->/g, '').split(/^## +(.+)$/m);
  const out = { intro: parts[0].trim(), list: [] };
  for (let i = 1; i < parts.length; i += 2) out.list.push({ head: parts[i].trim(), text: (parts[i + 1] || '').trim() });
  out.get = (...names) => out.list.find((s) => names.some((n) => s.head.toLowerCase().startsWith(n)))?.text || '';
  return out;
}
const quotesIn = (text) => String(text || '').split('\n').filter((l) => /^>\s*\S/.test(l)).map((l) => l.replace(/^>\s*/, '').replace(/^["“]|["”]$/g, '').trim());
const spokenIn = (text) => [...String(text || '').matchAll(/["“]([^"”]{2,160})["”]/g)].map((m) => m[1].trim());

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])((?:case|lens|know|ref)\.[\w.-]*\w|[a-z-]+\.[a-z0-9-]{6,})/g, (m, pre, id) => byIdTitle(id) ? `${pre}<a href="${hrefOf(id)}">${esc(byIdTitle(id))}</a>` : m);
}
let byIdTitle = () => '';
let hrefOf = (id) => '#/' + id;
function md(src) {
  return String(src || '').trim().split(/\n{2,}/).filter(Boolean).map((block) => {
    if (/^- /.test(block)) return '<ul>' + block.split('\n').map((l) => '<li>' + inline(l.replace(/^- /, '')) + '</li>').join('') + '</ul>';
    if (/^> /.test(block)) return '<p>' + block.split('\n').map((l) => inline(l.replace(/^> ?/, ''))).filter(Boolean).join('<br>') + '</p>';
    return '<p>' + inline(block).replace(/\n/g, ' ') + '</p>';
  }).join('');
}

const PICKS = {
  book: { icon: 'book-marked', one: 'book', title: 'Open a book', hint: 'Type a folder, like ~/Projects/', none: 'No books found yet. Type the folder one is in.' },
  rules: { icon: 'file-text', one: 'rules', title: 'Import a rules file', hint: 'Type a file, like ~/.claude/CLAUDE.md', none: 'No rules files found yet. Type the path to one.' },
  skill: { icon: 'sparkles', one: 'skill', title: 'Absorb a skill', hint: 'Type a skill’s folder', none: 'No skills found yet. Type the folder one is in.' },
};
const STARTS = { import: ['rules', 'Import a rules file', 'file-input'], absorb: ['skill', 'Absorb a skill', 'sparkles'] };
const NEW_LAW = freeze({ id: '', kind: 'law', title: '', body: '', domain: '', status: 'new law', force: 'default', scope: 'universal', basis: 'taste', links: { derived_from: [] } });
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim().split(/\s+/).join('-');
const ROLE_ICON = { personal: 'book-marked', team: 'users-round', pack: 'package' };
const ROLE_ORDER = Object.keys(ROLE_ICON);
const LAYERS = ['laws', 'cases', 'links', 'lenses'];
const PANES = { filters: [200, 380], list: [300, 760] };
const MODES = [['library', 'library-big', 'Library', 'Read and filter your laws, cases and lenses', 'L'], ['graph', 'orbit', 'Graph', 'See how your laws connect across domains', 'G'], ['brief', 'scroll-text', 'Brief', 'Preview what an agent reads for a task', 'B']];
let graph;

document.addEventListener('alpine:init', () => {
  Alpine.directive('icon', (el, { expression }, { evaluateLater, effect }) => {
    const get = evaluateLater(expression);
    effect(() => get((name) => { el.innerHTML = ICONS[name] || ICONS.hash; }));
  });

  Alpine.data('grimlaw', () => ({
    book: { ...DATA.book, ...(SERVER.books?.find((b) => b.id === SERVER.here) || {}), name: DATA.book.name },
    shelf: SERVER.books || [],
    here: SERVER.here || '',
    local: !!SERVER.books,
    bk: { from: '', adding: false, more: '', drag: '' },
    first: !!SERVER.first,
    agents: (SERVER.agents || []).join(', ').replace(/, ([^,]*)$/, ' and $1'),
    up: { open: false, b: null, news: null, busy: false },
    muted: SERVER.muted || [],
    nb: { open: false, then: '', owner: '', folder: '', teach: true, busy: false },
    st: { path: '', plan: null, html: '' },
    pk: { open: false, for: 'book', q: '', rows: [], i: 0 },
    ver: 0,
    kinds: KINDS,
    forces: FORCES,
    mode: 'library',
    home: 'library',
    modes: MODES,
    picks: PICKS,
    b: { draft: '', task: '', copied: false, recent: [] },
    reviewReady: false,
    g: { sel: '', hide: [], zoom: 100, tip: false, over: null, card: { x: 0, y: 0 } },
    kind: 'law',
    sel: '',
    f: { law: { force: '', domain: '' }, case: { verdict: '', project: '' }, lens: { runs: '' }, knowledge: { domain: '', confidence: '' }, reference: { domain: '' } },
    search: { open: false, q: '', i: 0 },
    owner: !!SERVER.owner,
    note: '', noteErr: false,
    busy: false,
    rv: { kind: '', id: '', decided: [] },
    phoneOpen: false,
    cameFromHere: false,
    ed: null,
    edId: '',
    edLink: '',
    projectDraft: null,

    init() {
      byIdTitle = (id) => this.get(id)?.title || '';
      hrefOf = (id) => this.href(id);
      for (const k in PANES) this.sizePane(k, +localStorage.getItem('grimlaw-pane-' + k), false);
      history.scrollRestoration = 'manual';
      this.b.recent = JSON.parse(localStorage.getItem('grimlaw-tasks') || '[]');
      this.$watch('mode', (m) => { if (MODES.some(([x]) => x === m)) this.home = m; });
      this.route();
      if (location.hash !== this.url) history.replaceState({ grimlaw: true }, '', this.url);
      addEventListener('popstate', () => { this.route(); this.restoreScroll(history.state?.scroll); });
      this.$watch('nb.open', (open) => { const d = this.$refs.newbook; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); });
      this.$watch('up.open', (open) => { const d = this.$refs.news; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); });
      this.$watch('sel', () => { this.note = ''; });
      let idle;
      addEventListener('scroll', () => { clearTimeout(idle); idle = setTimeout(() => history.replaceState({ ...history.state, grimlaw: true, scroll: this.scrolls() }, ''), 150); }, { capture: true, passive: true });
      this.restoreScroll(history.state?.scroll);
      const whenIdle = window.requestIdleCallback || setTimeout;
      whenIdle(() => { this.reviewReady = true; });
      Alpine.effect(() => { document.title = this.pageTitle; });
      this.$watch('search.open', (open) => { const d = this.$refs.palette; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); });
      this.$watch('pk.open', (open) => { const d = this.$refs.picker; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); });
    },

    get atoms() { void this.ver; return ATOMS; },
    get(id) { void this.ver; return BY_ID.get(id); },
    memo(key, fn) { const k = this.ver + '|' + key; if (!cache.has(k)) cache.set(k, freeze(fn())); return cache.get(k); },
    replace(changes) { load(ATOMS.map((a) => changes[a.id] ? { ...a, ...changes[a.id](a) } : a)); this.ver++; },
    domainIcon: (d) => DOMAIN_ICON[d] || 'hash',
    paint,
    kindOption(k) { return `${svg(KIND_ICON[k], 15)}<span class="label">${KIND_TITLE[k]}</span> <span class="pip"></span><span class="n">${this.count(k)}</span>`; },
    date, cap, scopeLabel, run,

    live(a) {
      if (a.kind === 'law') return a.status === 'approved' && !(a.links.superseded_by || []).length;
      if (a.kind === 'case') return a.status !== 'retired';
      return a.status === 'approved';
    },
    count(kind) { return this.memo('count:' + kind, () => this.atoms.filter((a) => a.kind === kind && this.live(a)).length); },
    get pool() { const kind = this.kind; return this.memo('pool:' + kind, () => this.atoms.filter((a) => a.kind === kind && this.live(a))); },
    get bookEmpty() { return this.memo('empty', () => !this.atoms.some((a) => a.kind === 'law')); },

    value(a, key) {
      if (key === 'verdict') return (a.keywords || []).find((k) => k === 'reject' || k === 'praise') || '';
      if (key === 'project') return a.projects || [];
      if (key === 'runs') return (a.keywords || []).includes('always') ? 'always' : 'fits';
      return a[key] || '';
    },
    matches(a, key, v) { const x = this.value(a, key); return Array.isArray(x) ? x.includes(v) : x === v; },

    get groups() { return this.memo('groups:' + this.kind, () => this.groupsOf(this.kind)); },
    groupsOf(kind) {
      const pool = this.pool;
      const n = (key, v) => pool.filter((a) => this.matches(a, key, v)).length;
      const dot = (key, list) => list.map(([v, label, cls]) => ({ v, label, dot: cls, n: n(key, v) }));
      const byDomain = () => {
        const seen = [...new Set(pool.map((a) => a.domain).filter(Boolean))];
        const order = this.book.domains;
        seen.sort((x, y) => ((order.indexOf(x) + 1) || 999) - ((order.indexOf(y) + 1) || 999) || x.localeCompare(y));
        return seen.map((d) => ({ v: d, label: domainLabel(d), icon: this.domainIcon(d), n: n('domain', d) }));
      };
      if (kind === 'law') return [
        { key: 'force', title: 'Strength', one: 'strength', rows: dot('force', FORCES.map((x) => [x, cap(x), 'c-' + x])) },
        { key: 'domain', title: 'Domains', one: 'domain', rows: byDomain() },
      ];
      if (kind === 'case') {
        const projects = [...new Set(pool.flatMap((a) => a.projects || []))].map((p) => ({ v: p, label: p, icon: 'folder', n: n('project', p) })).sort((x, y) => y.n - x.n || x.label.localeCompare(y.label));
        return [
          { key: 'verdict', title: 'Verdict', one: 'verdict', rows: dot('verdict', [['reject', 'Rejected', 'c-never'], ['praise', 'Praised', 'c-always']]) },
          ...(projects.length ? [{ key: 'project', title: 'Projects', one: 'project', rows: projects }] : []),
        ];
      }
      if (kind === 'lens') return [{ key: 'runs', title: 'Runs', one: 'time', rows: dot('runs', [['always', 'On every task', 'c-always'], ['fits', 'When it fits', 'c-default']]) }];
      if (kind === 'knowledge') return [
        { key: 'domain', title: 'Shelves', one: 'shelf', rows: byDomain() },
        { key: 'confidence', title: 'Confidence', one: 'confidence', rows: dot('confidence', [['high', 'High', 'c-always'], ['medium', 'Medium', 'c-default'], ['low', 'Low', 'c-maybe']]) },
      ];
      const kinds = byDomain();
      return kinds.length ? [{ key: 'domain', title: 'Kind', one: 'kind', rows: kinds }] : [];
    },
    toggle(key, v) { const f = this.f[this.kind]; f[key] = f[key] === v ? '' : v; this.go(false); },
    isOn(key, v) { return this.f[this.kind][key] === v; },
    clearFilters(write = true) { for (const k of Object.keys(this.f[this.kind])) this.f[this.kind][k] = ''; if (write) this.go(false); },

    get filterKey() { return this.kind + '?' + Object.values(this.f[this.kind]).join('&'); },
    get shown() { return this.memo('shown:' + this.filterKey, () => this.shownOf(this.kind, { ...this.f[this.kind] })); },
    shownOf(kind, f) {
      const list = this.pool.filter((a) => Object.entries(f).every(([k, v]) => !v || this.matches(a, k, v)));
      if (kind === 'law') return list.sort((x, y) => (FORCES.indexOf(x.force) - FORCES.indexOf(y.force)) || (y.strength - x.strength) || x.title.localeCompare(y.title));
      if (kind === 'case') return list.sort((x, y) => (y.since || '').localeCompare(x.since || '') || x.title.localeCompare(y.title));
      return list.sort((x, y) => x.title.localeCompare(y.title));
    },
    get current() { const sel = this.sel; return this.memo(`current:${this.filterKey}:${sel}`, () => { const s = this.shown; return s.find((a) => a.id === sel) || s[0] || null; }); },
    get currentId() { return this.current?.id || ''; },
    get listTitle() { return this.memo('title:' + this.filterKey, () => this.titleOf({ ...this.f[this.kind] })); },
    titleOf(f) {
      const named = f.domain ? domainLabel(f.domain) : f.project || '';
      const other = Object.entries(f).find(([k, v]) => v && k !== 'domain' && k !== 'project');
      const label = other && this.groups.find((g) => g.key === other[0])?.rows.find((r) => r.v === other[1])?.label;
      return named || label || KIND_TITLE[this.kind];
    },
    get listCount() { return this.memo('listCount:' + this.filterKey, () => this.listTitle === KIND_TITLE[this.kind] && this.kind !== 'lens' ? String(this.shown.length) : plural(this.shown.length, NOUN[this.kind])); },

    casesOf(law) { void this.ver; return CASES.get(law.id) || []; },
    citedBy(id) { void this.ver; return CITED.get(id) || []; },
    sec(a) { return this.memo('sec:' + (a.ref || a.id), () => sections(a.body)); },
    quotes(c) { return this.memo('quotes:' + (c.ref || c.id), () => { const q = quotesIn(this.sec(c).get('verdict', 'said')); return q.length ? q : spokenIn(c.body).slice(0, 2); }); },
    screenOf(c) { const t = clip(this.sec(c).get('shown'), 140).replace(/\.$/, ''); return t ? t.replace(/:\s+(\w)/, (_, x) => '. ' + x.toUpperCase()) + (t.endsWith('…') ? '' : '.') : ''; },
    lawTaught(c) { return (c.links.example_of || []).map((id) => this.get(id)).filter(Boolean); },

    get rowsHtml() { return this.memo('rows:' + this.filterKey, () => this.shown.map((a) => this.rowHtml(a)).join('')); },
    rowHtml(a) {
      return this.memo('row:' + a.id, () => {
        const chev = svg('chevron-right', 16, 'chev phone-only');
        if (a.kind === 'law') return `<button class="row" data-id="${esc(a.id)}"><span class="txt"><span class="t">${esc(a.title)}</span><span class="meta mono"><span class="c-${esc(a.force)}">${esc(a.force)}</span><span>${esc(this.lawMeta(a))}</span></span></span><span class="pip"></span>${chev}</button>`;
        const q = a.kind === 'case' ? this.quotes(a)[0] : '';
        const line = this.itemLine(a);
        return `<button class="item" data-id="${esc(a.id)}"><span class="txt"><span class="item-top"><span class="t">${esc(a.title)}</span><span class="pip"></span></span>`
          + (q ? `<span class="line qline"><span class="q">${esc(clip(q, 90))}</span></span>` : '')
          + (line ? `<span class="line">${esc(line)}</span>` : '')
          + `<span class="meta mono">${esc(this.itemMeta(a))}</span></span>${chev}</button>`;
      });
    },
    get filtersHtml() {
      return this.memo('filters:' + this.filterKey, () => this.groups.map((g) => `<div class="group"><div class="group-head mono">${esc(g.title)}</div>` + g.rows.map((r) => {
        const on = this.isOn(g.key, r.v);
        return `<button class="frow${on ? ' on' : ''}" data-key="${esc(g.key)}" data-v="${esc(r.v)}" aria-pressed="${on}"><span class="slot${r.dot ? ' ' + r.dot : ''}">${r.dot ? '<span class="dot"></span>' : ''}${r.icon ? svg(r.icon, 14) : ''}</span><span class="label">${esc(r.label)}</span>${on ? '<span class="pip"></span>' : ''}<span class="n mono">${r.n}</span></button>`;
      }).join('') + '</div>').join(''));
    },
    get chipsHtml() {
      return this.memo('chips:' + this.filterKey, () => this.groups.map((g) => {
        const v = this.f[this.kind][g.key];
        const icon = g.key === 'domain' && v ? this.domainIcon(v) : 'sliders-horizontal';
        const label = g.rows.find((r) => r.v === v)?.label || 'Any ' + g.one;
        const options = [{ v: '', text: 'Any ' + g.one }, ...g.rows.map((r) => ({ v: r.v, text: `${r.label} (${r.n})` }))];
        return `<label class="fchip">${svg(icon, 14)}<span>${esc(label)}</span>${svg('chevron-down', 12)}<select data-key="${esc(g.key)}" aria-label="${esc(g.title)}">${options.map((o) => `<option value="${esc(o.v)}"${o.v === v ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select></label>`;
      }).join(''));
    },
    chipped(e) { const key = e.target.dataset.key; if (key) { this.f[this.kind][key] = e.target.value; this.go(false); } },
    filtered(e) { const b = e.target.closest('[data-key]'); if (b) this.toggle(b.dataset.key, b.dataset.v); },
    detailHtml(a) { return a ? this.memo('detail:' + a.id, () => this.detailOf(a)) : ''; },
    detailOf(a) {
      const link = (l) => `<a class="chip" href="${esc(this.href(l.id))}">${esc(l.title)}</a>`;
      if (a.kind === 'law') {
        const v = this.law(a);
        return `<div class="crumbs mono"><span class="desk-only">${esc(a.domain || 'general')}</span><span class="desk-only">/</span><span>${esc(a.id)}</span></div>`
          + `<div class="head"><h1 class="h-law">${esc(a.title)}</h1>${tags(v.tags)}</div>`
          + `<p class="rule measure">${v.rule}</p>`
          + (v.cases.length ? section('Taught by', v.cases.map((c) => `<a class="taught" href="${esc(this.href(c.id))}">${c.quotes.length ? `<span><span class="q">${esc(run(c.quotes))}</span></span>` : ''}<span class="ctx">${esc(c.ctx)}</span></a>`).join(''), ' measure') : '')
          + v.rest.map((x) => section(x.head, prose('p16', x.html), ' measure')).join('')
          + v.groups.map((g) => section(g.title, `<div class="links">${g.items.map((l) => `<a class="link-row" href="${esc(this.href(l.id))}"><span class="t">${esc(l.title)}</span><span class="mono">${esc(l.badge)}</span></a>`).join('')}</div>`, ' measure')).join('');
      }
      if (a.kind === 'case') {
        const v = this.caseView(a);
        return head(v.eyebrow, a.title, 'h-case')
          + (v.shown ? section('What was on screen', prose('p17', v.shown)) : '')
          + (v.said.length ? section('What you said', `<div class="said"><span class="q">${esc(run(v.said))}</span></div>`) : '')
          + (v.change ? section('What changed', prose('p16', v.change)) : '')
          + (v.lesson ? section('Lesson', prose('p16', v.lesson)) : '')
          + v.other.map((x) => section(x.head, prose('p16', x.html))).join('')
          + (v.laws.length ? section(v.laws.length > 1 ? 'The laws it taught' : 'The law it taught', v.laws.map((l) => `<a class="law-card" href="${esc(this.href(l.id))}">${svg('scale', 16)}<span class="t">${esc(l.title)}</span><span class="mono">${esc(l.force)}</span>${svg('arrow-up-right', 15)}</a>`).join('')) : '');
      }
      if (a.kind === 'lens') {
        const v = this.lensView(a);
        return head(v.eyebrow, a.title, 'h-38') + prose('p18', v.intro)
          + (v.check ? section('How to check', prose('p15', v.check)) : '')
          + (v.fails.length || v.failsText ? section('What failing sounds like', `<div class="fails">${v.fails.map((q) => `<span><span class="q">${esc(q)}</span></span>`).join('')}</div>` + (v.failsText ? prose('p15', v.failsText) : '')) : '')
          + (v.laws.length ? section('Laws it guards', `<div class="chips">${v.laws.map(link).join('')}</div>`) : '');
      }
      if (a.kind === 'knowledge') {
        const v = this.knowView(a);
        return head(v.eyebrow, a.title, 'h-38', tags(v.tags))
          + (v.short ? section('In short', prose('p17', v.short)) : '')
          + (v.forOwner ? section(v.forHead, prose('p15', v.forOwner)) : '')
          + (v.detail ? section('Detail', prose('p15', v.detail)) : '')
          + v.other.map((x) => section(x.head, prose('p15', x.html))).join('')
          + (v.sources.length ? section('Sources', `<div class="links">${v.sources.map((x) => `<a class="source"${x.url ? ` href="${esc(x.url)}"` : ''} target="_blank" rel="noopener">${svg('link-2', 14)}<span class="t">${esc(x.title)}</span><span class="mono">${esc(x.where)}</span></a>`).join('')}</div>`) : '');
      }
      const v = this.refView(a);
      return head(v.eyebrow, a.title, 'h-38', v.url ? `<a class="ref-link" href="${esc(v.url)}" target="_blank" rel="noopener"><span>${esc(v.where)}</span>${svg('arrow-up-right', 13)}</a>` : '')
        + (v.intro ? prose('p16', v.intro) : '')
        + v.parts.map((x) => section(x.head, prose('p16', x.html))).join('')
        + (v.cited.length ? section('Laws that cite it', `<div class="chips">${v.cited.map(link).join('')}</div>`) : '');
    },
    picked(e) { const b = e.target.closest('[data-id]'); if (b) this.pick(this.get(b.dataset.id)); },

    lawMeta(a) {
      const n = this.casesOf(a).length;
      const info = [a.scope && a.scope !== 'universal' ? scopeLabel(a.scope) : '', n ? plural(n, NOUN.case) : ''].filter(Boolean).join(' · ');
      return info || 'universal';
    },
    itemLine(a) {
      if (a.kind === 'knowledge') return this.memo('line:' + a.id, () => firstSentence(this.sec(a).get('in short') || this.sec(a).intro));
      if (a.kind === 'reference') return this.memo('line:' + a.id, () => firstSentence(this.sec(a).intro || this.sec(a).list[0]?.text));
      return '';
    },
    itemMeta(a) { return this.memo('meta:' + a.id, () => this.metaOf(a)); },
    metaOf(a) {
      if (a.kind === 'case') { const law = this.lawTaught(a)[0]; return [date(a.since, false), law ? 'taught ' + law.title : ''].filter(Boolean).join(' · '); }
      if (a.kind === 'lens') return `${this.value(a, 'runs') === 'always' ? 'Always' : 'When it fits'} · guards ${plural((a.links.derived_from || []).length, NOUN.law)}`;
      if (a.kind === 'knowledge') return [a.confidence ? a.confidence + ' confidence' : '', (a.sources || []).length ? plural(a.sources.length, ['source', 'sources']) : ''].filter(Boolean).join(' · ');
      const n = this.citedBy(a.id).length;
      return [a.domain || '', n ? `cited by ${plural(n, NOUN.law)}` : ''].filter(Boolean).join(' · ');
    },

    law(a) { return this.memo('law:' + a.id, () => this.lawView(a)); },
    lawView(a) {
      const s = this.sec(a);
      const cases = this.casesOf(a);
      const rule = cases.length ? s.intro.replace(/\s*\([^()]*["“][^()]*\)\.?\s*$/, '') : s.intro;
      const tags = [
        { t: a.force, cls: a.force === 'never' ? 'never' : a.force === 'spec' ? 'spec' : 'ink' },
        { t: scopeLabel(a.scope), cls: '' },
        a.basis ? { t: this.book.role && this.book.role !== 'personal' ? (BASIS[a.basis] || a.basis).replace('your ', 'their ') : BASIS[a.basis] || a.basis, cls: '' } : null,
        a.since ? { t: 'since ' + date(a.since), cls: 'faint' } : null,
        a.status !== 'approved' ? { t: a.status, cls: 'faint' } : null,
      ].filter(Boolean);
      const amendedBy = AMENDED.get(a.id) || [];
      const groups = Object.entries({ ...a.links, amended_by: amendedBy })
        .map(([type, ids]) => [type, type === 'derived_from' ? ids.filter((id) => this.get(id)?.kind !== 'case') : type === 'example_of' ? [] : ids])
        .filter(([, ids]) => ids.length)
        .map(([type, ids]) => ({ title: LINK_NAMES[type] || type, items: ids.map((id) => { const o = this.get(id); return { id, title: o ? o.title : id, badge: o ? (o.kind === 'law' ? o.force : o.kind) : 'other book' }; }) }));
      return {
        tags, rule: inline(rule.replace(/\n/g, ' ')),
        rest: s.list.map((x) => ({ head: x.head, html: md(x.text) })),
        cases: cases.map((c) => ({ id: c.id, quotes: this.quotes(c), ctx: this.screenOf(c) })),
        groups,
      };
    },
    caseView(a) { return this.memo('case:' + a.id, () => this.caseOf(a)); },
    caseOf(a) {
      const s = this.sec(a);
      const verdict = this.value(a, 'verdict');
      const lesson = s.get('lesson');
      return {
        eyebrow: ['case', date(a.since), (a.projects || [])[0], verdict === 'reject' ? 'rejected' : verdict === 'praise' ? 'praised' : ''].filter(Boolean).join(' · '),
        shown: md(s.get('shown')), said: this.quotes(a), change: md(s.get('change')),
        lesson: /^see [\w.-]+\.?$/i.test(lesson) ? '' : md(lesson),
        laws: this.lawTaught(a),
        other: s.list.filter((x) => !/^(shown|verdict|said|change|lesson)/i.test(x.head)).map((x) => ({ head: x.head, html: md(x.text) })),
      };
    },
    lensView(a) { return this.memo('lens:' + a.id, () => this.lensOf(a)); },
    lensOf(a) {
      const s = this.sec(a);
      const fails = s.get('what failing');
      const said = spokenIn(fails);
      return {
        eyebrow: 'lens · ' + (this.value(a, 'runs') === 'always' ? 'runs on every task' : 'when it fits'),
        intro: md(s.intro), check: md(s.get('how to check')),
        fails: said, failsText: said.length ? '' : md(fails),
        laws: (a.links.derived_from || []).map((id) => this.get(id)).filter(Boolean),
      };
    },
    knowView(a) { return this.memo('know:' + a.id, () => this.knowOf(a)); },
    knowOf(a) {
      const s = this.sec(a);
      const owner = (this.book.owner || '').toLowerCase();
      const known = (h) => /^(in short|detail|sources)/i.test(h) || /^for /i.test(h);
      return {
        eyebrow: ['knowledge', a.domain].filter(Boolean).join(' · '),
        tags: [a.confidence ? { t: a.confidence + ' confidence', cls: 'ink' } : null, { t: a.basis === 'both' ? 'research and your taste' : 'research, not your taste', cls: '' }, a.since ? { t: 'added ' + date(a.since), cls: 'faint' } : null].filter(Boolean),
        short: md(s.get('in short') || s.intro),
        forHead: 'For ' + (this.book.owner || 'the owner'),
        forOwner: md(s.get('for the owner', owner ? 'for ' + owner : 'for the owner')),
        detail: md(s.get('detail')),
        sources: (a.sources || []).map((src) => { const url = (String(src).match(/https?:\/\/\S+/) || [''])[0]; const title = String(src).replace(url, '').replace(/[\s—–-]+$/, '').trim() || host(url); return { title, url, where: url ? host(url).split('/')[0] : '' }; }),
        other: s.list.filter((x) => !known(x.head)).map((x) => ({ head: x.head, html: md(x.text) })),
      };
    },
    refView(a) { return this.memo('ref:' + a.id, () => this.refOf(a)); },
    refOf(a) {
      const s = this.sec(a);
      const url = (a.body.match(/https?:\/\/[^\s)>\]]+/) || [''])[0];
      return {
        eyebrow: ['reference', a.domain].filter(Boolean).join(' · '),
        url, where: url ? host(url) : '',
        intro: md(s.intro.replace(url, '').trim()),
        parts: s.list.map((x) => ({ head: x.head, html: md(x.text) })),
        cited: this.citedBy(a.id),
      };
    },

    href(id) {
      const a = this.get(id);
      if (!a) return '#/';
      return a.status === 'draft' ? `#/review/draft/${encodeURIComponent(id)}` : `#/${SLUG[a.kind]}/${encodeURIComponent(id)}`;
    },
    get url() {
      if (this.mode === 'edit' && !this.edId) return '#/write';
      if (this.mode === 'edit') return `#/edit/${encodeURIComponent(this.edId)}`;
      if (this.mode === 'graph') return this.graphHref(this.g.sel);
      if (['books', 'new', 'check'].includes(this.mode)) return '#/' + this.mode;
      if (STARTS[this.mode]) return `#/${this.mode}?` + new URLSearchParams({ file: this.st.path });
      if (this.mode === 'brief') return '#/brief' + (this.b.task ? '?' + new URLSearchParams({ task: this.b.task }) : '');
      if (this.mode === 'review') return '#/review' + (this.rv.kind && this.rv.id ? `/${this.rv.kind}/${encodeURIComponent(this.rv.id)}` : '');
      const q = new URLSearchParams(Object.entries(this.f[this.kind]).filter(([, v]) => v)).toString();
      return `#/${SLUG[this.kind]}${this.sel ? '/' + encodeURIComponent(this.sel) : ''}${q ? '?' + q : ''}`;
    },
    get pageTitle() {
      if (this.mode === 'new') return this.first ? 'grimlaw' : 'New book · grimlaw';
      if (this.mode === 'edit' && !this.edId) return 'Write a law · grimlaw';
      if (STARTS[this.mode]) return `${STARTS[this.mode][1]} · grimlaw`;
      if (this.mode === 'edit') return `Edit ${this.get(this.edId)?.title || ''} · grimlaw`;
      if (this.mode === 'review') { const it = this.rvItem; return `${it ? (it.a || it.f.mine).title + ' · ' : ''}Review · grimlaw`; }
      if (this.mode === 'books') return 'Books · grimlaw';
      if (this.mode === 'check') return 'Check · grimlaw';
      if (this.mode === 'brief') return `${this.b.task ? this.b.task + ' · ' : ''}Brief · ${this.book.title}`;
      if (this.mode === 'graph') return `${this.g.sel ? this.get(this.g.sel).title : 'Graph'} · ${this.book.title}`;
      return `${this.sel && this.current ? this.current.title : this.listTitle} · ${this.book.title}`;
    },
    scrolls() {
      const top = (sel) => onScreen(sel)?.scrollTop || 0;
      return { list: top('.list'), body: top('main.body'), queue: top('.queue'), detail: top('.detail, .focus'), brief: top('.brief'), page: top('.page') };
    },
    restoreScroll(saved = {}) {
      this.$nextTick(() => requestAnimationFrame(() => {
        for (const [key, sel] of [['list', '.list'], ['body', 'main.body'], ['queue', '.queue'], ['detail', '.detail, .focus'], ['brief', '.brief'], ['page', '.page']]) {
          const el = onScreen(sel);
          if (el) el.scrollTop = saved[key] || 0;
        }
      }));
    },
    go(push) {
      if (location.hash === this.url) return;
      if (push) {
        history.replaceState({ ...history.state, grimlaw: true, scroll: this.scrolls() }, '');
        history.pushState({ grimlaw: true }, '', this.url);
      } else history.replaceState({ ...history.state, grimlaw: true }, '', this.url);
    },
    nav(e) {
      const link = e.target.closest('a[href^="#/"]');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      history.replaceState({ ...history.state, grimlaw: true, scroll: this.scrolls() }, '');
      history.pushState({ grimlaw: true }, '', link.getAttribute('href'));
      this.route();
      this.restoreScroll({ list: this.scrolls().list, queue: this.scrolls().queue });
    },
    back() {
      if (history.state?.grimlaw && history.length > 1 && this.cameFromHere) return history.back();
      if (this.mode === 'review') this.rv.id = '';
      else this.sel = '';
      this.phoneOpen = false;
      this.go(false);
    },
    route() {
      const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
      const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
      this.search.open = this.pk.open = this.nb.open = this.up.open = false;
      this.note = '';
      if (this.first || (parts[0] === 'new' && this.local)) { this.mode = 'new'; return; }
      if (parts[0] === 'write' && this.canStart) { this.mode = 'edit'; this.edId = ''; this.ed = this.form(NEW_LAW); return; }
      if (STARTS[parts[0]] && this.canStart) {
        const file = new URLSearchParams(query).get('file');
        if (file) { this.mode = parts[0]; this.planFrom(file); return; }
        this.mode = 'library';
        this.$nextTick(() => this.startFrom(parts[0]));
        history.replaceState({ grimlaw: true }, '', this.url);
        return;
      }
      if (parts[0] === 'edit' && this.get(parts[1])) {
        this.mode = 'edit';
        this.edId = parts[1];
        this.ed = this.form(this.get(parts[1]));
        return;
      }
      if (parts[0] === 'review') {
        this.mode = 'review';
        [this.rv.kind = '', this.rv.id = ''] = [parts[1], parts[2]];
        this.phoneOpen = !!this.rv.id;
        this.projectDraft = null;
        return;
      }
      if (parts[0] === 'check') { this.mode = 'check'; this.phoneOpen = false; return; }
      if (parts[0] === 'books' && this.local) {
        this.mode = 'books';
        this.phoneOpen = false;
        return;
      }
      if (parts[0] === 'brief') {
        this.mode = 'brief';
        this.phoneOpen = false;
        this.b.task = this.b.draft = (new URLSearchParams(query).get('task') || '').trim();
        return;
      }
      if (parts[0] === 'graph') {
        this.mode = 'graph';
        this.phoneOpen = false;
        const hidden = new URLSearchParams(query).get('hide') || '';
        this.g.hide = LAYERS.filter((l) => hidden.split(',').includes(l));
        this.g.sel = this.graphData.near[parts[1]] ? parts[1] : '';
        return;
      }
      const legacy = parts.length === 1 && this.get(parts[0]);
      if (legacy) { location.replace(this.href(parts[0])); return; }
      this.mode = 'library';
      this.kind = KIND_OF[parts[0]] || 'law';
      const params = new URLSearchParams(query);
      for (const k of Object.keys(this.f[this.kind])) this.f[this.kind][k] = params.get(k) || '';
      this.sel = parts[1] && this.get(parts[1]) ? parts[1] : '';
      this.phoneOpen = !!this.sel;
    },
    pick(a) { this.sel = a.id; this.phoneOpen = true; this.cameFromHere = true; this.go(true); this.restoreScroll({ list: this.scrolls().list, body: this.scrolls().body }); },
    open(id) {
      const a = this.get(id);
      if (!a) return;
      if (this.mode === 'graph' && this.graphData.near[id]) { this.search.open = false; this.pickNode(id); return; }
      this.mode = 'library';
      this.kind = a.kind;
      if (!this.shown.some((x) => x.id === id)) this.clearFilters(false);
      this.sel = id;
      this.phoneOpen = true;
      this.search.open = false;
      this.cameFromHere = true;
      this.go(true);
      this.$nextTick(() => { document.querySelector('.detail')?.scrollTo(0, 0); document.querySelector('.rows .on')?.scrollIntoView({ block: 'nearest' }); });
    },
    setKind(k) { if (k === this.kind) return; this.kind = k; this.sel = ''; this.go(true); this.restoreScroll(); },
    move(step) {
      const s = this.shown, i = s.findIndex((a) => a.id === this.current?.id);
      const next = s[Math.max(0, Math.min(s.length - 1, i + step))];
      if (!next) return;
      this.sel = next.id;
      this.go(false);
      this.$nextTick(() => { document.querySelector('.rows .on')?.scrollIntoView({ block: 'nearest' }); document.querySelector('.detail')?.scrollTo(0, 0); });
    },
    get results() { const q = this.search.q.toLowerCase().trim(); return this.memo('results:' + q, () => this.resultsOf(q)); },
    get flat() { const q = this.search.q.toLowerCase().trim(); return this.memo('flat:' + q, () => this.results.flatMap((g) => g.hits)); },
    get searchable() { return this.memo('searchable', () => this.atoms.filter((a) => this.live(a)).map((a) => ({ a, t: a.title.toLowerCase(), b: (a.body + ' ' + (a.projects || []).join(' ')).toLowerCase() }))); },
    resultsOf(q) {
      const words = q.split(/\s+/).filter(Boolean);
      if (!words.length) return [];
      const scored = [];
      for (const { a, t, b } of this.searchable) {
        if (!words.every((w) => t.includes(w) || b.includes(w))) continue;
        scored.push({ a, s: words.reduce((n, w) => n + (t.includes(w) ? 3 : 0) + (b.includes(w) ? 1 : 0), 0) + (a.strength || 0) * .01 });
      }
      const out = [];
      for (const [k] of KINDS) {
        const hits = scored.filter((x) => x.a.kind === k).sort((x, y) => y.s - x.s).slice(0, 4).map((x) => x.a);
        if (hits.length) out.push({ kind: k, title: KIND_TITLE[k], hits });
      }
      return out;
    },
    get resultsHtml() {
      const q = this.search.q.toLowerCase().trim();
      return this.memo('resultsHtml:' + q, () => this.results.map((g) => `<div class="p-head mono">${esc(g.title)}</div>` + g.hits.map((a) => {
        const quote = a.kind === 'case' ? this.quotes(a)[0] : '';
        const line = a.kind === 'case' ? '' : this.resultLine(a);
        return `<button class="result" data-id="${esc(a.id)}">${svg(KIND_ICON[a.kind], 15)}<span class="txt"><span class="t">${esc(a.title)}</span>`
          + (quote ? `<span class="line qline"><span class="q">${esc(clip(quote, 90))}</span></span>` : '')
          + (line ? `<span class="line">${esc(line)}</span>` : '')
          + `</span><span class="mono">${esc(this.resultBadge(a))}</span><span class="pip"></span></button>`;
      }).join('')).join(''));
    },
    get resultId() { return this.flat[this.search.i]?.id || ''; },
    hover(e) { const b = e.target.closest('[data-id]'); if (b) this.search.i = this.flat.findIndex((a) => a.id === b.dataset.id); },
    chose(e) { const b = e.target.closest('[data-id]'); if (b) this.open(b.dataset.id); },
    resultLine(a) {
      if (a.kind === 'law') return firstSentence(this.law(a).rule.replace(/<[^>]+>/g, ''));
      return this.itemLine(a);
    },
    resultBadge(a) { return a.kind === 'law' ? a.force : a.kind === 'case' ? date(a.since, false) : a.kind === 'lens' ? (this.value(a, 'runs') === 'always' ? 'always' : 'when it fits') : a.confidence || a.domain || ''; },
    openSearch() { this.search = { open: true, q: '', i: 0 }; this.note = ''; },
    searchKey(e) {
      const n = this.flat.length;
      if (e.key === 'ArrowDown') { e.preventDefault(); this.search.i = n ? (this.search.i + 1) % n : 0; }
      else if (e.key === 'ArrowUp') { e.preventDefault(); this.search.i = n ? (this.search.i - 1 + n) % n : 0; }
      else if (e.key === 'Enter' && this.flat[this.search.i]) this.open(this.flat[this.search.i].id);
    },

    get drafts() { return this.memo('drafts', () => this.atoms.filter((a) => a.status === 'draft').sort((x, y) => (x.since || '').localeCompare(y.since || '') || x.title.localeCompare(y.title))); },
    get loose() { return this.memo('loose', () => this.atoms.filter((a) => a.kind === 'case' && a.status !== 'retired' && !(a.links.example_of || []).length)); },
    get fights() { return this.memo('fights', () => this.fightsOf()); },
    fightsOf() {
      const seen = new Set(), out = [];
      for (const a of this.atoms) {
        if (a.status === 'retired') continue;
        for (const id of a.links.contradicts || []) {
          const b = this.get(id);
          if (!b || b.status === 'retired') continue;
          const key = [a.id, id].sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          const [mine, theirs] = a.status === 'approved' && b.status !== 'approved' ? [a, b] : b.status === 'approved' && a.status !== 'approved' ? [b, a] : [a, b];
          out.push({ id: key, mine, theirs });
        }
      }
      return out;
    },
    get problems() { return this.memo('problems', () => this.problemsOf()); },
    problemsOf() {
      const found = problemsIn(this.atoms, DATA.book).filter((p) => p.type !== 'fight'), out = [], links = new Map();
      const name = (id) => id.replace(/^case\.[\d-]+/, '').split('.').pop().replace(/-/g, ' '), and = (list) => list.join(', ').replace(/, ([^,]*)$/, ' and $1');
      for (const p of found) {
        const { a } = p, base = { key: `${p.type}:${a.id}:${p.field || ''}`, a, detail: a.id };
        if (p.type === 'leak') {
          const mine = [...new Set([...a.projects, ...this.casesOf(a).flatMap((c) => c.projects)])], all = [...new Set(this.atoms.flatMap((x) => [...x.projects, ...(x.scope.startsWith('project:') ? [x.scope.slice(8)] : [])]))].sort();
          const what = p.colours.length ? (p.fonts.length ? 'colours and fonts' : 'colours') : 'font';
          out.push({ ...base, icon: 'palette', tone: 'spec', title: `A project’s ${what} ${what === 'font' ? 'is' : 'are'} in a general law`, line: `“${a.title}” mentions ${and([...p.colours, ...p.fonts])}. An agent working on any other project could pick it up.`, detail: `universal law · ${a.id}`, projects: [...mine, ...all.filter((x) => !mine.includes(x))], fine: true });
        } else if (p.type === 'link') {
          const hit = links.get(p.to) || { ...base, key: 'link:' + p.to, icon: 'unlink', tone: 'never', title: `A link points at a ${p.to.startsWith('case.') ? 'case' : p.to.startsWith('lens.') ? 'lens' : p.to.startsWith('know.') ? 'note' : p.to.startsWith('ref.') ? 'reference' : 'law'} that no longer exists`, from: [], to: p.to };
          if (!hit.from.length) { links.set(p.to, hit); out.push(hit); }
          hit.from.push({ id: a.id, link: p.link });
        } else if (p.type === 'twin') out.push({ ...base, key: `twin:${a.path}`, icon: 'copy', tone: 'never', title: 'Two files use the same id', line: `${a.path} and ${p.other} are both called ${a.id}, so links can reach the wrong one. Rename one in its file.`, copy: a.path });
        else if (p.type === 'text') out.push({ ...base, icon: KIND_ICON[a.kind] || 'hash', tone: 'never', title: p.clash ? 'Two versions are stuck together' : `An approved ${a.kind} was never written`, line: p.clash ? `“${a.title}” still has both sides of a sync clash. Keep the words you want and delete the <<<<<<< lines.` : `“${a.title}” still has the placeholder text, so agents skip it.`, ...(a.kind === 'law' ? { edit: true } : { copy: a.path }) });
        else if (p.type === 'source') out.push({ ...base, icon: 'lightbulb', tone: 'muted', title: 'A research note has no source', line: `“${a.title}” doesn’t say where it came from, so an agent can’t tell how far to trust it.`, copy: a.path });
        else out.push({ ...base, icon: KIND_ICON[a.kind] || 'hash', tone: 'muted', title: `${cap(KIND_ICON[a.kind] ? a.kind : 'file')} with no valid ${p.field}`, line: `“${a.title || a.id}” needs one before agents can weigh it.`, ...(a.kind === 'law' && p.field !== 'kind' && p.field !== 'status' ? { edit: true } : { copy: a.path }) });
      }
      for (const p of links.values()) {
        const near = closest(p.to, this.atoms), n = p.from.length, one = this.get(p.from[0].id);
        p.near = near;
        p.line = `${n === 1 ? `“${one.title}” links` : `${n} of your laws and cases link`} to “${name(p.to)}”, which is gone.${near ? ` “${near.title}” looks like the same one.` : ''}`;
        p.detail = p.from[0].id + (n > 1 ? ` +${n - 1}` : '');
      }
      const rank = { spec: 0, never: 1, muted: 2 };
      return out.sort((x, y) => rank[x.tone] - rank[y.tone]);
    },
    async fix(p, how, value) {
      if (!this.owner) return this.copy('grimlaw check');
      const { a } = p;
      if (how === 'project' && value) {
        if (await this.act([{ cmd: 'set', args: [a.id, 'scope', 'project:' + value] }, { cmd: 'set', args: [a.id, 'force', 'spec'] }], '') === true) this.replace({ [a.id]: () => ({ scope: 'project:' + value, force: 'spec' }) });
      } else if (how === 'fine') {
        const keywords = [...a.keywords, 'example-values'];
        if (await this.act([{ cmd: 'set', args: [a.id, 'keywords', keywords.join(', ')] }], '') === true) this.replace({ [a.id]: () => ({ keywords }) });
      } else if (how === 'link') {
        const steps = p.from.flatMap((f) => [{ cmd: 'unlink', args: [f.id, f.link, p.to] }, ...(p.near && p.near.id !== f.id ? [{ cmd: 'link', args: [f.id, f.link, p.near.id] }] : [])]);
        if (await this.act(steps, '') !== true) return;
        const links = (x) => Object.fromEntries(Object.entries(x.links).map(([t, ids]) => [t, p.from.some((f) => f.id === x.id && f.link === t) ? [...new Set([...ids.filter((id) => id !== p.to), ...(p.near && p.near.id !== x.id ? [p.near.id] : [])])] : ids]));
        this.replace(Object.fromEntries(p.from.map((f) => [f.id, (x) => ({ links: links(x) })])));
      }
    },
    get waiting() { return this.drafts.length + this.fights.length; },
    get rvItem() { const { kind, id } = this.rv; return this.memo(`rv:${kind}:${id}`, () => this.rvOf(kind, id)); },
    rvOf(kind, id) {
      if (kind === 'draft') { const a = this.get(id); if (a && a.status === 'draft') return { kind, a }; }
      if (kind === 'fight') { const f = this.fights.find((x) => x.id === id); if (f) return { kind, f }; }
      if (kind === 'loose') { const a = this.loose.find((x) => x.id === id); if (a) return { kind, a }; }
      if (this.drafts[0]) return { kind: 'draft', a: this.drafts[0] };
      if (this.fights[0]) return { kind: 'fight', f: this.fights[0] };
      if (this.loose[0]) return { kind: 'loose', a: this.loose[0] };
      return null;
    },
    rvPick(kind, id) { this.rv.kind = kind; this.rv.id = id; this.note = ''; this.phoneOpen = true; this.projectDraft = null; this.cameFromHere = true; this.go(true); this.restoreScroll({ queue: this.scrolls().queue }); },
    get progress() {
      const it = this.rvItem;
      if (!it) return { label: '', pct: 100 };
      if (it.kind === 'fight') { const i = this.fights.findIndex((x) => x.id === it.f.id); return { label: `contradiction ${i + 1} of ${this.fights.length}`, pct: (i + 1) / this.fights.length * 100 }; }
      if (it.kind === 'loose') return { label: '', pct: 0 };
      const total = this.drafts.length + this.rv.decided.length;
      const at = this.rv.decided.length + this.drafts.findIndex((x) => x.id === it.a.id) + 1;
      return { label: `${at} of ${total}`, pct: at / total * 100 };
    },
    enterReview() { this.mode = 'review'; this.rv.kind = ''; this.rv.id = ''; this.note = ''; this.phoneOpen = false; this.go(true); this.restoreScroll(); },
    leaveReview() { this.mode = this.home; this.phoneOpen = this.home === 'library' && !!this.sel; this.go(true); this.restoreScroll(); },
    draftMeta(a) { const n = (a.links.derived_from || []).length; return [a.kind === 'law' ? a.force || 'no strength' : a.kind, a.kind === 'law' ? scopeLabel(a.scope) : '', n ? plural(n, NOUN.case) : ''].filter(Boolean).join(' · '); },
    draftView(a) { return this.memo('draft:' + a.id, () => this.draftOf(a)); },
    draftOf(a) {
      const s = this.sec(a);
      const n = (a.links.derived_from || []).length;
      const from = (a.links.derived_from || []).map((id) => this.get(id)).find((c) => c && c.kind === 'case');
      return {
        eyebrow: ['draft ' + a.kind, a.domain, n ? 'from ' + plural(n, NOUN.case) : ''].filter(Boolean).join(' · '),
        rule: md(s.intro), rest: s.list.map((x) => ({ head: x.head, html: md(x.text) })),
        quotes: from ? this.quotes(from) : [], ctx: from ? [(from.projects || [])[0], date(from.since), firstSentence(this.sec(from).get('shown')).replace(/\.$/, '')].filter(Boolean).join(' · ') : '',
      };
    },
    get scopes() {
      const media = Object.keys(this.book.media || {}).slice(0, 3);
      const a = this.rvItem?.a;
      const extra = a && a.scope && a.scope !== 'universal' && !media.includes(a.scope) ? [a.scope] : [];
      return ['universal', ...media, ...extra];
    },

    sizePane(k, width, save = true) {
      const [min, max] = PANES[k], root = document.documentElement.style;
      width ? root.setProperty(`--${k}-w`, Math.round(Math.max(min, Math.min(max, width))) + 'px') : root.removeProperty(`--${k}-w`);
      if (save) width ? localStorage.setItem('grimlaw-pane-' + k, width) : localStorage.removeItem('grimlaw-pane-' + k);
    },
    dragPane(e, k) {
      if (e.button) return;
      const grip = e.currentTarget, from = e.clientX - document.querySelector('.' + k).offsetWidth;
      const move = (m) => this.sizePane(k, m.clientX - from);
      grip.setPointerCapture(e.pointerId);
      grip.addEventListener('pointermove', move);
      grip.addEventListener('lostpointercapture', () => grip.removeEventListener('pointermove', move), { once: true });
    },
    nudgePane(e, k) {
      const by = { ArrowLeft: -24, ArrowRight: 24 }[e.key];
      if (by) { e.preventDefault(); this.sizePane(k, document.querySelector('.' + k).offsetWidth + by); }
    },
    setMode(m) { if (m === this.mode) return; this.mode = m; this.phoneOpen = false; this.cameFromHere = true; this.go(true); this.restoreScroll(); },
    get briefBook() {
      return this.memo('briefBook', () => {
        const books = [{ role: this.book.role || 'personal', name: this.book.name, config: DATA.book, nerves: DATA.book.nerves, atoms: this.atoms }, ...ALSO], C = concepts(books);
        const atoms = tagAtoms(books.flatMap((book) => book.atoms.map((a) => ({ ...a, strength: undefined, ref: books.length > 1 ? `${book.name}:${a.id}` : a.id, book }))), C);
        return { books, atoms, byId: byRef(atoms), C };
      });
    },
    briefOf(task) { return this.memo('brief:' + task, () => composeBrief(this.briefBook, task)); },
    get brief() { return this.b.task ? this.briefOf(this.b.task) : null; },
    runBrief(task) {
      const t = task.trim();
      if (!t) return;
      this.b.draft = this.b.task = t;
      this.b.copied = false;
      this.b.recent = [t, ...this.b.recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6);
      localStorage.setItem('grimlaw-tasks', JSON.stringify(this.b.recent));
      this.search.open = false;
      this.mode = 'brief';
      this.phoneOpen = false;
      this.cameFromHere = true;
      this.go(true);
      this.restoreScroll();
    },
    async copyBrief() {
      try { await navigator.clipboard.writeText(this.brief.text); } catch { return this.flash('The browser blocked copying. Run: grimlaw brief "' + this.b.task + '"', true); }
      this.b.copied = true;
      setTimeout(() => { this.b.copied = false; }, 1600);
    },
    get briefHtml() { return this.b.task ? this.memo('briefHtml:' + this.b.task, () => [...this.brief.text.matchAll(/^## (?:A new direction|Ask this first|What the book does not know)\n\n(.+)$/gm)].map((m) => `<p class="b-thin">${esc(m[1].replace(/`/g, ''))}</p>`).join('') + this.briefPage(this.brief.picked)) : ''; },
    briefPage(picked) {
      const of = (kind) => picked[kind].map((ref) => this.briefBook.byId.get(ref)), open = (a) => esc(a.book.href ? `${a.book.href}#/${SLUG[a.kind]}/${encodeURIComponent(a.id)}` : this.href(a.id)), mono = (t) => `<span class="mono">${esc(t)}</span>`;
      const block = (title, list, row) => list.length ? `<section class="b-block">${mono(title)}${list.map(row).join('')}</section>` : '';
      const row = (a, extra = '') => `<a class="b-row" href="${open(a)}">${extra}<span>${esc(a.title)}</span></a>`;
      const rows = (list, from) => list.map((a, i) => {
        const weight = [a.force, a.scope && a.scope !== 'universal' ? scopeLabel(a.scope) : '', a.basis === 'consensus' ? 'industry' : '', a.status === 'draft' ? 'draft' : '', a.book.href ? a.book.title : ''].filter(Boolean).join(' · ');
        return `<a class="b-row b-law" href="${open(a)}"><span class="mono num">${String(from + i + 1).padStart(2, '0')}</span><span>${esc(a.title)}</span><span class="mono${a.force === 'never' ? ' c-never' : ''}">${esc(weight)}</span></a>`;
      }).join('');
      const laws = rows(of('law'), 0), base = rows(of('base'), picked.law.length);
      return `<div class="b-main"><section class="b-block b-laws">${mono('Follow these laws')}${laws || '<p class="b-none"><span>Your book has no law for this yet. Agents still get the questions to check, and what you say about the work can become the first law.</span></p>'}</section>${base ? `<section class="b-block">${mono('Hard rules, whatever you make')}${base}</section>` : ''}</div><div class="b-side">`
        + block('Check before showing', of('lens'), (a) => row(a, '<span class="b-ring"></span>'))
        + block('Closest moments', of('case'), (a) => { const q = this.quotes(a)[0]; return `<a class="b-moment" href="${open(a)}">${q ? `<span><span class="q">${esc(clip(q, 160))}</span></span>` : `<span>${esc(a.title)}</span>`}${mono([(a.projects || [])[0] || a.title, date(a.since, false)].filter(Boolean).join(' · '))}</a>`; })
        + block('Research', of('knowledge'), (a) => row(a)) + block('References', of('reference'), (a) => row(a)) + '</div>';
    },
    get briefStats() {
      const { picked } = this.brief, words = { law: ['law', 'laws'], lens: ['lens', 'lenses'], case: ['case', 'cases'], knowledge: ['note', 'notes'], reference: ['reference', 'references'] };
      const n = (k) => picked[k].length + (k === 'law' ? picked.base.length : 0);
      return Object.keys(words).filter(n).map((k) => plural(n(k), words[k]));
    },
    get briefSize() { const k = (n) => (n / 1000).toFixed(1).replace('.0', '') + 'k'; return `${k(this.brief.length)} of ${k(this.brief.budget)} characters${this.brief.cut ? ', cut to fit' : ''}`; },
    get graphData() { return this.memo('graph', () => this.graphOf()); },
    graphOf() {
      const laws = this.atoms.filter((a) => a.kind === 'law' && this.live(a)), lenses = this.atoms.filter((a) => a.kind === 'lens' && this.live(a));
      const near = Object.fromEntries([...laws, ...lenses].map((a) => [a.id, []])), isLaw = new Set(laws.map((a) => a.id));
      const edges = [], taught = new Map();
      const join = (a, b) => { if (a === b || near[a].includes(b)) return; near[a].push(b); near[b].push(a); edges.push([a, b]); };
      for (const a of laws) {
        for (const id of Object.values(a.links).flat()) if (isLaw.has(id)) join(a.id, id);
        for (const c of this.casesOf(a)) taught.set(c.id, [...(taught.get(c.id) || []), a.id]);
      }
      for (const [id, ids] of taught) { near[id] = []; for (const law of ids) join(id, law); }
      for (const l of lenses) for (const id of l.links.derived_from || []) if (isLaw.has(id)) join(l.id, id);
      const order = this.book.domains, names = [...new Set(laws.map((a) => a.domain || 'general'))];
      names.sort((x, y) => ((order.indexOf(x) + 1) || 999) - ((order.indexOf(y) + 1) || 999) || x.localeCompare(y));
      return {
        near, edges,
        domains: names.map((domain) => ({ domain, laws: laws.filter((a) => (a.domain || 'general') === domain).map((a) => ({ id: a.id, title: a.title, force: a.force, cases: this.casesOf(a).length })) })),
        cases: [...taught].map(([id, ids]) => ({ id, title: this.get(id).title, laws: ids })),
        lenses: lenses.map((a) => ({ id: a.id, title: a.title, always: this.value(a, 'runs') === 'always' })).sort((a, b) => b.always - a.always),
      };
    },
    layerOn(l) { return !this.g.hide.includes(l); },
    toggleLayer(l) { this.g.hide = this.layerOn(l) ? [...this.g.hide, l] : this.g.hide.filter((x) => x !== l); this.go(false); },
    graphHref(id) { const hide = this.g.hide.length ? '?hide=' + this.g.hide.join(',') : ''; return `#/graph${id ? '/' + encodeURIComponent(id) : ''}${hide}`; },
    openGraph(el) {
      if (this.mode !== 'graph') return;
      graph ||= createGraph(el, {
        onPick: (id) => this.pickNode(id),
        onHover: (n) => { this.g.over = n; },
        onMove: ({ zoom }) => { this.g.zoom = zoom; },
      });
      graph.setData(this.graphData);
      graph.set({ selected: this.g.sel, layers: Object.fromEntries(LAYERS.map((l) => [l, this.layerOn(l)])) });
    },
    pickNode(id) { this.g.over = null; if (id === this.g.sel) return; this.g.sel = id; this.closeTip(); this.cameFromHere = true; this.go(true); },
    placeCard(card) {
      if (!this.g.sel || this.mode !== 'graph') { graph?.set({ anchor: null }); return; }
      const at = graph.place(this.g.sel);
      if (!at) return;
      if (innerWidth <= 640) { graph.set({ anchor: null }); graph.reveal(this.g.sel, card.offsetHeight); return; }
      const cw = card.offsetWidth, ch = card.offsetHeight, left = at.x > at.w / 2 ? at.x - at.r - 34 - cw : at.x + at.r + 34;
      this.moveCard(card, left, at.y - ch * .28);
    },
    moveCard(card, x, y) {
      const { offsetWidth: w, offsetHeight: h, offsetParent: box } = card;
      this.g.card = { x: Math.round(Math.max(12, Math.min(box.clientWidth - w - 12, x))), y: Math.round(Math.max(12, Math.min(box.clientHeight - h - 12, y))) };
      graph.set({ anchor: { ...this.g.card, w, h } });
    },
    dragCard(e) {
      if (e.button || e.target.closest('button') || innerWidth <= 640) return;
      const card = e.currentTarget.parentElement, grip = e.currentTarget, from = { x: e.clientX - this.g.card.x, y: e.clientY - this.g.card.y };
      const move = (m) => this.moveCard(card, m.clientX - from.x, m.clientY - from.y);
      grip.setPointerCapture(e.pointerId);
      grip.addEventListener('pointermove', move);
      grip.addEventListener('lostpointercapture', () => grip.removeEventListener('pointermove', move), { once: true });
    },
    get cardHtml() { const a = this.get(this.g.sel); return a ? this.memo('card:' + this.graphHref(a.id), () => this.cardOf(a)) : ''; },
    cardOf(a) {
      const near = this.graphData.near[a.id].map((id) => this.get(id)), laws = near.filter((x) => x.kind === 'law'), lenses = near.filter((x) => x.kind === 'lens');
      const rows = (title, list) => list.length ? `<div class="g-links"><span class="mono">${esc(title)}</span>${list.map((x) => `<a href="${esc(this.graphHref(x.id))}"><span class="dot ${x.kind === 'law' ? 'c-' + esc(x.force) : 'hollow'}"></span><span>${esc(x.title)}</span></a>`).join('')}</div>` : '';
      const said = a.kind === 'case' ? a : this.casesOf(a).find((c) => this.quotes(c).length);
      const verdict = this.value(a, 'verdict');
      const eyebrow = a.kind === 'law' ? [a.domain || 'general', a.force, scopeLabel(a.scope)] : a.kind === 'case' ? ['case', date(a.since), verdict === 'reject' ? 'rejected' : verdict === 'praise' ? 'praised' : ''] : ['lens', this.value(a, 'runs') === 'always' ? 'on every task' : 'when it fits'];
      return `<div class="g-head"><span class="mono">${esc(eyebrow.filter(Boolean).join(' · '))}</span><h2>${esc(a.title)}</h2></div>`
        + `<div class="g-rule">${a.kind === 'law' ? this.law(a).rule : a.kind === 'case' ? esc(this.screenOf(a)) : this.lensView(a).intro}</div>`
        + (said && this.quotes(said).length ? `<div class="g-said"><span class="q">${esc(clip(this.quotes(said)[0], 140))}</span>${a.kind === 'case' ? '' : `<a href="${esc(this.graphHref(said.id))}">${esc([said.title, date(said.since)].filter(Boolean).join(' · '))}</a>`}</div>` : '')
        + rows(a.kind === 'law' ? plural(laws.length, ['linked law', 'linked laws']) : `${a.kind === 'case' ? 'taught' : 'guards'} ${plural(laws.length, NOUN.law)}`, laws)
        + rows(`checked by ${plural(lenses.length, ['lens', 'lenses'])}`, lenses)
        + `<a class="btn" href="${esc(this.href(a.id))}">Open in Library ${svg('arrow-up-right', 13)}</a>`;
    },
    get overMeta() { const a = this.g.over && this.get(this.g.over.id); return !a ? '' : a.kind === 'case' ? ['case', date(a.since)].filter(Boolean).join(' · ') : a.kind === 'lens' ? `lens · guards ${plural(this.graphData.near[a.id].length, NOUN.law)}` : [a.force, a.domain, plural(this.casesOf(a).length, NOUN.case)].filter(Boolean).join(' · '); },
    zoomGraph(by) { by ? graph.zoom(by) : graph.fit(); },
    showTip() { this.g.tip = true; },
    firstTip() { if (this.mode === 'graph' && !this.g.sel && !localStorage.getItem('grimlaw-graph-tip')) this.g.tip = true; },
    closeTip() { if (this.g.tip) localStorage.setItem('grimlaw-graph-tip', 'seen'); this.g.tip = false; },

    get writable() { return this.shelf.filter((b) => b.role !== 'pack'); },
    get reading() { return this.shelf.filter((b) => b.id !== this.here && !(b.home && b.role === 'personal')); },
    get ranks() { return ROLE_ORDER.flatMap((role) => { const books = this.shelf.filter((b) => b.role === role); return books.length || role === 'personal' ? books : [{ id: role, role, none: true }]; }); },
    roleIcon: (role) => ROLE_ICON[role],
    bookLine(b) { return b.role === 'pack' && b.source ? b.source.replace(/^https:\/\/(github|gitlab)\.com\//, '$1:').replace(/\.git$/, '') : b.path; },
    readingLine(b) { return `${b.role} · ${b.role === 'pack' ? this.bookLine(b) : 'stacked below yours'}`; },
    get moreBook() { return this.shelf.find((b) => b.id === this.bk.more); },
    movable(b) { return !b.none && this.shelf.filter((x) => x.role === b.role).length > 1; },
    enter(mode) { this.mode = mode; this.note = ''; this.phoneOpen = false; this.cameFromHere = true; this.go(true); this.restoreScroll(); },
    leave() { if (this.cameFromHere && history.state?.grimlaw) return history.back(); this.mode = this.home; this.go(false); },
    async ask(path, job) {
      const r = await fetch(path, job && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(job) }).catch(() => null);
      if (!r) throw new Error('grimlaw is not running. Open it again with grimlaw open.');
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || 'That did not work.');
      return out;
    },
    async books(job) {
      try {
        const out = await this.ask('api/books', job);
        this.shelf = out.books;
        ALSO = freeze(out.also);
        load(ATOMS);
        this.ver++;
        this.note = '';
        return out;
      } catch (e) { this.flash(e.message, true); return null; }
    },
    readToo(b, on) { b.read = on; this.books({ do: 'read', id: b.id, on }); },
    async addPack() {
      const from = this.bk.from.trim();
      if (!from || this.bk.adding) return;
      this.bk.adding = true;
      if (await this.books({ do: 'add', from, as: 'pack' })) this.bk.from = '';
      this.bk.adding = false;
    },
    async newsOf(b) {
      this.flash(`Looking for a newer ${b.title}…`);
      try {
        const news = await this.ask('api/news?' + new URLSearchParams({ id: b.id }));
        if (news.same) return this.flash(`${b.title} is up to date.`);
        this.note = '';
        this.up = { open: true, b, news: freeze(news), busy: false };
      } catch (e) { this.flash(e.message, true); }
    },
    get newsHtml() {
      const { added, changed, gone } = this.up.news, rule = (a) => `<p>${esc(firstSentence(a.body))}</p>`;
      const part = (title, cls, list, row) => list.length ? `<section><div class="pl-head mono"><span class="dot ${cls}"></span><span>${title}</span><span>${list.length}</span></div>${list.map((a) => `<div class="up-row"><b>${esc(a.title)}</b>${row(a)}</div>`).join('')}</section>` : '';
      return part('New', 'c-always', added, rule) + part('Changed', 'c-default', changed, (a) => (a.body === a.was.body ? `<p>${esc([a.was.title !== a.title ? `was “${a.was.title}”` : '', a.was.force !== a.force ? `${a.was.force} → ${a.force}` : ''].filter(Boolean).join(', ') || 'Where it applies')}</p>` : `<p><s>${esc(firstSentence(a.was.body))}</s></p>${rule(a)}`)) + part('Gone', 'c-never', gone, () => '');
    },
    async takeNews() {
      const { b, news } = this.up;
      this.up.busy = true;
      if (await this.books({ do: 'update', id: b.id, to: news.to })) { if (b.id === this.here) location.reload(); this.up.open = false; this.flash(`${b.title} is up to date.`); }
      this.up.busy = false;
    },
    get lent() { return this.local && this.book.role !== 'personal' && this.current?.kind === 'law' && this.shelf.some((b) => b.home || b.role === 'personal'); },
    get isMuted() { return this.muted.includes(this.currentId); },
    async adopt(a) { if (await this.books({ do: 'adopt', id: this.here, rule: a.id })) this.flash('It is in your book as a draft. Approve it in Review there.'); },
    mute(a) { const off = !this.isMuted; this.muted = off ? [...this.muted, a.id] : this.muted.filter((x) => x !== a.id); this.books({ do: 'skip', id: this.here, rule: a.id, off }); },
    async dropBook(b) {
      if (!await this.books({ do: 'remove', id: b.id })) return;
      if (b.id === this.here) location.href = '/#/books';
      else this.flash(`${b.title} is off your list. Its files are still at ${b.path}.`);
    },
    placeBook(id, to) {
      const list = this.shelf.filter((b) => b.role === this.shelf.find((x) => x.id === id).role), from = list.findIndex((b) => b.id === id);
      if (to < 0 || to >= list.length || to === from) return false;
      list.splice(to, 0, ...list.splice(from, 1));
      this.shelf = ROLE_ORDER.flatMap((role) => role === list[0].role ? list : this.shelf.filter((b) => b.role === role));
      return true;
    },
    saveOrder() { this.books({ do: 'order', ids: this.shelf.map((b) => b.id) }); },
    nudgeBook(e, b) {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!by) return;
      e.preventDefault();
      const grip = e.currentTarget;
      if (this.placeBook(b.id, this.shelf.filter((x) => x.role === b.role).indexOf(b) + by)) { this.saveOrder(); this.$nextTick(() => grip.focus()); }
    },
    dragBook(e, b) {
      if (e.button) return;
      const grip = e.currentTarget, before = this.shelf;
      this.bk.drag = b.id;
      const move = (m) => {
        const rows = [...document.querySelectorAll(`.bk-row[data-role="${b.role}"]`)];
        this.placeBook(b.id, rows.filter((row) => row.dataset.id !== b.id && m.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2).length);
      };
      grip.setPointerCapture(e.pointerId);
      grip.addEventListener('pointermove', move);
      grip.addEventListener('lostpointercapture', () => { grip.removeEventListener('pointermove', move); this.bk.drag = ''; if (this.shelf !== before) this.saveOrder(); }, { once: true });
    },

    get canStart() { return this.local && this.owner && !this.first; },
    startFrom(how) { this.canStart ? this.openPicker(STARTS[how][0]) : this.copy(how === 'import' ? 'grimlaw import <rules file> --write' : 'grimlaw absorb <skill folder> --write'); },
    get startTitle() { return STARTS[this.mode]?.[1]; },
    get pageBar() { return this.startTitle || { books: 'Books', check: 'Check' }[this.mode] || ''; },
    async planFrom(path) {
      const how = this.mode;
      this.st = { path, plan: null, html: '' };
      try {
        const plan = freeze(await this.ask('api/preview?' + new URLSearchParams({ do: how, path })));
        if (this.mode === how && this.st.path === path) this.st = { path, plan, html: plan.laws ? this[how + 'Page'](plan) : '' };
      } catch (e) { this.flash(e.message, true); }
    },
    importPage(p) {
      const stat = (n, one, many) => `<div class="stat"><b>${n}</b><span>${n === 1 ? one : many}</span></div>`;
      const row = (d) => `<div class="pl-row"><span>${esc(domainLabel(d.name).replace(/-/g, ' '))}</span><span class="mono">${plural(d.n, ['rule', 'rules'])}</span></div>`;
      return `<div class="stats">${stat(p.laws, 'rule becomes a draft law', 'rules become draft laws')}${stat(p.cases, 'moment becomes a case, in your words', 'moments become cases, in your words')}${stat(p.domains.length, 'domain, from your headings', 'domains, from your headings')}</div>`
        + `<div class="guess"><span class="mono">Strength, guessed from your wording</span><div class="g-mix">${p.forces.map((f) => `<i class="c-${f.name}" style="flex-grow:${f.n}"></i>`).join('')}</div><div class="g-keys">${p.forces.map((f) => `<span><span class="dot c-${f.name}"></span>${f.n} ${f.name}</span>`).join('')}</div></div>`
        + `<p class="pl-note">Nothing is final yet. Every law comes in as a draft, and agents see it marked as not approved until you set its real strength and scope in Review.${p.have ? ` ${plural(p.have, ['rule is', 'rules are'])} already in your book and will be left out.` : ''}</p>`
        + this.few(p.domains.map(row), 6, 'domains');
    },
    absorbPage(p) {
      const group = (key, title, cls, show) => {
        const rules = p.rules.filter((x) => x.group === key);
        return `<section><div class="pl-head mono"><span class="dot ${cls}"></span><span>${title}</span><span>${rules.length}</span></div>${this.few(rules.map((x) => `<div class="pl-row"><span>${esc(x.title.replace(/`/g, ''))}</span>${x.yours ? `${svg('arrow-left-right', 13)}<a href="${esc(this.href(x.yours.id))}">${esc(x.yours.title)}</a>` : ''}</div>`), show, 'of them')}</section>`;
      };
      return group('clash', 'May clash with your laws', 'c-never', 40) + group('have', 'You already have', 'c-always', 5) + group('new', 'New to your book', 'c-default', 5);
    },
    few(rows, n, what) { return `<div>${rows.slice(0, rows.length > n + 1 ? n : rows.length).join('')}</div>` + (rows.length > n + 1 ? `<details><summary>Show all ${rows.length} ${what}</summary>${rows.slice(n).join('')}</details>` : ''); },
    get startLabel() { const n = this.st.plan?.laws; return this.busy ? 'Adding…' : this.mode === 'import' ? 'Import as drafts' : `Absorb ${n} as drafts`; },
    async startWith() {
      this.busy = true;
      try {
        await this.ask('api/start', { do: this.mode, path: this.st.path });
        history.replaceState({ grimlaw: true }, '', '#/review');
        location.reload();
      } catch (e) { this.flash(e.message, true); this.busy = false; }
    },
    askBook(then) { this.nb = { open: true, then, owner: '', folder: this.first ? '~/grimoire' : '', teach: !!this.agents, busy: false }; this.note = ''; },
    get nbFolder() { return this.nb.folder || (this.nb.owner.trim() ? `~/${slug(this.nb.owner) || 'my'}-grimoire` : ''); },
    async makeBook() {
      if (this.nb.busy || !this.nb.owner.trim()) return;
      this.nb.busy = true;
      const out = await this.books({ do: 'create', owner: this.nb.owner, folder: this.nbFolder, teach: this.first && this.nb.teach });
      if (out) location.href = out.added + (this.nb.then ? '#/' + this.nb.then : '');
      else this.nb.busy = false;
    },
    writeLaw() {
      if (!this.canStart) return this.copy('grimlaw new law --domain <domain> <title>');
      this.edId = '';
      this.ed = this.form(NEW_LAW);
      this.enter('edit');
    },

    openPicker(kind) { this.pk = { open: true, for: kind, q: '', rows: [], i: 0 }; this.note = ''; this.browse(); },
    async browse() {
      const { q } = this.pk, kind = this.pk.for;
      try {
        const out = await this.ask('api/browse?' + new URLSearchParams({ for: kind, path: q }));
        if (q === this.pk.q && kind === this.pk.for) this.pk.rows = freeze([...out.found, ...out.entries.filter((x) => !out.found.some((f) => f.path === x.path))]);
        this.pk.i = 0;
      } catch (e) { this.flash(e.message, true); }
    },
    get pickHtml() {
      const { q, rows } = this.pk, name = PICKS[this.pk.for];
      return (q || !rows.length ? '' : `<div class="p-head mono">Found on this computer</div>`) + rows.map((x) => `<button class="result" data-id="${esc(x.path)}">${svg(x.pick ? name.icon : 'folder', 15)}<span class="txt"><span class="t">${esc(x.path.split(/[\\/]/).pop())}</span><span class="line path">${esc(x.path)}</span></span><span class="mono">${x.pick ? name.one : ''}</span><span class="pip"></span></button>`).join('');
    },
    get pickId() { return this.pk.rows[this.pk.i]?.path || ''; },
    pickHover(e) { const b = e.target.closest('[data-id]'); if (b) this.pk.i = this.pk.rows.findIndex((x) => x.path === b.dataset.id); },
    pickKey(e) {
      const n = this.pk.rows.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) this.pk.i = (this.pk.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; this.$nextTick(() => document.querySelector('.finder .on')?.scrollIntoView({ block: 'nearest' })); }
      else if (e.key === 'Enter' || (e.key === 'Tab' && this.pk.rows[this.pk.i] && !this.pk.rows[this.pk.i].pick)) { e.preventDefault(); this.choose(this.pk.rows[this.pk.i]); }
    },
    async choose(x) {
      if (!x) return;
      if (!x.pick) { this.pk.q = x.path + (x.path.includes('\\') ? '\\' : '/'); this.browse(); this.$refs.path.focus(); return; }
      const how = Object.keys(STARTS).find((k) => STARTS[k][0] === this.pk.for);
      if (how) { this.pk.open = false; this.st = { path: x.path, plan: null, html: '' }; this.enter(how); this.planFrom(x.path); return; }
      const out = await this.books({ do: 'add', from: x.path });
      if (out) location.href = out.added;
    },

    flash(text, err = false) { this.note = text; this.noteErr = err; },
    async copy(text) {
      try { await navigator.clipboard.writeText(text); this.flash('Copied: ' + text); }
      catch { this.flash('Run: ' + text); }
    },
    async act(steps, commandLine) {
      if (!this.owner) return this.copy(commandLine);
      this.busy = true;
      try {
        const r = await fetch('api/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ steps }) });
        const out = await r.json();
        if (!r.ok) { this.flash(out.error || 'That did not work.', true); return false; }
        this.note = '';
        return true;
      } catch { this.flash('grimlaw is not running. Start it again with grimlaw view.', true); return false; }
      finally { this.busy = false; }
    },
    async setField(a, field, value) {
      if (a[field] === value) return;
      if (await this.act([{ cmd: 'set', args: [a.id, field, value] }], `grimlaw set ${a.id} ${field} ${value}`) === true) this.replace({ [a.id]: () => ({ [field]: value }) });
    },
    decide(a, status) { this.replace({ [a.id]: () => ({ status }) }); this.rv.decided.push(a.id); this.rv.kind = ''; this.rv.id = ''; this.go(false); },
    async approve(a) {
      if (await this.act([{ cmd: 'approve', args: [a.id] }], `grimlaw approve ${a.id}`) === true) this.decide(a, 'approved');
    },
    async retire(a) {
      if (await this.act([{ cmd: 'retire', args: [a.id], reason: 'Not adopted at review.' }], `grimlaw retire ${a.id}`) === true) this.decide(a, 'retired');
    },
    skip(a) { const d = this.drafts, i = d.findIndex((x) => x.id === a.id); const next = d[(i + 1) % d.length]; if (next) this.rvPick('draft', next.id); },
    edit(a) {
      if (!this.owner) return this.copy(a.path);
      this.edId = a.id;
      this.ed = this.form(a);
      this.mode = 'edit';
      this.cameFromHere = true;
      this.note = '';
      this.go(true);
    },
    form: (a) => ({ domain: a.domain, title: a.title, body: a.body, force: a.force, scope: a.scope || 'universal', basis: a.basis, from: [...(a.links.derived_from || [])] }),
    get edAtom() { return this.edId ? this.get(this.edId) : NEW_LAW; },
    get knownDomains() { return [...new Set([...this.book.domains, ...this.atoms.filter((a) => a.kind === 'law').map((a) => a.domain)])].filter(Boolean); },
    get dirty() {
      const a = this.edAtom, e = this.ed;
      if (!a || !e) return false;
      return e.title.trim() !== a.title || e.body.trim() !== a.body.trim() || e.force !== a.force || e.scope !== (a.scope || 'universal') || e.basis !== a.basis || e.from.join() !== (a.links.derived_from || []).join();
    },
    get edScopes() {
      const projects = [...new Set(this.atoms.map((a) => a.scope).filter((x) => x && x.startsWith('project:')))].sort();
      return [...new Set(['universal', ...Object.keys(this.book.media || {}), ...projects, this.ed?.scope].filter(Boolean))];
    },
    get linkable() {
      const taken = new Set([this.edId, ...(this.ed?.from || [])]);
      return this.atoms.filter((a) => (a.kind === 'case' || a.kind === 'law' || a.kind === 'knowledge') && a.status !== 'retired' && !taken.has(a.id));
    },
    addLink() {
      const v = this.edLink.trim();
      const hit = this.linkable.find((a) => a.id === v) || this.linkable.find((a) => a.title.toLowerCase() === v.toLowerCase());
      if (hit) { this.ed.from.push(hit.id); this.edLink = ''; }
    },
    async save() {
      const a = this.edAtom, e = this.ed;
      if (!a || !this.dirty || !e.title.trim() || !e.body.trim()) return;
      if (!a.id) {
        this.busy = true;
        try {
          const law = await this.ask('api/law', e);
          load([...ATOMS, law]);
          this.ver++;
          this.mode = 'library'; this.kind = 'law'; this.clearFilters(false); this.sel = law.id; this.phoneOpen = true;
          this.go(false);
        } catch (err) { this.flash(err.message, true); }
        this.busy = false;
        return;
      }
      const steps = [];
      if (e.title.trim() !== a.title) steps.push({ cmd: 'set', args: [a.id, 'title', e.title.trim()] });
      if (e.body.trim() !== a.body.trim()) steps.push({ cmd: 'set', args: [a.id, 'body', e.body.trim()] });
      for (const f of ['force', 'scope', 'basis']) if (e[f] && e[f] !== (a[f] || (f === 'scope' ? 'universal' : ''))) steps.push({ cmd: 'set', args: [a.id, f, e[f]] });
      const before = a.links.derived_from || [];
      const added = e.from.filter((x) => !before.includes(x)), removed = before.filter((x) => !e.from.includes(x));
      if (added.length) steps.push({ cmd: 'link', args: [a.id, 'derived_from', ...added] });
      if (removed.length) steps.push({ cmd: 'unlink', args: [a.id, 'derived_from', ...removed] });
      if (await this.act(steps, '') !== true) return;
      this.replace({ [a.id]: (x) => ({ title: e.title.trim(), body: e.body.trim(), force: e.force, scope: e.scope, basis: e.basis, links: { ...x.links, derived_from: [...e.from] } }) });
      this.closeEdit();
    },
    closeEdit() {
      const a = this.edAtom;
      if (this.cameFromHere && history.state?.grimlaw) return history.back();
      if (a && a.status === 'draft' && a.id) { this.mode = 'review'; this.rv.kind = 'draft'; this.rv.id = a.id; }
      else { this.mode = 'library'; if (a?.id) { this.kind = a.kind; this.sel = a.id; } }
      this.go(false);
    },
    async resolve(f, how) {
      const { mine, theirs } = f;
      const unlink = { cmd: 'unlink', args: [mine.id, 'contradicts', theirs.id] };
      const approve = theirs.status === 'draft' ? [{ cmd: 'approve', args: [theirs.id] }] : [];
      const plans = {
        keep: [[unlink, { cmd: 'retire', args: [theirs.id], reason: `Kept ${mine.title} at review.` }], `grimlaw unlink ${mine.id} contradicts ${theirs.id} && grimlaw retire ${theirs.id}`],
        take: [[unlink, ...approve, { cmd: 'supersede', args: [mine.id, theirs.id] }], `grimlaw unlink ${mine.id} contradicts ${theirs.id} && grimlaw supersede ${mine.id} ${theirs.id}`],
        both: [[unlink, ...approve, { cmd: 'link', args: [theirs.id, 'exception_to', mine.id] }], `grimlaw unlink ${mine.id} contradicts ${theirs.id} && grimlaw link ${theirs.id} exception_to ${mine.id}`],
      };
      const [steps, line] = plans[how];
      if (await this.act(steps, line) !== true) return;
      const drop = (x, id) => ({ ...x.links, contradicts: (x.links.contradicts || []).filter((y) => y !== id) });
      this.replace({
        [mine.id]: (x) => ({ links: { ...drop(x, theirs.id), ...(how === 'take' ? { superseded_by: [...(x.links.superseded_by || []), theirs.id] } : {}) } }),
        [theirs.id]: (x) => ({ links: drop(x, mine.id), status: how === 'keep' ? 'retired' : x.status === 'draft' ? 'approved' : x.status }),
      });
      this.rv.kind = ''; this.rv.id = ''; this.go(false);
    },
    fightMeta(a) { return [a.force, scopeLabel(a.scope), a.status === 'draft' ? 'draft' : BASIS[a.basis] || ''].filter(Boolean).join(' · '); },

    key(e) {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!this.first) this.search.open ? (this.search.open = false) : this.openSearch(); return; }
      if (e.key === 'Escape' && this.mode === 'edit' && !this.search.open) { if (!this.dirty) this.closeEdit(); return; }
      if (e.key === 'Escape') { if (this.search.open || this.pk.open || this.nb.open || this.up.open || document.querySelector(':popover-open')) return; else if (this.mode === 'books' || this.mode === 'check' || STARTS[this.mode] || this.mode === 'new') { if (!this.first) this.leave(); return; } else if (this.mode === 'brief') { e.target.blur(); return; } else if (this.phoneOpen && innerWidth <= 640) this.back(); else if (this.mode === 'review') this.leaveReview(); else if (this.mode === 'graph' && this.g.sel) this.pickNode(''); return; }
      if (this.mode === 'edit') {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.save(); }
        return;
      }
      if (typing || this.search.open || this.pk.open || this.nb.open || this.up.open || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); this.openSearch(); return; }
      if (this.mode === 'books' || this.mode === 'check' || this.mode === 'new' || STARTS[this.mode]) return;
      if (this.local && this.home === this.mode && e.key === 'n') { e.preventDefault(); this.enter('new'); return; }
      if (this.local && this.home === this.mode && e.key === 'o') { e.preventDefault(); this.openPicker('book'); return; }
      const jump = this.home === this.mode && MODES.find(([, , , , k]) => k.toLowerCase() === e.key);
      if (jump) { e.preventDefault(); this.setMode(jump[0]); return; }
      if (this.mode === 'brief') return;
      if (this.mode === 'graph') {
        if (e.key === '+' || e.key === '=') graph.zoom(1.25);
        else if (e.key === '-') graph.zoom(.8);
        else if (e.key === '0') graph.fit();
        return;
      }
      if (this.mode === 'library') {
        if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); this.move(1); }
        if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); this.move(-1); }
        return;
      }
      const it = this.rvItem;
      if (!it || this.busy) return;
      if (it.kind === 'draft') {
        if (e.key === 'a') this.approve(it.a);
        else if (e.key === 'r') this.retire(it.a);
        else if (e.key === 'e') this.edit(it.a);
        else if (e.key === 'ArrowRight') this.skip(it.a);
      } else if (it.kind === 'fight') {
        const how = { 1: 'keep', 2: 'take', 3: 'both' }[e.key];
        if (how) this.resolve(it.f, how);
      }
    },
  }));
});
