import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const TRACKED = ['atoms', 'nerves.json', 'evals', 'grimlaw.json', 'AGENTS.md', 'README.md', '.gitignore', '.gitattributes'];
const READS = new Set(['brief', 'find', 'show', 'review', 'view', 'stats', 'check', 'eval']);
const WRITES = new Set(['capture', 'adopt', 'new', 'approve', 'retire', 'set', 'link', 'unlink', 'supersede', 'index', 'import', 'absorb', 'distill']);
const PULL_EVERY_MS = 60_000;

const git = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (root, args) => { try { return git(root, args); } catch { return null; } };
const tracked = (root) => TRACKED.filter((p) => existsSync(join(root, p)));
const note = (msg) => process.stderr.write(`grimlaw: ${msg}\n`);

export const isRepo = (root) => tryGit(root, ['rev-parse', '--is-inside-work-tree']) === 'true';
export const remoteOf = (root) => tryGit(root, ['remote', 'get-url', 'origin']);

function withSyncLock(root, run) {
  mkdirSync(join(root, '.grimlaw'), { recursive: true });
  const path = join(root, '.grimlaw', 'sync.lock');
  const deadline = Date.now() + 15_000;
  const wait = new Int32Array(new SharedArrayBuffer(4));
  let fd;
  while (fd === undefined) {
    try {
      fd = openSync(path, 'wx');
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const lock = statSync(path, { throwIfNoEntry: false });
      if (lock && Date.now() - lock.mtimeMs > 60_000) {
        try { unlinkSync(path); } catch (err) { if (err.code !== 'ENOENT') throw err; }
        continue;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw e;
      if (lock) Atomics.wait(wait, 0, 0, Math.min(200, remaining));
    }
  }
  try {
    return run();
  } finally {
    try {
      if (statSync(path, { throwIfNoEntry: false })?.ino === fstatSync(fd).ino) unlinkSync(path);
    } finally {
      closeSync(fd);
    }
  }
}

const FINISH = 'Open them, keep what you want, delete the <<<<<<< ======= >>>>>>> lines';

// A clash someone is in the middle of resolving is theirs: syncing now would save the markers or undo their work.
function refuseHalfDone(root) {
  const busy = ['rebase-merge', 'rebase-apply', 'MERGE_HEAD'].find((p) => existsSync(resolve(root, git(root, ['rev-parse', '--git-path', p]))));
  const files = tryGit(root, ['diff', '--name-only', '--diff-filter=U']);
  if (busy) throw new Error(`a clash is still being resolved in ${root}${files ? `: ${files.split('\n').join(', ')}. ${FINISH}, then git add them and` : '. Run'} ${busy === 'MERGE_HEAD' ? 'git commit' : 'git rebase --continue'}, then grimlaw sync.`);
  const marked = tryGit(root, ['grep', '--untracked', '-lE', '^(<{7}|>{7}) ', '--', ...tracked(root)]);
  if (marked) throw new Error(`these files still have both sides of a clash in them: ${marked.split('\n').join(', ')}. ${FINISH}, then run grimlaw sync.`);
}

function pull(root) {
  refuseHalfDone(root);
  const before = tryGit(root, ['rev-parse', '--verify', '-q', 'HEAD']);
  if (!before) return false;
  try {
    const branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
    git(root, ['fetch', '-q', 'origin', branch]);
    if (tryGit(root, ['merge-base', '--is-ancestor', 'FETCH_HEAD', 'HEAD']) === null) git(root, ['rebase', '--autostash', '-q', 'FETCH_HEAD']);
  } catch (e) {
    const conflicts = tryGit(root, ['diff', '--name-only', '--diff-filter=U']);
    tryGit(root, ['rebase', '--abort']);
    throw new Error(conflicts ? `these files changed on both machines: ${conflicts.split('\n').join(', ')}. Your work is saved locally. To bring both together, run git pull --rebase in ${root}. ${FINISH}, then git add them, git rebase --continue and grimlaw sync.` : `pull failed: ${e.stderr?.toString().trim() || e.message}`);
  }
  writeFileSync(join(root, '.grimlaw', 'last-pull'), String(Date.now()));
  return before !== tryGit(root, ['rev-parse', 'HEAD']);
}

function track(root) {
  if (tryGit(root, ['rev-parse', '--abbrev-ref', '@{u}'])) return true;
  const branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
  git(root, ['fetch', '-q', 'origin']);
  if (!tryGit(root, ['rev-parse', '--verify', '-q', `origin/${branch}`])) return false;
  git(root, ['branch', '-q', '--set-upstream-to', `origin/${branch}`]);
  return true;
}

export function sync(root, message = 'grimlaw sync') {
  if (!isRepo(root)) throw new Error(`${root} is not a git repository. Run git init and add a private remote, then grimlaw sync.`);
  return withSyncLock(root, () => syncBook(root, message));
}

function syncBook(root, message) {
  refuseHalfDone(root);
  git(root, ['add', '-A', '--', ...tracked(root)]);
  const committed = tryGit(root, ['diff', '--cached', '--quiet']) === null;
  if (committed) git(root, ['commit', '-q', '-m', message]);
  if (!remoteOf(root)) return { committed, pulled: false, pushed: false, remote: null };
  const pulled = track(root) && pull(root);
  git(root, ['push', '-q', '-u', 'origin', 'HEAD']);
  return { committed, pulled, pushed: true, remote: remoteOf(root) };
}

const changed = (root) => tryGit(root, ['status', '--porcelain', '--', ...tracked(root)]) || tryGit(root, ['log', '--oneline', '-1', '@{u}..HEAD']);
const syncs = (book) => !!book?.config?.sync?.auto && isRepo(book.root) && !!remoteOf(book.root);

// Some agents may write the book's files but not its git folder, so what they save waits here for the next grimlaw that can push it.
export const waiting = (book) => syncs(book) && !!changed(book.root);
export const pushWaiting = (book) => sync(book.root, 'grimlaw: saved by an agent');
const locked = (e) => /read-only file system|operation not permitted|\.git\/[^\n]*permission denied/i.test(`${e.stderr || ''} ${e.message}`);

function stale(root) {
  const p = join(root, '.grimlaw', 'last-pull');
  return !existsSync(p) || Date.now() - statSync(p).mtimeMs > PULL_EVERY_MS;
}

export async function withSync(book, cmd, args, run, reindex) {
  if (!syncs(book)) return run();
  if ((READS.has(cmd) || WRITES.has(cmd)) && stale(book.root)) {
    try {
      const pulled = READS.has(cmd) && changed(book.root) ? pushWaiting(book).pulled : withSyncLock(book.root, () => pull(book.root));
      if (pulled) await reindex();
    } catch (e) { if (!locked(e)) note(`could not pull: ${e.message}`); }
  }
  const result = await run();
  if (WRITES.has(cmd)) {
    try { sync(book.root, `grimlaw ${cmd}${args.length ? `: ${args.join(' ').slice(0, 72)}` : ''}`); } catch (e) { note(locked(e) ? 'saved in the book. This agent may not use git there, so grimlaw pushes it the next time it runs outside it. Nothing to fix.' : `saved locally, but sync failed: ${e.message}`); }
  }
  return result;
}
