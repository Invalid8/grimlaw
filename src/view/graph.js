const LAYER_OF = { law: 'laws', case: 'cases', lens: 'lenses' };
const TURN = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5));
const nodeSize = (cases) => Math.min(10.7, 3.2 + cases * 1.5);

const CASE = 2.6;

function settle(laws, cases) {
  const dots = [...laws.map((l) => ({ ...l, kind: 'law', r: nodeSize(l.cases) })), ...cases.map((c) => ({ ...c, kind: 'case', r: CASE }))];
  const index = new Map(dots.map((d, i) => [d.id, i]));
  laws.forEach((_, i) => { dots[i].x = 13 * Math.sqrt(i) * Math.cos(i * GOLDEN); dots[i].y = 13 * Math.sqrt(i) * Math.sin(i * GOLDEN); });
  const springs = cases.flatMap((c) => c.laws.filter((id) => index.has(id)).map((id) => [index.get(c.id), index.get(id)]));
  const degree = dots.map(() => 0);
  for (const [a, b] of springs) { degree[a]++; degree[b]++; }
  cases.forEach((c, i) => {
    const d = dots[laws.length + i], law = dots[index.get(c.laws[0])], out = Math.atan2(law.y, law.x) + i * GOLDEN;
    d.x = law.x + (law.r + 9) * Math.cos(out); d.y = law.y + (law.r + 9) * Math.sin(out);
  });
  for (const d of dots) d.vx = d.vy = 0;
  const ticks = 90;
  for (let t = 0; t < ticks; t++) {
    const heat = 1 - t / ticks;
    for (const [i, j] of springs) {
      const a = dots[i], b = dots[j], dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || 1;
      const pull = (far - a.r - b.r - 7) / far * heat / Math.min(degree[i], degree[j]), share = degree[i] / (degree[i] + degree[j]);
      b.vx -= dx * pull * share; b.vy -= dy * pull * share; a.vx += dx * pull * (1 - share); a.vy += dy * pull * (1 - share);
    }
    for (const d of dots) { d.vx -= d.x * .03 * heat; d.vy -= d.y * .03 * heat; d.x += d.vx *= .55; d.y += d.vy *= .55; }
    for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
      const a = dots[i], b = dots[j], dx = b.x - a.x || .01, dy = b.y - a.y, need = a.r + b.r + 4.5;
      if (Math.abs(dx) >= need || Math.abs(dy) >= need) continue;
      const far = Math.hypot(dx, dy);
      if (far >= need) continue;
      const push = (need - far) / far, give = a.r / (a.r + b.r);
      a.x -= dx * push * (1 - give); a.y -= dy * push * (1 - give); b.x += dx * push * give; b.y += dy * push * give;
    }
  }
  return { dots, r: Math.max(16, ...dots.map((d) => Math.hypot(d.x, d.y) + d.r)) };
}

function bundle(a, b, inner) {
  const path = new Path2D();
  path.moveTo(a.x, a.y);
  if (a.domain === b.domain) { path.lineTo(b.x, b.y); return path; }
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const toward = (n) => n.kind === 'lens' ? { x: n.x * 1.9, y: n.y * 1.9 } : { x: n.hub.x * .5, y: n.hub.y * .5 };
  const c = lerp(lerp(a, b, 1 / 3), toward(a), .85), d = lerp(lerp(a, b, 2 / 3), toward(b), .85);
  if (a.kind !== 'lens' && b.kind !== 'lens') {
    const mx = (a.x + b.x) / 8 + (c.x + d.x) * .375, my = (a.y + b.y) / 8 + (c.y + d.y) * .375, off = Math.hypot(mx, my), clear = inner + 26;
    if (off < clear) {
      const side = off > 1 ? { x: mx / off, y: my / off } : { x: (a.y - b.y) / Math.hypot(a.x - b.x, a.y - b.y), y: (b.x - a.x) / Math.hypot(a.x - b.x, a.y - b.y) }, push = (clear - off) / .75;
      c.x += side.x * push; c.y += side.y * push; d.x += side.x * push; d.y += side.y * push;
    }
  }
  path.bezierCurveTo(c.x, c.y, d.x, d.y, b.x, b.y);
  return path;
}

function settleDomains({ domains, cases }) {
  const home = new Map(domains.flatMap((d) => d.laws.map((l) => [l.id, d.domain])));
  return domains.map(({ domain, laws }) => ({ domain, ...settle(laws, cases.filter((c) => home.get(c.laws[0]) === domain)) }));
}

