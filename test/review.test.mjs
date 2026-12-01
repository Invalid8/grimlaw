import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/larp.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'larp-review-'));
const env = { ...process.env, XDG_CONFIG_HOME: join(home, 'config') };
const book = join(home, 'b');
const larp = (...args) => execFileSync('node', [BIN, ...args], { cwd: book, env, encoding: 'utf8' });
const fails = (...args) => { try { larp(...args); return null; } catch (e) { return e.stdout + e.stderr; } };
const read = (rel) => readFileSync(join(book, rel), 'utf8');

test('setup', () => {
  execFileSync('node', [BIN, 'init', book, '--owner', 'Ada'], { env, encoding: 'utf8' });
  const p = larp('new', 'law', '--domain', 'motion', 'Calm not springy').trim();
  writeFileSync(p, readFileSync(p, 'utf8').replace(/The rule in one or two sentences\..*/s, 'Sheets and toasts slide in with ease-out and no overshoot; bounce only where something lands.\n'));
  larp('new', 'law', '--domain', 'motion', 'Celebrations bounce');
});

test('review lists drafts; approve needs valid labels', () => {
  assert.match(larp('review'), /Drafts waiting for the owner \(2\)/);
  larp('set', 'motion.calm-not-springy', 'force', 'always');
  assert.match(larp('approve', 'motion.calm-not-springy'), /approved/);
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /status: approved/);
  assert.match(fails('set', 'motion.calm-not-springy', 'force', 'sometimes'), /force must be/);
  assert.match(fails('set', 'motion.calm-not-springy', 'scope', 'kiosk'), /scope must be/);
  larp('set', 'motion.calm-not-springy', 'scope', 'project:Orbit');
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /scope: "project:Orbit"/);
});

test('link mirrors pairs; unlink removes both sides; supersede retires from briefs', () => {
  larp('link', 'motion.celebrations-bounce', 'contradicts', 'motion.calm-not-springy');
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /contradicts: \[motion\.celebrations-bounce\]/);
  assert.match(larp('review'), /Contradictions to resolve/);
  larp('unlink', 'motion.celebrations-bounce', 'contradicts', 'motion.calm-not-springy');
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /contradicts: \[\]/);
  larp('set', 'motion.celebrations-bounce', 'force', 'maybe');
  larp('approve', 'motion.celebrations-bounce');
  larp('supersede', 'motion.celebrations-bounce', 'motion.calm-not-springy');
  assert.match(read('atoms/laws/motion/celebrations-bounce.md'), /superseded_by: \[motion\.calm-not-springy\]/);
  assert.doesNotMatch(larp('brief', 'celebration bounce animation for Orbit'), /motion\.celebrations-bounce/);
  assert.match(fails('link', 'motion.calm-not-springy', 'related', 'motion.nope'), /no atom motion\.nope/);
});

test('retire keeps the atom and records why', () => {
  larp('retire', 'motion.celebrations-bounce', '--reason', 'Replaced by calm-not-springy');
  const t = read('atoms/laws/motion/celebrations-bounce.md');
  assert.match(t, /status: retired/);
  assert.match(t, /## Retired \d{4}-\d\d-\d\d\n\nReplaced by calm-not-springy/);
});

test('distill groups unlinked cases and drafts a law with their quotes', () => {
  larp('capture', '--said', 'the sheet bounces like a toy', '--shown', 'filter sheet sliding up with a spring overshoot', 'Filter sheet spring');
  larp('capture', '--said', 'too bouncy, it should just settle', '--shown', 'toast arriving with a spring overshoot', 'Toast spring');
  larp('capture', '--said', 'the photo is blurry', '--shown', 'hero image upscaled', 'Hero photo');
  const plan = larp('distill');
  assert.match(plan, /calm-not-springy already covers|A new law in the making: 2 cases/);
  larp('set', 'motion.calm-not-springy', 'scope', 'universal');
  const before = readdirSync(join(book, 'atoms/laws/motion')).length;
  larp('distill', '--write', '--domain', 'motion', '--threshold', '0.2');
  const out = larp('review');
  assert.ok(readdirSync(join(book, 'atoms/laws/motion')).length >= before);
  assert.match(out, /Hero photo|Cases not linked|Drafts waiting/);
});

test('distill --all finds laws that say the same thing', () => {
  const p = larp('new', 'law', '--domain', 'motion', '--force', 'always', 'No springy sheets').trim();
  writeFileSync(p, readFileSync(p, 'utf8').replace(/The rule in one or two sentences\..*/s, 'Sheets and toasts slide in with ease-out and no overshoot; no bounce unless something lands.\n'));
  assert.match(larp('distill', '--all'), /motion\.no-springy-sheets[\s\S]*motion\.calm-not-springy|motion\.calm-not-springy[\s\S]*motion\.no-springy-sheets/);
});

test('import turns a rules file into draft laws and cases', () => {
  const rules = join(home, 'CLAUDE.md');
  writeFileSync(rules, [
    '# My rules', '', 'Intro paragraph that is not a rule and should be skipped.', '',
    '## Motion', '', '1. **Fluid over fady.** Things move into place. (Orbit welcome, 2 Mar 2026: "it blinks instead of moving")',
    '2. Never animate a list of choices in; they simply appear.', '',
    '## Words', '', '- **Short and plain.** No eyebrow labels.',
  ].join('\n'));
  assert.match(larp('import', rules), /3 laws and 1 cases found/);
  assert.match(larp('import', rules, '--write'), /Wrote 3 laws \(draft\) and 1 cases/);
  const t = readFileSync(join(book, 'atoms/laws/motion/never-animate-a-list-of-choices-in-they.md'), 'utf8');
  assert.match(t, /force: never/);
  assert.match(t, /status: draft/);
  assert.ok(readdirSync(join(book, 'atoms/cases')).some((f) => f.startsWith('2026-03-02-orbit-welcome')));
});
