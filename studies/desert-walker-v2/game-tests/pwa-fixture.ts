import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';

const scope = '/the-long-crossing/';
const root = resolve('dist-game');
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript',
  '.css': 'text/css', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.png': 'image/png', '.woff2': 'font/woff2',
  '.json': 'application/json', '.webp': 'image/webp',
};

export async function servePwa() {
  const state = { revision: 1, failedPath: '', retiredAsset: '', mismatchedShell: false };
  const server = createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    res.setHeader('Cache-Control', 'no-store');
    if (!path.startsWith(scope) || path === scope + 'worker-test.html') {
      res.setHeader('Content-Type', types['.html']);
      res.end('<!doctype html><title>Service worker test</title>');
      return;
    }
    const name = path.slice(scope.length) || 'index.html';
    if (name === state.failedPath) {
      res.writeHead(503).end();
      return;
    }
    if (state.revision > 1 && name === state.retiredAsset) {
      res.writeHead(404).end();
      return;
    }
    try {
      let file: string | Buffer = await readFile(resolve(root, name));
      if (name === 'index.html') {
        file = file.toString().replace('<head>', '<head><meta name="test-release" content="' + state.revision + '">');
        if (state.revision > 1 && !state.mismatchedShell) {
          file = file.replace(/(<meta name="walker-release" content=")([^"]+)/, (_, prefix, revision) => prefix + revision + '-' + state.revision);
        }
      }
      if (name === 'sw.js' && state.revision > 1) {
        file = file.toString().replace(/^const RELEASE = "([^"]+)"/, (_, release) => 'const RELEASE = "' + release + '-' + state.revision + '"');
        if (state.retiredAsset) {
          file = file.replace(/^const PATHS = (\[[\s\S]*?\]);/m, (_, paths) => {
            const kept = (JSON.parse(paths) as string[]).filter(path => path !== state.retiredAsset);
            return 'const PATHS = ' + JSON.stringify(kept) + ';';
          });
        }
      }
      res.setHeader('Content-Type', types[extname(name)] ?? 'application/octet-stream');
      res.end(file);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>(ready => server.listen(0, '127.0.0.1', ready));
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  return { origin, url: origin + scope, state, close: () => server.close() };
}
