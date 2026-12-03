import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { look } from '../src/look.mjs';

test('larp look shows a page at phone and desktop sizes, light and dark', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'larp-look-test-')), page = join(dir, 'page.html');
  writeFileSync(page, '<style>body{background:#fff}@media (prefers-color-scheme:dark){body{background:#000}}</style><p>hello');
  let shots;
  try { shots = look(page, join(dir, 'shots')); } catch (e) { if (/No Chrome/.test(e.message)) return t.skip('no browser on this machine'); throw e; }
  assert.deepEqual(shots.map((p) => basename(p)), ['phone-light.png', 'desktop-light.png', 'phone-dark.png', 'desktop-dark.png']);
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[2]));
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[1]));
});
