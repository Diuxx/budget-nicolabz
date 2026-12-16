import { fileURLToPath } from 'node:url';
import { cp, mkdir, rm } from 'node:fs/promises';
import '../../scripts/build-budget-schema.js';

process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
const { buildWebAwesome } = await import('../../scripts/build-webawesome.js');
const output = 'frontend/.generated';
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await buildWebAwesome(output);
for (const [from, to] of [
  ['src/manifest.json', 'manifest.json'],
  ['src/assets', 'assets'],
  ['src/styles', 'styles'],
  ['src/nicolabz-design-system', 'nicolabz'],
  ['node_modules/exceljs/dist/exceljs.min.js', 'scripts/vendor/exceljs.min.js'],
]) {
  await cp(from, output + '/' + to, { recursive: true });
}
