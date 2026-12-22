// Build the hosted shell and its precache as one release.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const source = new URL('../pwa/', import.meta.url);
const workerTemplate = new URL('service-worker.js', source);
const icons = ['walker-180.png', 'walker-192.png', 'walker-512.png', 'walker-maskable.png'];

export async function packagePwa(root, assets, html) {
  const installPrompt = await readFile(new URL('install-prompt.js', source), 'utf8');
  const hostedHtml = html.replace('</head>', [
    '  <link rel="manifest" href="./manifest.webmanifest">',
    '    <script>' + installPrompt + '</script>',
    '    <meta name="theme-color" content="#1c1915">',
    '    <link rel="apple-touch-icon" href="./icons/walker-180.png">',
    '  </head>',
  ].join('\n'));
  await mkdir(new URL('icons/', root), { recursive: true });
  for (const name of icons) {
    await copyFile(new URL('icons/' + name, source), new URL('icons/' + name, root));
  }
  await copyFile(new URL('manifest.webmanifest', source), new URL('manifest.webmanifest', root));

  const paths = ['index.html', 'manifest.webmanifest', ...icons.map(name => 'icons/' + name),
    ...assets.map(name => 'assets/' + name).sort()];
  const template = await readFile(workerTemplate, 'utf8');
  const hash = createHash('sha256').update(template);
  for (const path of paths) {
    hash.update(path + '\0');
    hash.update(path === 'index.html' ? hostedHtml : await readFile(new URL(path, root)));
  }
  const release = hash.digest('hex').slice(0, 20);
  const shell = hostedHtml.replace('</head>', '<meta name="walker-release" content="' + release + '">\n  </head>');
  await writeFile(new URL('index.html', root), shell);
  const header = 'const RELEASE = ' + JSON.stringify(release) + ';\n'
    + 'const PATHS = ' + JSON.stringify(paths, null, 2) + ';\n\n';
  await writeFile(new URL('sw.js', root), header + template);
}
