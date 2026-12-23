import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-review-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config') };
const book = join(home, 'b');
const grimlaw = (...args) => execFileSync('node', [BIN, ...args], { cwd: book, env, encoding: 'utf8' });
const fails = (...args) => { try { grimlaw(...args); return null; } catch (e) { return e.stdout + e.stderr; } };
const read = (rel) => readFileSync(join(book, rel), 'utf8');

test('setup', () => {
  execFileSync('node', [BIN, 'init', book, '--owner', 'Ada'], { env, encoding: 'utf8' });
  const p = grimlaw('new', 'law', '--domain', 'motion', 'Calm not springy').trim();
  writeFileSync(p, readFileSync(p, 'utf8').replace(/The rule in one or two sentences\..*/s, 'Sheets and toasts slide in with ease-out and no overshoot; bounce only where something lands.\n'));
  grimlaw('new', 'law', '--domain', 'motion', 'Celebrations bounce');
});

test('review lists drafts; approve needs valid labels', () => {
  assert.match(grimlaw('review'), /Drafts waiting for the owner \(2\)/);
  grimlaw('set', 'motion.calm-not-springy', 'force', 'always');
  assert.match(grimlaw('approve', 'motion.calm-not-springy'), /approved/);
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /status: approved/);
  assert.match(fails('set', 'motion.calm-not-springy', 'force', 'sometimes'), /force must be/);
  assert.match(fails('set', 'motion.calm-not-springy', 'scope', 'kiosk'), /scope must be/);
  grimlaw('set', 'motion.calm-not-springy', 'scope', 'project:Orbit');
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /scope: "project:Orbit"/);
});

test('link mirrors pairs; unlink removes both sides; supersede retires from briefs', () => {
  grimlaw('link', 'motion.celebrations-bounce', 'contradicts', 'motion.calm-not-springy');
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /contradicts: \[motion\.celebrations-bounce\]/);
  assert.match(grimlaw('review'), /Contradictions to resolve/);
  grimlaw('unlink', 'motion.celebrations-bounce', 'contradicts', 'motion.calm-not-springy');
  assert.match(read('atoms/laws/motion/calm-not-springy.md'), /contradicts: \[\]/);
  grimlaw('set', 'motion.celebrations-bounce', 'force', 'maybe');
  grimlaw('set', 'motion.celebrations-bounce', 'body', 'A celebration may bounce.');
  grimlaw('approve', 'motion.celebrations-bounce');
  grimlaw('supersede', 'motion.celebrations-bounce', 'motion.calm-not-springy');
  assert.match(read('atoms/laws/motion/celebrations-bounce.md'), /superseded_by: \[motion\.calm-not-springy\]/);
  assert.doesNotMatch(grimlaw('brief', 'celebration bounce animation for Orbit'), /motion\.celebrations-bounce/);
  assert.match(fails('link', 'motion.calm-not-springy', 'related', 'motion.nope'), /no atom motion\.nope/);
});

