import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { bookTitle } from './shelf.mjs';

const SERVER_SLOT = '<script id="grimlaw-server" type="application/json">null</script>';
export const withServer = (html, server) => html.replace(SERVER_SLOT, () => SERVER_SLOT.replace('null', () => inScript(server)));

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8').replace(/\r\n/g, '\n');
const inline = (p) => read(p).replace(/^import .*\n/gm, '').replace(/^export /gm, '');
const font = (family, file) => `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${readFileSync(here(file)).toString('base64')}) format("woff2");font-weight:100 900;font-display:swap}`;

export const appSource = () => `const { composeBrief, concepts, tagAtoms, problemsIn, closest } = (() => {\n${inline('./book-roles.mjs')}${inline('./search.mjs')}${inline('./brief.mjs')}${inline('./problems.mjs')}return { composeBrief, concepts, tagAtoms, problemsIn, closest };\n})();\n` + read('./view/graph.js') + read('./view/app.js');

const parts = () => ({
  page: read('./view/page.html'),
  style: read('./view/style.css'),
  app: appSource(),
  alpine: read('../assets/vendor/alpine.min.js'),
  icons: JSON.parse(read('./view/icons.json')),
  fonts: font('Inter', '../assets/fonts/inter.woff2') + font('JetBrains Mono', '../assets/fonts/jetbrains-mono.woff2'),
});

export function bookData(book, atoms) {
  const owner = book.config.owner || '';
  const meta = { name: book.name, owner, title: bookTitle(book), domains: book.config.domains || [], media: book.config.media || {}, mediaWithin: book.config.mediaWithin || {}, nerves: book.nerves || {}, leakCheck: book.config.leakCheck || {} };
  return { book: meta, atoms: atoms.map((a) => ({
    id: a.id, kind: a.kind, title: a.title, domain: a.domain || '', status: a.status, since: a.since || '',
    force: a.force || '', scope: a.scope || '', basis: a.basis || '', confidence: a.confidence || '',
    projects: a.projects, keywords: a.keywords, sources: a.sources || [], strength: a.strength || 0,
    path: relative(book.root, a.path), body: a.body, links: a.links,
  })) };
}
const inScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

export function renderView(book, atoms) {
  const { page, style, app, alpine, icons, fonts } = parts();
  const data = bookData(book, atoms), meta = data.book, json = inScript({ ...data, icons });
  const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#E9A23B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons['book-marked']}</svg>`;
  const fill = { TITLE: esc(`${meta.title} · grimlaw`), ICON: `data:image/svg+xml,${encodeURIComponent(mark)}`, FONTS: fonts, STYLE: style, DATA: json, APP: app, ALPINE: alpine };
  return page.replace(/\{\{(TITLE|ICON|FONTS|STYLE|DATA|APP|ALPINE)\}\}/g, (_, k) => fill[k]);
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
