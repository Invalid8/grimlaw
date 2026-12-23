import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { look } from '../src/look.mjs';

test('grimlaw look shows a page at phone and desktop sizes, light and dark', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'grimlaw-look-test-')), page = join(dir, 'page.html');
  writeFileSync(page, '<style>body{background:#fff}@media (prefers-color-scheme:dark){body{background:#000}}</style><p>hello');
  let shots;
  try { shots = await look(page, { out: join(dir, 'shots') }); } catch (e) { if (/No Chrome/.test(e.message)) return t.skip('no browser on this machine'); throw e; }
  assert.deepEqual(shots.map((p) => basename(p)), ['phone-light.png', 'desktop-light.png', 'phone-dark.png', 'desktop-dark.png']);
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[2]));
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[1]));
});

test('grimlaw look sees screens behind clicks, filled with test data for the look only', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'grimlaw-look-test-')), page = join(dir, 'app.html'), data = join(dir, 'data.json');
  writeFileSync(page, '<body><script>const n=JSON.parse(localStorage.getItem("groups")||"[]").length;document.body.style.background=location.hash==="#/group"&&n?"#f00":"#fff"</script>');
  writeFileSync(data, JSON.stringify({ groups: [{ name: 'Trip' }] }));
  let shots;
  try { shots = await look([page, `${page}#/group`], { out: join(dir, 'shots'), storage: data }); } catch (e) { if (/No Chrome/.test(e.message)) return t.skip('no browser on this machine'); throw e; }
  assert.equal(shots.length, 8);
  assert.match(basename(shots[4]), /^2-group-phone-light\.png$/);
  assert.notDeepEqual(readFileSync(shots[0]), readFileSync(shots[4]));
  assert.deepEqual(readdirSync(dir).sort(), ['app.html', 'data.json', 'shots']);
});

test('a phone screenshot is a phone, as long as the page, and a page that is not there is an error', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'grimlaw-look-test-')), page = join(dir, 'page.html');
  writeFileSync(page, '<meta name="viewport" content="width=device-width"><body style="margin:0;height:2000px"><script>document.body.style.background = innerWidth === 390 ? "#0f0" : "#f00"</script>');
  let shots;
  try { shots = await look(page, { out: join(dir, 'shots') }); } catch (e) { if (/No Chrome/.test(e.message)) return t.skip('no browser on this machine'); throw e; }
  const size = (file) => { const png = readFileSync(file); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };
  assert.deepEqual(size(shots[0]), [390, 2000]);
  assert.deepEqual(size(shots[1]), [1440, 2000]);
  await assert.rejects(look('http://127.0.0.1:9/', { out: join(dir, 'none') }), /Could not open/);
});

test('a browser that never answers is an error, not an endless wait', { skip: process.platform === 'win32' && 'needs a shell script as the browser' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'grimlaw-look-test-')), silent = join(dir, 'browser');
  writeFileSync(silent, '#!/bin/sh\nexec sleep 60\n');
  chmodSync(silent, 0o755);
  process.env.GRIMLAW_BROWSER = silent;
  try { await assert.rejects(look(join(dir, 'page.html'), { out: join(dir, 'shots'), patience: 300 }), /never answered/); } finally { delete process.env.GRIMLAW_BROWSER; }
});