test('retire keeps the atom and records why', () => {
  grimlaw('retire', 'motion.celebrations-bounce', '--reason', 'Replaced by calm-not-springy');
  const t = read('atoms/laws/motion/celebrations-bounce.md');
  assert.match(t, /status: retired/);
  assert.match(t, /## Retired \d{4}-\d\d-\d\d\n\nReplaced by calm-not-springy/);
});

test('set body rewrites the text and keeps the header', () => {
  assert.match(grimlaw('set', 'motion.celebrations-bounce', 'body', 'Celebrations bounce once.\n\nOnly for real wins.'), /body updated/);
  const t = read('atoms/laws/motion/celebrations-bounce.md');
  assert.match(t, /id: motion\.celebrations-bounce/);
  assert.match(t, /---\n\nCelebrations bounce once\.\n\nOnly for real wins\.\n$/);
});

test('distill groups unlinked cases and drafts a law with their quotes', () => {
  grimlaw('capture', '--said', 'the sheet bounces like a toy', '--shown', 'filter sheet sliding up with a spring overshoot', 'Filter sheet spring');
  grimlaw('capture', '--said', 'too bouncy, it should just settle', '--shown', 'toast arriving with a spring overshoot', 'Toast spring');
  grimlaw('capture', '--said', 'the photo is blurry', '--shown', 'hero image upscaled', 'Hero photo');
  const plan = grimlaw('distill');
  assert.match(plan, /calm-not-springy already covers|A new law in the making: 2 cases/);
  grimlaw('set', 'motion.calm-not-springy', 'scope', 'universal');
  const before = readdirSync(join(book, 'atoms/laws/motion')).length;
  grimlaw('distill', '--write', '--domain', 'motion', '--threshold', '0.2');
  const out = grimlaw('review');
  assert.ok(readdirSync(join(book, 'atoms/laws/motion')).length >= before);
  assert.match(out, /Hero photo|Cases not linked|Drafts waiting/);
});

test('distill --all finds laws that say the same thing', () => {
  const p = grimlaw('new', 'law', '--domain', 'motion', '--force', 'always', 'No springy sheets').trim();
  writeFileSync(p, readFileSync(p, 'utf8').replace(/The rule in one or two sentences\..*/s, 'Sheets and toasts slide in with ease-out and no overshoot; no bounce unless something lands.\n'));
  assert.match(grimlaw('distill', '--all'), /motion\.no-springy-sheets[\s\S]*motion\.calm-not-springy|motion\.calm-not-springy[\s\S]*motion\.no-springy-sheets/);
});

test('import turns a rules file into draft laws and cases', () => {
  const rules = join(home, 'CLAUDE.md');
  writeFileSync(rules, [
    '# My rules', '', 'Intro paragraph that is not a rule and should be skipped.', '',
    '## Motion', '', '1. **Fluid over fady.** Things move into place. (Orbit welcome, 2 Mar 2026: "it blinks instead of moving")',
    '2. Never animate a list of choices in; they simply appear.', '',
    '## Words', '', '- **Short and plain.** No eyebrow labels.',
  ].join('\n'));
  assert.match(grimlaw('import', rules), /3 laws and 1 cases found/);
  assert.match(grimlaw('import', rules, '--write'), /Wrote 3 laws \(draft\) and 1 cases/);
  const t = readFileSync(join(book, 'atoms/laws/motion/never-animate-a-list-of-choices-in-they.md'), 'utf8');
  assert.match(t, /force: never/);
  assert.match(t, /status: draft/);
  assert.ok(readdirSync(join(book, 'atoms/cases')).some((f) => f.startsWith('2026-03-02-orbit-welcome')));
});

test('absorb takes a skill in as drafts, links overlaps and flags clashes', () => {
  const p = grimlaw('new', 'law', '--domain', 'motion', '--force', 'never', 'No bouncy buttons').trim();
  writeFileSync(p, readFileSync(p, 'utf8').replace('status: draft', 'status: approved').replace(/The rule in one or two sentences\..*/s, 'Buttons never bounce or wobble when pressed; a press answers with a quick, calm change.\n'));
  const skill = join(home, 'skill');
  execFileSync('mkdir', ['-p', skill]);
  writeFileSync(join(skill, 'SKILL.md'), ['---', 'name: playful-ui', 'description: Make interfaces feel playful.', '---', '', '# Playful UI', '', '1. **Always bounce buttons.** Buttons bounce and wobble when pressed for a playful feel.', '2. **Use a warm palette.** Pick warm colours for backgrounds.', ''].join('\n'));
  const dry = grimlaw('absorb', skill);
  assert.match(dry, /Skill "playful-ui": 2 rules/);
  assert.match(dry, /MAY CLASH\s+Always bounce buttons[\s\S]*motion\.no-bouncy-buttons/);
  grimlaw('absorb', skill, '--write');
  const t = readFileSync(join(book, 'atoms/laws/playful-ui/always-bounce-buttons.md'), 'utf8');
  assert.match(t, /status: draft/);
  assert.match(t, /keywords: \[absorbed, "skill:playful-ui"\]/);
  assert.match(t, /contradicts: \[motion\.no-bouncy-buttons\]/);
  assert.match(t, /derived_from: \[ref\.skill-playful-ui\]/);
  assert.match(grimlaw('review'), /Contradictions to resolve/);
});

test('approve and retire take numbers from the last review', () => {
  grimlaw('new', 'law', '--domain', 'words', '--force', 'always', 'Plain words first');
  grimlaw('new', 'law', '--domain', 'words', '--force', 'never', 'No eyebrow labels');
  grimlaw('set', 'words.plain-words-first', 'body', 'Say it the way people talk.');
  const list = grimlaw('review', '--list');
  const n = (title) => list.match(new RegExp(`(\\d+)\\. \\[[^\\]]+\\] ${title}`))[1];
  grimlaw('approve', n('Plain words first'));
  grimlaw('retire', n('No eyebrow labels'));
  assert.match(read('atoms/laws/words/plain-words-first.md'), /status: approved/);
  assert.match(read('atoms/laws/words/no-eyebrow-labels.md'), /status: retired/);
  assert.match(fails('approve', '99'), /no item 99/);
});
