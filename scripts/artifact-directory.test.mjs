import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readMetadata, discoverArtifacts, generateDirectory } from './artifact-directory.mjs';

const page = (head, body = '') => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'artifact-directory-'));
  t.after(async () => { const { rm } = await import('node:fs/promises'); await rm(root, { recursive: true, force: true }); });
  const source = join(root, 'public');
  const output = join(root, 'output');
  await mkdir(source);
  await mkdir(output);
  await writeFile(join(source, 'index.html'), page('<title>Directory</title>', '<!-- ARTIFACT_DIRECTORY -->'));
  return { source, output };
}

async function add(source, slug, html) {
  const folder = join(source, slug);
  await mkdir(folder);
  await writeFile(join(folder, 'index.html'), html);
}

test('reads independent head metadata fallbacks, entities, and varied attribute order', () => {
  const html = page('<title>Fallback &amp; title</title><meta content="  Better &amp; shorter  " PROPERTY="OG:DESCRIPTION"><meta content=" " property="og:title"><meta content="Ignored" name="description">');
  assert.deepEqual(readMetadata(html), { title: 'Fallback & title', description: 'Better & shorter' });
  assert.deepEqual(readMetadata(page('<meta content="OG &amp; title" property="og:title"><title>Fallback</title><meta name="description" content="Regular description">')), { title: 'OG & title', description: 'Regular description' });
});

test('ignores metadata impostors outside the document head', () => {
  const html = page('<script>"<meta name=description content=Fake>"</script><!-- <title>Fake</title> -->', '<svg><title>SVG title</title></svg><meta name="description" content="Body text">');
  assert.deepEqual(readMetadata(html), { title: '', description: '' });
});

test('discovers top-level artifacts, escapes content, and regenerates after additions', async (t) => {
  const { source, output } = await fixture(t);
  await add(source, 'b & c', page('<title>B &amp; &lt;C&gt;</title><meta name="description" content="Read &quot;more&quot; &amp; play">'));
  await mkdir(join(source, 'unpublished'));
  await mkdir(join(source, 'b & c', 'nested'));
  await writeFile(join(source, 'b & c', 'nested', 'index.html'), page('<title>Nested</title><meta name="description" content="Skip">'));
  assert.equal(await generateDirectory(source, output), 1);
  let catalog = JSON.parse(await readFile(join(output, 'artifacts.json'), 'utf8'));
  assert.deepEqual(catalog, [{ title: 'B & <C>', description: 'Read "more" & play', url: '/b%20%26%20c/' }]);
  let index = await readFile(join(output, 'index.html'), 'utf8');
  assert.match(index, /B &amp; &lt;C&gt;/);
  assert.match(index, /Read &quot;more&quot; &amp; play/);
  assert.doesNotMatch(index, /<title>Nested<\/title>/);
  await add(source, 'first', page('<title>Alpha</title><meta name="description" content="First">'));
  assert.equal(await generateDirectory(source, output), 2);
  catalog = JSON.parse(await readFile(join(output, 'artifacts.json'), 'utf8'));
  assert.deepEqual(catalog.map((item) => item.title), ['Alpha', 'B & <C>']);
  index = await readFile(join(output, 'index.html'), 'utf8');
  assert.ok(index.indexOf('Alpha') < index.indexOf('B &amp;'));
});

test('reports the artifact path and missing fields', async (t) => {
  const { source, output } = await fixture(t);
  await add(source, 'incomplete', page('<title>Has title</title>'));
  await assert.rejects(generateDirectory(source, output), /incomplete\/index\.html: missing description/);
});
