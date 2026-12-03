import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
export function look(target, folder) {
  try { return shoot(target, folder || mkdtempSync(join(tmpdir(), 'larp-look-shots-'))); } catch (e) { throw /EROFS|EACCES|EPERM/.test(e.code) ? new Error(BLOCKED) : e; }
}
function shoot(target, out) {
  const bin = browser();
  if (!bin) throw new Error('No Chrome, Chromium or Edge found. Install one, or set LARP_BROWSER to its path.');
  const url = /^[a-z]+:\/\//i.test(target) ? target : pathToFileURL(resolve(target)).href;
  mkdirSync(out, { recursive: true });
  const shots = [];
  for (const dark of [false, true]) for (const [name, w, h] of SIZES) {
    const path = join(out, `${name}-${dark ? 'dark' : 'light'}.png`), profile = mkdtempSync(join(tmpdir(), 'larp-look-'));
    rmSync(path, { force: true });
    const r = spawnSync(bin, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, `--window-size=${w},${h}`, '--virtual-time-budget=4000', ...(dark ? ['--force-dark-mode', '--blink-settings=preferredColorScheme=0'] : ['--blink-settings=preferredColorScheme=1']), `--screenshot=${path}`, url], { encoding: 'utf8', timeout: 60_000 });
    rmSync(profile, { recursive: true, force: true });
    if (!existsSync(path)) throw new Error(BLOCKED);
    shots.push(path);
  }
  return shots;
}
