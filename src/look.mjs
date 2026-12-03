import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const SIZES = [['phone', 390, 844], ['desktop', 1440, 900]];
const PLACES = {
  linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].flatMap((n) => [`/usr/bin/${n}`, `/snap/bin/${n}`]),
  darwin: ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`),
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
};
const browser = () => [process.env.LARP_BROWSER, ...(PLACES[process.platform] || [])].find((p) => p && existsSync(p));

// Screenshots of a page at phone and desktop sizes, light and dark, so an agent sees what it made before showing it.
const BLOCKED = 'The browser could not run here, most likely because a sandbox blocks it. Ask to run larp look outside the sandbox.';

// Each screen is a page and an address inside it (index.html#/group/trip). With storage, a page first fills the
// browser's saved data with test data, for the look only, so screens behind clicks can be seen.
export function look(targets, { out, storage } = {}) {
  const list = [].concat(targets), folder = out || mkdtempSync(join(tmpdir(), 'larp-look-shots-')), made = [];
  const data = storage && JSON.parse(readFileSync(resolve(storage), 'utf8'));
  try {
    mkdirSync(folder, { recursive: true });
    return list.flatMap((target, i) => {
      const name = list.length > 1 ? `${i + 1}-${(part(target)[1].replace(/^[?#\/]+/, '') || basename(part(target)[0])).replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'page'}-` : '';
      return shoot(data ? filled(target, data, made) : address(target), folder, name);
    });
  } catch (e) { throw /EROFS|EACCES|EPERM/.test(e.code) ? new Error(BLOCKED) : e; } finally { for (const f of made) rmSync(f, { force: true }); }
}
const part = (target) => { const at = target.search(/[?#]/); return at < 0 ? [target, ''] : [target.slice(0, at), target.slice(at)]; };
const address = (target) => (/^[a-z]+:\/\//i.test(target) ? target : pathToFileURL(resolve(part(target)[0])).href + part(target)[1]);
function filled(target, data, made) {
  if (/^[a-z]+:\/\//i.test(target)) throw new Error('--storage needs the page as a file path, so the test data is saved where the page reads it.');
  const [file, rest] = part(target), page = resolve(file), loader = join(dirname(page), `.larp-look-${process.pid}-${made.length}.html`);
  const items = Object.entries(data).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]);
  writeFileSync(loader, `<script>localStorage.clear();for(const [k,v] of ${JSON.stringify(items).replace(/</g, '\\u003c')})localStorage.setItem(k,v);location.replace(${JSON.stringify(basename(page) + rest)})</script>`);
  made.push(loader);
  return pathToFileURL(loader).href;
}
function shoot(url, out, prefix) {
  const bin = browser();
  if (!bin) throw new Error('No Chrome, Chromium or Edge found. Install one, or set LARP_BROWSER to its path.');
  const shots = [];
  for (const dark of [false, true]) for (const [name, w, h] of SIZES) {
    const path = join(out, `${prefix}${name}-${dark ? 'dark' : 'light'}.png`), profile = mkdtempSync(join(tmpdir(), 'larp-look-'));
    rmSync(path, { force: true });
    spawnSync(bin, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files', `--user-data-dir=${profile}`, `--window-size=${w},${h}`, '--virtual-time-budget=4000', ...(dark ? ['--force-dark-mode', '--blink-settings=preferredColorScheme=0'] : ['--blink-settings=preferredColorScheme=1']), `--screenshot=${path}`, url], { encoding: 'utf8', timeout: 60_000 });
    rmSync(profile, { recursive: true, force: true });
    if (!existsSync(path)) throw new Error(BLOCKED);
    shots.push(path);
  }
  return shots;
}
