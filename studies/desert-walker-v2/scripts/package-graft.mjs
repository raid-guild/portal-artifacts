import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../dist-graft/', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const names = await readdir(new URL('assets/', root));
const bundle = ext => {
  const matches = names.filter(name => extname(name) === ext);
  if (matches.length !== 1) throw new Error('Expected one Graft bundle for ' + ext);
  return read('assets/' + matches[0]);
};

let [js, css, html, license, ventureLicense, ubuntuLicense] = await Promise.all([
  bundle('.js'), bundle('.css'), read('graft.html'), read('../node_modules/three/LICENSE'),
  read('../src/assets/Venture-OFL.txt'), read('../src/assets/Ubuntu-UFL.txt'),
]);
const mime = {
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json',
};
for (const name of names) {
  const ext = extname(name);
  if (ext === '.css' || ext === '.js') continue;
  if (!js.includes(name) && !css.includes(name)) throw new Error('Unreferenced Graft asset ' + name);
  const content = await readFile(new URL('assets/' + name, root));
  const url = 'data:' + (mime[ext] ?? 'application/octet-stream') + ';base64,' + content.toString('base64');
  for (const prefix of ['./assets/', 'assets/', './', '']) {
    js = js.replaceAll(prefix + name, () => url);
    css = css.replaceAll(prefix + name, () => url);
  }
}
const scriptTag = /<script type="module"[^>]*><\/script>/;
const styleTag = /<link rel="stylesheet"[^>]*>/;
if (!scriptTag.test(html) || !styleTag.test(html)) throw new Error('Could not locate the Graft entry');
html = html.replace(scriptTag, () => '<script type="module">\n/*' + license + '*/\n'
  + js.replace(/<\/script/gi, '<\\/script') + '</script>')
  .replace(styleTag, () => '<style>/*\n' + ventureLicense + '\n' + ubuntuLicense + '\n*/\n' + css + '</style>');
if (!html.includes('data:model/gltf-binary')) throw new Error('Missing Graft Walker');
const size = Buffer.byteLength(html);
if (size > 17_000_000) throw new Error(`Graft offline build is ${size} bytes and exceeds the 17 MB allowance`);
await writeFile(new URL('Graft.html', root), html);
