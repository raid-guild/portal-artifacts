import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareMedia} from './media.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const flags = process.argv.slice(2);
const draft = flags.includes('--draft');
const options = flags.filter((flag) => flag !== '--draft');
const output = process.env.TRAILER_OUTPUT ?? resolve(root, 'The-Long-Crossing-Cinematic.mp4');

function findBrowser() {
  if (process.env.TRAILER_CHROME) return process.env.TRAILER_CHROME;
  const cache = resolve(homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  return readdirSync(cache, {withFileTypes: true})
    .filter((entry) => entry.isDirectory() && /^chromium_headless_shell-\d+$/.test(entry.name))
    .sort((a, b) => b.name.localeCompare(a.name, undefined, {numeric: true}))
    .map(({name}) => resolve(cache, name, 'chrome-headless-shell-linux64/chrome-headless-shell'))
    .find((path) => existsSync(path));
}

prepareMedia({draft});
const browser = findBrowser();
const args = ['render', 'src/index.tsx', 'LongCrossingAnimatic', output,
  '--codec=h264', '--crf=19', '--concurrency=2'];
if (browser) args.push(`--browser-executable=${browser}`);
const render = spawnSync(resolve(root, 'node_modules/.bin/remotion'), [...args, ...options], {
  cwd: root,
  stdio: 'inherit',
});
if (render.error) throw render.error;
process.exitCode = render.status ?? 1;
