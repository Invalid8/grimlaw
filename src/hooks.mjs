import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolveBooks } from './book.mjs';

const VERDICT = /\b(ugly|sloppy|generic|cramped|messy|clunky|awful|terrible|poor(ly)?|weird|wrong|broken|cheap|boring|noisy|busy|squeezed|floating|unbalanced|misaligned|janky|basic|slop|love (it|this|that)|nice|perfect|beautiful|much better|this is it|i like (it|this|that)|i don'?t like|not good|looks good|feels good)\b/i;
const SENSE = /\b(feels?|looks?|reads?|sits?|moves?)\b[^.?!]{0,40}\b(too|not|off|weird|wrong|better|right|bad|good|odd|heavy|light)\b/i;

const UI = /\b(border|bg|background|quote|logo|font|type ?face|colou?rs?|spacing|padding|margin|align(ed|ment)?|button|header|footer|side ?bar|menu|picker|dropdown|tabs?|modal|dialog|tooltip|toast|shadow|radius|hover|layout|screen|icon|card|centre|center|animation|transition|page)\b/i;

export const isReaction = (prompt) => !/^\s*\//.test(prompt) && (VERDICT.test(prompt) || SENSE.test(prompt) || UI.test(prompt));

const settingsPath = () => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json');
const BIN = fileURLToPath(new URL('../bin/larp.mjs', import.meta.url));
const COMMAND = `"${process.execPath}" "${BIN}" hook prompt`;
const ours = (h) => / hook prompt$/.test(h?.command || '') && h.command.includes('larp');

export async function promptHook() {
  try {
    let raw = '';
    for await (const chunk of process.stdin) raw += chunk;
    const { prompt = '' } = JSON.parse(raw || '{}');
    if (!isReaction(prompt)) return;
    const book = resolveBooks().find((b) => b.role === 'personal');
    if (!book) return;
    const owner = book.config.owner || 'The owner';
    const additionalContext = `larp: ${owner} may be reacting to work you showed. If they praise or reject something, capture it today in their exact words: larp capture --book "${book.root}" --said "<their words>" --shown "<what they saw>" --verdict praise|reject --project <Project> <short title>. Then link it to the law larp suggests. If this is not a reaction, ignore this note.`;
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext } }));
  } catch {
    // A hook must never block a prompt.
  }
}

function readSettings() {
  const p = settingsPath();
  return { p, s: existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {} };
}
function writeSettings(p, s) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(s, null, 2) + '\n');
}
const withoutOurs = (groups = []) => groups.map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !ours(h)) })).filter((g) => g.hooks.length);

export function hooks(args) {
  const [action = 'status'] = args;
  const { p, s } = readSettings();
  const current = s.hooks?.UserPromptSubmit || [];
  const installed = current.some((g) => (g.hooks || []).some(ours));
  if (action === 'install') {
    s.hooks = { ...s.hooks, UserPromptSubmit: [...withoutOurs(current), { hooks: [{ type: 'command', command: COMMAND }] }] };
    writeSettings(p, s);
    return console.log(`Installed in ${p}.\nWhen a message reads like a reaction to work, your agent is reminded to capture it in your words. Undo with larp hooks remove.`);
  }
  if (action === 'remove') {
    if (!installed) return console.log('Not installed.');
    const rest = withoutOurs(current);
    s.hooks = { ...s.hooks, UserPromptSubmit: rest };
    if (!rest.length) delete s.hooks.UserPromptSubmit;
    if (!Object.keys(s.hooks).length) delete s.hooks;
    writeSettings(p, s);
    return console.log(`Removed from ${p}.`);
  }
  if (action !== 'status') throw new Error('usage: larp hooks [install|remove]');
  console.log(installed ? `Installed in ${p}. Remove with larp hooks remove.` : `Not installed. larp hooks install adds a Claude Code hook that reminds your agent to capture your reactions.`);
}
