import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { TIMELINE, drawPose, encodeSquirrel } from './build-squirrel.js';

/** Inflates pixel data, since compressed bytes may differ between zlib versions. */
function readChunks(png) {
  const chunks = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    const pixels = { IDAT: 0, fdAT: 4 }[type];
    chunks.push([type, (pixels === undefined ? data : inflateSync(data.subarray(pixels))).toString('hex')]);
    offset += length + 12;
  }
  return chunks;
}

test('the published squirrel matches its source poses', () => {
  const published = readFileSync(new URL('../src/assets/brand/pecule-idle.png', import.meta.url));
  assert.deepEqual(readChunks(published), readChunks(encodeSquirrel()), 'Run npm run build:squirrel');
});

test('the squirrel loop starts and ends in the same position', () => {
  assert.deepEqual(drawPose(TIMELINE.at(-1)[0]), drawPose(TIMELINE[0][0]));
});

test('both headers keep a still squirrel for reduced motion', () => {
  for (const path of ['../_includes/components/header.njk', '../frontend/src/app/layout/header.html']) {
    const header = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(header, /<source media="\(prefers-reduced-motion: reduce\)" srcset="\.\/assets\/brand\/pecule\.svg"/);
    assert.match(header, /src="\.\/assets\/brand\/pecule-idle\.png"/);
  }
});
