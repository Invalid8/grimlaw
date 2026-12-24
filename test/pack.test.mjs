import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'grimlaw-pack-'));
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', XDG_CONFIG_HOME: join(home, 'config'), XDG_DATA_HOME: join(home, 'data'), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const grimlaw = (cwd, ...args) => execFileSync('node', [BIN, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fails = (cwd, ...args) => { try { grimlaw(cwd, ...args); return ''; } catch (e) { return e.stdout + e.stderr; } };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, stdio: 'ignore' });
const mine = join(home, 'mine'), pack = join(home, 'motion-school'), reader = join(home, 'reader');
const filesIn = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.name === '.git' ? [] : d.isDirectory() ? filesIn(join(dir, d.name)) : [join(dir, d.name)]));

function law(title, body, { domain = 'motion', scope = 'universal', force = 'always' } = {}) {
  const path = grimlaw(mine, 'new', 'law', '--domain', domain, '--scope', scope, '--force', force, title).trim(), id = readFileSync(path, 'utf8').match(/^id: (.+)$/m)[1];
  grimlaw(mine, 'set', id, 'body', body);
  grimlaw(mine, 'approve', id);
  return id;
}

test('a pack holds the general rules and nothing private', () => {
  grimlaw(home, 'init', mine, '--owner', 'Ada Byron');
  grimlaw(mine, 'capture', '--said', 'this wobbles like jelly', '--shown', 'Orbit checkout', '--project', 'Orbit', 'Wobbly sheet');
  law('Sheets never bounce', 'They ease out and stop. Saying "wobbles like jelly" once is enough. I told them twice. (Orbit checkout, 2 Nov 2026: "this wobbles like jelly".) Keep it under 300 ms (about 18 frames).', { force: 'never' });
  law('Answer a press at once', 'The press shows on the frame it happens, and "Continue" never waits.');
  law('Orbit buttons are round', 'Always round.');
  law('The accent is loud', 'Use #FF5500 for it everywhere.');
  law('Ask for help', 'Write to ada@example.com about it.');
  law('Orbit is orange', 'Orange, always.', { scope: 'project:Orbit', force: 'spec' });
  law('Orbit lists settle', 'They stop on a whole row.');
  grimlaw(mine, 'set', 'motion.orbit-lists-settle', 'title', 'Lists settle');
  const book = JSON.parse(readFileSync(join(mine, 'grimlaw.json'), 'utf8'));
  book.media.web.push('orbit checkout');
  writeFileSync(join(mine, 'grimlaw.json'), JSON.stringify(book));
  law('Say it short', 'One idea in each line of text.', { domain: 'words' });

  const preview = grimlaw(mine, 'pack', pack, '--name', 'Motion school', '--domain', 'motion');
  assert.ok(!existsSync(pack));
  assert.match(preview, /Sheets never bounce[\s\S]*shortened[\s\S]*They ease out and stop\. Keep it under 300 ms \(about 18 frames\)\./);
  assert.match(preview, /Kept back \(5\)/);
  grimlaw(mine, 'pack', pack, '--name', 'Motion school', '--domain', 'motion', '--write');

  const text = filesIn(pack).map((f) => readFileSync(f, 'utf8')).join('\n');
  assert.ok(!/\bAda\b|Byron|Orbit|jelly|wobbles|FF5500|example\.com|Nov 2026|told them|Say it short|case\.2026/i.test(text), 'something private is in the pack');
  assert.match(text, /Answer a press at once/);
  assert.deepEqual(readdirSync(join(pack, 'atoms')), ['laws']);
  assert.match(grimlaw(mine, 'pack', pack, '--write'), /already has exactly these rules/);
  assert.match(fails(mine, 'pack', mine, '--write'), /not a pack grimlaw made/);
});

