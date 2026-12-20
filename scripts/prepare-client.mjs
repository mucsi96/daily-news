import { cp, lstat, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Splits the tested build into Blob assets and the index document, pointing the
// document's <script>/<link> URLs at the asset origin. Bundles are not changed
// and the document base stays `/`.
export async function prepareClient(directory, destination, assetBaseUrl, appOrigin) {
  const root = resolve(directory);
  const index = await readFile(join(root, 'index.html'), 'utf8');
  for (const entry of await readdir(root, { recursive: true })) {
    if ((await lstat(join(root, entry))).isSymbolicLink()) throw new Error(`Unexpected symlink: ${entry}`);
  }
  const assets = join(destination, 'assets');
  const documents = join(destination, 'documents');
  await mkdir(documents, { recursive: true });
  await cp(root, assets, { recursive: true });
  const html = index.replace(/<(script|link)\b[^>]*>/gi, tag => {
    const attribute = /^<script\b/i.test(tag) ? 'src' : 'href';
    const pattern = new RegExp(`\\b${attribute}=(['"])(.*?)\\1`, 'i');
    if (!pattern.test(tag)) return tag;
    const rewritten = tag.replace(pattern, (_, quote, path) => {
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path)) throw new Error(`Build assets must be local: ${path}`);
      const url = new URL(path.replace(/^\/+/, ''), assetBaseUrl).href;
      return `${attribute}="${url.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`;
    }).replace(/\s+crossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '');
    return rewritten.replace(/\s*\/?>(?=$)/, ' crossorigin="anonymous">');
  });
  await rename(join(assets, 'index.html'), join(documents, 'index.html'));
  await writeFile(join(documents, 'index.html'), html);
  const manifestPath = join(assets, 'manifest.webmanifest');
  const manifestSource = await readFile(manifestPath, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (manifestSource === undefined) return;
  // Navigation fields stay on the app origin, not the asset origin.
  const manifest = JSON.parse(manifestSource);
  for (const key of ['id', 'start_url', 'scope']) {
    manifest[key] = new URL(manifest[key] ?? '/', `${appOrigin}/`).href;
  }
  await writeFile(manifestPath, JSON.stringify(manifest));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 6) throw new Error('Usage: prepare-client.mjs <build> <output> <asset-base-url> <app-origin>');
  await prepareClient(...process.argv.slice(2));
}
