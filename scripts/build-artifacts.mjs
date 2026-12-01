import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDirectory } from './artifact-directory.mjs';
import { injectDirectory } from './inject-plausible.mjs';

export async function buildArtifacts(source, destination) {
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true });
  const artifacts = await generateDirectory(source, destination);
  const pages = await injectDirectory(destination);
  return { artifacts, pages };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [source, destination] = process.argv.slice(2);
  if (!source || !destination) {
    console.error('Usage: node scripts/build-artifacts.mjs <source-directory> <destination-directory>');
    process.exitCode = 1;
  } else {
    try {
      const { artifacts, pages } = await buildArtifacts(resolve(source), resolve(destination));
      console.log(`Built directory with ${artifacts} artifacts and tagged ${pages} HTML pages in ${destination}`);
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  }
}
