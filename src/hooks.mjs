import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { resolveBooks } from './book.mjs';
import { waiting } from './sync.mjs';

const VERDICT = /\b(ugly|sloppy|generic|cramped|messy|clunky|awful|terrible|poor(ly)?|weird|wrong|broken|cheap|boring|noisy|busy|squeezed|floating|unbalanced|misaligned|janky|basic|slop|love (it|this|that)|nice|perfect|beautiful|much better|this is it|i like (it|this|that)|i don'?t like|not good|looks good|feels good)\b/i;
const SENSE = /\b(feels?|looks?|reads?|sits?|moves?)\b[^.?!]{0,40}\b(too|not|off|weird|wrong|better|right|bad|good|odd|heavy|light)\b/i;

const UI = /\b(border|bg|background|quote|logo|font|type ?face|colou?rs?|spacing|padding|margin|align(ed|ment)?|button|header|footer|side ?bar|menu|picker|dropdown|tabs?|modal|dialog|tooltip|toast|shadow|radius|hover|layout|screen|icon|card|centre|center|animation|transition|page)\b/i;

export const isReaction = (prompt) => !/^\s*\//.test(prompt) && (VERDICT.test(prompt) || SENSE.test(prompt) || UI.test(prompt));

const settingsPath = () => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json');
const BIN = fileURLToPath(new URL('../bin/grimlaw.mjs', import.meta.url));
const ANTIGRAVITY = 'PreInvocation';
const ours = (h) => / hook prompt( \w+)?$/.test(h?.command || '') && h.command.includes('grimlaw');
const command = (event) => `"${process.execPath}" "${BIN}" hook prompt${event === 'UserPromptSubmit' ? '' : ` ${event}`}`;

export async function promptHook(event = 'UserPromptSubmit') {
  try {
    let raw = '';
    for await (const chunk of process.stdin) raw += chunk;
    const input = JSON.parse(raw || '{}'), prompt = input.prompt || input.lastUserInput || '';
    if (input.invocationNum > 0) return;
    const book = resolveBooks().find((b) => b.role === 'personal');
    if (!book) return;
    if (waiting(book)) spawn(process.execPath, [BIN, 'sync', '--book', book.root], { stdio: 'ignore', detached: true, windowsHide: true }).unref();
    (await import('./agents.mjs')).refresh();
    if (!isReaction(prompt)) return;
    const owner = book.config.owner || 'The owner';
    const additionalContext = `grimlaw: ${owner} may be reacting to work you showed. If they praise or reject something, capture it today in their exact words: grimlaw capture --book "${book.root}" --said "<their words>" --shown "<what they saw>" --verdict praise|reject --project <Project> <short title>. If their words don't say what worked or what was wrong, ask one short question and save the answer too. Then link it to the law grimlaw suggests, if one truly says the same. If this is not a reaction, ignore this note.`;
    process.stdout.write(JSON.stringify(event === ANTIGRAVITY
      ? { injectSteps: [{ systemMessage: { systemMessage: additionalContext } }] }
      : { hookSpecificOutput: { hookEventName: event, additionalContext } }));
  } catch {
    // A hook must never block a prompt.
  }
}

const withoutOurs = (groups = []) => groups.map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !ours(h)) })).filter((g) => g.hooks.length);
export function readSettings(p) {
  if (!existsSync(p)) return {};
  try { return JSON.parse(readFileSync(p, 'utf8') || '{}'); } catch { throw new Error(`${p} has a comment or a mistake in its JSON, so grimlaw left it alone. Fix it, then run this again`); }
}
export function writeSettings(p, s) {
  if (!Object.keys(s).length) return rmSync(p, { force: true });
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, `${JSON.stringify(s, null, 2)}\n`);
}
const installedIn = (p, event) => (readSettings(p).hooks?.[event] || []).some((g) => (g.hooks || []).some(ours));

export function setHook(p, event, on) {
  if (!on && !installedIn(p, event)) return;
  const s = readSettings(p), rest = withoutOurs(s.hooks?.[event]);
  s.hooks = { ...s.hooks, [event]: on ? [...rest, { hooks: [{ type: 'command', command: command(event) }] }] : rest };
  if (!s.hooks[event].length) delete s.hooks[event];
  if (!Object.keys(s.hooks).length) delete s.hooks;
  writeSettings(p, s);
}

// Antigravity keeps each hook under its own name, and runs it before every model call.
export function setNamedHook(p, on) {
  const { grimlaw, ...s } = readSettings(p);
  if (!on && !grimlaw) return;
  writeSettings(p, on ? { ...s, grimlaw: { [ANTIGRAVITY]: [{ type: 'command', command: command(ANTIGRAVITY) }] } } : s);
}

export function hooks(args) {
  const [action = 'status'] = args, p = settingsPath(), event = 'UserPromptSubmit', installed = installedIn(p, event);
  if (action === 'install') { setHook(p, event, true); return console.log(`Installed in ${p}. grimlaw connect does this for every agent on this machine.`); }
  if (action === 'remove') { setHook(p, event, false); return console.log(installed ? `Removed from ${p}.` : 'Not installed.'); }
  if (action !== 'status') throw new Error('usage: grimlaw hooks [install|remove]');
  console.log(installed ? `Installed in ${p}.` : 'Not installed. grimlaw connect sets up every agent on this machine.');
}
