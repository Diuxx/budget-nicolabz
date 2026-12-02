import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const WEB_AWESOME = 'node_modules/@awesome.me/webawesome';
const FONT_AWESOME = 'node_modules/@fortawesome/fontawesome-free';
const icons = [
  'check', 'chevron-left', 'chevron-right', 'copy', 'file-arrow-down',
  'file-arrow-up', 'pen', 'plus', 'right-from-bracket', 'right-to-bracket',
  'trash', 'xmark',
];

/** Bundle only the components Pécule uses, not the entire component library. */
export async function buildWebAwesome(outputDir) {
  const vendorDir = join(outputDir, 'vendor');
  const iconDir = join(vendorDir, 'fontawesome', 'solid');
  await mkdir(iconDir, { recursive: true });

  await Promise.all([
    build({
      entryPoints: ['scripts/webawesome-entry.js'],
      outfile: join(vendorDir, 'webawesome.js'),
      bundle: true,
      minify: true,
      format: 'esm',
      target: 'es2022',
      legalComments: 'inline',
    }),
    build({
      entryPoints: [join(WEB_AWESOME, 'dist/styles/themes/default.css')],
      outfile: join(vendorDir, 'webawesome.css'),
      bundle: true,
      minify: true,
      legalComments: 'inline',
    }),
    ...icons.map(name => copyFile(join(FONT_AWESOME, 'svgs/solid', name + '.svg'), join(iconDir, name + '.svg'))),
    copyFile(join(WEB_AWESOME, 'LICENSE.md'), join(vendorDir, 'webawesome-LICENSE.md')),
    copyFile(join(FONT_AWESOME, 'LICENSE.txt'), join(vendorDir, 'fontawesome', 'LICENSE.txt')),
  ]);

  return ['vendor/webawesome.js', 'vendor/webawesome.css',
    ...icons.map(name => 'vendor/fontawesome/solid/' + name + '.svg')];
}
