import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseAtom, parseHeader, serialise } from '../src/book.mjs';

const dir = mkdtempSync(join(tmpdir(), 'larp-parse-'));
const write = (name, text) => { const p = join(dir, name); writeFileSync(p, text); return p; };

test('scalars: plain, quoted, colons, hashes and unicode', () => {
  const h = parseHeader([
    'title: "Editor bars: history on the left"',
    "quote: 'it''s fine'",
    'plain: Fluid over fady # a comment',
    'hash: "#2563EB is the accent"',
    'unicode: Naïve — “curly” café ✓',
  ].join('\n'));
  assert.equal(h.title, 'Editor bars: history on the left');
  assert.equal(h.quote, "it's fine");
  assert.equal(h.plain, 'Fluid over fady');
  assert.equal(h.hash, '#2563EB is the accent');
  assert.equal(h.unicode, 'Naïve — “curly” café ✓');
});

test('lists: inline with quoted commas, empty, and block lists', () => {
  const h = parseHeader([
    'projects: [Paper Lantern, "Acme, Inc", \'O\'\'Neil\']',
    'keywords: []',
    'sources:',
    '  - https://example.com/a?b=1#frag',
    '  - "second: source"',
  ].join('\n'));
  assert.deepEqual(h.projects, ['Paper Lantern', 'Acme, Inc', "O'Neil"]);
  assert.deepEqual(h.keywords, []);
  assert.deepEqual(h.sources, ['https://example.com/a?b=1#frag', 'second: source']);
});

test('nested links map, with empty and missing entries', () => {
  const h = parseHeader('links:\n  derived_from: [case.a, case.b]\n  related: []\n  supersedes:\n');
  assert.deepEqual(h.links, { derived_from: ['case.a', 'case.b'], related: [], supersedes: [] });
});

test('bad lines say where they are', () => {
  assert.throws(() => parseHeader('title Fluid'), /can't read line 1/);
  assert.throws(() => parseHeader('projects: [a, "b'), /unclosed/);
});

test('atoms: CRLF, BOM, no body, missing link types filled in', () => {
  const p = write('crlf.md', '﻿---\r\nid: x.one\r\nkind: law\r\ntitle: One\r\nstatus: draft\r\n---\r\n');
  const a = parseAtom(p);
  assert.equal(a.id, 'x.one');
  assert.equal(a.body, '');
  assert.deepEqual(a.links.superseded_by, []);
});

test('serialise → parse round-trips awkward values', () => {
  const atom = {
    id: 'screens.editor-bars', kind: 'law', title: 'Toolbar: undo on the left, settings one click away', domain: 'screens',
    status: 'approved', since: '2026-11-11', keywords: ['example-values'], projects: ['Comet Studio', 'Acme, Inc'],
    force: 'default', scope: 'project:Comet Studio', basis: 'taste', sources: ['https://a.example/x#y'],
    links: { derived_from: ['case.2026-11-11-comet-studio-editor-bar'], related: [], supersedes: [], superseded_by: [], amends: [], exception_to: [], contradicts: [], example_of: [] },
    body: 'Undo and redo sit beside Back.\n\n> "you don\'t need to complete the file name"',
  };
  const back = parseAtom(write('rt.md', serialise(atom)));
  for (const k of ['id', 'kind', 'title', 'domain', 'status', 'since', 'keywords', 'projects', 'force', 'scope', 'basis', 'sources', 'body']) assert.deepEqual(back[k], atom[k], k);
  assert.deepEqual(back.links.derived_from, atom.links.derived_from);
  assert.equal(serialise(back), serialise(atom));
});
