import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { generateServiceWorker } from './build-offline.js';

function parseRelease(worker) {
  const match = /^const RELEASE = (.+);$/m.exec(worker);
  assert.ok(match, 'The built worker must include its release manifest.');
  return JSON.parse(match[1]);
}

test('production builds bundle local dependencies and generate a deterministic precache manifest', async () => {
  const output = await mkdtemp(join(tmpdir(), 'pecule-build-'));
  try {
    execFileSync(process.execPath, ['node_modules/@11ty/eleventy/cmd.cjs', '--output=' + output]);
    const html = await readFile(join(output, 'index.html'), 'utf8');
    assert.match(html, /src="\.\/vendor\/webawesome\.js"/);
    assert.match(html, /href="\.\/vendor\/webawesome\.css"/);
    assert.match(html, /src="\.\/scripts\/pwa\/register\.js"/);
    assert.doesNotMatch(html, /cdn\.jsdelivr\.net/);

    const worker = await readFile(join(output, 'sw.js'), 'utf8');
    const release = parseRelease(worker);
    const required = [
      'index.html', 'manifest.json', 'vendor/webawesome.js', 'vendor/webawesome.css',
      'vendor/fontawesome/solid/check.svg', 'scripts/pwa/register.js', 'scripts/ui/app.js',
      'scripts/vendor/exceljs.min.js', 'assets/templates/pecule-budget-template.xlsx',
      'assets/schemas/pecule-budget-v1.schema.json', 'assets/schemas/pecule-modele-import-v1.json',
    ];
    for (const path of required) assert.ok(release.assets.includes(path), `Missing ${path}`);
    assert.equal(new Set(release.assets).size, release.assets.length);
    assert.ok(release.assets.every(path => !path.startsWith('/') && !path.includes('://') && !path.startsWith('api/')));
    for (const path of release.assets) assert.ok((await readFile(join(output, path))).length > 0);

    const vendorFiles = release.assets.filter(path => path.startsWith('vendor/'));
    assert.equal((await generateServiceWorker(output, vendorFiles)).version, release.version);
    await writeFile(join(output, 'index.html'), html + '\n<!-- new release -->');
    assert.notEqual((await generateServiceWorker(output, vendorFiles)).version, release.version);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
