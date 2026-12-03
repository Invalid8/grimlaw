import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { look } from '../src/look.mjs';

test('larp look shows a page at phone and desktop sizes, light and dark', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'larp-look-test-')), page = join(dir, 'page.html');
  writeFileSync(page, '<style>body{background:#fff}@media (prefers-color-scheme:dark){body{background:#000}}</style><p>hello');
  let shots;
  try { shots = look(page, { out: join(dir, 'shots') }); } catch (e) { if (/No Chrome/.test(e.message)) return t.skip('no browser on this machine'); throw e; }
  assert.deepEqual(shots.map((p) => basename(p)), ['phone-light.png', 'desktop-light.png', 'phone-dark.png', 'desktop-dark.png']);
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[2]));
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[1]));
});

test('larp look sees screens behind clicks, filled with test data for the look only', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'larp-look-test-')), page = join(dir, 'app.html'), data = join(dir, 'data.json');
  writeFileSync(page, '<body><script>const n=JSON.parse(localStorage.getItem("groups")||"[]").length;document.body.style.background=location.hash==="#/group"&&n?"#f00":"#fff"</script>');
  writeFileSync(data, JSON.stringify({ groups: [{ name: 'Trip' }] }));
  let shots;
  try { shots = look([page, `${page}#/group`], { out: join(dir, 'shots'), storage: data }); } catch (e) { if (/No Chrome/.test(e.message)) return t.skip('no browser on this machine'); throw e; }
  assert.equal(shots.length, 8);
  assert.match(basename(shots[4]), /^2-group-phone-light\.png$/);
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[4]));
  assert.deepEqual(readdirSync(dir).sort(), ['app.html', 'data.json', 'shots']);
});
