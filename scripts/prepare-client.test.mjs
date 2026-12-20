import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareClient } from './prepare-client.mjs';

const ASSETS = 'https://example.blob.core.windows.net/assets/';
const APP = 'https://app.example.com';

async function build(files) {
  const dir = await mkdtemp(join(tmpdir(), 'client-'));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(join(dir, name, '..'), { recursive: true });
    await writeFile(join(dir, name), content);
  }
  return dir;
}

test('points document asset links at Blob storage and keeps bundles unchanged', async () => {
  const bundle = 'import("./chunk.js")';
  const dist = await build({
    'index.html': '<link rel="stylesheet" href="./assets/app.css"><script type="module" crossorigin src="./assets/app.js"></script>',
    'assets/app.js': bundle,
  });
  const out = await mkdtemp(join(tmpdir(), 'publish-'));

  await prepareClient(dist, out, ASSETS, APP);

  const html = await readFile(join(out, 'documents/index.html'), 'utf8');
  assert.match(html, /href="https:\/\/example\.blob\.core\.windows\.net\/assets\/assets\/app\.css" crossorigin="anonymous"/);
  assert.match(html, /src="https:\/\/example\.blob\.core\.windows\.net\/assets\/assets\/app\.js" crossorigin="anonymous"/);
  assert.equal(await readFile(join(out, 'assets/assets/app.js'), 'utf8'), bundle);
});

test('keeps manifest navigation on the app origin', async () => {
  const dist = await build({
    'index.html': '<link rel="manifest" href="./manifest.webmanifest">',
    'manifest.webmanifest': JSON.stringify({ name: 'My App', start_url: '/' }),
  });
  const out = await mkdtemp(join(tmpdir(), 'publish-'));

  await prepareClient(dist, out, ASSETS, APP);

  const manifest = JSON.parse(await readFile(join(out, 'assets/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.start_url, `${APP}/`);
  assert.equal(manifest.scope, `${APP}/`);
});

test('rejects assets loaded from another origin', async () => {
  const dist = await build({ 'index.html': '<script src="https://cdn.example.com/x.js"></script>' });
  const out = await mkdtemp(join(tmpdir(), 'publish-'));

  await assert.rejects(prepareClient(dist, out, ASSETS, APP), /must be local/);
});
