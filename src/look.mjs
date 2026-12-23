import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const SIZES = [['phone', 390, 844], ['desktop', 1440, 900]];
const TALLEST = 6000, SETTLE = 2500, PATIENCE = 30_000;
const PLACES = {
  linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].flatMap((n) => [`/usr/bin/${n}`, `/snap/bin/${n}`]),
  darwin: ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`),
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
};
const BLOCKED = 'The browser could not run here, most likely because a sandbox blocks it. Ask to run grimlaw look outside the sandbox.';
const SILENT = 'The browser opened but never answered. Close other copies of it and try again, or set GRIMLAW_BROWSER to another Chrome or Edge.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The browser's own remote control, over a pipe.
function control(bin, profile, patience) {
  const child = spawn(bin, ['--headless=new', '--remote-debugging-pipe', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--allow-file-access-from-files', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const waiting = new Map(), events = [];
  let id = 0, rest = '';
  const gone = () => { for (const w of waiting.values()) w.reject(new Error(BLOCKED)); waiting.clear(); };
  const closed = new Promise((r) => { child.once('exit', r); child.once('error', r); }).then(gone);
  child.stdio[3].on('error', gone);
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    const parts = (rest + chunk).split('\0');
    rest = parts.pop();
    for (const msg of parts.map((p) => JSON.parse(p))) {
      const w = waiting.get(msg.id);
      if (!w) { events.push(`${msg.sessionId}:${msg.method}`); continue; }
      waiting.delete(msg.id);
      msg.error ? w.reject(new Error(msg.error.message)) : w.resolve(msg.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (child.exitCode !== null || child.signalCode) return reject(new Error(BLOCKED));
    const n = ++id, late = setTimeout(() => { waiting.delete(n); reject(new Error(SILENT)); }, patience), settle = (done) => (value) => { clearTimeout(late); done(value); };
    waiting.set(n, { resolve: settle(resolve), reject: settle(reject) });
    child.stdio[3].write(`${JSON.stringify({ id: n, method, params, sessionId })}\0`);
  });
  return { send, events, close: async () => { send('Browser.close').catch(() => {}); await Promise.race([closed, wait(5000)]); child.kill(); await Promise.race([closed, wait(3000)]); } };
}

// Screenshots of every screen at phone and desktop sizes, light and dark, so an agent sees what it made before showing it.
// A screen is a page and an address inside it (index.html#/group/trip). Storage fills the browser's saved data with test
// data for the look only.
export async function look(targets, { out, storage, patience = PATIENCE } = {}) {
  const bin = [process.env.GRIMLAW_BROWSER, ...(PLACES[process.platform] || [])].find((p) => p && existsSync(p));
  if (!bin) throw new Error('No Chrome, Chromium or Edge found. Install one, or set GRIMLAW_BROWSER to its path.');
  const list = [].concat(targets), data = storage && JSON.parse(readFileSync(resolve(storage), 'utf8')), shots = [];
  let profile, browser;
  try {
    const folder = out || shotsFolder();
    mkdirSync(folder, { recursive: true });
    profile = mkdtempSync(join(tmpdir(), 'grimlaw-look-'));
    browser = control(bin, profile, patience);
    for (const [i, target] of list.entries()) {
      const [page, inside] = part(target), label = (inside.replace(/^[?#/]+/, '') || basename(page)).replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'page';
      shots.push(...await Promise.all(['light', 'dark'].flatMap((scheme) => SIZES.map(async ([name, width, height]) => {
        const path = join(folder, `${list.length > 1 ? `${i + 1}-${label}-` : ''}${name}-${scheme}.png`);
        writeFileSync(path, await shoot(browser, address(target), { width, height, scheme, data }));
        return path;
      }))));
    }
    return shots;
  } catch (e) { throw /EROFS|EACCES|EPERM/.test(e.code) ? new Error(BLOCKED) : e; } finally {
    await browser?.close();
    if (profile) discard(profile);
  }
}

// Beside the work, where an agent is already allowed to read, and hidden from its git. Yesterday's shots go.
function shotsFolder() {
  const home = resolve('.grimlaw'), looks = join(home, 'look');
  mkdirSync(looks, { recursive: true });
  writeFileSync(join(home, '.gitignore'), '*\n');
  for (const name of readdirSync(looks)) if (Date.now() - statSync(join(looks, name)).mtimeMs > 86_400_000) discard(join(looks, name));
  return mkdtempSync(join(looks, 'shots-'));
}
function discard(folder) {
  try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* a browser still closing may hold its own temp files; the screenshots are safe */ }
}
const part = (target) => { const at = target.search(/[?#]/); return at < 0 ? [target, ''] : [target.slice(0, at), target.slice(at)]; };
const address = (target) => (/^[a-z]+:\/\//i.test(target) ? target : pathToFileURL(resolve(part(target)[0])).href + part(target)[1]);

async function shoot({ send, events }, url, { width, height, scheme, data }) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const tab = (method, params) => send(method, params, sessionId);
  await tab('Page.enable');
  await tab('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await tab('Emulation.setFocusEmulationEnabled', { enabled: true });
  await tab('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  if (data) await tab('Page.addScriptToEvaluateOnNewDocument', { source: `for (const [k, v] of Object.entries(${JSON.stringify(data)})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))` });
  const { errorText } = await tab('Page.navigate', { url });
  if (errorText) throw new Error(`Could not open ${url} (${errorText}). Is it running?`);
  for (let n = 0; n < 150 && !events.includes(`${sessionId}:Page.loadEventFired`); n++) await wait(100);
  await wait(SETTLE);
  const { cssContentSize } = await tab('Page.getLayoutMetrics');
  const { data: image } = await tab('Page.captureScreenshot', { captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(TALLEST, Math.max(height, Math.ceil(cssContentSize.height))), scale: 1 } });
  await send('Target.disposeBrowserContext', { browserContextId });
  return Buffer.from(image, 'base64');
}
