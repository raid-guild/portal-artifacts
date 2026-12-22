// Produce a file:// playable copy without rewriting the study or hosting build.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { packagePwa } from './package-pwa.mjs';

const root = new URL('../dist-game/', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const assets = await readdir(new URL('assets/', root));
const only = ext => {
  const files = assets.filter(name => extname(name) === ext);
  if (files.length !== 1) throw new Error('Expected one bundled ' + ext + ' file');
  return 'assets/' + files[0];
};
const hostedHtml = await read('index.html');
let html = hostedHtml;
let js = await read(only('.js'));
let css = await read(only('.css'));
const types = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webp': 'image/webp',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png',
  '.woff2': 'font/woff2', '.mesh': 'application/octet-stream',
};
for (const name of assets) {
  const ext = extname(name);
  if (ext === '.css' || ext === '.js') continue;
  if (!js.includes(name) && !css.includes(name)) throw new Error('Unreferenced asset ' + name);
  const file = await readFile(new URL('assets/' + name, root));
  const url = 'data:' + (types[ext] || 'application/octet-stream') + ';base64,' + file.toString('base64');
  for (const prefix of ['./assets/', 'assets/', './', '']) {
    js = js.replaceAll(prefix + name, () => url);
    css = css.replaceAll(prefix + name, () => url);
  }
}
const license = await read('../node_modules/three/LICENSE');
html = html.replace(/<script type="module"[^>]*><\/script>/, () =>
  '<script type="module">\n/*' + license + '*/\n' + js.replace(/<\/script/gi, '<\\/script') + '</script>')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace('<head>', '<head>\n<!-- F-350 recording by DAVESTALKER (CC0), cut, pitched and looped. https://freesound.org/people/DAVESTALKER/sounds/443319/ -->');
if (!html.includes('data:image/webp') || !html.includes('data:audio/') || !html.includes('data:model/gltf-binary')) {
  throw new Error('Missing game assets');
}
await writeFile(new URL('Walker-Game.html', root), html);
await packagePwa(root, assets, hostedHtml);