function layoutGraph(settled, { lenses, edges }, aspect) {
  const clusters = settled.map((c) => ({ ...c }));
  const room = clusters.map((c) => c.r * 2 + 46);
  const total = room.reduce((a, b) => a + b, 0);
  const steps = 720, at = (i) => [aspect * Math.sin(i / steps * TURN), -Math.cos(i / steps * TURN)];
  const along = [0];
  for (let i = 1; i <= steps; i++) { const [x, y] = at(i), [px, py] = at(i - 1); along.push(along[i - 1] + Math.hypot(x - px, y - py)); }
  const ring = Math.max(170, total / along[steps]);
  let used = -(room[0] || 0) / 2, step = 0;
  const nodes = [];
  clusters.forEach((c, i) => {
    const want = ((used + room[i] / 2) / total) * along[steps];
    while (step < steps && along[step] < want) step++;
    used += room[i];
    const [x, y] = at(step);
    c.x = x * ring; c.y = y * ring;
    c.labelY = c.y > ring * .3 ? c.y + c.r + 16 : c.y - c.r - 16;
    for (const d of c.dots) nodes.push({ ...d, hub: c, domain: c.domain, x: c.x + d.x, y: c.y + d.y });
  });
  const lensRing = Math.max(30, lenses.length * 22 / TURN);
  const spot = new Map(nodes.map((n) => [n.id, n])), facing = new Map(lenses.map((l) => [l.id, { x: 0, y: 0 }]));
  for (const [from, to] of edges) if (facing.has(from)) { const f = facing.get(from), n = spot.get(to), far = Math.hypot(n.x, n.y); f.x += n.x / far; f.y += n.y / far; }
  const bearing = (l) => { const f = facing.get(l.id); return (Math.atan2(f.x, -f.y) + TURN) % TURN; };
  const turned = [...lenses].sort((a, b) => bearing(a) - bearing(b));
  turned.forEach((l, i) => nodes.push({ ...l, kind: 'lens', r: 5, x: lensRing * Math.sin(i / lenses.length * TURN), y: -lensRing * Math.cos(i / lenses.length * TURN) }));
  const xs = clusters.flatMap((c) => [c.x - Math.max(c.r, 44), c.x + Math.max(c.r, 44)]), ys = clusters.flatMap((c) => [c.y - c.r, c.y + c.r, c.labelY - 8, c.labelY + 8]);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const lines = edges.map(([from, to]) => { const a = byId.get(from), b = byId.get(to); return { a, b, path: bundle(a, b, lensRing) }; });
  return { nodes, byId, lines, clusters, lensCount: lenses.length, lensRing, box: xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [-200, -200, 200, 200] };
}

