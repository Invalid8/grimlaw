const DATA = JSON.parse(document.getElementById('larp-data').textContent);
const ICONS = DATA.icons;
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
const host = (u) => { try { const x = new URL(u); return (x.host + x.pathname).replace(/\/$/, '').replace(/^www\./, ''); } catch { return u; } };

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

document.addEventListener('alpine:init', () => {
  Alpine.directive('icon', (el, { expression }, { evaluateLater, effect }) => {
    const get = evaluateLater(expression);
    effect(() => get((name) => { el.innerHTML = ICONS[name] || ICONS.hash; }));
  });

  Alpine.data('larp', () => ({
    book: DATA.book,
    atoms: DATA.atoms,
    pos: Object.fromEntries(DATA.atoms.map((a, i) => [a.id, i])),
    kinds: KINDS,
    forces: FORCES,
    mode: 'library',
    kind: 'law',
    sel: '',
    f: { law: { force: '', domain: '' }, case: { verdict: '', project: '' }, lens: { runs: '' }, knowledge: { domain: '', confidence: '' }, reference: { domain: '' } },
    search: { open: false, q: '', i: 0 },
    owner: false,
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
      history.scrollRestoration = 'manual';
      this.route();
      if (location.hash !== this.url) history.replaceState({ larp: true }, '', this.url);
      addEventListener('popstate', () => { this.route(); this.restoreScroll(history.state?.scroll); });
      let idle;
      addEventListener('scroll', () => { clearTimeout(idle); idle = setTimeout(() => history.replaceState({ ...history.state, larp: true, scroll: this.scrolls() }, ''), 150); }, { capture: true, passive: true });
      this.restoreScroll(history.state?.scroll);
      Alpine.effect(() => { document.title = this.pageTitle; });
      this.$watch('search.open', (open) => { const d = this.$refs.palette; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); });
      if (location.protocol.startsWith('http')) fetch('api/me').then((r) => r.ok ? r.json() : {}).then((me) => { this.owner = !!me.owner; }).catch(() => {});
    },

    get(id) { return this.atoms[this.pos[id]]; },
    icon: (name) => name,
    domainIcon: (d) => DOMAIN_ICON[d] || 'hash',
    kindIcon: (k) => KIND_ICON[k],
    kindOption(k) { return `<svg class="i" width="15" height="15" viewBox="0 0 24 24">${ICONS[KIND_ICON[k]]}</svg><span class="label">${KIND_TITLE[k]}</span> <span class="pip"></span><span class="n">${this.count(k)}</span>`; },
    plural, date, cap, scopeLabel, run, clip,

    live(a) {
      if (a.kind === 'law') return a.status === 'approved' && !(a.links.superseded_by || []).length;
      if (a.kind === 'case') return a.status !== 'retired';
      return a.status === 'approved';
    },
    count(kind) { return this.atoms.filter((a) => a.kind === kind && this.live(a)).length; },
    get pool() { return this.atoms.filter((a) => a.kind === this.kind && this.live(a)); },
    get bookEmpty() { return !this.atoms.some((a) => a.kind === 'law'); },

    value(a, key) {
      if (key === 'verdict') return (a.keywords || []).find((k) => k === 'reject' || k === 'praise') || '';
      if (key === 'project') return a.projects || [];
      if (key === 'runs') return (a.keywords || []).includes('always') ? 'always' : 'fits';
      return a[key] || '';
    },
    matches(a, key, v) { const x = this.value(a, key); return Array.isArray(x) ? x.includes(v) : x === v; },

    get groups() {
      const pool = this.pool;
      const n = (key, v) => pool.filter((a) => this.matches(a, key, v)).length;
      const dot = (key, list) => list.map(([v, label, cls]) => ({ v, label, dot: cls, n: n(key, v) }));
      const byDomain = () => {
        const seen = [...new Set(pool.map((a) => a.domain).filter(Boolean))];
        const order = this.book.domains;
        seen.sort((x, y) => ((order.indexOf(x) + 1) || 999) - ((order.indexOf(y) + 1) || 999) || x.localeCompare(y));
        return seen.map((d) => ({ v: d, label: domainLabel(d), icon: this.domainIcon(d), n: n('domain', d) }));
      };
      if (this.kind === 'law') return [
        { key: 'force', title: 'Strength', one: 'strength', rows: dot('force', FORCES.map((x) => [x, cap(x), 'c-' + x])) },
        { key: 'domain', title: 'Domains', one: 'domain', rows: byDomain() },
      ];
      if (this.kind === 'case') {
        const projects = [...new Set(pool.flatMap((a) => a.projects || []))].map((p) => ({ v: p, label: p, icon: 'folder', n: n('project', p) })).sort((x, y) => y.n - x.n || x.label.localeCompare(y.label));
        return [
          { key: 'verdict', title: 'Verdict', one: 'verdict', rows: dot('verdict', [['reject', 'Rejected', 'c-never'], ['praise', 'Praised', 'c-always']]) },
          ...(projects.length ? [{ key: 'project', title: 'Projects', one: 'project', rows: projects }] : []),
        ];
      }
      if (this.kind === 'lens') return [{ key: 'runs', title: 'Runs', one: 'time', rows: dot('runs', [['always', 'On every task', 'c-always'], ['fits', 'When it fits', 'c-default']]) }];
      if (this.kind === 'knowledge') return [
        { key: 'domain', title: 'Shelves', one: 'shelf', rows: byDomain() },
        { key: 'confidence', title: 'Confidence', one: 'confidence', rows: dot('confidence', [['high', 'High', 'c-always'], ['medium', 'Medium', 'c-default'], ['low', 'Low', 'c-maybe']]) },
      ];
      const kinds = byDomain();
      return kinds.length ? [{ key: 'domain', title: 'Kind', one: 'kind', rows: kinds }] : [];
    },
    toggle(key, v) { const f = this.f[this.kind]; f[key] = f[key] === v ? '' : v; this.go(false); },
    isOn(key, v) { return this.f[this.kind][key] === v; },
    clearFilters(write = true) { for (const k of Object.keys(this.f[this.kind])) this.f[this.kind][k] = ''; if (write) this.go(false); },

    get shown() {
      const f = this.f[this.kind];
      const list = this.pool.filter((a) => Object.entries(f).every(([k, v]) => !v || this.matches(a, k, v)));
      if (this.kind === 'law') return list.sort((x, y) => (FORCES.indexOf(x.force) - FORCES.indexOf(y.force)) || (y.strength - x.strength) || x.title.localeCompare(y.title));
      if (this.kind === 'case') return list.sort((x, y) => (y.since || '').localeCompare(x.since || '') || x.title.localeCompare(y.title));
      return list.sort((x, y) => x.title.localeCompare(y.title));
    },
    get current() { const s = this.shown; return s.find((a) => a.id === this.sel) || s[0] || null; },
    get listTitle() {
      const f = this.f[this.kind];
      const named = f.domain ? domainLabel(f.domain) : f.project || '';
      const other = Object.entries(f).find(([k, v]) => v && k !== 'domain' && k !== 'project');
      const label = other && this.groups.find((g) => g.key === other[0])?.rows.find((r) => r.v === other[1])?.label;
      return named || label || KIND_TITLE[this.kind];
    },
    get listCount() { return this.listTitle === KIND_TITLE[this.kind] && this.kind !== 'lens' ? String(this.shown.length) : plural(this.shown.length, NOUN[this.kind]); },

    casesOf(law) {
      const ids = new Set((law.links.derived_from || []).filter((id) => this.get(id)?.kind === 'case'));
      for (const a of this.atoms) if (a.kind === 'case' && (a.links.example_of || []).includes(law.id)) ids.add(a.id);
      return [...ids].map((id) => this.get(id)).filter(Boolean);
    },
    citedBy(id) { return this.atoms.filter((a) => a.id !== id && a.kind === 'law' && Object.values(a.links).some((l) => l.includes(id))); },
    quotes(c) { const s = sections(c.body); const q = quotesIn(s.get('verdict', 'said')); return q.length ? q : spokenIn(c.body).slice(0, 2); },
    shownOf(c) { const t = clip(sections(c.body).get('shown'), 140).replace(/\.$/, ''); return t ? t.replace(/:\s+(\w)/, (_, x) => '. ' + x.toUpperCase()) + (t.endsWith('…') ? '' : '.') : ''; },
    lawTaught(c) { return (c.links.example_of || []).map((id) => this.get(id)).filter(Boolean); },

    lawMeta(a) {
      const n = this.casesOf(a).length;
      const info = [a.scope && a.scope !== 'universal' ? scopeLabel(a.scope) : '', n ? plural(n, NOUN.case) : ''].filter(Boolean).join(' · ');
      return info || 'universal';
    },
    itemLine(a) {
      if (a.kind === 'knowledge') return firstSentence(sections(a.body).get('in short') || sections(a.body).intro);
      if (a.kind === 'reference') return firstSentence(sections(a.body).intro || sections(a.body).list[0]?.text);
      return '';
    },
    itemMeta(a) {
      if (a.kind === 'case') { const law = this.lawTaught(a)[0]; return [date(a.since, false), law ? 'taught ' + law.title : ''].filter(Boolean).join(' · '); }
      if (a.kind === 'lens') return `${this.value(a, 'runs') === 'always' ? 'Always' : 'When it fits'} · guards ${plural((a.links.derived_from || []).length, NOUN.law)}`;
      if (a.kind === 'knowledge') return [a.confidence ? a.confidence + ' confidence' : '', (a.sources || []).length ? plural(a.sources.length, ['source', 'sources']) : ''].filter(Boolean).join(' · ');
      const n = this.citedBy(a.id).length;
      return [a.domain || '', n ? `cited by ${plural(n, NOUN.law)}` : ''].filter(Boolean).join(' · ');
    },

    law(a) {
      const s = sections(a.body);
      const cases = this.casesOf(a);
      const rule = cases.length ? s.intro.replace(/\s*\([^()]*["“][^()]*\)\.?\s*$/, '') : s.intro;
      const tags = [
        { t: a.force, cls: a.force === 'never' ? 'never' : a.force === 'spec' ? 'spec' : 'ink' },
        { t: scopeLabel(a.scope), cls: '' },
        a.basis ? { t: BASIS[a.basis] || a.basis, cls: '' } : null,
        a.since ? { t: 'since ' + date(a.since), cls: 'faint' } : null,
        a.status !== 'approved' ? { t: a.status, cls: 'faint' } : null,
      ].filter(Boolean);
      const amendedBy = this.atoms.filter((o) => (o.links.amends || []).includes(a.id)).map((o) => o.id);
      const groups = Object.entries({ ...a.links, amended_by: amendedBy })
        .map(([type, ids]) => [type, type === 'derived_from' ? ids.filter((id) => this.get(id)?.kind !== 'case') : type === 'example_of' ? [] : ids])
        .filter(([, ids]) => ids.length)
        .map(([type, ids]) => ({ title: LINK_NAMES[type] || type, items: ids.map((id) => { const o = this.get(id); return { id, title: o ? o.title : id, badge: o ? (o.kind === 'law' ? o.force : o.kind) : 'other book' }; }) }));
      return {
        tags, rule: inline(rule.replace(/\n/g, ' ')),
        rest: s.list.map((x) => ({ head: x.head, html: md(x.text) })),
        cases: cases.map((c) => ({ id: c.id, quotes: this.quotes(c), ctx: this.shownOf(c) })),
        groups,
      };
    },
    caseView(a) {
      const s = sections(a.body);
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
    lensView(a) {
      const s = sections(a.body);
      const fails = s.get('what failing');
      const said = spokenIn(fails);
      return {
        eyebrow: 'lens · ' + (this.value(a, 'runs') === 'always' ? 'runs on every task' : 'when it fits'),
        intro: md(s.intro), check: md(s.get('how to check')),
        fails: said, failsText: said.length ? '' : md(fails),
        laws: (a.links.derived_from || []).map((id) => this.get(id)).filter(Boolean),
      };
    },
    knowView(a) {
      const s = sections(a.body);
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
    refView(a) {
      const s = sections(a.body);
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
      if (this.mode === 'edit') return `#/edit/${encodeURIComponent(this.edId)}`;
      if (this.mode === 'review') return '#/review' + (this.rv.kind && this.rv.id ? `/${this.rv.kind}/${encodeURIComponent(this.rv.id)}` : '');
      const q = new URLSearchParams(Object.entries(this.f[this.kind]).filter(([, v]) => v)).toString();
      return `#/${SLUG[this.kind]}${this.sel ? '/' + encodeURIComponent(this.sel) : ''}${q ? '?' + q : ''}`;
    },
    get pageTitle() {
      if (this.mode === 'edit') return `Edit ${this.get(this.edId)?.title || ''} · larp`;
      if (this.mode === 'review') { const it = this.rvItem; return `${it ? (it.a || it.f.mine).title + ' · ' : ''}Review · larp`; }
      return `${this.sel && this.current ? this.current.title : this.listTitle} · ${this.book.title}`;
    },
    scrolls() {
      const top = (sel) => document.querySelector(sel)?.scrollTop || 0;
      return { list: top('.list'), body: top('main.body'), queue: top('.queue'), detail: top('.detail, .focus') };
    },
    restoreScroll(saved = {}) {
      this.$nextTick(() => requestAnimationFrame(() => {
        for (const [key, sel] of [['list', '.list'], ['body', 'main.body'], ['queue', '.queue'], ['detail', '.detail, .focus']]) {
          const el = document.querySelector(sel);
          if (el) el.scrollTop = saved[key] || 0;
        }
      }));
    },
    go(push) {
      if (location.hash === this.url) return;
      if (push) {
        history.replaceState({ ...history.state, larp: true, scroll: this.scrolls() }, '');
        history.pushState({ larp: true }, '', this.url);
      } else history.replaceState({ ...history.state, larp: true }, '', this.url);
    },
    nav(e) {
      const link = e.target.closest('a[href^="#/"]');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      history.replaceState({ ...history.state, larp: true, scroll: this.scrolls() }, '');
      history.pushState({ larp: true }, '', link.getAttribute('href'));
      this.route();
      this.restoreScroll({ list: this.scrolls().list, queue: this.scrolls().queue });
    },
    back() {
      if (history.state?.larp && history.length > 1 && this.cameFromHere) return history.back();
      if (this.mode === 'review') this.rv.id = '';
      else this.sel = '';
      this.phoneOpen = false;
      this.go(false);
    },
    route() {
      const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
      const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
      this.search.open = false;
      this.note = '';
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
    get results() {
      const words = this.search.q.toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.length) return [];
      const scored = [];
      for (const a of this.atoms) {
        if (!this.live(a)) continue;
        const t = a.title.toLowerCase(), b = (a.body + ' ' + (a.projects || []).join(' ')).toLowerCase();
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
    get flat() { return this.results.flatMap((g) => g.hits); },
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

    get drafts() { return this.atoms.filter((a) => a.status === 'draft').sort((x, y) => (x.since || '').localeCompare(y.since || '') || x.title.localeCompare(y.title)); },
    get loose() { return this.atoms.filter((a) => a.kind === 'case' && a.status !== 'retired' && !(a.links.example_of || []).length); },
    get fights() {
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
    get waiting() { return this.drafts.length + this.fights.length; },
    get rvItem() {
      const { kind, id } = this.rv;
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
    leaveReview() { this.mode = 'library'; this.phoneOpen = !!this.sel; this.go(true); this.restoreScroll(); },
    draftMeta(a) { const n = (a.links.derived_from || []).length; return [a.kind === 'law' ? a.force || 'no strength' : a.kind, a.kind === 'law' ? scopeLabel(a.scope) : '', n ? plural(n, NOUN.case) : ''].filter(Boolean).join(' · '); },
    draftView(a) {
      const s = sections(a.body);
      const n = (a.links.derived_from || []).length;
      const from = (a.links.derived_from || []).map((id) => this.get(id)).find((c) => c && c.kind === 'case');
      return {
        eyebrow: ['draft ' + a.kind, a.domain, n ? 'from ' + plural(n, NOUN.case) : ''].filter(Boolean).join(' · '),
        rule: md(s.intro), rest: s.list.map((x) => ({ head: x.head, html: md(x.text) })),
        quotes: from ? this.quotes(from) : [], ctx: from ? [(from.projects || [])[0], date(from.since), firstSentence(sections(from.body).get('shown')).replace(/\.$/, '')].filter(Boolean).join(' · ') : '',
      };
    },
    get scopes() {
      const media = Object.keys(this.book.media || {}).slice(0, 3);
      const a = this.rvItem?.a;
      const extra = a && a.scope && a.scope !== 'universal' && !media.includes(a.scope) ? [a.scope] : [];
      return ['universal', ...media, ...extra];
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
      } catch { this.flash('larp is not running. Start it again with larp view.', true); return false; }
      finally { this.busy = false; }
    },
    async setField(a, field, value) {
      if (a[field] === value) return;
      if (await this.act([{ cmd: 'set', args: [a.id, field, value] }], `larp set ${a.id} ${field} ${value}`) === true) a[field] = value;
    },
    async approve(a) {
      if (await this.act([{ cmd: 'approve', args: [a.id] }], `larp approve ${a.id}`) !== true) return;
      a.status = 'approved'; this.rv.decided.push(a.id); this.rv.kind = ''; this.rv.id = ''; this.go(false);
    },
    async retire(a) {
      if (await this.act([{ cmd: 'retire', args: [a.id], reason: 'Not adopted at review.' }], `larp retire ${a.id}`) !== true) return;
      a.status = 'retired'; this.rv.decided.push(a.id); this.rv.kind = ''; this.rv.id = ''; this.go(false);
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
    form: (a) => ({ title: a.title, body: a.body, force: a.force, scope: a.scope || 'universal', basis: a.basis, from: [...(a.links.derived_from || [])] }),
    get edAtom() { return this.get(this.edId); },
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
      const steps = [];
      if (e.title.trim() !== a.title) steps.push({ cmd: 'set', args: [a.id, 'title', e.title.trim()] });
      if (e.body.trim() !== a.body.trim()) steps.push({ cmd: 'set', args: [a.id, 'body', e.body.trim()] });
      for (const f of ['force', 'scope', 'basis']) if (e[f] && e[f] !== (a[f] || (f === 'scope' ? 'universal' : ''))) steps.push({ cmd: 'set', args: [a.id, f, e[f]] });
      const before = a.links.derived_from || [];
      const added = e.from.filter((x) => !before.includes(x)), removed = before.filter((x) => !e.from.includes(x));
      if (added.length) steps.push({ cmd: 'link', args: [a.id, 'derived_from', ...added] });
      if (removed.length) steps.push({ cmd: 'unlink', args: [a.id, 'derived_from', ...removed] });
      if (await this.act(steps, '') !== true) return;
      Object.assign(a, { title: e.title.trim(), body: e.body.trim(), force: e.force, scope: e.scope, basis: e.basis });
      a.links.derived_from = [...e.from];
      this.closeEdit();
    },
    closeEdit() {
      const a = this.edAtom;
      if (this.cameFromHere && history.state?.larp) return history.back();
      if (a && a.status === 'draft') { this.mode = 'review'; this.rv.kind = 'draft'; this.rv.id = a.id; }
      else { this.mode = 'library'; if (a) { this.kind = a.kind; this.sel = a.id; } }
      this.go(false);
    },
    async resolve(f, how) {
      const { mine, theirs } = f;
      const unlink = { cmd: 'unlink', args: [mine.id, 'contradicts', theirs.id] };
      const approve = theirs.status === 'draft' ? [{ cmd: 'approve', args: [theirs.id] }] : [];
      const plans = {
        keep: [[unlink, { cmd: 'retire', args: [theirs.id], reason: `Kept ${mine.title} at review.` }], `larp unlink ${mine.id} contradicts ${theirs.id} && larp retire ${theirs.id}`],
        take: [[unlink, ...approve, { cmd: 'supersede', args: [mine.id, theirs.id] }], `larp unlink ${mine.id} contradicts ${theirs.id} && larp supersede ${mine.id} ${theirs.id}`],
        both: [[unlink, ...approve, { cmd: 'link', args: [theirs.id, 'exception_to', mine.id] }], `larp unlink ${mine.id} contradicts ${theirs.id} && larp link ${theirs.id} exception_to ${mine.id}`],
      };
      const [steps, line] = plans[how];
      if (await this.act(steps, line) !== true) return;
      mine.links.contradicts = mine.links.contradicts.filter((x) => x !== theirs.id);
      theirs.links.contradicts = (theirs.links.contradicts || []).filter((x) => x !== mine.id);
      if (how === 'keep') theirs.status = 'retired';
      else { if (theirs.status === 'draft') theirs.status = 'approved'; if (how === 'take') mine.links.superseded_by = [...(mine.links.superseded_by || []), theirs.id]; }
      this.rv.kind = ''; this.rv.id = ''; this.go(false);
    },
    fightMeta(a) { return [a.force, scopeLabel(a.scope), a.status === 'draft' ? 'draft' : BASIS[a.basis] || ''].filter(Boolean).join(' · '); },

    key(e) {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); this.search.open ? (this.search.open = false) : this.openSearch(); return; }
      if (e.key === 'Escape' && this.mode === 'edit' && !this.search.open) { if (!this.dirty) this.closeEdit(); return; }
      if (e.key === 'Escape') { if (this.search.open) return; else if (this.phoneOpen && innerWidth <= 640) this.back(); else if (this.mode === 'review') this.leaveReview(); return; }
      if (this.mode === 'edit') {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.save(); }
        return;
      }
      if (typing || this.search.open || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); this.openSearch(); return; }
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
