import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'parse5';

const marker = '<!-- ARTIFACT_DIRECTORY -->';

function children(node) {
  return node?.childNodes ?? [];
}

function first(node, tagName) {
  return children(node).find((child) => child.tagName === tagName);
}

function attribute(node, name) {
  return node.attrs?.find((item) => item.name === name)?.value;
}

function textContent(node) {
  return children(node).map((child) => child.nodeName === '#text' ? child.value : textContent(child)).join('');
}

function clean(value) {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

export function readMetadata(html) {
  const head = first(first(parse(html), 'html'), 'head');
  if (!head) return { title: '', description: '' };
  const metas = children(head).filter((node) => node.tagName === 'meta');
  const meta = (key, value) => clean(metas.find((node) => attribute(node, key)?.toLowerCase() === value)?.attrs?.find((item) => item.name === 'content')?.value);
  return {
    title: meta('property', 'og:title') || clean(textContent(first(head, 'title'))),
    description: meta('property', 'og:description') || meta('name', 'description')
  };
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export async function discoverArtifacts(publicDirectory) {
  const entries = [];
  for (const item of await readdir(publicDirectory, { withFileTypes: true })) {
    if (!item.isDirectory()) continue;
    const artifactFile = join(publicDirectory, item.name, 'index.html');
    let html;
    try {
      html = await readFile(artifactFile, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    const { title, description } = readMetadata(html);
    const missing = [!title && 'title', !description && 'description'].filter(Boolean);
    if (missing.length) throw new Error(`${artifactFile}: missing ${missing.join(' and ')} in HTML <head>`);
    entries.push({ title, description, url: `/${encodeURIComponent(item.name)}/` });
  }
  return entries.sort((a, b) => a.title.localeCompare(b.title, 'en') || a.url.localeCompare(b.url, 'en'));
}

export async function generateDirectory(publicDirectory, outputDirectory) {
  const artifacts = await discoverArtifacts(publicDirectory);
  const template = await readFile(join(publicDirectory, 'index.html'), 'utf8');
  if (!template.includes(marker) || template.split(marker).length !== 2) {
    throw new Error(`public/index.html must contain exactly one ${marker} marker`);
  }
  const cards = artifacts.map(({ title, description, url }) => `      <li class="artifact"><a href="${escapeHtml(url)}"><span class="artifact-title">${escapeHtml(title)}</span><span class="artifact-description">${escapeHtml(description)}</span><span class="artifact-arrow" aria-hidden="true">↗</span></a></li>`).join('\n');
  await writeFile(join(outputDirectory, 'index.html'), template.replace(marker, cards));
  await writeFile(join(outputDirectory, 'artifacts.json'), `${JSON.stringify(artifacts, null, 2)}\n`);
  return artifacts.length;
}