function createGraph(canvas, { onPick, onHover, onMove }) {
  const ctx = canvas.getContext('2d');
  let data, settled, model, w = 0, h = 0, view = { x: 0, y: 0, k: 1 }, fitted = 1, touched = false, frame = 0;
  let state = { selected: '', hover: '', layers: {}, anchor: null };
  const size = () => Math.pow(view.k / fitted, -.4);
  const toScreen = (p) => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y });
  const schedule = () => { frame ||= requestAnimationFrame(() => { frame = 0; draw(); }); };

  function fit() {
    const [x0, y0, x1, y1] = model.box, [side, top, bottom] = w > 640 ? [40, 62, 34] : [12, 64, 64];
    view.k = fitted = Math.min(1.5, (w - side * 2) / (x1 - x0), (h - top - bottom) / (y1 - y0));
    view.x = w / 2 - (x0 + x1) / 2 * view.k;
    view.y = top + (h - top - bottom) / 2 - (y0 + y1) / 2 * view.k;
    touched = false;
    moved();
  }
  function moved() { onMove({ zoom: Math.round(view.k / fitted * 100) }); schedule(); }
  function zoomAt(factor, x = w / 2, y = h / 2) {
    const k = Math.max(fitted * .5, Math.min(fitted * 10, view.k * factor)), f = k / view.k;
    view = { k, x: x - (x - view.x) * f, y: y - (y - view.y) * f };
    touched = true;
    moved();
  }
  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || (box.width === w && box.height === h)) return;
    w = box.width; h = box.height;
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    build();
  }
  function build() {
    if (!data || !w) return;
    settled ||= settleDomains(data);
    model = layoutGraph(settled, data, Math.max(.62, Math.min(1.45, w / h * .88)));
    if (touched) moved(); else fit();
  }

  function draw() {
    if (!model || !w) return;
    const css = getComputedStyle(canvas), color = (name) => css.getPropertyValue('--' + name).trim();
    const ink = color('ink'), faint = color('faint'), muted = color('muted'), fills = { never: color('never'), always: ink, default: muted, maybe: faint, spec: color('spec') };
    const { layers, selected, hover, anchor } = state, dpr = devicePixelRatio || 1, { nodes, byId, clusters, lines } = model;
    const shows = (n) => n && layers[LAYER_OF[n.kind]], focus = hover || selected, me = byId.get(selected);
    const near = new Set(shows(byId.get(focus)) ? data.near[focus] : []), fade = near.size || shows(byId.get(focus)) ? .28 : 1;
    const s = size(), line = (a, b) => { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
    ctx.lineWidth = 1 / view.k;

    if (layers.links) {
      const weight = { law: .75, case: .7, lens: .42 };
      ctx.strokeStyle = color('ghost');
      for (const l of lines) if (shows(l.a) && shows(l.b)) { ctx.globalAlpha = weight[l.a.kind] * (fade < 1 ? .5 : 1); ctx.stroke(l.path); }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.25 / view.k;
      if (fade < 1) for (const l of lines) if ((l.a.id === focus || l.b.id === focus) && shows(l.a) && shows(l.b)) ctx.stroke(l.path);
    }
    if (layers.lenses && model.lensCount) {
      const clear = ctx.createRadialGradient(0, 0, model.lensRing * .55, 0, 0, model.lensRing);
      clear.addColorStop(0, '#000'); clear.addColorStop(1, '#0000');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = clear;
      ctx.beginPath(); ctx.arc(0, 0, model.lensRing, 0, TURN); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    const ring = (n, r) => { ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, TURN); ctx.stroke(); };
    for (const n of nodes) {
      if (!shows(n)) continue;
      const lit = n.id === selected || n.id === focus || near.has(n.id);
      ctx.globalAlpha = lit ? 1 : fade < 1 ? fade : .9;
      if (n.kind === 'lens') {
        ctx.lineWidth = 1.5 / view.k;
        ctx.strokeStyle = lit || n.always ? ink : muted;
        ctx.fillStyle = lit ? ink : color('bg');
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * s, 0, TURN);
        ctx.save(); ctx.globalAlpha = 1; ctx.fill(); ctx.restore();
        ctx.stroke();
      } else {
        ctx.fillStyle = n.kind === 'case' ? (lit && fade < 1 ? color('accent') : faint) : fills[n.force] || muted;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * s, 0, TURN); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5 / view.k;
    if (shows(me)) ring(me, me.r * s + 5 / view.k * fitted);
    if (hover !== selected && shows(byId.get(hover))) { ctx.lineWidth = 1 / view.k; ring(byId.get(hover), byId.get(hover).r * s + 4 / view.k * fitted); }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mono = color('mono'), sans = color('sans');
    ctx.font = `400 11px ${mono}`;
    ctx.letterSpacing = '.4px';
    if (layers.laws) for (const c of clusters) { const p = toScreen({ x: c.x, y: c.labelY }); ctx.fillStyle = byId.get(focus)?.domain === c.domain ? ink : faint; ctx.fillText(c.domain.toUpperCase(), p.x, p.y); }
    if (layers.lenses && model.lensCount) {
      const p = toScreen({ x: 0, y: 0 });
      ctx.fillStyle = faint; ctx.fillText('LENSES', p.x, p.y + 11);
      ctx.fillStyle = ink; ctx.letterSpacing = '0px'; ctx.font = `400 18px ${mono}`; ctx.fillText(String(model.lensCount), p.x, p.y - 7);
    }
    ctx.letterSpacing = '0px';
    if (view.k > fitted * 1.7) names(nodes.filter((n) => n.hub && shows(n)), ink, muted, color('bg'), sans, near, s);
    if (shows(me)) {
      const p = toScreen(me), edge = me.r * s * view.k + 5 * fitted;
      if (anchor) {
        const left = anchor.x + anchor.w < p.x, x = left ? anchor.x + anchor.w : anchor.x, y = Math.max(anchor.y + 24, Math.min(anchor.y + anchor.h - 24, p.y)), d = Math.hypot(x - p.x, y - p.y);
        if (d > edge && (left || anchor.x > p.x)) { ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); line({ x, y }, { x: p.x + (x - p.x) / d * edge, y: p.y + (y - p.y) / d * edge }); ctx.stroke(); ctx.setLineDash([]); }
        ctx.font = `600 13px ${sans}`;
        ctx.textAlign = left ? 'left' : 'right';
        ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = color('bg'); ctx.fillStyle = ink;
        const tx = p.x + (left ? edge + 8 : -edge - 8);
        ctx.strokeText(me.title, tx, p.y); ctx.fillText(me.title, tx, p.y);
      }
    }
  }

  function names(shown, ink, muted, bg, sans, near, s) {
    const dots = shown.map((n) => ({ n, ...toScreen(n), r: n.r * s * view.k })).filter((d) => d.x > -120 && d.x < w + 120 && d.y > -40 && d.y < h + 40);
    const taken = [];
    ctx.font = `500 11px ${sans}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = bg;
    for (const d of dots.filter((d) => d.n.kind === 'law' && d.n.id !== state.selected).sort((a, b) => near.has(b.n.id) - near.has(a.n.id) || b.r - a.r)) {
      const title = d.n.title.length > 32 ? d.n.title.slice(0, 31).trimEnd() + '…' : d.n.title, half = ctx.measureText(title).width / 2, y = d.y + d.r + 11;
      if (taken.some((t) => Math.abs(t.x - d.x) < t.half + half + 8 && Math.abs(t.y - y) < 15)) continue;
      if (dots.some((o) => o !== d && Math.abs(o.x - d.x) < half + o.r && Math.abs(o.y - y) < 7 + o.r)) continue;
      taken.push({ x: d.x, y, half });
      ctx.fillStyle = near.has(d.n.id) ? ink : muted;
      ctx.strokeText(title, d.x, y); ctx.fillText(title, d.x, y);
    }
  }
  function hit(x, y, slop) {
    let best = null, least = Infinity;
    for (const n of model?.nodes || []) {
      if (!state.layers[LAYER_OF[n.kind]]) continue;
      const p = toScreen(n), d = Math.hypot(p.x - x, p.y - y) - n.r * size() * view.k;
      if (d < slop && d < least) { best = n; least = d; }
    }
    return best;
  }
  function hoverAt(n) {
    if ((n?.id || '') === state.hover) return;
    state.hover = n?.id || '';
    canvas.style.cursor = n ? 'pointer' : '';
    onHover(n && { id: n.id, ...toScreen(n), r: n.r * size() * view.k, w, h });
    schedule();
  }

  const fingers = new Map();
  let travelled = 0;
  const point = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    if (!fingers.size) travelled = 0;
    fingers.set(e.pointerId, point(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = point(e), was = fingers.get(e.pointerId);
    if (!was) { if (e.pointerType === 'mouse') hoverAt(hit(p.x, p.y, 5)); return; }
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    travelled += Math.hypot(p.x - was.x, p.y - was.y);
    fingers.set(e.pointerId, p);
    if (other) return zoomAt(Math.hypot(p.x - other.x, p.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (p.x + other.x) / 2, (p.y + other.y) / 2);
    if (travelled < 4) return;
    hoverAt(null);
    view.x += p.x - was.x; view.y += p.y - was.y;
    touched = true;
    moved();
  });
  const release = (e) => {
    const p = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (p && e.type === 'pointerup' && !fingers.size && travelled < 4) onPick(hit(p.x, p.y, e.pointerType === 'mouse' ? 5 : 18)?.id || '');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => hoverAt(null));
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const p = point(e); hoverAt(null); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? .01 : .0015)), p.x, p.y); }, { passive: false });
  new ResizeObserver(resize).observe(canvas);
  matchMedia('(prefers-color-scheme:light)').addEventListener('change', schedule);
  document.fonts.ready.then(schedule);

  return {
    setData(next) { if (next === data) return; data = next; settled = null; build(); },
    set(patch) { Object.assign(state, patch); schedule(); },
    place(id) { resize(); const n = model?.byId.get(id); return n && { ...toScreen(n), r: n.r * size() * view.k + 5 * fitted, w, h }; },
    reveal(id, bottom) {
      const n = model?.byId.get(id), y = n && toScreen(n).y, space = h - bottom;
      if (!n || (y > 70 && y < space - 24)) return;
      view.y += 70 + (space - 70) / 2 - y;
      touched = true;
      moved();
    },
    zoom: zoomAt,
    fit,
  };
}