test('words set apart as a quote never leave the book', () => {
  const quoted = join(home, 'quoted');
  const id = law('Rows settle whole', 'A row stops on its edge. What the owner said:\n\n> just stop it halfway\nlike before\n>\n> bad taste\n\nThen it rests.', { domain: 'layout' });
  law('Only their words', 'What they said:\n\n> never leave half a row on the screen again', { domain: 'layout' });
  const preview = grimlaw(mine, 'pack', quoted, '--name', 'Rows', '--domain', 'layout', '--write');
  const text = filesIn(quoted).map((f) => readFileSync(f, 'utf8')).join('\n');
  assert.match(text, /A row stops on its edge\.\n\nThen it rests\./);
  assert.doesNotMatch(preview + text, /halfway|like before|bad taste|owner said|they said|half a row/i);
  assert.match(preview + grimlaw(mine, 'pack', join(home, 'quoted-again'), '--domain', 'layout'), /Only their words: nothing is left of it without your own words/);
  grimlaw(mine, 'retire', id);
});

test('someone adds the pack, sees what a new version changes, and makes it theirs', () => {
  git(pack, 'init', '-q'); git(pack, 'add', '-A'); git(pack, 'commit', '-qm', 'one');
  grimlaw(home, 'books', 'remove', mine);
  grimlaw(home, 'init', reader, '--owner', 'Grace');
  grimlaw(reader, 'books', 'add', pathToFileURL(pack).href);

  law('Text never fades alone', 'It moves as it appears.');
  grimlaw(mine, 'set', 'motion.answer-a-press-at-once', 'body', 'The press shows within 50 ms.');
  grimlaw(mine, 'retire', 'motion.sheets-never-bounce');
  assert.match(grimlaw(mine, 'pack', pack, '--write'), /version 2.*1 new, 1 changed, 1 gone/);
  assert.match(readFileSync(join(pack, 'CHANGELOG.md'), 'utf8'), /Version 2[\s\S]*New:\n- Text never fades alone[\s\S]*Gone:\n- Sheets never bounce[\s\S]*Version 1/);
  git(pack, 'add', '-A'); git(pack, 'commit', '-qm', 'two');

  const news = grimlaw(reader, 'books', 'news');
  assert.match(news, /new +.*Text never fades alone[\s\S]*changed +.*Answer a press at once[\s\S]*was: .*Continue[\s\S]*now: .*50 ms[\s\S]*gone +.*Sheets never bounce/);
  assert.match(grimlaw(reader, 'brief', 'sheets that bounce'), /Motion school:motion\.sheets-never-bounce/);
  grimlaw(reader, 'books', 'update');
  assert.doesNotMatch(grimlaw(reader, 'brief', 'sheets that bounce'), /sheets-never-bounce/);
  assert.match(grimlaw(reader, 'books', 'news'), /is up to date/);

  assert.match(grimlaw(reader, 'brief', 'answer a press'), /Motion school:motion\.answer-a-press-at-once/);
  grimlaw(reader, 'mute', 'Motion school:motion.answer-a-press-at-once');
  assert.doesNotMatch(grimlaw(reader, 'brief', 'answer a press'), /answer-a-press-at-once/);
  grimlaw(reader, 'unmute', 'Motion school:motion.answer-a-press-at-once');
  grimlaw(reader, 'adopt', 'Motion school:motion.answer-a-press-at-once');
  assert.match(readFileSync(join(reader, 'atoms/laws/motion/answer-a-press-at-once.md'), 'utf8'), /status: draft[\s\S]*keywords: \["?from:motion-school"?\]/);
  assert.match(fails(reader, 'adopt', 'Motion school:motion.answer-a-press-at-once'), /already have a law/);

  const copy = join(home, 'data', 'grimlaw', 'packs', readdirSync(join(home, 'data', 'grimlaw', 'packs'))[0]);
  writeFileSync(join(copy, 'grimlaw.json'), '{}');
  assert.match(fails(reader, 'books', 'news'), /changes of its own/);
});
