import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sourceRoot = new URL('../src/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', sourceRoot), 'utf8'));

test('Pécule declares a standalone app with a stable launch URL and scope', () => {
  assert.equal(manifest.name, 'Pécule');
  assert.equal(manifest.short_name, 'Pécule');
  assert.equal(manifest.id, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
});

test('manifest provides valid PNG icons for standard and maskable installation', () => {
  const expectedIcons = [
    { sizes: '192x192', purpose: 'any' },
    { sizes: '512x512', purpose: 'any' },
    { sizes: '512x512', purpose: 'maskable' }
  ];

  for (const { sizes, purpose } of expectedIcons) {
    const icon = manifest.icons.find(icon => icon.sizes === sizes && icon.purpose === purpose);
    assert.ok(icon, `Missing ${sizes} ${purpose} icon`);
    assert.equal(icon.type, 'image/png');

    const png = readFileSync(new URL(icon.src, sourceRoot));
    const [width, height] = sizes.split('x').map(Number);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.subarray(12, 16).toString('ascii'), 'IHDR');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
});

test('the shared layout declares the manifest and home screen icon', () => {
  const layout = readFileSync(new URL('../_includes/layouts/base.njk', import.meta.url), 'utf8');
  assert.match(layout, /<link rel="manifest" href="\.\/manifest\.json">/);
  assert.match(layout, /<link rel="apple-touch-icon" href="\.\/assets\/brand\/pecule-192\.png">/);
});
