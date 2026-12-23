import { readFileSync } from 'node:fs';
import { slugify } from './book.mjs';

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
export function findDates(text) {
  const out = [];
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push({ at: m.index, iso: `${m[1]}-${m[2]}-${m[3]}`, raw: m[0] });
  for (const m of text.matchAll(/\b(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{4})\b/gi)) out.push({ at: m.index, iso: `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(m[1])}`, raw: m[0] });
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2}),? (\d{4})\b/gi)) out.push({ at: m.index, iso: `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(m[2])}`, raw: m[0] });
  return out.sort((a, b) => a.at - b.at);
}
export function guessForce(title, body = '') {
  const lead = `${title}. ${body}`.toLowerCase().slice(0, 90);
  if (/^(never|don't|do not|no |avoid|stop )/.test(title.toLowerCase()) || /\b(never|must not|mustn't|do not|don't)\b/.test(title.toLowerCase())) return 'never';
  if (/\b(always|must|every|required)\b/.test(title.toLowerCase())) return 'always';
  if (/\b(consider|maybe|might|optionally|are welcome|is welcome)\b/.test(lead)) return 'maybe';
  if (/\b(never|must not)\b/.test(lead)) return 'never';
  if (/\b(always|must)\b/.test(lead)) return 'always';
  return 'default';
}
const quotesIn = (s) => [...s.matchAll(/"([^"\n]{2,})"|“([^”\n]{2,})”/g)].map((q) => q[1] || q[2]);

// Split a markdown rules file into items. Headings become domains; list items and standalone
// paragraphs become laws; a bold lead ("**Title.** body") or the first sentence becomes the title.
// Dated parentheticals that quote someone become cases.
export const readText = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
export const importRules = (path, opts) => rulesIn(readText(path), opts);
export function rulesIn(text, { domain: fixedDomain } = {}) {
  const src = text.replace(/<!-- grimlaw:start[\s\S]*?<!-- grimlaw:end -->/, '').replace(/```[\s\S]*?```/g, '');
  const items = [];
  let domain = fixedDomain || 'general', cur = null;
  const flush = () => { if (cur && cur.text.trim()) items.push(cur); cur = null; };
  for (const line of src.split('\n')) {
    const h = line.match(/^#{1,4}\s+(.+?)\s*#*$/);
    if (h) { flush(); if (!fixedDomain) domain = slugify(h[1].replace(/^\d+[.)]\s*/, '').split(/[:—–-]/)[0]).split('-').slice(0, 3).join('-') || 'general'; continue; }
    const li = line.match(/^\s{0,3}(?:[-*+]|\d+[a-z]?[.)])\s+(.*)$/);
    if (li) { flush(); cur = { domain, text: li[1] }; continue; }
    if (!line.trim()) { if (cur && !cur.list) flush(); continue; }
    if (cur) cur.text += ' ' + line.trim();
    else cur = { domain, text: line.trim(), para: true };
  }
  flush();
  const hasList = items.some((it) => !it.para);
  const laws = [], cases = [];
  for (const it of items) {
    if (hasList && it.para) continue;
    let text = it.text.trim();
    if (it.para && text.length < 60 && !/[.!?]$/.test(text)) continue;
    let title;
    const bold = text.match(/^\*\*(.+?)\*\*[.:]?\s*(.*)$/);
    if (bold) { title = bold[1].replace(/[\s.,;:]+$/, ''); text = bold[2] || bold[1]; }
    else title = (text.match(/^(.{8,110}?)[.!?](\s|$)/)?.[1] || text.slice(0, 80)).replace(/[*_`]/g, '');
    const body = text.replace(/\*\*(.+?)\*\*/g, '$1');
    const dates = findDates(body);
    const law = { domain: it.domain, title, body, force: guessForce(title, body), since: dates[0]?.iso || null, cases: [] };
    for (const m of body.matchAll(/\(([^()]*)\)/g)) {
      const note = m[1], d = findDates(note)[0], qs = quotesIn(note);
      if (!d || !qs.length) continue;
      const context = note.slice(0, d.at - 0).split(/[,:;]/)[0].trim() || note.split(/[,:;]/)[0].trim();
      const c = { date: d.iso, context: context.replace(d.raw, '').trim() || 'session', quotes: qs, shown: note.replace(/"[^"\n]+"|“[^”\n]+”/g, '').replace(/\s*([,;:])(\s*[,;:.])+/g, '$1').replace(/[\s,;:.]+$/, '').replace(/\s{2,}/g, ' ').trim() };
      law.cases.push(c);
      cases.push(c);
    }
    laws.push(law);
  }
  return { laws, cases };
}
